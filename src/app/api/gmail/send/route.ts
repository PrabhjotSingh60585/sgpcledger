import { forwardDesktopGoogleRequest } from '@/lib/desktop-google-broker';
import { NextRequest, NextResponse } from 'next/server';
import { sendGmailMessage } from '@/lib/gmail/gmail-communication-service';
import { authorizeGmailBranch, canManageGmail } from '@/lib/gmail/gmail-api-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import { getBranchGmailConnections } from '@/lib/gmail/gmail-oauth-service';

export async function POST(request: NextRequest) {
  const hosted = await forwardDesktopGoogleRequest(request);
  if (hosted) return hosted;
  try {
    const body = await request.json();
    let { connectionId, branchId, to, cc, bcc, subject, body: emailBody, attachments, threadId, inReplyTo } = body;

    const targetBranch = String(branchId || 'central');
    const db = getAdminDb();

    // Resolve only a connection belonging to the caller's authorized branch.
    if (!connectionId) {
      const principal = await authorizeGmailBranch(request, targetBranch);
      if (!canManageGmail(principal.role)) return NextResponse.json({ success: false, error: 'Gmail send permission required.' }, { status: 403 });
      const connections = await getBranchGmailConnections(targetBranch);
      connectionId = connections.find(account => account.status === 'Connected' && account.scopes.includes('https://www.googleapis.com/auth/gmail.send'))?.id;
    }

    if (!to || !Array.isArray(to) || to.length === 0) {
      return NextResponse.json({ success: false, error: 'Recipient email "to" is required.' }, { status: 400 });
    }

    if (!subject || !emailBody) {
      return NextResponse.json({ success: false, error: 'Subject and email body are required.' }, { status: 400 });
    }

    // Helper to send via Universal Institutional SGPC SMTP gateway
    const sendViaSmtp = async () => {
      const { dispatchRealLiveEmail } = await import('@/lib/smtp');
      const toStr = to.join(', ');
      const smtpAttachments = (attachments || []).map((att: any) => ({
        filename: att.filename,
        content: att.base64Content || att.contentBase64 ? Buffer.from(att.base64Content || att.contentBase64, 'base64') : att.content,
        contentType: att.mimeType,
      }));
      const smtpRes = await dispatchRealLiveEmail({
        toEmail: toStr,
        subject,
        html: emailBody,
        attachments: smtpAttachments,
      });

      if (smtpRes.success) {
        return { success: true, messageId: smtpRes.messageId || `smtp-${Date.now()}` };
      }
      throw new Error(smtpRes.error || 'Failed to dispatch email via Universal SGPC SMTP gateway.');
    };

    if (!connectionId) {
      try {
        const smtpResult = await sendViaSmtp();
        return NextResponse.json(smtpResult);
      } catch (smtpErr: any) {
        return NextResponse.json({ success: false, error: smtpErr.message || 'No active Gmail connection found and SMTP dispatch failed.' }, { status: 400 });
      }
    }

    const connection = db ? await db.collection('gmail_connections').doc(connectionId).get() : null;
    if (!connection?.exists) return NextResponse.json({ success: false, error: 'Gmail connection not found.' }, { status: 404 });
    const principal = await authorizeGmailBranch(request, String(connection.data()?.branchId || ''));
    if (!canManageGmail(principal.role)) return NextResponse.json({ success: false, error: 'Gmail send permission required.' }, { status: 403 });

    const result = await sendGmailMessage(connectionId, {
      to, cc, bcc, subject, body: emailBody, attachments, threadId, inReplyTo,
    });
    return NextResponse.json(result, { status: result.success ? 200 : 502 });
  } catch (err: any) {
    console.error('[API /api/gmail/send POST] Error:', err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

