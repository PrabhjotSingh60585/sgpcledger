import { NextResponse } from 'next/server';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';
import { generateTotpSecret, buildTotpSetupData, verifyTotpToken } from '@/lib/totp';

export const runtime = 'nodejs';

async function getAuthenticatedUser(req: Request) {
  const authorization = req.headers.get('authorization') || '';
  const token = authorization.startsWith('Bearer ') ? authorization.slice(7).trim() : '';
  if (!token) return null;

  const auth = getAdminAuth();
  const db = getAdminDb();
  if (!auth || !db) return null;

  try {
    const decoded = await auth.verifyIdToken(token);
    const email = (decoded.email || '').trim().toLowerCase();
    let userRef = db.collection('users').doc(decoded.uid);
    let snapshot = await userRef.get();

    // Some existing SGPC Ledger accounts were provisioned with a non-UID document
    // ID. Resolve only by the email verified in the Firebase ID token; never trust
    // an email supplied in the request body.
    if (!snapshot.exists && email) {
      const matches = await db.collection('users').where('email', '==', email).limit(2).get();
      if (matches.size === 1) {
        userRef = matches.docs[0].ref;
        snapshot = matches.docs[0];
      }
    }
    if (!snapshot.exists) return null;
    const profile = snapshot.data() || {};
    if (profile.email && String(profile.email).trim().toLowerCase() !== email) return null;
    return { auth, db, uid: decoded.uid, email, userRef, profile };
  } catch {
    return null;
  }
}

export async function POST(req: Request) {
  try {
    const actor = await getAuthenticatedUser(req);
    if (!actor) {
      return NextResponse.json({ success: false, error: 'A valid signed-in session is required.' }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const action = String(body.action || '');
    const requestedEmail = String(body.email || actor.email).trim().toLowerCase();

    // Never allow a caller to enroll or inspect another account's authenticator.
    if (!actor.email || requestedEmail !== actor.email) {
      return NextResponse.json({ success: false, error: 'Authenticator settings can only be changed for the signed-in account.' }, { status: 403 });
    }

    if (action === 'generate') {
      const secret = generateTotpSecret();
      const setup = await buildTotpSetupData(actor.email, secret, 'SGPC Ledger');
      await actor.userRef.set({
        twoFactorPendingSecret: secret,
        twoFactorPendingSecretCreatedAt: new Date().toISOString(),
      }, { merge: true });

      return NextResponse.json({
        success: true,
        formattedSecret: setup.formattedSecret,
        qrCodeUrl: setup.qrCodeUrl,
        otpAuthUri: setup.otpAuthUri,
      });
    }

    if (action === 'enroll') {
      const pendingSecret = String(actor.profile.twoFactorPendingSecret || '');
      const code = String(body.code || '').trim().replace(/[\s-]/g, '');
      if (!pendingSecret || !/^\d{6}$/.test(code) || !verifyTotpToken(pendingSecret, code, 2)) {
        return NextResponse.json({ success: false, verified: false, error: 'Invalid code or no pending authenticator setup. Generate a new setup and try again.' }, { status: 400 });
      }

      await actor.userRef.set({
        twoFactorSecret: pendingSecret,
        twoFactorEnabled: true,
        twoFactorMethod: 'google_authenticator',
        twoFactorPendingSecret: null,
        twoFactorPendingSecretCreatedAt: null,
        twoFactorUpdatedAt: new Date().toISOString(),
      }, { merge: true });

      // The enrollment code itself proves possession of the authenticator.
      // Mark this sign-in as verified so protected APIs work immediately after
      // setup, without forcing the user to complete the same code twice.
      const userRecord = await actor.auth.getUser(actor.uid);
      await actor.auth.setCustomUserClaims(actor.uid, {
        ...(userRecord.customClaims || {}),
        twoFactorVerifiedAt: Math.floor(Date.now() / 1000) + 30,
      });

      return NextResponse.json({ success: true, verified: true, message: 'Authenticator enrolled successfully.' });
    }

    if (action === 'verify') {
      const storedSecret = String(actor.profile.twoFactorSecret || actor.profile.twoFactorPendingSecret || '');
      const code = String(body.code || '').trim().replace(/[\s-]/g, '');
      if (!storedSecret) {
        return NextResponse.json({ success: false, verified: false, error: 'Authenticator verification is not enabled for this account.' }, { status: 403 });
      }
      if (!/^\d{6}$/.test(code) || !verifyTotpToken(storedSecret, code, 2)) {
        return NextResponse.json({ success: false, verified: false, error: 'Invalid authenticator code. Check the current code on your device.' }, { status: 400 });
      }
      return NextResponse.json({ success: true, verified: true });
    }

    if (action === 'disable') {
      const storedSecret = String(actor.profile.twoFactorSecret || '');
      const code = String(body.code || '').trim().replace(/[\s-]/g, '');
      if (!actor.profile.twoFactorEnabled || !storedSecret || !verifyTotpToken(storedSecret, code, 2)) {
        return NextResponse.json({ success: false, error: 'A valid current authenticator code is required to disable 2FA.' }, { status: 403 });
      }
      await actor.userRef.set({
        twoFactorEnabled: false,
        twoFactorMethod: null,
        twoFactorSecret: null,
        twoFactorPendingSecret: null,
        twoFactorPendingSecretCreatedAt: null,
        twoFactorUpdatedAt: new Date().toISOString(),
      }, { merge: true });
      return NextResponse.json({ success: true, message: 'Authenticator disabled.' });
    }

    return NextResponse.json({ success: false, error: 'Unknown action.' }, { status: 400 });
  } catch (error) {
    console.error('TOTP API Error:', error);
    return NextResponse.json({ success: false, error: 'Unable to process authenticator request.' }, { status: 500 });
  }
}
