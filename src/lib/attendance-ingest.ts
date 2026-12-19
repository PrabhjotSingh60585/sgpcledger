import crypto from 'crypto';
import { getAdminDb } from '@/lib/firebase-admin';
import type { AttendanceLog } from '@/lib/types';
import { autoProcessAttendance } from '@/lib/attendance-auto-process';
import {
  monthKeyFromDate,
  normalizePunchDate,
  normalizePunchTime,
  normalizePunchType,
} from '@/lib/biometric-normalize';

export type BiometricSourceConnectionType =
  | 'online_api'
  | 'cloud_fk'
  | 'desktop_direct_tcp'
  | 'desktop_embedded_fk';

export interface RawBiometricInputPunch {
  biometricId?: string | number;
  employeeCode?: string | number;
  userId?: string | number;
  pin?: string | number;
  staffName?: string;
  logDate?: string;
  logTime?: string;
  punchTime?: string;
  punchDateTime?: string;
  direction?: string;
  deviceNo?: string;
  rawRecord?: any;
}

export interface NormalizedBiometricPunch {
  biometricId: string;
  staffName?: string;
  logDate: string; // YYYY-MM-DD
  logTime: string; // HH:mm:ss
  direction: string;
  deviceNo: string;
  rawRecord?: any;
  sourceConnectionType: BiometricSourceConnectionType;
}

export interface IngestBiometricPunchesResult {
  success: boolean;
  saved: number;
  duplicates: number;
  invalid: number;
  total: number;
  branchId: string;
  affectedPeriods: string[];
  message: string;
  error?: string;
}

/**
 * Normalizes an incoming raw punch record into a clean, validated NormalizedBiometricPunch.
 */
export function normalizeRawPunch(
  record: any,
  sourceConnectionType: BiometricSourceConnectionType = 'online_api'
): NormalizedBiometricPunch | null {
  if (!record || typeof record !== 'object') return null;

  const empCode = String(
    record.biometricId ??
    record.BiometricID ??
    record.EmployeeCode ??
    record.employeeCode ??
    // RealTime Cloud "Parallel Data Export" (Third-Party API) snake_case keys
    record.employee_code ??
    record.emp_code ??
    record.EmpCode ??
    record.empId ??
    record.empCode ??
    record.UserId ??
    record.userId ??
    record.user_id ??
    record.PIN ??
    record.pin ??
    record.EnrollmentId ??
    record.Badgenumber ??
    record.CardNo ??
    ''
  ).trim();

  const staffName = String(
    record.EmployeeName ??
    record.Name ??
    record.StaffName ??
    record.EmpName ??
    record.UserName ??
    record.staffName ??
    record.staff_name ??
    ''
  ).trim();

  let logDate = String(
    record.LogDate ?? record.logDate ?? record.log_date ?? record.PunchDate ?? record.Date ?? record.AttDate ?? ''
  ).trim();
  let logTime = String(
    record.LogTime ?? record.logTime ?? record.log_time ?? record.PunchTime ?? record.Time ?? record.AttTime ?? ''
  ).trim();

  const rawDateTime = String(
    record.PunchDateAndTime ??
    record.PunchDateTime ??
    record.LogDateTime ??
    record.log_datetime ??
    record.DateTime ??
    record.ioTime ??
    record.io_time ??
    record.punchTime ??
    ''
  ).trim();

  if ((!logDate || !logTime) && rawDateTime) {
    if (rawDateTime.includes('T')) {
      const parts = rawDateTime.split('T');
      if (!logDate && parts[0]) logDate = parts[0].trim();
      if (!logTime && parts[1]) logTime = parts[1].trim();
    } else if (rawDateTime.includes(' ')) {
      const parts = rawDateTime.split(' ');
      if (!logDate && parts[0]) logDate = parts[0].trim();
      if (!logTime && parts[1]) logTime = parts[1].trim();
    } else if (/^\d{14}$/.test(rawDateTime)) {
      // 14-digit format: YYYYMMDDHHmmss
      logDate = `${rawDateTime.slice(0, 4)}-${rawDateTime.slice(4, 6)}-${rawDateTime.slice(6, 8)}`;
      logTime = `${rawDateTime.slice(8, 10)}:${rawDateTime.slice(10, 12)}:${rawDateTime.slice(12, 14)}`;
    }
  }

  const cleanDate = normalizePunchDate(logDate);
  const cleanTime = normalizePunchTime(logTime);

  if (!empCode || !cleanDate || !cleanTime) {
    return null;
  }

  const directionRaw = String(
    record.Direction ?? record.direction ?? record.PunchMode ?? record.PunchType ?? record.io_mode ?? 'In'
  ).trim();

  const deviceNo = String(
    record.DeviceSerialNumber ??
    record.DeviceipAddress ??
    record.DeviceId ??
    record.DevicesId ??
    record.devId ??
    record.dev_id ??
    record.device_sn ??
    record.device_serial ??
    record.SerialNo ??
    record.DeviceName ??
    record.deviceNo ??
    record.MachineNo ??
    record.TerminalId ??
    'BIOMETRIC_DEVICE'
  ).trim();

  return {
    biometricId: empCode,
    staffName: staffName || undefined,
    logDate: cleanDate,
    logTime: cleanTime,
    direction: normalizePunchType(directionRaw),
    deviceNo,
    rawRecord: record,
    sourceConnectionType,
  };
}

