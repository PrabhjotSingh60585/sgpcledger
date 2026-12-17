import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';

export const dynamic = 'force-dynamic';

/**
 * Built-in COUPI observer status.
 *
 * This route used to answer with a fixed `isLoggedIn: true`. It now reads the
 * real Gmail connection records and the latest bank sync log. If the state
 * cannot be read, the route says so instead of claiming a healthy observer.
 */
export async function GET() {
  const checkedAt = new Date().toISOString();
  const db = getAdminDb();

  if (!db) {
    return NextResponse.json(
      {
        available: false,
        source: 'builtin',
        error: 'Database service unavailable; observer state cannot be verified.',
        checkedAt,
        gmail: { status: 'UNKNOWN', isLoggedIn: false, lastCheckedAt: checkedAt, accounts: [], totalAccounts: 0 },
        sms: { status: 'UNKNOWN', isPaired: false, lastSeenAt: null },
        android: { devices: [], totalDevices: 0 },
      },
      { status: 503 }
    );
  }

  try {
    const connectionsSnap = await db.collection('gmail_connections').limit(50).get();
    const connections = connectionsSnap.docs
      .map((doc) => doc.data() || {})
      .filter((record: any) => String(record.status || '').toLowerCase() !== 'disconnected');

    const banking = connections.filter((record: any) =>
      ['banking', 'both'].includes(String(record.purpose || 'both').toLowerCase())
    );
    const connected = banking.filter(
      (record: any) => String(record.status || '').toLowerCase() === 'connected'
    );

    const lastVerifiedAt = connected
      .map((record: any) => String(record.lastVerifiedAt || record.updatedAt || ''))
      .filter(Boolean)
      .sort()
      .pop();

    let lastBankSyncAt: string | null = null;
    let lastBankSyncScanned: number | null = null;
    try {
      const logSnap = await db.collection('gmail_sync_logs').orderBy('timestamp', 'desc').limit(1).get();
      const log: any = logSnap.docs[0]?.data();
      if (log) {
        lastBankSyncAt = String(log.timestamp || '') || null;
        lastBankSyncScanned = Number.isFinite(Number(log.messagesScanned)) ? Number(log.messagesScanned) : null;
      }
    } catch (logError) {
      // A missing log is not a connection failure; the sync fields stay null.
      console.warn('[API /api/v1/admin/observers] Sync log unavailable:', logError);
    }

    const isLoggedIn = connected.length > 0;
    const status = isLoggedIn ? 'CONNECTED' : banking.length > 0 ? 'NEEDS_ATTENTION' : 'STANDBY';

    return NextResponse.json({
      available: true,
      source: 'builtin',
      checkedAt,
      gmail: {
        status,
        isLoggedIn,
        lastCheckedAt: lastVerifiedAt || checkedAt,
        lastVerifiedAt: lastVerifiedAt || null,
        lastBankSyncAt,
        lastBankSyncScanned,
        totalAccounts: banking.length,
        accounts: connected.map((record: any) => ({
          email: String(record.email || ''),
          branchId: String(record.branchId || ''),
          purpose: String(record.purpose || ''),
          status: String(record.status || ''),
          lastVerifiedAt: record.lastVerifiedAt || null,
        })),
        reason: isLoggedIn
          ? 'Stored Gmail banking connection is authorised.'
          : banking.length > 0
            ? 'Gmail accounts exist but none is connected. Reconnect the account.'
            : 'No Gmail banking account is connected.',
      },
      sms: {
        status: 'UNAVAILABLE',
        isPaired: false,
        lastSeenAt: null,
        reason: 'The built-in gateway has no SMS observer. Pair one from the COUPI gateway to enable SMS credit alerts.',
      },
      android: {
        devices: [],
        totalDevices: 0,
        reason: 'The built-in gateway has no paired Android device.',
      },
    });
  } catch (error: unknown) {
    console.error('[API /api/v1/admin/observers] Error:', (error instanceof Error ? error.message : String(error)) || error);
    return NextResponse.json(
      {
        available: false,
        source: 'builtin',
        error: (error instanceof Error ? error.message : String(error)) || 'Observer state could not be read.',
        checkedAt,
        gmail: { status: 'UNKNOWN', isLoggedIn: false, lastCheckedAt: checkedAt, accounts: [], totalAccounts: 0 },
        sms: { status: 'UNKNOWN', isPaired: false, lastSeenAt: null },
        android: { devices: [], totalDevices: 0 },
      },
      { status: 500 }
    );
  }
}
