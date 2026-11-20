import { NextResponse } from 'next/server';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';
import { verifyTotpToken } from '@/lib/totp';
import { verifyTwoFactorGmailOtpAction } from '@/app/actions';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  try {
    const authorization = req.headers.get('authorization') || '';
    const idToken = authorization.startsWith('Bearer ') ? authorization.slice(7).trim() : '';
    if (!idToken) {
      return NextResponse.json({ success: false, error: 'A signed-in session is required.' }, { status: 401 });
    }

    const auth = getAdminAuth();
    const db = getAdminDb();
    if (!auth || !db) {
      return NextResponse.json({ success: false, error: 'Authentication service is unavailable.' }, { status: 503 });
    }

    const decoded = await auth.verifyIdToken(idToken, true);
    const email = String(decoded.email || '').trim().toLowerCase();
    const body = await req.json().catch(() => ({}));
    const code = String(body.code || '').trim().replace(/[\s-]/g, '');
    if (!email || !/^\d{6}$/.test(code)) {
      return NextResponse.json({ success: false, error: 'Enter the current six-digit verification code.' }, { status: 400 });
    }

    let userRef = db.collection('users').doc(decoded.uid);
    let snapshot = await userRef.get();
    if (!snapshot.exists && email) {
      const matches = await db.collection('users').where('email', '==', email).limit(2).get();
      if (matches.size === 1) {
        userRef = matches.docs[0].ref;
        snapshot = matches.docs[0];
      }
    }

    if (!snapshot.exists) {
      return NextResponse.json({ success: false, error: 'Account profile not found.' }, { status: 403 });
    }
    const profile = snapshot.data() || {};
    if (profile.status === 'suspended' || profile.status === 'deleted') {
      return NextResponse.json({ success: false, error: 'This account is not active.' }, { status: 403 });
    }
    if (!profile.twoFactorEnabled) {
      return NextResponse.json({ success: false, error: 'Two-step verification is not enabled for this account.' }, { status: 403 });
    }

    const method = profile.twoFactorMethod === 'google_authenticator' ? 'google_authenticator' : 'gmail_otp';
    let verified = false;
    let error = 'Invalid verification code.';

    if (method === 'google_authenticator') {
      const secret = String(profile.twoFactorSecret || profile.twoFactorPendingSecret || '');
      verified = Boolean(secret && verifyTotpToken(secret, code, 4));
      
      // Fallback: If authenticator code failed or phone time was desynced, also test if user entered an active email OTP
      if (!verified) {
        const emailFallback = await verifyTwoFactorGmailOtpAction({ email, otp: code });
        if (emailFallback.success && emailFallback.verified) {
          verified = true;
        } else {
          error = 'Invalid code. Check your Google Authenticator app or ensure your phone clock is synced automatically.';
        }
      }
    } else {
      const result = await verifyTwoFactorGmailOtpAction({ email, otp: code });
      verified = Boolean(result.success && result.verified);
      error = result.error || error;
    }

    if (!verified) {
      return NextResponse.json({ success: false, verified: false, error }, { status: 401 });
    }

    // Bind the second-factor proof to this authentication time. On the next
    // fresh sign-in, auth_time advances and this old proof no longer satisfies
    // the API guard until the user completes 2FA again.
    const verifiedAt = Math.floor(Date.now() / 1000) + 30;
    const userRecord = await auth.getUser(decoded.uid);
    await auth.setCustomUserClaims(decoded.uid, {
      ...(userRecord.customClaims || {}),
      twoFactorVerifiedAt: verifiedAt,
    });

    // Only report success once the custom claim has actually been persisted.
    // A failed claim write must never be treated as successful MFA.
    return NextResponse.json({ success: true, verified: true }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('[2FA completion] Verification failed:', error);
    return NextResponse.json({ success: false, error: 'Unable to complete second-factor verification.' }, { status: 500 });
  }
}
