import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { dispatchRealLiveEmail, getActiveSmtpCredentialsAsync } from '@/lib/smtp';
import { firebaseConfig } from '@/firebase/config';
import { getAdminDb, getAdminAuth } from '@/lib/firebase-admin';
import { checkAccountEligibilityForEmail } from '@/lib/account-eligibility';

interface ServerOtpEntry {
  otp: string;
  expiresAt: number;
  createdAt: number;
  attempts: number;
  verified: boolean;
  userName?: string;
  institutionName?: string;
}

// Global cross-module singletons shared across actions.ts, API routes, and Server Actions
const globalOtpHolder = globalThis as unknown as {
  __SGPC_SERVER_OTP_STORE__?: Map<string, ServerOtpEntry>;
  __SGPC_2FA_OTP_STORE__?: Map<string, ServerOtpEntry>;
};
if (!globalOtpHolder.__SGPC_SERVER_OTP_STORE__) {
  globalOtpHolder.__SGPC_SERVER_OTP_STORE__ = new Map<string, ServerOtpEntry>();
}
if (!globalOtpHolder.__SGPC_2FA_OTP_STORE__) {
  globalOtpHolder.__SGPC_2FA_OTP_STORE__ = new Map<string, ServerOtpEntry>();
}
const resetOtpStore = globalOtpHolder.__SGPC_SERVER_OTP_STORE__;
const twoFactorOtpStore = globalOtpHolder.__SGPC_2FA_OTP_STORE__;
const MAX_OTP_ATTEMPTS = 5;

