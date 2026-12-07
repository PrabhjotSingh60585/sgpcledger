import { NextResponse } from 'next/server';
import { getAdminRequestContext } from '@/lib/api-auth';
import { getAIGatewayStatus } from '@/lib/ai/gateway.server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const context = await getAdminRequestContext(request);
  if (!context) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  if (!context.isDeveloper && !context.isSuperAdmin) {
    return NextResponse.json({ error: 'Developer access is required.' }, { status: 403 });
  }

  return NextResponse.json({ success: true, ...getAIGatewayStatus() }, { headers: { 'Cache-Control': 'no-store' } });
}
