import { pollNextAdmsCommand, resolveOrRegisterDevice } from '@/lib/biometric-adms';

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
 * ADMS COMMAND POLLING (GET /iclock/getrequest)
 * ---------------------------------------------------------------------------
 * Terminal periodically polls this endpoint for commands (user sync, clock sync,
 * reboot, etc.).
 * Parameters: ?SN=<SERIAL>
 * Returns: `C:<COMMAND_ID>:<COMMAND_PAYLOAD>\n` or `OK\n`
 * ---------------------------------------------------------------------------
 */
export async function GET(req: Request) {
  return new Response('ADMS disabled. Use XAMPP/MySQL or /api/biometric/sync.\n', { status: 410 });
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

    const clientIp = getClientIp(req);

    if (!sn) {
      return new Response('ERROR: Missing Device Serial Number (SN)\n', {
        status: 400,
        headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      });
    }

    // Verify allowlist status
    const resolution = await resolveOrRegisterDevice(sn, { clientIp });
    if (!resolution.isAllowed) {
      return new Response('ERROR: Device Not Authorized\n', {
        status: 403,
        headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      });
    }

    const commandResponse = await pollNextAdmsCommand(sn, clientIp);

    return new Response(commandResponse, {
      status: 200,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-cache, no-store, must-revalidate',
      },
    });
  } catch (err: any) {
    console.error('[ADMS getrequest Error]:', err);
    return new Response(`ERROR: ${err.message || 'Command polling failed'}\n`, {
      status: 503,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }
  */
}
