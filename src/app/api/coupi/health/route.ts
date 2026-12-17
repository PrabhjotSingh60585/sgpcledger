import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';
import { getCoupiCredentials } from '@/lib/coupi-server';

export const dynamic = 'force-dynamic';

/**
 * COUPI gateway health.
 *
 * This route used to answer `status: 'healthy'` without checking anything. It
 * now reports the real state of the built-in engine: database reachability,
 * configuration, verified Management Accounts and, when an external gateway URL
 * is configured, a live probe of that gateway.
 *
 * Result values:
 * - healthy   : the collection path can work.
 * - degraded  : the service answers, but a required part is missing.
 * - unreachable: the configured external gateway did not answer.
 * - disabled  : COUPI is turned off for this institution.
 */

const SELF_HOST_HINTS = [
  'localhost',
  '127.0.0.1',
  '0.0.0.0',
  'vercel.app',
  'web.app',
  'firebaseapp.com',
  'run.app',
  'apphosting.app',
  'sgpcledger',
];

function hostname(value: string): string {
  try {
    return new URL(value).hostname.toLowerCase();
  } catch {
    return '';
  }
}

function isSelfHostedUrl(value: string, requestHost: string): boolean {
  if (!value) return true;
  const host = hostname(value);
  if (!host) return true;
  if (SELF_HOST_HINTS.some((hint) => host === hint || host.includes(hint))) return true;
  const bareRequestHost = requestHost.toLowerCase().split(':')[0];
  if (bareRequestHost && (host === bareRequestHost || host.endsWith(`.${bareRequestHost}`))) return true;
  return false;
}

async function buildHealth(request: Request) {
  const checkedAt = new Date().toISOString();
  const requestHost = request.headers.get('host') || '';
  const requestUrl = request.url;

  let config;
  try {
    config = await getCoupiCredentials();
  } catch (error: unknown) {
    return NextResponse.json(
      {
        status: 'degraded',
        ok: false,
        service: 'sgpc-coupi-gateway',
        checkedAt,
        error: (error instanceof Error ? error.message : String(error)) || 'Gateway configuration could not be read.',
      },
      { status: 503 }
    );
  }

  const mode = isSelfHostedUrl(config.apiUrl, requestHost) ? 'builtin' : 'external';
  const checks: Record<string, { ok: boolean; detail: string }> = {};

  checks.enabled = config.enabled
    ? { ok: true, detail: 'COUPI is enabled for collections.' }
    : { ok: false, detail: 'COUPI is disabled for this institution or branch.' };
  checks.merchantId = config.merchantId
    ? { ok: true, detail: 'Merchant ID is configured.' }
    : { ok: false, detail: 'Merchant ID is missing.' };
  checks.webhookSecret = config.webhookSecret
    ? { ok: true, detail: 'Webhook signing secret is configured.' }
    : { ok: false, detail: 'Webhook signing secret is missing; signed bank callbacks will be rejected.' };

  const db = getAdminDb();
  checks.database = db
    ? { ok: true, detail: 'Admin database client is available.' }
    : { ok: false, detail: 'Admin database client is not available; sessions and receipts cannot be saved.' };

  let verifiedAccounts = 0;
  let activeVerifiedAccounts = 0;
  if (db) {
    try {
      const snap = await db.collection('coupi_receiving_accounts').limit(200).get();
      snap.docs.forEach((doc) => {
        const data: any = doc.data() || {};
        const verified = Boolean(data.bankDetailsVerifiedAt && data.bankDetailsVerifiedBy);
        if (verified) verifiedAccounts += 1;
        if (verified && data.isActive === true) activeVerifiedAccounts += 1;
      });
      checks.verifiedAccounts = activeVerifiedAccounts > 0
        ? { ok: true, detail: `${activeVerifiedAccounts} active verified Management Account(s) available.` }
        : { ok: false, detail: 'No active verified Management Account. Fee collection is blocked until one is verified.' };
    } catch (error: unknown) {
      checks.database = { ok: false, detail: (error instanceof Error ? error.message : String(error)) || 'Database probe failed.' };
    }
  }

  if (mode === 'external') {
    const startedAt = Date.now();
    try {
      const probe = await fetch(`${config.apiUrl}/api/v1/health`, {
        headers: { 'x-merchant-id': config.merchantId },
        signal: AbortSignal.timeout(4000),
        cache: 'no-store',
      });
      checks.externalGateway = probe.ok
        ? { ok: true, detail: `External gateway answered HTTP ${probe.status} in ${Date.now() - startedAt} ms.` }
        : { ok: false, detail: `External gateway answered HTTP ${probe.status}.` };
    } catch (error: unknown) {
      checks.externalGateway = {
        ok: false,
        detail: (error as { name?: string; message?: string })?.name === 'TimeoutError'
          ? 'External gateway did not answer within 4 seconds.'
          : `External gateway unreachable: ${(error as { name?: string; message?: string })?.message || 'network error'}`,
      };
    }
  } else {
    checks.builtinEngine = {
      ok: Boolean(db),
      detail: 'Built-in SGPC Trust Bank and UTR matching engine is used because no external gateway URL is configured.',
    };
  }

  const externalFailed = checks.externalGateway && !checks.externalGateway.ok;
  const requiredFailed = !checks.enabled.ok || !checks.database.ok || !checks.verifiedAccounts?.ok;
  const status = externalFailed
    ? 'unreachable'
    : !config.enabled
      ? 'disabled'
      : requiredFailed
        ? 'degraded'
        : 'healthy';

  return NextResponse.json(
    {
      status,
      ok: status === 'healthy',
      service: 'sgpc-coupi-gateway',
      mode,
      provider: mode === 'builtin' ? 'Built-in SGPC Trust Bank UPI Engine' : config.apiUrl,
      testMode: config.testMode,
      checkedAt,
      requestUrl,
      checks,
      receivingAccounts: { verified: verifiedAccounts, activeVerified: activeVerifiedAccounts },
      timestamp: checkedAt,
    },
    { status: 200 }
  );
}

export async function GET(request: Request) {
  return buildHealth(request);
}

export async function POST(request: Request) {
  return buildHealth(request);
}

/** Liveness only: uptime monitors use HEAD and do not wait for probe results. */
export async function HEAD() {
  return new Response(null, { status: 200 });
}
