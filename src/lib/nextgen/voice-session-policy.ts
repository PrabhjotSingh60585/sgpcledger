/**
 * SGPC Ledger — Voice 4.0 session & permission policy.
 *
 * Evaluates live Firebase sessions and existing unexpired offline sessions
 * without fabricating Firebase User objects or bypassing two-factor verification.
 */

import type { User } from 'firebase/auth';
import type { UserProfile } from '@/lib/types';

export type VoiceSessionMode = 'online' | 'offline' | 'denied';

export interface VoiceSessionInput {
  currentUser: User | null | undefined;
  currentUserProfile: UserProfile | null | undefined;
  currentUserRole: string | null | undefined;
  currentBranchId: string | null | undefined;
  permissionSettingsStatus: string | null | undefined;
  voiceCapabilityEnabled: boolean;
  twoFactorSessionVerified: boolean;
  offlineSession?: {
    profile: UserProfile | null;
    timestamp?: number;
  } | null;
  now?: number;
  offlineMaxAgeMs?: number;
}

export interface VoiceSessionDecision {
  authorized: boolean;
  mode: VoiceSessionMode;
  actorUid: string | null;
  branchId: string | null;
  role: string | null;
  scopeKey: string;
  reason: string;
}

const DEFAULT_OFFLINE_MAX_AGE_MS = 24 * 60 * 60 * 1000;

export function resolveVoiceSessionPolicy(input: VoiceSessionInput): VoiceSessionDecision {
  if (!input.voiceCapabilityEnabled) {
    return {
      authorized: false,
      mode: 'denied',
      actorUid: null,
      branchId: null,
      role: null,
      scopeKey: '',
      reason: 'Voice control is disabled by institutional policy.',
    };
  }

  const now = input.now ?? Date.now();
  const maxAge = input.offlineMaxAgeMs ?? DEFAULT_OFFLINE_MAX_AGE_MS;

  if (input.currentUser) {
    const profile = input.currentUserProfile;
    if (!profile || (profile.uid !== input.currentUser.uid && profile.id !== input.currentUser.uid)) {
      return {
        authorized: false,
        mode: 'denied',
        actorUid: input.currentUser.uid,
        branchId: null,
        role: null,
        scopeKey: '',
        reason: 'Signed-in profile does not match the active user.',
      };
    }
    if (profile.status === 'deleted' || profile.status === 'suspended') {
      return {
        authorized: false,
        mode: 'denied',
        actorUid: input.currentUser.uid,
        branchId: null,
        role: null,
        scopeKey: '',
        reason: 'This account is inactive.',
      };
    }
    if (input.permissionSettingsStatus !== 'ready') {
      return {
        authorized: false,
        mode: 'denied',
        actorUid: input.currentUser.uid,
        branchId: null,
        role: null,
        scopeKey: '',
        reason: 'Permissions are still loading.',
      };
    }
    if (profile.twoFactorEnabled && !input.twoFactorSessionVerified) {
      return {
        authorized: false,
        mode: 'denied',
        actorUid: input.currentUser.uid,
        branchId: null,
        role: null,
        scopeKey: '',
        reason: 'Complete two-factor verification to use voice commands.',
      };
    }
    const branchId = String(input.currentBranchId || profile.branchId || '').trim() || null;
    const role = String(input.currentUserRole || profile.role || '').trim() || null;
    return {
      authorized: true,
      mode: 'online',
      actorUid: input.currentUser.uid,
      branchId,
      role,
      scopeKey: [input.currentUser.uid, role || '', branchId || ''].join('|'),
      reason: 'Verified active session.',
    };
  }

  // Offline mode: allow ONLY an already-established, unexpired offline session without 2FA.
  const offline = input.offlineSession;
  if (!offline?.profile) {
    return {
      authorized: false,
      mode: 'denied',
      actorUid: null,
      branchId: null,
      role: null,
      scopeKey: '',
      reason: 'Sign in to use SGPC Ledger voice commands.',
    };
  }
  const op = offline.profile;
  if (op.twoFactorEnabled) {
    return {
      authorized: false,
      mode: 'denied',
      actorUid: op.uid || null,
      branchId: null,
      role: null,
      scopeKey: '',
      reason: 'Two-factor accounts require online verification before offline access.',
    };
  }
  if (op.status === 'deleted' || op.status === 'suspended') {
    return {
      authorized: false,
      mode: 'denied',
      actorUid: op.uid || null,
      branchId: null,
      role: null,
      scopeKey: '',
      reason: 'Offline account is inactive.',
    };
  }
  if (typeof offline.timestamp === 'number' && now - offline.timestamp > maxAge) {
    return {
      authorized: false,
      mode: 'denied',
      actorUid: op.uid || null,
      branchId: null,
      role: null,
      scopeKey: '',
      reason: 'Offline session expired. Reconnect and sign in again.',
    };
  }
  const actorUid = String(op.uid || op.id || '').trim() || null;
  if (!actorUid) {
    return {
      authorized: false,
      mode: 'denied',
      actorUid: null,
      branchId: null,
      role: null,
      scopeKey: '',
      reason: 'Incomplete offline profile.',
    };
  }
  const branchId = String(input.currentBranchId || op.branchId || '').trim() || null;
  const role = String(input.currentUserRole || op.role || '').trim() || null;
  return {
    authorized: true,
    mode: 'offline',
    actorUid,
    branchId,
    role,
    scopeKey: ['offline', actorUid, role || '', branchId || ''].join('|'),
    reason: 'Verified offline session (cached read-only actions only).',
  };
}
