/**
 * SGPC LedgerLink ERP - Google Sheets Advance Integration Engine
 *
 * Implements high-speed synchronization between Google Sheets and Advance Hub.
 * Features:
 * - Direct Google Sheet URL extraction (sheet ID & gid)
 * - Intelligent column matching (Party, Date, Amount, Purpose, Budget Head, Mode, Ref No, Adjusted)
 * - Dual-party matching (Parties master & Employee master)
 * - Automatic party creation for unlisted beneficiaries
 * - Duplicate advance prevention
 * - Full audit-ready validation report
 * - Auto-connected pipeline: Advance -> Expense/Adjustment -> Budget Actuals -> Reports
 */

import { format, isValid, parse, parseISO } from 'date-fns';
import type { Party, Employee, Advance } from './types';

export interface AdvanceGoogleSheetConfig {
  sheetUrl: string;
  targetStatus: 'Approved' | 'Draft';
  defaultBankAccountId?: string;
  defaultBudgetHead?: string;
  autoCreateMissingParties: boolean;
  skipDuplicates: boolean;
}

const ADVANCE_SHEET_CONFIG_KEY = 'sgpc_advance_google_sheet_config';

export function getSavedAdvanceGoogleSheetConfig(): Partial<AdvanceGoogleSheetConfig> | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(ADVANCE_SHEET_CONFIG_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveAdvanceGoogleSheetConfig(config: Partial<AdvanceGoogleSheetConfig>): void {
  if (typeof window === 'undefined') return;
  try {
    const existing = getSavedAdvanceGoogleSheetConfig() || {};
    localStorage.setItem(
      ADVANCE_SHEET_CONFIG_KEY,
      JSON.stringify({ ...existing, ...config, updatedAt: new Date().toISOString() })
    );
  } catch (e) {
    console.warn('Failed to save Google Sheet Advance config to localStorage:', e);
  }
}

export function parseGoogleSheetUrl(url: string): { sheetId: string | null; gid: string | null } {
  if (!url || typeof url !== 'string') return { sheetId: null, gid: null };
  const clean = url.trim();

  // Pattern 1: Standard view/edit URL
  const matchId = clean.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  const sheetId = matchId ? matchId[1] : null;

  // Pattern 2: GID query parameter or hash
  const matchGidHash = clean.match(/[#&?]gid=([0-9]+)/);
  const gid = matchGidHash ? matchGidHash[1] : '0';

  return { sheetId, gid };
}

export function buildGoogleSheetCsvUrl(sheetId: string, gid: string = '0'): string {
  return `https://docs.google.com/spreadsheets/d/${sheetId}/export?format=csv&gid=${gid}`;
}

export interface ValidatedAdvanceRecord {
  rowNumber: number;
  partyName: string;
  matchedPartyId?: string;
  matchedPartyName?: string;
  matchedEmployeeId?: string;
  isNewParty: boolean;
  date: string; // ISO yyyy-MM-dd
  amount: number;
  purpose: string;
  budget: string;
  budgetHeadId?: string;
  paymentMode: 'Cash' | 'Bank' | 'Cheque' | 'Online';
  refNo: string;
  adjustedAmount: number;
  balance: number;
  isDuplicate: boolean;
  duplicateReason?: string;
  isValid: boolean;
  errors: string[];
  warnings: string[];
  raw: Record<string, unknown>;
}

export interface AdvanceSheetValidationReport {
  records: ValidatedAdvanceRecord[];
  totalRows: number;
  validRows: number;
  invalidRows: number;
  totalAdvanceAmount: number;
  totalAdjustedAmount: number;
  netBalance: number;
  matchedPartiesCount: number;
  newPartiesCount: number;
  duplicateWarningCount: number;
  columnMapping: Record<string, string>;
}

function normalizeHeader(h: string): string {
  return (h || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .trim();
}

function parseCurrencyOrNumber(val: any): number {
  if (val === null || val === undefined || val === '') return 0;
  if (typeof val === 'number') return isNaN(val) ? 0 : val;
  const str = String(val).replace(/₹|,|\s|\$/g, '').trim();
  const num = parseFloat(str);
  return isNaN(num) ? 0 : Math.round(num * 100) / 100;
}

function parseFlexibleDate(val: any): string | null {
  if (!val) return null;
  if (val instanceof Date && isValid(val)) {
    return format(val, 'yyyy-MM-dd');
  }

  const str = String(val).trim();
  if (!str) return null;

  // Try direct ISO
  const isoParsed = parseISO(str);
  if (isValid(isoParsed)) {
    return format(isoParsed, 'yyyy-MM-dd');
  }

  // Try common date formats
  const candidateFormats = [
    'yyyy-MM-dd',
    'dd/MM/yyyy',
    'dd-MM-yyyy',
    'MM/dd/yyyy',
    'd/M/yyyy',
    'd-M-yyyy',
    'dd.MM.yyyy',
    'yyyy/MM/dd',
    'dd MMM yyyy',
    'dd-MMM-yyyy',
  ];

  for (const fmt of candidateFormats) {
    try {
      const p = parse(str, fmt, new Date());
      if (isValid(p) && p.getFullYear() > 1990 && p.getFullYear() < 2100) {
        return format(p, 'yyyy-MM-dd');
      }
    } catch {
      // Continue next format
    }
  }

  return null;
}

export function detectAdvanceColumns(rows: any[]): Record<string, string> {
  if (!rows || rows.length === 0) return {};
  const sample = rows[0];
  const keys = Object.keys(sample);

  const mapping: Record<string, string> = {
    party: '',
    date: '',
    amount: '',
    purpose: '',
    budget: '',
    paymentMode: '',
    refNo: '',
    adjustedAmount: '',
  };

  const partyHints = ['party', 'partyname', 'name', 'employee', 'employeename', 'staff', 'staffname', 'beneficiary', 'beneficiaryname', 'account', 'person', 'recipient'];
  const dateHints = ['date', 'advancedate', 'paymentdate', 'sanctiondate', 'voucherdate', 'entrydate', 'txndate'];
  const amountHints = ['advanceamount', 'amount', 'advance', 'sanctionedamount', 'netadvance', 'totaladvance', 'inflow', 'total'];
  const purposeHints = ['purpose', 'description', 'particulars', 'narration', 'remarks', 'reason', 'details', 'item'];
  const budgetHints = ['budget', 'budgethead', 'head', 'grant', 'category', 'department', 'fund'];
  const modeHints = ['mode', 'paymentmode', 'paymenttype', 'type', 'instrument', 'cashbank'];
  const refHints = ['ref', 'reference', 'refno', 'referenceno', 'chequeno', 'voucherno', 'txnid', 'transactionno'];
  const adjustedHints = ['adjusted', 'adjustedamount', 'deducted', 'deduction', 'settled', 'recovered'];

  keys.forEach((key) => {
    const norm = normalizeHeader(key);
    if (!mapping.party && partyHints.some((h) => norm === h || norm.includes(h))) mapping.party = key;
    if (!mapping.date && dateHints.some((h) => norm === h || norm.includes(h))) mapping.date = key;
    if (!mapping.amount && amountHints.some((h) => norm === h || norm.includes(h))) mapping.amount = key;
    if (!mapping.purpose && purposeHints.some((h) => norm === h || norm.includes(h))) mapping.purpose = key;
    if (!mapping.budget && budgetHints.some((h) => norm === h || norm.includes(h))) mapping.budget = key;
    if (!mapping.paymentMode && modeHints.some((h) => norm === h || norm.includes(h))) mapping.paymentMode = key;
    if (!mapping.refNo && refHints.some((h) => norm === h || norm.includes(h))) mapping.refNo = key;
    if (!mapping.adjustedAmount && adjustedHints.some((h) => norm === h || norm.includes(h))) mapping.adjustedAmount = key;
  });

  return mapping;
}

export function validateAndParseAdvanceSheetRows(
  rows: any[],
  parties: Party[] = [],
  employees: Employee[] = [],
  existingAdvances: Advance[] = [],
  options?: {
    defaultBudgetHead?: string;
    autoCreateMissingParties?: boolean;
    skipDuplicates?: boolean;
  }
): AdvanceSheetValidationReport {
  if (!rows || rows.length === 0) {
    return {
      records: [],
      totalRows: 0,
      validRows: 0,
      invalidRows: 0,
      totalAdvanceAmount: 0,
      totalAdjustedAmount: 0,
      netBalance: 0,
      matchedPartiesCount: 0,
      newPartiesCount: 0,
      duplicateWarningCount: 0,
      columnMapping: {},
    };
  }

  const columnMapping = detectAdvanceColumns(rows);
  const validatedRecords: ValidatedAdvanceRecord[] = [];

  let totalAdvanceAmount = 0;
  let totalAdjustedAmount = 0;
  let validRowsCount = 0;
  let invalidRowsCount = 0;
  let matchedPartiesCount = 0;
  let newPartiesCount = 0;
  let duplicateWarningCount = 0;

  // Normalized lookup maps for high performance
  const partyMapByName = new Map<string, Party>();
  parties.forEach((p) => {
    if (p.name) partyMapByName.set(p.name.trim().toLowerCase(), p);
  });

  const employeeMapByName = new Map<string, Employee>();
  const employeeMapBySrNo = new Map<string, Employee>();
  const employeeMapByBio = new Map<string, Employee>();

  employees.forEach((e) => {
    if (e.name) employeeMapByName.set(e.name.trim().toLowerCase(), e);
    if (e.srNo) employeeMapBySrNo.set(String(e.srNo).trim(), e);
    if (e.biometricId) employeeMapByBio.set(String(e.biometricId).trim(), e);
  });

  rows.forEach((rawRow, index) => {
    const rowNumber = index + 2; // +1 for 1-based, +1 for header row
    const errors: string[] = [];
    const warnings: string[] = [];

    // Extract fields using mapped keys or fallback checks
    const rawPartyName = String(
      (columnMapping.party && rawRow[columnMapping.party]) ||
      rawRow['Party'] ||
      rawRow['Name'] ||
      rawRow['Employee'] ||
      rawRow['Beneficiary'] ||
      ''
    ).trim();

    const rawDate = (columnMapping.date && rawRow[columnMapping.date]) || rawRow['Date'] || rawRow['Advance Date'];
    const rawAmount = (columnMapping.amount && rawRow[columnMapping.amount]) || rawRow['Amount'] || rawRow['Advance Amount'];
    const rawPurpose = String(
      (columnMapping.purpose && rawRow[columnMapping.purpose]) ||
      rawRow['Purpose'] ||
      rawRow['Description'] ||
      rawRow['Particulars'] ||
      ''
    ).trim();

    const rawBudget = String(
      (columnMapping.budget && rawRow[columnMapping.budget]) ||
      rawRow['Budget'] ||
      rawRow['Budget Head'] ||
      options?.defaultBudgetHead ||
      'General Fund'
    ).trim();

    const rawMode = String(
      (columnMapping.paymentMode && rawRow[columnMapping.paymentMode]) ||
      rawRow['Payment Mode'] ||
      rawRow['Mode'] ||
      'Bank'
    ).trim();

    const rawRef = String(
      (columnMapping.refNo && rawRow[columnMapping.refNo]) ||
      rawRow['Ref No'] ||
      rawRow['Reference'] ||
      rawRow['Cheque No'] ||
      ''
    ).trim();

    const rawAdjusted = (columnMapping.adjustedAmount && rawRow[columnMapping.adjustedAmount]) || rawRow['Adjusted Amount'] || rawRow['Adjusted'] || 0;

    // 1. Party / Employee Matching
    if (!rawPartyName) {
      errors.push('Party or Employee name is missing.');
    }

    const cleanPartyName = rawPartyName.toLowerCase();
    let matchedParty = partyMapByName.get(cleanPartyName);
    let matchedEmployee: Employee | undefined;

    // If not directly matched to party, attempt employee match
    if (!matchedParty) {
      matchedEmployee = employeeMapByName.get(cleanPartyName);
      if (!matchedEmployee) {
        // Try Sr. No or Biometric ID match if name looks numeric or formatted
        const numericMatch = rawPartyName.match(/\d+/);
        if (numericMatch) {
          matchedEmployee = employeeMapBySrNo.get(numericMatch[0]) || employeeMapByBio.get(numericMatch[0]);
        }
      }

      // Check if employee has an associated party
      if (matchedEmployee) {
        const empParty = parties.find(
          (p) => p.name.trim().toLowerCase() === matchedEmployee!.name.trim().toLowerCase()
        );
        if (empParty) matchedParty = empParty;
      }
    }

    let isNewParty = false;
    const matchedPartyId = matchedParty?.id;
    const matchedPartyName = matchedParty?.name || (matchedEmployee ? matchedEmployee.name : rawPartyName);

    if (matchedParty) {
      matchedPartiesCount++;
    } else if (matchedEmployee) {
      matchedPartiesCount++;
      warnings.push(`Matched to staff member '${matchedEmployee.name}'. A party record will be linked automatically.`);
    } else {
      isNewParty = true;
      newPartiesCount++;
      if (options?.autoCreateMissingParties !== false) {
        warnings.push(`Party '${rawPartyName}' not in master registry; will be created automatically.`);
      } else {
        errors.push(`Party '${rawPartyName}' is not registered in Beneficiaries master.`);
      }
    }

    // 2. Date parsing
    const parsedDate = parseFlexibleDate(rawDate) || format(new Date(), 'yyyy-MM-dd');
    if (!rawDate) {
      warnings.push(`Date was empty; defaulting to today (${parsedDate}).`);
    }

    // 3. Amount parsing
    const advanceAmount = parseCurrencyOrNumber(rawAmount);
    if (advanceAmount <= 0) {
      errors.push(`Advance amount must be greater than 0 (found: ${rawAmount || '0'}).`);
    }

    // 4. Adjusted amount parsing
    const adjustedAmount = parseCurrencyOrNumber(rawAdjusted);
    if (adjustedAmount < 0) {
      errors.push(`Adjusted amount cannot be negative (found: ${adjustedAmount}).`);
    }
    if (adjustedAmount > advanceAmount) {
      warnings.push(`Adjusted amount (₹${adjustedAmount}) exceeds total advance (₹${advanceAmount}).`);
    }

    const netBalance = Math.max(0, advanceAmount - adjustedAmount);

    // 5. Purpose & Category
    const purpose = rawPurpose || `Advance disbursed to ${matchedPartyName || rawPartyName}`;
    const budget = rawBudget || 'General Fund';

    // 6. Payment Mode normalization
    let paymentMode: 'Cash' | 'Bank' | 'Cheque' | 'Online' = 'Bank';
    const normMode = rawMode.toLowerCase();
    if (normMode.includes('cash')) paymentMode = 'Cash';
    else if (normMode.includes('cheque') || normMode.includes('check')) paymentMode = 'Cheque';
    else if (normMode.includes('online') || normMode.includes('upi') || normMode.includes('neft') || normMode.includes('rtgs')) paymentMode = 'Online';
    else paymentMode = 'Bank';

    // 7. Duplicate Detection
    let isDuplicate = false;
    let duplicateReason: string | undefined;

    const existingMatch = existingAdvances.find((adv) => {
      // If Ref No matches and is non-empty
      if (rawRef && adv.description?.includes(rawRef)) return true;
      // Or exact same party, date, and amount
      const advDate = adv.date ? adv.date.split('T')[0] : '';
      const partyMatch = adv.partyId === matchedPartyId || adv.description?.toLowerCase().includes(cleanPartyName);
      return partyMatch && advDate === parsedDate && Math.abs((adv.amount || 0) - advanceAmount) < 0.01;
    });

    if (existingMatch) {
      isDuplicate = true;
      duplicateReason = `Matches existing advance record (ID: ${existingMatch.id.slice(0, 8)}..., Amount: ₹${existingMatch.amount}).`;
      duplicateWarningCount++;
      warnings.push(`Possible duplicate: ${duplicateReason}`);
    }

    const isValidRow = errors.length === 0;
    if (isValidRow) {
      validRowsCount++;
      totalAdvanceAmount += advanceAmount;
      totalAdjustedAmount += adjustedAmount;
    } else {
      invalidRowsCount++;
    }

    validatedRecords.push({
      rowNumber,
      partyName: rawPartyName,
      matchedPartyId,
      matchedPartyName,
      matchedEmployeeId: matchedEmployee?.id,
      isNewParty,
      date: parsedDate,
      amount: advanceAmount,
      purpose,
      budget,
      paymentMode,
      refNo: rawRef,
      adjustedAmount,
      balance: netBalance,
      isDuplicate,
      duplicateReason,
      isValid: isValidRow,
      errors,
      warnings,
      raw: rawRow,
    });
  });

  return {
    records: validatedRecords,
    totalRows: rows.length,
    validRows: validRowsCount,
    invalidRows: invalidRowsCount,
    totalAdvanceAmount,
    totalAdjustedAmount,
    netBalance: Math.max(0, totalAdvanceAmount - totalAdjustedAmount),
    matchedPartiesCount,
    newPartiesCount,
    duplicateWarningCount,
    columnMapping,
  };
}
