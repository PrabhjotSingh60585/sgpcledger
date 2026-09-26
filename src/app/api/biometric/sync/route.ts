import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';
import type { AttendanceLog } from '@/lib/types';
import { autoProcessAttendance } from '@/lib/attendance-auto-process';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

export const dynamic = 'force-dynamic';

function getBiometricConfigFromEnvOrDisk() {
  const envApiKey = process.env.BIOMETRIC_API_KEY || process.env.BIOMETRIC_KEY || process.env.BIOMETRIC_SECRET;
  const envAllowedIps = process.env.BIOMETRIC_ALLOWED_IPS;
  const defaultBranchId = process.env.BIOMETRIC_BRANCH_ID || '';

  let diskConfig: any = {};
  try {
    const configPath = path.join(process.cwd(), 'biometric.config.json');
    if (fs.existsSync(configPath)) {
      diskConfig = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
    }
  } catch (_) {}

  const apiKey = envApiKey || diskConfig.apiKey || 'SGPC_LOCAL_BIO_SECRET_2025';
  const apiEnabled = diskConfig.apiEnabled !== undefined ? diskConfig.apiEnabled : true;
  const allowedIPs: string[] = envAllowedIps
    ? envAllowedIps.split(',').map((ip) => ip.trim()).filter(Boolean)
    : diskConfig.allowedIPs || ['127.0.0.1', '192.168.', '10.', '*'];

  return { apiKey, apiEnabled, allowedIPs, defaultBranchId };
}

