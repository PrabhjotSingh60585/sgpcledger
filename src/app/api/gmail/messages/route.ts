import { NextRequest, NextResponse } from 'next/server';
import { listGmailMessages, getGmailMessageDetails } from '@/lib/gmail/gmail-communication-service';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const connectionId = searchParams.get('connectionId');
    const q = searchParams.get('q') || undefined;
    const pageToken = searchParams.get('pageToken') || undefined;
    const maxResults = searchParams.get('maxResults') ? parseInt(searchParams.get('maxResults')!, 10) : 20;

    if (!connectionId) {
      return NextResponse.json({ success: false, error: 'connectionId is required.' }, { status: 400 });
    }

    const result = await listGmailMessages(connectionId, {
      q,
      pageToken,
      maxResults,
    });

    return NextResponse.json({ success: true, ...result });
  } catch (err: any) {
    console.error('[API /api/gmail/messages GET] Error:', err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { connectionId, messageId } = body;

    if (!connectionId || !messageId) {
      return NextResponse.json({ success: false, error: 'connectionId and messageId are required.' }, { status: 400 });
    }

    const result = await getGmailMessageDetails(connectionId, messageId);
    return NextResponse.json(result);
  } catch (err: any) {
    console.error('[API /api/gmail/messages POST] Error:', err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