/**
 * Universal Attendance Processing Engine
 *
 * Ingests biometric punches into Firestore with deterministic SHA-256 deduplication,
 * employee ID resolution, audit logging, and automatic Attendance Matrix recalculation.
 *
 * Security: The branchId is enforced from the authenticated source and cannot be overridden.
 */
export async function ingestBiometricPunches(params: {
  branchId: string;
  punches: any[];
  sourceConnectionType: BiometricSourceConnectionType;
  db?: any;
}): Promise<IngestBiometricPunchesResult> {
  const { branchId, punches: rawPunches, sourceConnectionType } = params;

  if (!branchId) {
    return {
      success: false,
      saved: 0,
      duplicates: 0,
      invalid: 0,
      total: 0,
      branchId: '',
      affectedPeriods: [],
      message: 'Invalid branch ID provided for attendance ingestion.',
      error: 'Missing required branchId.',
    };
  }

  // Parse and normalize punches
  const validPunches: NormalizedBiometricPunch[] = [];
  let invalidCount = 0;

  for (const raw of rawPunches) {
    const normalized = normalizeRawPunch(raw, sourceConnectionType);
    if (normalized) {
      validPunches.push(normalized);
    } else {
      invalidCount++;
    }
  }

  if (validPunches.length === 0) {
    return {
      success: true,
      saved: 0,
      duplicates: 0,
      invalid: invalidCount,
      total: rawPunches.length,
      branchId,
      affectedPeriods: [],
      message: `No valid punch records found in payload (${invalidCount} invalid skipped).`,
    };
  }

  let db = params.db;
  if (!db) {
    try {
      db = getAdminDb();
    } catch (e: unknown) {
      console.warn('[Attendance Ingest] Database initialization notice:', (e instanceof Error ? e.message : String(e)));
    }
  }

  if (!db && sourceConnectionType === 'cloud_fk') {
    return { success: false, saved: 0, duplicates: 0, invalid: invalidCount, total: rawPunches.length, branchId, affectedPeriods: [], message: 'Cloud database unavailable' };
  }
  let saved = 0;
  let duplicates = 0;
  const affectedPeriods = new Set<string>();

  if (db) {
    // 1. Pre-fetch employee map for this branch (biometricId/employeeId -> Firestore employee docId)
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
    } catch (err: unknown) {
      console.warn('[Attendance Ingest] Employee lookup notice:', (err instanceof Error ? err.message : String(err)));
    }

    // 2. Batch commit in chunks of 400 (within Firestore 500 operation limit)
    const batchSize = 400;
    for (let i = 0; i < validPunches.length; i += batchSize) {
      const chunk = validPunches.slice(i, i + batchSize);
      const batch = db.batch();

      // Generate deterministic SHA-256 document IDs: branchId + biometricId + logDate + logTime
      const entries = chunk.map((p) => {
        const hashKey = `${branchId}_${p.biometricId}_${p.logDate}_${p.logTime}`;
        const hashId = crypto.createHash('sha256').update(hashKey).digest('hex');
        const docRef = db.collection('attendance_logs').doc(hashId);
        return { p, hashId, docRef };
      });

      // Query existing documents to accurately calculate duplicates
      let existingDocs: any[] = [];
      try {
        existingDocs = await db.getAll(...entries.map((e) => e.docRef));
      } catch (readErr: unknown) {
        console.warn('[Attendance Ingest] Existing check notice:', (readErr instanceof Error ? readErr.message : String(readErr)));
      }

      for (let j = 0; j < entries.length; j++) {
        const { p, hashId, docRef } = entries[j];
        const alreadyExists = Boolean(existingDocs[j]?.exists);

        if (alreadyExists) {
          duplicates++;
          continue;
        }

        saved++;
        const matchedEmployeeId = employeeMap.get(p.biometricId) || employeeMap.get(p.biometricId.replace(/^0+/, ''));
        const monthKey = monthKeyFromDate(p.logDate);

        const logRecord: AttendanceLog = {
          id: hashId,
          branchId,
          ...(matchedEmployeeId ? { employeeId: matchedEmployeeId } : {}),
          biometricId: p.biometricId,
          deviceId: p.deviceNo,
          punchTime: `${p.logDate}T${p.logTime}`,
          punchType: p.direction,
          syncStatus: 'success',
          source: sourceConnectionType,
          createdAt: new Date().toISOString(),
          monthKey,
          metadata: {
            ...(p.rawRecord || {}),
            ...(p.staffName ? { staffName: p.staffName } : {}),
            sourceConnectionType,
          },
        };

        batch.set(docRef, logRecord);

        if (/^\d{4}-\d{2}$/.test(monthKey)) {
          affectedPeriods.add(monthKey);
        }
      }

      await batch.commit();
    }

    // 3. Trigger automatic attendance processing for all affected periods
    if (saved > 0 && affectedPeriods.size > 0) {
      for (const period of Array.from(affectedPeriods)) {
        try {
          const [y, m] = period.split('-');
          await autoProcessAttendance(branchId, parseInt(m, 10), parseInt(y, 10));
        } catch (calcErr: unknown) {
          console.error('[Attendance Ingest] Auto process calculation notice for period', period, (calcErr instanceof Error ? calcErr.message : String(calcErr)));
        }
      }
    }
  }

  // 4. Save to local JSON DB if available (desktop standalone mode)
  try {
    if (sourceConnectionType === 'cloud_fk') throw new Error('Cloud storage only');
    const { saveLocalPunches } = await import('@/lib/local-biometric-db');
    saveLocalPunches(
      validPunches.map((p) => ({
        biometricId: p.biometricId,
        logDate: p.logDate,
        logTime: p.logTime,
        direction: p.direction,
        deviceNo: p.deviceNo,
        staffName: p.staffName,
        source: sourceConnectionType === 'desktop_direct_tcp' ? 'DIRECT_PULL' : 'API_PUSH',
      }))
    );
  } catch (_) {
    // Read-only filesystem in cloud deployment (Vercel) safely ignores this
  }

  return {
    success: true,
    saved,
    duplicates,
    invalid: invalidCount,
    total: rawPunches.length,
    branchId,
    affectedPeriods: Array.from(affectedPeriods),
    message: `Processed ${validPunches.length} punches (${saved} new saved, ${duplicates} duplicates ignored${
      invalidCount > 0 ? `, ${invalidCount} invalid skipped` : ''
    }).`,
  };
}
