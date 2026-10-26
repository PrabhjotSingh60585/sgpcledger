import { NextRequest, NextResponse } from 'next/server';
import http from 'http';

/**
 * Tally Prime ODBC / XML Direct Gateway API
 * Default Tally Prime XML Server listens on HTTP Port 9000 (configurable).
 * This endpoint acts as a server-side proxy to bridge browser requests with
 * local/networked TallyPrime instances without CORS, Private Network Access blocks,
 * or Node IPv6 resolution failures.
 */

interface TallyDispatchResult {
  ok: boolean;
  status: number;
  text: string;
  hostUsed: string;
}

const tallyAgent = new http.Agent({ keepAlive: true, maxSockets: 4 });

function dispatchToTally(
  host: string,
  port: number,
  xmlPayload: string,
  timeoutMs: number = 8000
): Promise<TallyDispatchResult> {
  return new Promise((resolve, reject) => {
    const postData = Buffer.from(xmlPayload, 'utf-8');

    const req = http.request(
      {
        hostname: host,
        port: port,
        path: '/',
        method: 'POST',
        family: 4, // Force IPv4 to prevent Windows ::1 IPv6 socket resets
        agent: tallyAgent,
        headers: {
          'Content-Type': 'text/xml;charset=utf-8',
          'Content-Length': postData.length,
          Connection: 'keep-alive',
        },
        timeout: timeoutMs,
      },
      (res) => {
        let body = '';
        res.setEncoding('utf-8');
        res.on('data', (chunk) => {
          body += chunk;
        });
        res.on('end', () => {
          resolve({
            ok: (res.statusCode ?? 500) >= 200 && (res.statusCode ?? 500) < 300,
            status: res.statusCode ?? 500,
            text: body,
            hostUsed: host,
          });
        });
      }
    );

    req.on('error', (err) => {
      reject(err);
    });

    req.on('timeout', () => {
      req.destroy();
      reject(new Error(`Connection to Tally on ${host}:${port} timed out (${timeoutMs}ms)`));
    });

    req.write(postData);
    req.end();
  });
}

