import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';
import { getAdminRequestContext } from '@/lib/api-auth';

export const dynamic = 'force-dynamic';

/**
 * Internal receiving-account listing. Only provider-verified, exact-match
 * UPI destinations are eligible to be returned as live collection accounts.
 */
export async function GET(request: Request) {
  try {
    const caller = await getAdminRequestContext(request);
    if (!caller) {
      return NextResponse.json({ error: 'Authentication required.', accounts: [] }, { status: 401 });
    }
    const { searchParams } = new URL(request.url);
    const requestedBranch = searchParams.get('branchId') || request.headers.get('x-branch-id') || undefined;
    const isCentral = caller.isSuperAdmin || caller.isAdmin || Boolean(caller.isAuditor) || Boolean(caller.isHeadOffice);
    const branchId = isCentral
      ? requestedBranch
      : (caller.profile.branchId || caller.profile.branchCode || caller.uid);
    const db = getAdminDb();
    if (!db) return NextResponse.json({ accounts: [] }, { status: 503 });

    const snap = await db.collection('coupi_receiving_accounts').get();
    const accounts: any[] = [];
    snap.forEach((doc) => {
      const data = doc.data();
      const branchMatches = !branchId || data.branchIdentifier === branchId;
      const verified = data.upiVerificationStatus === 'verified' &&
        data.upiOwnershipStatus === 'name_matched' &&
        data.isMerchantEnabled === true &&
        data.isActive === true &&
        data.accountPurpose === 'Management Account' &&
        Boolean(data.upiId);
      if (!branchMatches || !verified) return;
      const fullAccountNumber = String(data.fullAccountNumber || data.accountNumber || '');
      accounts.push({
        id: doc.id,
        merchantId: data.merchantId || 'sgpc_sovereign_merchant',
        upiId: data.upiId,
        payeeName: data.upiVerifiedBeneficiaryName || data.payeeName || 'SGPC Institution',
        bankName: data.bankName || null,
        accountNumber: fullAccountNumber ? `••••${fullAccountNumber.slice(-4)}` : null,
        fullAccountNumber: undefined,
        ifscCode: data.ifscCode || null,
        branchName: data.branchName || null,
        accountType: data.accountType || 'TRUST',
        branchIdentifier: data.branchIdentifier || null,
        verificationStatus: data.upiVerificationStatus,
        ownershipStatus: data.upiOwnershipStatus,
        lastVerifiedAt: data.upiVerifiedAt || null,
        isMerchantEnabled: true,
        isActive: true,
        isSlotBusy: false,
        createdAt: data.createdAt || null,
        updatedAt: data.updatedAt || null,
      });
    });
    return NextResponse.json({ accounts });
  } catch {
    return NextResponse.json({ accounts: [] }, { status: 500 });
  }
}

/**
 * Direct registration is disabled. New VPAs must pass the authenticated
 * /api/banking/upi-ownership provider verification workflow.
 */
export async function POST() {
  return NextResponse.json({
    success: false,
    error: 'Direct UPI registration is disabled. Use the authenticated provider ownership verification workflow.',
  }, { status: 410 });
}
