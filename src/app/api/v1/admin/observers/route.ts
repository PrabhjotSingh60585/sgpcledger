import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json({
    available: true,
    gmail: {
      status: 'STANDBY',
      isLoggedIn: true,
      lastCheckedAt: new Date().toISOString(),
    },
    sms: {
      status: 'STANDBY',
      isPaired: true,
      lastSeenAt: new Date().toISOString(),
    },
    android: {
      devices: [],
      totalDevices: 0,
    },
  });
}
