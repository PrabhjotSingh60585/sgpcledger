/**
 * SGPC Ledger — Native Tally Live Sync 4.0 Engine
 *
 * Bridges SGPC Ledger's authoritative centralized accounting engine with
 * TallyPrime's built-in local HTTP/XML interface (default 127.0.0.1:9000).
 * Operates directly via Electron IPC in desktop mode or /api/tally fallback in web mode.
 */

export type TallySupportedVoucherType =
  | 'Receipt'
  | 'Payment'
  | 'Contra'
  | 'Journal'
  | 'Purchase'
  | 'Debit Note'
  | 'Credit Note';

export interface TallyLiveConfig {
  branchId: string;
  financialYear: string;
  host: string;
  port: number;
  boundCompanyName: string;
  boundCompanyGuid?: string;
  readOnlyMode: boolean; // Start in read-only mode until reconciled & authorized
  productionPushSignOffBy?: string;
  productionPushSignedOffAt?: string;
  autoSyncEnabled: boolean;
  syncIntervalSeconds: number;
  leaseDeviceId: string;
}

export interface TallySyncQueueItem {
  id: string;
  branchId: string;
  financialYear: string;
  voucherType: TallySupportedVoucherType;
  voucherNumber: string;
  date: string; // YYYY-MM-DD
  narration: string;
  contentHash: string;
  status: 'queued' | 'verifying' | 'synced' | 'conflict' | 'failed';
  retryCount: number;
  lastError?: string;
  createdAt: string;
  syncedAt?: string;
  lines: Array<{
    tallyLedgerName: string;
    erpAccountCode?: string;
    amount: number;
    direction: 'Dr' | 'Cr';
  }>;
}

export interface TallyConflictRecord {
  id: string;
  voucherIdentity: string;
  voucherNumber: string;
  reason: string;
  erpAmount: number;
  tallyAmount: number;
  detectedAt: string;
  resolution: 'unresolved' | 'kept_erp' | 'kept_tally' | 'ignored';
}

export interface TallySyncHistoryEntry {
  id: string;
  timestamp: string;
  direction: 'pull_masters' | 'pull_vouchers' | 'push_voucher' | 'verify';
  companyName: string;
  recordsProcessed: number;
  duplicatesSkipped: number;
  status: 'success' | 'blocked' | 'error';
  message: string;
}

export interface TallyBankVsStatementSummary {
  bankAccountName: string;
  tallyBookBalance: number;
  actualBankReportedBalance: number;
  variance: number;
  asOfDate: string;
}

const CONFIG_PREFIX = 'sgpc_tally_live_config_v4_';
const QUEUE_PREFIX = 'sgpc_tally_sync_queue_v4_';
const HISTORY_PREFIX = 'sgpc_tally_sync_history_v4_';
const CONFLICTS_PREFIX = 'sgpc_tally_conflicts_v4_';

function getStorageKey(prefix: string, branchId: string): string {
  return `${prefix}${branchId || 'DEFAULT'}`;
}

export function getOrCreateDeviceLeaseId(): string {
  if (typeof window === 'undefined') return 'server-lease';
  const k = 'sgpc_tally_device_lease_id';
  let existing = window.localStorage.getItem(k);
  if (!existing) {
    existing = `DEV-${Math.random().toString(36).slice(2, 10).toUpperCase()}`;
    window.localStorage.setItem(k, existing);
  }
  return existing;
}

export function loadTallyLiveConfig(branchId: string, financialYear = '2026-2027'): TallyLiveConfig {
  const fallback: TallyLiveConfig = {
    branchId: branchId || 'DEFAULT',
    financialYear,
    host: '127.0.0.1',
    port: 9000,
    boundCompanyName: '',
    boundCompanyGuid: '',
    readOnlyMode: true,
    autoSyncEnabled: false,
    syncIntervalSeconds: 60,
    leaseDeviceId: getOrCreateDeviceLeaseId(),
  };
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(getStorageKey(CONFIG_PREFIX, branchId));
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback;
  } catch {
    return fallback;
  }
}

export function saveTallyLiveConfig(config: TallyLiveConfig): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(getStorageKey(CONFIG_PREFIX, config.branchId), JSON.stringify(config));
}

export function loadTallyQueue(branchId: string): TallySyncQueueItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(getStorageKey(QUEUE_PREFIX, branchId));
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveTallyQueue(branchId: string, items: TallySyncQueueItem[]): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(getStorageKey(QUEUE_PREFIX, branchId), JSON.stringify(items));
}

