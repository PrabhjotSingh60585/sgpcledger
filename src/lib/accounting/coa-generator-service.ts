/**
 * SGPC Ledger — Institutional Chart of Accounts (COA) Generator & Tally XML Exporter
 * 
 * Rules:
 * 1. Generates accounting masters directly from SGPC Ledger:
 *    - Approved Punjabi Budget: Original Punjabi income and expenditure heads
 *    - Vendor Master: Individual supplier & creditor ledgers (Sundry Creditors)
 *    - Staff Directory: Staff payable (Current Liabilities) and advances (Loans & Advances - Assets)
 *    - Beneficiary Master: Purpose-based accounts (Scholarships, Grants, Welfare recipients)
 *    - Bank Accounts: Management, daily expenses, FDRs (Bank Accounts / Deposits)
 *    - Fee Structure: Fee income & receivables (Direct Incomes / Current Assets)
 *    - Statutory Deductions: EPF, ESI, TDS (Current Liabilities)
 *    - System Control Accounts: Cash custody, clearing, and reconciliation accounts
 * 
 * 2. Only Income & Expenditure budget ledger names follow the original Punjabi budget naming rule.
 *    Other ledgers preserve their respective ERP master names (Vendors, Staff, Banks).
 * 
 * 3. Two Modes:
 *    - Mode A: Existing Tally Company (maps to existing, exports missing/incremental only)
 *    - Mode B: New Tally Company (complete new COA XML generation with groups & ledgers)
 * 
 * 4. Tally XML Export:
 *    - Full Punjabi Unicode preservation (UTF-8 encoding with standard XML escaping)
 *    - Valid Tally <ENVELOPE> hierarchy with standard Tally parent groups
 *    - Duplicate prevention & validation
 */

import { SGPC_OFFICIAL_ACCOUNT_HEADS } from '@/app/dashboard/budgets/budget-master-heads';
import type { BudgetMasterHead } from '@/types/budget-builder';
import type { Party, Employee } from '@/lib/types';

export type CoaMasterSource =
  | 'punjabi_budget_income'
  | 'punjabi_budget_expense'
  | 'vendor'
  | 'staff_payable'
  | 'staff_advance'
  | 'beneficiary'
  | 'bank_account'
  | 'statutory_liability'
  | 'control_account';

export type TallyParentGroup =
  | 'Direct Incomes'
  | 'Indirect Incomes'
  | 'Direct Expenses'
  | 'Indirect Expenses'
  | 'Sundry Creditors'
  | 'Sundry Debtors'
  | 'Current Liabilities'
  | 'Loans & Advances (Asset)'
  | 'Bank Accounts'
  | 'Cash-in-Hand'
  | 'Deposits (Asset)'
  | 'Duties & Taxes'
  | 'Suspense Account';

export interface GeneratedCoaLedger {
  id: string;
  ledgerName: string; // Exact ERP name (Punjabi for budget heads, ERP name for vendors/staff/banks)
  sourceRecordId: string;
  sourceType: CoaMasterSource;
  parentGroup: TallyParentGroup;
  openingBalance: number;
  balanceType: 'Dr' | 'Cr';
  existingTallyLedger?: string;
  generationStatus: 'new' | 'existing' | 'conflict';
  mappingStatus: 'confirmed' | 'pending';
  isExcluded?: boolean;
  panGstin?: string;
  accountNumber?: string;
  ifscCode?: string;
}

export interface CoaGenerationOptions {
  includePunjabiBudget?: boolean;
  includeVendors?: boolean;
  includeStaffPayables?: boolean;
  includeStaffAdvances?: boolean;
  includeBeneficiaries?: boolean;
  includeBankAccounts?: boolean;
  includeStatutoryLiabilities?: boolean;
  includeControlAccounts?: boolean;
}

export interface CoaGenerationSummary {
  punjabiBudgetCount: number;
  vendorCount: number;
  staffPayableCount: number;
  staffAdvanceCount: number;
  beneficiaryCount: number;
  bankCount: number;
  statutoryCount: number;
  controlCount: number;
  totalSelectedRecords: number;
  newLedgersCount: number;
  existingLedgersCount: number;
}

