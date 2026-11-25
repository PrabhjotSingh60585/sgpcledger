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
    lower.includes('babaajapal') ||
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
  const email = String(currentUser?.email || currentUserProfile?.email || '').toLowerCase().trim();
  const displayName = String(currentUserProfile?.displayName || '').toUpperCase();
  const designation = String(currentUserProfile?.designation || '').toUpperCase();

  if (email.includes('babaajapal')) return false;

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

  if (
    email === 'iadesgpc@gmail.com' ||
    email.includes('iadesgpc') ||
    email.includes('prabhjotsingh') ||
    displayName.includes('INTERNAL AUDITOR') ||
    designation.includes('INTERNAL AUDITOR')
  ) {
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

  const hasBaba = Array.from(keys).some((k) => isBabaAjapalIdentifier(k));
  if (hasBaba) {
    BABA_AJAPAL_ALIASES.forEach((alias) => addKey(alias));
  }

  return keys;
}

/**
 * Checks if a record belongs to the resolved branch key set (case-insensitive).
 */
export function matchesBranchKeys(
  record: { branchId?: string | null; createdBy?: string | null; userId?: string | null } | null | undefined,
  branchKeys: Set<string>,
  fallbackBranchId?: string | null
): boolean {
  if (!branchKeys || branchKeys.size === 0) return true;
  if (!record) return false;

  const candidates = [
    record.branchId,
    record.createdBy,
    record.userId,
    fallbackBranchId,
  ]
    .map((v) => String(v || '').trim())
    .filter(Boolean);

  return candidates.some((c) => branchKeys.has(c) || branchKeys.has(c.toLowerCase()));
}
