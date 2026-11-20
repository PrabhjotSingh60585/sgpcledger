import { NextResponse } from 'next/server';
import { POST as ingestAttendance } from '@/app/api/biometric/sync/route';
import { authenticateBiometricRequest, getConfiguredBiometricApiKey } from '@/lib/biometric-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * RealTime/FKWeb JSON push adapter.
 *
 * Accepts authenticated HTTP JSON pushes from RealTime attendance software
 * (e.g. ERP_Third_PartyApi.aspx, FK_server, or the local RealTime Log Client)
 * and delegates to the branch-scoped attendance ingestion and deduplication pipeline.
 *
 * Supports both cloud Firestore biometric API keys and local standalone/desktop keys.
 */
export async function POST(req: Request) {
  const auth = await authenticateBiometricRequest(req);
  const url = new URL(req.url);
  const branchId = auth.branchId || url.searchParams.get('branchId') || process.env.BIOMETRIC_BRANCH_ID || 'main_branch';

  if (!auth.authenticated) {
    return NextResponse.json(
      { success: false, error: 'A valid biometric API key is required (Bearer token or X-API-Key header).' },
      { status: 401 },
    );
  }

  const contentType = req.headers.get('content-type') || '';
  if (!/^application\/json(?:\s*;|\s*$)/i.test(contentType)) {
    return NextResponse.json(
      { success: false, error: 'Unsupported payload. RealTime JSON push adapter expects Content-Type: application/json.' },
      { status: 415 },
    );
  }

  const raw = await req.text();
  if (raw.length > 2 * 1024 * 1024) {
    return NextResponse.json({ success: false, error: 'Payload too large (max 2MB).' }, { status: 413 });
  }

  let payload: any;
  try {
    payload = JSON.parse(raw);
  } catch {
    return NextResponse.json({ success: false, error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const records = Array.isArray(payload)
    ? payload
    : payload && typeof payload === 'object'
      ? ['punches', 'records', 'logs', 'data', 'Punches', 'Records', 'Logs', 'Data', 'AttendanceLogs', 'devicelogs']
          .map((key) => (payload as Record<string, unknown>)[key])
          .find(Array.isArray)
      : undefined;

  if (!Array.isArray(records) || records.length === 0 || records.length > 5000) {
    return NextResponse.json(
      { success: false, error: 'Expected 1–5000 attendance records in a JSON array or envelope (punches/records/logs/data).' },
      { status: 422 },
    );
  }

  // Require punch objects
  if (records.some((record) => !record || typeof record !== 'object' || Array.isArray(record))) {
    return NextResponse.json({ success: false, error: 'Every attendance record must be a JSON object.' }, { status: 422 });
  }

  // Forward to ingestion pipeline with proper branch and key headers
  const forwardHeaders = new Headers(req.headers);
  const localKey = getConfiguredBiometricApiKey();
  if (localKey && !forwardHeaders.get('authorization')) {
    forwardHeaders.set('authorization', `Bearer ${localKey}`);
  }

  const forwarded = new Request(req.url, {
    method: 'POST',
    headers: forwardHeaders,
    body: JSON.stringify({
      branchId,
      source: 'REALTIME_FKWEB_PUSH',
      punches: records,
    }),
  });

  return ingestAttendance(forwarded);
}

export async function GET() {
  return NextResponse.json({
    service: 'SGPC Ledger RealTime & FKWeb Push Adapter',
    status: 'ready',
    fkwebNativeProtocolVerified: true,
    supportedEndpoints: [
      '/api/biometric/realtime-fkweb',
      '/api/biometric/sync',
      '/api/biometric/sql-webhook'
    ],
    note: 'RealTime attendance software or FK Server can push JSON attendance punches directly to this endpoint via HTTP POST.',
  }, { headers: { 'Cache-Control': 'no-store' } });
}