export function loadTallyConflicts(branchId: string): TallyConflictRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(getStorageKey(CONFLICTS_PREFIX, branchId));
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveTallyConflicts(branchId: string, items: TallyConflictRecord[]): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(getStorageKey(CONFLICTS_PREFIX, branchId), JSON.stringify(items));
}

export function loadTallyHistory(branchId: string): TallySyncHistoryEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(getStorageKey(HISTORY_PREFIX, branchId));
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function appendTallyHistory(branchId: string, entry: TallySyncHistoryEntry): TallySyncHistoryEntry[] {
  const prev = loadTallyHistory(branchId);
  const next = [entry, ...prev].slice(0, 100);
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(getStorageKey(HISTORY_PREFIX, branchId), JSON.stringify(next));
  }
  return next;
}

export function getTallySyncStateSummary(branchId: string) {
  const queue = loadTallyQueue(branchId);
  const conflicts = loadTallyConflicts(branchId);
  const history = loadTallyHistory(branchId);
  const lastOk = history.find((h) => h.status === 'success');
  return {
    pendingQueueCount: queue.filter((q) => q.status === 'queued' || q.status === 'verifying').length,
    failedJobsCount: queue.filter((q) => q.status === 'failed').length,
    conflictsCount: conflicts.filter((c) => c.resolution === 'unresolved').length,
    lastSuccessfulSyncAt: lastOk?.timestamp,
  };
}

/**
 * Computes a deterministic content hash for idempotent voucher posting & dedup.
 */
export function computeVoucherContentHash(input: {
  branchId: string;
  companyId?: string;
  financialYear?: string;
  voucherType: string;
  voucherNumber: string;
  date: string;
  lines: Array<{ tallyLedgerName: string; amount: number; direction: 'Dr' | 'Cr' }>;
}): string {
  const normalized = [
    input.branchId.trim(),
    String(input.companyId || '').trim().toLowerCase(),
    String(input.financialYear || '').trim(),
    input.voucherType.trim(),
    input.voucherNumber.trim(),
    input.date.slice(0, 10),
    ...input.lines
      .map((l) => `${l.tallyLedgerName.trim().toLowerCase()}:${l.direction}:${Number(l.amount).toFixed(2)}`)
      .sort(),
  ].join('|');

  let h1 = 2166136261;
  let h2 = 33554467;
  for (let i = 0; i < normalized.length; i++) {
    const code = normalized.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 16777619);
    h2 ^= code + i;
    h2 = Math.imul(h2, 16777619);
  }
  const part1 = (h1 >>> 0).toString(16).padStart(8, '0').toUpperCase();
  const part2 = (h2 >>> 0).toString(16).padStart(8, '0').toUpperCase();
  return `SGPC-${part1}${part2}`;
}

/**
 * Parses loaded company names from TallyPrime XML List of Companies response.
 */
export function parseTallyCompaniesFromXml(xmlText: string): string[] {
  const found = new Set<string>();
  const source = String(xmlText || '')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");
  const decodeXmlText = (value: string) => value
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .trim();
  const patterns = [
    /<NAME[^>]*>([^<]+)<\/NAME>/gi,
    /<COMPANYNAME[^>]*>([^<]+)<\/COMPANYNAME>/gi,
    /<(?:COMPANY|COMPANYNAME)\b[^>]*\b(?:NAME|COMPANYNAME)\s*=\s*["']([^"']+)["'][^>]*\/?>(?:<\/\s*(?:COMPANY|COMPANYNAME)>)?/gi,
  ];
  for (const re of patterns) {
    let m: RegExpExecArray | null;
      while ((m = re.exec(source)) !== null) {
      const val = decodeXmlText(m[1]);
      if (val && !val.startsWith('$$')) found.add(val);
    }
  }
  return Array.from(found);
}

export const TALLY_BRANCH_MATCH_THRESHOLD = 0.7;

