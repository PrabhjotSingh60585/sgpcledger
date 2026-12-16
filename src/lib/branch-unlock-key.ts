/**
 * SGPC Institutional Branch Admin Unlock Key Manager
 * ─────────────────────────────────────────────────────────────────────────────
 * Allows each institutional branch and auditor to define their own custom
 * unlock key/passkey, eliminating reliance on hardcoded/predefined global keys.
 * 
 * - Scoped per branch (branchId)
 * - Persisted in Firestore (collection: 'branch_unlock_keys', doc: branchId)
 * - Cached locally in localStorage for high-speed & offline verification
 * - Central master fallback keys retained for disaster recovery & super-admin override
 */

import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';

const LOCAL_STORAGE_PREFIX = 'sgpc_branch_unlock_key_';

/** Master administrative recovery phrases (fallback only) */
export const MASTER_FALLBACK_PASSKEYS = ['iadesgpc', '6239760585', 'sgpc123', 'admin'];

export interface BranchUnlockKeyRecord {
  branchId: string;
  branchName?: string;
  unlockKey: string;
  updatedAt?: any;
  updatedBy?: string;
  updatedByName?: string;
  notes?: string;
  isUnlockedDirectly?: boolean; // When true, modules for this branch can unlock without manual passkey entry
  directUnlockedAt?: any;
}

/**
 * Directly unlocks or locks a branch from the Admin/Auditor Control Centre
 */
export async function setBranchDirectUnlockStatus(
  branchId: string,
  unlocked: boolean,
  options?: { db?: any; adminName?: string }
): Promise<void> {
  const cleanBranchId = String(branchId || '').trim();
  if (!cleanBranchId) throw new Error('Branch ID is required.');

  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(`sgpc_branch_direct_unlock_${cleanBranchId}`, String(unlocked));
    } catch (_) {}
  }

  if (options?.db) {
    try {
      const ref = doc(options.db, 'branch_unlock_keys', cleanBranchId);
      await setDoc(
        ref,
        {
          isUnlockedDirectly: unlocked,
          directUnlockedAt: serverTimestamp(),
          updatedBy: options.adminName || 'Admin Desk',
        },
        { merge: true }
      );
    } catch (err) {
      console.warn('[BranchUnlockKey] Could not sync direct unlock state to Firestore:', err);
    }
  }
}

/**
 * Checks if a branch is currently unlocked directly by Admin
 */
export async function isBranchDirectlyUnlocked(branchId: string, db?: any): Promise<boolean> {
  const cleanBranchId = String(branchId || '').trim();
  if (!cleanBranchId || !db) return false;

  // Authoritative central Firestore check only — localStorage flags never grant unlock authority
  try {
    const ref = doc(db, 'branch_unlock_keys', cleanBranchId);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data() as BranchUnlockKeyRecord;
      return Boolean(data?.isUnlockedDirectly);
    }
  } catch (err) {
    console.warn('[BranchUnlockKey] Central unlock state check failed (fail-closed):', err);
  }

  return false;
}

/**
 * Reads the cached unlock key for a branch from localStorage (synchronous).
 */
