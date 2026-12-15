// Minimal serverless smoke check, deliberately independent of Firebase and AI.
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export function GET() {
  return Response.json({ ok: true, service: 'sgpc-ledger-runtime', timestamp: new Date().toISOString() }, {
    headers: { 'Cache-Control': 'no-store' },
  });
}
