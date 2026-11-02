import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json({
    status: 'healthy',
    ok: true,
    service: 'sgpc-ledger-api',
    timestamp: new Date().toISOString(),
  });
}
