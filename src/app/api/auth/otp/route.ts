import { NextResponse } from 'next/server';
import {
  sendPasswordResetOtpAction,
  verifyPasswordResetOtpAction,
  resetPasswordWithOtpAction,
  sendTwoFactorGmailOtpAction,
  verifyTwoFactorGmailOtpAction,
} from '@/app/actions';

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const { action, email, otp, newPassword, workCategory, senderGmailAccessToken, appGmailUser } = body;

    const cleanEmail = (email || '').trim().toLowerCase();

    const isEligibilityRejection = (err?: string | null) =>
      /not registered|no registered|unregistered|inactive|disabled|suspended/i.test(err || '');

    if (action === 'send_reset_otp') {
      if (!cleanEmail || !cleanEmail.includes('@')) {
        return NextResponse.json({ success: false, error: 'Please provide a valid email address.' }, { status: 400 });
      }

      const res = await sendPasswordResetOtpAction({
        email: cleanEmail,
        workCategory: workCategory || 'faculty_password_reset',
        senderGmailAccessToken,
        appGmailUser,
      });

      const statusCode = res.success ? 200 : (isEligibilityRejection(res.error) ? 403 : 400);
      return NextResponse.json(res, { status: statusCode });
    }

    if (action === 'verify_reset_otp') {
      const cleanOtp = (otp || '').trim();
      if (!cleanEmail || !cleanOtp) {
        return NextResponse.json({ success: false, error: 'Email and 6-digit verification code are required.' }, { status: 400 });
      }

      const res = await verifyPasswordResetOtpAction({
        email: cleanEmail,
        otp: cleanOtp,
      });

      return NextResponse.json(res, { status: res.success ? 200 : 400 });
    }

    if (action === 'reset_password') {
      const cleanOtp = (otp || '').trim();
      const cleanPass = (newPassword || '').trim();

      if (!cleanEmail || !cleanOtp || !cleanPass) {
        return NextResponse.json({ success: false, error: 'Email, OTP code, and new password are required.' }, { status: 400 });
      }

      const res = await resetPasswordWithOtpAction({
        email: cleanEmail,
        otp: cleanOtp,
        newPassword: cleanPass,
      });

      return NextResponse.json(res, { status: res.success ? 200 : 400 });
    }

    if (action === 'send_2fa_otp' || body.type === 'device_verification' || action === 'device_verification') {
      if (!cleanEmail || !cleanEmail.includes('@')) {
        return NextResponse.json({ success: false, error: 'Valid email required for 2-step verification.' }, { status: 400 });
      }

      const res = await sendTwoFactorGmailOtpAction({
        email: cleanEmail,
        senderGmailAccessToken,
        appGmailUser,
        isTest: Boolean(body.isTest),
      });

      const statusCode = res.success ? 200 : (isEligibilityRejection(res.error) ? 403 : 400);
      return NextResponse.json(res, { status: statusCode });
    }

    if (action === 'verify_2fa_otp') {
      const cleanOtp = (otp || '').trim();
      if (!cleanEmail || !cleanOtp) {
        return NextResponse.json({ success: false, error: 'Email and 2FA code are required.' }, { status: 400 });
      }

      if (!/^\d{6}$/.test(cleanOtp)) {
        return NextResponse.json({ success: false, verified: false, error: 'Enter the 6-digit email verification code.' }, { status: 400 });
      }

      const res = await verifyTwoFactorGmailOtpAction({
        email: cleanEmail,
        otp: cleanOtp,
      });

      return NextResponse.json(res);
    }

    return NextResponse.json({ success: false, error: `Invalid action: ${action || body.type}` }, { status: 400 });
  } catch (error: unknown) {
    console.error('OTP API Error:', error);
    return NextResponse.json({
      success: false,
      error: (error instanceof Error ? error.message : String(error)) || 'Internal server error while processing verification code.',
    }, { status: 500 });
  }
}
