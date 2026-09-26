import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';
import type { BiometricRecord } from '@/lib/types';
import type { RawBiometricPunch } from '@/lib/local-biometric-db';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const raw = searchParams.get('raw') === 'true';
    const month = searchParams.get('month'); // YYYY-MM optional filter
    const branchId = searchParams.get('branchId');

    const combinedPunches: RawBiometricPunch[] = [];
    const punchIdSet = new Set<string>();

    // 1. Fetch from Firestore `attendance_logs`
    try {
      const db = getAdminDb();
      if (db) {
        let queryRef: any = db.collection('attendance_logs');
        if (branchId) {
          queryRef = queryRef.where('branchId', '==', branchId);
        }
        if (month) {
          queryRef = queryRef.where('monthKey', '==', month);
        }

        const snapshot = await queryRef.limit(10000).get();
        snapshot.forEach((doc: any) => {
          const d = doc.data();
          const punchTime = String(d.punchTime || '');
          const normalized = punchTime.replace('T', ' ');
          const logDate = normalized.substring(0, 10);
          const logTime = normalized.substring(11, 19);

          const punch: RawBiometricPunch = {
            id: doc.id,
            biometricId: String(d.biometricId || d.employeeId || ''),
            direction: d.punchType === 'OUT' ? 'Out' : 'In',
            logDate: logDate || d.monthKey || '',
            logTime: logTime || '09:00:00',
            deviceNo: d.deviceId || 'CLOUD_API',
            receivedAt: d.createdAt || new Date().toISOString(),
            source: 'API_PUSH',
          };

          if (punch.biometricId && punch.logDate) {
            combinedPunches.push(punch);
            punchIdSet.add(doc.id);
          }
        });
      }
    } catch (firestoreErr: any) {
      console.warn('[Biometric Logs] Firestore fetch notice:', firestoreErr.message);
    }

    // 2. Fetch from Local Desktop JSON DB if available
    try {
      const { getLocalPunches } = require('@/lib/local-biometric-db');
      const localPunches: RawBiometricPunch[] = await getLocalPunches();
      for (const lp of localPunches) {
        if (!punchIdSet.has(lp.id)) {
          combinedPunches.push(lp);
          punchIdSet.add(lp.id);
        }
      }
    } catch (_) {
      // In cloud / read-only filesystem, local fetch is skipped safely
    }

    if (raw) {
      return NextResponse.json({
        success: true,
        data: combinedPunches,
        total: combinedPunches.length,
      });
    }

    // 3. Aggregate into daily BiometricRecords per employee
    // Key format: "employeeId_date"
    const map = new Map<string, BiometricRecord>();

    for (const punch of combinedPunches) {
      const empId = punch.biometricId;
      const date = punch.logDate;
      if (!empId || !date) continue;

      const key = `${empId}_${date}`;

      if (!map.has(key)) {
        map.set(key, {
          employeeId: empId,
          name: 'Staff',
          date: date,
          inTime: punch.logTime,
          outTime: punch.logTime,
          durationMinutes: 0,
        });
      } else {
        const record = map.get(key)!;

        if (punch.logTime < record.inTime!) {
          record.inTime = punch.logTime;
        }
        if (punch.logTime > record.outTime!) {
          record.outTime = punch.logTime;
        }

        if (record.inTime !== record.outTime) {
          const inParts = record.inTime!.split(':').map(Number);
          const outParts = record.outTime!.split(':').map(Number);

          const inMins = inParts[0] * 60 + (inParts[1] || 0);
          const outMins = outParts[0] * 60 + (outParts[1] || 0);

          record.durationMinutes = Math.max(0, outMins - inMins);
        }
      }
    }

    const records = Array.from(map.values());

    return NextResponse.json({
      success: true,
      data: records,
      total: records.length,
    });
  } catch (error: any) {
    console.error('Failed to get biometric logs:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
