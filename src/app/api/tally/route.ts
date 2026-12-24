import { NextRequest, NextResponse } from 'next/server';
import http from 'http';
import { getRequestPrincipal } from '@/lib/api-auth';
import { isTwoFactorExempt } from '@/lib/two-factor-exempt';
import { getAdminAuth } from '@/lib/firebase-admin';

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
    } catch (err: unknown) {
      lastError = err;
    }
  }

  throw lastError || new Error(`Failed to connect to Tally on port ${port}`);
}

function isAllowedTallyHost(host: string): boolean {
  const clean = host.toLowerCase().trim();
  if (clean === 'localhost' || clean === '127.0.0.1') return true;

  // Explicitly block link-local metadata, loopback aliases, multicast, and broadcast
  if (clean.startsWith('169.254.') || clean.startsWith('224.') || clean.startsWith('0.') || clean.startsWith('127.')) {
    return clean === '127.0.0.1';
  }

  // Allow standard RFC1918 private subnets for branch LAN Tally machines
  const ipMatch = clean.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipMatch) {
    const [, a, b, c, d] = ipMatch.map(Number);
    if (a > 255 || b > 255 || c > 255 || d > 255) return false;
    if (a === 10) return true; // 10.0.0.0/8
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
    if (a === 192 && b === 168) return true; // 192.168.0.0/16
  }

  return false;
}

function validateTallyXmlPayload(payload: string): { valid: boolean; reason?: string } {
  if (!payload) return { valid: true };
  if (payload.length > 10 * 1024 * 1024) {
    return { valid: false, reason: 'XML payload exceeds 10MB limit.' };
  }
  // XXE (XML External Entity Injection) protection
  if (/<!ENTITY/i.test(payload) || /<!DOCTYPE[^>]*SYSTEM/i.test(payload) || /<!DOCTYPE[^>]*PUBLIC/i.test(payload)) {
    return { valid: false, reason: 'XML external entities (XXE) and external DTDs are not permitted.' };
  }
  return { valid: true };
}

function escapeXml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function buildStaticVariablesXml(params: {
  fromDate?: string;
  toDate?: string;
  companyName?: string;
}): string {
  const parts = ['<SVEXPORTFORMAT>$$SysName:XML</SVEXPORTFORMAT>'];
  if (params.companyName && params.companyName.trim()) {
    parts.push(`<SVCURRENTCOMPANY>${escapeXml(params.companyName.trim())}</SVCURRENTCOMPANY>`);
  }
  if (params.fromDate) parts.push(`<SVFROMDATE>${escapeXml(params.fromDate)}</SVFROMDATE>`);
  if (params.toDate) parts.push(`<SVTODATE>${escapeXml(params.toDate)}</SVTODATE>`);
  return `<STATICVARIABLES>${parts.join('')}</STATICVARIABLES>`;
}

function extractXmlTagInt(xml: string, tag: string): number {
  const match = xml.match(new RegExp(`<${tag}>\\s*(\\d+)\\s*<\\/${tag}>`, 'i'));
  return match ? Number(match[1]) : 0;
}

function extractXmlTagText(xml: string, tag: string): string | undefined {
  const match = xml.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i'));
  return match ? match[1].trim() : undefined;
}

function parseTallyPushStats(xml: string) {
  const created = extractXmlTagInt(xml, 'CREATED');
  const altered = extractXmlTagInt(xml, 'ALTERED');
  const deleted = extractXmlTagInt(xml, 'DELETED');
  const errors = extractXmlTagInt(xml, 'ERRORS');
  const exceptions = extractXmlTagInt(xml, 'EXCEPTIONS');
  const lineError = extractXmlTagText(xml, 'LINEERROR');
  const exceptionText = extractXmlTagText(xml, 'EXCEPTION');
  const hasError = errors > 0 || exceptions > 0 || Boolean(lineError) || Boolean(exceptionText);
  const ok = !hasError && (created > 0 || altered > 0 || deleted > 0 || xml.includes('<STATUS>1</STATUS>'));

  return {
    ok: ok || !hasError,
    created,
    altered,
    deleted,
    errors,
    exceptions,
    lineError: lineError || exceptionText,
  };
}

