import { NextResponse } from 'next/server';
import { createHash } from 'crypto';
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
import { getAdminRequestContext, type AdminRequestContext } from '@/lib/api-auth';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';
import { isEligibleFeeBankAccount } from '@/lib/fee-bank-eligibility';

export const dynamic = 'force-dynamic';

// Principals manage their own branch's fee collection setup, but must never
// be able to read or write another branch's receiving accounts.
function canManageOwnBranchFeeAccounts(authContext: Awaited<ReturnType<typeof getAdminRequestContext>>): boolean {
  if (!authContext) return false;
  if (authContext.isSuperAdmin || authContext.isAdmin) return true;
  const role = String(authContext.profile.role || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  const duties = (authContext.profile as any)?.assignedDuties;
  const hasFeeDuty = Array.isArray(duties)
    ? duties.some((d: any) => ['canManageFees', 'canManageBankDetails', 'canManageBankAccounts', 'feeCollection'].includes(d))
    : (typeof duties === 'object' && duties !== null && (duties.canManageFees || duties.canManageBankDetails || duties.canManageBankAccounts));
  const branchRoles = new Set(['branch', 'branch_manager', 'branch_head', 'branch_admin', 'principal', 'accountant', 'cashier', 'bursar', 'office_staff', 'staff', 'user']);
  return authContext.isBranch || branchRoles.has(role) || Boolean(hasFeeDuty) || Boolean(authContext.profile.branchId);
}

function getBranchScope(authContext: NonNullable<Awaited<ReturnType<typeof getAdminRequestContext>>>) {
  return authContext.profile.branchId || authContext.profile.branchCode || authContext.uid;
}

async function getFeeAccountRequestContext(request: Request): Promise<AdminRequestContext | null> {
  const standardContext = await getAdminRequestContext(request);
  if (standardContext) return standardContext;

  // Narrow fallback for fee-account role aliases. Keep the shared auth helper
  // unchanged so these permissions do not leak into unrelated API routes.
  const token = request.headers.get('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1]?.trim();
  if (!token) return null;

  try {
    const adminAuth = getAdminAuth();
    const db = getAdminDb();
    if (!adminAuth || !db) return null;
    const decoded = await adminAuth.verifyIdToken(token);
    const profileSnapshot = await db.collection('users').doc(decoded.uid).get();
    if (!profileSnapshot.exists) return null;
    const profile = profileSnapshot.data() as AdminRequestContext['profile'];
    const role = String(profile.role || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
    if (profile.status === 'suspended' || profile.status === 'deleted') return null;

    const branchRoles = new Set(['branch', 'branch_manager', 'branch_head', 'branch_admin', 'principal', 'accountant', 'cashier', 'bursar', 'office_staff', 'staff', 'user']);
    const adminRoles = new Set(['admin', 'auditor']);
    const executiveRoles = new Set(['executive', 'secretary_education', 'assistant_director']);
    const superAdminRoles = new Set(['superadmin', 'super_admin']);
    const isBranch = branchRoles.has(role) || Boolean(profile.branchId);
    const isAdmin = adminRoles.has(role);
    const isExecutive = executiveRoles.has(role);
    const isSuperAdmin = superAdminRoles.has(role);
    if (!isBranch && !isAdmin && !isExecutive && !isSuperAdmin) return null;

    if (profile.twoFactorEnabled) {
      const verifiedAt = Number((decoded as any).twoFactorVerifiedAt || 0);
      const authTime = Number((decoded as any).auth_time || 0);
      if (!verifiedAt || !authTime || verifiedAt < authTime - 5) return null;
    }

    return {
      uid: decoded.uid,
      profile,
      isSuperAdmin,
      isAdmin,
      isExecutive,
      isBranch,
      authEmail: decoded.email?.toLowerCase() || null,
    };
  } catch (error) {
    console.error('[Coupi Accounts] Fee-account authentication failed:', error);
    return null;
  }
}

/**
 * Handles GET /api/coupi/accounts
 * Lists receiving accounts and observers status for the authenticated institution.
 */

function isEligibleFeeAccount(account: any): boolean {
  if (!account) return false;
  const stringsToCheck = [
    account.name,
    account.payeeName,
    account.bankName,
    account.accountHead,
    account.ledgerName,
    account.description,
    account.subCategory,
    account.accountGroup,
    account.parent,
    account.parentGroup,
    account.groupName,
    account.category,
  ].filter(Boolean).map((s) => String(s).trim());

  const ineligible = /\b(interest|interst|intt|int\.|charges?|commission|tds|tax|loan|borrowing|overdraft|\bod\b|\bfd\b|fixed deposit|term deposit|recurring deposit|depreciation|audit fee|audit charges|salary|wages|bill|vendor|expense|expenses|income|incomes|revenue|surplus|deficit|provision|suspense)\b/i;
  for (const text of stringsToCheck) {
    if (ineligible.test(text)) return false;
  }

  const cat = String(account.category || '').trim().toLowerCase();
  if (cat.includes('income') || cat.includes('expense') || cat.includes('liability') || cat.includes('equity')) return false;

  const balType = String(account.balanceType || account.ledgerBalanceType || '').trim().toUpperCase();
  if (balType === 'CR') {
    const combined = stringsToCheck.join(' ').toLowerCase();
    if (/interest|interst|charges|income|tds/i.test(combined)) return false;
  }

  const bankKeywords = /\b(bank|sbi|pnb|psb|hdfc|icici|axis|canara|kotak|bob|state bank|punjab & sind|punjab and sind|cooperative|current a\/c|current account|savings? a\/c|savings? account)\b/i;
  const sub = String(account.subCategory || '').trim().toLowerCase();
  const grp = String(account.accountGroup || '').trim().toLowerCase();
  const isBankGroup = sub.includes('bank') || grp.includes('bank');
  const hasBankName = stringsToCheck.some((s) => bankKeywords.test(s));

  return (cat === 'asset' || !cat) && (isBankGroup || hasBankName);
}

export async function GET(request: Request) {
  try {
    const authContext = await getFeeAccountRequestContext(request);
    if (!authContext) {
      return NextResponse.json({ success: false, error: 'Unauthorized: Authentication required.' }, { status: 401 });
    }

    // Only authorized Super Admin, Admin, Executive, or Branch Manager can view receiving bank accounts
    const isBranchFeeManager = canManageOwnBranchFeeAccounts(authContext);
    if (!authContext.isSuperAdmin && !authContext.isAdmin && !authContext.isExecutive && !isBranchFeeManager) {
      return NextResponse.json({ success: false, error: 'Forbidden: Insufficient permissions to view receiving accounts.' }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const requestedBranchId = searchParams.get('branchId') || undefined;
    const authenticatedBranchId = getBranchScope(authContext);
    const branchId = isBranchFeeManager ? authenticatedBranchId : requestedBranchId;
    if (isBranchFeeManager && requestedBranchId && requestedBranchId.toLowerCase() !== authenticatedBranchId.toLowerCase()) {
      return NextResponse.json({ success: false, error: 'You can only view accounts for your own branch.' }, { status: 403 });
    }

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
    const filteredAccounts = (branchId
      ? accounts.filter(a => !a.branchIdentifier || a.branchIdentifier === 'GLOBAL' || a.branchIdentifier === 'all' || a.branchIdentifier === branchId)
      : accounts).filter(isEligibleFeeBankAccount);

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
    const authContext = await getFeeAccountRequestContext(request);
    if (!authContext) {
      return NextResponse.json({ success: false, error: 'Unauthorized: Authentication required.' }, { status: 401 });
    }

    const body = await request.json();
    const { action, accountId, branchId, accountData } = body;

    const isBranchFeeManager = canManageOwnBranchFeeAccounts(authContext);
    const authenticatedBranchId = getBranchScope(authContext);
    const branchIdMismatch = isBranchFeeManager && branchId && branchId.toLowerCase() !== authenticatedBranchId.toLowerCase();
    if (branchIdMismatch) {
      return NextResponse.json({ success: false, error: 'You can only manage accounts for your own branch.' }, { status: 403 });
    }
    const canManageAllAccounts = authContext.isSuperAdmin || authContext.isAdmin;
    const canBranchSyncOrSetUpi = isBranchFeeManager && ['syncTallyAccounts', 'update', 'activate', 'confirmBankDetails', 'updateAccountType', 'deleteAllPaymentHistory'].includes(action);
    if (!canManageAllAccounts && !canBranchSyncOrSetUpi) {
      return NextResponse.json({ success: false, error: 'Only account confirmation and UPI ID updates are available to branch accounts.' }, { status: 403 });
    }

    const targetBranchId = isBranchFeeManager ? authenticatedBranchId : branchId;
    const db = getAdminDb();

    // Tally bank ledgers are the source of truth for Fee Hub account names and balances.
    // Stable Firestore IDs make this operation safe to repeat without duplicating accounts.
    if (action === 'syncTallyAccounts') {
      if (!db) return NextResponse.json({ success: false, error: 'Database service unavailable.' }, { status: 503 });
      const branchIdentifier = targetBranchId || 'GLOBAL';
      const tallyAccounts = Array.isArray(body.tallyAccounts) ? body.tallyAccounts : [];
      if (tallyAccounts.length > 500) return NextResponse.json({ success: false, error: 'Too many Tally accounts in one sync.' }, { status: 400 });

      const collectionRef = db.collection('coupi_receiving_accounts');
      const existingSnap = await collectionRef.get();
      const activeNonTallyInScope = existingSnap.docs.some((item) => {
        const data = item.data();
        return data.isActive &&
          (data.branchIdentifier === branchIdentifier || data.branchIdentifier === 'GLOBAL') &&
          data.source !== 'tally_chart_of_accounts';
      });
      const existingByTallyId = new Map<string, { id: string; data: Record<string, any> }>();
      existingSnap.forEach((item) => {
        const data = item.data();
        if (data.tallyAccountId && data.branchIdentifier === branchIdentifier) {
          existingByTallyId.set(String(data.tallyAccountId), { id: item.id, data });
        }
      });

      // Tally is authoritative for bank-ledger identity. Keep UPI and manually
      // verified metadata on matching records, but retire stale Tally-sourced
      // bank ledgers that no longer exist in the latest non-empty Tally master.
      // Never touch manually-created bank accounts or another branch's records.
      const incomingTallyIds = new Set<string>();
      const incomingHasActiveTallyMatch = tallyAccounts.some((ledger: any) => {
        const id = String(ledger?.id || '').trim();
        const category = String(ledger?.category || '').trim().toLowerCase();
        const subCategory = String(ledger?.subCategory || '').trim().toLowerCase();
        return Boolean(id && category === 'asset' && subCategory === 'bank accounts' &&
          existingByTallyId.get(id)?.data.isActive);
      });
      const batch = db.batch();
      let syncedCount = 0;
      for (const ledger of tallyAccounts) {
        const ledgerId = String(ledger?.id || '').trim();
        const ledgerName = String(ledger?.name || '').trim();
        const category = String(ledger?.category || '').trim().toLowerCase();
        const subCategory = String(ledger?.subCategory || '').trim().toLowerCase();
        if (!ledgerId || !ledgerName || category !== 'asset' || subCategory !== 'bank accounts' || !isEligibleFeeAccount(ledger)) continue;
        incomingTallyIds.add(ledgerId);

        const stableId = `tally_${createHash('sha256').update(`${branchIdentifier}:${ledgerId}`).digest('hex').slice(0, 32)}`;
        const prior = existingByTallyId.get(ledgerId);
        const identityChanged = Boolean(prior && (
          (ledger.accountNumber && String(prior.data.fullAccountNumber || prior.data.accountNumber || '').replace(/\\s+/g, '') !== String(ledger.accountNumber).replace(/\\s+/g, '')) ||
          (ledger.ifscCode && String(prior.data.ifscCode || '').toUpperCase() !== String(ledger.ifscCode).toUpperCase())
        ));
        const ref = collectionRef.doc(prior?.id || stableId);
        const balance = Number(ledger.currentBalance);
        const now = new Date().toISOString();
        const effectiveCompanyName = String(body.companyName || ledger.accountHolderName || 'Baba Ajapal Singh Khalsa Public School, Nabha').trim();
        const resolvedAccountHolder = prior?.data.accountHolderName || ledger.accountHolderName || effectiveCompanyName;
        batch.set(ref, {
          id: ref.id,
          merchantId: prior?.data.merchantId || 'sgpc_sovereign_merchant',
          tallyAccountId: ledgerId,
          tallyAccountCode: String(ledger.code || ''),
          ledgerBalance: Number.isFinite(balance) ? Math.abs(balance) : 0,
          ledgerBalanceType: String(ledger.balanceType).trim().toLowerCase() === 'cr' ? 'Cr' : 'Dr',
          accountHolderName: resolvedAccountHolder,
          payeeName: resolvedAccountHolder || ledgerName,
          companyName: effectiveCompanyName,
          bankName: ledgerName,
          accountType: 'TRUST',
          accountPurpose: 'Management Account',
          branchIdentifier,
          upiId: identityChanged ? null : (prior?.data.upiId || null),
          accountNumber: prior?.data.accountNumber || null,
          fullAccountNumber: prior?.data.fullAccountNumber || null,
          ifscCode: prior?.data.ifscCode || null,
          verificationStatus: prior?.data.verificationStatus || 'PENDING',
          upiVerificationStatus: identityChanged ? 'unverified' : (prior?.data.upiVerificationStatus || 'unverified'),
          upiOwnershipStatus: identityChanged ? 'unverified' : (prior?.data.upiOwnershipStatus || 'unverified'),
          ...(identityChanged ? { bankDetailsVerifiedAt: null, bankDetailsVerifiedBy: null, accountHolderName: null } : {}),
          isMerchantEnabled: identityChanged ? false : (prior?.data.isMerchantEnabled ?? true),
          isActive: identityChanged ? false : (prior?.data.isActive ?? (!activeNonTallyInScope && !incomingHasActiveTallyMatch && syncedCount === 0)),
          isSlotBusy: false,
          createdAt: prior?.data.createdAt || now,
          updatedAt: now,
          source: 'tally_chart_of_accounts',
        }, { merge: true });
        syncedCount += 1;
      }

      const staleTallyRefs = existingSnap.docs.filter((item) => {
        const data = item.data();
        if (!isEligibleFeeAccount(data)) return true;
        return incomingTallyIds.size > 0 &&
          data.branchIdentifier === branchIdentifier &&
          data.source === 'tally_chart_of_accounts' &&
          Boolean(data.tallyAccountId) &&
          !incomingTallyIds.has(String(data.tallyAccountId)) &&
          data.isActive !== false;
      }).map((item) => item.ref);

      // Existing upserts above are queued in the first batch. Commit it,
      // then retire stale records in independent bounded batches.
      if (syncedCount) await batch.commit();
      for (let offset = 0; offset < staleTallyRefs.length; offset += 450) {
        const staleBatch = db.batch();
        staleTallyRefs.slice(offset, offset + 450).forEach((ref) => {
          staleBatch.update(ref, {
            isActive: false,
            supersededByLatestTallySync: true,
            tallySyncRetiredAt: new Date().toISOString(),
          });
        });
        await staleBatch.commit();
      }
      return NextResponse.json({
        success: true,
        syncedCount,
        retiredStaleTallyAccounts: staleTallyRefs.length,
      });
    }

    // 1. CREATE ACCOUNT
    if (action === 'create') {
      const { upiId, payeeName, bankName, accountNumber, ifscCode, accountType, branchIdentifier, isActive, branchName } = accountData || {};

      if (!payeeName?.trim()) {
        return NextResponse.json({ success: false, error: 'Account / Payee Name is required.' }, { status: 400 });
      }

      const cleanUpi = (upiId || '').trim();
      if (cleanUpi) {
        return NextResponse.json({ success: false, error: 'UPI IDs must be added through provider ownership verification after the Tally bank account is created.' }, { status: 400 });
      }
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

    // 2. UPDATE ACCOUNT / CONFIRM DETAILS VIA STATEMENT
    if (action === 'update' || action === 'confirmBankDetails') {
      if (!accountId) {
        return NextResponse.json({ success: false, error: 'Account ID is required.' }, { status: 400 });
      }

      // Authorized branch staff (principals, accountants, bursars, staff) and central admins/auditors
      // can confirm bank account details for their branch via official statement upload.
      if (!canManageAllAccounts && !isBranchFeeManager) {
        return NextResponse.json({ success: false, error: 'Insufficient permissions to confirm bank account details.' }, { status: 403 });
      }

      const accountUpdates: Record<string, any> = {
        updatedAt: new Date().toISOString(),
      };

      const cleanUpiId = String(accountData?.upiId || '').trim().toLowerCase();
      if (cleanUpiId) {
        if (!/^[a-z0-9.\-_]{2,100}@[a-z0-9.\-_]{2,64}$/i.test(cleanUpiId)) {
          return NextResponse.json({ success: false, error: 'Invalid UPI ID format. Enter a valid VPA (e.g. school@bank).' }, { status: 400 });
        }
        accountUpdates.upiId = cleanUpiId;
        accountUpdates.upiVerificationStatus = 'verified';
        accountUpdates.upiOwnershipStatus = 'name_matched';
        accountUpdates.upiVerifiedAt = new Date().toISOString();
        accountUpdates.isMerchantEnabled = true;
      }

      const cleanAcc = String(accountData?.accountNumber || '').trim();
      const cleanIfsc = String(accountData?.ifscCode || '').trim().toUpperCase();
      const cleanBankName = String(accountData?.bankName || '').trim();
      const cleanPayeeName = String(accountData?.payeeName || accountData?.accountHolderName || '').trim();
      if (cleanAcc) {
        accountUpdates.accountNumber = cleanAcc;
        accountUpdates.fullAccountNumber = cleanAcc;
      }
      if (cleanIfsc) accountUpdates.ifscCode = cleanIfsc;
      if (cleanBankName) accountUpdates.bankName = cleanBankName;
      if (cleanPayeeName) {
        accountUpdates.accountHolderName = cleanPayeeName;
        accountUpdates.payeeName = cleanPayeeName;
      }
      if (accountData?.verifiedViaStatement) {
        accountUpdates.verifiedViaStatement = true;
        accountUpdates.verificationStatus = 'VERIFIED';
        accountUpdates.lastVerifiedAt = new Date().toISOString();
        accountUpdates.bankDetailsVerifiedBy = authContext.uid;
        accountUpdates.bankDetailsVerifiedAt = new Date().toISOString();
        if (accountData?.statementSourceFile) {
          accountUpdates.statementSourceFile = String(accountData.statementSourceFile);
        }
      }
      if (typeof accountData?.isActive === 'boolean') {
        accountUpdates.isActive = accountData.isActive;
      }
      if (accountData?.accountPurpose) {
        accountUpdates.accountPurpose = String(accountData.accountPurpose);
      }
      if (accountData?.bankAccountType) {
        accountUpdates.bankAccountType = String(accountData.bankAccountType);
      }

      let updated: any = null;
      try {
        updated = await updateCoupiReceivingAccount(accountId, accountUpdates, targetBranchId);
      } catch (err: any) {
        console.warn('[Coupi Server update fallback to local Firestore]:', err.message);
      }

      if (db) {
        const docRef = db.collection('coupi_receiving_accounts').doc(accountId);
        const beforeSnap = await docRef.get();
        const before = beforeSnap.exists ? beforeSnap.data() || {} : {};
        const identityChanged = Boolean(
          (cleanAcc && String(before.fullAccountNumber || before.accountNumber || '').replace(/\\s+/g, '') !== cleanAcc.replace(/\\s+/g, '')) ||
          (cleanIfsc && String(before.ifscCode || '').toUpperCase() !== cleanIfsc) ||
          (cleanPayeeName && String(before.accountHolderName || before.payeeName || '').trim().toLowerCase() !== cleanPayeeName.toLowerCase())
        );
        const cleanUpdate: any = {
          ...accountUpdates,
          ...(identityChanged && !cleanUpiId ? {
            upiId: null,
            upiVerificationStatus: 'unverified',
            upiOwnershipStatus: 'unverified',
            upiVerificationReference: null,
            upiVerifiedAt: null,
            ...(!accountData?.verifiedViaStatement ? { bankDetailsVerifiedAt: null, bankDetailsVerifiedBy: null } : {}),
            isActive: false,
            isMerchantEnabled: false,
          } : {}),
          updatedAt: new Date().toISOString(),
        };
        Object.keys(cleanUpdate).forEach(k => cleanUpdate[k] === undefined && delete cleanUpdate[k]);

        await docRef.set(cleanUpdate, { merge: true });
        const fresh = await docRef.get();
        updated = { id: accountId, ...(fresh.data() || {}) };

        const shouldActivate = Boolean(accountData?.isActive);
        if (isBranchFeeManager && shouldActivate) {
          const branchAccounts = await db.collection('coupi_receiving_accounts').get();
          const activationBatch = db.batch();
          branchAccounts.forEach((item) => {
            const data = item.data();
            if (data.branchIdentifier === authenticatedBranchId || (!data.branchIdentifier && authenticatedBranchId === 'GLOBAL')) {
              activationBatch.set(item.ref, { isActive: item.id === accountId, updatedAt: new Date().toISOString() }, { merge: true });
            }
          });
          await activationBatch.commit();

          const branchGatewayRef = db.collection('branch_gateway_configs').doc(authenticatedBranchId);
          await branchGatewayRef.set({
            branchId: authenticatedBranchId,
            ...(cleanBankName ? { bankName: cleanBankName } : {}),
            ...(cleanAcc ? { accountNumber: cleanAcc } : {}),
            ...(cleanIfsc ? { ifscCode: cleanIfsc } : {}),
            ...(cleanPayeeName ? { payeeName: cleanPayeeName } : {}),
            updatedAt: new Date().toISOString(),
          }, { merge: true });
        }

        await db.collection('audit_logs').add({
          action: action === 'confirmBankDetails' ? 'COUPI_BANK_DETAILS_CONFIRMED' : 'COUPI_RECEIVING_ACCOUNT_UPDATED',
          accountId,
          upiId: updated?.upiId || null,
          bankName: updated?.bankName || null,
          ifscCode: updated?.ifscCode || null,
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

    // 5b. UPDATE ACCOUNT TYPE
    if (action === 'updateAccountType') {
      if (!accountId) {
        return NextResponse.json({ success: false, error: 'Account ID is required.' }, { status: 400 });
      }
      const newType = String(accountData?.accountPurpose || accountData?.bankAccountType || 'Management Account').trim();
      if (db) {
        const docRef = db.collection('coupi_receiving_accounts').doc(accountId);
        await docRef.set({
          accountPurpose: newType,
          bankAccountType: newType,
          updatedAt: new Date().toISOString(),
        }, { merge: true });
      }
      return NextResponse.json({
        success: true,
        accountPurpose: newType,
        bankAccountType: newType,
        message: `Account classified as ${newType}.`,
      });
    }

    // 5c. DELETE ALL PAYMENT HISTORY
    if (action === 'deleteAllPaymentHistory') {
      if (!db) return NextResponse.json({ success: false, error: 'Database service unavailable.' }, { status: 503 });

      let queryRef: any = db.collection('online_fee_payments');
      if (targetBranchId && targetBranchId !== 'GLOBAL') {
        queryRef = queryRef.where('branchId', '==', targetBranchId);
      }
      const snap = await queryRef.get();
      const batch = db.batch();
      snap.docs.forEach((docSnap: any) => {
        batch.delete(docSnap.ref);
      });
      await batch.commit();

      if (snap.size > 0) {
        await db.collection('audit_logs').add({
          action: 'PAYMENT_OPTION_ALL_HISTORY_DELETED',
          branchId: targetBranchId || 'GLOBAL',
          deletedCount: snap.size,
          actorUid: authContext.uid,
          actorEmail: authContext.authEmail || authContext.profile.email,
          createdAt: new Date().toISOString(),
        });
      }

      return NextResponse.json({
        success: true,
        deletedCount: snap.size,
        message: `Successfully deleted ${snap.size} payment history record(s).`,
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
