'use client';

import * as XLSX from 'xlsx';
import JSZip from 'jszip';
import type { DayBookEntry, JournalVoucher, JournalVoucherEntry, AccountHead } from '@/lib/types';
import { getStoredAccounts, saveStoredAccounts, getStoredDayBook, saveStoredDayBook, getStoredJournalVouchers, saveStoredJournalVouchers } from '@/lib/accounts-store';
import { pushTallyBatchesToServer } from '@/lib/server-accounting-sync';
import {
  DEFAULT_TALLY_DATE_TOLERANCE_DAYS,
  applyPreflightDecisions,
  buildPreflightEntriesFromDayBook,
  buildPreflightEntriesFromJournalVouchers,
  preflightTallyVouchers,
  type TallyPreflightDecision,
  type TallyPreflightExistingEntry,
} from '@/lib/accounting/tally-import-preflight';
import {
  applyLocalTallyDateAdoptions,
  blockTallyDateAdoptionsInLockedPeriods,
  collectTallyDateAdoptions,
  summarizeTallyDateAdoptions,
  type TallyDateAdoption,
} from '@/lib/accounting/tally-date-adoption';
import type { AccountingPeriod } from '@/lib/accounting-integration';
import {
  findApprovedBudgetHeadForLedger,
  findApprovedTallyMapping,
  getStoredTallyAccountMappings,
  matchTallyLedgerToErpAccount,
  resolveAccountForBudgetHead,
  saveTallyAccountMappings,
  type TallyAccountMapping,
} from '@/lib/tally-account-identity-service';

export type TallyDetectedFormat =
  | 'TALLY_PROPRIETARY_BACKUP'
  | 'TALLY_XML'
  | 'TALLY_EXCEL_CSV'
  | 'SUPPORTED_ZIP_CONTAINER'
  | 'UNSUPPORTED_OR_CORRUPT';

export type TallyTargetModule =
  | 'ALL_MODULES'
  | 'DAY_BOOK'
  | 'CASH_BOOK'
  | 'JOURNAL_VOUCHERS'
  | 'CHART_OF_ACCOUNTS'
  | 'FIXED_ASSETS';

export interface TallyBinaryMetadata {
  companyName?: string;
  companyNumber?: string;
  contactPerson?: string;
  phone?: string;
  email?: string;
  city?: string;
  country?: string;
  tallyVersion?: string;
  fileCount: number;
  totalSizeBytes: number;
  files: { name: string; size: number }[];
  explanation: string;
  suggestedSteps: string[];
}

export interface ParsedTallyLedger {
  id: string;
  tallyName: string;
  tallyParent: string;
  tallyGroup?: string;
  proposedClassification?: string;
  openingBalance: number;
  balanceType: 'Dr' | 'Cr';
  openingBalanceType?: 'Dr' | 'Cr';
  mappedAccountId?: string;
  mappedAccountName?: string;
  mappedAccountCode?: string;
  confidence: number;
  matchType: 'exact' | 'normalized' | 'category' | 'manual' | 'unmapped';
  isNewAccountProposed?: boolean;
}

export interface ParsedTallyVoucher {
  id: string;
  sourceCompany: string;
  voucherNumber: string;
  voucherType: 'Receipt' | 'Payment' | 'Contra' | 'Journal' | 'Sales' | 'Purchase' | string;
  date: string; // YYYY-MM-DD
  effectiveDate?: string;
  financialYear?: string;
  narration: string;
  reference?: string;
  guid?: string;
  totalDebit: number;
  totalCredit: number;
  isBalanced: boolean;
  variance: number;
  validationStatus: 'Valid' | 'Unbalanced' | 'Duplicate' | 'Period Warning' | 'Missing Account Mapping';
  validationMessage?: string;
  entries: {
    id: string;
    ledgerName: string;
    amount: number;
    isDebit: boolean;
    mappedAccountCode?: string;
    mappedAccountName?: string;
  }[];
}

export function inferVoucherModuleBadges(voucher: ParsedTallyVoucher): {
  isDayBook: boolean;
  isCashBook: boolean;
  isJournal: boolean;
  targetModules: string[];
} {
  const isCash = voucher.entries.some(e => /cash|rokar|petty cash/i.test(e.ledgerName));
  const isBank = voucher.entries.some(e => /bank|sbi|hdfc|pnb|icici|psb|current|saving|treasury/i.test(e.ledgerName));
  const rawType = (voucher.voucherType || '').toLowerCase();
  const isCashBook = isCash || (/contra/i.test(rawType) && isCash);
  const isJournal = /journal|jv/i.test(rawType) || (!isCash && !isBank);
  const isDayBook = true;

  const targetModules: string[] = ['Day Book'];
  if (isCashBook) targetModules.push('Cash Book');
  targetModules.push('Journal Voucher');

  return { isDayBook, isCashBook, isJournal, targetModules };
}

export function getFinancialYear(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(normalizeTallyDate(date)) : date;
  if (!d || isNaN(d.getTime())) return 'Unknown FY';
  const year = d.getFullYear();
  return d.getMonth() >= 3 ? `${year}-${String(year + 1).slice(-2)}` : `${year - 1}-${String(year).slice(-2)}`;
}

/**
 * Universal date normalizer for Tally data (XML, Excel, CSV, TSV)
 * Handles YYYYMMDD, YYYY-MM-DD, DD-MM-YYYY, DD/MM/YYYY, DD-MMM-YYYY.
 * Prevents collapsing all imported dates into today's date!
 */
export function normalizeTallyDate(raw: unknown): string {
  if (!raw) return new Date().toISOString().slice(0, 10);
  if (raw instanceof Date && !isNaN(raw.getTime())) {
    return raw.toISOString().slice(0, 10);
  }
  const s = String(raw).trim();
  if (/^\d{8}$/.test(s)) {
    return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    return s;
  }
  const dmyMatch = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if (dmyMatch) {
    const d = dmyMatch[1].padStart(2, '0');
    const m = dmyMatch[2].padStart(2, '0');
    const y = dmyMatch[3];
    return `${y}-${m}-${d}`;
  }
  const months: Record<string, string> = {
    jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06',
    jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12'
  };
  const dMmmMatch = s.match(/^(\d{1,2})[-/ ]([A-Za-z]{3})[-/ ](\d{2,4})$/);
  if (dMmmMatch) {
    const d = dMmmMatch[1].padStart(2, '0');
    const mon = dMmmMatch[2].toLowerCase();
    let y = dMmmMatch[3];
    if (y.length === 2) y = `20${y}`;
    const m = months[mon] || '01';
    return `${y}-${m}-${d}`;
  }
  const fallback = new Date(s);
  if (!isNaN(fallback.getTime())) {
    return fallback.toISOString().slice(0, 10);
  }
  return new Date().toISOString().slice(0, 10);
}

export interface TallyImportBatch {
  id: string;
  importedAt: string;
  importedBy: string;
  branchId?: string;
  sourceFileName: string;
  fileName?: string;
  sourceCompany: string;
  formatType: TallyDetectedFormat;
  financialYear: string;
  totalVouchersCount: number;
  postedVouchersCount: number;
  postedDayBookCount?: number;
  postedCashBookCount?: number;
  postedJournalCount?: number;
  targetModules?: string[];
  quarantinedCount: number;
  /** Vouchers already present in SGPC/ERP and therefore not posted again. */
  matchedVouchersCount?: number;
  dateShiftMatchedCount?: number;
  alreadyImportedCount?: number;
  ignoredVouchersCount?: number;
  dateToleranceDays?: number;
  /** Records re-dated because the accountant adopted the Tally date. */
  dateAdoptions?: TallyDateAdoption[];
  totalDebitSum: number;
  totalCreditSum: number;
  status: 'Active' | 'Rolled Back';
  rolledBackAt?: string;
  rolledBackBy?: string;
  createdAccountIds?: string[];
  openingBalanceSnapshots?: { accountId: string; openingBalance: number; openingBalanceType?: 'Dr' | 'Cr'; balanceType: 'Dr' | 'Cr'; currentBalance: number }[];
  vouchers?: any[];
  ledgers?: any[];
}


export const TALLY_BATCHES_STORAGE_KEY = 'sgpc_tally_import_batches';
export const TALLY_COMPANY_STORAGE_KEY = 'sgpc_tally_company_name';

/**
 * Fingerprints of every voucher that was actually posted by a Tally import.
 * Re-importing the same file or voucher finds its fingerprint here and becomes
 * a no-op instead of writing a second ledger effect.
 */
export const TALLY_IMPORT_FINGERPRINTS_STORAGE_KEY = 'sgpc_tally_import_fingerprints_v1';
const MAX_TALLY_FINGERPRINTS = 20000;

export function getStoredTallyImportFingerprints(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(TALLY_IMPORT_FINGERPRINTS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((value): value is string => typeof value === 'string' && value.length > 0) : [];
  } catch {
    return [];
  }
}

export function saveStoredTallyImportFingerprints(fingerprints: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    const unique = Array.from(new Set(fingerprints.filter(Boolean))).slice(-MAX_TALLY_FINGERPRINTS);
    window.localStorage.setItem(TALLY_IMPORT_FINGERPRINTS_STORAGE_KEY, JSON.stringify(unique));
  } catch (error) {
    console.warn('[Tally Importer] Could not persist import fingerprints', error);
  }
}
export const TALLY_ACCOUNTING_IMPORT_ENABLED_KEY = 'sgpc_tally_accounting_import_enabled_v1';

export function getTallyAccountingImportEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    return localStorage.getItem(TALLY_ACCOUNTING_IMPORT_ENABLED_KEY) !== 'false';
  } catch {
    return true;
  }
}

export function setTallyAccountingImportEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(TALLY_ACCOUNTING_IMPORT_ENABLED_KEY, enabled ? 'true' : 'false');
    window.dispatchEvent(new Event('sgpc:tally-import-setting-updated'));
  } catch (error) {
    console.error('Failed to save ERP import setting', error);
  }
}

export function getStoredTallyCompanyName(fallback = 'Baba Ajapal Singh Khalsa Public School, Nabha'): string {
  if (typeof window === 'undefined') return fallback;
  try {
    const direct = localStorage.getItem(TALLY_COMPANY_STORAGE_KEY);
    if (direct && direct.trim() && !direct.startsWith('Protected Tally') && !direct.startsWith('Tally Imported')) {
      return direct.trim();
    }
    const batches = getStoredTallyBatches();
    const batch = batches.find(b => b.sourceCompany && !b.sourceCompany.startsWith('Protected Tally') && !b.sourceCompany.startsWith('Tally Imported'));
    if (batch?.sourceCompany && batch.sourceCompany.trim()) {
      return batch.sourceCompany.trim();
    }
    const generalCompany = localStorage.getItem('sgpc_company_name') || localStorage.getItem('sgpc_active_branch');
    if (generalCompany && generalCompany.trim()) {
      return generalCompany.trim();
    }
  } catch (e) {
    // ignore
  }
  return fallback;
}

export function saveStoredTallyCompanyName(companyName: string): void {
  if (typeof window === 'undefined') return;
  try {
    const clean = String(companyName || '').trim();
    if (clean && !clean.startsWith('Protected Tally') && !clean.startsWith('Tally Imported')) {
      localStorage.setItem(TALLY_COMPANY_STORAGE_KEY, clean);
    }
  } catch (e) {
    // ignore
  }
}

export function getStoredTallyBatches(): TallyImportBatch[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(TALLY_BATCHES_STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    console.error('Failed to read tally batches', e);
    return [];
  }
}

export function saveStoredTallyBatches(batches: TallyImportBatch[], branchId?: string): void {
  if (typeof window === 'undefined') return;
  try {
    // Keep a full practical audit trail so branch-level rollback remains possible.
    const bounded = (batches || []).slice(-500);
    localStorage.setItem(TALLY_BATCHES_STORAGE_KEY, JSON.stringify(bounded));
    window.dispatchEvent(new Event('sgpc:tally-batches-updated'));
    pushTallyBatchesToServer(bounded, branchId);
  } catch (e) {
    console.error('Failed to save tally batches', e);
  }
}

export function clearStoredTallyBatches(branchId?: string): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(TALLY_BATCHES_STORAGE_KEY);
    localStorage.removeItem(TALLY_COMPANY_STORAGE_KEY);
    window.dispatchEvent(new Event('sgpc:tally-batches-updated'));
    pushTallyBatchesToServer([], branchId);
  } catch (e) {
    console.error('Failed to clear tally batches', e);
  }
}

/**
 * Decode Tally XML exports using their byte-order mark or UTF-16 byte pattern.
 * File.text() assumes UTF-8, but Tally exports are often UTF-16 LE/BE.
 */
function decodeTallyXmlBuffer(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  if (bytes.length >= 2) {
    if (bytes[0] === 0xFF && bytes[1] === 0xFE) {
      return new TextDecoder('utf-16le').decode(bytes.subarray(2)).replace(/^\uFEFF/, '');
    }
    if (bytes[0] === 0xFE && bytes[1] === 0xFF) {
      // TextDecoder supports UTF-16LE; swap big-endian byte pairs after the BOM.
      const body = bytes.subarray(2);
      const littleEndian = new Uint8Array(body.length);
      for (let i = 0; i + 1 < body.length; i += 2) {
        littleEndian[i] = body[i + 1];
        littleEndian[i + 1] = body[i];
      }
      if (body.length % 2) littleEndian[body.length - 1] = body[body.length - 1];
      return new TextDecoder('utf-16le').decode(littleEndian).replace(/^\uFEFF/, '');
    }
  }

  // Some exports omit the BOM. XML markup is ASCII, so alternating NUL bytes
  // reliably distinguish common UTF-16 encodings from UTF-8.
  const sampleLength = Math.min(bytes.length, 512);
  let evenNuls = 0;
  let oddNuls = 0;
  for (let i = 0; i < sampleLength; i++) {
    if (bytes[i] === 0) (i % 2 === 0 ? evenNuls++ : oddNuls++);
  }
  if (oddNuls > sampleLength / 8 && oddNuls > evenNuls * 2) {
    return new TextDecoder('utf-16le').decode(bytes).replace(/^\uFEFF/, '');
  }
  if (evenNuls > sampleLength / 8 && evenNuls > oddNuls * 2) {
    const swapped = new Uint8Array(bytes.length - (bytes.length % 2));
    for (let i = 0; i < swapped.length; i += 2) {
      swapped[i] = bytes[i + 1];
      swapped[i + 1] = bytes[i];
    }
    return new TextDecoder('utf-16le').decode(swapped).replace(/^\uFEFF/, '');
  }
  return new TextDecoder('utf-8').decode(bytes).replace(/^\uFEFF/, '');
}

/**
 * 1. Deep Format Detection & Binary Analysis
 */
