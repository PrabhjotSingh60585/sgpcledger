/**
 * SGPC Ledger — Bank Reconciliation Rules Store
 * Manages persistent reconciliation rules, custom vendor/fee mappings, and matching thresholds.
 */

import { firestore as db } from '@/firebase/firebase';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { DEFAULT_SGPC_RECONCILIATION_RULES, ReconciliationRuleConfig } from './auto-reconciliation-engine';

const RULES_STORAGE_KEY_PREFIX = 'sgpc_brs_rules_';

export async function getBranchReconciliationRules(
  branchId: string = 'global'
): Promise<ReconciliationRuleConfig[]> {
  const storageKey = `${RULES_STORAGE_KEY_PREFIX}${branchId}`;

  // 1. Try Firestore
  try {
    if (db) {
      const docRef = doc(db, 'system_settings', `brs_rules_${branchId}`);
      const snap = await getDoc(docRef);
      if (snap.exists()) {
        const data = snap.data();
        if (Array.isArray(data.rules) && data.rules.length > 0) {
          if (typeof window !== 'undefined') {
            try {
              localStorage.setItem(storageKey, JSON.stringify(data.rules));
            } catch (e) {
              console.warn('Could not cache BRS rules:', e);
            }
          }
          return data.rules as ReconciliationRuleConfig[];
        }
      }
    }
  } catch (err) {
    console.warn('Firestore fetch failed for BRS rules, checking cache:', err);
  }

  // 2. Try LocalStorage
  if (typeof window !== 'undefined') {
    try {
      const cached = localStorage.getItem(storageKey);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {
      console.warn('LocalStorage read error for BRS rules:', e);
    }
  }

  // 3. Fallback to default institutional rules
  return DEFAULT_SGPC_RECONCILIATION_RULES;
}

export async function saveBranchReconciliationRules(
  rules: ReconciliationRuleConfig[],
  branchId: string = 'global',
  userId?: string
): Promise<void> {
  const storageKey = `${RULES_STORAGE_KEY_PREFIX}${branchId}`;

  // Update local cache
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(storageKey, JSON.stringify(rules));
    } catch (e) {
      console.warn('Failed to save BRS rules to local cache:', e);
    }
  }

  // Update Firestore
  try {
    if (db) {
      const docRef = doc(db, 'system_settings', `brs_rules_${branchId}`);
      await setDoc(docRef, {
        rules,
        branchId,
        updatedAt: new Date().toISOString(),
        updatedBy: userId || 'Admin',
      }, { merge: true });
    }
  } catch (err) {
    console.error('Failed to save BRS rules to Firestore:', err);
    throw err;
  }
}
