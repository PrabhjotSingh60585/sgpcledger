import { NextRequest, NextResponse } from 'next/server';
import { authorizeBiometricSetupRequest } from '@/lib/biometric-setup-auth';
import { refreshAttendanceMatrix } from '@/lib/attendance-scheduled-sync';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function getIstPeriod() {
  const istNow = new Date(Date.now() + 330 * 60 * 1000);
  const iso = istNow.toISOString();
  return {
    month: Number(iso.slice(5, 7)),
    year: Number(iso.slice(0, 4)),
  };
}

export async function POST(request: NextRequest) {
  let body: any = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }

  const authorization = await authorizeBiometricSetupRequest(request, body?.branchId);
  if (!authorization.authorized) return authorization.response;

  const branchId = String(authorization.branchId || body?.branchId || '').trim();
  if (!branchId || branchId === 'ALL' || branchId === 'central') {
    return NextResponse.json(
      { success: false, error: 'Select a specific branch before pulling attendance data.' },
      { status: 400 }
    );
  }

  const fallback = getIstPeriod();
  const month = Number(body?.month) || fallback.month;
  const year = Number(body?.year) || fallback.year;

  try {
    const summary = await refreshAttendanceMatrix(branchId, month, year);
    return NextResponse.json({ success: true, ...summary });
  } catch (error) {
    console.error('[Attendance Pull] Failed to refresh attendance matrix:', error);
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Could not pull attendance data.' },
      { status: 500 }
    );
  }
}