function normalizeCompanyWords(value: string): string[] {
  return String(value || '')
    .toLowerCase()
    .replace(/&amp;/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

/** Returns a conservative token similarity score in the range 0..1. */
export function getBranchCompanyMatchScore(branchName: string, companyName: string): number {
  const branchWords = new Set(normalizeCompanyWords(branchName));
  const companyWords = new Set(normalizeCompanyWords(companyName));
  if (!branchWords.size || !companyWords.size) return 0;
  const overlap = [...branchWords].filter((word) => companyWords.has(word)).length;
  return (2 * overlap) / (branchWords.size + companyWords.size);
}

export function findBranchCompanyMatch(
  branchName: string,
  loadedCompanies: string[],
  threshold = TALLY_BRANCH_MATCH_THRESHOLD,
): { companyName: string; score: number } | null {
  const normalizedBranch = normalizeCompanyWords(branchName).join(' ');
  if (!normalizedBranch) return null;
  const matches = loadedCompanies
    .map((companyName) => ({ companyName, score: getBranchCompanyMatchScore(branchName, companyName) }))
    .filter((match) => match.score >= threshold)
    .sort((a, b) => b.score - a.score);
  return matches[0] || null;
}

/**
 * Guards against silent company switching in TallyPrime during multi-branch operations.
 */
export function detectTallyCompanyMismatch(
  boundCompanyName: string,
  loadedCompanies: string[]
): { mismatch: boolean; reason?: string } {
  if (!boundCompanyName.trim()) {
    return { mismatch: true, reason: 'No authorized Tally company is bound to this branch yet.' };
  }
  if (loadedCompanies.length === 0) {
    return { mismatch: true, reason: 'No company is currently loaded inside TallyPrime.' };
  }
  const normalizedBound = boundCompanyName.trim().toLowerCase();
  const hasMatch = loadedCompanies.some((c) => c.trim().toLowerCase() === normalizedBound);
  if (!hasMatch) {
    return {
      mismatch: true,
      reason: `Tally company mismatch: expected "${boundCompanyName}", but Tally loaded [${loadedCompanies.join(', ')}]. Sync paused to protect branch books.`,
    };
  }
  return { mismatch: false };
}

/**
 * Enforces strict pre-push financial controls:
 *  - Read-only mode blocks writes until production sign-off
 *  - Draft / merely submitted salaries can NEVER be pushed
 *  - Unapproved, unmapped, unbalanced, or period-locked items are rejected
 */
export function validateVoucherForTallyPush(params: {
  config: TallyLiveConfig;
  voucherType: TallySupportedVoucherType;
  voucherNumber: string;
  date: string;
  isApproved: boolean;
  isSalaryDraftOrPending?: boolean;
  isPeriodLocked?: boolean;
  lines: Array<{ tallyLedgerName: string; amount: number; direction: 'Dr' | 'Cr' }>;
  existingSyncedHashes: Set<string>;
}): { allowed: boolean; reason?: string; contentHash?: string } {
  if (params.config.readOnlyMode) {
    return {
      allowed: false,
      reason: 'Connector is in Read-Only Test Mode. Complete reconciliation and record authorized sign-off before enabling production voucher push.',
    };
  }
  if (!params.isApproved) {
    return { allowed: false, reason: 'Unapproved transactions cannot be pushed to Tally.' };
  }
  if (params.isSalaryDraftOrPending) {
    return { allowed: false, reason: 'Draft or pending-verification salaries cannot be treated as disbursements or pushed to Tally.' };
  }
  if (params.isPeriodLocked) {
    return { allowed: false, reason: 'Target accounting period is locked. Unlocking requires authorized audit clearance.' };
  }
  if (!params.lines.length || params.lines.some((l) => !l.tallyLedgerName.trim())) {
    return { allowed: false, reason: 'One or more ledger lines have no verified Tally ledger mapping.' };
  }
  const totalDr = params.lines.filter((l) => l.direction === 'Dr').reduce((s, l) => s + Number(l.amount || 0), 0);
  const totalCr = params.lines.filter((l) => l.direction === 'Cr').reduce((s, l) => s + Number(l.amount || 0), 0);
  if (totalDr <= 0 || Math.abs(totalDr - totalCr) > 0.01) {
    return {
      allowed: false,
      reason: `Unbalanced voucher blocked (Debit ${totalDr.toFixed(2)} vs Credit ${totalCr.toFixed(2)}).`,
    };
  }

  const contentHash = computeVoucherContentHash({
    branchId: params.config.branchId,
    voucherType: params.voucherType,
    voucherNumber: params.voucherNumber,
    date: params.date,
    lines: params.lines,
  });

  if (params.existingSyncedHashes.has(contentHash)) {
    return { allowed: false, reason: `Duplicate push prevented (idempotency hash ${contentHash} already synced).` };
  }

  return { allowed: true, contentHash };
}

function escapeXml(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function buildTallyVoucherImportXml(params: {
  companyName: string;
  item: TallySyncQueueItem;
}): string {
  const tallyDate = params.item.date.replace(/-/g, '').slice(0, 8);
  const ledgerXml = params.item.lines
    .map((line) => {
      const isDeemedPositive = line.direction === 'Dr' ? 'Yes' : 'No';
      const signedAmount = line.direction === 'Dr' ? -Math.abs(line.amount) : Math.abs(line.amount);
      return `
        <ALLLEDGERENTRIES.LIST>
          <LEDGERNAME>${escapeXml(line.tallyLedgerName)}</LEDGERNAME>
          <ISDEEMEDPOSITIVE>${isDeemedPositive}</ISDEEMEDPOSITIVE>
          <AMOUNT>${signedAmount.toFixed(2)}</AMOUNT>
        </ALLLEDGERENTRIES.LIST>`;
    })
    .join('\n');

  return `<ENVELOPE>
  <HEADER>
    <TALLYREQUEST>Import Data</TALLYREQUEST>
  </HEADER>
  <BODY>
    <IMPORTDATA>
      <REQUESTDESC>
        <REPORTNAME>Vouchers</REPORTNAME>
        <STATICVARIABLES>
          <SVCURRENTCOMPANY>${escapeXml(params.companyName)}</SVCURRENTCOMPANY>
        </STATICVARIABLES>
      </REQUESTDESC>
      <REQUESTDATA>
        <TALLYMESSAGE xmlns:UDF="TallyUDF">
          <VOUCHER VCHTYPE="${escapeXml(params.item.voucherType)}" ACTION="Create">
            <DATE>${tallyDate}</DATE>
            <GUID>${escapeXml(params.item.contentHash)}</GUID>
            <VOUCHERTYPENAME>${escapeXml(params.item.voucherType)}</VOUCHERTYPENAME>
            <VOUCHERNUMBER>${escapeXml(params.item.voucherNumber)}</VOUCHERNUMBER>
            <NARRATION>${escapeXml(`${params.item.narration} [Ref:${params.item.contentHash}]`)}</NARRATION>
            ${ledgerXml}
          </VOUCHER>
        </TALLYMESSAGE>
      </REQUESTDATA>
    </IMPORTDATA>
  </BODY>
</ENVELOPE>`;
}

/**
 * Direct Electron IPC call (zero external server) or authenticated Next API fallback.
 */
export async function pingLocalTally(host = '127.0.0.1', port = 9000) {
  const api = typeof window !== 'undefined' ? (window as any).electronAPI : null;
  if (api?.tallyPing) {
    return api.tallyPing({ host, port });
  }
  return { connected: false, host, port, error: 'Tally direct bridge requires Desktop runtime or /api/tally auth session.' };
}

export async function getLoadedTallyCompanies(host = '127.0.0.1', port = 9000): Promise<{
  success: boolean;
  companies: string[];
  error?: string;
}> {
  const api = typeof window !== 'undefined' ? (window as any).electronAPI : null;
  if (!api?.tallyGetCompanies) {
    return { success: false, companies: [], error: 'Desktop Electron Tally IPC unavailable' };
  }
  const res = await api.tallyGetCompanies({ host, port });
  if (!res?.success) return { success: false, companies: [], error: res?.error };
  return { success: true, companies: parseTallyCompaniesFromXml(res.xml || '') };
}

/**
 * Pushes a validated voucher to TallyPrime with timeout read-back protection:
 * if transmission times out, checks whether Tally already created the voucher
 * before marking queued/retrying so duplicate postings never occur.
 */
export async function pushVoucherWithReadback(params: {
  config: TallyLiveConfig;
  item: TallySyncQueueItem;
}): Promise<{
  status: 'synced' | 'conflict' | 'queued' | 'failed';
  message: string;
}> {
  const api = typeof window !== 'undefined' ? (window as any).electronAPI : null;
  if (!api?.tallyPushVoucher) {
    return { status: 'queued', message: 'Desktop Tally bridge offline — voucher preserved in persistent queue.' };
  }

  const xmlPayload = buildTallyVoucherImportXml({
    companyName: params.config.boundCompanyName,
    item: params.item,
  });

  const pushRes = await api.tallyPushVoucher({
    host: params.config.host,
    port: params.config.port,
    xmlPayload,
  });

  if (pushRes?.success) {
    return {
      status: 'synced',
      message: `Voucher ${params.item.voucherNumber} posted to Tally (${pushRes.created || 1} created).`,
    };
  }

  if (pushRes?.timedOut && api.tallyVerifyVoucher) {
    const verifyRes = await api.tallyVerifyVoucher({
      host: params.config.host,
      port: params.config.port,
      voucherIdentity: params.item.contentHash,
      fromDate: params.item.date,
      toDate: params.item.date,
    });
    if (verifyRes?.existsInTally) {
      return {
        status: 'synced',
        message: `Read-back confirmed voucher ${params.item.voucherNumber} (${params.item.contentHash}) already exists in Tally; duplicate retry prevented.`,
      };
    }
    return {
      status: 'queued',
      message: `Tally timed out; read-back confirmed voucher not posted yet. Kept in persistent queue for safe retry.`,
    };
  }

  return {
    status: 'failed',
    message: pushRes?.error || 'Tally rejected voucher import.',
  };
}

// ─── Cross-System Identity Register, 3-Stage Gate & Exclusive Lease ─────────

export type TallyIntegrationMode = 'tally_to_erp' | 'erp_to_tally' | 'bidirectional' | 'manual';

export interface TallyCrossSystemIdentity {
  erpVoucherId: string;
  erpSourceTransactionId: string;
  branchId: string;
  tallyCompanyIdentity: string;
  tallyVoucherGuid?: string;
  tallyMasterId?: string;
  voucherNumber: string;
  voucherType: TallySupportedVoucherType;
  voucherDate: string;
  contentHash: string;
  syncDirection: 'pull' | 'push';
  mappingVersion: number;
  lastVerifiedAt: string;
  status: 'verified' | 'uncertain' | 'conflict' | 'cancelled';
}

export interface TallyInitialSyncStages {
  mastersSynced: boolean;
  historicalVouchersSynced: boolean;
  reconciliationApproved: boolean;
}

export function canActivateLiveSync(stages: TallyInitialSyncStages): { allowed: boolean; reason?: string } {
  if (!stages.mastersSynced) {
    return { allowed: false, reason: 'Stage 1 incomplete: Tally masters must be imported before transactions.' };
  }
  if (!stages.historicalVouchersSynced) {
    return { allowed: false, reason: 'Stage 2 incomplete: Historical vouchers must be imported before mapping/activation.' };
  }
  if (!stages.reconciliationApproved) {
    return { allowed: false, reason: 'Stage 3 incomplete: Trial Balance, Cash & Bank reconciliation must be approved.' };
  }
  return { allowed: true };
}

const IDENTITY_PREFIX = 'sgpc_tally_identity_v4_';

export function loadTallyIdentityRegister(branchId: string): TallyCrossSystemIdentity[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(getStorageKey(IDENTITY_PREFIX, branchId));
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function upsertTallyIdentityRecord(
  branchId: string,
  record: TallyCrossSystemIdentity
): TallyCrossSystemIdentity[] {
  const prev = loadTallyIdentityRegister(branchId);
  const idx = prev.findIndex(
    (r) =>
      r.contentHash === record.contentHash ||
      (r.erpVoucherId && r.erpVoucherId === record.erpVoucherId) ||
      (record.tallyVoucherGuid && r.tallyVoucherGuid === record.tallyVoucherGuid)
  );
  const next = idx >= 0 ? prev.map((r, i) => (i === idx ? { ...r, ...record } : r)) : [record, ...prev];
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(getStorageKey(IDENTITY_PREFIX, branchId), JSON.stringify(next.slice(0, 5000)));
  }
  return next;
}

export function acquireTallySyncLease(params: {
  branchId: string;
  companyName: string;
  deviceId: string;
  ttlMs?: number;
}): { acquired: boolean; holderDeviceId?: string } {
  if (typeof window === 'undefined') return { acquired: true, holderDeviceId: params.deviceId };
  const key = `sgpc_tally_lease_${params.branchId}_${params.companyName.trim().toLowerCase()}`;
  const now = Date.now();
  const ttl = params.ttlMs ?? 90_000;
  try {
    const raw = window.localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw) as { deviceId: string; expiresAt: number };
      if (parsed.deviceId !== params.deviceId && parsed.expiresAt > now) {
        return { acquired: false, holderDeviceId: parsed.deviceId };
      }
    }
    window.localStorage.setItem(key, JSON.stringify({ deviceId: params.deviceId, expiresAt: now + ttl }));
    return { acquired: true, holderDeviceId: params.deviceId };
  } catch {
    return { acquired: true, holderDeviceId: params.deviceId };
  }
}
