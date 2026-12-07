import { forwardDesktopGoogleRequest } from '@/lib/desktop-google-broker';
import { NextRequest, NextResponse } from 'next/server';
import { getRequestPrincipal } from '@/lib/api-auth';
import { authorizeGmailBranch } from '@/lib/gmail/gmail-api-auth';
import { runGmailSyncDiagnostics } from '@/lib/gmail/gmail-sync-diagnostics';
import type { DiagnosticDirection } from '@/lib/gmail/gmail-sync-diagnostics-core';

const KNOWN_DIRECTIONS = ['BANK', 'INWARD', 'OUTWARD'] as const;

function parseDirections(value: unknown): DiagnosticDirection[] | undefined {
  const list = Array.isArray(value) ? value : typeof value === 'string' ? value.split(',') : [];
  const directions = list
    .map((item) => String(item).trim().toUpperCase())
    .filter((item) => (KNOWN_DIRECTIONS as readonly string[]).includes(item)) as DiagnosticDirection[];
  return directions.length ? Array.from(new Set(directions)) : undefined;
}

async function diagnosticResponse(request: NextRequest, params: URLSearchParams) {
  const branchId = String(params.get('branchId') || '').trim();
  const startDate = String(params.get('startDate') || '');
  const endDate = String(params.get('endDate') || '');
  const connectionId = params.get('connectionId') || undefined;
  const maxResults = params.get('maxResults') || undefined;
  const attachmentsOnly = params.get('attachmentsOnly');

  if (!branchId) return NextResponse.json({ success: false, error: 'branchId is required.' }, { status: 400 });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate) || startDate > endDate) {
    return NextResponse.json({ success: false, error: 'A valid inclusive startDate and endDate (YYYY-MM-DD) are required.' }, { status: 400 });
  }

  const principal = await getRequestPrincipal(request);
  if (!principal) return NextResponse.json({ success: false, error: 'Authentication required.' }, { status: 401 });
  await authorizeGmailBranch(request, branchId);

  const result = await runGmailSyncDiagnostics({
    branchId,
    connectionId,
    startDate,
    endDate,
    directions: parseDirections(params.get('directions')),
    maxResults: maxResults ? Number(maxResults) : undefined,
    attachmentsOnly: attachmentsOnly === 'true' || attachmentsOnly === '1',
  });

  return NextResponse.json({ success: true, ...result });
}

function failure(error: any) {
  const message = error?.message || 'Gmail sync diagnostics failed.';
  const denied = /sign in|permission|authenticat|unauthori[sz]ed/i.test(message);
  console.error('[API /api/gmail/diagnostics] Error:', message);
  return NextResponse.json(
    { success: false, error: message },
    { status: denied ? 403 : message.includes('No connected Gmail account') ? 409 : 500 }
  );
}

export async function POST(request: NextRequest) {
  const hosted = await forwardDesktopGoogleRequest(request);
  if (hosted) return hosted;
  try {
    const body = await request.json().catch(() => ({}));
    const params = new URLSearchParams();
    if (body.branchId) params.set('branchId', String(body.branchId));
    if (body.startDate) params.set('startDate', String(body.startDate));
    if (body.endDate) params.set('endDate', String(body.endDate));
    if (body.connectionId) params.set('connectionId', String(body.connectionId));
    if (body.maxResults !== undefined) params.set('maxResults', String(body.maxResults));
    if (body.attachmentsOnly !== undefined) params.set('attachmentsOnly', String(body.attachmentsOnly === true));
    if (body.directions !== undefined) {
      params.set('directions', Array.isArray(body.directions) ? body.directions.join(',') : String(body.directions));
    }
    return await diagnosticResponse(request, params);
  } catch (error: any) {
    return failure(error);
  }
}

export async function GET(request: NextRequest) {
  const hosted = await forwardDesktopGoogleRequest(request);
  if (hosted) return hosted;
  try {
    const { searchParams } = new URL(request.url);
    return await diagnosticResponse(request, searchParams);
  } catch (error: any) {
    return failure(error);
  }
}
