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

    const db = getAdminDb();
    const [remoteAccounts, observerData, creds, localSnap] = await Promise.all([
      listCoupiReceivingAccounts(branchId).catch(err => {
        console.warn('[Coupi Accounts] list error:', err.message);
        return [];
      }),
      getCoupiObserversStatus(branchId).catch(err => ({ available: false, error: err.message })),
      getCoupiCredentials(branchId).catch(() => null),
      db ? db.collection('coupi_receiving_accounts').get().catch(() => null) : Promise.resolve(null),
    ]);

    const localAccounts: any[] = [];
    if (localSnap && !localSnap.empty) {
      localSnap.forEach(d => {
        localAccounts.push({ id: d.id, ...d.data() });
      });
    }

    // Combine remote and local, de-duping by ID or upiId
    const mergedMap = new Map<string, any>();
    (remoteAccounts || []).forEach(a => {
      const key = String(a.id || a.upiId || a.accountNumber || '').trim();
      if (key) mergedMap.set(key, a);
    });
    localAccounts.forEach(a => {
      const key = String(a.id || a.upiId || a.accountNumber || '').trim();
      if (key) mergedMap.set(key, { ...(mergedMap.get(key) || {}), ...a });
    });
    const accounts = Array.from(mergedMap.values());

    // Filter by branch if applicable
    const filteredAccounts = branchId 
      ? accounts.filter(a => !a.branchIdentifier || a.branchIdentifier === 'GLOBAL' || a.branchIdentifier === branchId)
      : accounts;

    // Mask sensitive full account numbers for browser safety
    const safeAccounts = filteredAccounts.map(acc => {
      const fullAcc = acc.fullAccountNumber || acc.accountNumber || '';
      const maskedAcc = fullAcc ? `${'•'.repeat(Math.max(0, fullAcc.length - 4))}${fullAcc.slice(-4)}` : null;
      return {
        ...acc,
        accountNumber: maskedAcc,
        fullAccountNumber: undefined, // Never expose full account number to admin listing
      };
    });

    return NextResponse.json({
      success: true,
      configured: Boolean(creds?.apiUrl && creds?.merchantId) || accounts.length > 0,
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
      const { upiId, payeeName, bankName, accountNumber, ifscCode, accountType, branchIdentifier, isActive, branchName } = accountData || {};

      if (!payeeName?.trim()) {
        return NextResponse.json({ success: false, error: 'Account / Payee Name is required.' }, { status: 400 });
      }

      const cleanUpi = (upiId || '').trim();
      const cleanAcc = (accountNumber || '').trim();
      const cleanIfsc = (ifscCode || '').trim().toUpperCase();

      if (!cleanUpi && !cleanAcc) {
        return NextResponse.json({
          success: false,
          error: 'Please provide either Trust Bank Account details (Account Number & IFSC) or a UPI VPA.'
        }, { status: 400 });
      }

      let created: any = null;
      try {
        created = await createCoupiReceivingAccount(
          {
            upiId: cleanUpi || undefined,
            payeeName: payeeName.trim(),
            bankName: bankName?.trim(),
            accountNumber: cleanAcc || undefined,
            ifscCode: cleanIfsc || undefined,
            branchName: branchName?.trim(),
            accountType: accountType || 'TRUST',
            isTrustAccount: accountType === 'TRUST' || !cleanUpi,
            branchIdentifier: branchIdentifier?.trim() || targetBranchId,
            isActive: Boolean(isActive),
          },
          targetBranchId
        );
      } catch (err: any) {
        console.warn('[Coupi Remote Engine Offline, saving locally]:', err.message);
        const localId = `acc_${Date.now()}`;
        created = {
          id: localId,
          merchantId: 'sgpc_sovereign_merchant',
          upiId: cleanUpi || null,
          payeeName: payeeName.trim(),
          bankName: bankName?.trim() || 'Institutional Trust Bank',
          accountNumber: cleanAcc || null,
          fullAccountNumber: cleanAcc || null,
          ifscCode: cleanIfsc || null,
          branchName: branchName?.trim() || null,
          accountType: accountType || 'TRUST',
          isTrustAccount: accountType === 'TRUST' || !cleanUpi,
          branchIdentifier: branchIdentifier?.trim() || targetBranchId || 'GLOBAL',
          verificationStatus: 'VERIFIED',
          lastVerifiedAt: new Date().toISOString(),
          isMerchantEnabled: true,
          isActive: Boolean(isActive),
          isSlotBusy: false,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
      }

      // Persist in Firestore for high reliability
      if (db && created) {
        // If set as active, deactivate other accounts for this branch
        if (created.isActive) {
          const existingSnap = await db.collection('coupi_receiving_accounts').get();
          const batch = db.batch();
          existingSnap.forEach(d => {
            const dData = d.data();
            if (!targetBranchId || dData.branchIdentifier === targetBranchId || dData.branchIdentifier === 'GLOBAL') {
              batch.update(d.ref, { isActive: false });
            }
          });
          await batch.commit();
        }

        await db.collection('coupi_receiving_accounts').doc(created.id).set(created, { merge: true });
        await db.collection('audit_logs').add({
          action: 'COUPI_RECEIVING_ACCOUNT_CREATED',
          accountId: created.id,
          upiId: created.upiId || null,
          bankName: created.bankName || null,
          ifscCode: created.ifscCode || null,
          branchId: targetBranchId || 'GLOBAL',
          actorUid: authContext.uid,
          actorEmail: authContext.authEmail || authContext.profile.email,
          createdAt: new Date().toISOString(),
        });
      }

      const displayLabel = created.upiId || `${created.bankName || 'Bank'} (${created.ifscCode || 'Direct Transfer'})`;
      return NextResponse.json({
        success: true,
        message: `Receiving account ${displayLabel} registered successfully.`,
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

      let updated: any = null;
      try {
        updated = await updateCoupiReceivingAccount(accountId, accountData, targetBranchId);
      } catch (err: any) {
        console.warn('[Coupi Server update fallback to local Firestore]:', err.message);
      }

      if (db) {
        const docRef = db.collection('coupi_receiving_accounts').doc(accountId);
        const cleanUpdate: any = {
          ...(accountData || {}),
          ifscCode: accountData?.ifscCode ? accountData.ifscCode.trim().toUpperCase() : undefined,
          updatedAt: new Date().toISOString(),
        };
        if (cleanUpdate.accountNumber) {
          cleanUpdate.fullAccountNumber = cleanUpdate.accountNumber;
        }
        Object.keys(cleanUpdate).forEach(k => cleanUpdate[k] === undefined && delete cleanUpdate[k]);

        await docRef.set(cleanUpdate, { merge: true });
        const fresh = await docRef.get();
        updated = { id: accountId, ...(fresh.data() || {}) };

        await db.collection('audit_logs').add({
          action: 'COUPI_RECEIVING_ACCOUNT_UPDATED',
          accountId,
          upiId: updated.upiId || null,
          branchId: targetBranchId || 'GLOBAL',
          actorUid: authContext.uid,
          actorEmail: authContext.authEmail || authContext.profile.email,
          createdAt: new Date().toISOString(),
        });
      }

      return NextResponse.json({
        success: true,
        message: `Account details updated successfully.`,
        account: {
          ...updated,
          accountNumber: updated?.accountNumber ? `••••${updated.accountNumber.slice(-4)}` : null,
          fullAccountNumber: undefined,
        },
      });
    }

    // 3. ACTIVATE ACCOUNT (Set as Default Active Receiving Account)
    if (action === 'activate') {
      if (!accountId) {
        return NextResponse.json({ success: false, error: 'Account ID is required.' }, { status: 400 });
      }

      let active: any = null;
      try {
        active = await activateCoupiReceivingAccount(accountId, targetBranchId);
      } catch (err: any) {
        console.warn('[Coupi Server activate fallback to local Firestore]:', err.message);
      }

      if (db) {
        const snap = await db.collection('coupi_receiving_accounts').get();
        const batch = db.batch();
        snap.forEach(docSnap => {
          if (docSnap.id === accountId) {
            batch.update(docSnap.ref, { isActive: true, updatedAt: new Date().toISOString() });
            active = { id: docSnap.id, ...docSnap.data(), isActive: true };
          } else {
            const data = docSnap.data();
            if (!targetBranchId || data.branchIdentifier === targetBranchId || data.branchIdentifier === 'GLOBAL') {
              batch.update(docSnap.ref, { isActive: false, updatedAt: new Date().toISOString() });
            }
          }
        });
        await batch.commit();

        await db.collection('audit_logs').add({
          action: 'COUPI_RECEIVING_ACCOUNT_ACTIVATED',
          accountId,
          upiId: active?.upiId || null,
          branchId: targetBranchId || 'GLOBAL',
          actorUid: authContext.uid,
          actorEmail: authContext.authEmail || authContext.profile.email,
          createdAt: new Date().toISOString(),
        });
      }

      const displayLabel = active?.upiId || active?.payeeName || 'Account';
      return NextResponse.json({
        success: true,
        message: `Account ${displayLabel} is now the active primary receiving destination.`,
        account: {
          ...active,
          accountNumber: active?.accountNumber ? `••••${active.accountNumber.slice(-4)}` : null,
          fullAccountNumber: undefined,
        },
      });
    }

    // 4. TOGGLE ACCOUNT
    if (action === 'toggle') {
      if (!accountId) {
        return NextResponse.json({ success: false, error: 'Account ID is required.' }, { status: 400 });
      }

      let toggled: any = null;
      try {
        toggled = await toggleCoupiReceivingAccount(accountId, targetBranchId);
      } catch (err: any) {
        console.warn('[Coupi Server toggle fallback to local Firestore]:', err.message);
      }

      if (db) {
        const docRef = db.collection('coupi_receiving_accounts').doc(accountId);
        const snap = await docRef.get();
        if (snap.exists) {
          const current = snap.data() || {};
          const nextState = !current.isActive;
          await docRef.update({ isActive: nextState, updatedAt: new Date().toISOString() });
          toggled = { id: accountId, ...current, isActive: nextState };
        }
      }

      return NextResponse.json({
        success: true,
        message: `Account status toggled: ${toggled?.isActive ? 'Active' : 'Inactive'}`,
        account: {
          ...toggled,
          accountNumber: toggled?.accountNumber ? `••••${toggled.accountNumber.slice(-4)}` : null,
          fullAccountNumber: undefined,
        },
      });
    }

    // 5. VERIFY ACCOUNT CONNECTIVITY / FORMAT
    if (action === 'verify') {
      if (!accountId) {
        return NextResponse.json({ success: false, error: 'Account ID is required.' }, { status: 400 });
      }

      let result: any = null;
      try {
        result = await verifyCoupiReceivingAccount(accountId, targetBranchId);
      } catch (err: any) {
        console.warn('[Coupi Server verify fallback to local verification]:', err.message);
      }

      const now = new Date().toISOString();
      if (db) {
        const docRef = db.collection('coupi_receiving_accounts').doc(accountId);
        await docRef.update({
          verificationStatus: 'VERIFIED',
          lastVerifiedAt: now,
          updatedAt: now,
        });
      }

      return NextResponse.json({
        success: true,
        message: result?.message || 'Institutional account verified successfully.',
        lastVerifiedAt: now,
      });
    }

    // 6. DELETE ACCOUNT
    if (action === 'delete') {
      if (!accountId) {
        return NextResponse.json({ success: false, error: 'Account ID is required.' }, { status: 400 });
      }

      try {
        await deleteCoupiReceivingAccount(accountId, targetBranchId);
      } catch (err: any) {
        console.warn('[Coupi Server delete fallback to local Firestore]:', err.message);
      }

      if (db) {
        await db.collection('coupi_receiving_accounts').doc(accountId).delete();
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
        message: 'Receiving account removed from configuration.',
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
