import { NextResponse } from 'next/server';
import {
  buildAdmsHandshakeResponse,
  ingestAdmsPunches,
  parseAdmsAttLog,
  resolveOrRegisterDevice,
} from '@/lib/biometric-adms';

export const dynamic = 'force-dynamic';

function getClientIp(req: Request): string {
  return (
    req.headers.get('x-forwarded-for')?.split(',')[0].trim() ||
    req.headers.get('x-real-ip') ||
    '127.0.0.1'
  );
}

/**
 * ---------------------------------------------------------------------------
 * ADMS HANDSHAKE & CONFIGURATION (GET /iclock/cdata)
 * ---------------------------------------------------------------------------
 * Terminal connects on boot or heartbeat to negotiate protocol settings.
 * Parameters: ?SN=<SERIAL>&options=all&PushVersion=...&Language=83
 * ---------------------------------------------------------------------------
 */
export async function GET(req: Request) {
  return new NextResponse('ADMS disabled. Realtime biometric machines use Native FK Server Protocol (Default.aspx on port 34567) or Realtime Log Client (MySQL port 3306).\n', { status: 410 });
  /* legacy ADMS handler retained below for source compatibility */
  /*
  try {
    const url = new URL(req.url);
    const sn = (
      url.searchParams.get('SN') ||
      url.searchParams.get('sn') ||
      url.searchParams.get('SerialNumber') ||
      ''
    ).trim();

    const options = url.searchParams.get('options') || '';
    const pushVersion = url.searchParams.get('PushVersion') || url.searchParams.get('pushversion') || '';
    const language = url.searchParams.get('Language') || '';
    const clientIp = getClientIp(req);

    if (!sn) {
      return new Response('ERROR: Missing Device Serial Number (SN)\n', {
        status: 400,
        headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      });
    }

    // Resolve or auto-register device in Firestore
    const resolution = await resolveOrRegisterDevice(sn, {
      clientIp,
      pushVersion,
      model: 'ZKTeco 315F+ / eSSL',
    });

    if (!resolution.isAllowed) {
      console.warn(`[ADMS Gateway] Rejected unapproved device: ${sn} (IP: ${clientIp})`);
      return new Response('ERROR: Device Not Authorized\n', {
        status: 403,
        headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      });
    }

    const responseBody = buildAdmsHandshakeResponse({
      serialNumber: sn,
      options,
      pushVersion,
      language,
      clientIp,
    });

    return new Response(responseBody, {
      status: 200,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-cache, no-store, must-revalidate',
      },
    });
  } catch (err: any) {
    console.error('[ADMS cdata GET Error]:', err);
    return new Response(`ERROR: ${err.message || 'Internal Server Error'}\n`, {
      status: 500,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }
  */
}

/**
 * ---------------------------------------------------------------------------
 * ADMS PUNCH INGESTION (POST /iclock/cdata)
 * ---------------------------------------------------------------------------
 * Terminal pushes real-time or batch attendance punches in plain text.
 * Parameters: ?SN=<SERIAL>&table=ATTLOG&Stamp=...
 * Body: tab-separated or whitespace-separated lines: PIN \t TIME \t STATUS \t VERIFY
 * ---------------------------------------------------------------------------
 */
export async function POST(req: Request) {
  return new NextResponse('ADMS disabled. Realtime biometric machines use Native FK Server Protocol (Default.aspx on port 34567) or Realtime Log Client (MySQL port 3306).\n', { status: 410 });
  /* legacy ADMS handler retained below for source compatibility */
  /*
  try {
    const url = new URL(req.url);
    const sn = (
      url.searchParams.get('SN') ||
      url.searchParams.get('sn') ||
      url.searchParams.get('SerialNumber') ||
      ''
    ).trim();

    const table = (url.searchParams.get('table') || url.searchParams.get('Table') || 'ATTLOG').toUpperCase();
    const clientIp = getClientIp(req);

    if (!sn) {
      return new Response('ERROR: Missing Device Serial Number (SN)\n', {
        status: 400,
        headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      });
    }

    const resolution = await resolveOrRegisterDevice(sn, { clientIp });
    if (!resolution.isAllowed) {
      console.warn(`[ADMS Gateway] Ingest blocked for unapproved device: ${sn}`);
      return new Response('ERROR: Device Not Authorized\n', {
        status: 403,
        headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      });
    }

    const rawBody = await req.text();

    if (table === 'ATTLOG' || !table || table.includes('ATT')) {
      const punches = parseAdmsAttLog(rawBody);
      const result = await ingestAdmsPunches(sn, punches, resolution.branchId, clientIp);

      console.log(
        `[ADMS ATTLOG Ingest] Device ${sn} (Branch: ${resolution.branchId}): ${punches.length} received, ${result.saved} saved, ${result.duplicates} duplicates.`
      );

      // ZKTeco protocol responds with "OK: <count>\n" or "OK\n"
      return new Response(`OK: ${result.saved}\n`, {
        status: 200,
        headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      });
    }

    // OPERLOG / OPERLOG / INFO log handling
    return new Response('OK\n', {
      status: 200,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  } catch (err: any) {
    console.error('[ADMS cdata POST Error]:', err);
    return new Response(`ERROR: ${err.message || 'Internal Server Error'}\n`, {
      status: 500,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }
  */
}
