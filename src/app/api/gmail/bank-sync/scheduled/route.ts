import { NextRequest, NextResponse } from 'next/server';
import { timingSafeEqual } from 'node:crypto';
import { getBranchGmailConnections } from '@/lib/gmail/gmail-oauth-service';
import { syncBranchBankEmails } from '@/lib/gmail/gmail-bank-transaction-service';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

/**
 * Scheduled Gmail bank sync.
 *
 * Vercel Cron calls this route with `Authorization: Bearer <CRON_SECRET>`.
 * It reuses the existing `syncBranchBankEmails` service, so parsing, sender
 * checks, UTR matching and duplicate prevention stay in one place.
 *
 * The route does not need a user session. Authentication is the shared secret
 * only. `?days=N` widens the catch-up window (1-30, default 2) so a missed
 * cycle is recovered on the next run.
 */

const MAX_CONNECTIONS_PER_RUN = 10;

function toBuffer(value: string): Buffer {
  return Buffer.from(value || '');
}

function sameSecret(given: string, expected: string): boolean {
  const left = toBuffer(given);
  const right = toBuffer(expected);
  return left.length === right.length && timingSafeEqual(left, right);
}

function isAuthorized(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET || process.env.GMAIL_CRON_SECRET || '';
  if (!secret) return false;

  const authorization = request.headers.get('authorization') || '';
  const bearer = authorization.toLowerCase().startsWith('bearer ')
    ? authorization.slice(7).trim()
    : '';
  if (bearer && sameSecret(bearer, secret)) return true;

  const secretHeader = request.headers.get('x-cron-secret') || '';
  if (secretHeader && sameSecret(secretHeader, secret)) return true;

  return false;
}

function utcDate(offsetDays: number): string {
  return new Date(Date.now() + offsetDays * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export async function GET(request: NextRequest) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  if (process.env.GMAIL_BANK_SYNC_ENABLED === 'false') {
    return NextResponse.json({ enabled: false, message: 'Gmail bank sync is disabled by GMAIL_BANK_SYNC_ENABLED.' });
  }

  const daysParam = Number(request.nextUrl.searchParams.get('days') || 2);
  const days = Number.isFinite(daysParam) ? Math.min(Math.max(Math.floor(daysParam), 1), 30) : 2;
  const endDate = utcDate(0);
  const startDate = utcDate(-(days - 1));

  let connections;
  try {
    connections = await getBranchGmailConnections();
  } catch (error: unknown) {
    console.error('[Cron /api/gmail/bank-sync/scheduled] Connection lookup failed:', (error instanceof Error ? error.message : String(error)) || error);
    return NextResponse.json(
      { enabled: true, success: false, error: (error instanceof Error ? error.message : String(error)) || 'Gmail connections could not be read.' },
      { status: 503 }
    );
  }

  const targets = connections
    .filter(
      (connection) =>
        Boolean(connection.branchId && connection.id) &&
        String(connection.status || '').toLowerCase() === 'connected' &&
        ['banking', 'both'].includes(String(connection.purpose || 'both').toLowerCase())
    )
    .slice(0, MAX_CONNECTIONS_PER_RUN);

  if (targets.length === 0) {
    return NextResponse.json({
      enabled: true,
      success: true,
      window: { startDate, endDate },
      connections: 0,
      processed: 0,
      failed: 0,
      imported: 0,
      duplicates: 0,
      results: [],
      message: 'No connected banking Gmail account. Nothing to sync.',
    });
  }

  const results: Array<Record<string, unknown>> = [];
  let imported = 0;
  let duplicates = 0;
  let failed = 0;

  for (const connection of targets) {
    const branchId = String(connection.branchId);
    try {
      const result = await syncBranchBankEmails(branchId, {
        connectionId: connection.id,
        startDate,
        endDate,
        maxResults: 100,
      });
      imported += result.newAlertsCount;
      duplicates += result.duplicateCount;
      if (!result.success) failed += 1;
      results.push({
        branchId,
        connectionId: connection.id,
        email: connection.email || null,
        success: result.success,
        alertsFound: result.alertsFound,
        newAlertsCount: result.newAlertsCount,
        duplicateCount: result.duplicateCount,
        errorsCount: result.errorsCount,
        message: result.message,
      });
    } catch (error: unknown) {
      failed += 1;
      console.error('[Cron /api/gmail/bank-sync/scheduled] Branch sync failed:', branchId, (error instanceof Error ? error.message : String(error)) || error);
      results.push({
        branchId,
        connectionId: connection.id,
        email: connection.email || null,
        success: false,
        message: (error instanceof Error ? error.message : String(error)) || 'Bank email sync failed.',
      });
    }
  }

  return NextResponse.json({
    enabled: true,
    success: failed === 0,
    window: { startDate, endDate },
    connections: targets.length,
    processed: results.length,
    failed,
    imported,
    duplicates,
    results,
  });
}
