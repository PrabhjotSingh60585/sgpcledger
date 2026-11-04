import { NextResponse } from 'next/server';
import { getAdminRequestContext, type AdminRequestContext } from '@/lib/api-auth';

type BiometricSetupAuthorization =
  | { authorized: true; context: AdminRequestContext; branchId: string }
  | { authorized: false; response: NextResponse };

export async function authorizeBiometricSetupRequest(
  request: Request,
  requestedBranchId: string | null | undefined
): Promise<BiometricSetupAuthorization> {
  const context = await getAdminRequestContext(request);
  if (!context) {
    return {
      authorized: false,
      response: NextResponse.json({ success: false, error: 'Authentication required.' }, { status: 401 }),
    };
  }

  const requested = String(requestedBranchId || '').trim();
  const assigned = String(
    context.profile.branchId || context.profile.branchCode || (context.isBranch ? context.uid : '')
  ).trim();

  if (context.isBranch) {
    if (!assigned || (requested && requested !== assigned)) {
      return {
        authorized: false,
        response: NextResponse.json({ success: false, error: 'You can only manage biometric setup for your assigned branch.' }, { status: 403 }),
      };
    }
    return { authorized: true, context, branchId: assigned };
  }

  if (!requested || requested === 'ALL' || requested === 'central') {
    return {
      authorized: false,
      response: NextResponse.json({ success: false, error: 'Select a specific branch before managing biometric setup.' }, { status: 400 }),
    };
  }

  return { authorized: true, context, branchId: requested };
}
