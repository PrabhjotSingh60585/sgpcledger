import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json({
    status: 'UP',
    service: 'coupi-pg-api',
    timestamp: new Date().toISOString(),
    healthy: true,
    version: '2.0.0',
  });
}
