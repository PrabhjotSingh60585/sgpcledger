import { NextResponse } from 'next/server';
import { getAdminRequestContext, getRequestPrincipal, type AdminRequestContext } from '@/lib/api-auth';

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

/** Read-only punch retrieval is available to attendance and payroll operators,
 * while changing connector credentials remains restricted to management. */
export async function authorizeBiometricPullRequest(
  request: Request,
  requestedBranchId: string | null | undefined
): Promise<BiometricSetupAuthorization> {
  const principal = await getRequestPrincipal(request);
  if (!principal) {
    return {
      authorized: false,
      response: NextResponse.json({ success: false, error: 'Sign in again to pull biometric records.' }, { status: 401 }),
    };
  }

  const role = String(principal.role || '').toLowerCase().replace(/[\s-]+/g, '_');
  const duties = principal.profile.assignedDuties || {};
  const canReadAttendance = principal.isManagement ||
    ['hr', 'payroll_officer', 'accountant', 'accounting_officer'].includes(role) ||
    duties['canManageAttendance'] === true || duties['canReviewAttendance'] === true || duties['canViewAttendance'] === true;
  if (!canReadAttendance) {
    return {
      authorized: false,
      response: NextResponse.json({ success: false, error: 'Your account is not authorized to pull attendance records.' }, { status: 403 }),
    };
  }

  const requested = String(requestedBranchId || '').trim();
  const assigned = String(principal.profile.branchId || principal.profile.branchCode || (principal.isBranch ? principal.uid : '')).trim();
  if (!requested || requested === 'ALL' || requested === 'central') {
    return {
      authorized: false,
      response: NextResponse.json({ success: false, error: 'Select a specific branch before pulling attendance records.' }, { status: 400 }),
    };
  }
  if ((principal.isBranch || !principal.isManagement) && (!assigned || assigned !== requested)) {
    return {
      authorized: false,
      response: NextResponse.json({ success: false, error: 'You can only pull attendance for your assigned branch.' }, { status: 403 }),
    };
  }

  return { authorized: true, context: principal as any, branchId: requested };
}