export async function GET() {
  return NextResponse.json(
    {
      service: 'SGPC Ledger TallyPrime XML Gateway',
      defaultHost: '127.0.0.1',
      defaultPort: Number(process.env.TALLY_PORT || 9000),
      permittedPortRange: '9000-9050 (plus 8080, 9080)',
      supportedActions: [
        'ping',
        'list_companies',
        'fetch_all',
        'fetch_masters',
        'fetch_vouchers',
        'query',
        'push',
      ],
      supportsCompanyScoping: true,
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const principal = await getRequestPrincipal(req);
    if (!principal) return NextResponse.json({ success: false, error: 'Authentication required.' }, { status: 401 });
    if (String(principal.profile.status || 'active').toLowerCase() !== 'active') return NextResponse.json({ success: false, error: 'Your account is not active.' }, { status: 403 });
    const twoFactorExempt = isTwoFactorExempt({ uid: principal.uid, email: principal.authEmail || principal.profile.email });
    if (principal.profile.twoFactorEnabled && !twoFactorExempt) {
      const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '') || '';
      const auth = getAdminAuth();
      if (!token || !auth) return NextResponse.json({ success: false, error: 'Two-factor verification is required.' }, { status: 403 });
      const claims = await auth.verifyIdToken(token);
      const verifiedAt = Number((claims as any).twoFactorVerifiedAt || 0);
      const authTime = Number((claims as any).auth_time || 0);
      if (!verifiedAt || !authTime || verifiedAt < authTime - 5) return NextResponse.json({ success: false, error: 'Complete two-factor verification before using the Tally gateway.' }, { status: 403 });
    }
    const role = String(principal.role || '').toLowerCase();
    const allowedRoles = ['admin', 'auditor', 'executive', 'secretary_education', 'assistant_director', 'branch', 'branch_manager', 'principal'];
    if (!allowedRoles.includes(role)) return NextResponse.json({ success: false, error: 'You are not authorized to access the Tally gateway.' }, { status: 403 });
    const { host = '127.0.0.1', port = 9000, xmlPayload, action = 'query' } = body;
    const parsedPort = Number(port) || 9000;
    const cleanHost = String(host).trim() || '127.0.0.1';
    const requestedBranchId = String(body.branchId || '').trim();
    const isCentral = principal.isAdmin || principal.isExecutive || ['admin', 'auditor', 'executive', 'secretary_education', 'assistant_director'].includes(role);
    if (!isCentral && ['branch', 'branch_manager', 'principal'].includes(role)) {
      const ownBranchId = String(principal.branchId || principal.profile.branchId || principal.profile.branchCode || '').trim();
      const normalize = (s: string) => s.toLowerCase().trim();
      const isMatch = !requestedBranchId ||
        normalize(requestedBranchId) === normalize(ownBranchId) ||
        (ownBranchId === 'YoRUUJ06Y8gtoi4HhnyLHUWjY7o2' && (normalize(requestedBranchId) === 'babaajapalsingh@gmail.com' || normalize(requestedBranchId) === 'main_branch')) ||
        (requestedBranchId === 'YoRUUJ06Y8gtoi4HhnyLHUWjY7o2' && (normalize(ownBranchId) === 'babaajapalsingh@gmail.com' || normalize(ownBranchId) === 'main_branch'));
      if (ownBranchId && !isMatch) {
        return NextResponse.json({ success: false, error: 'You can only access your own branch Tally connection.' }, { status: 403 });
      }
    } else if (!requestedBranchId && !isCentral) {
      return NextResponse.json({ success: false, error: 'Select a branch before using the Tally gateway.' }, { status: 400 });
    }
    // Allow standard ports commonly used by Tally (9000 by default, 9001-9005, or custom port specified in env)
    const envPermittedPort = Number(process.env.TALLY_PORT || 0);
    const standardTallyPorts = [9000, 9001, 9002, 9003, 9004, 9005, 9080, 8080];
    const isPortAllowed = (envPermittedPort && parsedPort === envPermittedPort) || standardTallyPorts.includes(parsedPort) || (parsedPort >= 9000 && parsedPort <= 9050);
    if (!isPortAllowed) return NextResponse.json({ success: false, error: `The requested Tally port ${parsedPort} is not in the permitted range (9000-9050).` }, { status: 403 });
    if (!['ping', 'list_companies', 'fetch_all', 'fetch_masters', 'fetch_vouchers', 'query', 'push'].includes(String(action))) return NextResponse.json({ success: false, error: 'Unsupported Tally gateway action.' }, { status: 400 });
    const companyName = body.companyName ? String(body.companyName).trim() : '';

    // Phase 1 SSRF & Host Whitelist Protection
    if (!isAllowedTallyHost(cleanHost)) {
      return NextResponse.json({
        success: false,
        error: `SSRF Security Policy: Host '${cleanHost}' is not an authorized local loopback or private LAN address.`,
      }, { status: 403 });
    }

    if (parsedPort < 1024 || parsedPort > 65535) {
      return NextResponse.json({
        success: false,
        error: `Port ${parsedPort} is outside the allowable service range.`,
      }, { status: 400 });
    }

    if (xmlPayload) {
      const xmlCheck = validateTallyXmlPayload(xmlPayload);
      if (!xmlCheck.valid) {
        return NextResponse.json({ success: false, error: xmlCheck.reason }, { status: 400 });
      }
    }

    if (action === 'list_companies') {
      const companiesPayload = `<ENVELOPE><HEADER><VERSION>1</VERSION><TALLYREQUEST>Export</TALLYREQUEST><TYPE>Collection</TYPE><ID>ListOfCompanies</ID></HEADER><BODY><DESC><STATICVARIABLES><SVEXPORTFORMAT>$$SysName:XML</SVEXPORTFORMAT></STATICVARIABLES><TDL><TDLMESSAGE><COLLECTION NAME="ListOfCompanies"><TYPE>Company</TYPE><FETCH>NAME,GUID</FETCH></COLLECTION></TDLMESSAGE></TDL></DESC></BODY></ENVELOPE>`;
      try {
        const result = await executeWithFallback(cleanHost, parsedPort, companiesPayload, 6000);
        const companies: string[] = [];
        const re = /<COMPANY[^>]*NAME="([^"]+)"/gi;
        let m: RegExpExecArray | null;
        while ((m = re.exec(result.text || '')) !== null) {
          const decoded = m[1]
            .replace(/&amp;/g, '&')
            .replace(/&lt;/g, '<')
            .replace(/&gt;/g, '>')
            .replace(/&quot;/g, '"')
            .replace(/&apos;/g, "'")
            .trim();
          if (decoded && !companies.includes(decoded)) companies.push(decoded);
        }
        return NextResponse.json({
          success: result.ok,
          hostUsed: result.hostUsed,
          companies,
          rawResponse: (result.text || '').substring(0, 1000),
        }, { headers: { 'Cache-Control': 'no-store' } });
      } catch (err: unknown) {
        return NextResponse.json({
          success: false,
          companies: [],
          error: (err instanceof Error ? err.message : String(err)) || 'Unable to list loaded Tally companies.',
        }, { status: 200 });
      }
    }

    if (action === 'ping') {
      // Trial Balance request is supported across all TallyPrime & Tally.ERP9 versions
      const pingPayload = `<ENVELOPE><HEADER><TALLYREQUEST>Export Data</TALLYREQUEST></HEADER><BODY><EXPORTDATA><REQUESTDESC><REPORTNAME>Trial Balance</REPORTNAME>${buildStaticVariablesXml({ companyName })}</REQUESTDESC></EXPORTDATA></BODY></ENVELOPE>`;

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
      } catch (connErr: unknown) {
        return NextResponse.json({
          connected: false,
          error: (connErr instanceof Error ? connErr.message : String(connErr)) || 'Cannot reach Tally on specified host/port',
          hint: `Ensure TallyPrime is open with "Client/Server configuration" enabled on Port ${parsedPort}`,
        }, { status: 200 });
      }
    }

    if (action === 'fetch_all') {
      const fromDate = body.fromDate ? String(body.fromDate).replace(/-/g, '') : '';
      const toDate = body.toDate ? String(body.toDate).replace(/-/g, '') : '';

      const mastersPayload = `<ENVELOPE><HEADER><TALLYREQUEST>Export Data</TALLYREQUEST></HEADER><BODY><EXPORTDATA><REQUESTDESC><REPORTNAME>All Masters</REPORTNAME>${buildStaticVariablesXml({ companyName })}</REQUESTDESC></EXPORTDATA></BODY></ENVELOPE>`;
      const dayBookPayload = `<ENVELOPE><HEADER><TALLYREQUEST>Export Data</TALLYREQUEST></HEADER><BODY><EXPORTDATA><REQUESTDESC><REPORTNAME>Day Book</REPORTNAME>${buildStaticVariablesXml({ fromDate, toDate, companyName })}</REQUESTDESC></EXPORTDATA></BODY></ENVELOPE>`;

      try {
        let mastersText = '';
        let dayBookText = '';
        let hostUsed = cleanHost;

        try {
          const mResult = await executeWithFallback(cleanHost, parsedPort, mastersPayload, 25000);
          mastersText = mResult.text || '';
          hostUsed = mResult.hostUsed;
        } catch (mErr: unknown) {
          console.warn('[Tally Proxy] Masters fetch notice:', (mErr instanceof Error ? mErr.message : String(mErr)));
        }

        try {
          const vResult = await executeWithFallback(cleanHost, parsedPort, dayBookPayload, 30000);
          dayBookText = vResult.text || '';
          hostUsed = vResult.hostUsed || hostUsed;
        } catch (vErr: unknown) {
          console.warn('[Tally Proxy] Vouchers fetch notice:', (vErr instanceof Error ? vErr.message : String(vErr)));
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
      } catch (fetchErr: unknown) {
        return NextResponse.json({
          success: false,
          error: (fetchErr instanceof Error ? fetchErr.message : String(fetchErr)) || 'Error fetching data from TallyPrime',
        }, { status: 200 });
      }
    }

    if (action === 'fetch_masters' || action === 'fetch_vouchers') {
      const reportName = action === 'fetch_masters' ? 'All Masters' : 'Day Book';
      const fromDate = body.fromDate ? String(body.fromDate).replace(/-/g, '') : '';
      const toDate = body.toDate ? String(body.toDate).replace(/-/g, '') : '';

      const fetchPayload = `<ENVELOPE><HEADER><TALLYREQUEST>Export Data</TALLYREQUEST></HEADER><BODY><EXPORTDATA><REQUESTDESC><REPORTNAME>${reportName}</REPORTNAME>${buildStaticVariablesXml({ fromDate, toDate, companyName })}</REQUESTDESC></EXPORTDATA></BODY></ENVELOPE>`;

      try {
        const fetchResult = await executeWithFallback(cleanHost, parsedPort, fetchPayload, 20000);
        return NextResponse.json({
          success: true,
          targetUrl: `http://${fetchResult.hostUsed}:${parsedPort}`,
          xml: fetchResult.text,
          length: fetchResult.text.length,
        }, { headers: { 'Cache-Control': 'no-store' } });
      } catch (fetchErr: unknown) {
        return NextResponse.json({
          success: false,
          error: (fetchErr instanceof Error ? fetchErr.message : String(fetchErr)) || `Error fetching ${reportName} from TallyPrime`,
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

      const tallyStats = parseTallyPushStats(responseText);

      return NextResponse.json({
        success: tallyStats.ok,
        targetUrl: `http://${pushResult.hostUsed}:${parsedPort}`,
        hostUsed: pushResult.hostUsed,
        tallyStats,
        rawResponse: responseText,
      }, { headers: { 'Cache-Control': 'no-store' } });
    } catch (pushErr: unknown) {
      return NextResponse.json({
        success: false,
        error: (pushErr instanceof Error ? pushErr.message : String(pushErr)) || 'Error transmitting payload to TallyPrime',
      }, { status: 200 });
    }
  } catch (error: unknown) {
    return NextResponse.json({
      success: false,
      error: (error instanceof Error ? error.message : String(error)) || 'Internal proxy error communicating with TallyPrime',
    }, { status: 500 });
  }
}
