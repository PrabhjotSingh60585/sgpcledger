import { forwardDesktopGoogleRequest } from '@/lib/desktop-google-broker';
import { NextRequest, NextResponse } from 'next/server';
import { listGmailMessages, getGmailMessageDetails } from '@/lib/gmail/gmail-communication-service';
import { authorizeGmailBranch } from '@/lib/gmail/gmail-api-auth';
import { getAdminDb } from '@/lib/firebase-admin';

function validDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

async function authorizeConnection(request: NextRequest, connectionId: string) {
  const db = getAdminDb();
  const connection = db ? await db.collection('gmail_connections').doc(connectionId).get() : null;
  if (!connection?.exists) throw new Error('Gmail connection not found.');
  return authorizeGmailBranch(request, String(connection.data()?.branchId || ''));
}

export async function GET(request: NextRequest) {
  const hosted = await forwardDesktopGoogleRequest(request);
  if (hosted) return hosted;
  try {
    const { searchParams } = new URL(request.url);
    const connectionId = searchParams.get('connectionId');
    const q = searchParams.get('q') || undefined;
    const pageToken = searchParams.get('pageToken') || undefined;
    const maxResults = searchParams.get('maxResults') ? parseInt(searchParams.get('maxResults')!, 10) : 20;
    const startDate = searchParams.get('startDate') || '';
    const endDate = searchParams.get('endDate') || '';

    if (!connectionId) {
      return NextResponse.json({ success: false, error: 'connectionId is required.' }, { status: 400 });
    }

    if (!validDate(startDate) || !validDate(endDate) || startDate > endDate) return NextResponse.json({ success: false, error: 'A valid inclusive From/To date range is required.' }, { status: 400 });
    await authorizeConnection(request, connectionId);
    const start = new Date(startDate + 'T00:00:00Z'); start.setUTCDate(start.getUTCDate() - 1);
    const end = new Date(endDate + 'T00:00:00Z'); end.setUTCDate(end.getUTCDate() + 1);
    const gmailDate = (date: Date) => date.toISOString().slice(0, 10).replace(/-/g, '/');
    const rangedQuery = [q, 'after:' + gmailDate(start), 'before:' + gmailDate(end)].filter(Boolean).join(' ');
    const result = await listGmailMessages(connectionId, {
      q: rangedQuery,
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
  const hosted = await forwardDesktopGoogleRequest(request);
  if (hosted) return hosted;
  try {
    const body = await request.json();
    const { connectionId, messageId } = body;

    if (!connectionId || !messageId) {
      return NextResponse.json({ success: false, error: 'connectionId and messageId are required.' }, { status: 400 });
    }

    await authorizeConnection(request, connectionId);
    const result = await getGmailMessageDetails(connectionId, messageId);
    return NextResponse.json(result);
  } catch (err: any) {
    console.error('[API /api/gmail/messages POST] Error:', err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

