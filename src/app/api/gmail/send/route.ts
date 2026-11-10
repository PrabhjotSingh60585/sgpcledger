import { NextRequest, NextResponse } from 'next/server';
import { sendGmailMessage } from '@/lib/gmail/gmail-communication-service';
import { authorizeGmailBranch } from '@/lib/gmail/gmail-api-auth';
import { getAdminDb } from '@/lib/firebase-admin';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { connectionId, to, cc, bcc, subject, body: emailBody, attachments, threadId, inReplyTo } = body;

    if (!connectionId) {
      return NextResponse.json({ success: false, error: 'connectionId is required.' }, { status: 400 });
    }

    const db = getAdminDb();
    const connection = db ? await db.collection('gmail_connections').doc(connectionId).get() : null;
    if (!connection?.exists) return NextResponse.json({ success: false, error: 'Gmail connection not found.' }, { status: 404 });
    await authorizeGmailBranch(request, String(connection.data()?.branchId || ''));

    if (!to || !Array.isArray(to) || to.length === 0) {
      return NextResponse.json({ success: false, error: 'Recipient email "to" is required.' }, { status: 400 });
    }

    if (!subject || !emailBody) {
      return NextResponse.json({ success: false, error: 'Subject and email body are required.' }, { status: 400 });
    }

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

    return NextResponse.json(result);
  } catch (err: any) {
    console.error('[API /api/gmail/send POST] Error:', err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

