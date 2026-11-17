import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';
import type { AttendanceLog } from '@/lib/types';
import { autoProcessAttendance } from '@/lib/attendance-auto-process';
import { authenticateBiometricRequest, buildBiometricAuthError, resolveBiometricBranchId } from '@/lib/biometric-auth';
import {
  combinePunchDateTime,
  monthKeyFromDate,
  normalizePunchDate,
  normalizePunchTime,
  normalizePunchType,
} from '@/lib/biometric-normalize';
import crypto from 'crypto';

export async function POST(req: Request) {
  try {
    // 1. Authenticate: accepts the environment / biometric.config.json key as well
    // as Firestore `api_keys`. Previously only Firestore keys worked here while
    // the Settings dialog advertised this exact URL to devices, so devices using
    // the local key were rejected with 401.
    const auth = await authenticateBiometricRequest(req);
    if (!auth.authenticated) {
      return NextResponse.json(buildBiometricAuthError(auth), {
        status: auth.reason === 'ip_not_allowed' ? 403 : 401,
      });
    }

    const db = getAdminDb();
    if (!db) {
      return NextResponse.json({ success: false, error: 'Database service unavailable.' }, { status: 503 });
    }
    // Firestore API keys carry their branch; environment/disk keys fall back to
    // BIOMETRIC_BRANCH_ID or the first configured branch.
    const branchId = await resolveBiometricBranchId(auth.branchId, db);

    // 2. Parse payload
    const body = await req.json();
    
    // Flatten nested arrays if the software wraps the payload in "Data", "data", "Logs", etc.
    let records: any[] = [];
    if (Array.isArray(body)) {
      records = body;
    } else if (body && typeof body === 'object') {
      const possibleArrayKeys = ['Data', 'data', 'Logs', 'logs', 'Records', 'records'];
      let foundArray = false;
      for (const key of possibleArrayKeys) {
        if (Array.isArray(body[key])) {
          records = body[key];
          foundArray = true;
          break;
        }
      }
      if (!foundArray) {
        records = [body];
      }
    } else {
      records = [body];
    }

    const results = { successful: 0, failed: 0, duplicates: 0, errors: [] as any[] };
    const affectedPeriods = new Set<string>();

    // Pre-cache employees for fast batch lookup
    const employeeMap = new Map<string, string>();
    try {
      const empSnap = await db.collection('employees').where('branchId', '==', branchId).get();
      empSnap.forEach((doc: any) => {
        const d = doc.data();
        if (d.biometricId) {
          const b = String(d.biometricId).trim();
          employeeMap.set(b, doc.id);
          employeeMap.set(b.replace(/^0+/, ''), doc.id);
        }
        if (d.employeeId) {
          const e = String(d.employeeId).trim();
          employeeMap.set(e, doc.id);
          employeeMap.set(e.replace(/^0+/, ''), doc.id);
        }
      });
    } catch (e: any) {
      console.warn('Employee map error:', e.message);
    }

    const batchSize = 400;
    for (let i = 0; i < records.length; i += batchSize) {
      const chunk = records.slice(i, i + batchSize);
      const batch = db.batch();
      let batchCount = 0;

      for (const record of chunk) {
        try {
          const DevicesId = record.DevicesId || record.DeviceId || record.DeviceSerialNumber || '';
          const DeviceName = record.DeviceName || record.DeviceName2 || 'T304F+';
          const EmployeeCode = String(
            record.EmployeeCode ||
            record.EmpCode ||
            record.BiometricID ||
            record.empId ||
            record.empCode ||
            record.UserId ||
            record.UserID ||
            record.EnrollNo ||
            record.EnrollmentId ||
            record.Badgenumber ||
            ''
          ).trim();

          let PunchDateAndTime = String(
            record.PunchDateAndTime ||
            // RealTime "API Integration" sends the combined stamp as PunchDateTime
            // (yyyy-MM-dd HH:mm:ss); omitting it left the punch without a time.
            record.PunchDateTime ||
            record.PunchTime ||
            record.punchTime ||
            record.LogDateTime ||
            record.DateTime ||
            ''
          ).trim();

          if (!PunchDateAndTime) {
            const d = String(record.LogDate || record.PunchDate || record.logDate || record.Date || '').trim();
            const t = String(record.LogTime || record.PunchTime || record.logTime || record.Time || '').trim();
            if (d && t) {
              const cleanDate = d.split(' ')[0];
              const cleanTime = t.split(' ').pop();
              PunchDateAndTime = `${cleanDate} ${cleanTime}`;
            } else if (d) {
              PunchDateAndTime = d;
            }
          }

          const PunchMode = record.PunchMode || record.Direction || record.direction || 'In';
          const SerialNo = record.SerialNo || record.RecordId || record.Id || '';
          
          const EnrollmentId = record.EnrollmentId ? String(record.EnrollmentId) : '';
          const PunchDate = record.PunchDate ? String(record.PunchDate) : '';
          const SystemDate = record.SystemDate ? String(record.SystemDate) : '';
          const LastPunchDateAndTime = record.LastPunchDateAndTime ? String(record.LastPunchDateAndTime) : '';

          // Validate + normalize the timestamp. The previous `length >= 10` style
          // checks let malformed values through and corrupted month aggregation.
          const punchDatePart = normalizePunchDate(PunchDateAndTime);
          const punchTimePart = normalizePunchTime(PunchDateAndTime);

          if (!EmployeeCode || !punchDatePart || !punchTimePart) {
            results.failed++;
            results.errors.push({ record, error: 'Missing EmployeeCode or a valid PunchDateAndTime' });
            continue;
          }

          const punchTimestamp = combinePunchDateTime(punchDatePart, punchTimePart);

          // Resolve employee from pre-cached map
          const cleanCode = EmployeeCode.replace(/^0+/, '');
          const employeeId = employeeMap.get(EmployeeCode) || employeeMap.get(cleanCode);

          // Deterministic unique ID
          const idempotencyKey = SerialNo 
            ? `tx_${SerialNo}` 
            : crypto.createHash('sha256').update(`${branchId}_${EmployeeCode}_${punchTimestamp}`).digest('hex');

          const logRef = db.collection('attendance_logs').doc(idempotencyKey);

          const monthKey = monthKeyFromDate(punchDatePart);
          const logData: AttendanceLog = {
            id: idempotencyKey,
            branchId,
            employeeId,
            biometricId: cleanCode || EmployeeCode,
            deviceId: String(DevicesId),
            deviceName: String(DeviceName),
            punchTime: punchTimestamp,
            // 'IN' / 'OUT' matches /api/biometric/sync and keeps readers consistent
            // (readers previously saw 'Out' and treated it as 'In').
            punchType: normalizePunchType(PunchMode),
            syncStatus: 'success',
            source: 'biometric_api',
            createdAt: new Date().toISOString(),
            monthKey,
            metadata: {
              EnrollmentId,
              PunchDate,
              SystemDate,
              LastPunchDateAndTime,
              SerialNo
            }
          };

          batch.set(logRef, logData, { merge: true });
          batchCount++;
          results.successful++;

          if (/^\d{4}-\d{2}$/.test(monthKey)) {
            affectedPeriods.add(monthKey);
          }
        } catch (err: any) {
          results.failed++;
          results.errors.push({ record, error: err.message });
        }
      }

      if (batchCount > 0) {
        await batch.commit();
      }
    }

    // 6. Auto-Process Attendance for the affected periods
    if (results.successful > 0) {
      for (const period of Array.from(affectedPeriods)) {
        const [y, m] = period.split('-');
        await autoProcessAttendance(branchId, parseInt(m, 10), parseInt(y, 10)).catch(err => {
          console.error("Auto processing failed for", period, err);
        });
      }
    }

    return NextResponse.json({
      message: 'Batch processed',
      branchId,
      authenticatedVia: auth.via,
      ...results
    }, { status: 200 });

  } catch (error: any) {
    console.error('Error in Biometric Sync API:', error);
    return NextResponse.json({ error: 'Internal Server Error', details: error.message }, { status: 500 });
  }
}
