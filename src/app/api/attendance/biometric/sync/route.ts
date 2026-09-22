import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';
import type { AttendanceLog } from '@/lib/types';
import { autoProcessAttendance } from '@/lib/attendance-auto-process';
import crypto from 'crypto';

export async function POST(req: Request) {
  try {
    // 1. Authenticate Request using API Key (Bearer Token)
    const authorization = req.headers.get('authorization');
    const token = authorization?.startsWith('Bearer ') ? authorization.slice(7).trim() : '';

    if (!token) {
      return NextResponse.json({ error: 'Unauthorized: Missing API Key' }, { status: 401 });
    }

    const db = getAdminDb();
    
    // Find the branch associated with this API key
    const apiKeysSnapshot = await db.collection('api_keys')
      .where('key', '==', token)
      .where('status', '==', 'active')
      .limit(1)
      .get();

    if (apiKeysSnapshot.empty) {
      return NextResponse.json({ error: 'Unauthorized: Invalid API Key' }, { status: 401 });
    }

    const apiKeyDoc = apiKeysSnapshot.docs[0];
    const branchId = apiKeyDoc.data().branchId;
    
    // Update lastUsedAt in the background
    apiKeyDoc.ref.update({ lastUsedAt: new Date().toISOString() }).catch(console.error);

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

    for (const record of records) {
      try {
        // Cast all potential fields to string to prevent Firestore type mismatches
        const DevicesId = record.DevicesId ? String(record.DevicesId) : '';
        const DeviceName = record.DeviceName ? String(record.DeviceName) : '';
        const EmployeeCode = record.EmployeeCode ? String(record.EmployeeCode) : (record.empCode ? String(record.empCode) : '');
        const PunchDateAndTime = record.PunchDateAndTime ? String(record.PunchDateAndTime) : (record.punchTime ? String(record.punchTime) : '');
        const PunchMode = record.PunchMode ? String(record.PunchMode) : '';
        const SerialNo = record.SerialNo ? String(record.SerialNo) : '';
        
        // Additional mapping fields often sent by biometric tools
        const EnrollmentId = record.EnrollmentId ? String(record.EnrollmentId) : '';
        const PunchDate = record.PunchDate ? String(record.PunchDate) : '';
        const SystemDate = record.SystemDate ? String(record.SystemDate) : '';
        const LastPunchDateAndTime = record.LastPunchDateAndTime ? String(record.LastPunchDateAndTime) : '';

        if (!EmployeeCode || !PunchDateAndTime) {
          results.failed++;
          results.errors.push({ record, error: 'Missing EmployeeCode or PunchDateAndTime' });
          continue;
        }

        // 3. Resolve Employee
        const employeesSnapshot = await db.collection('employees')
          .where('branchId', '==', branchId)
          .where('biometricId', '==', EmployeeCode)
          .limit(1)
          .get();

        let employeeId = undefined;
        if (!employeesSnapshot.empty) {
          employeeId = employeesSnapshot.docs[0].id;
        } else {
          const fallbackSnapshot = await db.collection('employees')
            .where('branchId', '==', branchId)
            .where('employeeId', '==', EmployeeCode)
            .limit(1)
            .get();
          
          if (!fallbackSnapshot.empty) {
            employeeId = fallbackSnapshot.docs[0].id;
          }
        }

        // 4. Generate Unique ID
        const idempotencyKey = SerialNo 
          ? `tx_${SerialNo}` 
          : crypto.createHash('sha256').update(`${branchId}_${EmployeeCode}_${PunchDateAndTime}`).digest('hex');

        const logRef = db.collection('attendance_logs').doc(idempotencyKey);
        
        const existingDoc = await logRef.get();
        if (existingDoc.exists) {
          results.duplicates++;
          continue; // skip
        }

        // 5. Insert Log
        const logData: AttendanceLog = {
          id: idempotencyKey,
          branchId,
          employeeId,
          biometricId: EmployeeCode,
          deviceId: DevicesId,
          deviceName: DeviceName,
          punchTime: PunchDateAndTime,
          punchType: PunchMode || 'IN',
          syncStatus: 'success',
          source: 'biometric_api',
          createdAt: new Date().toISOString(),
          metadata: {
            EnrollmentId,
            PunchDate,
            SystemDate,
            LastPunchDateAndTime,
            SerialNo
          }
        };

        await logRef.set(logData);
        results.successful++;
        
        // Track the month and year for auto-processing
        const normalizedTime = PunchDateAndTime.replace('T', ' ');
        const yyyymm = normalizedTime.substring(0, 7);
        if (yyyymm.match(/^\d{4}-\d{2}$/)) {
          affectedPeriods.add(yyyymm);
        }
      } catch (err: any) {
        results.failed++;
        results.errors.push({ record, error: err.message });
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
      ...results
    }, { status: 200 });

  } catch (error: any) {
    console.error('Error in Biometric Sync API:', error);
    return NextResponse.json({ error: 'Internal Server Error', details: error.message }, { status: 500 });
  }
}