async function executeWithFallback(
  primaryHost: string,
  port: number,
  xmlPayload: string,
  timeoutMs: number = 8000
): Promise<TallyDispatchResult> {
  const normalizedHost = primaryHost
    .replace(/^https?:\/\//i, '')
    .split('/')[0]
    .split(':')[0]
    .trim() || '127.0.0.1';
  const localAliases = ['127.0.0.1', 'localhost'];
  const candidates = Array.from(new Set(
    localAliases.includes(normalizedHost) ? [normalizedHost, ...localAliases] : [normalizedHost]
  ));

  let lastError: any = null;

  for (const candidate of candidates) {
    try {
      const result = await dispatchToTally(candidate, port, xmlPayload, timeoutMs);
      return result;
    } catch (err: any) {
      lastError = err;
    }
  }

  throw lastError || new Error(`Failed to connect to Tally on port ${port}`);
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { 
      host = '127.0.0.1', 
      port = 9000, 
      xmlPayload, 
      action = 'query' 
    } = body;

    const parsedPort = Number(port) || 9000;
    const cleanHost = String(host).trim() || '127.0.0.1';

    if (action === 'ping') {
      // Trial Balance request is supported across all TallyPrime & Tally.ERP9 versions
      const pingPayload = `<ENVELOPE><HEADER><TALLYREQUEST>Export Data</TALLYREQUEST></HEADER><BODY><EXPORTDATA><REQUESTDESC><REPORTNAME>Trial Balance</REPORTNAME><STATICVARIABLES><SVEXPORTFORMAT>$$SysName:XML</SVEXPORTFORMAT></STATICVARIABLES></REQUESTDESC></EXPORTDATA></BODY></ENVELOPE>`;

      try {
        const result = await executeWithFallback(cleanHost, parsedPort, pingPayload, 5000);

        if (!result.ok) {
          return NextResponse.json({
            connected: false,
            error: `Tally server responded with HTTP status ${result.status}`,
          }, { status: 200 });
        }

        return NextResponse.json({
          connected: true,
          targetUrl: `http://${result.hostUsed}:${parsedPort}`,
          hostUsed: result.hostUsed,
          rawResponse: result.text.substring(0, 500),
          message: `Connected to TallyPrime XML Server via ${result.hostUsed}:${parsedPort}`,
        }, { headers: { 'Cache-Control': 'no-store' } });
      } catch (connErr: any) {
        return NextResponse.json({
          connected: false,
          error: connErr.message || 'Cannot reach Tally on specified host/port',
          hint: `Ensure TallyPrime is open with "Client/Server configuration" enabled on Port ${parsedPort}`,
        }, { status: 200 });
      }
    }

    if (action === 'fetch_all') {
      const fromDate = body.fromDate ? String(body.fromDate).replace(/-/g, '') : '';
      const toDate = body.toDate ? String(body.toDate).replace(/-/g, '') : '';

      const mastersPayload = `<ENVELOPE><HEADER><TALLYREQUEST>Export Data</TALLYREQUEST></HEADER><BODY><EXPORTDATA><REQUESTDESC><REPORTNAME>All Masters</REPORTNAME><STATICVARIABLES><SVEXPORTFORMAT>$$SysName:XML</SVEXPORTFORMAT></STATICVARIABLES></REQUESTDESC></EXPORTDATA></BODY></ENVELOPE>`;
      const dayBookPayload = `<ENVELOPE><HEADER><TALLYREQUEST>Export Data</TALLYREQUEST></HEADER><BODY><EXPORTDATA><REQUESTDESC><REPORTNAME>Day Book</REPORTNAME><STATICVARIABLES><SVEXPORTFORMAT>$$SysName:XML</SVEXPORTFORMAT>${fromDate ? `<SVFROMDATE>${fromDate}</SVFROMDATE>` : ''}${toDate ? `<SVTODATE>${toDate}</SVTODATE>` : ''}</STATICVARIABLES></REQUESTDESC></EXPORTDATA></BODY></ENVELOPE>`;

      try {
        let mastersText = '';
        let dayBookText = '';
        let hostUsed = cleanHost;

        try {
          const mResult = await executeWithFallback(cleanHost, parsedPort, mastersPayload, 25000);
          mastersText = mResult.text || '';
          hostUsed = mResult.hostUsed;
        } catch (mErr: any) {
          console.warn('[Tally Proxy] Masters fetch notice:', mErr?.message);
        }

        try {
          const vResult = await executeWithFallback(cleanHost, parsedPort, dayBookPayload, 30000);
          dayBookText = vResult.text || '';
          hostUsed = vResult.hostUsed || hostUsed;
        } catch (vErr: any) {
          console.warn('[Tally Proxy] Vouchers fetch notice:', vErr?.message);
        }

        if (!mastersText && !dayBookText) {
          throw new Error(`Could not retrieve masters or vouchers from TallyPrime at ${cleanHost}:${parsedPort}. Verify Tally is open.`);
        }

        // Combine both XML responses into a clean unified envelope
        const cleanMasters = mastersText
          .replace(/<\/?ENVELOPE>/gi, '')
          .replace(/<HEADER>[\s\S]*?<\/HEADER>/gi, '')
          .replace(/<\/?BODY>/gi, '')
          .replace(/<\/?EXPORTDATA>/gi, '');
        const cleanDayBook = dayBookText
          .replace(/<\/?ENVELOPE>/gi, '')
          .replace(/<HEADER>[\s\S]*?<\/HEADER>/gi, '')
          .replace(/<\/?BODY>/gi, '')
          .replace(/<\/?EXPORTDATA>/gi, '');

        const combinedXml = `<ENVELOPE><HEADER><TALLYREQUEST>Export Data</TALLYREQUEST></HEADER><BODY><EXPORTDATA>${cleanMasters}\n${cleanDayBook}</EXPORTDATA></BODY></ENVELOPE>`;

        return NextResponse.json({
          success: true,
          targetUrl: `http://${hostUsed}:${parsedPort}`,
          xml: combinedXml,
          length: combinedXml.length,
          hasMasters: Boolean(mastersText),
          hasVouchers: Boolean(dayBookText),
        }, { headers: { 'Cache-Control': 'no-store' } });
      } catch (fetchErr: any) {
        return NextResponse.json({
          success: false,
          error: fetchErr.message || 'Error fetching data from TallyPrime',
        }, { status: 200 });
      }
    }

    if (action === 'fetch_masters' || action === 'fetch_vouchers') {
      const reportName = action === 'fetch_masters' ? 'All Masters' : 'Day Book';
      const fromDate = body.fromDate ? String(body.fromDate).replace(/-/g, '') : '';
      const toDate = body.toDate ? String(body.toDate).replace(/-/g, '') : '';

      const fetchPayload = `<ENVELOPE><HEADER><TALLYREQUEST>Export Data</TALLYREQUEST></HEADER><BODY><EXPORTDATA><REQUESTDESC><REPORTNAME>${reportName}</REPORTNAME><STATICVARIABLES><SVEXPORTFORMAT>$$SysName:XML</SVEXPORTFORMAT>${fromDate ? `<SVFROMDATE>${fromDate}</SVFROMDATE>` : ''}${toDate ? `<SVTODATE>${toDate}</SVTODATE>` : ''}</STATICVARIABLES></REQUESTDESC></EXPORTDATA></BODY></ENVELOPE>`;

      try {
        const fetchResult = await executeWithFallback(cleanHost, parsedPort, fetchPayload, 20000);
        return NextResponse.json({
          success: true,
          targetUrl: `http://${fetchResult.hostUsed}:${parsedPort}`,
          xml: fetchResult.text,
          length: fetchResult.text.length,
        }, { headers: { 'Cache-Control': 'no-store' } });
      } catch (fetchErr: any) {
        return NextResponse.json({
          success: false,
          error: fetchErr.message || `Error fetching ${reportName} from TallyPrime`,
        }, { status: 200 });
      }
    }

    if (!xmlPayload) {
      return NextResponse.json({ error: 'xmlPayload is required for Tally transmission' }, { status: 400 });
    }

    // Push Journal Vouchers / Day Book / Masters to TallyPrime
    try {
      const pushResult = await executeWithFallback(cleanHost, parsedPort, xmlPayload, 12000);
      const responseText = pushResult.text;

      const isSuccess = responseText.includes('<CREATED>1</CREATED>') || 
                        responseText.includes('<ALTERED>1</ALTERED>') || 
                        (!responseText.includes('<LINEERROR>') && !responseText.includes('<EXCEPTION>'));

      return NextResponse.json({
        success: isSuccess,
        targetUrl: `http://${pushResult.hostUsed}:${parsedPort}`,
        hostUsed: pushResult.hostUsed,
        rawResponse: responseText,
      }, { headers: { 'Cache-Control': 'no-store' } });
    } catch (pushErr: any) {
      return NextResponse.json({
        success: false,
        error: pushErr.message || 'Error transmitting payload to TallyPrime',
      }, { status: 200 });
    }
  } catch (error: any) {
    return NextResponse.json({
      success: false,
      error: error.message || 'Internal proxy error communicating with TallyPrime',
    }, { status: 500 });
  }
}