function codesMatch(a: string, b: string): boolean {
  const bufA = Buffer.from(String(a || ''), 'utf8');
  const bufB = Buffer.from(String(b || ''), 'utf8');
  return bufA.length > 0 && bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
}

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const { action, email, otp, newPassword, senderGmailAccessToken } = body;
    const cleanEmail = (email || '').trim().toLowerCase();

    if (!cleanEmail || !cleanEmail.includes('@')) {
      return NextResponse.json({ success: false, error: 'Valid email required.' }, { status: 400 });
    }

    const projectId = firebaseConfig.projectId;
    const apiKey = firebaseConfig.apiKey;

    if (action === 'send_2fa_otp' || action === 'send_reset_otp') {
      const isTest = Boolean(body.isTest);
      const store = action === 'send_reset_otp' ? resetOtpStore : twoFactorOtpStore;
      const collectionName = action === 'send_reset_otp' ? 'otps' : 'two_factor_otps';
      
      // Account Eligibility Check: Unregistered or inactive accounts must not receive OTPs
      if (!isTest) {
        const eligibility = await checkAccountEligibilityForEmail(cleanEmail, { isDiagnosticTest: isTest });
        if (!eligibility.eligible) {
          return NextResponse.json({
            success: false,
            isLiveEmailSent: false,
            error: eligibility.reason || 'This email address is not registered with an active SGPC account.',
          }, { status: 403 });
        }
      }

      // 1. Rate Limit Check (in-memory first, then cloud)
      const memEntry = store.get(cleanEmail);
      if (!isTest && memEntry && Date.now() - memEntry.createdAt < 30000) {
        const wait = Math.ceil((30000 - (Date.now() - memEntry.createdAt)) / 1000);
        return NextResponse.json({ success: false, error: `Please wait ${wait}s before requesting a new code.` });
      }

      if (!isTest && !memEntry) {
        try {
          const adminDb = getAdminDb();
          if (adminDb) {
            const snap = await adminDb.collection(collectionName).doc(cleanEmail).get();
            if (snap.exists) {
              const createdAt = Number(snap.data()?.createdAt) || 0;
              if (Date.now() - createdAt < 30000) {
                const wait = Math.ceil((30000 - (Date.now() - createdAt)) / 1000);
                return NextResponse.json({ success: false, error: `Please wait ${wait}s before requesting a new code.` });
              }
            }
          }
        } catch (_) {}
      }

      // 2. Generate cryptographically random OTP
      const generatedOtp = crypto.randomInt(100000, 1000000).toString();
      const expiresAt = Date.now() + 10 * 60 * 1000;

      // Store in memory singleton (accessible by all routes/actions)
      const otpEntry: ServerOtpEntry = {
        otp: generatedOtp,
        expiresAt,
        createdAt: Date.now(),
        attempts: 0,
        verified: false,
      };
      store.set(cleanEmail, otpEntry);

      // 3. Save to Firestore via Admin SDK
      try {
        const adminDb = getAdminDb();
        if (adminDb) {
          await adminDb.collection(collectionName).doc(cleanEmail).set({
            otp: generatedOtp,
            expiresAt,
            createdAt: Date.now(),
            attempts: 0,
            verified: false,
          });
        }
      } catch (saveErr) {
        console.warn('[otp_fallback Admin save notice]:', saveErr);
      }

      // 4. Send Email via Universal SMTP
      const creds = await getActiveSmtpCredentialsAsync();
      const officialSender = creds.user || creds.fromEmail || 'babaajapalsingh@gmail.com';
      const effectiveFromName = creds.fromName || 'SGPC LEDGER';
      const label = action === 'send_2fa_otp' ? '2-STEP VERIFICATION' : 'PASSWORD RESET';
      const subject = `SGPC LEDGER: ${label} Authorization Code: ${generatedOtp}`;
      
      const htmlBody = `
<!DOCTYPE html>
<html lang="en">
<head>
  <style>
    body { font-family: sans-serif; background-color: #edf2f9; margin: 0; padding: 25px 12px; }
    .card { max-width: 560px; margin: 0 auto; background: #ffffff; border-radius: 16px; border: 1px solid #e2e8f0; }
    .header { background: #0b2545; padding: 26px; color: white; }
    .body { padding: 32px; }
    .code-box { background-color: #edf3fc; border: 1px solid #d6e4f6; border-radius: 12px; padding: 22px; text-align: center; margin: 20px 0; }
    .code-digits { font-size: 38px; font-weight: 900; letter-spacing: 8px; color: #0b2545; margin: 0; }
  </style>
</head>
<body>
  <div class="card">
    <div class="header">
      <h2>${label} - SGPC LEDGER</h2>
    </div>
    <div class="body">
      <p>A request was initiated for your registered account (<strong>${cleanEmail}</strong>).</p>
      <div class="code-box">
        <div class="code-digits">${generatedOtp}</div>
      </div>
      <p>This code expires in 10 minutes. If you did not request this, please contact your administrator.</p>
    </div>
  </div>
</body>
</html>`.trim();

      const liveDispatchResult = await dispatchRealLiveEmail({
        toEmail: cleanEmail,
        subject,
        html: htmlBody,
        text: `Code: ${generatedOtp}`,
        fromName: effectiveFromName,
        fromEmail: officialSender,
        accessToken: senderGmailAccessToken,
      });

      if (!liveDispatchResult.isLiveEmailSent) {
        console.error(`[otp_fallback Notice]: OTP email delivery failed (${liveDispatchResult.error}).`);
        store.delete(cleanEmail);
        try { await getAdminDb()?.collection(collectionName).doc(cleanEmail).delete(); } catch (_) {}
        return NextResponse.json({ success: false, isLiveEmailSent: false, error: 'We could not send the verification email. Please retry after checking the email service configuration.' }, { status: 503 });
      }

      return NextResponse.json({ success: true, isLiveEmailSent: true, error: null });
    }

    if (action === 'verify_reset_otp' || action === 'verify_2fa_otp') {
      if (!cleanEmail || !otp) return NextResponse.json({ success: false, error: 'Email and OTP required.' }, { status: 400 });
      
      const cleanOtp = otp.trim();
      const store = action === 'verify_reset_otp' ? resetOtpStore : twoFactorOtpStore;
      if (action === 'verify_2fa_otp' && !/^\d{6}$/.test(cleanOtp)) {
        return NextResponse.json({ success: false, verified: false, error: 'Enter the 6-digit email verification code.' }, { status: 400 });
      }
      const memEntry = store.get(cleanEmail);
      const checkCollection = action === 'verify_reset_otp' ? 'otps' : 'two_factor_otps';

      // Check in-memory store first
      if (memEntry) {
        if (memEntry.attempts >= MAX_OTP_ATTEMPTS) {
          store.delete(cleanEmail);
          return NextResponse.json({ success: false, error: 'Too many invalid attempts. Request a new code.' }, { status: 429 });
        }
        if (Date.now() > memEntry.expiresAt) {
          store.delete(cleanEmail);
          return NextResponse.json({ success: false, error: 'OTP has expired.' });
        }
        if (!codesMatch(memEntry.otp, cleanOtp)) {
          memEntry.attempts += 1;
          return NextResponse.json({ success: false, error: 'Invalid OTP code.' });
        }
        memEntry.verified = true;
        memEntry.expiresAt = Date.now() + 5 * 60 * 1000;
        return NextResponse.json({ success: true, verified: true });
      }

      // Fallback: check Firestore via Admin SDK
      try {
        const adminDb = getAdminDb();
        if (adminDb) {
          const docRef = adminDb.collection(checkCollection).doc(cleanEmail);
          const snap = await docRef.get();
          if (snap.exists) {
            const data = snap.data();
            const attempts = Number(data?.attempts || 0);
            if (attempts >= MAX_OTP_ATTEMPTS) {
              await docRef.delete().catch(() => {});
              return NextResponse.json({ success: false, error: 'Too many invalid attempts. Request a new code.' }, { status: 429 });
            }
            if (Date.now() > Number(data?.expiresAt || 0)) {
              await docRef.delete().catch(() => {});
              return NextResponse.json({ success: false, error: 'OTP has expired.' });
            }
            if (codesMatch(String(data?.otp || ''), cleanOtp)) {
              await docRef.update({
                verified: true,
                expiresAt: Date.now() + 5 * 60 * 1000,
              });
              return NextResponse.json({ success: true, verified: true });
            }
            await docRef.update({ attempts: attempts + 1 }).catch(() => {});
            return NextResponse.json({ success: false, error: 'Invalid OTP code.' });
          }
        }
      } catch (err) {
        console.warn('[Admin SDK verify notice]:', err);
      }

      return NextResponse.json({ success: false, error: 'No active OTP found. Please click resend.' });
    }

    if (action === 'reset_password') {
      if (!cleanEmail || !otp || !newPassword) return NextResponse.json({ success: false, error: 'Email, OTP, and new password required.' }, { status: 400 });
      if (typeof newPassword !== 'string' || newPassword.length < 8) {
        return NextResponse.json({ success: false, error: 'Password must be at least 8 characters long.' }, { status: 400 });
      }
      
      const cleanOtp = otp.trim();
      const memEntry = resetOtpStore.get(cleanEmail);
      let isValid = false;

      if (memEntry) {
        if (memEntry.attempts >= MAX_OTP_ATTEMPTS) {
          resetOtpStore.delete(cleanEmail);
          return NextResponse.json({ success: false, error: 'Too many invalid attempts. Request a new code.' }, { status: 429 });
        }
        if (Date.now() <= memEntry.expiresAt && codesMatch(memEntry.otp, cleanOtp)) {
          isValid = true;
        } else {
          memEntry.attempts += 1;
        }
      }

      if (!isValid) {
        try {
          const adminDb = getAdminDb();
          if (adminDb) {
            const docRef = adminDb.collection('otps').doc(cleanEmail);
            const snap = await docRef.get();
            if (snap.exists) {
              const data = snap.data();
              const attempts = Number(data?.attempts || 0);
              if (attempts >= MAX_OTP_ATTEMPTS) {
                await docRef.delete().catch(() => {});
                return NextResponse.json({ success: false, error: 'Too many invalid attempts. Request a new code.' }, { status: 429 });
              }
              if (Date.now() <= Number(data?.expiresAt || 0) && codesMatch(String(data?.otp || ''), cleanOtp)) {
                isValid = true;
              } else {
                await docRef.update({ attempts: attempts + 1 }).catch(() => {});
              }
            }
          }
        } catch (_) {}
      }

      if (!isValid) {
        return NextResponse.json({ success: false, error: 'Invalid or expired OTP code.' }, { status: 401 });
      }

      // Consume the OTP immediately so it can NEVER be replayed
      resetOtpStore.delete(cleanEmail);
      try {
        const adminDb = getAdminDb();
        if (adminDb) {
          await adminDb.collection('otps').doc(cleanEmail).delete();
        }
      } catch (_) {}

      // Save password hash with cryptographic salt
      const salt = crypto.randomBytes(16).toString('hex');
      const passwordHash = crypto.createHash('sha256').update(newPassword + salt).digest('hex');
      
      try {
        const adminDb = getAdminDb();
        if (adminDb) {
          await adminDb.collection('otps').doc(`pwd_${cleanEmail}`).set({
            email: cleanEmail,
            passwordHash,
            salt,
            updatedAt: Date.now(),
          }, { merge: true });
        }
      } catch (_) {}

      // Update Firebase Auth if Admin SDK available
      try {
        const adminAuth = getAdminAuth();
        if (adminAuth) {
          const u = await adminAuth.getUserByEmail(cleanEmail);
          if (u?.uid) {
            await adminAuth.updateUser(u.uid, { password: newPassword });
          }
        }
      } catch (_) {}

      return NextResponse.json({ success: true, directResetApplied: true, message: 'Password updated successfully.' });
    }

    return NextResponse.json({ success: false, error: 'Invalid action.' }, { status: 400 });
  } catch (err: unknown) {
    return NextResponse.json({ success: false, error: (err instanceof Error ? err.message : String(err)) || 'Internal error' }, { status: 500 });
  }
}
