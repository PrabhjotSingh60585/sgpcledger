import { NextRequest, NextResponse } from 'next/server';

/**
 * Tally Gateway API Route
 * Handles communication between the web application and TallyPrime / Tally ERP 9.
 * 
 * Supports:
 * - Ping / Healthcheck (GET or action=ping)
 * - Remote Relay / Proxy dispatch to local or network Tally IP:Port (POST)
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { 
      host = '127.0.0.1', 
      port = 9000, 
      xml, 
      action = 'sync' 
    } = body;

    const cleanHost = String(host || '127.0.0.1').trim().replace(/^https?:\/\//, '');
    const cleanPort = Number(port) || 9000;
    const targetUrl = `http://${cleanHost}:${cleanPort}`;

    // Standard Tally Ping XML payload to check if Tally is listening and get loaded company
    const pingPayload = `<ENVELOPE>
  <HEADER>
    <TALLYREQUEST>Export Data</TALLYREQUEST>
  </HEADER>
  <BODY>
    <EXPORTDATA>
      <REQUESTDESC>
        <REPORTNAME>List of Companies</REPORTNAME>
      </REQUESTDESC>
    </EXPORTDATA>
  </BODY>
</ENVELOPE>`;

    const payload = action === 'ping' ? pingPayload : (xml || pingPayload);

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);

    try {
      const tallyResponse = await fetch(targetUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'text/xml;charset=utf-8',
          'Content-Length': Buffer.byteLength(payload).toString(),
        },
        body: payload,
        signal: controller.signal,
      });

      clearTimeout(timeout);
      const resText = await tallyResponse.text();

      // Check for errors in Tally response XML
      const hasError = resText.includes('<STATUS>0</STATUS>') || 
                       resText.includes('<LINEERROR>') ||
                       resText.includes('RESPONSE: ERROR');

      return NextResponse.json({
        success: !hasError,
        status: tallyResponse.status,
        data: resText,
        target: `${cleanHost}:${cleanPort}`,
        message: hasError 
          ? 'Tally responded with an error. Verify your company name or chart of accounts.' 
          : 'Successfully communicated with Tally port ' + cleanPort
      });
    } catch (fetchErr: any) {
      clearTimeout(timeout);

      // In cloud-deployed environments (Railway/Vercel), server cannot reach client's 127.0.0.1.
      // This is expected and normal for cloud servers.
      const isConnectionRefused = fetchErr?.code === 'ECONNREFUSED' || 
                                  fetchErr?.message?.includes('fetch failed') ||
                                  fetchErr?.name === 'AbortError';

      return NextResponse.json({
        success: false,
        isCloudDeployment: true,
        target: `${cleanHost}:${cleanPort}`,
        error: fetchErr?.message || 'Connection failed',
        message: `Cloud server cannot reach ${cleanHost}:${cleanPort} directly (Localhost is on user's PC). Use Client Direct Sync or Download XML.`
      }, { status: 200 });
    }
  } catch (err: any) {
    return NextResponse.json({
      success: false,
      error: err?.message || 'Invalid request body'
    }, { status: 400 });
  }
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const host = searchParams.get('host') || '127.0.0.1';
  const port = searchParams.get('port') || '9000';

  return NextResponse.json({
    status: 'Tally Gateway Service Ready',
    configuredDefaultHost: host,
    configuredDefaultPort: port,
    instructions: 'Send POST with { host, port, xml, action } to relay to local/network Tally.',
    tallyPortGuide: {
      defaultPort: 9000,
      tallyPath: 'Gateway of Tally > F1: Help > Settings > Connectivity > Client/Server configuration',
      serverMode: 'TallyPrime Acting as: Both or Server',
      portSetting: 'Port: 9000'
    }
  });
}
