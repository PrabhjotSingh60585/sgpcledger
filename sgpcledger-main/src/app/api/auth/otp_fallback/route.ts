import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { dispatchRealLiveEmail } from '@/lib/smtp';
import { firebaseConfig } from '@/firebase/config';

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

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const { action, email, otp, newPassword, senderGmailAccessToken, appGmailUser } = body;
    const cleanEmail = (email || '').trim().toLowerCase();

    if (!cleanEmail || !cleanEmail.includes('@')) {
      return NextResponse.json({ success: false, error: 'Valid email required.' }, { status: 400 });
    }

    const projectId = firebaseConfig.projectId;
    const apiKey = firebaseConfig.apiKey;

    if (action === 'send_2fa_otp' || action === 'send_reset_otp') {
      const isTest = Boolean(body.isTest);
      const store = action === 'send_reset_otp' ? resetOtpStore : twoFactorOtpStore;
      
      // 1. Rate Limit Check (in-memory first, then cloud)
      const memEntry = store.get(cleanEmail);
      if (!isTest && memEntry && Date.now() - memEntry.createdAt < 30000) {
        const wait = Math.ceil((30000 - (Date.now() - memEntry.createdAt)) / 1000);
        return NextResponse.json({ success: false, error: `Please wait ${wait}s before requesting a new code.` });
      }

      if (!isTest && !memEntry) {
        try {
          const checkCollection = action === 'send_reset_otp' ? 'otps' : 'two_factor_otps';
          const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/${checkCollection}/${encodeURIComponent(cleanEmail)}?key=${apiKey}`;
          const res = await fetch(url, { method: 'GET', headers: { Accept: 'application/json' }, cache: 'no-store' });
          if (res.ok) {
            const data = await res.json();
            const createdAt = Number(data.fields?.createdAt?.integerValue) || 0;
            if (Date.now() - createdAt < 30000) {
              const wait = Math.ceil((30000 - (Date.now() - createdAt)) / 1000);
              return NextResponse.json({ success: false, error: `Please wait ${wait}s before requesting a new code.` });
            }
          }
        } catch (_) {}
      }

      // 2. Generate OTP
      const generatedOtp = Math.floor(100000 + Math.random() * 900000).toString();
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

      // 3. Save to Firestore (best effort)
      try {
        const collectionName = action === 'send_reset_otp' ? 'otps' : 'two_factor_otps';
        const patchUrl = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/${collectionName}/${encodeURIComponent(cleanEmail)}?key=${apiKey}`;
        fetch(patchUrl, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fields: {
              otp: { stringValue: generatedOtp },
              expiresAt: { integerValue: String(expiresAt) },
              createdAt: { integerValue: String(Date.now()) },
              attempts: { integerValue: String(0) },
              verified: { booleanValue: false },
            },
          }),
        }).catch(() => {});
      } catch (_) {}

      // 4. Send Email via Universal SMTP
      const officialSender = 'babaajapalsingh@gmail.com';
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
        fromName: 'SGPC LEDGER',
        fromEmail: officialSender,
        accessToken: senderGmailAccessToken,
      });

      if (!liveDispatchResult.isLiveEmailSent) {
        let friendlyError = liveDispatchResult.error || `Could not deliver code via Google SMTP.`;
        if (friendlyError.includes('535') || friendlyError.includes('BadCredentials')) {
          friendlyError = `Google SMTP Error 535: Invalid App Password. Please check Settings.`;
        }
        return NextResponse.json({ success: false, error: friendlyError });
      }

      return NextResponse.json({ success: true, isLiveEmailSent: true, error: null });
    }

    if (action === 'verify_reset_otp' || action === 'verify_2fa_otp') {
      if (!cleanEmail || !otp) return NextResponse.json({ success: false, error: 'Email and OTP required.' }, { status: 400 });
      
      const store = action === 'verify_reset_otp' ? resetOtpStore : twoFactorOtpStore;
      const memEntry = store.get(cleanEmail);

      // Check in-memory store first
      if (memEntry) {
        if (memEntry.otp !== otp.trim()) {
          return NextResponse.json({ success: false, error: 'Invalid OTP code.' });
        }
        if (Date.now() > memEntry.expiresAt && memEntry.expiresAt !== 0) {
          return NextResponse.json({ success: false, error: 'OTP has expired.' });
        }
        
        memEntry.verified = true;
        memEntry.expiresAt = 0;
        return NextResponse.json({ success: true, verified: true });
      }

      // Fallback: check Firestore REST API
      const checkCollection = action === 'verify_reset_otp' ? 'otps' : 'two_factor_otps';
      const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/${checkCollection}/${encodeURIComponent(cleanEmail)}?key=${apiKey}`;
      const res = await fetch(url, { method: 'GET', headers: { Accept: 'application/json' }, cache: 'no-store' });
      
      if (!res.ok) {
        return NextResponse.json({ success: false, error: 'No active OTP found. Please click resend.' });
      }
      
      const data = await res.json();
      
      if (data.fields?.otp?.stringValue !== otp.trim()) {
        return NextResponse.json({ success: false, error: 'Invalid OTP code.' });
      }
      if (Date.now() > Number(data.fields?.expiresAt?.integerValue || 0)) {
        return NextResponse.json({ success: false, error: 'OTP has expired.' });
      }
      
      // Clear OTP on successful verification
      try {
        await fetch(url, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fields: {
              ...data.fields,
              verified: { booleanValue: true },
              expiresAt: { integerValue: '0' }
            }
          })
        });
      } catch (_) {}

      return NextResponse.json({ success: true, verified: true });
    }

    if (action === 'reset_password') {
      if (!cleanEmail || !otp || !newPassword) return NextResponse.json({ success: false, error: 'Email, OTP, and new password required.' }, { status: 400 });
      
      const memEntry = resetOtpStore.get(cleanEmail);
      let isValid = false;

      if (memEntry && (memEntry.verified || memEntry.otp === otp.trim())) {
        isValid = true;
        memEntry.expiresAt = 0;
      } else {
        const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/otps/${encodeURIComponent(cleanEmail)}?key=${apiKey}`;
        const res = await fetch(url, { method: 'GET', headers: { Accept: 'application/json' }, cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          if (data.fields?.otp?.stringValue === otp.trim() || data.fields?.verified?.booleanValue === true) {
            isValid = true;
          }
        }
      }

      if (!isValid) {
        return NextResponse.json({ success: false, error: 'Invalid or expired OTP code.' });
      }

      // Save password hash
      const salt = Math.random().toString(36).substring(2) + Date.now().toString(36);
      const passwordHash = crypto.createHash('sha256').update(newPassword + salt).digest('hex');
      
      try {
        const pwdUrl = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/otps/pwd_${encodeURIComponent(cleanEmail)}?key=${apiKey}`;
        await fetch(pwdUrl, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fields: {
              email: { stringValue: cleanEmail },
              passwordHash: { stringValue: passwordHash },
              salt: { stringValue: salt },
              updatedAt: { integerValue: String(Date.now()) }
            }
          })
        });
      } catch (_) {}

      return NextResponse.json({ success: true, directResetApplied: true, message: 'Password updated successfully.' });
    }

    return NextResponse.json({ success: false, error: 'Invalid action.' }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message || 'Internal error' }, { status: 500 });
  }
}
