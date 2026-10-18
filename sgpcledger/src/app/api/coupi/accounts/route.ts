import { NextResponse } from 'next/server';
import {
  listCoupiReceivingAccounts,
  createCoupiReceivingAccount,
  updateCoupiReceivingAccount,
  activateCoupiReceivingAccount,
  toggleCoupiReceivingAccount,
  verifyCoupiReceivingAccount,
  deleteCoupiReceivingAccount,
  getCoupiObserversStatus,
  getCoupiCredentials,
} from '@/lib/coupi-server';
import { getAdminRequestContext } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';

export const dynamic = 'force-dynamic';

/**
 * Handles GET /api/coupi/accounts
 * Lists receiving accounts and observers status for the authenticated institution.
 */
export async function GET(request: Request) {
  try {
    const authContext = await getAdminRequestContext(request);
    if (!authContext) {
      return NextResponse.json({ success: false, error: 'Unauthorized: Authentication required.' }, { status: 401 });
    }

    // Only authorized Super Admin, Admin, Executive, or Branch Manager can view receiving bank accounts
    if (!authContext.isSuperAdmin && !authContext.isAdmin && !authContext.isExecutive && !authContext.isBranch) {
      return NextResponse.json({ success: false, error: 'Forbidden: Insufficient permissions to view receiving accounts.' }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const branchId = searchParams.get('branchId') || (authContext.isBranch ? authContext.profile.branchId : undefined);

    const [accounts, observerData, creds] = await Promise.all([
      listCoupiReceivingAccounts(branchId).catch(err => {
        console.warn('[Coupi Accounts] list error:', err.message);
        return [];
      }),
      getCoupiObserversStatus(branchId).catch(err => ({ available: false, error: err.message })),
      getCoupiCredentials(branchId).catch(() => null),
    ]);

    // Mask sensitive full account numbers for browser safety
    const safeAccounts = accounts.map(acc => {
      const fullAcc = acc.fullAccountNumber || acc.accountNumber || '';
      const maskedAcc = fullAcc ? `${'•'.repeat(Math.max(0, fullAcc.length - 4))}${fullAcc.slice(-4)}` : null;
      return {
        ...acc,
        accountNumber: maskedAcc,
        fullAccountNumber: undefined, // Never expose full account number to client
      };
    });

    return NextResponse.json({
      success: true,
      configured: Boolean(creds?.apiUrl && creds?.merchantId),
      testMode: creds?.testMode ?? true,
      enabled: creds?.enabled ?? false,
      merchantId: creds?.merchantId || '',
      accounts: safeAccounts,
      observers: observerData,
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to retrieve receiving accounts' },
      { status: 500 }
    );
  }
}

/**
 * Handles POST /api/coupi/accounts
 * Operations: 'create', 'update', 'activate', 'toggle', 'verify', 'delete'
 */
export async function POST(request: Request) {
  try {
    const authContext = await getAdminRequestContext(request);
    if (!authContext) {
      return NextResponse.json({ success: false, error: 'Unauthorized: Authentication required.' }, { status: 401 });
    }

    // Only Super Admin or Finance Central Admin can mutate receiving accounts
    if (!authContext.isSuperAdmin && !authContext.isAdmin) {
      return NextResponse.json(
        { success: false, error: 'Forbidden: Managing receiving bank accounts is strictly restricted to Central Administrators.' },
        { status: 403 }
      );
    }

    const body = await request.json();
    const { action, accountId, branchId, accountData } = body;

    const targetBranchId = branchId || (authContext.isBranch ? authContext.profile.branchId : undefined);
    const db = getAdminDb();

    // 1. CREATE ACCOUNT
    if (action === 'create') {
      const { upiId, payeeName, bankName, accountNumber, ifscCode, accountType, branchIdentifier, isActive } = accountData || {};

      if (!upiId || !upiId.trim()) {
        return NextResponse.json({ success: false, error: 'UPI ID (VPA) is required.' }, { status: 400 });
      }

      const created = await createCoupiReceivingAccount(
        {
          upiId: upiId.trim(),
          payeeName: payeeName?.trim() || 'SGPC Treasury',
          bankName: bankName?.trim(),
          accountNumber: accountNumber?.trim(),
          ifscCode: ifscCode?.trim()?.toUpperCase(),
          accountType: accountType || 'CURRENT',
          branchIdentifier: branchIdentifier?.trim() || targetBranchId,
          isActive: Boolean(isActive),
        },
        targetBranchId
      );

      // Audit Trail
      if (db) {
        await db.collection('audit_logs').add({
          action: 'COUPI_RECEIVING_ACCOUNT_CREATED',
          accountId: created.id,
          upiId: created.upiId,
          bankName: created.bankName || null,
          ifscCode: created.ifscCode || null,
          branchId: targetBranchId || 'GLOBAL',
          actorUid: authContext.uid,
          actorEmail: authContext.authEmail || authContext.profile.email,
          createdAt: new Date().toISOString(),
        });
      }

      return NextResponse.json({
        success: true,
        message: `Receiving account ${created.upiId} successfully registered in COUPI Gateway.`,
        account: {
          ...created,
          accountNumber: created.accountNumber ? `••••${created.accountNumber.slice(-4)}` : null,
          fullAccountNumber: undefined,
        },
      });
    }

    // 2. UPDATE ACCOUNT
    if (action === 'update') {
      if (!accountId) {
        return NextResponse.json({ success: false, error: 'Account ID is required.' }, { status: 400 });
      }

      const updated = await updateCoupiReceivingAccount(accountId, accountData, targetBranchId);

      if (db) {
        await db.collection('audit_logs').add({
          action: 'COUPI_RECEIVING_ACCOUNT_UPDATED',
          accountId: updated.id,
          upiId: updated.upiId,
          branchId: targetBranchId || 'GLOBAL',
          actorUid: authContext.uid,
          actorEmail: authContext.authEmail || authContext.profile.email,
          createdAt: new Date().toISOString(),
        });
      }

      return NextResponse.json({
        success: true,
        message: `Account details for ${updated.upiId} updated in COUPI engine.`,
        account: {
          ...updated,
          accountNumber: updated.accountNumber ? `••••${updated.accountNumber.slice(-4)}` : null,
          fullAccountNumber: undefined,
        },
      });
    }

    // 3. ACTIVATE ACCOUNT (Set as Default Active VPA)
    if (action === 'activate') {
      if (!accountId) {
        return NextResponse.json({ success: false, error: 'Account ID is required.' }, { status: 400 });
      }

      const active = await activateCoupiReceivingAccount(accountId, targetBranchId);

      if (db) {
        await db.collection('audit_logs').add({
          action: 'COUPI_RECEIVING_ACCOUNT_ACTIVATED',
          accountId: active.id,
          upiId: active.upiId,
          branchId: targetBranchId || 'GLOBAL',
          actorUid: authContext.uid,
          actorEmail: authContext.authEmail || authContext.profile.email,
          createdAt: new Date().toISOString(),
        });
      }

      return NextResponse.json({
        success: true,
        message: `Account ${active.upiId} is now the active primary receiving destination.`,
        account: {
          ...active,
          accountNumber: active.accountNumber ? `••••${active.accountNumber.slice(-4)}` : null,
          fullAccountNumber: undefined,
        },
      });
    }

    // 4. TOGGLE ACCOUNT
    if (action === 'toggle') {
      if (!accountId) {
        return NextResponse.json({ success: false, error: 'Account ID is required.' }, { status: 400 });
      }

      const toggled = await toggleCoupiReceivingAccount(accountId, targetBranchId);
      return NextResponse.json({
        success: true,
        message: `Account status toggled: ${toggled.isActive ? 'Active' : 'Inactive'}`,
        account: {
          ...toggled,
          accountNumber: toggled.accountNumber ? `••••${toggled.accountNumber.slice(-4)}` : null,
          fullAccountNumber: undefined,
        },
      });
    }

    // 5. VERIFY ACCOUNT CONNECTIVITY
    if (action === 'verify') {
      if (!accountId) {
        return NextResponse.json({ success: false, error: 'Account ID is required.' }, { status: 400 });
      }

      const result = await verifyCoupiReceivingAccount(accountId, targetBranchId);
      return NextResponse.json({
        success: true,
        message: result.message || 'Receiving account verified with gateway.',
        lastVerifiedAt: result.lastVerifiedAt,
      });
    }

    // 6. DELETE ACCOUNT
    if (action === 'delete') {
      if (!accountId) {
        return NextResponse.json({ success: false, error: 'Account ID is required.' }, { status: 400 });
      }

      await deleteCoupiReceivingAccount(accountId, targetBranchId);

      if (db) {
        await db.collection('audit_logs').add({
          action: 'COUPI_RECEIVING_ACCOUNT_DELETED',
          accountId,
          branchId: targetBranchId || 'GLOBAL',
          actorUid: authContext.uid,
          actorEmail: authContext.authEmail || authContext.profile.email,
          createdAt: new Date().toISOString(),
        });
      }

      return NextResponse.json({
        success: true,
        message: 'Receiving account removed from gateway configuration.',
      });
    }

    return NextResponse.json({ success: false, error: `Invalid action "${action}"` }, { status: 400 });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Receiving account operation failed' },
      { status: 500 }
    );
  }
}
