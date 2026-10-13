import { NextRequest, NextResponse } from 'next/server';

/**
 * Tally Prime ODBC / XML Direct Gateway API
 * Default Tally Prime XML Server listens on HTTP Port 9000 (configurable).
 * This endpoint acts as a server-side proxy to bridge browser requests with
 * local/networked TallyPrime instances without CORS or protocol blocks.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { 
      host = '127.0.0.1', 
      port = 9000, 
      xmlPayload, 
      action = 'query' 
    } = body;

    const targetUrl = `http://${host}:${port}`;

    if (action === 'ping') {
      // Test basic connectivity to Tally Prime XML server
      // <REPORTNAME>Trial Balance</REPORTNAME> is universally supported across all Tally versions
      const pingPayload = `<ENVELOPE><HEADER><TALLYREQUEST>Export Data</TALLYREQUEST></HEADER><BODY><EXPORTDATA><REQUESTDESC><REPORTNAME>Trial Balance</REPORTNAME><STATICVARIABLES><SVEXPORTFORMAT>$$SysName:XML</SVEXPORTFORMAT></STATICVARIABLES></REQUESTDESC></EXPORTDATA></BODY></ENVELOPE>`;
      
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 6000);

      try {
        let response = null;
        try {
          response = await fetch(targetUrl, {
            method: 'POST',
            headers: {
              'Content-Type': 'text/xml;charset=utf-8',
            },
            body: pingPayload,
            signal: controller.signal,
          });
        } catch (fetchErr) {
          // If 127.0.0.1 failed, try localhost
          if (host === '127.0.0.1') {
            response = await fetch(`http://localhost:${port}`, {
              method: 'POST',
              headers: {
                'Content-Type': 'text/xml;charset=utf-8',
              },
              body: pingPayload,
              signal: controller.signal,
            });
          } else {
            throw fetchErr;
          }
        }
        clearTimeout(timeoutId);

        if (!response.ok) {
          return NextResponse.json({
            connected: false,
            error: `Tally server responded with HTTP status ${response.status}`,
          }, { status: 200 });
        }

        const text = await response.text();
        return NextResponse.json({
          connected: true,
          targetUrl,
          rawResponse: text.substring(0, 500),
          message: 'Connected to TallyPrime XML Server',
        });
      } catch (connErr: any) {
        clearTimeout(timeoutId);
        return NextResponse.json({
          connected: false,
          error: connErr.message || 'Cannot reach Tally on specified host/port',
          hint: 'Ensure TallyPrime is running with "Client/Server configuration" enabled on Port ' + port,
        }, { status: 200 });
      }
    }

    if (!xmlPayload) {
      return NextResponse.json({ error: 'xmlPayload is required for Tally transmission' }, { status: 400 });
    }

    // Direct push of Journal Vouchers / Day Book / Masters to TallyPrime
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8000);

    const tallyResponse = await fetch(targetUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/xml;charset=utf-8',
      },
      body: xmlPayload,
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    const responseText = await tallyResponse.text();

    const isSuccess = responseText.includes('<CREATED>1</CREATED>') || 
                      responseText.includes('<ALTERED>1</ALTERED>') || 
                      !responseText.includes('<LINEERROR>');

    return NextResponse.json({
      success: isSuccess,
      targetUrl,
      rawResponse: responseText,
    });
  } catch (error: any) {
    return NextResponse.json({
      success: false,
      error: error.message || 'Internal proxy error communicating with TallyPrime',
    }, { status: 500 });
  }
}
