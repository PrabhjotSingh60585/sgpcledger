/**
 * SGPC Ledger 2.0 - Salary & Advances Encrypted Offline Manager
 * Implements at-rest AES-GCM-256 encryption, strict role-based decryption,
 * and E2EE approval packages for payroll & employee advances.
 */

import { StorageAdapter, STORES, getStorageAdapter } from '../storage/adapter';
import { SyncOutbox } from '../sync/outbox';
import { SyncEngine } from '../sync/engine';
import {
  encryptPayload,
  decryptPayload,
  deriveKeyFromSecret,
  ProtectedApprovalPackage,
  createProtectedApprovalPackage,
  openProtectedApprovalPackage,
} from '../crypto/e2ee';
import { OfflineEntity, EncryptedPayloadEnvelope } from '../types';

export interface EmployeeSalaryComponents {
  basic: number;
  allowances: {
    da?: number;
    hra?: number;
    conveyance?: number;
    special?: number;
  };
  deductions: {
    epf?: number;
    esi?: number;
    tds?: number;
    pt?: number;
    advanceRecovery?: number;
  };
  netPayable: number;
  bankAccountNumber: string;
  ifscCode: string;
}

export interface SalaryRecordHeader {
  id: string;
  branchId: string;
  month: string;                // e.g. "2026-03"
  employeeId: string;
  employeeName: string;
  designation: string;
  totalGross: number;
  totalDeductions: number;
  netPayable: number;
  status: 'Draft' | 'Submitted' | 'Approved' | 'Disbursed';
  createdAt: string;
}

export interface EncryptedSalaryRecord {
  header: SalaryRecordHeader;
  encryptedEnvelope: EncryptedPayloadEnvelope;
  _offlineMeta: {
    _syncStatus: 'draft' | 'sync_pending' | 'synced' | 'conflict';
    _lastSavedLocally: string;
  };
}

export interface AdvanceRecord {
  id: string;
  branchId: string;
  partyName: string;
  employeeId?: string;
  amount: number;
  purpose: string;
  mode: 'Cash' | 'Cheque' | 'Bank Transfer';
  date: string;
  status: 'Pending' | 'Approved' | 'Adjusted';
  balance: number;
}

export class SalaryOfflineManager {
  private adapter: StorageAdapter;
  private outbox: SyncOutbox;
  private syncEngine: SyncEngine;

  constructor(customAdapter?: StorageAdapter) {
    this.adapter = getStorageAdapter(customAdapter);
    this.outbox = new SyncOutbox(this.adapter);
    this.syncEngine = new SyncEngine(this.adapter);
  }

  /**
   * Encrypts and saves an employee salary record locally
   */
  async saveEncryptedSalary(
    header: SalaryRecordHeader,
    components: EmployeeSalaryComponents,
    encryptionKey: CryptoKey,
    keyId: string
  ): Promise<EncryptedSalaryRecord> {
    // Authenticated encryption of confidential components (bank details, deductions, allowances)
    const envelope = await encryptPayload(components, encryptionKey, keyId);

    const record: EncryptedSalaryRecord = {
      header,
      encryptedEnvelope: envelope,
      _offlineMeta: {
        _syncStatus: header.status === 'Draft' ? 'draft' : 'sync_pending',
        _lastSavedLocally: new Date().toISOString(),
      },
    };

    // Store in secure local records store
    await this.adapter.set(STORES.RECORDS, `salary:${header.id}`, record);

    // If submitted, enqueue outbox operation containing public header and encrypted envelope
    if (header.status !== 'Draft') {
      await this.outbox.enqueue({
        branchId: header.branchId,
        module: 'salary',
        entityType: 'salary_disbursement',
        entityId: header.id,
        action: 'submit_approval',
        clientRev: 1,
        payload: {
          header,
          encryptedEnvelope: envelope,
        },
      });
    }

    return record;
  }

  /**
   * Retrieves and decrypts a salary record for authorized roles
   */
  async getDecryptedSalary(
    salaryId: string,
    decryptionKey: CryptoKey,
    userRole: string
  ): Promise<{
    header: SalaryRecordHeader;
    components: EmployeeSalaryComponents;
  } | null> {
    // Role check: Only authorized roles can decrypt salary details
    const authorizedRoles = ['superadmin', 'admin', 'principal', 'branch', 'branch_manager', 'auditor'];
    if (!authorizedRoles.includes(userRole.toLowerCase())) {
      throw new Error(`Unauthorized role '${userRole}': cannot view confidential salary particulars.`);
    }

    const record = await this.adapter.get<EncryptedSalaryRecord>(STORES.RECORDS, `salary:${salaryId}`);
    if (!record) return null;

    const components = await decryptPayload<EmployeeSalaryComponents>(record.encryptedEnvelope, decryptionKey);

    return {
      header: record.header,
      components,
    };
  }

  /**
   * Creates an E2EE Approval Package for payroll batch requiring Principal / Admin approval
   */
  async createSalaryApprovalPackage(
    branchId: string,
    month: string,
    totalDisbursement: number,
    salaryBreakdowns: Array<{ header: SalaryRecordHeader; components: EmployeeSalaryComponents }>,
    approverKey: CryptoKey,
    keyId: string
  ): Promise<ProtectedApprovalPackage<{ branchId: string; month: string; totalDisbursement: number; count: number }, any>> {
    const publicHeader = {
      branchId,
      month,
      totalDisbursement,
      count: salaryBreakdowns.length,
    };

    return createProtectedApprovalPackage(
      publicHeader,
      salaryBreakdowns,
      approverKey,
      keyId
    );
  }

  public getOutbox(): SyncOutbox {
    return this.outbox;
  }

  public getSyncEngine(): SyncEngine {
    return this.syncEngine;
  }
}

