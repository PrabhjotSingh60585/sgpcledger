import { NextResponse } from 'next/server';
import { generateTotpSecret, buildTotpSetupData, verifyTotpToken } from '@/lib/totp';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { action, email, secret, code } = body;

    if (action === 'generate') {
      const targetEmail = (email || 'admin@sgpcledger.org').trim();
      const newSecret = generateTotpSecret();
      const setup = await buildTotpSetupData(targetEmail, newSecret, 'SGPC Ledger');
      return NextResponse.json({
        success: true,
        secret: setup.secret,
        formattedSecret: setup.formattedSecret,
        qrCodeUrl: setup.qrCodeUrl,
        otpAuthUri: setup.otpAuthUri,
      });
    }

    if (action === 'verify') {
      const cleanSecret = (secret || '').trim();
      const cleanCode = (code || '').trim().replace(/\s/g, '');

      if (!cleanSecret || cleanCode.length !== 6) {
        return NextResponse.json({
          success: false,
          error: '6-digit code and secret key are required.',
        }, { status: 400 });
      }

      const isValid = verifyTotpToken(cleanSecret, cleanCode, 2);
      if (!isValid) {
        return NextResponse.json({
          success: false,
          verified: false,
          error: 'Invalid 6-digit Authenticator code. Please check your authenticator app and device time.',
        });
      }

      return NextResponse.json({
        success: true,
        verified: true,
        message: 'Google Authenticator verified successfully.',
      });
    }

    return NextResponse.json({ success: false, error: 'Unknown action' }, { status: 400 });
  } catch (error: any) {
    console.error('TOTP API Error:', error);
    return NextResponse.json({
      success: false,
      error: error?.message || 'Failed to process Google Authenticator request.',
    }, { status: 500 });
  }
}