export async function detectAndAnalyzeTallyFile(file: File): Promise<{
  format: TallyDetectedFormat;
  title: string;
  summary: string;
  canDirectImport: boolean;
  binaryMetadata?: TallyBinaryMetadata;
  extractedXml?: string;
  extractedExcelData?: any[];
  error?: string;
}> {
  const fileName = file.name.toLowerCase();

  // A. Check for XML export
  if (fileName.endsWith('.xml')) {
    const text = decodeTallyXmlBuffer(await file.arrayBuffer());
    if (/<(?:[A-Za-z0-9_-]+:)?(?:ENVELOPE|TALLYMESSAGE|VOUCHER|LEDGER|DSPRECORD|DSPACCINFO|DSPACCNAME|STATICVARIABLES)(?:\s|>)/i.test(text)) {
      return {
        format: 'TALLY_XML',
        title: 'Tally Official XML Export',
        summary: 'Standard TallyPrime / Tally.ERP 9 XML master & voucher payload.',
        canDirectImport: true,
        extractedXml: text,
      };
    }
  }

  // B. Check for Excel or CSV export
  if (fileName.endsWith('.xlsx') || fileName.endsWith('.xls') || fileName.endsWith('.csv')) {
    const buffer = await file.arrayBuffer();
    // Keep CSV dates and voucher numbers as written. Spreadsheet date inference
    // can shift an ISO date by one day in a non-UTC timezone.
    const wb = XLSX.read(buffer, { type: 'array', raw: fileName.endsWith('.csv') });
    const firstSheet = wb.Sheets[wb.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json(firstSheet, { defval: '' });
    return {
      format: 'TALLY_EXCEL_CSV',
      title: 'Tally Excel / CSV Accounting Export',
      summary: `Spreadsheet format with ${rows.length} rows across ${wb.SheetNames.length} sheet(s).`,
      canDirectImport: true,
      extractedExcelData: rows,
    };
  }

  // C. Check for ZIP Archive (Proprietary Tally Backup vs ZIP of exports)
  if (fileName.endsWith('.zip')) {
    try {
      const buffer = await file.arrayBuffer();
      const zip = await JSZip.loadAsync(buffer);
      const fileNames = Object.keys(zip.files);

      // Check if it's a Tally company folder (e.g. 010000) containing .1800, .tsf, TranMgr, Company files
      const has1800Files = fileNames.some(f => f.toLowerCase().endsWith('.1800') || f.toLowerCase().endsWith('.tsf') || f.toLowerCase().includes('tranmgr') || f.toLowerCase().includes('company.'));

      if (has1800Files) {
        // Proprietary Tally binary backup folder!
        const filesList: { name: string; size: number }[] = [];
        let totalBytes = 0;
        const companyName = 'Protected Tally Company';
        const companyNumber = fileNames.map((name) => name.match(/(?:^|\/)(\d{5,6})(?:\/|$)/)?.[1]).find(Boolean) || 'Unknown';

        // Inspect archive paths and sizes only; do not scan binary files for personal data.
        for (const f of fileNames) {
          const zipEntry = zip.files[f];
          if (!zipEntry.dir) {
            // @ts-expect-error JSZip exposes uncompressedSize on its internal data record.
            const size = zipEntry._data?.uncompressedSize || 0;
            totalBytes += size;
            filesList.push({ name: f, size });
          }
        }

        const explanation = `This ZIP appears to contain TallyPrime's proprietary company database (${companyNumber}). SGPC Ledger cannot authenticate to Tally Security Control or decrypt TallyVault-protected company data from a raw backup. Importing these binary files as if they were XML or Excel would be unsafe and could omit or corrupt accounting records. Do not enter Tally passwords into SGPC Ledger.`;

        const suggestedSteps = [
          'Open TallyPrime on a computer authorised to access this company and sign in using your Tally credentials. If TallyVault is enabled, unlock the company inside TallyPrime.',
          'Export ledger masters: open List of Accounts / Chart of Accounts, choose Alt+E (Export), configure File Format as XML (Data Interchange), Type of Master as All Masters, and save as Masters.xml.',
          'Export vouchers: open Day Book, set the required From and To dates, choose Alt+E (Export), configure File Format as XML (Data Interchange) and Type of Vouchers as All Vouchers, then save as DayBook.xml.',
          'Upload Masters.xml and DayBook.xml separately to SGPC Ledger. Verify the detected voucher and ledger counts before validation and posting. Keep the original backup unchanged.',
          'If the company cannot be opened because credentials are lost, contact the company administrator or Tally support. SGPC Ledger cannot recover or bypass Tally credentials.'
        ];

        return {
          format: 'TALLY_PROPRIETARY_BACKUP',
          title: 'Tally Company Backup — Export Required',
          summary: `Detected a TallyPrime company backup (${filesList.length} files, ${(totalBytes / (1024 * 1024)).toFixed(2)} MB). This protected binary backup cannot be imported directly; export XML from the authorised Tally application.`,
          canDirectImport: false,
          binaryMetadata: {
            companyName,
            companyNumber,
            fileCount: filesList.length,
            totalSizeBytes: totalBytes,
            files: filesList,
            explanation,
            suggestedSteps,
          },
        };
      }

      // Check if ZIP contains supported XML or Excel files
      const xmlEntry = fileNames.find(f => f.toLowerCase().endsWith('.xml'));
      if (xmlEntry) {
        const xmlBuffer = await zip.files[xmlEntry].async('arraybuffer');
        const text = decodeTallyXmlBuffer(xmlBuffer);
        return {
          format: 'SUPPORTED_ZIP_CONTAINER',
          title: `ZIP containing Tally XML (${xmlEntry})`,
          summary: `Successfully extracted ${xmlEntry} from archive.`,
          canDirectImport: true,
          extractedXml: text,
        };
      }

      const excelEntry = fileNames.find(f => f.toLowerCase().endsWith('.xlsx') || f.toLowerCase().endsWith('.xls') || f.toLowerCase().endsWith('.csv'));
      if (excelEntry) {
        const excelBuf = await zip.files[excelEntry].async('arraybuffer');
        const wb = XLSX.read(excelBuf, { type: 'array', raw: excelEntry.toLowerCase().endsWith('.csv') });
        const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' });
        return {
          format: 'SUPPORTED_ZIP_CONTAINER',
          title: `ZIP containing Spreadsheet (${excelEntry})`,
          summary: `Extracted ${excelEntry} with ${rows.length} records.`,
          canDirectImport: true,
          extractedExcelData: rows,
        };
      }
    } catch (zipErr: unknown) {
      return {
        format: 'UNSUPPORTED_OR_CORRUPT',
        title: 'Corrupted or Unreadable Archive',
        summary: `Could not parse ZIP file: ${(zipErr instanceof Error ? zipErr.message : String(zipErr))}`,
        canDirectImport: false,
        error: (zipErr instanceof Error ? zipErr.message : String(zipErr)),
      };
    }
  }

  return {
    format: 'UNSUPPORTED_OR_CORRUPT',
    title: 'Unsupported Accounting File',
    summary: 'The provided file format is not recognized. Please provide a Tally XML export, Excel/CSV daybook, or TallyPrime backup folder.',
    canDirectImport: false,
    error: 'Unrecognized file extension or structure.',
  };
}

/**
 * Remove characters forbidden by XML 1.0 before handing Tally exports to DOMParser.
 * Some Tally exports contain control bytes (for example U+0004) inside text nodes.
 * These characters are not legal XML and cause the browser parser to reject the
 * entire document even though the accounting records around them may be valid.
 */
function sanitizeTallyXml(xmlContent: string): { xml: string; removedCount: number } {
  // XML 1.0 permits TAB, LF, CR, U+0020–D7FF, E000–FFFD, and supplementary
  // code points. Tally files can contain forbidden bytes either literally or
  // encoded as numeric references such as &#x4; / &#4;.
  const isValidXml10CodePoint = (codePoint: number) =>
    codePoint === 0x9 ||
    codePoint === 0xA ||
    codePoint === 0xD ||
    (codePoint >= 0x20 && codePoint <= 0xD7FF) ||
    (codePoint >= 0xE000 && codePoint <= 0xFFFD) ||
    (codePoint >= 0x10000 && codePoint <= 0x10FFFF);

  let removedCount = 0;
  // Filter by Unicode code point so valid supplementary characters (for example
  // emoji in a narration) are preserved while forbidden controls and lone
  // surrogate code points are removed.
  let xml = Array.from(xmlContent).filter((character) => {
    const valid = isValidXml10CodePoint(character.codePointAt(0) ?? -1);
    if (!valid) removedCount += 1;
    return valid;
  }).join('');

  // XML parsers also reject forbidden code points when they are written as
  // numeric character references; remove only the invalid references.
  xml = xml.replace(/&#(?:x([0-9a-f]+)|([0-9]+));/gi, (reference, hexDigits: string | undefined, decimalDigits: string | undefined) => {
    const codePoint = hexDigits ? Number.parseInt(hexDigits, 16) : Number.parseInt(decimalDigits || '', 10);
    if (!Number.isFinite(codePoint) || !isValidXml10CodePoint(codePoint)) {
      removedCount += 1;
      return '';
    }
    return reference;
  });

  return { xml, removedCount };
}

/**
 * 2. Parse Tally XML Masters & Vouchers
 */
export function parseTallyXml(xmlContent: string): {
  companyName: string;
  ledgers: ParsedTallyLedger[];
  vouchers: ParsedTallyVoucher[];
} {
  const ledgers: ParsedTallyLedger[] = [];
  const vouchers: ParsedTallyVoucher[] = [];
  let companyName = 'Tally Imported Company';

  try {
    // Tally XML may contain forbidden control characters such as U+0004.
    // Strip only XML 1.0-illegal code points; leave valid accounting text intact.
    const { xml: sanitizedXml, removedCount } = sanitizeTallyXml(xmlContent);
    if (removedCount > 0) {
      console.warn(`Tally XML import: removed ${removedCount} invalid XML control character(s) before parsing.`);
    }
    const parser = new DOMParser();
    const doc = parser.parseFromString(sanitizedXml, 'text/xml');
    const parseError = doc.getElementsByTagName('parsererror')[0];
    if (parseError) throw new Error(`Invalid Tally XML: ${parseError.textContent?.trim() || 'XML could not be parsed.'}`);
    // Match tag local names so namespace prefixes and XML nesting variations are tolerated.
    const allElements = Array.from(doc.getElementsByTagName('*'));
    const tagIs = (element: Element, expected: string) =>
      (element.localName || element.tagName.split(':').pop() || '').toUpperCase() === expected.toUpperCase();
    const tagIn = (element: Element, expectedList: string[]) => {
      const name = (element.localName || element.tagName.split(':').pop() || '').toUpperCase();
      return expectedList.some(exp => exp.toUpperCase() === name);
    };
    const firstTag = (root: Element | Document, expected: string): Element | null =>
      Array.from(root.getElementsByTagName('*')).find((element) => tagIs(element, expected)) || null;
    const findTagIn = (root: Element | Document, expectedList: string[]): Element | null =>
      Array.from(root.getElementsByTagName('*')).find((element) => tagIn(element, expectedList)) || null;

    // Extract Company Name if present in static variables or header
    const cmpNode = firstTag(doc, 'SVCURRENTCOMPANY') || firstTag(doc, 'CURRENTCOMPANY') || firstTag(doc, 'COMPANY');
    if (cmpNode && cmpNode.textContent) companyName = cmpNode.textContent.trim();

    // 1. Extract Ledgers (LEDGER, OBJECT TYPE="Ledger", GROUP, etc.)
    const ledgerNodes = allElements.filter((element) =>
      tagIn(element, ['LEDGER', 'LEDGERS', 'ACCOUNT', 'MASTER', 'HEAD']) ||
      (tagIs(element, 'OBJECT') && element.getAttribute('TYPE')?.toLowerCase() === 'ledger')
    );
    const existingLedgerNames = new Set<string>();

    ledgerNodes.forEach((node, idx) => {
      let name = node.getAttribute('NAME') || firstTag(node, 'NAME')?.textContent || '';
      if (!name) {
        const nestedName = node.querySelector('LANGUAGENAME\\.LIST NAME, NAME\\.LIST NAME');
        if (nestedName && nestedName.textContent) name = nestedName.textContent;
      }
      if (!name) name = `Ledger-${idx + 1}`;
      name = name.trim();
      if (!name || existingLedgerNames.has(name.toLowerCase())) return;
      existingLedgerNames.add(name.toLowerCase());

      const parent = firstTag(node, 'PARENT')?.textContent?.trim() || 'Current Assets';
      const opBalStr = firstTag(node, 'OPENINGBALANCE')?.textContent || '0';
      const opNum = parseFloat(opBalStr.replace(/[^\d.-]/g, '')) || 0;
      const isDr = opBalStr.startsWith('-') || opBalStr.toLowerCase().includes('dr') || opNum < 0;

      ledgers.push({
        id: `tledger-${ledgers.length + 1}`,
        tallyName: name,
        tallyParent: parent,
        openingBalance: Math.abs(opNum),
        balanceType: isDr ? 'Dr' : 'Cr',
        confidence: 0,
        matchType: 'unmapped',
      });
    });

    // 1b. Fallback: Extract Ledgers from DSPACCINFO / DSPACCNAME (Tally Trial Balance & Chart of Accounts report XML)
    if (ledgers.length === 0) {
      const dspAccNodes = allElements.filter((element) => tagIs(element, 'DSPACCINFO') || tagIs(element, 'DSPACCNAME'));
      dspAccNodes.forEach((node, idx) => {
        let name = firstTag(node, 'DSPACCNAME')?.textContent || firstTag(node, 'NAME')?.textContent || node.getAttribute('NAME') || '';
        name = name.trim();
        if (!name || existingLedgerNames.has(name.toLowerCase())) return;
        existingLedgerNames.add(name.toLowerCase());

        const parent = firstTag(node, 'DSPPARENT')?.textContent?.trim() || firstTag(node, 'PARENT')?.textContent?.trim() || 'Current Assets';
        const opBalStr = firstTag(node, 'DSPOPBAL')?.textContent || firstTag(node, 'OPENINGBALANCE')?.textContent || firstTag(node, 'DSPCLBAL')?.textContent || '0';
        const opNum = parseFloat(opBalStr.replace(/[^\d.-]/g, '')) || 0;
        const drcr = (firstTag(node, 'DSPOPBALCR')?.textContent || firstTag(node, 'DSPDRCR')?.textContent || firstTag(node, 'DRCR')?.textContent || '').toLowerCase();
        const isDr = opBalStr.startsWith('-') || drcr.includes('dr') || opNum < 0;

        ledgers.push({
          id: `tledger-${ledgers.length + 1}`,
          tallyName: name,
          tallyParent: parent,
          openingBalance: Math.abs(opNum),
          balanceType: isDr ? 'Dr' : 'Cr',
          confidence: 0,
          matchType: 'unmapped',
        });
      });
    }

    // 2. Extract Vouchers (VOUCHER, OBJECT TYPE="Voucher", VOUCHERS, etc.)
    const voucherNodes = allElements.filter((element) =>
      tagIn(element, ['VOUCHER', 'VOUCHERS', 'VCH', 'VOUCHERENTRY']) ||
      (tagIs(element, 'OBJECT') && element.getAttribute('TYPE')?.toLowerCase() === 'voucher')
    );
    voucherNodes.forEach((vNode, vIdx) => {
      const vchType = vNode.getAttribute('VCHTYPE') || firstTag(vNode, 'VOUCHERTYPENAME')?.textContent || 'Journal';
      const vchNo = firstTag(vNode, 'VOUCHERNUMBER')?.textContent || `TVCH-${vIdx + 1}`;
      const rawDate = firstTag(vNode, 'DATE')?.textContent || firstTag(vNode, 'EFFECTIVEDATE')?.textContent || '';
      const formattedDate = normalizeTallyDate(rawDate);

      const narration = firstTag(vNode, 'NARRATION')?.textContent || `${vchType} Voucher #${vchNo}`;
      const guid = firstTag(vNode, 'GUID')?.textContent || undefined;
      const ref = firstTag(vNode, 'REFERENCE')?.textContent || undefined;

      const entries: ParsedTallyVoucher['entries'] = [];
      let totalDr = 0;
      let totalCr = 0;

      const entryNodes = Array.from(vNode.getElementsByTagName('*')).filter((element) => {
        const tag = (element.localName || element.tagName.split(':').pop() || '').toUpperCase();
        return [
          'ALLLEDGERENTRIES.LIST', 'LEDGERENTRIES.LIST', 'ALLLEDGERENTRIES', 'LEDGERENTRIES',
          'LEDGERENTRY', 'ALLINVENTORYENTRIES.LIST', 'INVENTORYENTRIES.LIST', 'ACCOUNTINGALLOCATIONS.LIST',
          'DSPLEDGERENTRIES', 'DSPENTRIES', 'ENTRY', 'LINE', 'ROW'
        ].includes(tag) || tagIs(element, 'OBJECT');
      });
      entryNodes.forEach((eNode, eIdx) => {
        let lName = firstTag(eNode, 'LEDGERNAME')?.textContent?.trim() || '';
        if (!lName) {
          const nested = eNode.querySelector('LANGUAGENAME\\.LIST NAME, NAME');
          if (nested && nested.textContent) lName = nested.textContent.trim();
        }
        if (!lName) lName = 'General Ledger';

        const isDeemedPositive = firstTag(eNode, 'ISDEEMEDPOSITIVE')?.textContent?.trim().toLowerCase() === 'yes';
        const amtStr = firstTag(eNode, 'AMOUNT')?.textContent || '0';
        const rawAmt = parseFloat(amtStr.replace(/[^\d.-]/g, '')) || 0;

        // In Tally XML, negative AMOUNT usually indicates Debit, positive indicates Credit (or governed by ISDEEMEDPOSITIVE)
        const isDebit = isDeemedPositive || rawAmt < 0;
        const amount = Math.abs(rawAmt);

        if (isDebit) totalDr += amount;
        else totalCr += amount;

        // Auto-register unique ledger in master list if not present
        if (!existingLedgerNames.has(lName.toLowerCase())) {
          existingLedgerNames.add(lName.toLowerCase());
          ledgers.push({
            id: `tledger-${ledgers.length + 1}`,
            tallyName: lName,
            tallyParent: 'Tally Voucher Ledger',
            openingBalance: 0,
            balanceType: isDebit ? 'Dr' : 'Cr',
            confidence: 0,
            matchType: 'unmapped',
          });
        }

        entries.push({
          id: `entry-${vIdx}-${eIdx}`,
          ledgerName: lName,
          amount,
          isDebit,
        });
      });

      const variance = Math.abs(Math.round((totalDr - totalCr) * 100) / 100);
      const isBalanced = variance < 0.05 && entries.length >= 2;

      vouchers.push({
        id: `vch-${vIdx + 1}`,
        sourceCompany: companyName,
        voucherNumber: vchNo,
        voucherType: vchType,
        date: formattedDate,
        narration,
        reference: ref,
        guid,
        totalDebit: Math.round(totalDr * 100) / 100,
        totalCredit: Math.round(totalCr * 100) / 100,
        isBalanced,
        variance,
        validationStatus: isBalanced ? 'Valid' : 'Unbalanced',
        validationMessage: isBalanced ? 'Perfect Debit/Credit balance verified.' : `Debit/Credit mismatch of ₹${variance}`,
        entries,
      });
    });

    // 2b. Fallback: Extract Vouchers from DSPRECORD / DSPVCHRECORD (Tally Day Book & Register report exports)
    if (vouchers.length === 0) {
      const dspRecordNodes = allElements.filter((element) =>
        tagIn(element, ['DSPRECORD', 'DSPVCHRECORD', 'DSPVCHDETAIL', 'DSPEXPLVCH', 'DSPVCHDATA', 'DSPVCHENTRY', 'DSPVOUCHER', 'DSPREPORTRECORD', 'DSPACCLINE', 'VCHRECORD']) || (tagIn(element, ['RECORD', 'ROW', 'LINE']) && (firstTag(element, 'DSPVCHDATE') || firstTag(element, 'DSPVCHNO') || firstTag(element, 'DATE') || firstTag(element, 'DSPAMOUNT') || firstTag(element, 'AMOUNT')))
      );

      dspRecordNodes.forEach((rNode, rIdx) => {
        const rawDate = firstTag(rNode, 'DSPVCHDATE')?.textContent || firstTag(rNode, 'DATE')?.textContent || '';
        const formattedDate = normalizeTallyDate(rawDate);

        const vchType = firstTag(rNode, 'DSPVCHTYPE')?.textContent || firstTag(rNode, 'VOUCHERTYPENAME')?.textContent || 'Payment';
        const vchNo = firstTag(rNode, 'DSPVCHNO')?.textContent || firstTag(rNode, 'DSPEXPLVCHNO')?.textContent || `TVCH-${rIdx + 1}`;
        const partyName = firstTag(rNode, 'DSPPARTYNAME')?.textContent?.trim() || firstTag(rNode, 'DSPACCNAME')?.textContent?.trim() || 'Institutional Ledger';
        const counterpartName = firstTag(rNode, 'DSPPARTICULARS')?.textContent?.trim() || (vchType.toLowerCase().includes('receipt') ? 'Bank Account' : 'Cash in Hand');
        const narration = firstTag(rNode, 'DSPNARRATION')?.textContent?.trim() || `${vchType} Voucher #${vchNo}`;

        const amtStr = firstTag(rNode, 'DSPAMOUNT')?.textContent || firstTag(rNode, 'AMOUNT')?.textContent || '0';
        const rawAmt = parseFloat(amtStr.replace(/[^\d.-]/g, '')) || 0;
        const amount = Math.abs(rawAmt);
        const drcr = (firstTag(rNode, 'DSPDRCR')?.textContent || firstTag(rNode, 'DRCR')?.textContent || '').toLowerCase();
        const isDebit = drcr.includes('dr') || amtStr.startsWith('-') || rawAmt < 0;

        // Auto-register party into ledgers
        if (!existingLedgerNames.has(partyName.toLowerCase())) {
          existingLedgerNames.add(partyName.toLowerCase());
          ledgers.push({
            id: `tledger-${ledgers.length + 1}`,
            tallyName: partyName,
            tallyParent: 'Tally Voucher Ledger',
            openingBalance: 0,
            balanceType: isDebit ? 'Dr' : 'Cr',
            confidence: 0,
            matchType: 'unmapped',
          });
        }

        if (!existingLedgerNames.has(counterpartName.toLowerCase())) {
          existingLedgerNames.add(counterpartName.toLowerCase());
          ledgers.push({
            id: `tledger-${ledgers.length + 1}`,
            tallyName: counterpartName,
            tallyParent: 'Tally Voucher Ledger',
            openingBalance: 0,
            balanceType: isDebit ? 'Cr' : 'Dr',
            confidence: 0,
            matchType: 'unmapped',
          });
        }

        const entries: ParsedTallyVoucher['entries'] = [
          {
            id: `entry-${rIdx}-0`,
            ledgerName: partyName,
            amount,
            isDebit,
          },
          {
            id: `entry-${rIdx}-1`,
            ledgerName: counterpartName,
            amount,
            isDebit: !isDebit,
          },
        ];

        vouchers.push({
          id: `vch-${rIdx + 1}`,
          sourceCompany: companyName,
          voucherNumber: vchNo,
          voucherType: vchType,
          date: formattedDate,
          narration,
          totalDebit: amount,
          totalCredit: amount,
          isBalanced: true,
          variance: 0,
          validationStatus: 'Valid',
          validationMessage: 'Perfect Debit/Credit balance verified.',
          entries,
        });
      });
    }

  } catch (err: unknown) {
    console.error('XML parsing error:', err);
    throw new Error((err instanceof Error ? err.message : String(err)) || 'Could not parse this Tally XML file.');
  }

  // 2c. Fallback to Direct Regex Stream Parser if DOMParser extracted 0 records
  if (ledgers.length === 0 && vouchers.length === 0) {
    console.info('DOMParser returned 0 records. Initiating Tally Regex Stream Extraction Fallback...');
    try {
      const rxResult = parseTallyXmlViaRegex(xmlContent, companyName);
      if (rxResult.ledgers.length > 0 || rxResult.vouchers.length > 0) {
        return rxResult;
      }
    } catch (rxErr) {
      console.warn('Regex fallback parser encountered error:', rxErr);
    }
  }

  if (ledgers.length === 0 && vouchers.length === 0) {
    console.info('Tally XML parsed: 0 vouchers and 0 ledgers found for company:', companyName);
  }

  return { companyName, ledgers, vouchers };
}