/** Standard System Control Accounts required for double-entry equilibrium */
export const DEFAULT_CONTROL_ACCOUNTS: Array<{ name: string; group: TallyParentGroup; balType: 'Dr' | 'Cr' }> = [
  { name: 'Cash in Hand (General Golak & Counter)', group: 'Cash-in-Hand', balType: 'Dr' },
  { name: 'Head Cashier Custody A/c', group: 'Cash-in-Hand', balType: 'Dr' },
  { name: 'Student Fee Clearing Account', group: 'Suspense Account', balType: 'Dr' },
  { name: 'Online Gateway Settlement Transit', group: 'Bank Accounts', balType: 'Dr' },
  { name: 'Salary Disbursement Clearing Account', group: 'Current Liabilities', balType: 'Cr' },
  { name: 'Inter-Branch Transfer Transit', group: 'Suspense Account', balType: 'Dr' },
];

/** Standard Statutory Deduction Liability Accounts */
export const DEFAULT_STATUTORY_ACCOUNTS: Array<{ name: string; group: TallyParentGroup; balType: 'Dr' | 'Cr' }> = [
  { name: 'EPF Payable (Employee & Employer)', group: 'Duties & Taxes', balType: 'Cr' },
  { name: 'ESI Payable', group: 'Duties & Taxes', balType: 'Cr' },
  { name: 'TDS Payable (Contractors & Professionals)', group: 'Duties & Taxes', balType: 'Cr' },
  { name: 'Professional Tax Payable', group: 'Duties & Taxes', balType: 'Cr' },
];

/**
 * Generates the complete institutional Chart of Accounts from authoritative ERP masters.
 */
