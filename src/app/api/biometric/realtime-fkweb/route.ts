import { NextResponse } from 'next/server';
import { POST as ingestAttendance } from '@/app/api/biometric/sync/route';
import { authenticateBiometricRequest } from '@/lib/biometric-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * RealTime/FKWeb JSON push adapter.
 *
 * This is NOT a replacement for the proprietary FKWeb ASP.NET server.
 * It accepts authenticated HTTP JSON pushes only, and delegates to the
 * existing branch-scoped attendance ingestion and deduplication pipeline.
 * Unknown binary, form, and vendor-specific protocols fail closed.
 */
export async function POST(req: Request) {
  const auth = await authenticateBiometricRequest(req);
  if (!auth.authenticated || !auth.branchId || auth.via !== 'firestore_api_key') {
    return NextResponse.json(
      { success: false, error: 'A valid branch-bound biometric API key is required.' },
      { status: 401 },
    );
  }

  const contentType = req.headers.get('content-type') || '';
  if (!/^application\/json(?:\s*;|\s*$)/i.test(contentType)) {
    return NextResponse.json(
      { success: false, error: 'Unsupported FKWeb payload. Only documented JSON push is enabled; do not change the machine URL yet.' },
      { status: 415 },
    );
  }

  const raw = await req.text();
  if (raw.length > 1024 * 1024) {
    return NextResponse.json({ success: false, error: 'Payload too large.' }, { status: 413 });
  }

  let payload: unknown;
  try {
    payload = JSON.parse(raw);
  } catch {
    return NextResponse.json({ success: false, error: 'Invalid JSON.' }, { status: 400 });
  }

  const records = Array.isArray(payload)
    ? payload
    : payload && typeof payload === 'object'
      ? ['punches', 'records', 'logs', 'data', 'Punches', 'Records', 'Logs', 'Data']
          .map((key) => (payload as Record<string, unknown>)[key])
          .find(Array.isArray)
      : undefined;

  if (!Array.isArray(records) || records.length === 0 || records.length > 1000) {
    return NextResponse.json(
      { success: false, error: 'Expected 1–1000 attendance records in a JSON array or supported envelope.' },
      { status: 422 },
    );
  }

  // Require every record to be an object so malformed batches fail before\n  // reaching the existing ingestion pipeline.\n  if (records.some((record) => !record || typeof record !== 'object' || Array.isArray(record))) {\n    return NextResponse.json({ success: false, error: 'Every punch must be a JSON object.' }, { status: 422 });\n  }\n\n  // Do not trust a branchId supplied in the body. The existing ingestion
  // endpoint derives branch ownership from the authenticated key.
  const forwarded = new Request(req.url, {
    method: 'POST',
    headers: new Headers(req.headers),
    body: JSON.stringify({ punches: records }),
  });
  return ingestAttendance(forwarded);
}

export async function GET() {
  return NextResponse.json({
    service: 'SGPC Ledger RealTime JSON push adapter',
    status: 'ready_for_authenticated_json_test',
    fkwebNativeProtocolVerified: false,
    note: 'Existing FKWeb machine URL must remain unchanged until the vendor wire protocol is verified.',
  }, { headers: { 'Cache-Control': 'no-store' } });
}
