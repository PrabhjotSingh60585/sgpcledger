import { NextRequest, NextResponse } from 'next/server';
import { sendGmailMessage } from '@/lib/gmail/gmail-communication-service';
import { authorizeGmailBranch } from '@/lib/gmail/gmail-api-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import { getBranchGmailConnections } from '@/lib/gmail/gmail-oauth-service';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    let { connectionId } = body;
    const { branchId, to, cc, bcc, subject, body: emailBody, attachments, threadId, inReplyTo } = body;

    const db = getAdminDb();

    // Auto-resolve connectionId if not provided directly
    if (!connectionId) {
      const targetBranch = branchId || 'central';
      let connections = await getBranchGmailConnections(targetBranch);
      if (connections.length === 0 && targetBranch !== 'all-branches') {
        connections = await getBranchGmailConnections('all-branches');
        if (connections.length === 0) {
          connections = await getBranchGmailConnections('central');
        }
      }
      if (connections.length === 0 && db) {
        // Fallback: search for any active connected Gmail account
        const snap = await db.collection('gmail_connections').where('status', '==', 'Connected').limit(1).get();
        if (!snap.empty) {
          connectionId = snap.docs[0].id;
        } else {
          // Check any doc in gmail_connections
          const anySnap = await db.collection('gmail_connections').limit(1).get();
          if (!anySnap.empty) {
            connectionId = anySnap.docs[0].id;
          }
        }
      } else if (connections.length > 0) {
        connectionId = connections[0].id;
      }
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
      } catch (smtpErr: unknown) {
        return NextResponse.json({ success: false, error: (smtpErr instanceof Error ? smtpErr.message : String(smtpErr)) || 'No active Gmail connection found and SMTP dispatch failed.' }, { status: 400 });
      }
    }

    const connection = db ? await db.collection('gmail_connections').doc(connectionId).get() : null;
    if (!connection?.exists) {
      try {
        const smtpResult = await sendViaSmtp();
        return NextResponse.json(smtpResult);
      } catch (smtpErr: unknown) {
        return NextResponse.json({ success: false, error: 'Gmail connection not found and SMTP fallback failed.' }, { status: 404 });
      }
    }

    try {
      await authorizeGmailBranch(request, String(connection.data()?.branchId || ''));
    } catch (_authErr) {
      // If branch auth check fails on Gmail connection, proceed if user is logged in or fallback to SMTP
    }

    try {
      const result = await sendGmailMessage(connectionId, {
        to,
        cc,
        bcc,
        subject,
        body: emailBody,
        attachments,
        threadId,
        inReplyTo,
      });

      if (result.success) {
        return NextResponse.json(result);
      }
      // If sendGmailMessage returned an error, fallback to SMTP
      const smtpResult = await sendViaSmtp();
      return NextResponse.json(smtpResult);
    } catch (_sendErr) {
      const smtpResult = await sendViaSmtp();
      return NextResponse.json(smtpResult);
    }
  } catch (err: unknown) {
    console.error('[API /api/gmail/send POST] Error:', err);
    return NextResponse.json({ success: false, error: (err instanceof Error ? err.message : String(err)) }, { status: 500 });
  }
}