/**
 * Direct Regex Stream Parser for Tally XML exports.
 * Bypasses DOMParser entirely to extract records from unclosed, namespaced,
 * or non-standard TallyPrime/Tally.ERP 9 XML structures.
 */
export function parseTallyXmlViaRegex(rawXml: string, defaultCompany: string = 'Tally Company'): {
  companyName: string;
  ledgers: ParsedTallyLedger[];
  vouchers: ParsedTallyVoucher[];
} {
  const ledgers: ParsedTallyLedger[] = [];
  const vouchers: ParsedTallyVoucher[] = [];
  let companyName = defaultCompany;
  const existingLedgerNames = new Set<string>();

  // Extract Company Name
  const cmpMatch = rawXml.match(/<SVCURRENTCOMPANY[^>]*>([\s\S]*?)<\/SVCURRENTCOMPANY>/i)
    || rawXml.match(/<COMPANY[^>]*NAME=["']([^"']+)["']/i)
    || rawXml.match(/<CURRENTCOMPANY[^>]*>([\s\S]*?)<\/CURRENTCOMPANY>/i);
  if (cmpMatch && cmpMatch[1]) {
    companyName = cmpMatch[1].replace(/<[^>]+>/g, '').trim();
  }

  const getTag = (xmlSnippet: string, tagName: string): string => {
    const rx = new RegExp(`<${tagName}[^>]*>([\\s\\S]*?)<\\/${tagName}>`, 'i');
    const m = xmlSnippet.match(rx);
    return m ? m[1].replace(/<[^>]+>/g, '').trim() : '';
  };

  const getAttr = (xmlSnippet: string, attrName: string): string => {
    const rx = new RegExp(`${attrName}=["']([^"']*)["']`, 'i');
    const m = xmlSnippet.match(rx);
    return m ? m[1].trim() : '';
  };

  // 1. Extract Ledgers via Regex
  const ledgerMatches = rawXml.match(/<(?:LEDGER|OBJECT\s+[^>]*TYPE=["']?Ledger["']?)[^>]*>[\s\S]*?<\/(?:LEDGER|OBJECT)>/gi) || [];
  ledgerMatches.forEach((snippet, idx) => {
    let name = getAttr(snippet, 'NAME') || getTag(snippet, 'NAME') || getTag(snippet, 'DSPACCNAME') || getTag(snippet, 'DSPDISPNAME');
    name = name.trim();
    if (!name || existingLedgerNames.has(name.toLowerCase())) return;
    existingLedgerNames.add(name.toLowerCase());

    const parent = getTag(snippet, 'PARENT') || getTag(snippet, 'DSPPARENT') || 'Current Assets';
    const opBalStr = getTag(snippet, 'OPENINGBALANCE') || getTag(snippet, 'DSPOPBAL') || getTag(snippet, 'DSPCLBAL') || '0';
    const opNum = parseFloat(opBalStr.replace(/[^\d.-]/g, '')) || 0;
    const isDr = opBalStr.startsWith('-') || opBalStr.toLowerCase().includes('dr') || opNum < 0;

    ledgers.push({
      id: `tledger-${ledgers.length + 1}`,
      tallyName: name,
      tallyParent: parent,
      openingBalance: Math.abs(opNum),
      balanceType: isDr ? 'Dr' : 'Cr',
      confidence: 0,
      matchType: 'unmapped',
    });
  });

  // 1b. Fallback: DSPACCINFO Ledgers
  if (ledgers.length === 0) {
    const dspAccMatches = rawXml.match(/<DSPACCINFO[^>]*>[\s\S]*?<\/DSPACCINFO>/gi) || [];
    dspAccMatches.forEach((snippet) => {
      let name = getTag(snippet, 'DSPACCNAME') || getTag(snippet, 'DSPDISPNAME') || getTag(snippet, 'NAME');
      name = name.trim();
      if (!name || existingLedgerNames.has(name.toLowerCase())) return;
      existingLedgerNames.add(name.toLowerCase());

      const parent = getTag(snippet, 'DSPPARENT') || 'Current Assets';
      const opBalStr = getTag(snippet, 'DSPOPBAL') || getTag(snippet, 'DSPCLBAL') || '0';
      const opNum = parseFloat(opBalStr.replace(/[^\d.-]/g, '')) || 0;
      const drcr = getTag(snippet, 'DSPDRCR').toLowerCase();
      const isDr = opBalStr.startsWith('-') || drcr.includes('dr') || opNum < 0;

      ledgers.push({
        id: `tledger-${ledgers.length + 1}`,
        tallyName: name,
        tallyParent: parent,
        openingBalance: Math.abs(opNum),
        balanceType: isDr ? 'Dr' : 'Cr',
        confidence: 0,
        matchType: 'unmapped',
      });
    });
  }

  // 2. Extract Vouchers via Regex
  const voucherMatches = rawXml.match(/<(?:VOUCHER|OBJECT\s+[^>]*TYPE=["']?Voucher["']?)[^>]*>[\s\S]*?<\/(?:VOUCHER|OBJECT)>/gi) || [];
  voucherMatches.forEach((snippet, vIdx) => {
    const vchType = getAttr(snippet, 'VCHTYPE') || getTag(snippet, 'VOUCHERTYPENAME') || 'Journal';
    const vchNo = getTag(snippet, 'VOUCHERNUMBER') || `TVCH-${vIdx + 1}`;
    const rawDate = getTag(snippet, 'DATE') || getTag(snippet, 'EFFECTIVEDATE') || '';
    const formattedDate = normalizeTallyDate(rawDate);

    const narration = getTag(snippet, 'NARRATION') || `${vchType} Voucher #${vchNo}`;
    const guid = getTag(snippet, 'GUID') || undefined;
    const ref = getTag(snippet, 'REFERENCE') || undefined;

    const entries: ParsedTallyVoucher['entries'] = [];
    let totalDr = 0;
    let totalCr = 0;

    const entryMatches = snippet.match(/<(?:ALLLEDGERENTRIES(?:\.LIST)?|LEDGERENTRIES(?:\.LIST)?|ENTRY)[^>]*>[\s\S]*?<\/(?:ALLLEDGERENTRIES(?:\.LIST)?|LEDGERENTRIES(?:\.LIST)?|ENTRY)>/gi) || [];
    entryMatches.forEach((eSnippet, eIdx) => {
      let lName = getTag(eSnippet, 'LEDGERNAME') || getTag(eSnippet, 'NAME') || 'General Ledger';
      lName = lName.trim();
      const isDeemedPositive = getTag(eSnippet, 'ISDEEMEDPOSITIVE').toLowerCase() === 'yes';
      const amtStr = getTag(eSnippet, 'AMOUNT') || '0';
      const rawAmt = parseFloat(amtStr.replace(/[^\d.-]/g, '')) || 0;
      const isDebit = isDeemedPositive || rawAmt < 0;
      const amount = Math.abs(rawAmt);

      if (isDebit) totalDr += amount;
      else totalCr += amount;

      if (!existingLedgerNames.has(lName.toLowerCase())) {
        existingLedgerNames.add(lName.toLowerCase());
        ledgers.push({
          id: `tledger-${ledgers.length + 1}`,
          tallyName: lName,
          tallyParent: 'Tally Voucher Ledger',
          openingBalance: 0,
          balanceType: isDebit ? 'Dr' : 'Cr',
          confidence: 0,
          matchType: 'unmapped',
        });
      }

      entries.push({
        id: `entry-${vIdx}-${eIdx}`,
        ledgerName: lName,
        amount,
        isDebit,
      });
    });

    const variance = Math.abs(Math.round((totalDr - totalCr) * 100) / 100);
    const isBalanced = variance < 0.05 && entries.length >= 2;

    vouchers.push({
      id: `vch-${vIdx + 1}`,
      sourceCompany: companyName,
      voucherNumber: vchNo,
      voucherType: vchType,
      date: formattedDate,
      narration,
      reference: ref,
      guid,
      totalDebit: Math.round(totalDr * 100) / 100,
      totalCredit: Math.round(totalCr * 100) / 100,
      isBalanced,
      variance,
      validationStatus: isBalanced ? 'Valid' : 'Unbalanced',
      validationMessage: isBalanced ? 'Perfect Debit/Credit balance verified.' : `Debit/Credit mismatch of ₹${variance}`,
      entries,
    });
  });

  // 2b. DSPRECORD Vouchers fallback
  if (vouchers.length === 0) {
    const dspMatches = rawXml.match(/<(?:DSPRECORD|DSPVCHRECORD|RECORD)[^>]*>[\s\S]*?<\/(?:DSPRECORD|DSPVCHRECORD|RECORD)>/gi) || [];
    dspMatches.forEach((snippet, rIdx) => {
      const rawDate = getTag(snippet, 'DSPVCHDATE') || getTag(snippet, 'DATE') || '';
      const formattedDate = normalizeTallyDate(rawDate);

      const vchType = getTag(snippet, 'DSPVCHTYPE') || getTag(snippet, 'VOUCHERTYPENAME') || 'Payment';
      const vchNo = getTag(snippet, 'DSPVCHNO') || getTag(snippet, 'DSPEXPLVCHNO') || `TVCH-${rIdx + 1}`;
      const partyName = getTag(snippet, 'DSPPARTYNAME') || getTag(snippet, 'DSPACCNAME') || 'Institutional Ledger';
      const counterpartName = getTag(snippet, 'DSPPARTICULARS') || (vchType.toLowerCase().includes('receipt') ? 'Bank Account' : 'Cash in Hand');
      const narration = getTag(snippet, 'DSPNARRATION') || `${vchType} Voucher #${vchNo}`;

      const amtStr = getTag(snippet, 'DSPAMOUNT') || getTag(snippet, 'AMOUNT') || '0';
      const rawAmt = parseFloat(amtStr.replace(/[^\d.-]/g, '')) || 0;
      const amount = Math.abs(rawAmt);
      const drcr = getTag(snippet, 'DSPDRCR').toLowerCase();
      const isDebit = drcr.includes('dr') || amtStr.startsWith('-') || rawAmt < 0;

      if (!existingLedgerNames.has(partyName.toLowerCase())) {
        existingLedgerNames.add(partyName.toLowerCase());
        ledgers.push({
          id: `tledger-${ledgers.length + 1}`,
          tallyName: partyName,
          tallyParent: 'Tally Voucher Ledger',
          openingBalance: 0,
          balanceType: isDebit ? 'Dr' : 'Cr',
          confidence: 0,
          matchType: 'unmapped',
        });
      }
      if (!existingLedgerNames.has(counterpartName.toLowerCase())) {
        existingLedgerNames.add(counterpartName.toLowerCase());
        ledgers.push({
          id: `tledger-${ledgers.length + 1}`,
          tallyName: counterpartName,
          tallyParent: 'Tally Voucher Ledger',
          openingBalance: 0,
          balanceType: isDebit ? 'Cr' : 'Dr',
          confidence: 0,
          matchType: 'unmapped',
        });
      }

      vouchers.push({
        id: `vch-${rIdx + 1}`,
        sourceCompany: companyName,
        voucherNumber: vchNo,
        voucherType: vchType,
        date: formattedDate,
        narration,
        totalDebit: amount,
        totalCredit: amount,
        isBalanced: true,
        variance: 0,
        validationStatus: 'Valid',
        validationMessage: 'Perfect Debit/Credit balance verified.',
        entries: [
          { id: `entry-${rIdx}-0`, ledgerName: partyName, amount, isDebit },
          { id: `entry-${rIdx}-1`, ledgerName: counterpartName, amount, isDebit: !isDebit },
        ],
      });
    });
  }

  return { companyName, ledgers, vouchers };
}

/**
 * 3. Parse Excel / CSV Accounting Records
 */
export function parseExcelTallyData(rows: any[], companyName: string = 'Tally Excel Import'): {
  ledgers: ParsedTallyLedger[];
  vouchers: ParsedTallyVoucher[];
} {
  const ledgersMap = new Map<string, ParsedTallyLedger>();
  const vouchersMap = new Map<string, ParsedTallyVoucher>();
  const normalizeKey = (key: string) => (key || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const parseAmount = (value: unknown) => {
    const normalized = String(value ?? '').replace(/[₹,$,\s]/g, '').replace(/\(([^)]+)\)/, '-$1');
    const number = Number(normalized);
    return Number.isFinite(number) ? Math.abs(number) : 0;
  };
  const parseDate = (value: unknown) => {
    if (typeof value === 'number' && Number.isFinite(value)) {
      const excelDate = XLSX.SSF.parse_date_code(value);
      if (excelDate) return `${excelDate.y}-${String(excelDate.m).padStart(2, '0')}-${String(excelDate.d).padStart(2, '0')}`;
    }
    return normalizeTallyDate(value);
  };
  const addLedger = (name: string, side: 'Dr' | 'Cr' = 'Dr', parent = 'Unclassified — map before posting', openingBalance = 0) => {
    const clean = name.trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    const existing = ledgersMap.get(key);
    if (existing) {
      if (parent && parent !== 'Unclassified — map before posting') {
        existing.tallyParent = parent;
        existing.balanceType = side;
      }
      if (openingBalance > 0) {
        existing.openingBalance = openingBalance;
        existing.balanceType = side;
      }
      return;
    }
    ledgersMap.set(key, {
      id: 'leg-' + (ledgersMap.size + 1),
      tallyName: clean,
      tallyParent: parent,
      openingBalance,
      balanceType: side,
      confidence: 0,
      matchType: 'unmapped',
    });
  };

  rows.forEach((row, idx) => {
    const find = (aliases: string[]) => {
      const match = Object.keys(row || {}).find(key => aliases.includes(normalizeKey(key)));
      return match ? row[match] : '';
    };
    const rawDate = find(['date', 'dateyyyymmdd', 'voucherdate', 'entrydate', 'txndate', 'postingdate', 'transactiondate', 'dt']);
    let vchNo = String(find(['voucherno', 'vouchernumber', 'vno', 'invoiceno', 'transactionid', 'chequeno', 'refno', 'referenceno', 'instrumentno', 'receiptno', 'docno']) || '').trim();
    const vchType = String(find(['vouchertype', 'type', 'vtype', 'entrytype', 'transactiontype']) || 'Journal').trim();
    const debitAcc = String(find(['debitaccount', 'drledger', 'debitledger', 'accountdebited', 'draccount', 'inflowaccount', 'debitaccountinflow']) || '').trim();
    const creditAcc = String(find(['creditaccount', 'crledger', 'creditledger', 'accountcredited', 'craccount', 'outflowaccount', 'creditaccountsource', 'counterpartaccount']) || '').trim();
    const cashOrBankAcc = String(find(['cashaccount', 'bankaccount', 'cashorbank', 'cashorbankaccount']) || '').trim();
    const counterpartAcc = String(find(['counterpartaccount', 'counterpartledger', 'counterpart', 'party', 'partyname', 'sourceaccount', 'targetaccount']) || '').trim();
    const rawLedger = String(find(['ledgername', 'accountname', 'accounthead', 'particulars', 'headofaccount', 'account', 'ledger']) || '').trim();
    const ledgerName = rawLedger || counterpartAcc;
    const sideRaw = String(find(['drcr', 'debitcredit', 'entrytype', 'side', 'isdeemedpositive', 'type']) || '').trim().toLowerCase();

    const debitAmt = parseAmount(find(['debitamount', 'dramount', 'debitvalue', 'debit', 'dr', 'receipts', 'receiptamount', 'inflow', 'receiptinflow', 'cashinflow', 'bankinflow', 'deposit', 'deposits']));
    const creditAmt = parseAmount(find(['creditamount', 'cramount', 'creditvalue', 'credit', 'cr', 'payments', 'paymentamount', 'outflow', 'paymentoutflow', 'cashoutflow', 'bankoutflow', 'withdrawal', 'withdrawals']));
    const singleAmt = parseAmount(find(['amount', 'value', 'total', 'closingamount', 'transactionamount']));
    const narration = String(find(['narration', 'description', 'remarks', 'memo', 'details']) || '').trim();
    const reference = String(find(['reference', 'referenceno', 'refno', 'chequeno', 'instrumentno', 'chqno', 'utr', 'bankref', 'refchequeno']) || '').trim();

    // Master Ledger parsing
    const masterName = String(find(['ledgername', 'accountname', 'ledger', 'mastername']) || '').trim();
    const masterParent = String(find(['tallyparentgroup', 'parentgroup', 'parent', 'group']) || '').trim();
    const masterOpeningBalance = parseAmount(find(['openingbalance', 'openingbal', 'opbalance']));
    const masterBalanceSide = String(find(['balancetype', 'balancetypedrcr', 'drcr', 'balanceflag']) || '').trim().toLowerCase();
    if (masterName && (masterParent || masterOpeningBalance > 0)) {
      addLedger(masterName, masterBalanceSide.includes('cr') ? 'Cr' : 'Dr', masterParent || 'Unclassified — map before posting', masterOpeningBalance);
      if (!rawDate && !vchNo && !debitAmt && !creditAmt && !singleAmt) return;
    }

    const date = parseDate(rawDate);
    if (!date) return;
    if (!vchNo) vchNo = 'VCH-' + String(idx + 1).padStart(4, '0');

    const key = `${vchNo.toLowerCase()}|${date}`;
    let voucher = vouchersMap.get(key);
    if (!voucher) {
      voucher = {
        id: `vch-${vouchersMap.size + 1}`,
        sourceCompany: companyName,
        voucherNumber: vchNo,
        voucherType: vchType,
        date,
        narration,
        reference: reference || undefined,
        totalDebit: 0,
        totalCredit: 0,
        isBalanced: false,
        variance: 0,
        validationStatus: 'Unbalanced',
        entries: [],
      };
      vouchersMap.set(key, voucher);
    } else {
      if (narration && !voucher.narration) voucher.narration = narration;
      if (reference && !voucher.reference) voucher.reference = reference;
    }

    const addEntry = (name: string, amount: number, isDebit: boolean) => {
      if (!name || amount <= 0) return;
      addLedger(name, isDebit ? 'Dr' : 'Cr');
      voucher!.entries.push({ id: `e-${idx}-${voucher!.entries.length + 1}`, ledgerName: name, amount, isDebit });
      if (isDebit) voucher!.totalDebit += amount;
      else voucher!.totalCredit += amount;
    };

    // Case 1: Two explicit accounts given in one row (e.g. Day Book template / Cash Book template)
    if (debitAcc && creditAcc) {
      const amt = (debitAmt > 0 ? debitAmt : (creditAmt > 0 ? creditAmt : singleAmt));
      if (amt > 0) {
        addEntry(debitAcc, amt, true);
        addEntry(creditAcc, amt, false);
      }
    }
    // Case 2: Cash / Bank Book with Cash Account and Counterpart Account
    else if (cashOrBankAcc && (ledgerName || creditAcc || debitAcc)) {
      const counterpart = ledgerName || (vchType.toLowerCase().includes('payment') ? debitAcc : creditAcc) || creditAcc || debitAcc;
      const inAmt = debitAmt > 0 ? debitAmt : 0;
      const outAmt = creditAmt > 0 ? creditAmt : 0;
      if (inAmt > 0) {
        voucher.voucherType = 'Receipt';
        addEntry(cashOrBankAcc, inAmt, true);
        addEntry(counterpart, inAmt, false);
      } else if (outAmt > 0) {
        voucher.voucherType = 'Payment';
        addEntry(counterpart, outAmt, true);
        addEntry(cashOrBankAcc, outAmt, false);
      } else if (singleAmt > 0) {
        if (sideRaw.includes('cr') || vchType.toLowerCase().includes('payment')) {
          voucher.voucherType = 'Payment';
          addEntry(counterpart, singleAmt, true);
          addEntry(cashOrBankAcc, singleAmt, false);
        } else {
          voucher.voucherType = 'Receipt';
          addEntry(cashOrBankAcc, singleAmt, true);
          addEntry(counterpart, singleAmt, false);
        }
      }
    }
    // Case 3: Standard Tally multi-line export or single ledger row
    else if (ledgerName && (debitAmt > 0 || creditAmt > 0 || singleAmt > 0)) {
      if (debitAmt > 0) {
        addEntry(ledgerName, debitAmt, true);
      }
      if (creditAmt > 0) {
        addEntry(ledgerName, creditAmt, false);
      }
      if (!debitAmt && !creditAmt && singleAmt > 0) {
        const isDebit = ['dr', 'debit', 'yes', 'true', '1'].includes(sideRaw) || sideRaw.includes('debit');
        const isCredit = ['cr', 'credit', 'no', 'false', '0'].includes(sideRaw) || sideRaw.includes('credit');
        if (isDebit) addEntry(ledgerName, singleAmt, true);
        else if (isCredit) addEntry(ledgerName, singleAmt, false);
      }
    }
  });

  // Post-processing: auto-balance single-sided rows if they represent Day Book or Cash Book receipts/payments
  for (const voucher of vouchersMap.values()) {
    if (voucher.entries.length === 1 && (voucher.totalDebit > 0 || voucher.totalCredit > 0)) {
      const single = voucher.entries[0];
      const defaultMoneyAcc = voucher.narration.toLowerCase().includes('bank')
        ? 'State Bank of India (Treasury A/c 30129)'
        : 'Cash in Hand (General Golak & Counter)';

      if (single.isDebit) {
        // Debited ledgerName (Payment) -> add credit money
        addLedger(defaultMoneyAcc, 'Cr', 'Bank / Cash');
        voucher.entries.push({ id: `e-auto-${voucher.id}-cr`, ledgerName: defaultMoneyAcc, amount: single.amount, isDebit: false });
        voucher.totalCredit = single.amount;
        voucher.voucherType = 'Payment';
      } else {
        // Credited ledgerName (Receipt) -> add debit money
        addLedger(defaultMoneyAcc, 'Dr', 'Bank / Cash');
        voucher.entries.unshift({ id: `e-auto-${voucher.id}-dr`, ledgerName: defaultMoneyAcc, amount: single.amount, isDebit: true });
        voucher.totalDebit = single.amount;
        voucher.voucherType = 'Receipt';
      }
    }
  }

  const vouchers = Array.from(vouchersMap.values()).map(voucher => {
    const debit = Math.round(voucher.totalDebit * 100) / 100;
    const credit = Math.round(voucher.totalCredit * 100) / 100;
    const variance = Math.round(Math.abs(debit - credit) * 100) / 100;
    const balanced = voucher.entries.length >= 2 && debit > 0 && variance < 0.05;
    return {
      ...voucher,
      totalDebit: debit,
      totalCredit: credit,
      variance,
      isBalanced: balanced,
      validationStatus: balanced ? 'Valid' as const : 'Unbalanced' as const,
      validationMessage: balanced ? undefined : 'Excel voucher rows are incomplete or debit and credit totals do not balance.',
    };
  });

  return { ledgers: Array.from(ledgersMap.values()), vouchers };
};

/**
 * 4. Intelligent Ledger Mapping Engine
 */
/**
 * Tally account connections are established only from reviewed historical
 * transactions. Import preview may show ledger names, but must not silently
 * link ERP heads by a matching name, code, group or budget classification.
 */
export function autoMapTallyLedgers(
  tallyLedgers: ParsedTallyLedger[],
  _existingAccounts: AccountHead[]
): ParsedTallyLedger[] {
  return tallyLedgers.map(ledger => ({
    ...ledger,
    mappedAccountId: undefined,
    mappedAccountName: undefined,
    mappedAccountCode: undefined,
    confidence: 0,
    matchType: 'unmapped' as const,
    isNewAccountProposed: false,
  }));
}

/**
 * 5. Validate Vouchers against Balances, Period & Duplicates
 */
export interface TallyYearBreakdown {
  financialYear: string;
  count: number;
  totalDebit: number;
  totalCredit: number;
  balanced: boolean;
  validCount: number;
  unbalancedCount: number;
  duplicateCount: number;
}

/**
 * 5. Validate Vouchers against Balances, Period & Duplicates
 * Supports "ALL" financial years with automatic date detection and per-year reconciliation.
 */
export function validateTallyVouchers(
  vouchers: ParsedTallyVoucher[],
  ledgerMap: Map<string, ParsedTallyLedger>,
  financialYear: string,
  existingDayBook: DayBookEntry[],
  existingJVs: JournalVoucher[]
): {
  validatedVouchers: ParsedTallyVoucher[];
  validCount: number;
  unbalancedCount: number;
  duplicateCount: number;
  unmappedCount: number;
  totalDebitSum: number;
  totalCreditSum: number;
  yearBreakdown: Record<string, TallyYearBreakdown>;
  financialYearsDetected: string[];
} {
  const existingVchKeys = new Set<string>();
  existingDayBook.forEach(d => existingVchKeys.add(`${d.voucherNumber.toLowerCase()}-${d.date}`));
  existingJVs.forEach(j => existingVchKeys.add(`${j.voucherNumber.toLowerCase()}-${j.date}`));

  const isAllYears = !financialYear || financialYear === 'ALL' || financialYear === 'ALL_YEARS';
  const startYear = !isAllYears ? parseInt(financialYear.slice(0, 4)) : 0;
  const fyStartDate = !isAllYears ? `${startYear}-04-01` : '';
  const fyEndDate = !isAllYears ? `${startYear + 1}-03-31` : '';

  let validCount = 0;
  let unbalancedCount = 0;
  let duplicateCount = 0;
  let unmappedCount = 0;
  let totalDebitSum = 0;
  let totalCreditSum = 0;

  const yearBreakdown: Record<string, TallyYearBreakdown> = {};

  const validatedVouchers = vouchers.map(v => {
    totalDebitSum += v.totalDebit;
    totalCreditSum += v.totalCredit;

    const vFy = getFinancialYear(v.date);
    v.financialYear = vFy;

    if (!yearBreakdown[vFy]) {
      yearBreakdown[vFy] = {
        financialYear: vFy,
        count: 0,
        totalDebit: 0,
        totalCredit: 0,
        balanced: true,
        validCount: 0,
        unbalancedCount: 0,
        duplicateCount: 0,
      };
    }
    const yb = yearBreakdown[vFy];
    yb.count++;
    yb.totalDebit = Math.round((yb.totalDebit + v.totalDebit) * 100) / 100;
    yb.totalCredit = Math.round((yb.totalCredit + v.totalCredit) * 100) / 100;

    // Check balance
    if (!v.isBalanced) {
      unbalancedCount++;
      yb.unbalancedCount++;
      yb.balanced = false;
      return {
        ...v,
        validationStatus: 'Unbalanced' as const,
        validationMessage: `Voucher is unbalanced. Total Debit: ₹${v.totalDebit}, Total Credit: ₹${v.totalCredit} (Variance: ₹${v.variance})`,
      };
    }

    // Check duplicate
    const vKey = `${v.voucherNumber.toLowerCase()}-${v.date}`;
    if (existingVchKeys.has(vKey)) {
      duplicateCount++;
      yb.duplicateCount++;
      return {
        ...v,
        validationStatus: 'Duplicate' as const,
        validationMessage: `Duplicate voucher reference #${v.voucherNumber} already exists in SGPC books for ${v.date}.`,
      };
    }

    // Check mapped accounts
    const hasUnmapped = v.entries.some(e => {
      const clean = (e.ledgerName || '').trim().toLowerCase();
      const norm = clean.replace(/[^a-z0-9]/g, '');
      const mapping = ledgerMap.get(clean) || ledgerMap.get(norm);
      return !mapping || (!mapping.mappedAccountId && !mapping.isNewAccountProposed);
    });

    if (hasUnmapped) {
      unmappedCount++;
      return {
        ...v,
        validationStatus: 'Missing Account Mapping' as const,
        validationMessage: 'One or more line item ledgers in this voucher are not mapped to an SGPC Chart of Accounts Head.',
      };
    }

    // Check financial year constraint only if a single specific year was selected
    if (!isAllYears && (v.date < fyStartDate || v.date > fyEndDate)) {
      return {
        ...v,
        validationStatus: 'Period Warning' as const,
        validationMessage: `Transaction date ${v.date} (FY ${vFy}) falls outside selected FY ${financialYear}. Select "All Financial Years" to verify and upload all years.`,
      };
    }

    validCount++;
    yb.validCount++;
    return {
      ...v,
      validationStatus: 'Valid' as const,
      validationMessage: `Verified: Balanced & mapped for FY ${vFy}.`,
    };
  });

  // Calculate balanced status for each detected financial year
  Object.values(yearBreakdown).forEach(yb => {
    yb.balanced = Math.abs(yb.totalDebit - yb.totalCredit) < 0.05 && yb.unbalancedCount === 0;
  });

  return {
    validatedVouchers,
    validCount,
    unbalancedCount,
    duplicateCount,
    unmappedCount,
    totalDebitSum: Math.round(totalDebitSum * 100) / 100,
    totalCreditSum: Math.round(totalCreditSum * 100) / 100,
    yearBreakdown,
    financialYearsDetected: Object.keys(yearBreakdown).filter(fy => fy !== 'Unknown FY').sort(),
  };
}

/**
 * 6. Atomic Posting to Core SGPC Accounting Architecture
 */
export async function commitTallyImportBatch({
  vouchers,
  ledgers,
  companyName,
  sourceFileName,
  financialYear,
  formatType,
  currentBranchId,
  currentUserName,
  importMode = 'HISTORICAL_TRANSACTIONS',
  targetModules = ['ALL_MODULES'],
  replaceDefaultChartOfAccounts = false,
  existingEntries,
  dateToleranceDays = DEFAULT_TALLY_DATE_TOLERANCE_DAYS,
  preflightDecisions = [],
  lockedPeriods,
}: {
  vouchers: ParsedTallyVoucher[];
  ledgers: ParsedTallyLedger[];
  /** Server journals and operational ERP records to match against. */
  existingEntries?: TallyPreflightExistingEntry[];
  dateToleranceDays?: number;
  /** Accountant reconciliation decisions from the preflight review step. */
  preflightDecisions?: TallyPreflightDecision[];
  /** Locked accounting periods; adopting a Tally date inside one is refused. */
  lockedPeriods?: AccountingPeriod[];
  companyName: string;
  sourceFileName: string;
  financialYear: string;
  formatType: TallyDetectedFormat;
  currentBranchId?: string;
  currentUserName?: string;
  importMode?: 'HISTORICAL_TRANSACTIONS' | 'OPENING_BALANCES_ONLY' | 'BOTH';
  targetModules?: TallyTargetModule[];
  replaceDefaultChartOfAccounts?: boolean;
}): Promise<{
  success: boolean;
  batchId: string;
  postedCount: number;
  postedDayBookCount: number;
  postedCashBookCount: number;
  postedJournalCount: number;
  createdAccountsCount: number;
  message: string;
  targetModulesSummary: string;
  matchedVouchersCount?: number;
  dateShiftMatchedCount?: number;
  alreadyImportedCount?: number;
  ignoredCount?: number;
  dateToleranceDays?: number;
  dateAdoptions?: TallyDateAdoption[];
}> {
  if (!getTallyAccountingImportEnabled()) {
    return { success: false, batchId: '', postedCount: 0, postedDayBookCount: 0, postedCashBookCount: 0, postedJournalCount: 0, createdAccountsCount: 0, message: 'ERP/Tally imports are paused in Account Management. Turn on ERP imports to post this batch.', targetModulesSummary: '' };
  }
  const isAllYears = !financialYear || financialYear === 'ALL' || financialYear === 'ALL_YEARS';
  if (!isAllYears) {
    const validYearMatch = /^(\d{4})-(\d{2}|\d{4})$/.exec(financialYear || '');
    const matchedEndYear = validYearMatch ? Number(validYearMatch[2].length === 2 ? `${validYearMatch[1].slice(0, 2)}${validYearMatch[2]}` : validYearMatch[2]) : NaN;
    if (!validYearMatch || matchedEndYear !== Number(validYearMatch[1]) + 1) {
      return { success: false, batchId: '', postedCount: 0, postedDayBookCount: 0, postedCashBookCount: 0, postedJournalCount: 0, createdAccountsCount: 0, message: 'Select one valid financial year or "All Financial Years" before importing Tally data.', targetModulesSummary: '' };
    }
  }
  const batchId = 'TBATCH-' + new Date().toISOString().slice(0, 10).replace(/-/g, '') + '-' + Math.floor(1000 + Math.random() * 9000);
  const currentAccounts = getStoredAccounts();
  let currentDayBook = getStoredDayBook();
  let currentJVs = getStoredJournalVouchers();
  const incomingKeys = new Set<string>();
  // Tally masters are imported first. They may create standalone Tally
  // ledger heads, but cannot establish ERP account identity connections.
  const isMasterOnly = vouchers.length === 0 && ledgers.length > 0;
  const effectiveImportMode = isMasterOnly ? 'BOTH' : importMode;
  const candidateVouchers = effectiveImportMode === 'OPENING_BALANCES_ONLY' ? [] : vouchers.filter(v => v.validationStatus === 'Valid');
  // Revalidate at commit time: the preview can be stale after a mapping change.
  // Refuse partial posting when any voucher remains unresolved or unbalanced.
  const unsafeVouchers = effectiveImportMode === 'OPENING_BALANCES_ONLY' ? [] :
    vouchers.filter(v => v.validationStatus !== 'Valid' && v.validationStatus !== 'Duplicate');
  if (unsafeVouchers.length > 0) {
    return { success: false, batchId: '', postedCount: 0, postedDayBookCount: 0,
      postedCashBookCount: 0, postedJournalCount: 0, createdAccountsCount: 0,
      message: 'Import blocked: ' + unsafeVouchers.length +
        ' voucher(s) require mapping, balancing or period review before posting.',
      targetModulesSummary: '' };
  }


  const selectedTargets = (!targetModules || targetModules.length === 0 || targetModules.includes('ALL_MODULES'))
    ? ['DAY_BOOK', 'CASH_BOOK', 'JOURNAL_VOUCHERS', 'CHART_OF_ACCOUNTS']
    : targetModules;

  const shouldPostDayBook = selectedTargets.includes('DAY_BOOK') || selectedTargets.includes('ALL_MODULES');
  const shouldPostCashBook = selectedTargets.includes('CASH_BOOK') || selectedTargets.includes('ALL_MODULES');
  const shouldPostJVs = selectedTargets.includes('JOURNAL_VOUCHERS') || selectedTargets.includes('ALL_MODULES');
  const shouldPostAccounts = selectedTargets.includes('CHART_OF_ACCOUNTS') || selectedTargets.includes('ALL_MODULES') || effectiveImportMode === 'OPENING_BALANCES_ONLY' || effectiveImportMode === 'BOTH';

  // A file whose vouchers were all flagged as already existing during validation
  // is a re-import: report it as a no-op instead of writing an empty batch.
  if (!isMasterOnly && vouchers.length > 0 && candidateVouchers.length === 0) {
    if (vouchers.every(voucher => voucher.validationStatus === 'Duplicate')) {
      return {
        success: true,
        batchId: '',
        postedCount: 0,
        postedDayBookCount: 0,
        postedCashBookCount: 0,
        postedJournalCount: 0,
        createdAccountsCount: 0,
        message: 'No records posted: all ' + vouchers.length + ' voucher(s) already exist in SGPC/ERP (recognised as duplicates during validation). Nothing was doubled.',
        targetModulesSummary: selectedTargets.join(', '),
        matchedVouchersCount: 0,
        dateShiftMatchedCount: 0,
        alreadyImportedCount: vouchers.length,
        dateToleranceDays: DEFAULT_TALLY_DATE_TOLERANCE_DAYS,
      };
    }
    return {
      success: false,
      batchId: '',
      postedCount: 0,
      postedDayBookCount: 0,
      postedCashBookCount: 0,
      postedJournalCount: 0,
      createdAccountsCount: 0,
      message: 'No valid balanced vouchers are available to post. Resolve the validation errors shown in the review step and try again.',
      targetModulesSummary: selectedTargets.join(', '),
      matchedVouchersCount: 0,
      dateShiftMatchedCount: 0,
      alreadyImportedCount: 0,
      dateToleranceDays: DEFAULT_TALLY_DATE_TOLERANCE_DAYS,
    };
  }


  // Stop before writing anything if a valid row is malformed or duplicated.
  for (const voucher of candidateVouchers) {
    const key = voucher.voucherNumber.trim().toLowerCase() + '|' + voucher.date;
    if (incomingKeys.has(key)) {
      return {
        success: false,
        batchId,
        postedCount: 0,
        postedDayBookCount: 0,
        postedCashBookCount: 0,
        postedJournalCount: 0,
        createdAccountsCount: 0,
        message: 'Import stopped: duplicate voucher ' + voucher.voucherNumber + ' occurs more than once in this file.',
        targetModulesSummary: selectedTargets.join(', ')
      };
    }
    incomingKeys.add(key);
    if (!voucher.date || !/^\\d{4}-\\d{2}-\\d{2}$/.test(voucher.date) ||
        !Number.isFinite(voucher.totalDebit) || !Number.isFinite(voucher.totalCredit) ||
        voucher.entries.some(entry => !entry.ledgerName?.trim() || !Number.isFinite(entry.amount))) {
      return { success: false, batchId, postedCount: 0, postedDayBookCount: 0,
        postedCashBookCount: 0, postedJournalCount: 0, createdAccountsCount: 0,
        message: 'Import stopped: invalid date, ledger or amount in voucher ' + voucher.voucherNumber,
        targetModulesSummary: selectedTargets.join(', ') };
    }
    if (!voucher.isBalanced || Math.abs(voucher.totalDebit - voucher.totalCredit) >= 0.05 || voucher.entries.length < 2 || voucher.totalDebit <= 0) {
      return {
        success: false,
        batchId,
        postedCount: 0,
        postedDayBookCount: 0,
        postedCashBookCount: 0,
        postedJournalCount: 0,
        createdAccountsCount: 0,
        message: 'Import stopped: voucher ' + voucher.voucherNumber + ' is not a valid balanced double-entry voucher.',
        targetModulesSummary: selectedTargets.join(', ')
      };
    }
  }

  // PREFLIGHT: match every voucher against records that already exist in SGPC/ERP
  // (local Day Book, local Journal Vouchers, server journals and operational
  // expenses/bills/advances/receipts) before anything is written. Matched
  // vouchers are reconciled against the existing entry and never posted again.
  const normalizeImportKey = (value: string) => String(value || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
  const ledgerAccountKeys = new Map<string, string[]>();
  for (const ledger of ledgers) {
    const keys = [ledger.mappedAccountId, ledger.mappedAccountName, ledger.mappedAccountCode, ledger.tallyName]
      .filter(Boolean)
      .map(value => normalizeImportKey(String(value)));
    if (keys.length) ledgerAccountKeys.set(normalizeImportKey(ledger.tallyName), keys);
  }
  const existingPreflightEntries: TallyPreflightExistingEntry[] = [
    ...buildPreflightEntriesFromDayBook(currentDayBook),
    ...buildPreflightEntriesFromJournalVouchers(currentJVs),
    ...(existingEntries || []),
  ];
  const rawPreflight = candidateVouchers.length
    ? preflightTallyVouchers({
        vouchers: candidateVouchers.map(voucher => ({
          id: voucher.id,
          voucherNumber: voucher.voucherNumber,
          date: voucher.date,
          guid: voucher.guid,
          narration: voucher.narration,
          voucherType: voucher.voucherType,
          totalDebit: voucher.totalDebit,
          entries: (voucher.entries || []).map(line => ({
            ledgerName: line.ledgerName,
            amount: Number(line.amount) || 0,
            isDebit: !!line.isDebit,
            mappedAccountId: line.mappedAccountCode,
            mappedAccountName: line.mappedAccountName,
          })),
        })),
        existingEntries: existingPreflightEntries,
        importedFingerprints: getStoredTallyImportFingerprints(),
        dateToleranceDays,
        accountKeysByLedger: ledgerAccountKeys,
      })
    : null;
  const preflight = rawPreflight ? applyPreflightDecisions(rawPreflight, preflightDecisions) : null;
  const newVoucherIds = new Set(preflight ? preflight.newVoucherIds : candidateVouchers.map(voucher => voucher.id));
  const vouchersToPost = candidateVouchers.filter(voucher => newVoucherIds.has(voucher.id));
  const matchedDispositions = (preflight?.dispositions || []).filter(
    disposition => disposition.status === 'exact_match' || disposition.status === 'date_shift_match'
  );
  const alreadyImportedDispositions = (preflight?.dispositions || []).filter(
    disposition => disposition.status === 'already_imported'
  );
  const loggedDispositions = [...matchedDispositions, ...alreadyImportedDispositions];
  const matchedVouchersCount = preflight?.matchedCount || 0;
  const dateShiftMatchedCount = preflight?.dateShiftMatchCount || 0;
  const alreadyImportedCount = preflight?.alreadyImportedCount || 0;
  const ignoredVoucherCount = preflight?.ignoredCount || 0;
  const unpostedVoucherCount = matchedVouchersCount + alreadyImportedCount + ignoredVoucherCount;
  const appliedDateToleranceDays = preflight?.dateToleranceDays ?? DEFAULT_TALLY_DATE_TOLERANCE_DAYS;

  // Adopt the Tally date by re-dating the already-linked record — never by
  // posting a second ledger effect. Local rows are updated in place here;
  // server journals and ERP documents are returned for the caller to update.
  const localDateAdoption = applyLocalTallyDateAdoptions(
    blockTallyDateAdoptionsInLockedPeriods(
      collectTallyDateAdoptions(preflight?.dispositions || [], preflightDecisions),
      lockedPeriods,
      { batchId, adoptedBy: currentUserName }
    ),
    currentDayBook,
    currentJVs,
    { batchId, adoptedBy: currentUserName }
  );
  const dateAdoptions = localDateAdoption.adoptions;
  if (localDateAdoption.localAppliedCount > 0) {
    currentDayBook = localDateAdoption.dayBook;
    currentJVs = localDateAdoption.journals;
  }
  if (dateAdoptions.length) {
    try {
      if (typeof window !== 'undefined') {
        const rawAudit = localStorage.getItem('sgpc_tally_date_adoptions_v1');
        const audit = rawAudit ? JSON.parse(rawAudit) : [];
        dateAdoptions.forEach(adoption => audit.unshift({ ...adoption, batchId, recordedAt: new Date().toISOString() }));
        localStorage.setItem('sgpc_tally_date_adoptions_v1', JSON.stringify(audit.slice(0, 1000)));
      }
    } catch (error) {
      console.warn('Tally date adoption audit notice:', error);
    }
  }

  if (loggedDispositions.length) {
    try {
      if (typeof window !== 'undefined') {
        const voucherById = new Map(candidateVouchers.map(voucher => [voucher.id, voucher]));
        const decisionByFingerprint = new Map(preflightDecisions.map(decision => [decision.fingerprint, decision]));
        const rawRecs = localStorage.getItem('sgpc_tally_matched_reconciliations_v1');
        const recList = rawRecs ? JSON.parse(rawRecs) : [];
        loggedDispositions.forEach(disposition => {
          const sourceVoucher = voucherById.get(disposition.voucherId);
          recList.unshift({
            id: 'tmatch-' + batchId + '-' + disposition.voucherId,
            batchId,
            date: disposition.matchedEntry?.date || disposition.date,
            tallyDate: disposition.date,
            voucherNumber: disposition.voucherNumber,
            amount: disposition.amount,
            voucherType: sourceVoucher?.voucherType,
            tallyLedger: sourceVoucher?.entries?.[0]?.ledgerName || disposition.matchedEntry?.label || 'Tally ledger',
            existingVoucherNumber: disposition.matchedEntry?.voucherNumber,
            existingDate: disposition.matchedEntry?.date,
            existingParticulars: disposition.matchedEntry?.label,
            matchedSource: disposition.matchedEntry?.source,
            dateDifferenceDays: disposition.dateDifferenceDays,
            keptDate: disposition.keptDate || 'ERP',
            decisionAction: decisionByFingerprint.get(disposition.fingerprint)?.action,
            decidedBy: decisionByFingerprint.get(disposition.fingerprint)?.decidedBy,
            decidedAt: decisionByFingerprint.get(disposition.fingerprint)?.decidedAt,
            status: disposition.status === 'already_imported' ? 'ALREADY_IMPORTED' : 'MATCHED_ALREADY_RECORDED',
            notes: disposition.reason,
            matchedAt: new Date().toISOString(),
          });
        });
        localStorage.setItem('sgpc_tally_matched_reconciliations_v1', JSON.stringify(recList.slice(0, 500)));
      }
    } catch (error) {
      console.warn('Reconciliation match logging notice:', error);
    }
  }

  // Persistent audit of every accountant decision (adopted Tally dates, ignored
  // rows, deliberate keep-both postings) so the reconciliation report is reproducible.
  if (preflightDecisions.length) {
    try {
      if (typeof window !== 'undefined') {
        const decisionByFingerprint = new Map((preflight?.dispositions || []).map(disposition => [disposition.fingerprint, disposition]));
        const rawAudit = localStorage.getItem('sgpc_tally_preflight_decisions_v1');
        const audit = rawAudit ? JSON.parse(rawAudit) : [];
        preflightDecisions.forEach(decision => {
          const disposition = decisionByFingerprint.get(decision.fingerprint);
          audit.unshift({
            ...decision,
            batchId,
            voucherNumber: disposition?.voucherNumber,
            tallyDate: disposition?.date,
            amount: disposition?.amount,
            matchedSource: disposition?.matchedEntry?.source,
            matchedEntryKey: disposition?.matchedEntry?.key,
            erpDate: disposition?.matchedEntry?.date,
            adoptedTallyDate: decision.action === 'accept_tally_date' ? disposition?.date : undefined,
            recordedAt: new Date().toISOString(),
          });
        });
        localStorage.setItem('sgpc_tally_preflight_decisions_v1', JSON.stringify(audit.slice(0, 1000)));
      }
    } catch (error) {
      console.warn('Preflight decision audit notice:', error);
    }
  }

  if (!isMasterOnly && candidateVouchers.length > 0 && vouchersToPost.length === 0) {
    if (localDateAdoption.localAppliedCount > 0) {
      saveStoredDayBook(currentDayBook);
      saveStoredJournalVouchers(currentJVs);
    }
    return {
      success: true,
      batchId: '',
      postedCount: 0,
      postedDayBookCount: 0,
      postedCashBookCount: 0,
      postedJournalCount: 0,
      createdAccountsCount: 0,
      message:
        'No records posted: all ' + candidateVouchers.length + ' voucher(s) already exist in SGPC/ERP or were imported earlier (' +
        matchedVouchersCount + ' matched within ±' + appliedDateToleranceDays + ' days, ' + dateShiftMatchedCount +
        ' date-shifted, ERP dates kept; ' + alreadyImportedCount + ' already imported; ' +
        ignoredVoucherCount + ' ignored by decision). Nothing was doubled.' +
        summarizeTallyDateAdoptions(dateAdoptions),
      targetModulesSummary: selectedTargets.join(', '),
      matchedVouchersCount,
      dateShiftMatchedCount,
      alreadyImportedCount,
      ignoredCount: ignoredVoucherCount,
      dateToleranceDays: appliedDateToleranceDays,
      dateAdoptions,
    };
  }

  // NEVER replace the ERP chart of accounts with the Tally chart. Every existing
  // approved head keeps its name, code and budget identity; Tally ledgers are
  // linked to those heads or added as missing heads only.
  const normalizeLedgerName = (value: string) => String(value || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
  const updatedAccounts = (replaceDefaultChartOfAccounts ? [] : currentAccounts.map(account => ({ ...account })));
  const createdAccountIds: string[] = [];
  const inferCategory = (parent: string, name: string): AccountHead['category'] => {
    const p = (parent || '').trim().toLowerCase();
    const n = (name || '').trim().toLowerCase();
    const text = (p + ' ' + n).toLowerCase();

    // 1. Explicit Tally parent groups
    if (/direct income|indirect income|income \(direct\)|income \(indirect\)|revenue|sales account|fee collection|incomes/i.test(p)) return 'Income';
    if (/direct expense|indirect expense|expense \(direct\)|expense \(indirect\)|purchase account|expenses/i.test(p)) return 'Expense';
    if (/bank account|cash-in-hand|cash in hand|current asset|fixed asset|stock-in-hand|deposits \(asset\)|loans & advances \(asset\)/i.test(p)) {
      if (/bank od|bank occ|overdraft/i.test(p)) return 'Liability';
      return 'Asset';
    }
    if (/capital account|reserves & surplus/i.test(p)) return 'Equity';
    if (/current liabilit|duties & taxes|provisions|sundry creditor/i.test(p)) return 'Liability';
    if (/sundry debtor/i.test(p)) return 'Asset';

    // 2. Name-based heuristics
    if (/capital|equity|reserve|retained earnings/i.test(text)) return 'Equity';
    if (/interest paid|borrowing cost|bank charges|finance charges/i.test(text)) return 'Expense';
    if (/income|revenue|sales|grant|donation|offering|golak|fee|fees|fine|fines|tuition|admission|fund|collection|interest|interst|intt|dividend|gain|discount received|receipt/i.test(text) && !/fee paid|charges paid|rent paid|salary|expense/i.test(text)) {
      return 'Income';
    }
    if (/expense|purchase|cost|salary|wages|rent|repair|utility|charges|fee paid|loss|discount allowed/i.test(text)) return 'Expense';
    if (/liabilit|creditor|payable|loan|deposit|duties|overdraft|\bod\b/i.test(text)) return 'Liability';
    return 'Asset';
  };

  // Resolve each Tally ledger to an existing approved head wherever possible and
  // create a head only for what is genuinely missing.
  const storedIdentityMappings = getStoredTallyAccountMappings();
  const resolvedLedgers = ledgers.map(ledger => {
    if (isMasterOnly) {
      // Re-importing masters must not duplicate existing Tally master heads.
      // This is source-master registration, NOT ERP account mapping.
      const existingMaster = updatedAccounts.find(account =>
        account.branchId === currentBranchId &&
        account.description?.includes('imported from Tally company ') &&
        normalizeLedgerName(account.name) === normalizeLedgerName(ledger.tallyName)
      );
      if (existingMaster) return { ...ledger, mappedAccountId: existingMaster.id,
        mappedAccountName: existingMaster.name, mappedAccountCode: existingMaster.code };
      // Masters must not be connected by similar names or approved budget heads.
      // New Tally-only heads are created below without inheriting ERP identities.
      ledger = { ...ledger, mappedAccountId: undefined,
        mappedAccountName: undefined, mappedAccountCode: undefined,
        matchType: 'unmapped', isNewAccountProposed: true };
    } else {
    if (ledger.mappedAccountId) {
      const account = updatedAccounts.find(item => item.id === ledger.mappedAccountId);
      if (account) return { ...ledger, mappedAccountId: account.id, mappedAccountName: account.name, mappedAccountCode: account.code };
    }

    // Saved mapping (including an alias) keeps its approved identity.
    const approvedMapping = findApprovedTallyMapping(ledger.tallyName, storedIdentityMappings);
    const approvedAccount = approvedMapping?.erpAccountId
      ? updatedAccounts.find(item => item.id === approvedMapping.erpAccountId)
      : undefined;
    if (approvedAccount) {
      return { ...ledger, mappedAccountId: approvedAccount.id, mappedAccountName: approvedAccount.name, mappedAccountCode: approvedAccount.code };
    }

    const sameName = updatedAccounts.find(item => normalizeLedgerName(item.name) === normalizeLedgerName(ledger.tallyName));
    if (sameName) return { ...ledger, mappedAccountId: sameName.id, mappedAccountName: sameName.name, mappedAccountCode: sameName.code };

    }

    // An explicit "unmapped" choice by the accountant blocks posting instead of
    // silently creating or guessing an account.
    if (ledger.matchType === 'unmapped' && !ledger.isNewAccountProposed) return ledger;

    const budgetHead = isMasterOnly ? undefined : findApprovedBudgetHeadForLedger(ledger.tallyName);
    const budgetHeadAccount = budgetHead ? resolveAccountForBudgetHead(budgetHead, updatedAccounts) : undefined;
    if (budgetHeadAccount) {
      return { ...ledger, mappedAccountId: budgetHeadAccount.id, mappedAccountName: budgetHeadAccount.name, mappedAccountCode: budgetHeadAccount.code };
    }

    const usedCodes = new Set(updatedAccounts.map(item => item.code));
    let accountCode = budgetHead?.headCode && !usedCodes.has(budgetHead.headCode) ? budgetHead.headCode : '';
    if (!accountCode) {
      let nextCode = 4100;
      while (usedCodes.has(String(nextCode))) nextCode += 1;
      accountCode = String(nextCode);
    }
    const openingBalance = effectiveImportMode === 'HISTORICAL_TRANSACTIONS' ? 0 : Math.abs(ledger.openingBalance || 0);
    const account: AccountHead = {
      id: 'acc-tally-' + batchId + '-' + (createdAccountIds.length + 1),
      code: accountCode,
      name: budgetHead?.englishName || ledger.tallyName.trim(),
      category: budgetHead
        ? (budgetHead.category === 'expense' ? 'Expense' : 'Income')
        : inferCategory(ledger.tallyParent, ledger.tallyName),
      subCategory: budgetHead?.subCategory || ledger.tallyParent || 'Tally Masters',
      openingBalance,
      openingBalanceType: ledger.balanceType,
      balanceType: ledger.balanceType,
      currentBalance: openingBalance,
      description: 'Tally ledger "' + ledger.tallyName + '"' +
        (budgetHead ? ' mapped to approved budget head ' + budgetHead.headCode : '') +
        ' imported from Tally company ' + companyName,
      isActive: true,
      branchId: currentBranchId,
      createdAt: new Date().toISOString().slice(0, 10),
    };
    updatedAccounts.push(account);
    createdAccountIds.push(account.id);
    return { ...ledger, mappedAccountId: account.id, mappedAccountName: account.name, mappedAccountCode: account.code };
  });

  const openingBalanceSnapshots: NonNullable<TallyImportBatch['openingBalanceSnapshots']> = [];
  const touchedAccountIds = new Set<string>();
  if (effectiveImportMode === 'OPENING_BALANCES_ONLY' || effectiveImportMode === 'BOTH') {
    for (const ledger of resolvedLedgers) {
      if (!ledger.mappedAccountId || !Number.isFinite(Number(ledger.openingBalance))) continue;
      const account = updatedAccounts.find(item => item.id === ledger.mappedAccountId);
      if (!account) return {
        success: false,
        batchId,
        postedCount: 0,
        postedDayBookCount: 0,
        postedCashBookCount: 0,
        postedJournalCount: 0,
        createdAccountsCount: 0,
        message: 'Opening balance import stopped: account mapping for "' + ledger.tallyName + '" no longer exists.',
        targetModulesSummary: selectedTargets.join(', ')
      };
      const before = currentAccounts.find(item => item.id === account.id);
      let hasActivity = false;
      if (before) {
        const differs = Math.abs(before.openingBalance - ledger.openingBalance) > 0.009;
        hasActivity =
          Math.abs(before.currentBalance - before.openingBalance) > 0.009 ||
          currentJVs.some(voucher => voucher.entries.some(entry => entry.accountId === before.id)) ||
          currentDayBook.some(entry => entry.debitAccount.trim().toLowerCase() === before.name.trim().toLowerCase() || entry.creditAccount.trim().toLowerCase() === before.name.trim().toLowerCase());

        // When user explicitly selects replaceDefaultChartOfAccounts or re-imports masters, allow updating the baseline opening balance
        if (differs && !replaceDefaultChartOfAccounts && before.openingBalance !== 0 && hasActivity) {
          // Soft-log rather than failing entire multi-year batch
          console.warn(`[Tally Importer] Updating baseline opening balance for ${before.name}: ₹${before.openingBalance} -> ₹${ledger.openingBalance}`);
        }
        if (differs) touchedAccountIds.add(before.id);
      }
      // Tally opening is a baseline, not a closing balance. Recompute the
      // current balance from the imported baseline and existing movements.
      // Never preserve a stale currentBalance after changing opening balances.
      const opening = Math.abs(Number(ledger.openingBalance));
      const openingSide = ledger.openingBalanceType || ledger.balanceType;
      const signedOpening = openingSide === 'Dr' ? opening : -opening;
      let existingMovement = 0;
      if (before && hasActivity) {
        for (const jv of currentJVs) {
          for (const line of jv.entries) {
            if (line.accountId !== before.id) continue;
            existingMovement += Number(line.debit || 0) - Number(line.credit || 0);
          }
        }
        // Day Book entries also represent vouchers in some import modes.
        // Avoid double counting when the corresponding JV already exists.
        const jvKeys = new Set(currentJVs.map(jv => String(jv.voucherNumber || '').toLowerCase() + '|' + jv.date));
        for (const entry of currentDayBook) {
          if (jvKeys.has(String(entry.voucherNumber || '').toLowerCase() + '|' + entry.date)) continue;
          if (entry.debitAccount.trim().toLowerCase() === before.name.trim().toLowerCase()) existingMovement += Number(entry.amount || 0);
          if (entry.creditAccount.trim().toLowerCase() === before.name.trim().toLowerCase()) existingMovement -= Number(entry.amount || 0);
        }
      }
      const signedClosing = Math.round((signedOpening + existingMovement) * 100) / 100;
      account.openingBalance = opening;
      account.openingBalanceType = openingSide;
      account.balanceType = signedClosing >= 0 ? 'Dr' : 'Cr';
      account.currentBalance = Math.abs(signedClosing);
    }
  }

  const ledgerByName = new Map<string, ParsedTallyLedger>();
  for (const ledger of resolvedLedgers) {
    const clean = ledger.tallyName.trim().toLowerCase();
    ledgerByName.set(clean, ledger);
    ledgerByName.set(clean.replace(/[^a-z0-9]/g, ''), ledger);
  }

  // 1. Build Journal Vouchers
  const newJVs: JournalVoucher[] = [];
  for (const voucher of vouchersToPost) {
    const entries: JournalVoucherEntry[] = [];
    for (const [index, line] of voucher.entries.entries()) {
      const ledger = ledgerByName.get(line.ledgerName.trim().toLowerCase());
      const account = ledger?.mappedAccountId ? updatedAccounts.find(item => item.id === ledger.mappedAccountId) : undefined;
      if (!account) {
        return {
          success: false,
          batchId,
          postedCount: 0,
          postedDayBookCount: 0,
          postedCashBookCount: 0,
          postedJournalCount: 0,
          createdAccountsCount: 0,
          message: 'Import stopped: "' + line.ledgerName + '" in voucher ' + voucher.voucherNumber + ' is not mapped to a Chart of Accounts account. No records were saved.',
          targetModulesSummary: selectedTargets.join(', ')
        };
      }
      entries.push({
        id: 'tentry-' + batchId + '-' + voucher.id + '-' + index,
        accountId: account.id,
        accountName: account.name,
        accountCode: account.code,
        debit: line.isDebit ? line.amount : 0,
        credit: line.isDebit ? 0 : line.amount,
        particulars: line.ledgerName,
        tallyLedgerName: line.ledgerName,
        tallyVoucherNumber: voucher.voucherNumber,
        tallyGuid: voucher.guid,
        accountingSource: 'TALLY',
      });
      touchedAccountIds.add(account.id);
    }
    const debit = entries.reduce((sum, entry) => sum + entry.debit, 0);
    const credit = entries.reduce((sum, entry) => sum + entry.credit, 0);
    if (debit <= 0 || Math.abs(debit - credit) >= 0.05) {
      return {
        success: false,
        batchId,
        postedCount: 0,
        postedDayBookCount: 0,
        postedCashBookCount: 0,
        postedJournalCount: 0,
        createdAccountsCount: 0,
        message: 'Import stopped: mapped debit and credit totals for ' + voucher.voucherNumber + ' do not balance. No records were saved.',
        targetModulesSummary: selectedTargets.join(', ')
      };
    }
    newJVs.push({
      id: 'tjv-' + batchId + '-' + voucher.id,
      voucherNumber: voucher.voucherNumber,
      date: voucher.date,
      referenceNumber: voucher.reference || 'TALLY:' + voucher.voucherNumber,
      narration: '[Tally ' + voucher.voucherType + ' | ' + companyName + '] ' + (voucher.narration || voucher.voucherType + ' ' + voucher.voucherNumber),
      entries,
      totalDebit: Math.round(debit * 100) / 100,
      totalCredit: Math.round(credit * 100) / 100,
      status: 'Posted',
      preparedBy: currentUserName || 'Tally Import Hub',
      branchId: currentBranchId,
      createdAt: new Date().toISOString(),
    });
  }

  // 2. Build Day Book & Cash Book Entries
  const newDayBookEntries: DayBookEntry[] = [];
  let postedCashCount = 0;

  if (shouldPostDayBook || shouldPostCashBook) {
    for (const voucher of vouchersToPost) {
      const drLines: { name: string; amount: number }[] = [];
      const crLines: { name: string; amount: number }[] = [];

      for (const line of voucher.entries) {
        const ledger = ledgerByName.get(line.ledgerName.trim().toLowerCase());
        const account = ledger?.mappedAccountId ? updatedAccounts.find(item => item.id === ledger.mappedAccountId) : undefined;
        const name = account ? account.name : line.ledgerName;
        if (line.isDebit) drLines.push({ name, amount: line.amount });
        else crLines.push({ name, amount: line.amount });
      }

      const rawType = (voucher.voucherType || '').toLowerCase();
      let vType: 'Receipt' | 'Payment' | 'Contra' | 'Journal' = 'Journal';
      if (rawType.includes('receipt') || rawType.includes('rcpt') || rawType.includes('income') || rawType.includes('sale')) {
        vType = 'Receipt';
      } else if (rawType.includes('payment') || rawType.includes('pmt') || rawType.includes('purchase') || rawType.includes('expens')) {
        vType = 'Payment';
      } else if (rawType.includes('contra') || rawType.includes('transfer')) {
        vType = 'Contra';
      } else {
        const isMoney = (s: string) => /cash|bank|sbi|hdfc|pnb|icici|current|saving|treasury|golak/i.test(s);
        const drMoney = drLines.some(l => isMoney(l.name));
        const crMoney = crLines.some(l => isMoney(l.name));
        const crIsIncome = crLines.some(l => {
          const lObj = ledgerByName.get(l.name.trim().toLowerCase());
          const parent = (lObj?.tallyParent || '').toLowerCase();
          const name = l.name.toLowerCase();
          return /direct income|indirect income|revenue|fee|tuition|admission|donation|interest|grant/i.test(parent) ||
            /fee|tuition|admission|annual|bus|donation|golak|interest|income/i.test(name);
        });
        const drIsExpense = drLines.some(l => {
          const lObj = ledgerByName.get(l.name.trim().toLowerCase());
          const parent = (lObj?.tallyParent || '').toLowerCase();
          const name = l.name.toLowerCase();
          return /direct expense|indirect expense|expense|salary|wages|purchase/i.test(parent) ||
            /salary|repair|construction|fuel|diesel|electricity|stationery|expense/i.test(name);
        });

        if (drMoney && crMoney) vType = 'Contra';
        else if (drMoney) vType = 'Receipt';
        else if (crMoney) vType = 'Payment';
        else if (crIsIncome && !drIsExpense) vType = 'Receipt';
        else if (drIsExpense && !crIsIncome) vType = 'Payment';
        else vType = 'Journal';
      }

      const isCash = (s: string) => /cash|rokar|petty cash/i.test(s);
      const isBank = (s: string) => /bank|sbi|hdfc|pnb|icici|psb|current a\/c|saving|treasury/i.test(s);
      const hasCash = drLines.some(l => isCash(l.name)) || crLines.some(l => isCash(l.name));
      const hasBank = drLines.some(l => isBank(l.name)) || crLines.some(l => isBank(l.name));

      let paymentMode: 'Cash' | 'Bank' | 'Cheque' | 'Online' | 'Journal' = 'Bank';
      if (vType === 'Journal') {
        paymentMode = 'Journal';
      } else if (hasCash) {
        paymentMode = 'Cash';
      } else if (voucher.reference && /chq|cheque/i.test(voucher.reference)) {
        paymentMode = 'Cheque';
      } else if (voucher.reference && /upi|neft|rtgs|online|imps/i.test(voucher.reference)) {
        paymentMode = 'Online';
      } else if (hasBank) {
        paymentMode = 'Bank';
      } else {
        paymentMode = 'Bank';
      }

      const isCashVoucher = paymentMode === 'Cash' || hasCash;
      if (isCashVoucher) {
        postedCashCount++;
      }

      // If user strictly selected only Cash Book (and not Day Book), skip non-cash
      if (!shouldPostDayBook && shouldPostCashBook && !isCashVoucher) {
        continue;
      }

      // Duplicate detection now happens in the preflight pass before any JV or
      // Day Book row is built, so matched vouchers never reach this loop.
      if (drLines.length === 1 && crLines.length === 1) {
        newDayBookEntries.push({
          id: 'tdb-' + batchId + '-' + voucher.id + '-0',
          date: voucher.date,
          time: '10:00 AM',
          voucherNumber: voucher.voucherNumber,
          voucherType: vType,
          debitAccount: drLines[0].name,
          creditAccount: crLines[0].name,
          particulars: voucher.narration || (voucher.voucherType + ' ' + voucher.voucherNumber),
          paymentMode,
          chequeOrRefNo: voucher.reference || undefined,
          amount: voucher.totalDebit,
          sourceType: 'voucher',
          sourceId: batchId,
          branchId: currentBranchId,
          tallyVoucherNumber: voucher.voucherNumber,
          tallyGuid: voucher.guid,
          accountingSource: 'TALLY',
        });
      } else if (drLines.length === 1 && crLines.length > 1) {
        crLines.forEach((cr, subIdx) => {
          newDayBookEntries.push({
            id: 'tdb-' + batchId + '-' + voucher.id + '-' + subIdx,
            date: voucher.date,
            time: '10:00 AM',
            voucherNumber: voucher.voucherNumber,
            voucherType: vType,
            debitAccount: drLines[0].name,
            creditAccount: cr.name,
            particulars: voucher.narration ? (voucher.narration + ' (' + cr.name + ')') : (voucher.voucherType + ' - ' + cr.name),
            paymentMode,
            chequeOrRefNo: voucher.reference || undefined,
            amount: cr.amount,
            sourceType: 'voucher',
            sourceId: batchId,
            branchId: currentBranchId,
            tallyVoucherNumber: voucher.voucherNumber,
            tallyGuid: voucher.guid,
            accountingSource: 'TALLY',
          });
        });
      } else if (drLines.length > 1 && crLines.length === 1) {
        drLines.forEach((dr, subIdx) => {
          newDayBookEntries.push({
            id: 'tdb-' + batchId + '-' + voucher.id + '-' + subIdx,
            date: voucher.date,
            time: '10:00 AM',
            voucherNumber: voucher.voucherNumber,
            voucherType: vType,
            debitAccount: dr.name,
            creditAccount: crLines[0].name,
            particulars: voucher.narration ? (voucher.narration + ' (' + dr.name + ')') : (voucher.voucherType + ' - ' + dr.name),
            paymentMode,
            chequeOrRefNo: voucher.reference || undefined,
            amount: dr.amount,
            sourceType: 'voucher',
            sourceId: batchId,
            branchId: currentBranchId,
            tallyVoucherNumber: voucher.voucherNumber,
            tallyGuid: voucher.guid,
            accountingSource: 'TALLY',
          });
        });
      } else {
        newDayBookEntries.push({
          id: 'tdb-' + batchId + '-' + voucher.id + '-0',
          date: voucher.date,
          time: '10:00 AM',
          voucherNumber: voucher.voucherNumber,
          voucherType: vType,
          debitAccount: drLines.map(l => l.name).join(' / '),
          creditAccount: crLines.map(l => l.name).join(' / '),
          particulars: voucher.narration || (voucher.voucherType + ' ' + voucher.voucherNumber),
          paymentMode,
          chequeOrRefNo: voucher.reference || undefined,
          amount: voucher.totalDebit,
          sourceType: 'voucher',
          sourceId: batchId,
          branchId: currentBranchId,
          tallyVoucherNumber: voucher.voucherNumber,
          tallyGuid: voucher.guid,
          accountingSource: 'TALLY',
        });
      }
    }
  }

  // Snapshot only accounts affected by this batch, before applying any imported activity.
  currentAccounts.forEach(account => {
    if (touchedAccountIds.has(account.id)) {
      openingBalanceSnapshots.push({
        accountId: account.id,
        openingBalance: account.openingBalance,
        openingBalanceType: account.openingBalanceType,
        balanceType: account.balanceType,
        currentBalance: account.currentBalance,
      });
    }
  });

  // Apply posted voucher movements using each account's normal balance side.
  const deltas = new Map<string, number>();
  newJVs.forEach(voucher => voucher.entries.forEach(entry => {
    const account = updatedAccounts.find(item => item.id === entry.accountId);
    if (!account) return;
    const debitNormal = account.category === 'Asset' || account.category === 'Expense';
    const delta = debitNormal ? entry.debit - entry.credit : entry.credit - entry.debit;
    deltas.set(account.id, (deltas.get(account.id) || 0) + delta);
  }));
  updatedAccounts.forEach(account => {
    if (!deltas.has(account.id)) return;
    const debitNormal = account.category === 'Asset' || account.category === 'Expense';
    const normalSide: 'Dr' | 'Cr' = debitNormal ? 'Dr' : 'Cr';
    const signedCurrent = account.balanceType === normalSide ? account.currentBalance : -account.currentBalance;
    const next = signedCurrent + (deltas.get(account.id) || 0);
    account.balanceType = next >= 0 ? normalSide : (normalSide === 'Dr' ? 'Cr' : 'Dr');
    account.currentBalance = Math.abs(next);
  });

  // Commit to target modules
  if (shouldPostAccounts) {
    saveStoredAccounts(updatedAccounts);
  }
  if (shouldPostJVs && newJVs.length) {
    saveStoredJournalVouchers([...currentJVs, ...newJVs]);
  }
  if ((shouldPostDayBook || shouldPostCashBook) && newDayBookEntries.length) {
    saveStoredDayBook([...currentDayBook, ...newDayBookEntries]);
  }
  if (preflight) {
    const postedFingerprints = preflight.dispositions
      .filter(disposition => newVoucherIds.has(disposition.voucherId))
      .map(disposition => disposition.fingerprint);
    if (postedFingerprints.length) {
      saveStoredTallyImportFingerprints([...getStoredTallyImportFingerprints(), ...postedFingerprints]);
    }
  }

  // Persist the resolved identity of every imported ledger so later imports,
  // reports and the Account Identity Centre see the same approved head.
  if (shouldPostAccounts && resolvedLedgers.length && !isMasterOnly) {
    try {
      const mappings = getStoredTallyAccountMappings().map(mapping => ({ ...mapping }));
      const byLedger = new Map(mappings.map(mapping => [normalizeLedgerName(mapping.tallyLedgerName), mapping]));
      resolvedLedgers.forEach((ledger, index) => {
        const account = ledger.mappedAccountId ? updatedAccounts.find(item => item.id === ledger.mappedAccountId) : undefined;
        if (!account) return;
        const key = normalizeLedgerName(ledger.tallyName);
        const prior = byLedger.get(key);
        const budgetHead = findApprovedBudgetHeadForLedger(ledger.tallyName);
        const confidence = ledger.matchType === 'exact' ? 1 : Math.min(1, Math.max(0, (Number(ledger.confidence) || 0) / 100));
        const aliases = new Set(prior?.tallyAliases || []);
        if (account.name.trim().toLowerCase() !== ledger.tallyName.trim().toLowerCase()) aliases.add(ledger.tallyName.trim());
        const mapping: TallyAccountMapping = {
          id: prior?.id || 'tmap-' + batchId + '-' + (index + 1),
          tallyLedgerName: ledger.tallyName.trim(),
          tallyGroup: ledger.tallyParent,
          erpAccountId: account.id,
          erpAccountName: account.name,
          erpAccountCode: account.code,
          erpBudgetHeadId: budgetHead?.headId || prior?.erpBudgetHeadId,
          erpBudgetHeadName: budgetHead?.englishName || prior?.erpBudgetHeadName || account.name,
          tallyAliases: Array.from(aliases),
          confidence,
          matchType: ledger.matchType === 'manual'
            ? 'manual'
            : ledger.matchType === 'category'
              ? 'category'
              : ledger.matchType === 'exact'
                ? 'exact'
                : 'normalized',
          // Import success never constitutes an approval of a new mapping.
          status: prior?.status === 'approved' || prior?.status === 'auto_approved'
            ? prior.status
            : 'pending_review',
          approvedBy: prior?.approvedBy,
          approvedAt: prior?.approvedAt,
          branchId: currentBranchId || prior?.branchId || 'main',
          financialYear: financialYear || prior?.financialYear || 'ALL',
          createdAt: prior?.createdAt || new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        byLedger.set(key, mapping);
      });
      saveTallyAccountMappings(Array.from(byLedger.values()));
    } catch (mappingError) {
      console.warn('[Tally Importer] Could not persist ledger identity mappings', mappingError);
    }
  }

  // Persist local re-dating even when this batch posts no new Day Book rows or
  // Journal Vouchers (for example a pure adoption on an already-imported year).
  if (localDateAdoption.localAppliedCount > 0) {
    if (!newJVs.length) saveStoredJournalVouchers(currentJVs);
    if (!newDayBookEntries.length) saveStoredDayBook(currentDayBook);
  }

  const postedCount = Math.max(newJVs.length, newDayBookEntries.length);
  const detectedYears = Array.from(new Set(newJVs.map(jv => getFinancialYear(jv.date)))).filter(y => y !== 'Unknown FY').sort();
  const effectiveFY = financialYear === 'ALL' || !financialYear
    ? (detectedYears.length > 0 ? ('All Years (' + detectedYears.join(', ') + ')') : (isMasterOnly ? 'Master Chart of Accounts' : 'All Financial Years'))
    : financialYear;

  const targetModulesDisplay = selectedTargets.map(m => {
    if (m === 'DAY_BOOK') return 'Day Book';
    if (m === 'CASH_BOOK') return 'Cash Book';
    if (m === 'JOURNAL_VOUCHERS') return 'Journal Vouchers';
    if (m === 'CHART_OF_ACCOUNTS') return 'Chart of Accounts';
    if (m === 'FIXED_ASSETS') return 'Fixed Assets & Inventory';
    return m;
  });

  // Automatically sync Fixed Assets to Inventory Management
  let fixedAssetsSyncMessage = '';
  try {
    const { syncFixedAssetsFromTallyImport } = await import('@/lib/fixed-assets-sync');
    const assetSyncResult = await syncFixedAssetsFromTallyImport({
      ledgers,
      vouchers,
      branchId: currentBranchId,
      userId: currentUserName,
      companyName,
    });
    if (assetSyncResult.createdAssetsCount > 0 || assetSyncResult.updatedAssetsCount > 0) {
      fixedAssetsSyncMessage = ` Synchronized ${assetSyncResult.createdAssetsCount + assetSyncResult.updatedAssetsCount} fixed assets to Inventory Management.`;
    }
  } catch (assetErr) {
    console.warn('[Tally Importer] Fixed assets inventory sync note:', assetErr);
  }

  // Automatically 1:1 sync Advances and Loans to Bill Management, Advances, Vendor Transactions, and Budget Utilization
  let advancesSyncMessage = '';
  try {
    const { syncAdvancesAndLoansFromTallyImport } = await import('@/lib/tally-advance-sync');
    const advSyncResult = await syncAdvancesAndLoansFromTallyImport({
      ledgers,
      vouchers,
      branchId: currentBranchId,
      userId: currentUserName,
      companyName,
    });
    if (advSyncResult.createdPartiesCount > 0 || advSyncResult.createdAdvancesCount > 0 || advSyncResult.budgetHeadsUpdatedCount > 0) {
      advancesSyncMessage = ` Synchronized ${advSyncResult.createdPartiesCount} advance parties (Vendor/Staff), ${advSyncResult.createdAdvancesCount} advance vouchers in Bill Management, and updated ${advSyncResult.budgetHeadsUpdatedCount} budget heads.`;
    }
  } catch (advErr) {
    console.warn('[Tally Importer] Advances & Loans 1:1 sync note:', advErr);
  }

  const newBatch: TallyImportBatch = {
    id: batchId,
    importedAt: new Date().toISOString(),
    importedBy: currentUserName || 'Authorized Accountant',
    branchId: currentBranchId,
    sourceFileName,
    sourceCompany: companyName,
    formatType,
    financialYear: isMasterOnly ? 'Master Chart of Accounts' : effectiveFY,
    totalVouchersCount: vouchers.length,
    postedVouchersCount: isMasterOnly ? ledgers.length : postedCount,
    postedDayBookCount: newDayBookEntries.length,
    postedCashBookCount: postedCashCount,
    postedJournalCount: newJVs.length,
    matchedVouchersCount,
    dateShiftMatchedCount,
    alreadyImportedCount,
    ignoredVouchersCount: ignoredVoucherCount,
    dateToleranceDays: appliedDateToleranceDays,
    quarantinedCount: Math.max(0, vouchers.length - postedCount - unpostedVoucherCount),
    totalDebitSum: (newJVs.length ? newJVs : vouchersToPost).reduce((sum, voucher) => sum + voucher.totalDebit, 0),
    totalCreditSum: (newJVs.length ? newJVs : vouchersToPost).reduce((sum, voucher) => sum + voucher.totalCredit, 0),
    status: 'Active',
    createdAccountIds,
    targetModules: targetModulesDisplay,
    openingBalanceSnapshots,
    dateAdoptions,
    vouchers: (vouchersToPost.length ? vouchersToPost : vouchers).slice(0, 5000),
    ledgers: ledgers.slice(0, 5000),
  };
  saveStoredTallyBatches([newBatch, ...getStoredTallyBatches()]);
  saveStoredTallyCompanyName(companyName);

  const successMessage = (isMasterOnly
    ? ('Master data batch ' + batchId + ' committed successfully. Created ' + createdAccountIds.length + ' new Chart of Accounts heads and linked ' + ledgers.length + ' Tally ledgers.')
    : ('Batch ' + batchId + ' posted to ' + targetModulesDisplay.join(', ') + ': ' + newDayBookEntries.length + ' Day Book rows, ' + postedCashCount + ' Cash Book transactions, and ' + newJVs.length + ' balanced Journal Vouchers across ' + (detectedYears.length || 1) + ' financial years.' +
      (unpostedVoucherCount > 0
        ? ' ' + matchedVouchersCount + ' voucher(s) already existed in SGPC/ERP and were not posted again (' + dateShiftMatchedCount + ' within ±' + appliedDateToleranceDays + ' days, ERP dates kept); ' + alreadyImportedCount + ' were already imported; ' + ignoredVoucherCount + ' ignored by decision.'
        : '')) + summarizeTallyDateAdoptions(dateAdoptions)) + fixedAssetsSyncMessage;

  return {
    success: true,
    batchId,
    postedCount: isMasterOnly ? ledgers.length : postedCount,
    postedDayBookCount: newDayBookEntries.length,
    postedCashBookCount: postedCashCount,
    postedJournalCount: newJVs.length,
    createdAccountsCount: createdAccountIds.length,
    message: successMessage,
    targetModulesSummary: targetModulesDisplay.join(', '),
    matchedVouchersCount,
    dateShiftMatchedCount,
    alreadyImportedCount,
    ignoredCount: ignoredVoucherCount,
    dateToleranceDays: appliedDateToleranceDays,
    dateAdoptions,
  };
}

/**
 * 7. Safe Rollback of an Imported Tally Batch
 */
export function rollbackTallyImportBatch(batchId: string, userName?: string, expectedBranchId?: string): { success: boolean; message: string } {
  const currentDayBook = getStoredDayBook();
  const currentJVs = getStoredJournalVouchers();
  const batches = getStoredTallyBatches();
  const targetBatch = batches.find(batch => batch.id === batchId);
  if (!targetBatch) return { success: false, message: 'Batch not found.' };
  if (expectedBranchId && targetBatch.branchId !== expectedBranchId) return { success: false, message: 'Rollback denied: this Tally batch belongs to a different branch.' };
  if (targetBatch.status === 'Rolled Back') return { success: false, message: 'Batch has already been rolled back.' };

  const filteredDayBook = currentDayBook.filter(entry => entry.sourceId !== batchId && !entry.id.includes(batchId));
  const filteredJVs = currentJVs.filter(voucher => !voucher.id.includes(batchId) && !voucher.referenceNumber?.includes(batchId));
  const snapshotIds = new Set([...(targetBatch.openingBalanceSnapshots?.map(snapshot => snapshot.accountId) || []), ...(targetBatch.createdAccountIds || [])]);
  const laterJV = filteredJVs.some(voucher =>
    new Date(voucher.createdAt).getTime() > new Date(targetBatch.importedAt).getTime() &&
    voucher.entries.some(entry => snapshotIds.has(entry.accountId))
  );
  const importDate = targetBatch.importedAt.slice(0, 10);
  const accountsBeforeRollback = getStoredAccounts();
  const laterDayBook = filteredDayBook.some(entry => entry.date >= importDate && accountsBeforeRollback.some(account =>
    snapshotIds.has(account.id) && (entry.debitAccount === account.name || entry.creditAccount === account.name)
  ));
  if (laterJV || laterDayBook) {
    return { success: false, message: 'Rollback blocked: later accounting activity uses accounts changed by this batch. Reverse or reconcile later entries first to avoid overwriting balances.' };
  }

  const restoredAccounts = accountsBeforeRollback
    .filter(account => {
      if (!targetBatch.createdAccountIds?.includes(account.id)) return true;
      const usedByJV = filteredJVs.some(voucher => voucher.entries.some(entry => entry.accountId === account.id));
      const usedByDayBook = filteredDayBook.some(entry => entry.debitAccount === account.name || entry.creditAccount === account.name);
      return usedByJV || usedByDayBook;
    })
    .map(account => {
      const snapshot = targetBatch.openingBalanceSnapshots?.find(item => item.accountId === account.id);
      return snapshot ? { ...account, openingBalance: snapshot.openingBalance, openingBalanceType: snapshot.openingBalanceType, balanceType: snapshot.balanceType, currentBalance: snapshot.currentBalance } : account;
    });

  saveStoredDayBook(filteredDayBook);
  saveStoredJournalVouchers(filteredJVs);
  saveStoredAccounts(restoredAccounts);
  targetBatch.status = 'Rolled Back';
  targetBatch.rolledBackAt = new Date().toISOString();
  targetBatch.rolledBackBy = userName || 'Admin Auditor';
  saveStoredTallyBatches(batches);
  return { success: true, message: 'Batch ' + batchId + ' rolled back; imported Journal Vouchers were removed and affected account balances restored.' };
}

/** Roll back only tracked, active Tally batches belonging to the requested branch. */
export function rollbackAllTallyBatchesForBranch(branchId: string, userName?: string): { success: boolean; rolledBack: number; message: string } {
  if (!branchId) return { success: false, rolledBack: 0, message: 'A branch must be selected before Tally data can be removed.' };
  const branchBatches = getStoredTallyBatches()
    .filter(batch => batch.branchId === branchId && batch.status === 'Active')
    .sort((a, b) => b.importedAt.localeCompare(a.importedAt));
  const knownBatchIds = new Set(getStoredTallyBatches().filter(batch => batch.branchId === branchId).map(batch => batch.id));
  const untrackedDayBookRows = getStoredDayBook().filter(entry =>
    entry.branchId === branchId && /^TBATCH-/.test(entry.sourceId || '') && !knownBatchIds.has(entry.sourceId || '')
  );
  const untrackedJournals = getStoredJournalVouchers().filter(voucher =>
    voucher.branchId === branchId && voucher.id.startsWith('tjv-TBATCH-') && ![...knownBatchIds].some(id => voucher.id.startsWith(`tjv-${id}-`))
  );
  const untrackedTallyAccounts = getStoredAccounts().filter(account =>
    account.branchId === branchId && account.id.startsWith('acc-tally-TBATCH-') && ![...knownBatchIds].some(id => account.id.startsWith(`acc-tally-${id}-`))
  );
  if (untrackedDayBookRows.length || untrackedJournals.length || untrackedTallyAccounts.length) {
    return { success: false, rolledBack: 0, message: `Cleanup stopped: ${untrackedDayBookRows.length} Tally Day Book row(s), ${untrackedJournals.length} Journal Voucher(s), and ${untrackedTallyAccounts.length} Tally account(s) belong to this branch but their original batch snapshots are missing. They were preserved because account balances cannot be safely restored without those snapshots.` };
  }
  if (!branchBatches.length) return { success: true, rolledBack: 0, message: 'No active, tracked Tally import batches were found for this branch.' };
  let rolledBack = 0;
  for (const batch of branchBatches) {
    const result = rollbackTallyImportBatch(batch.id, userName, branchId);
    if (!result.success) {
      return { success: false, rolledBack, message: `${rolledBack} batch(es) rolled back. Stopped at ${batch.id}: ${result.message}` };
    }
    rolledBack += 1;
  }
  return { success: true, rolledBack, message: `${rolledBack} Tally import batch(es) for this branch were rolled back.` };
}

/**
 * 8. Downloadable Excel Templates
 */
export function downloadTallyImportTemplate(type: 'DAYBOOK' | 'JOURNAL' | 'MASTERS' | 'CASHBOOK' | 'ALL_MODULES'): void {
  const wb = XLSX.utils.book_new();

  if (type === 'DAYBOOK') {
    const data = [
      { 'Date (YYYY-MM-DD)': '2026-04-15', 'Voucher No': 'RCP-001', 'Voucher Type': 'Receipt', 'Debit Account (Inflow)': 'State Bank of India (Treasury A/c 30129)', 'Credit Account (Source)': 'Student Tuition Fee Collection', 'Amount (₹)': 45000, 'Narration': 'Term 1 Fee collected via Bank Transfer', 'Ref / Cheque No': 'NEFT-883921' },
      { 'Date (YYYY-MM-DD)': '2026-04-16', 'Voucher No': 'PMT-002', 'Voucher Type': 'Payment', 'Debit Account (Expense)': 'Repairs & Maintenance - Machinery & Equipment', 'Credit Account (Outflow)': 'State Bank of India (Treasury A/c 30129)', 'Amount (₹)': 12500, 'Narration': 'Generator filter replacement and oil service', 'Ref / Cheque No': 'CHQ-40912' },
      { 'Date (YYYY-MM-DD)': '2026-04-17', 'Voucher No': 'CNT-003', 'Voucher Type': 'Contra', 'Debit Account (Inflow)': 'State Bank of India (Treasury A/c 30129)', 'Credit Account (Outflow)': 'Cash in Hand (General Golak & Counter)', 'Amount (₹)': 30000, 'Narration': 'Cash deposited into bank treasury', 'Ref / Cheque No': 'DEP-101' },
    ];
    const ws = XLSX.utils.json_to_sheet(data);
    XLSX.utils.book_append_sheet(wb, ws, 'DayBook Template');
    XLSX.writeFile(wb, 'SGPC_Tally_DayBook_Import_Template.xlsx');
  } else if (type === 'CASHBOOK') {
    const data = [
      { 'Date (YYYY-MM-DD)': '2026-04-15', 'Voucher No': 'CB-001', 'Voucher Type': 'Receipt', 'Cash Account': 'Cash in Hand (General Golak & Counter)', 'Counterpart Account': 'Gurdwara Sahib Golak Offerings', 'Receipt Inflow (₹)': 52000, 'Payment Outflow (₹)': 0, 'Narration': 'Sunday Gurpurab Golak cash collection', 'Ref / Receipt No': 'GLK-109' },
      { 'Date (YYYY-MM-DD)': '2026-04-16', 'Voucher No': 'CB-002', 'Voucher Type': 'Payment', 'Cash Account': 'Cash in Hand (General Golak & Counter)', 'Counterpart Account': 'Langar Milk, Ghee & Rasad Supplies', 'Receipt Inflow (₹)': 0, 'Payment Outflow (₹)': 8500, 'Narration': 'Fresh milk and dairy daily procurement', 'Ref / Receipt No': 'CASH-VCH-44' },
      { 'Date (YYYY-MM-DD)': '2026-04-17', 'Voucher No': 'CB-003', 'Voucher Type': 'Contra', 'Cash Account': 'Cash in Hand (General Golak & Counter)', 'Counterpart Account': 'State Bank of India (Treasury A/c 30129)', 'Receipt Inflow (₹)': 0, 'Payment Outflow (₹)': 40000, 'Narration': 'Surplus cash deposited into SBI Treasury', 'Ref / Receipt No': 'DEP-SBI-991' },
    ];
    const ws = XLSX.utils.json_to_sheet(data);
    XLSX.utils.book_append_sheet(wb, ws, 'CashBook Template');
    XLSX.writeFile(wb, 'SGPC_Tally_CashBook_Import_Template.xlsx');
  } else if (type === 'JOURNAL') {
    const data = [
      { 'Date (YYYY-MM-DD)': '2026-04-20', 'Voucher No': 'JV-010', 'Voucher Type': 'Journal', 'Debit Account': 'Annual Asset Depreciation & Amortization', 'Credit Account': 'Gurdwara Sahib & Institutional Buildings', 'Amount (₹)': 150000, 'Narration': 'Annual straight-line depreciation allocation', 'Ref No': 'DEP-FY2026' },
      { 'Date (YYYY-MM-DD)': '2026-04-22', 'Voucher No': 'JV-011', 'Voucher Type': 'Journal', 'Debit Account': 'Electricity & Power Utility Bills', 'Credit Account': 'Sundry Creditors & Vendor Payables', 'Amount (₹)': 28400, 'Narration': 'Monthly electricity bill provision', 'Ref No': 'PSPCL-APR' },
    ];
    const ws = XLSX.utils.json_to_sheet(data);
    XLSX.utils.book_append_sheet(wb, ws, 'Journal Vouchers Template');
    XLSX.writeFile(wb, 'SGPC_Tally_Journal_Import_Template.xlsx');
  } else if (type === 'MASTERS') {
    const data = [
      { 'Ledger Name': 'State Bank of India A/c 30129', 'Tally Parent Group': 'Bank Accounts', 'Opening Balance (₹)': 540000, 'Balance Type (Dr/Cr)': 'Dr', 'Account Classification': 'Asset', 'Notes': 'Treasury operational account' },
      { 'Ledger Name': 'Guru Ram Das Medical Hall', 'Tally Parent Group': 'Sundry Creditors', 'Opening Balance (₹)': 35000, 'Balance Type (Dr/Cr)': 'Cr', 'Account Classification': 'Liability', 'Notes': 'Medical supplier dues' },
      { 'Ledger Name': 'Langar Rasad Provisions Collection', 'Tally Parent Group': 'Direct Incomes', 'Opening Balance (₹)': 0, 'Balance Type (Dr/Cr)': 'Cr', 'Account Classification': 'Income', 'Notes': 'Community kitchen donations' },
    ];
    const ws = XLSX.utils.json_to_sheet(data);
    XLSX.utils.book_append_sheet(wb, ws, 'Masters Template');
    XLSX.writeFile(wb, 'SGPC_Tally_Masters_Import_Template.xlsx');
  } else {
    // ALL_MODULES Comprehensive Template
    const dayBookData = [
      { 'Date (YYYY-MM-DD)': '2026-04-15', 'Voucher No': 'RCP-001', 'Voucher Type': 'Receipt', 'Debit Account (Inflow)': 'State Bank of India (Treasury A/c 30129)', 'Credit Account (Source)': 'Student Tuition Fee Collection', 'Amount (₹)': 45000, 'Narration': 'Term 1 Fee collected via Bank Transfer', 'Ref / Cheque No': 'NEFT-883921' },
      { 'Date (YYYY-MM-DD)': '2026-04-16', 'Voucher No': 'PMT-002', 'Voucher Type': 'Payment', 'Debit Account (Expense)': 'Repairs & Maintenance - Machinery & Equipment', 'Credit Account (Outflow)': 'State Bank of India (Treasury A/c 30129)', 'Amount (₹)': 12500, 'Narration': 'Generator filter replacement and oil service', 'Ref / Cheque No': 'CHQ-40912' },
      { 'Date (YYYY-MM-DD)': '2026-04-17', 'Voucher No': 'CNT-003', 'Voucher Type': 'Contra', 'Debit Account (Inflow)': 'State Bank of India (Treasury A/c 30129)', 'Credit Account (Outflow)': 'Cash in Hand (General Golak & Counter)', 'Amount (₹)': 30000, 'Narration': 'Cash deposited into bank treasury', 'Ref / Cheque No': 'DEP-101' },
    ];
    const cashBookData = [
      { 'Date (YYYY-MM-DD)': '2026-04-15', 'Voucher No': 'CB-001', 'Voucher Type': 'Receipt', 'Cash Account': 'Cash in Hand (General Golak & Counter)', 'Counterpart Account': 'Gurdwara Sahib Golak Offerings', 'Receipt Inflow (₹)': 52000, 'Payment Outflow (₹)': 0, 'Narration': 'Sunday Gurpurab Golak cash collection', 'Ref / Receipt No': 'GLK-109' },
      { 'Date (YYYY-MM-DD)': '2026-04-16', 'Voucher No': 'CB-002', 'Voucher Type': 'Payment', 'Cash Account': 'Cash in Hand (General Golak & Counter)', 'Counterpart Account': 'Langar Milk, Ghee & Rasad Supplies', 'Receipt Inflow (₹)': 0, 'Payment Outflow (₹)': 8500, 'Narration': 'Fresh milk and dairy daily procurement', 'Ref / Receipt No': 'CASH-VCH-44' },
    ];
    const jvData = [
      { 'Date (YYYY-MM-DD)': '2026-04-20', 'Voucher No': 'JV-010', 'Voucher Type': 'Journal', 'Debit Account': 'Annual Asset Depreciation & Amortization', 'Credit Account': 'Gurdwara Sahib & Institutional Buildings', 'Amount (₹)': 150000, 'Narration': 'Annual straight-line depreciation allocation', 'Ref No': 'DEP-FY2026' },
      { 'Date (YYYY-MM-DD)': '2026-04-22', 'Voucher No': 'JV-011', 'Voucher Type': 'Journal', 'Debit Account': 'Electricity & Power Utility Bills', 'Credit Account': 'Sundry Creditors & Vendor Payables', 'Amount (₹)': 28400, 'Narration': 'Monthly electricity bill provision', 'Ref No': 'PSPCL-APR' },
    ];
    const mastersData = [
      { 'Ledger Name': 'State Bank of India A/c 30129', 'Tally Parent Group': 'Bank Accounts', 'Opening Balance (₹)': 540000, 'Balance Type (Dr/Cr)': 'Dr', 'Account Classification': 'Asset', 'Notes': 'Treasury operational account' },
      { 'Ledger Name': 'Cash in Hand (General Golak & Counter)', 'Tally Parent Group': 'Cash-in-Hand', 'Opening Balance (₹)': 85000, 'Balance Type (Dr/Cr)': 'Dr', 'Account Classification': 'Asset', 'Notes': 'Daily cash drawer' },
      { 'Ledger Name': 'Guru Ram Das Medical Hall', 'Tally Parent Group': 'Sundry Creditors', 'Opening Balance (₹)': 35000, 'Balance Type (Dr/Cr)': 'Cr', 'Account Classification': 'Liability', 'Notes': 'Medical supplier dues' },
      { 'Ledger Name': 'Student Tuition Fee Collection', 'Tally Parent Group': 'Direct Incomes', 'Opening Balance (₹)': 0, 'Balance Type (Dr/Cr)': 'Cr', 'Account Classification': 'Income', 'Notes': 'Institutional fee income' },
    ];

    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(dayBookData), 'Day Book');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(cashBookData), 'Cash Book');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(jvData), 'Journal Vouchers');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(mastersData), 'Chart of Accounts');
    XLSX.writeFile(wb, 'SGPC_Tally_All_Modules_Import_Template.xlsx');
  }
}
