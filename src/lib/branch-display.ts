/**
 * SGPC Ledger — Institutional Branch Display Resolver
 * 
 * Central helper to convert raw Firebase UIDs, internal IDs, or email addresses
 * into official, polished institutional branch names (e.g. "Baba Ajapal Singh Khalsa Public School, Nabha").
 * Prevents raw UIDs like 'YoRUUJ06Y8gtoi4HhnyLHUWjY7o2' from being exposed in user interfaces.
 */

import type { Branch, UserProfile } from '@/lib/types';

export function isRawIdentifier(val?: string | null): boolean {
  if (!val) return true;
  const s = String(val).trim();
  if (
    s === 'Unknown' ||
    s === 'unknown' ||
    s === 'system' ||
    s === 'authorized-user' ||
    s === 'central' ||
    s === 'all' ||
    s === 'ALL'
  ) {
    return true;
  }
  if (s.includes('@')) return true; // email address
  if (s.length >= 20 && /^[a-zA-Z0-9_-]+$/.test(s) && !s.includes(' ')) return true; // Firebase UID
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s)) return true; // UUID
  return false;
}

export const KNOWN_BRANCH_MAPPINGS: Record<string, string> = {
  'YoRUUJ06Y8gtoi4HhnyLHUWjY7o2': 'Baba Ajapal Singh Khalsa Public School, Nabha',
  'babaajapalsingh@gmail.com': 'Baba Ajapal Singh Khalsa Public School, Nabha',
  'babaajapalsingh@gamil.com': 'Baba Ajapal Singh Khalsa Public School, Nabha',
  'central': 'Central Administration / Head Office',
  'main_branch': 'Sri Guru Harkrishan Sahib Central School',
  'sgpc_central': 'SGPC Central Directorate of Education',
};

/**
 * Resolves a branch ID to a clean human-readable institutional name.
 */
export function getBranchDisplayName(
  branchId?: string | null,
  context?: {
    branches?: Branch[];
    users?: UserProfile[];
    currentUserProfile?: UserProfile | null;
  }
): string {
  if (!branchId || branchId === 'ALL' || branchId === 'all') {
    return 'All Institutions (Consolidated)';
  }

  const cleanId = String(branchId).trim();

  // 1. Direct known mappings (e.g. Baba Ajapal Singh Nabha)
  if (KNOWN_BRANCH_MAPPINGS[cleanId]) {
    return KNOWN_BRANCH_MAPPINGS[cleanId];
  }

  // 2. Check current user profile if matching
  if (context?.currentUserProfile) {
    const prof = context.currentUserProfile;
    if (prof.uid === cleanId || prof.branchId === cleanId || prof.email === cleanId) {
      const candidate = prof.branchName || prof.schoolName || (prof.role === 'branch' ? prof.displayName : null) || prof.name;
      if (candidate && !isRawIdentifier(candidate)) {
        return candidate.trim();
      }
    }
  }

  // 3. Search branches collection
  if (context?.branches && context.branches.length > 0) {
    const foundBranch = context.branches.find(
      (b) => b.id === cleanId || (b as any).branchId === cleanId || (b as any).code === cleanId
    );
    if (foundBranch) {
      const candidate = foundBranch.branchName || (foundBranch as any).schoolName || foundBranch.name;
      if (candidate && !isRawIdentifier(candidate)) {
        return candidate.trim();
      }
    }
  }

  // 4. Search safe users
  if (context?.users && context.users.length > 0) {
    const foundUser = context.users.find(
      (u) => u.uid === cleanId || u.branchId === cleanId || u.email?.toLowerCase() === cleanId.toLowerCase()
    );
    if (foundUser) {
      const candidate =
        foundUser.branchName ||
        foundUser.schoolName ||
        (foundUser.role === 'branch' ? foundUser.displayName : null) ||
        foundUser.name;
      if (candidate && !isRawIdentifier(candidate)) {
        return candidate.trim();
      }
    }
  }

  // 5. Check browser storage caches
  if (typeof window !== 'undefined') {
    try {
      const cachedProfile = localStorage.getItem('currentUserProfile') || localStorage.getItem('userProfile');
      if (cachedProfile) {
        const parsed = JSON.parse(cachedProfile);
        if (parsed.uid === cleanId || parsed.branchId === cleanId) {
          const candidate = parsed.branchName || parsed.schoolName || parsed.displayName;
          if (candidate && !isRawIdentifier(candidate)) return candidate.trim();
        }
      }
      const cachedBranch = localStorage.getItem('sgpc_branch_name') || localStorage.getItem('selectedBranchName');
      if (cachedBranch && !isRawIdentifier(cachedBranch)) {
        return cachedBranch.trim();
      }
    } catch {}
  }

  // If raw UID is still unresolvable, avoid printing raw alphanumeric string
  if (isRawIdentifier(cleanId)) {
    return 'SGPC Institutional Branch';
  }

  return cleanId;
}
