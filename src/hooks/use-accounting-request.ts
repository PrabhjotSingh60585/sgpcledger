
'use client';
import * as React from 'react';
import { useUser } from '@/firebase/provider';

/** Each protected financial request must carry an online Firebase ID token. */
export function useAccountingRequest() {
  const { user, isUserLoading } = useUser();
  return React.useCallback(async (url: string, init: RequestInit = {}) => {
    if (isUserLoading) throw new Error('Sign-in is still loading.');
    if (!user || user.isAnonymous) throw new Error('Please sign in online to continue.');
    const token = await user.getIdToken(true);
    if (!token || token === 'offline-token') throw new Error('Verified online sign-in required for financial operations.');
    const headers = new Headers(init.headers);
    headers.set('Authorization', 'Bearer ' + token);
    const response = await fetch(url, { ...init, headers, cache: 'no-store' });
    if (response.status === 401 || response.status === 403) {
      const payload = await response.clone().json().catch(() => ({}));
      throw new Error(payload.error || (response.status === 401
        ? 'Session expired. Sign in again and complete 2FA.'
        : 'You are not authorized for this branch or operation.'));
    }
    return response;
  }, [user, isUserLoading]);
}
