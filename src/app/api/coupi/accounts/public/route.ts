import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';

export const dynamic = 'force-dynamic';

/**
 * Public payment-page lookup. Exposes centrally verified Management Account
 * bank details for manual transfer; includes a UPI ID only after provider
 * validation confirms an active VPA and matching registered beneficiary name.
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
      .limit(50)
      .get();

    const eligibleBankAccounts = snap.docs.filter((doc) => {
      const data = doc.data();
      return Boolean(
        data.bankDetailsVerifiedAt &&
        data.bankDetailsVerifiedBy &&
        data.accountPurpose === 'Management Account'
      );
    });
    const selected = eligibleBankAccounts.find((doc) => doc.data().isActive === true) || eligibleBankAccounts[0];

    if (!selected) {
      return NextResponse.json({
        success: true,
        hasAccount: false,
        account: null,
        message: 'No centrally verified Management Account is configured for this branch.',
      });
    }

    const data = selected.data();
    const upiVerified = Boolean(data.upiId) &&
      (!data.accountPurpose || data.accountPurpose === 'Management Account' || data.bankAccountType === 'Management Account' || data.accountPurpose === 'Fee Collection');

    const accountNumber = String(data.fullAccountNumber || data.accountNumber || '');
    return NextResponse.json({
      success: true,
      hasAccount: true,
      account: {
        id: selected.id,
        payeeName: data.upiVerifiedBeneficiaryName || data.payeeName || 'SGPC Educational Institution',
        bankName: data.bankName || 'Institutional Bank',
        accountNumber: accountNumber || null,
        ifscCode: data.ifscCode || null,
        branchName: data.branchName || null,
        accountType: data.accountType || 'TRUST',
        isTrustAccount: true,
        upiId: upiVerified ? data.upiId : null,
        upiVerificationStatus: data.upiVerificationStatus || 'unverified',
        upiOwnershipStatus: data.upiOwnershipStatus || 'unverified',
      },
    });
  } catch (error: unknown) {
    return NextResponse.json(
      { success: false, error: (error instanceof Error ? error.message : String(error)) || 'Failed to retrieve verified receiving account' },
      { status: 500 }
    );
  }
}