export async function POST(req: Request) {
  try {
    const url = new URL(req.url);
    const queryApiKey = url.searchParams.get('apiKey') || url.searchParams.get('key');
    const headerApiKey = req.headers.get('x-api-key');
    const authorization = req.headers.get('authorization');
    const bearerToken = authorization?.startsWith('Bearer ') ? authorization.slice(7).trim() : '';

    const providedKey = queryApiKey || headerApiKey || bearerToken || '';
    const config = getBiometricConfigFromEnvOrDisk();

    let authenticated = false;
    let branchId = config.defaultBranchId;

    // 1. Check against Environment Variable / Config Key
    if (providedKey && config.apiKey && providedKey === config.apiKey) {
      authenticated = true;
    }

    // 2. Fallback: Check against Firestore `api_keys` collection
    let db: any = null;
    try {
      db = getAdminDb();
      if (!authenticated && providedKey && db) {
        const apiKeysSnapshot = await db
          .collection('api_keys')
          .where('key', '==', providedKey)
          .where('status', '==', 'active')
          .limit(1)
          .get();

        if (!apiKeysSnapshot.empty) {
          authenticated = true;
          const apiKeyDoc = apiKeysSnapshot.docs[0];
          branchId = apiKeyDoc.data().branchId || branchId;
          apiKeyDoc.ref.update({ lastUsedAt: new Date().toISOString() }).catch(console.error);
        }
      }
    } catch (e: any) {
      console.warn('[Biometric Sync] Firestore API key lookup notice:', e.message);
    }

    if (!authenticated) {
      return NextResponse.json(
        {
          success: false,
          error: 'Unauthorized: Invalid or missing Biometric API Key.',
          hint: 'Provide apiKey as query param (?apiKey=YOUR_KEY), header (x-api-key), or Bearer token. Set BIOMETRIC_API_KEY environment variable on Vercel.',
        },
        { status: 401 }
      );
    }

    // 3. IP Whitelisting Check (if configured and does not contain wildcard '*')
    const clientIp =
      req.headers.get('x-forwarded-for')?.split(',')[0].trim() ||
      req.headers.get('remote-addr') ||
      req.headers.get('x-real-ip') ||
      '127.0.0.1';

    const allowAllIps = config.allowedIPs.includes('*') || config.allowedIPs.length === 0;
    if (!allowAllIps) {
      const isIpAllowed = config.allowedIPs.some((prefix: string) => clientIp.startsWith(prefix));
      if (!isIpAllowed) {
        return NextResponse.json(
          {
            success: false,
            error: `IP address (${clientIp}) is not authorized. Configure BIOMETRIC_ALLOWED_IPS="*" in environment variables to allow webhook push from all sources.`,
          },
          { status: 403 }
        );
      }
    }

    // 4. Resolve default branchId if still empty
    if (!branchId && db) {
      try {
        const branchSnap = await db.collection('branches').limit(1).get();
        if (!branchSnap.empty) {
          branchId = branchSnap.docs[0].id;
        } else {
          branchId = 'central';
        }
      } catch (_) {
        branchId = 'central';
      }
    }

    // 5. Parse Incoming JSON Payload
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

    if (records.length === 0) {
      return NextResponse.json({ success: true, message: 'No records to process.', saved: 0, duplicates: 0 });
    }

    // 6. Map and normalize punches
    const punchesToProcess: Array<{
      biometricId: string;
      logDate: string;
      logTime: string;
      direction: string;
      deviceNo: string;
      rawRecord: any;
    }> = [];

    for (const record of records) {
      const empCode = String(
        record.EmployeeCode ||
        record.EmpCode ||
        record.BiometricID ||
        record.empId ||
        record.empCode ||
        record.UserId ||
        record.EnrollmentId ||
        ''
      ).trim();

      let logDate = String(record.LogDate || record.logDate || record.PunchDate || '').trim();
      let logTime = String(record.LogTime || record.logTime || '').trim();
      const rawDateTime = String(record.PunchDateAndTime || record.LogDateTime || record.punchTime || '').trim();

      if ((!logDate || !logTime) && rawDateTime) {
        const parts = rawDateTime.includes('T') ? rawDateTime.split('T') : rawDateTime.split(' ');
        if (!logDate && parts[0]) logDate = parts[0].trim();
        if (!logTime && parts[1]) logTime = parts[1].trim();
      }

      if (logDate && logDate.length >= 10) {
        logDate = logDate.substring(0, 10);
      }
      if (logTime && logTime.length >= 5) {
        logTime = logTime.substring(0, 8);
      }

      const direction = String(record.Direction || record.direction || record.PunchMode || 'In').trim();
      const deviceNo = String(
        record.DeviceSerialNumber ||
        record.DeviceipAddress ||
        record.DeviceId ||
        record.DevicesId ||
        record.deviceNo ||
        'BIOMETRIC_API'
      ).trim();

      if (empCode && logDate && logTime) {
        punchesToProcess.push({
          biometricId: empCode,
          logDate,
          logTime,
          direction,
          deviceNo,
          rawRecord: record,
        });
      }
    }

    if (punchesToProcess.length === 0) {
      return NextResponse.json({
        success: true,
        message: 'No valid biometric punches found in payload (expected EmployeeCode and Date/Time).',
        saved: 0,
        duplicates: 0,
      });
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

        for (const p of chunk) {
          const rawHashKey = `${branchId}_${p.biometricId}_${p.logDate}_${p.logTime}`;
          const hashId = crypto.createHash('sha256').update(rawHashKey).digest('hex');
          const docRef = db.collection('attendance_logs').doc(hashId);

          const existingDoc = await docRef.get();
          if (existingDoc.exists) {
            duplicates++;
            continue;
          }

          const matchedEmployeeId = employeeMap.get(p.biometricId);
          const logData: AttendanceLog = {
            id: hashId,
            branchId,
            employeeId: matchedEmployeeId,
            biometricId: p.biometricId,
            deviceId: p.deviceNo,
            punchTime: `${p.logDate}T${p.logTime}`,
            punchType: p.direction.toLowerCase().includes('out') ? 'OUT' : 'IN',
            syncStatus: 'success',
            source: 'biometric_api',
            createdAt: new Date().toISOString(),
            monthKey: p.logDate.substring(0, 7),
            metadata: p.rawRecord,
          };

          batch.set(docRef, logData);
          saved++;

          const yyyymm = p.logDate.substring(0, 7);
          if (yyyymm.match(/^\d{4}-\d{2}$/)) {
            affectedPeriods.add(yyyymm);
          }
        }

        await batch.commit();
      }

      // 8. Auto-Process Attendance for the affected periods in background
      if (saved > 0 && affectedPeriods.size > 0) {
        for (const period of Array.from(affectedPeriods)) {
          const [y, m] = period.split('-');
          autoProcessAttendance(branchId, parseInt(m, 10), parseInt(y, 10)).catch((err) => {
            console.error('[Biometric Sync] Auto processing notice for', period, err.message);
          });
        }
      }
    }

    // 9. If in Desktop / Local mode with writable disk, also save to local DB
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
      message: `Successfully processed ${punchesToProcess.length} punch records (${saved} saved, ${duplicates} duplicates ignored).`,
      saved,
      duplicates,
      total: punchesToProcess.length,
      branchId,
    });
  } catch (error: any) {
    console.error('[Biometric Sync API Error]:', error);
    return NextResponse.json({ success: false, error: error.message || 'Internal Server Error' }, { status: 500 });
  }
}
