/**
 * A07 — Safe Local Backup Manifest & Allowlist Filter
 * Ensures encrypted backups and restores only include non-credential
 * workspace/preference/draft stores scoped to the authorized branch.
 */

export const BACKUP_SCHEMA_VERSION = '6.0.1';

export const SAFE_BACKUP_KEY_PREFIXES = [
  'sgpc_grid_cols_',
  'sgpc_desktop_prefs_',
  'sgpc_workspace_',
  'sgpc_pdf_settings_',
  'sgpc_draft_',
  'sgpc_offline_outbox_',
  'sgpc_selected_attendance_',
] as const;

const BLOCKED_SECRET_KEY_RE =
  /(token|secret|auth|password|otp|api_?key|credential|session|cookie|firebase|private|2fa)/i;

export interface SafeBackupManifest {
  schemaVersion: string;
  exportedAt: string;
  branchId: string;
  keysCount: number;
  excludedKeysCount: number;
  localStorageData: Record<string, string>;
}

export function isAllowlistedBackupKey(key: string): boolean {
  if (!key || typeof key !== 'string') return false;
  if (BLOCKED_SECRET_KEY_RE.test(key)) return false;
  return SAFE_BACKUP_KEY_PREFIXES.some((prefix) => key.startsWith(prefix));
}

export function collectAllowlistedBackupStores(
  storage: Pick<Storage, 'length' | 'key' | 'getItem'>,
  branchId: string
): SafeBackupManifest {
  const localStorageData: Record<string, string> = {};
  let excludedKeysCount = 0;

  for (let i = 0; i < storage.length; i++) {
    const k = storage.key(i);
    if (!k) continue;
    if (isAllowlistedBackupKey(k)) {
      localStorageData[k] = storage.getItem(k) || '';
    } else if (k.startsWith('sgpc_')) {
      excludedKeysCount++;
    }
  }

  return {
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    branchId: String(branchId || 'main_branch'),
    keysCount: Object.keys(localStorageData).length,
    excludedKeysCount,
    localStorageData,
  };
}

export function validateBackupRestorePayload(
  payload: any,
  expectedBranchId: string
): { valid: boolean; reason?: string; safeEntries: Array<[string, string]>; rejectedKeys: string[] } {
  if (!payload || typeof payload !== 'object' || !payload.localStorageData || typeof payload.localStorageData !== 'object') {
    return { valid: false, reason: 'Invalid backup manifest structure.', safeEntries: [], rejectedKeys: [] };
  }

  const backupBranch = String(payload.branchId || '').trim();
  const targetBranch = String(expectedBranchId || '').trim();
  if (backupBranch && targetBranch && backupBranch !== targetBranch && targetBranch !== 'ALL') {
    return {
      valid: false,
      reason: `Cross-branch restore blocked: backup belongs to "${backupBranch}", active branch is "${targetBranch}".`,
      safeEntries: [],
      rejectedKeys: [],
    };
  }

  const safeEntries: Array<[string, string]> = [];
  const rejectedKeys: string[] = [];

  for (const [k, v] of Object.entries(payload.localStorageData)) {
    if (typeof v !== 'string') {
      rejectedKeys.push(k);
      continue;
    }
    if (!isAllowlistedBackupKey(k)) {
      rejectedKeys.push(k);
      continue;
    }
    safeEntries.push([k, v]);
  }

  return { valid: true, safeEntries, rejectedKeys };
}