export function getLocalBranchUnlockKey(branchId: string): string | null {
  if (typeof window === 'undefined' || !branchId) return null;
  try {
    const raw = window.localStorage.getItem(`${LOCAL_STORAGE_PREFIX}${branchId.trim()}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed?.unlockKey || (typeof parsed === 'string' ? parsed : null);
  } catch {
    return null;
  }
}

/**
 * Saves the unlock key for a branch into localStorage.
 */
export function setLocalBranchUnlockKey(branchId: string, key: string, branchName?: string): void {
  if (typeof window === 'undefined' || !branchId) return;
  try {
    window.localStorage.setItem(
      `${LOCAL_STORAGE_PREFIX}${branchId.trim()}`,
      JSON.stringify({
        branchId: branchId.trim(),
        branchName: branchName || '',
        unlockKey: key.trim(),
        cachedAt: new Date().toISOString(),
      })
    );
  } catch (_) {}
}

/**
 * Retrieves the custom unlock key for a branch from Firestore (with localStorage fallback).
 */
export async function fetchBranchUnlockKey(
  branchId: string,
  db?: any
): Promise<string | null> {
  const cleanBranchId = String(branchId || '').trim();
  if (!cleanBranchId) return null;

  // Check local cache first
  const localKey = getLocalBranchUnlockKey(cleanBranchId);

  if (!db) return localKey;

  try {
    const ref = doc(db, 'branch_unlock_keys', cleanBranchId);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data() as BranchUnlockKeyRecord;
      const remoteKey = String(data?.unlockKey || '').trim();
      if (remoteKey) {
        setLocalBranchUnlockKey(cleanBranchId, remoteKey, data.branchName);
        return remoteKey;
      }
    }
  } catch (err) {
    console.warn('[BranchUnlockKey] Could not fetch remote key, falling back to cache:', err);
  }

  return localKey;
}

/**
 * Stores/updates a branch's custom unlock key in Firestore and localStorage.
 */
export async function saveBranchUnlockKey(
  branchId: string,
  key: string,
  options?: {
    branchName?: string;
    updatedBy?: string;
    updatedByName?: string;
    notes?: string;
    db?: any;
  }
): Promise<void> {
  const cleanBranchId = String(branchId || '').trim();
  const cleanKey = String(key || '').trim();
  if (!cleanBranchId) throw new Error('Branch ID is required to set an unlock key.');
  if (!cleanKey) throw new Error('Unlock key cannot be empty.');
  if (cleanKey.length < 4) throw new Error('Unlock key must be at least 4 characters long.');

  // Cache locally first for immediate responsiveness
  setLocalBranchUnlockKey(cleanBranchId, cleanKey, options?.branchName);

  if (options?.db) {
    const ref = doc(options.db, 'branch_unlock_keys', cleanBranchId);
    await setDoc(
      ref,
      {
        branchId: cleanBranchId,
        branchName: options.branchName || '',
        unlockKey: cleanKey,
        updatedAt: serverTimestamp(),
        updatedBy: options.updatedBy || '',
        updatedByName: options.updatedByName || 'Admin',
        notes: options.notes || 'Configured via Auditor / Admin Terminal',
      },
      { merge: true }
    );
  }
}

/**
 * Validates whether the entered key unlocks the given branch module.
 * Matches either:
 *  1. The branch's custom configured unlock key
 *  2. Master administrative recovery phrase (as backup)
 */
export async function verifyBranchUnlockKey(
  branchId: string,
  enteredKey: string,
  db?: any
): Promise<{ success: boolean; isCustomKey: boolean; reason?: string }> {
  const trimmed = String(enteredKey || '').trim();
  if (!trimmed) {
    return { success: false, isCustomKey: false, reason: 'Please enter an authorization key.' };
  }

  const cleanBranchId = String(branchId || '').trim();
  if (!cleanBranchId || !db) {
    return { success: false, isCustomKey: false, reason: 'Central authorization service is required to verify unlock grants.' };
  }

  // 0. Check if branch has been directly unlocked by central Admin in Firestore
  const isDirect = await isBranchDirectlyUnlocked(cleanBranchId, db);
  if (isDirect) {
    return { success: true, isCustomKey: true };
  }

  // 1. Check branch-specific server-stored key (never fall back to static client master passkeys)
  const snap = await getDoc(doc(db, 'branch_unlock_keys', cleanBranchId)).catch(() => null);
  const customKey = snap && snap.exists() ? String((snap.data() as BranchUnlockKeyRecord)?.unlockKey || '').trim() : '';
  if (customKey && customKey === trimmed) {
    return { success: true, isCustomKey: true };
  }

  return {
    success: false,
    isCustomKey: false,
    reason: 'Invalid or expired authorization key. Request an Admin-issued unlock grant.',
  };
}

/**
 * Generates a memorable, secure branch unlock passphrase or PIN suggestion.
 */
export function generateSuggestedBranchKey(branchPrefix: string = 'SGPC'): string {
  const cleanPrefix = branchPrefix.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5) || 'BR';
  const year = new Date().getFullYear();
  const randomNum = Math.floor(1000 + Math.random() * 9000);
  return `${cleanPrefix}-${year}#${randomNum}`;
}

