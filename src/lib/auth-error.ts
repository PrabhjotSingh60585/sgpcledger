export interface AuthErrorInfo {
  title: string;
  message: string;
}

export function getAuthErrorMessage(error: any, remainingAttempts?: number, isLocked?: boolean): AuthErrorInfo {
  const code = error?.code || '';
  const currentDomain = typeof window !== 'undefined' ? window.location.hostname : 'sgpcledger.org';

  if (isLocked) {
    return {
      title: 'Account Security Lockout',
      message: 'Maximum 10 failed attempts reached. Your account is locked for 15 minutes. Use "Reset Password via OTP" or wait.',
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
    };
  }

  if (
    error?.name === 'QuotaExceededError' ||
    error?.message?.includes('QuotaExceededError') ||
    error?.message?.includes('INTERNAL ASSERTION FAILED') ||
    error?.message?.includes('exceeded the quota')
  ) {
    // Attempt automatic client storage purge of bloated keys
    if (typeof window !== 'undefined') {
      try {
        for (let i = localStorage.length - 1; i >= 0; i--) {
          const k = localStorage.key(i);
          if (k && (k.startsWith('firestore_') || k.includes('firestore'))) {
            localStorage.removeItem(k);
          }
        }
      } catch (_) {}
    }
    return {
      title: 'Browser Storage Cache Cleared',
      message: 'Browser local storage quota was reached by Firestore client cache. Cache was automatically purged. Please click Login again!',
    };
  }

  const rawMsg = error?.message ? String(error.message).replace(/Firebase:\s*/gi, '') : 'Authentication failed. Please verify your credentials.';
  return {
    title: 'Login Failed',
    message: `${rawMsg}${code ? ` (${code})` : ''}`,
  };
}
