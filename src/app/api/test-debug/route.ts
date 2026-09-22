import { NextResponse } from 'next/server';
import { sendEmailInvitationAction, sendTwoFactorGmailOtpAction } from '@/app/actions';

export async function GET(req: Request) {
  const url = new URL(req.url);
  const targetEmail = url.searchParams.get('email') || 'babaajapalsingh@gmail.com';

  console.log('--- Testing 2FA Action ---');
  const res2 = await sendTwoFactorGmailOtpAction({
    email: targetEmail,
    isTest: false,
  });
  console.log('2FA Result:', res2);

  console.log('\n--- Testing Invitation Action ---');
  const res1 = await sendEmailInvitationAction({
    recipientEmail: targetEmail,
    recipientName: 'Test User',
    designation: 'Tester',
    role: 'user',
    temporaryPassword: 'password123',
    inviterName: 'Admin',
  });
  console.log('Invitation Result:', res1);

  return NextResponse.json({
    twoFactor: res2,
    invitation: res1,
  });
}
