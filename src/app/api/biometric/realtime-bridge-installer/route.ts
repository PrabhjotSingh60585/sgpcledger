import { NextResponse } from 'next/server';
import { authorizeBiometricSetupRequest } from '@/lib/biometric-setup-auth';
import { REALTIME_API_BRIDGE_INSTALLER } from '@/lib/realtime-api-bridge-installer';
export const dynamic = 'force-dynamic';
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const auth = await authorizeBiometricSetupRequest(req, body.branchId);
  if (!auth.authorized) return auth.response;
  if (!auth.branchId || auth.branchId === 'ALL') return NextResponse.json({error:'Select a branch first'}, {status:400});
  return new NextResponse(REALTIME_API_BRIDGE_INSTALLER, {
    headers: {'Content-Type':'text/plain; charset=utf-8','Content-Disposition':'attachment; filename="SGPC-RealTime-API-Bridge-Setup.ps1"','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}
  });
}
