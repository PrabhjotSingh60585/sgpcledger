import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';
import type { BiometricRecord } from '@/lib/types';
import type { RawBiometricPunch } from '@/lib/local-biometric-db';
import { isOutPunch, normalizePunchDate, normalizePunchTime } from '@/lib/biometric-normalize';
import { authorizeBiometricSetupRequest } from '@/lib/biometric-setup-auth';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const raw = searchParams.get('raw') === 'true';
    const month = searchParams.get('month'); // YYYY-MM optional filter
    const authorization = await authorizeBiometricSetupRequest(req, searchParams.get('branchId'));
    if (!authorization.authorized) return authorization.response;
    const { branchId } = authorization;

    const combinedPunches: RawBiometricPunch[] = [];
    const punchIdSet = new Set<string>();

    // 1. Fetch from Firestore `attendance_logs`
    try {
      const db = getAdminDb();
      if (db) {
        let snapshot: any = null;

        if (month) {
          // Primary: indexed monthKey partition written by every sync endpoint.
          let monthQuery: any = db.collection('attendance_logs');
          monthQuery = monthQuery.where('branchId', '==', branchId);
          snapshot = await monthQuery.where('monthKey', '==', month).limit(10000).get();

          // Fallback: legacy rows predating the monthKey field would otherwise be
          // invisible for a month selection, so retry with a punchTime range.
          if (snapshot.empty && /^\d{4}-\d{2}$/.test(month)) {
            let rangeQuery: any = db
              .collection('attendance_logs')
              .where('punchTime', '>=', `${month}-01`)
              .where('punchTime', '<', `${month}-32`);
            rangeQuery = rangeQuery.where('branchId', '==', branchId);
            snapshot = await rangeQuery.limit(10000).get();
          }
        } else {
          let queryRef: any = db.collection('attendance_logs');
          queryRef = queryRef.where('branchId', '==', branchId);
          snapshot = await queryRef.limit(10000).get();
        }

        snapshot.forEach((doc: any) => {
          const d = doc.data();
          const normalized = String(d.punchTime || '').replace('T', ' ');
          const logDate = normalizePunchDate(d.logDate || normalized.substring(0, 10));
          const logTime = normalizePunchTime(d.logTime || normalized.substring(11, 19));

          // Skip malformed rows (e.g. legacy "2026-08-" punches) instead of
          // creating bogus aggregation days.
          if (!logDate) return;

          const punch: RawBiometricPunch & {
            deviceId?: string;
            deviceName?: string;
            source?: string;
          } = {
            id: doc.id,
            biometricId: String(d.biometricId || d.employeeId || ''),
            employeeId: d.employeeId ? String(d.employeeId) : undefined,
            staffName: d.employeeName || d.staffName || undefined,
            direction: isOutPunch(d.punchType) ? 'Out' : 'In',
            logDate,
            logTime: logTime || '09:00:00',
            deviceNo: d.deviceId || 'CLOUD_API',
            deviceId: d.deviceId || 'CLOUD_API',
            deviceName: d.deviceName || d.deviceId || 'Biometric Terminal',
            receivedAt: d.createdAt || d.punchTime || new Date().toISOString(),
            source: (d.source || 'API_PUSH') as any,
          };

          if (punch.biometricId && punch.logDate) {
            combinedPunches.push(punch);
            punchIdSet.add(doc.id);
          }
        });
      }
    } catch (firestoreErr: unknown) {
      console.warn('[Biometric Logs] Firestore fetch notice:', (firestoreErr instanceof Error ? firestoreErr.message : String(firestoreErr)));
    }

    // 2. Fetch from the local JSON cache when available
    try {
      const { getLocalPunches } = await import('@/lib/local-biometric-db');
      const localPunches: RawBiometricPunch[] = await getLocalPunches();
      for (const lp of localPunches) {
        const lpBranch = (lp as RawBiometricPunch & { branchId?: string }).branchId;
        if ((!lpBranch || lpBranch === branchId) && !punchIdSet.has(lp.id)) {
          combinedPunches.push(lp);
          punchIdSet.add(lp.id);
        }
      }
    } catch (_) {
      // In cloud / read-only filesystem, local fetch is skipped safely
    }

    // Sort newest punches first so real feeds always surface latest swipes at top
    combinedPunches.sort((a, b) => {
      const ta = `${a.logDate || ''} ${a.logTime || ''}`;
      const tb = `${b.logDate || ''} ${b.logTime || ''}`;
      return tb.localeCompare(ta);
    });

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
  } catch (error: unknown) {
    console.error('Failed to get biometric logs:', error);
    return NextResponse.json({ success: false, error: (error instanceof Error ? error.message : String(error)) }, { status: 500 });
  }
}
