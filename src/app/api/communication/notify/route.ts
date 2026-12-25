import { NextResponse } from 'next/server';
import { getRequestPrincipal } from '@/lib/api-auth';
import { dispatchRealLiveEmail, getActiveSmtpCredentialsAsync } from '@/lib/smtp';
import { firebaseConfig } from '@/firebase/config';

export async function POST(req: Request) {
  try {
    const principal = await getRequestPrincipal(req);
    if (!principal) {
      return NextResponse.json({ success: false, error: 'Unauthorized: Authentication required.' }, { status: 401 });
    }
    const body = await req.json().catch(() => ({}));
    const { action, recipientEmail, subject, content, senderName, senderEmail, senderGmailAccessToken } = body;

    // Resolve active SMTP credentials (survives server restarts)
    const activeCreds = await getActiveSmtpCredentialsAsync();

    const cleanEmail = (recipientEmail || '').trim().toLowerCase();

    if (!cleanEmail || !cleanEmail.includes('@')) {
      return NextResponse.json({ success: false, error: 'Valid recipient email required.' }, { status: 400 });
    }

    // Always derive official sender identity server-side (never allow client spoofing).
    const officialSender = activeCreds.fromEmail || activeCreds.user;
    const verifiedSenderName =
      String(principal.profile?.name || principal.profile?.displayName || principal.authEmail || 'Authorised Officer').trim();
    const esc = (s: unknown) =>
      String(s ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    const safeSubject = esc(subject || 'Institutional Notice');
    const safeContent = esc(content || '').replace(/\n/g, '<br/>');
    const safeSenderName = esc(verifiedSenderName);

    let label = 'NEW COMMUNICATION';
    if (action === 'send_approval') label = 'APPROVAL GRANTED';
    if (action === 'send_rejection') label = 'REQUEST REJECTED';
    if (action === 'send_reply') label = 'NEW REPLY RECEIVED';

    const emailSubject = `SGPC LEDGER: ${label} - ${subject}`;
      
    const htmlBody = `
<!DOCTYPE html>
<html lang="en">
<head>
  <style>
    body { font-family: sans-serif; background-color: #edf2f9; margin: 0; padding: 25px 12px; }
    .card { max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 16px; border: 1px solid #e2e8f0; overflow: hidden; }
    .header { background: #0b2545; padding: 26px; color: white; text-align: center; }
    .body { padding: 32px; color: #1e293b; }
    .meta-box { background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 16px; margin: 20px 0; font-size: 14px; }
    .content-box { background-color: #ffffff; border-left: 4px solid #3b82f6; padding: 16px; margin: 20px 0; font-style: italic; color: #475569; }
    .footer { padding: 20px; text-align: center; font-size: 12px; color: #64748b; background: #f8fafc; border-top: 1px solid #e2e8f0; }
  </style>
</head>
<body>
  <div class="card">
    <div class="header">
      <h2 style="margin: 0; letter-spacing: 2px;">${label}</h2>
    </div>
    <div class="body">
      <p>An official communication has been routed to your office.</p>
      
      <div class="meta-box">
        <strong>From:</strong> ${safeSenderName} (${esc(officialSender)})<br/>
        <strong>Subject:</strong> ${safeSubject}
      </div>

      <div class="content-box">
        ${safeContent}
      </div>

      <p style="margin-top: 30px;">Please log into the <strong>SGPC Ledger - Communication Hub</strong> to review and process this letter.</p>
    </div>
    <div class="footer">
      This is an automated institutional dispatch. Please do not reply directly to this email.<br/>
      SGPC Ledger Universal Workflow Engine
    </div>
  </div>
</body>
</html>`.trim();

    const liveDispatchResult = await dispatchRealLiveEmail({
      toEmail: cleanEmail,
      subject: emailSubject,
      html: htmlBody,
      text: `From: ${verifiedSenderName}\nSubject: ${subject}\n\n${content}`,
      fromName: 'SGPC Ledger Hub',
      fromEmail: officialSender,
      accessToken: senderGmailAccessToken,
      user: activeCreds.user,
      pass: activeCreds.pass,
      host: activeCreds.host,
      port: activeCreds.port,
    });

    if (!liveDispatchResult.success) {
      console.warn('Communication API: Live SMTP Dispatch Failed:', liveDispatchResult.error);
      return NextResponse.json(
        {
          success: false,
          providerAccepted: false,
          error: liveDispatchResult.error || 'SMTP provider failed to accept email.',
        },
        { status: 502 }
      );
    }

    return NextResponse.json({
      success: true,
      providerAccepted: true,
      messageId: liveDispatchResult.messageId || null,
      sender: officialSender,
      message: 'Accepted by SMTP provider.',
    });

  } catch (error: unknown) {
    console.error('Communication API error:', error);
    return NextResponse.json({ success: false, error: (error instanceof Error ? error.message : String(error)) || 'Internal server error.' }, { status: 500 });
  }
}
