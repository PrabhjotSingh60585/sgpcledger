import type { UserProfile, Branch } from './types';

export const BABA_AJAPAL_ALIASES = [
  'YoRUUJ06Y8gtoi4HhnyLHUWjY7o2',
  'babaajapalsingh@gmail.com',
  'babaajapalsingh@gamil.com',
  'babaajapalsingh-branch-uid',
  'baba-ajapal-singh-01',
] as const;

export function isBabaAjapalIdentifier(value?: string | null): boolean {
  const lower = String(value || '').trim().toLowerCase();
  if (!lower) return false;
  return (
    lower === 'yoruuj06y8gtoi4hhnylhuwjy7o2' ||
    lower === 'babaajapalsingh@gmail.com' ||
    lower === 'babaajapalsingh@gamil.com' ||
    lower === 'babaajapalsingh-branch-uid' ||
    lower === 'baba-ajapal-singh-01'
  );
}

/**
 * Returns true if the signed-in user belongs to Central Oversight
 * (Admin, Internal Auditor, Super Admin, Executive, Secretary Education,
 * Assistant Director, or Head Office).
 */
export function isCentralOversightUser(
  currentUserRole?: string | null,
  currentUserProfile?: Partial<UserProfile> | null,
  currentUser?: { email?: string | null; uid?: string | null } | null
): boolean {
  const role = String(currentUserRole || '').toLowerCase().trim();
  const profileRole = String(currentUserProfile?.role || '').toLowerCase().trim();

  const centralRoles = new Set([
    'admin',
    'auditor',
    'superadmin',
    'super-admin',
    'developer',
    'executive',
    'secretary_education',
    'assistant_director',
    'head_office',
  ]);

  if (centralRoles.has(role) || centralRoles.has(profileRole)) {
    return true;
  }

  return false;
}

/**
 * Resolves all known identifiers & legacy aliases for a target branch or user.
 */
export function resolveBranchKeys(
  targetId?: string | null,
  options?: {
    allUsers?: Partial<UserProfile>[] | null;
    branches?: Partial<Branch>[] | null;
    currentUserProfile?: Partial<UserProfile> | null;
    currentUser?: { uid?: string | null; email?: string | null } | null;
  }
): Set<string> {
  const keys = new Set<string>();
  const addKey = (val?: unknown) => {
    const raw = String(val || '').trim();
    if (!raw) return;
    keys.add(raw);
    keys.add(raw.toLowerCase());
  };

  addKey(targetId);

  const allUsers = options?.allUsers || [];
  const branches = options?.branches || [];
  const targetLower = String(targetId || '').trim().toLowerCase();

  if (targetId) {
    const matchedUser = allUsers.find((u) => {
      const candidates = [u.uid, (u as any).id, u.email, u.branchId, u.branchCode];
      return candidates.some((c) => c && String(c).trim().toLowerCase() === targetLower);
    });
    if (matchedUser) {
      addKey(matchedUser.uid);
      addKey((matchedUser as any).id);
      addKey(matchedUser.email);
      addKey(matchedUser.branchId);
      addKey(matchedUser.branchCode);
    }

    const matchedBranch = branches.find((b) => {
      const candidates = [b.id, b.branchId, b.branchCode, (b as any).contactEmail];
      return candidates.some((c) => c && String(c).trim().toLowerCase() === targetLower);
    });
    if (matchedBranch) {
      addKey(matchedBranch.id);
      addKey(matchedBranch.branchId);
      addKey(matchedBranch.branchCode);
      addKey((matchedBranch as any).contactEmail);
    }

    // Explicit legacy identifiers are reconciled only when the queried key
    // exactly matches a registered alias; partial name/email matching is unsafe.
    if (Array.from(keys).some((key) => isBabaAjapalIdentifier(key))) {
      BABA_AJAPAL_ALIASES.forEach(addKey);
    }
  } else {
    if (options?.currentUser) {
      addKey(options.currentUser.uid);
      addKey(options.currentUser.email);
    }
    if (options?.currentUserProfile) {
      addKey(options.currentUserProfile.uid);
      addKey(options.currentUserProfile.email);
      addKey(options.currentUserProfile.branchId);
      addKey(options.currentUserProfile.branchCode);
    }
  }

  return keys;
}

/**
 * Checks if a record belongs to the resolved branch key set (case-insensitive).
 *
 * Authoritative ownership (branchId / branchCode / parent path ID passed as
 * fallbackBranchId) wins. createdBy and userId are provenance only and must
 * never move a record into another institution when an authoritative branch
 * identity exists.
 */
export type BranchOwnershipRecord = {
  branchId?: string | null;
  branchCode?: string | null;
  branch?: string | null;
  schoolId?: string | null;
  schoolCode?: string | null;
  createdBy?: string | null;
  userId?: string | null;
};

export function matchesBranchKeys(
  record: BranchOwnershipRecord | null | undefined,
  branchKeys: Set<string>,
  fallbackBranchId?: string | null
): boolean {
  if (!branchKeys || branchKeys.size === 0) return false;
  if (!record) return false;

  const matches = (value?: string | null) => {
    const clean = String(value || '').trim();
    if (!clean) return false;
    return branchKeys.has(clean) || branchKeys.has(clean.toLowerCase());
  };

  const authoritative = [
    record.branchId,
    record.branchCode,
    record.branch,
    record.schoolId,
    record.schoolCode,
    fallbackBranchId,
  ].filter((value) => String(value || '').trim().length > 0);

  if (authoritative.length > 0) {
    return authoritative.some(matches);
  }

  // No authoritative owner is present. Provenance cannot establish ownership
  // for official totals; callers must quarantine such records.
  return false;
}
