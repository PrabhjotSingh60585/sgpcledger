import { acknowledgeAdmsCommand } from '@/lib/biometric-adms';

export const dynamic = 'force-dynamic';

/**
 * ---------------------------------------------------------------------------
 * ADMS COMMAND EXECUTION RESULT / ACKNOWLEDGEMENT (POST /iclock/devicecmd)
 * ---------------------------------------------------------------------------
 * Terminal sends results of executed commands.
 * Parameters: ?SN=<SERIAL>
 * Body: `ID=<cmdId>&Return=<returnCode>&CMD=<cmdName>`
 * Returns: `OK\n`
 * ---------------------------------------------------------------------------
 */
export async function POST(req: Request) {
  try {
    const url = new URL(req.url);
    const sn = (
      url.searchParams.get('SN') ||
      url.searchParams.get('sn') ||
      url.searchParams.get('SerialNumber') ||
      ''
    ).trim();

    const rawBody = await req.text();
    const result = await acknowledgeAdmsCommand(sn, rawBody);

    console.log(
      `[ADMS Command Ack] Device ${sn}: ${result.acknowledged} acknowledged, ${result.errors} errors.`
    );

    return new Response('OK\n', {
      status: 200,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  } catch (err: any) {
    console.error('[ADMS devicecmd POST Error]:', err);
    return new Response('OK\n', {
      status: 200,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }
}
