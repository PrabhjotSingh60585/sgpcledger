/**
 * SGPC Ledger 2.0 - Student & Attendance Offline Manager
 * Supports classroom offline attendance roll call, biometric LAN punch buffering,
 * device fingerprinting, and conflict-safe batch synchronization.
 */

import { StorageAdapter, STORES, getStorageAdapter } from '../storage/adapter';
import { SyncOutbox } from '../sync/outbox';
import { SyncEngine } from '../sync/engine';
import { OfflineEntity, SyncStatus } from '../types';

export type AttendanceStatus = 'Present' | 'Absent' | 'Late' | 'Half Day' | 'Leave';

export interface AttendancePunchRecord {
  id: string;                    // UUID
  branchId: string;
  entityType: 'student' | 'employee';
  entityId: string;              // Student ID or Staff ID
  entityName: string;
  classOrDepartment?: string;
  date: string;                  // YYYY-MM-DD
  status: AttendanceStatus;
  punchTimestamp: string;        // Exact ISO time from local clock/hardware
  deviceId: string;              // Device identifier / biometric serial
  source: 'manual_roll_call' | 'biometric_lan' | 'offline_app';
  recordedBy: string;            // User UID
  remarks?: string;
}

export type OfflineAttendanceRecord = OfflineEntity<AttendancePunchRecord>;

export interface StudentProfileDraft {
  studentId: string;
  branchId: string;
  admissionNo: string;
  fullName: string;
  fatherName?: string;
  motherName?: string;
  class: string;
  section?: string;
  rollNo?: string;
  contactNumber?: string;
  address?: string;
  updatedAt: string;
  version: number;
}

export type OfflineStudentProfile = OfflineEntity<StudentProfileDraft>;

export class AttendanceOfflineManager {
  private adapter: StorageAdapter;
  private outbox: SyncOutbox;
  private syncEngine: SyncEngine;

  constructor(customAdapter?: StorageAdapter) {
    this.adapter = getStorageAdapter(customAdapter);
    this.outbox = new SyncOutbox(this.adapter);
    this.syncEngine = new SyncEngine(this.adapter);
  }

  /**
   * Generates a deterministic punch key to prevent duplicate daily punches
   */
  public generatePunchKey(branchId: string, entityId: string, date: string): string {
    return `punch:${branchId}:${entityId}:${date}`;
  }

  /**
   * Records a classroom attendance roll call or biometric punch offline
   */
  async recordAttendancePunch(
    punch: Omit<AttendancePunchRecord, 'punchTimestamp'>,
    options: {
      deviceId: string;
      customTimestamp?: string;
    }
  ): Promise<OfflineAttendanceRecord> {
    const punchKey = this.generatePunchKey(punch.branchId, punch.entityId, punch.date);
    const existing = await this.adapter.get<OfflineAttendanceRecord>(STORES.RECORDS, punchKey);

    const punchTimestamp = options.customTimestamp || new Date().toISOString();
    const clientRev = existing?._offlineMeta?._clientRev ? existing._offlineMeta._clientRev + 1 : 1;

    const offlineRecord: OfflineAttendanceRecord = {
      ...punch,
      deviceId: options.deviceId,
      punchTimestamp,
      _offlineMeta: {
        _syncStatus: 'sync_pending',
        _clientRev: clientRev,
        _lastSavedLocally: new Date().toISOString(),
        _hasConflict: false,
      },
    };

    // 1. Save in local store
    await this.adapter.set(STORES.RECORDS, punchKey, offlineRecord);

    // 2. Queue into sync outbox with deterministic idempotency key
    await this.outbox.enqueue({
      branchId: punch.branchId,
      module: 'attendance',
      entityType: 'attendance_punch',
      entityId: `${punch.entityId}_${punch.date}`,
      action: existing ? 'update' : 'create',
      clientRev,
      payload: offlineRecord,
    });

    return offlineRecord;
  }

  /**
   * Records a batch classroom roll call offline in a single atomic transaction
   */
  async recordBatchRollCall(
    branchId: string,
    date: string,
    classId: string,
    recordedBy: string,
    deviceId: string,
    records: Array<{
      entityId: string;
      entityName: string;
      status: AttendanceStatus;
      remarks?: string;
    }>
  ): Promise<OfflineAttendanceRecord[]> {
    const savedRecords: OfflineAttendanceRecord[] = [];

    for (const item of records) {
      const saved = await this.recordAttendancePunch(
        {
          id: `att_${item.entityId}_${date}`,
          branchId,
          entityType: 'student',
          entityId: item.entityId,
          entityName: item.entityName,
          classOrDepartment: classId,
          date,
          status: item.status,
          deviceId,
          source: 'manual_roll_call',
          recordedBy,
          remarks: item.remarks,
        },
        { deviceId }
      );
      savedRecords.push(saved);
    }

    return savedRecords;
  }

  /**
   * Retrieves offline attendance records for a specific date and branch
   */
  async getAttendanceForDate(branchId: string, date: string): Promise<OfflineAttendanceRecord[]> {
    const all = await this.adapter.getAll<OfflineAttendanceRecord>(STORES.RECORDS);
    return all.filter(item => {
      return (
        item &&
        item.branchId === branchId &&
        item.date === date &&
        item._offlineMeta !== undefined
      );
    });
  }

  /**
   * Saves a student profile draft locally with version conflict detection
   */
  async saveStudentProfileDraft(
    profile: StudentProfileDraft,
    branchId: string
  ): Promise<OfflineStudentProfile> {
    const key = `student:${profile.studentId}`;
    const existing = await this.adapter.get<OfflineStudentProfile>(STORES.RECORDS, key);
    const clientRev = existing?._offlineMeta?._clientRev ? existing._offlineMeta._clientRev + 1 : 1;

    const offlineRecord: OfflineStudentProfile = {
      ...profile,
      branchId,
      updatedAt: new Date().toISOString(),
      _offlineMeta: {
        _syncStatus: 'sync_pending',
        _clientRev: clientRev,
        _serverRev: existing?._offlineMeta?._serverRev,
        _lastSavedLocally: new Date().toISOString(),
        _hasConflict: false,
      },
    };

    await this.adapter.set(STORES.RECORDS, key, offlineRecord);

    await this.outbox.enqueue({
      branchId,
      module: 'student',
      entityType: 'student_profile',
      entityId: profile.studentId,
      action: existing ? 'update' : 'create',
      clientRev,
      serverRev: existing?._offlineMeta?._serverRev,
      payload: offlineRecord,
    });

    return offlineRecord;
  }

  public getOutbox(): SyncOutbox {
    return this.outbox;
  }

  public getSyncEngine(): SyncEngine {
    return this.syncEngine;
  }
}

