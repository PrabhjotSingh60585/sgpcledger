import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';
import { getAdminRequestContext } from '@/lib/api-auth';

export const dynamic = 'force-dynamic';

type BranchProfile = Record<string, any> & { uid?: string; role?: string };

const clean = (value: unknown) => typeof value === 'string' ? value.trim() : '';
const isBranchRole = (role: unknown) => ['branch', 'branch_manager'].includes(String(role || '').toLowerCase());

export async function GET(req: Request) {
  const requester = await getAdminRequestContext(req);
  if (!requester) {
    return NextResponse.json({ success: false, error: 'Administrator authentication required.' }, { status: 401 });
  }
  if (!requester.isAdmin || requester.isSuperAdmin) {
    return NextResponse.json({ success: false, error: 'This read workspace is available to operational Admin accounts only.' }, { status: 403 });
  }

  const db = getAdminDb();
  if (!db) {
    return NextResponse.json({ success: false, error: 'Database connection unavailable.' }, { status: 500 });
  }

  try {
    const governed = new Set((requester.profile.governedBranchIds || []).map((id: string) => clean(id)).filter(Boolean));
    const userCollection = db.collection('users');
    const [adminOwned, adminCreated] = await Promise.all([
      userCollection.where('adminId', '==', requester.uid).get(),
      userCollection.where('createdBy', '==', requester.uid).get(),
    ]);

    const profiles = new Map<string, BranchProfile>();
    const considerProfile = (id: string, data: BranchProfile | undefined) => {
      if (!data || !isBranchRole(data.role)) return;
      const identifiers = [id, data.uid, data.branchId, data.branchCode, data.email].map(clean).filter(Boolean);
      const isOwned = data.adminId === requester.uid || data.createdBy === requester.uid;
      const isGoverned = identifiers.some((identifier) => governed.has(identifier));
      if (!isOwned && !isGoverned) return;
      profiles.set(id, { ...data, uid: data.uid || id });
    };

    adminOwned.docs.forEach((doc) => considerProfile(doc.id, doc.data() as BranchProfile));
    adminCreated.docs.forEach((doc) => considerProfile(doc.id, doc.data() as BranchProfile));

    // Resolve explicitly governed branch IDs that may be stored as a UID, branchId,
    // branchCode, or email in legacy profiles. Every result is checked against the
    // Admin's own governed list before any branch data is read.
    for (const branchIdentifier of governed) {
      const direct = await userCollection.doc(branchIdentifier).get();
      if (direct.exists) considerProfile(direct.id, direct.data() as BranchProfile);
      const matches = await Promise.all([
        userCollection.where('branchId', '==', branchIdentifier).limit(10).get(),
        userCollection.where('branchCode', '==', branchIdentifier).limit(10).get(),
        userCollection.where('email', '==', branchIdentifier).limit(10).get(),
      ]);
      matches.forEach((snapshot) => snapshot.docs.forEach((doc) => considerProfile(doc.id, doc.data() as BranchProfile)));
    }

    const branchFilter = new URL(req.url).searchParams.get('branchId');
    const allowedProfiles = Array.from(profiles.values()).filter((profile) => {
      if (!branchFilter) return true;
      return [profile.uid, profile.branchId, profile.branchCode, profile.email]
        .map(clean)
        .includes(branchFilter);
    });

    if (branchFilter && allowedProfiles.length === 0) {
      return NextResponse.json({ success: false, error: 'That branch is not within this Admin account\'s authorized scope.' }, { status: 403 });
    }

    const branchSummaries = await Promise.all(allowedProfiles.map(async (profile) => {
      const branchUid = clean(profile.uid);
      const root = clean(profile.branchId) && !clean(profile.branchId).includes('@') ? clean(profile.branchId) : branchUid;
      const roots = Array.from(new Set([root, branchUid].filter(Boolean)));
      const readSubcollection = async (name: string) => {
        const snapshots = await Promise.all(roots.map((id) => userCollection.doc(id).collection(name).limit(500).get()));
        const unique = new Map<string, Record<string, any>>();
        snapshots.forEach((snapshot) => snapshot.docs.forEach((doc) => unique.set(doc.id, { id: doc.id, ...doc.data() })));
        return Array.from(unique.values());
      };

      const [advances, expenses, bills, bankDetails, parties] = await Promise.all([
        readSubcollection('advances'),
        readSubcollection('expenses'),
        readSubcollection('bills'),
        readSubcollection('bank_details'),
        readSubcollection('parties'),
      ]);

      const pendingAdvances = advances.filter((record) => ['Pending', 'Draft', 'IN_SUMMARY', 'Returned for Correction'].includes(String(record.status || '')));
      const openExpenses = expenses.filter((record) => !['Approved', 'Rejected'].includes(String(record.status || '')));
      const unpaidExpenses = expenses.filter((record) => record.paymentMode === 'To be Paid' || record.status !== 'Approved');
      const advanceAmount = advances.reduce((sum, record) => sum + Number(record.amount || 0), 0);
      const expenseAmount = expenses.reduce((sum, record) => sum + Number(record.amount || 0), 0);

      const recentRecords = [
        ...advances.map((record) => ({
          id: record.id,
          branchId: branchUid,
          branchName: clean(profile.branchName || profile.displayName || profile.name) || branchUid,
          module: 'Advance',
          date: clean(record.date || record.createdAt),
          title: clean(record.description || record.purpose || record.requestId) || 'Advance record',
          amount: Number(record.amount || 0),
          status: clean(record.status) || 'Unknown',
        })),
        ...expenses.map((record) => ({
          id: record.id,
          branchId: branchUid,
          branchName: clean(profile.branchName || profile.displayName || profile.name) || branchUid,
          module: 'Expense',
          date: clean(record.date || record.createdAt),
          title: clean(record.description || record.firmName || record.billNo) || 'Expense record',
          amount: Number(record.amount || 0),
          status: clean(record.status) || 'Unknown',
        })),
        ...bills.map((record) => ({
          id: record.id,
          branchId: branchUid,
          branchName: clean(profile.branchName || profile.displayName || profile.name) || branchUid,
          module: 'Bill',
          date: clean(record.uploadDate || record.createdAt),
          title: clean(record.billNo || record.expenseId) || 'Uploaded bill',
          amount: 0,
          status: clean(record.status) || 'Unknown',
        })),
      ].sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 12);

      return {
        branchId: branchUid,
        branchName: clean(profile.branchName || profile.displayName || profile.name || profile.branchCode) || branchUid,
        status: clean(profile.status) || 'active',
        counts: {
          advances: advances.length,
          pendingAdvances: pendingAdvances.length,
          expenses: expenses.length,
          openExpenses: openExpenses.length,
          bills: bills.length,
          bankAccounts: bankDetails.length,
          parties: parties.length,
        },
        totals: {
          advances: advanceAmount,
          expenses: expenseAmount,
          unpaidExpenses: unpaidExpenses.reduce((sum, record) => sum + Number(record.amount || 0), 0),
        },
        recentRecords,
      };
    }));

    const allRecentRecords = branchSummaries
      .flatMap((branch) => branch.recentRecords)
      .sort((a, b) => String(b.date).localeCompare(String(a.date)))
      .slice(0, 20);

    return NextResponse.json({
      success: true,
      scope: branchFilter ? 'selected-branch' : 'admin-authorized-branches',
      branchCount: branchSummaries.length,
      branches: branchSummaries.map(({ recentRecords: _recentRecords, ...branch }) => branch),
      totals: branchSummaries.reduce((totals, branch) => ({
        advances: totals.advances + branch.totals.advances,
        expenses: totals.expenses + branch.totals.expenses,
        unpaidExpenses: totals.unpaidExpenses + branch.totals.unpaidExpenses,
        pendingAdvances: totals.pendingAdvances + branch.counts.pendingAdvances,
        openExpenses: totals.openExpenses + branch.counts.openExpenses,
        bills: totals.bills + branch.counts.bills,
        bankAccounts: totals.bankAccounts + branch.counts.bankAccounts,
        parties: totals.parties + branch.counts.parties,
      }), { advances: 0, expenses: 0, unpaidExpenses: 0, pendingAdvances: 0, openExpenses: 0, bills: 0, bankAccounts: 0, parties: 0 }),
      recentRecords: allRecentRecords,
    });
  } catch (error) {
    console.error('[Admin Institutional Read] Failed to load scoped branch records:', error);
    return NextResponse.json({ success: false, error: 'Unable to load branch financial summaries. Please try again or contact support.' }, { status: 500 });
  }
}