export function generateInstitutionalCoa(params: {
  customBudgetHeads?: BudgetMasterHead[];
  parties?: Party[];
  employees?: Employee[];
  bankDetails?: any[];
  existingTallyLedgers?: Array<{ name: string; group?: string }>;
  options?: CoaGenerationOptions;
}): {
  ledgers: GeneratedCoaLedger[];
  summary: CoaGenerationSummary;
} {
  const {
    customBudgetHeads,
    parties = [],
    employees = [],
    bankDetails = [],
    existingTallyLedgers = [],
    options = {
      includePunjabiBudget: true,
      includeVendors: true,
      includeStaffPayables: true,
      includeStaffAdvances: true,
      includeBeneficiaries: true,
      includeBankAccounts: true,
      includeStatutoryLiabilities: true,
      includeControlAccounts: true,
    },
  } = params;

  const existingMap = new Map<string, string>();
  existingTallyLedgers.forEach(l => existingMap.set(l.name.toLowerCase().trim(), l.group || ''));

  const ledgers: GeneratedCoaLedger[] = [];
  const seenNames = new Set<string>();

  const checkStatus = (name: string): { status: 'new' | 'existing'; existingName?: string } => {
    const key = name.toLowerCase().trim();
    if (existingMap.has(key)) {
      return { status: 'existing', existingName: name };
    }
    return { status: 'new' };
  };

  // 1. Approved Punjabi Budget Heads (Income & Expenditure)
  let punjabiBudgetCount = 0;
  if (options.includePunjabiBudget !== false) {
    const masterHeads = customBudgetHeads && customBudgetHeads.length > 0
      ? customBudgetHeads
      : SGPC_OFFICIAL_ACCOUNT_HEADS;

    masterHeads.forEach(head => {
      const purePunjabiName = head.punjabiName.trim();
      if (!purePunjabiName || seenNames.has(purePunjabiName.toLowerCase())) return;
      seenNames.add(purePunjabiName.toLowerCase());

      const isIncome = head.category === 'income';
      const parentGroup: TallyParentGroup = isIncome ? 'Direct Incomes' : 'Indirect Expenses';
      const balanceType = isIncome ? 'Cr' : 'Dr';
      const { status, existingName } = checkStatus(purePunjabiName);

      ledgers.push({
        id: `coa-bh-${head.headCode.toLowerCase()}`,
        ledgerName: purePunjabiName,
        sourceRecordId: head.headId,
        sourceType: isIncome ? 'punjabi_budget_income' : 'punjabi_budget_expense',
        parentGroup,
        openingBalance: 0,
        balanceType,
        existingTallyLedger: existingName,
        generationStatus: status,
        mappingStatus: status === 'existing' ? 'confirmed' : 'pending',
      });
      punjabiBudgetCount++;
    });
  }

  // 2. Vendor Master (Sundry Creditors)
  let vendorCount = 0;
  if (options.includeVendors !== false) {
    const vendors = parties.filter(p => !p.type || p.type.toLowerCase() === 'vendor' || p.type.toLowerCase() === 'supplier');
    vendors.forEach(vendor => {
      const name = vendor.name?.trim();
      if (!name || seenNames.has(name.toLowerCase())) return;
      seenNames.add(name.toLowerCase());

      const { status, existingName } = checkStatus(name);
      ledgers.push({
        id: `coa-vnd-${vendor.id}`,
        ledgerName: name,
        sourceRecordId: String(vendor.id),
        sourceType: 'vendor',
        parentGroup: 'Sundry Creditors',
        openingBalance: Number((vendor as any).outstandingBalance || (vendor as any).openingBalance || 0),
        balanceType: 'Cr',
        existingTallyLedger: existingName,
        generationStatus: status,
        mappingStatus: status === 'existing' ? 'confirmed' : 'pending',
        panGstin: vendor.gstin || vendor.pan,
      });
      vendorCount++;
    });
  }

  // 3. Staff Directory: Staff Payables & Advances
  let staffPayableCount = 0;
  let staffAdvanceCount = 0;
  if (options.includeStaffPayables !== false || options.includeStaffAdvances !== false) {
    employees.forEach(emp => {
      const staffName = emp.name?.trim() || `Staff ${emp.id}`;

      // Staff-wise Salary Payable
      if (options.includeStaffPayables !== false) {
        const payableName = `Salary Payable - ${staffName} (${emp.id})`;
        if (!seenNames.has(payableName.toLowerCase())) {
          seenNames.add(payableName.toLowerCase());
          const { status, existingName } = checkStatus(payableName);
          ledgers.push({
            id: `coa-stf-pay-${emp.id}`,
            ledgerName: payableName,
            sourceRecordId: String(emp.id),
            sourceType: 'staff_payable',
            parentGroup: 'Current Liabilities',
            openingBalance: 0,
            balanceType: 'Cr',
            existingTallyLedger: existingName,
            generationStatus: status,
            mappingStatus: status === 'existing' ? 'confirmed' : 'pending',
          });
          staffPayableCount++;
        }
      }

      // Staff-wise Advance Ledger
      if (options.includeStaffAdvances !== false) {
        const advanceName = `Staff Advance - ${staffName} (${emp.id})`;
        if (!seenNames.has(advanceName.toLowerCase())) {
          seenNames.add(advanceName.toLowerCase());
          const { status, existingName } = checkStatus(advanceName);
          ledgers.push({
            id: `coa-stf-adv-${emp.id}`,
            ledgerName: advanceName,
            sourceRecordId: String(emp.id),
            sourceType: 'staff_advance',
            parentGroup: 'Loans & Advances (Asset)',
            openingBalance: 0,
            balanceType: 'Dr',
            existingTallyLedger: existingName,
            generationStatus: status,
            mappingStatus: status === 'existing' ? 'confirmed' : 'pending',
          });
          staffAdvanceCount++;
        }
      }
    });
  }

  // 4. Beneficiary Master (Scholarships, Grants, Welfare recipients)
  let beneficiaryCount = 0;
  if (options.includeBeneficiaries !== false) {
    const beneficiaries = parties.filter(p => p.type && (p.type.toLowerCase().includes('beneficiary') || p.type.toLowerCase().includes('scholarship') || p.type.toLowerCase().includes('grantee')));
    beneficiaries.forEach(ben => {
      const name = ben.name?.trim();
      if (!name || seenNames.has(name.toLowerCase())) return;
      seenNames.add(name.toLowerCase());

      const { status, existingName } = checkStatus(name);
      ledgers.push({
        id: `coa-ben-${ben.id}`,
        ledgerName: name,
        sourceRecordId: String(ben.id),
        sourceType: 'beneficiary',
        parentGroup: 'Current Liabilities',
        openingBalance: 0,
        balanceType: 'Cr',
        existingTallyLedger: existingName,
        generationStatus: status,
        mappingStatus: status === 'existing' ? 'confirmed' : 'pending',
      });
      beneficiaryCount++;
    });
  }

  // 5. Bank Accounts
  let bankCount = 0;
  if (options.includeBankAccounts !== false) {
    bankDetails.forEach(b => {
      const bankName = `${b.bankName || 'Bank'} - ${String(b.accountNumber || '').slice(-4)}`;
      if (!bankName || seenNames.has(bankName.toLowerCase())) return;
      seenNames.add(bankName.toLowerCase());

      const isFdr = /fdr|fixed\s*deposit/i.test(b.accountType || '') || /fdr/i.test(b.bankName || '');
      const parentGroup: TallyParentGroup = isFdr ? 'Deposits (Asset)' : 'Bank Accounts';
      const { status, existingName } = checkStatus(bankName);

      ledgers.push({
        id: `coa-bnk-${b.id}`,
        ledgerName: bankName,
        sourceRecordId: String(b.id),
        sourceType: 'bank_account',
        parentGroup,
        openingBalance: Number(b.openingBalance || b.currentBalance || 0),
        balanceType: 'Dr',
        existingTallyLedger: existingName,
        generationStatus: status,
        mappingStatus: status === 'existing' ? 'confirmed' : 'pending',
        accountNumber: b.accountNumber,
        ifscCode: b.ifscCode,
      });
      bankCount++;
    });
  }

  // 6. Statutory Liability Accounts
  let statutoryCount = 0;
  if (options.includeStatutoryLiabilities !== false) {
    DEFAULT_STATUTORY_ACCOUNTS.forEach(sa => {
      if (seenNames.has(sa.name.toLowerCase())) return;
      seenNames.add(sa.name.toLowerCase());
      const { status, existingName } = checkStatus(sa.name);
      ledgers.push({
        id: `coa-stat-${sa.name.replace(/\s+/g, '-').toLowerCase()}`,
        ledgerName: sa.name,
        sourceRecordId: sa.name,
        sourceType: 'statutory_liability',
        parentGroup: sa.group,
        openingBalance: 0,
        balanceType: sa.balType,
        existingTallyLedger: existingName,
        generationStatus: status,
        mappingStatus: status === 'existing' ? 'confirmed' : 'pending',
      });
      statutoryCount++;
    });
  }

  // 7. System Control Accounts
  let controlCount = 0;
  if (options.includeControlAccounts !== false) {
    DEFAULT_CONTROL_ACCOUNTS.forEach(ca => {
      if (seenNames.has(ca.name.toLowerCase())) return;
      seenNames.add(ca.name.toLowerCase());
      const { status, existingName } = checkStatus(ca.name);
      ledgers.push({
        id: `coa-ctrl-${ca.name.replace(/\s+/g, '-').toLowerCase()}`,
        ledgerName: ca.name,
        sourceRecordId: ca.name,
        sourceType: 'control_account',
        parentGroup: ca.group,
        openingBalance: 0,
        balanceType: ca.balType,
        existingTallyLedger: existingName,
        generationStatus: status,
        mappingStatus: status === 'existing' ? 'confirmed' : 'pending',
      });
      controlCount++;
    });
  }

  const totalSelectedRecords = ledgers.length;
  const newLedgersCount = ledgers.filter(l => l.generationStatus === 'new').length;
  const existingLedgersCount = ledgers.filter(l => l.generationStatus === 'existing').length;

  return {
    ledgers,
    summary: {
      punjabiBudgetCount,
      vendorCount,
      staffPayableCount,
      staffAdvanceCount,
      beneficiaryCount,
      bankCount,
      statutoryCount,
      controlCount,
      totalSelectedRecords,
      newLedgersCount,
      existingLedgersCount,
    },
  };
}

