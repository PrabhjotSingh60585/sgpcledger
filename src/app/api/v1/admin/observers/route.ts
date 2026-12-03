import { NextResponse } from 'next/server';
import { getAdminRequestContext } from '@/lib/api-auth';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const ctx = await getAdminRequestContext(req);
  if (!ctx || (!ctx.isSuperAdmin && !ctx.isAdmin && !ctx.isDeveloper)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: ctx ? 403 : 401 });
  }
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
