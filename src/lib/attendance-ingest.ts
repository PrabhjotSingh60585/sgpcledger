import crypto from 'crypto';
import { getAdminDb } from '@/lib/firebase-admin';
import { extractDeviceIdentity } from '@/lib/biometric-device-identity';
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

export type PunchRejectionReasonCode =
  | 'non_object_record'
  | 'missing_employee_biometric_id'
  | 'missing_date'
  | 'invalid_date'
  | 'missing_time'
  | 'invalid_time'
  | 'missing_device_identity';

export interface InvalidPunchDiagnostic {
  index: number;
  reasonCode: PunchRejectionReasonCode;
  reason: string;
  receivedKeys: string[];
  sample: string;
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
  invalidReasonCounts?: Partial<Record<PunchRejectionReasonCode, number>>;
  invalidDetails?: InvalidPunchDiagnostic[];
  error?: string;
}

export interface PunchDiagnosisResult {
  ok: true;
  punch: NormalizedBiometricPunch;
}

export interface PunchDiagnosisFailure {
  ok: false;
  reasonCode: PunchRejectionReasonCode;
  reason: string;
}

/**
 * Diagnoses and normalizes a raw biometric punch with exact field-level rejection reasons.
 * Optionally accepts a verified `envelopeDeviceNo` (from the outer request payload or the
 * authenticated branch's single verified active device in `biometric_devices`).
 * Never invents a fake placeholder device ID.
 */
export function diagnoseRawPunch(
  record: any,
  sourceConnectionType: BiometricSourceConnectionType = 'online_api',
  envelopeDeviceNo?: string
): PunchDiagnosisResult | PunchDiagnosisFailure {
  if (!record || typeof record !== 'object' || Array.isArray(record)) {
    return {
      ok: false,
      reasonCode: 'non_object_record',
      reason: 'Record must be a JSON object.',
    };
  }

  const empCode = String(
    record.biometricId ??
    record.BiometricID ??
    record.BiometricId ??
    record.biometric_id ??
    record.EmployeeCode ??
    record.employeeCode ??
    // RealTime Cloud "Parallel Data Export" (Third-Party API) snake_case keys
    record.employee_code ??
    record.employee_id ??
    record.EmployeeId ??
    record.employeeId ??
    record.emp_code ??
    record.emp_id ??
    record.EmpCode ??
    record.empId ??
    record.empCode ??
    record.UserId ??
    record.userId ??
    record.user_id ??
    record.userid ??
    record.user_code ??
    record.UserCode ??
    record.PIN ??
    record.pin ??
    record.EnrollmentId ??
    record.EnrollId ??
    record.enroll_id ??
    record.Badgenumber ??
    record.badge_number ??
    record.CardNo ??
    record.card_no ??
    record.CardNumber ??
    record.rfid ??
    record.id_no ??
    ''
  ).trim();

  if (!empCode) {
    return {
      ok: false,
      reasonCode: 'missing_employee_biometric_id',
      reason: 'Missing employee biometric ID (checked emp_code, employee_id, user_id, pin, enroll_id, badge_number).',
    };
  }

  const staffName = String(
    record.EmployeeName ??
    record.Name ??
    record.StaffName ??
    record.EmpName ??
    record.UserName ??
    record.staffName ??
    record.staff_name ??
    record.employee_name ??
    record.emp_name ??
    ''
  ).trim();

  let logDate = String(
    record.LogDate ?? record.logDate ?? record.log_date ?? record.PunchDate ?? record.punch_date ?? record.Date ?? record.date ?? record.AttDate ?? record.att_date ?? ''
  ).trim();
  let logTime = String(
    record.LogTime ?? record.logTime ?? record.log_time ?? record.PunchTime ?? record.Time ?? record.time ?? record.AttTime ?? record.att_time ?? ''
  ).trim();

  const rawDateTime = String(
    record.PunchDateAndTime ??
    record.PunchDateTime ??
    record.punchDateTime ??
    record.punch_datetime ??
    record.LogDateTime ??
    record.log_datetime ??
    record.log_date_time ??
    record.AttDateTime ??
    record.DateTime ??
    record.datetime ??
    record.date_time ??
    record.Timestamp ??
    record.timestamp ??
    record.ioTime ??
    record.io_time ??
    record.punchTime ??
    record.punch_time ??
    record.log_time ??
    ''
  ).trim();

  if ((!logDate || !logTime) && rawDateTime) {
    if (rawDateTime.includes('T')) {
      const parts = rawDateTime.split('T');
      if (!logDate && parts[0]) logDate = parts[0].trim();
      if (!logTime && parts[1]) logTime = parts[1].trim();
    } else if (rawDateTime.includes(' ')) {
      const parts = rawDateTime.split(/\s+/);
      if (!logDate && parts[0]) logDate = parts[0].trim();
      if (!logTime && parts[1]) logTime = parts.slice(1).join(' ').trim();
    } else if (/^\d{14}$/.test(rawDateTime)) {
      logDate = `${rawDateTime.slice(0, 4)}-${rawDateTime.slice(4, 6)}-${rawDateTime.slice(6, 8)}`;
      logTime = `${rawDateTime.slice(8, 10)}:${rawDateTime.slice(10, 12)}:${rawDateTime.slice(12, 14)}`;
    }
  }

  // Handle Unix epoch timestamps (seconds or milliseconds)
  if ((!logDate || !logTime) && /^\d{10,13}$/.test(rawDateTime)) {
    const ms = rawDateTime.length === 13 ? Number(rawDateTime) : Number(rawDateTime) * 1000;
    const ist = new Date(ms + 330 * 60 * 1000);
    if (!Number.isNaN(ist.getTime())) {
      if (!logDate) logDate = ist.toISOString().slice(0, 10);
      if (!logTime) logTime = ist.toISOString().slice(11, 19);
    }
  }

  if (!logDate) {
    return {
      ok: false,
      reasonCode: 'missing_date',
      reason: 'Missing punch date (checked log_date, punch_date, date, punch_datetime, timestamp).',
    };
  }
  const cleanDate = normalizePunchDate(logDate);
  if (!cleanDate) {
    return {
      ok: false,
      reasonCode: 'invalid_date',
      reason: `Invalid punch date format: "${logDate}". Expected YYYY-MM-DD, DD-MM-YYYY, or YYYYMMDD.`,
    };
  }

  if (!logTime) {
    return {
      ok: false,
      reasonCode: 'missing_time',
      reason: 'Missing punch time (checked log_time, punch_time, time, punch_datetime, timestamp).',
    };
  }
  const cleanTime = normalizePunchTime(logTime);
  if (!cleanTime) {
    return {
      ok: false,
      reasonCode: 'invalid_time',
      reason: `Invalid punch time format: "${logTime}". Expected HH:mm[:ss] (12h or 24h).`,
    };
  }

  const directionRaw = String(
    record.Direction ?? record.direction ?? record.PunchMode ?? record.PunchType ?? record.io_mode ?? 'In'
  ).trim();

  const extractedDevice = extractDeviceIdentity(record);
  const deviceNo =
    extractedDevice.serialNumber ||
    extractedDevice.cloudDeviceId ||
    extractedDevice.rawDeviceId ||
    String(envelopeDeviceNo || '').trim();

  if (!deviceNo) {
    return {
      ok: false,
      reasonCode: 'missing_device_identity',
      reason: 'Missing real device ID/serial number on record and no verified envelope/single branch device found.',
    };
  }

  return {
    ok: true,
    punch: {
      biometricId: empCode,
      staffName: staffName || undefined,
      logDate: cleanDate,
      logTime: cleanTime,
      direction: normalizePunchType(directionRaw),
      deviceNo,
      rawRecord: record,
      sourceConnectionType,
    },
  };
}

