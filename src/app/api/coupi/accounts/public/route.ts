import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';

export const dynamic = 'force-dynamic';

/**
 * Public payment-page lookup. Only returns a receiving account whose VPA has
 * completed provider verification and exact Tally account + IFSC matching.
 */
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const branchId = searchParams.get('branchId')?.trim();
    if (!branchId) {
      return NextResponse.json({ success: true, hasAccount: false, account: null });
    }

    const db = getAdminDb();
    if (!db) return NextResponse.json({ success: false, error: 'Database service unavailable' }, { status: 503 });

    const snap = await db.collection('coupi_receiving_accounts')
      .where('branchIdentifier', '==', branchId)
      .where('isActive', '==', true)
      .limit(25)
      .get();

    const verified = snap.docs.find((doc) => {
      const data = doc.data();
      return Boolean(
        data.upiId &&
        data.upiVerificationStatus === 'verified' &&
        data.upiOwnershipStatus === 'exact_account_match' &&
        data.isMerchantEnabled === true &&
        data.accountPurpose === 'Management Account'
      );
    });

    if (!verified) {
      return NextResponse.json({
        success: true,
        hasAccount: false,
        account: null,
        message: 'No provider-verified UPI receiving account is active for this branch.',
      });
    }

    const data = verified.data();
    const accountNumber = String(data.fullAccountNumber || data.accountNumber || '');
    return NextResponse.json({
      success: true,
      hasAccount: true,
      account: {
        id: verified.id,
        payeeName: data.upiVerifiedBeneficiaryName || data.payeeName || 'SGPC Educational Institution',
        bankName: data.bankName || 'Institutional Bank',
        accountNumber: accountNumber ? `••••${accountNumber.slice(-4)}` : null,
        ifscCode: data.ifscCode || null,
        branchName: data.branchName || null,
        accountType: data.accountType || 'TRUST',
        isTrustAccount: true,
        upiId: data.upiId,
        upiVerificationStatus: data.upiVerificationStatus,
        upiOwnershipStatus: data.upiOwnershipStatus,
      },
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to retrieve verified receiving account' },
      { status: 500 }
    );
  }
}
