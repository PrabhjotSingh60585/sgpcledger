import { isQuotaOrAssertionError, pruneBloatedLocalStorageKeys } from '@/lib/storage-safety';

export interface AuthErrorInfo {
  title: string;
  message: string;
  isStorageError?: boolean;
  isNetworkError?: boolean;
  isCredentialError?: boolean;
}

export function getAuthErrorMessage(error: any, remainingAttempts?: number, isLocked?: boolean): AuthErrorInfo {
  const code = error?.code || '';
  const currentDomain = typeof window !== 'undefined' && window.location ? window.location.hostname : 'sgpcledger.org';

  if (isLocked) {
    return {
      title: 'Account Security Lockout',
      message: 'Maximum 10 failed attempts reached. Your account is locked for 15 minutes. Use "Reset Password via OTP" or wait.',
      isCredentialError: true,
    };
  }

  // 1. Storage Quota Exceeded / Firestore Assertion Failure (ID: b815)
  if (isQuotaOrAssertionError(error)) {
    pruneBloatedLocalStorageKeys(true);
    return {
      title: 'Browser Storage Cache Cleared',
      message: 'Local storage quota was reached by old cached data. Storage was automatically purged. Please click Login again!',
      isStorageError: true,
    };
  }

  if (code === 'auth/unauthorized-domain' || error?.message?.includes('auth/unauthorized-domain')) {
    return {
      title: 'Firebase Authorized Domain Required',
      message: `The domain "${currentDomain}" is not in your Firebase Console whitelist! Go to Firebase Console > Authentication > Settings > Authorized Domains and add "${currentDomain}" and "sgpcledger.org".`,
    };
  }

  if (code === 'auth/user-not-found') {
    return {
      title: 'Account Not Provisioned',
      message: 'This email is not registered in Firebase Authentication. Please check the spelling or ask the Administrator to invite you.',
      isCredentialError: true,
    };
  }

  if (code === 'auth/user-disabled') {
    return {
      title: 'Account Disabled',
      message: 'This account has been disabled by the system administrator.',
    };
  }

  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password') {
    const attemptsSuffix = typeof remainingAttempts === 'number' ? ` (${remainingAttempts} attempt(s) remaining)` : '';
    return {
      title: 'Invalid Credentials',
      message: `Incorrect email or password${attemptsSuffix}. Please verify your credentials or use "Reset Password via OTP".`,
      isCredentialError: true,
    };
  }

  if (code === 'auth/too-many-requests') {
    return {
      title: 'Too Many Requests',
      message: 'Access to this account has been temporarily disabled due to many failed login attempts. Please reset your password or try again later.',
    };
  }

  if (code === 'auth/network-request-failed') {
    return {
      title: 'Network Error',
      message: 'Unable to contact Firebase authentication servers. Please check your internet connection and try again.',
      isNetworkError: true,
    };
  }

  const rawMsg = error?.message ? String(error.message).replace(/Firebase:\s*/gi, '') : 'Authentication failed. Please verify your credentials.';
  return {
    title: 'Login Failed',
    message: `${rawMsg}${code ? ` (${code})` : ''}`,
  };
}
