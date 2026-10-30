import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';

export const dynamic = 'force-dynamic';

/**
 * Handles GET /api/coupi/accounts/public
 * Returns active receiving bank account / Trust account details for fee payment portals.
 */
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const branchId = searchParams.get('branchId') || undefined;

    const db = getAdminDb();
    if (!db) {
      return NextResponse.json({ success: false, error: 'Database service unavailable' }, { status: 503 });
    }

    // 1. Fetch from coupi_receiving_accounts
    const snap = await db.collection('coupi_receiving_accounts').get();
    let activeAccount: any = null;

    if (!snap.empty) {
      const allAccounts: any[] = [];
      snap.forEach(d => {
        const account = { id: d.id, ...d.data() } as any;
        // Explicitly exclude FDR and daily-expense accounts. Preserve legacy receiving
        // accounts without a purpose classification until an administrator classifies them.
        const purpose = String(account.accountPurpose || '').toLowerCase();
        const isEligiblePurpose = purpose
          ? purpose === 'management account'
          : !['fdr', 'daily expenses'].includes(String(account.accountType || '').toLowerCase());
        if (isEligiblePurpose) allAccounts.push(account);
      });

      // Priority 1: Active account matching branch
      if (branchId) {
        activeAccount = allAccounts.find(a => a.isActive && a.branchIdentifier === branchId);
      }
      // Priority 2: Active account global
      if (!activeAccount) {
        activeAccount = allAccounts.find(a => a.isActive && (!a.branchIdentifier || a.branchIdentifier === 'GLOBAL'));
      }
      // Priority 3: Any active account
      if (!activeAccount) {
        activeAccount = allAccounts.find(a => a.isActive);
      }
      // Priority 4: First available account
      if (!activeAccount && allAccounts.length > 0) {
        activeAccount = allAccounts[0];
      }
    }

    // 2. Fallback to system_settings/upi_config if no bank account is configured
    let fallbackVpa = '';
    let fallbackName = 'SGPC Institution';
    try {
      const upiSnap = await db.collection('system_settings').doc('upi_config').get();
      if (upiSnap.exists) {
        const uData = upiSnap.data() || {};
        fallbackVpa = (branchId && uData.branches?.[branchId]?.vpa) || uData.globalVpa || '';
        fallbackName = (branchId && uData.branches?.[branchId]?.name) || uData.globalName || fallbackName;
      }
    } catch {}

    if (!activeAccount && !fallbackVpa) {
      return NextResponse.json({
        success: true,
        hasAccount: false,
        account: null,
      });
    }

    const unmaskedAcc = activeAccount?.fullAccountNumber || activeAccount?.accountNumber || null;

    return NextResponse.json({
      success: true,
      hasAccount: true,
      account: {
        id: activeAccount?.id || 'default_vpa',
        payeeName: activeAccount?.payeeName || fallbackName,
        bankName: activeAccount?.bankName || 'State Bank of India',
        accountNumber: unmaskedAcc,
        ifscCode: activeAccount?.ifscCode || null,
        branchName: activeAccount?.branchName || null,
        accountType: activeAccount?.accountType || (activeAccount?.isTrustAccount ? 'TRUST' : 'CURRENT'),
        isTrustAccount: Boolean(activeAccount?.isTrustAccount || activeAccount?.accountType === 'TRUST'),
        upiId: activeAccount?.upiId || fallbackVpa || null,
      },
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to retrieve active receiving account' },
      { status: 500 }
    );
  }
}
