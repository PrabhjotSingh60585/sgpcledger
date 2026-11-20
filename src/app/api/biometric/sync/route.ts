import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';
import type { AttendanceLog } from '@/lib/types';
import { autoProcessAttendance } from '@/lib/attendance-auto-process';
import {
  authenticateBiometricRequest,
  buildBiometricAuthError,
  resolveBiometricBranchId,
} from '@/lib/biometric-auth';
import {
  monthKeyFromDate,
  normalizePunchDate,
  normalizePunchTime,
  normalizePunchType,
} from '@/lib/biometric-normalize';
import crypto from 'crypto';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    // 1-3. Authenticate (environment / biometric.config.json key, then Firestore
    // `api_keys`) and apply the opt-in IP policy. Shared with
    // /api/attendance/biometric/sync so both webhook URLs behave identically.
    const auth = await authenticateBiometricRequest(req);
    if (!auth.authenticated) {
      return NextResponse.json(buildBiometricAuthError(auth), {
        status: auth.reason === 'ip_not_allowed' ? 403 : 401,
      });
    }

    let db: any = null;
    try {
      db = getAdminDb();
    } catch (e: any) {
      console.warn('[Biometric Sync] Firestore init notice:', e.message);
    }

    if (!db) {
      return NextResponse.json({ success: false, error: 'Attendance database unavailable; retry the batch.' }, { status: 503 });
    }

    const branchId = await resolveBiometricBranchId(auth.branchId, db);

    // 4. Parse Incoming JSON Payload
    const body = await req.json().catch(() => null);
    if (!body) {
      return NextResponse.json({ success: false, error: 'Invalid JSON payload' }, { status: 400 });
    }

    let records: any[] = [];
    if (Array.isArray(body)) {
      records = body;
    } else if (body && typeof body === 'object') {
      const possibleKeys = ['data', 'Data', 'logs', 'Logs', 'records', 'Records', 'punches', 'Punches'];
      let found = false;
      for (const k of possibleKeys) {
        if (Array.isArray(body[k])) {
          records = body[k];
          found = true;
          break;
        }
      }
      if (!found) records = [body];
    }

    if (records.length > 1000) {
      return NextResponse.json({ success: false, error: 'Maximum 1000 punches per request. Send smaller batches.' }, { status: 413 });
    }

    if (records.length === 0) {
      return NextResponse.json({ success: true, message: 'No records to process.', saved: 0, duplicates: 0 });
    }

    // 6. Map and normalize punches
    const punchesToProcess: Array<{
      biometricId: string;
      staffName?: string;
      logDate: string;
      logTime: string;
      direction: string;
      deviceNo: string;
      rawRecord: any;
    }> = [];

    let invalid = 0;

    for (const record of records) {
      const empCode = String(
        record.EmployeeCode ||
        record.EmpCode ||
        record.BiometricID ||
        record.biometricId ||
        record.empId ||
        record.empCode ||
        record.UserId ||
        record.EnrollmentId ||
        record.Badgenumber ||
        record.CardNo ||
        record.PIN ||
        ''
      ).trim();

      const staffName = String(
        record.EmployeeName ||
        record.Name ||
        record.StaffName ||
        record.EmpName ||
        record.UserName ||
        record.staffName ||
        ''
      ).trim();

      let logDate = String(record.LogDate || record.logDate || record.PunchDate || record.Date || record.AttDate || '').trim();
      let logTime = String(record.LogTime || record.logTime || record.PunchTime || record.Time || record.AttTime || '').trim();
      // `PunchDateTime` is the field name RealTime biometric "API Integration"
      // pushes (format yyyy-MM-dd HH:mm:ss). Without it every push carried a date
      // but no time and was rejected as an invalid punch.
      const rawDateTime = String(
        record.PunchDateAndTime ||
        record.PunchDateTime ||
        record.LogDateTime ||
        record.PunchTime ||
        record.punchTime ||
        record.DateTime ||
        ''
      ).trim();

      if ((!logDate || !logTime) && rawDateTime) {
        const parts = rawDateTime.includes('T') ? rawDateTime.split('T') : rawDateTime.split(' ');
        if (!logDate && parts[0]) logDate = parts[0].trim();
        if (!logTime && parts[1]) logTime = parts[1].trim();
      }

      const direction = String(record.Direction || record.direction || record.PunchMode || record.PunchType || 'In').trim();
      const deviceNo = String(
        record.DeviceSerialNumber ||
        record.DeviceipAddress ||
        record.DeviceId ||
        record.DevicesId ||
        record.SerialNo ||
        record.DeviceName ||
        record.deviceNo ||
        record.MachineNo ||
        record.TerminalId ||
        'BIOMETRIC_API'
      ).trim();

      // Validate + normalize instead of trusting raw string lengths.
      const cleanDate = normalizePunchDate(logDate);
      const cleanTime = normalizePunchTime(logTime);

      if (!empCode || !cleanDate || !cleanTime) {
        invalid++;
        continue;
      }

      punchesToProcess.push({
        biometricId: empCode,
        staffName: staffName || undefined,
        logDate: cleanDate,
        logTime: cleanTime,
        direction,
        deviceNo,
        rawRecord: record,
      });
    }

    if (punchesToProcess.length === 0) {
      return NextResponse.json({
        success: false,
        error: 'No valid biometric punches found in payload (expected EmployeeCode and a valid Date/Time).',
        saved: 0,
        duplicates: 0,
        invalid,
      }, { status: 422 });
    }

    // 7. Save to Firestore `attendance_logs` collection
    let saved = 0;
    let duplicates = 0;
    const affectedPeriods = new Set<string>();

    if (db) {
      // Cache employee mapping
      const employeeMap = new Map<string, string>(); // biometricId/empCode -> docId
      try {
        const empSnap = await db.collection('employees').where('branchId', '==', branchId).get();
        empSnap.forEach((doc: any) => {
          const data = doc.data();
          if (data.biometricId) employeeMap.set(String(data.biometricId), doc.id);
          if (data.employeeId) employeeMap.set(String(data.employeeId), doc.id);
        });
      } catch (err: any) {
        console.warn('[Biometric Sync] Employee lookup notice:', err.message);
      }

      // Process in batches of 400
      const batchSize = 400;
      for (let i = 0; i < punchesToProcess.length; i += batchSize) {
        const chunk = punchesToProcess.slice(i, i + batchSize);
        const batch = db.batch();

        // Deterministic ids make the sync idempotent; read the existing documents
        // first so `duplicates` reports the truth instead of always returning 0.
        const entries = chunk.map((p) => {
          const rawHashKey = `${branchId}_${p.biometricId}_${p.logDate}_${p.logTime}`;
          const hashId = crypto.createHash('sha256').update(rawHashKey).digest('hex');
          return { p, hashId, docRef: db.collection('attendance_logs').doc(hashId) };
        });

        let existingDocs: any[] = [];
        if (entries.length > 0) {
          try {
            existingDocs = await db.getAll(...entries.map((entry: any) => entry.docRef));
          } catch (readErr: any) {
            console.warn('[Biometric Sync] Existing punch lookup notice:', readErr.message);
          }
        }

        for (let index = 0; index < entries.length; index += 1) {
          const { p, hashId, docRef } = entries[index];
          const alreadyStored = Boolean(existingDocs[index]?.exists);

          // Idempotent batch write with deterministic hash
          if (alreadyStored) {
            duplicates += 1;
          } else {
            saved += 1;
          }

          const matchedEmployeeId = employeeMap.get(p.biometricId);
          const monthKey = monthKeyFromDate(p.logDate);
          const logData: AttendanceLog = {
            id: hashId,
            branchId,
            employeeId: matchedEmployeeId,
            biometricId: p.biometricId,
            deviceId: p.deviceNo,
            punchTime: `${p.logDate}T${p.logTime}`,
            punchType: normalizePunchType(p.direction),
            syncStatus: 'success',
            source: 'biometric_api',
            createdAt: new Date().toISOString(),
            monthKey,
            metadata: {
              ...(p.rawRecord || {}),
              staffName: p.staffName || undefined,
            },
          };

          if (!alreadyStored) batch.set(docRef, logData);

          if (/^\d{4}-\d{2}$/.test(monthKey)) {
            affectedPeriods.add(monthKey);
          }
        }

        await batch.commit();
      }

      // 8. Auto-Process Attendance for the affected periods in background
      if (saved > 0 && affectedPeriods.size > 0) {
        for (const period of Array.from(affectedPeriods)) {
          const [y, m] = period.split('-');
          await autoProcessAttendance(branchId, parseInt(m, 10), parseInt(y, 10)).catch((err) => {
            console.error('[Biometric Sync] Auto processing notice for', period, err.message);
            throw err;
          });
        }
      }
    }

    // 9. Keep a local JSON cache when this server has a writable filesystem.
    try {
      const { saveLocalPunches } = require('@/lib/local-biometric-db');
      saveLocalPunches(
        punchesToProcess.map((p) => ({
          biometricId: p.biometricId,
          logDate: p.logDate,
          logTime: p.logTime,
          direction: p.direction,
          deviceNo: p.deviceNo,
        }))
      );
    } catch (_) {
      // In cloud / read-only filesystem (Vercel), local save is skipped safely
    }

    return NextResponse.json({
      success: true,
      message: `Successfully processed ${punchesToProcess.length} punch records (${saved} saved, ${duplicates} duplicates ignored${
        invalid > 0 ? `, ${invalid} invalid skipped` : ''
      }).`,
      saved,
      duplicates,
      invalid,
      total: punchesToProcess.length,
      branchId,
      authenticatedVia: auth.via,
    });
  } catch (error: any) {
    console.error('[Biometric Sync API Error]:', error);
    return NextResponse.json({ success: false, error: error.message || 'Internal Server Error' }, { status: 500 });
  }
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const branchId = searchParams.get('branchId') || undefined;
    const limit = Math.min(2000, Number(searchParams.get('limit')) || 500);

    let db: any = null;
    try {
      db = getAdminDb();
    } catch (_) {}

    let records: any[] = [];
    if (db) {
      if (branchId) {
        const bioDoc = await db.collection('biometricData').doc(branchId).get();
        if (bioDoc.exists && Array.isArray(bioDoc.data()?.data)) {
          records = bioDoc.data().data;
        }
      }
      if (records.length === 0) {
        let q: any = db.collection('attendance_logs');
        if (branchId) q = q.where('branchId', '==', branchId);
        const snap = await q.limit(limit).get();
        snap.forEach((d: any) => {
          const log = d.data();
          records.push({
            id: d.id,
            employeeCode: log.biometricId || log.employeeCode,
            biometricId: log.biometricId,
            employeeId: log.employeeId,
            logDate: log.punchTime?.substring(0, 10) || log.logDate,
            logTime: log.punchTime?.split('T')[1]?.substring(0, 8) || log.logTime,
            direction: log.punchType || log.direction || 'IN',
          });
        });
      }
    }

    return NextResponse.json({
      success: true,
      records,
      dataTable: records,
      count: records.length,
    });
  } catch (error: any) {
    return NextResponse.json({ success: false, records: [], dataTable: [], error: error.message }, { status: 200 });
  }
}
