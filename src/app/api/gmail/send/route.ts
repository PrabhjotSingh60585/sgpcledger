import { NextRequest, NextResponse } from 'next/server';
import { sendGmailMessage } from '@/lib/gmail/gmail-communication-service';
import { authorizeGmailBranch } from '@/lib/gmail/gmail-api-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import { getBranchGmailConnections } from '@/lib/gmail/gmail-oauth-service';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    let { connectionId, branchId, to, cc, bcc, subject, body: emailBody, attachments, threadId, inReplyTo } = body;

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

    if (!connectionId) {
      return NextResponse.json({ success: false, error: 'No active Gmail connection found. Please connect your institutional Gmail account in Communication Hub.' }, { status: 400 });
    }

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

