import { NextRequest, NextResponse } from 'next/server';
import { sendGmailMessage } from '@/lib/gmail/gmail-communication-service';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { connectionId, to, cc, bcc, subject, body: emailBody, attachments, threadId, inReplyTo } = body;

    if (!connectionId) {
      return NextResponse.json({ success: false, error: 'connectionId is required.' }, { status: 400 });
    }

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