/**
 * Normalizes an incoming raw punch record into a clean, validated NormalizedBiometricPunch.
 */
export function normalizeRawPunch(
  record: any,
  sourceConnectionType: BiometricSourceConnectionType = 'online_api',
  envelopeDeviceNo?: string
): NormalizedBiometricPunch | null {
  const diagnosed = diagnoseRawPunch(record, sourceConnectionType, envelopeDeviceNo);
  return diagnosed.ok ? diagnosed.punch : null;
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
  envelopeDeviceNo?: string;
  db?: any;
}): Promise<IngestBiometricPunchesResult> {
  const { branchId, punches: rawPunches, sourceConnectionType, envelopeDeviceNo } = params;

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

  // Parse and normalize punches with field-level rejection diagnostics
  const validPunches: NormalizedBiometricPunch[] = [];
  const invalidReasonCounts: Partial<Record<PunchRejectionReasonCode, number>> = {};
  const invalidDetails: InvalidPunchDiagnostic[] = [];
  let invalidCount = 0;

  for (let i = 0; i < rawPunches.length; i++) {
    const raw = rawPunches[i];
    const diagnosed = diagnoseRawPunch(raw, sourceConnectionType, envelopeDeviceNo);
    if (diagnosed.ok) {
      validPunches.push(diagnosed.punch);
    } else {
      invalidCount++;
      invalidReasonCounts[diagnosed.reasonCode] = (invalidReasonCounts[diagnosed.reasonCode] || 0) + 1;
      if (invalidDetails.length < 50) {
        invalidDetails.push({
          index: i,
          reasonCode: diagnosed.reasonCode,
          reason: diagnosed.reason,
          receivedKeys: raw && typeof raw === 'object' && !Array.isArray(raw) ? Object.keys(raw).slice(0, 30) : [],
          sample: JSON.stringify(raw ?? null).slice(0, 400),
        });
      }
    }
  }

  if (validPunches.length === 0) {
    const topReasons = Object.entries(invalidReasonCounts)
      .map(([code, count]) => `${code}: ${count}`)
      .join(', ');
    return {
      success: true,
      saved: 0,
      duplicates: 0,
      invalid: invalidCount,
      total: rawPunches.length,
      branchId,
      affectedPeriods: [],
      invalidReasonCounts,
      invalidDetails,
      message: `No valid punch records found in payload (${invalidCount} invalid skipped${topReasons ? ` — ${topReasons}` : ''}).`,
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
    // Batch commit in chunks of 400 (within Firestore 500 operation limit)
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
        const monthKey = monthKeyFromDate(p.logDate);
        if (/^\d{4}-\d{2}$/.test(monthKey)) {
          affectedPeriods.add(monthKey);
        }
        const alreadyExists = Boolean(existingDocs[j]?.exists);

        if (alreadyExists) {
          duplicates++;
          continue;
        }

        saved++;
        const logRecord: AttendanceLog = {
          id: hashId,
          branchId,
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
      }

      await batch.commit();
    }

    // 3. Trigger automatic attendance processing for all affected periods
    if (validPunches.length > 0 && affectedPeriods.size > 0) {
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