/** Escapes XML characters while strictly preserving Punjabi Unicode characters */
export function escapeTallyXml(value: string | number | undefined | null): string {
  if (value === undefined || value === null) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Builds standard, clean Tally XML Interchange format for importing Chart of Accounts.
 * Supports:
 * - 'complete': Full export of all generated masters
 * - 'missing_only': Exports only ledgers that do not already exist in Tally
 * - 'punjabi_budget_only': Exports only approved Punjabi income & expenditure heads
 */
export function buildTallyCoaXml(options: {
  ledgers: GeneratedCoaLedger[];
  companyName: string;
  exportMode?: 'complete' | 'missing_only' | 'punjabi_budget_only';
}): string {
  const { ledgers, companyName, exportMode = 'complete' } = options;

  let exportLedgers = ledgers.filter(l => !l.isExcluded);

  if (exportMode === 'missing_only') {
    exportLedgers = exportLedgers.filter(l => l.generationStatus === 'new');
  } else if (exportMode === 'punjabi_budget_only') {
    exportLedgers = exportLedgers.filter(l => l.sourceType === 'punjabi_budget_income' || l.sourceType === 'punjabi_budget_expense');
  }

  const ledgerBlocks = exportLedgers.map(l => {
    const openingBalVal = l.openingBalance || 0;
    const openingBalXml = openingBalVal !== 0
      ? `<OPENINGBALANCE>${openingBalVal > 0 && l.balanceType === 'Cr' ? `-${openingBalVal}` : openingBalVal}</OPENINGBALANCE>`
      : '';

    const gstinXml = l.panGstin ? `<PARTYGSTIN>${escapeTallyXml(l.panGstin)}</PARTYGSTIN>` : '';
    const bankXml = l.accountNumber ? `<BANKACCOUNTNUMBER>${escapeTallyXml(l.accountNumber)}</BANKACCOUNTNUMBER>` : '';

    return `                <TALLYMESSAGE xmlns:UDF="TallyUDF">
                    <LEDGER NAME="${escapeTallyXml(l.ledgerName)}" ACTION="Create">
                        <NAME.LIST>
                            <NAME>${escapeTallyXml(l.ledgerName)}</NAME>
                        </NAME.LIST>
                        <PARENT>${escapeTallyXml(l.parentGroup)}</PARENT>
                        <ISBILLWISEON>${l.sourceType === 'vendor' ? 'Yes' : 'No'}</ISBILLWISEON>
                        <AFFECTSSTOCK>No</AFFECTSSTOCK>
                        ${openingBalXml}
                        ${gstinXml}
                        ${bankXml}
                    </LEDGER>
                </TALLYMESSAGE>`;
  }).join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<!--
  SGPC Ledger — TallyPrime Chart of Accounts Master Export
  Company: ${escapeTallyXml(companyName)}
  Generated: ${new Date().toISOString()}
  Ledgers: ${exportLedgers.length}
  Encoding: UTF-8 (Preserving Punjabi Unicode)
-->
<ENVELOPE>
    <HEADER>
        <TALLYREQUEST>Import Data</TALLYREQUEST>
    </HEADER>
    <BODY>
        <IMPORTDATA>
            <REQUESTDESC>
                <REPORTNAME>All Masters</REPORTNAME>
                <STATICVARIABLES>
                    <SVCURRENTCOMPANY>${escapeTallyXml(companyName)}</SVCURRENTCOMPANY>
                </STATICVARIABLES>
            </REQUESTDESC>
            <REQUESTDATA>
${ledgerBlocks}
            </REQUESTDATA>
        </IMPORTDATA>
    </BODY>
</ENVELOPE>`;
}
