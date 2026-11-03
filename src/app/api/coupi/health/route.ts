import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json({
    status: 'healthy',
    ok: true,
    service: 'sgpc-coupi-gateway',
    provider: 'SGPC Sovereign Trust Bank UPI Engine',
    timestamp: new Date().toISOString(),
  });
}

export async function HEAD() {
  return new Response(null, { status: 200 });
}

export async function POST() {
  return GET();
}
