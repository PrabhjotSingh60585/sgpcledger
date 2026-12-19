import { getAdminAuth } from '@/lib/firebase-admin';
import { isTwoFactorExempt } from '@/lib/two-factor-exempt';

/**
 * Enforce the same recent Firebase ID-token 2FA claim used by sensitive
 * accounting mutations. Read-only financial endpoints must not become a
 * weaker path around a user's configured second factor.
 */
export async function hasCompletedAccountingTwoFactor(
  request: Request,
  principal: { profile?: { twoFactorEnabled?: boolean } }
): Promise<boolean> {
  if (!principal?.profile?.twoFactorEnabled) return true;
  const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '') || '';
  const auth = getAdminAuth();
  if (!token || !auth) return false;
  try {
    const claims = await auth.verifyIdToken(token);
    if (isTwoFactorExempt({ uid: claims.uid, email: claims.email })) return true;
    const verifiedAt = Number((claims as any).twoFactorVerifiedAt || 0);
    const authTime = Number((claims as any).auth_time || 0);
    return Boolean(verifiedAt && authTime && verifiedAt >= authTime - 5);
  } catch {
    return false;
  }
}
