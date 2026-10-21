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
      profiles.set(id, { ...data, uid: id });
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
        const snapshots = await Promise.all(roots.map((id) => userCollection.doc(id).collection(name).get()));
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

      const branchIdentifiers = Array.from(new Set([
        branchUid,
        clean(profile.branchId),
        clean(profile.branchCode),
      ].filter(Boolean))).slice(0, 30);
      const readTopLevel = async (name: string) => {
        if (!branchIdentifiers.length) return [];
        const snapshot = await db.collection(name)
          .where('branchId', 'in', branchIdentifiers)
          .get();
        return snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() } as Record<string, any>));
      };
      const [
        employeeRecords,
        salaryRecords,
        purchaseOrderRecords,
        leaveRecords,
        approvalRecords,
        budgetRecords,
        studentRecords,
        receiptRecords,
        profileUpdateRecords,
        staffDocumentRecords,
        workflowDefinitionRecords,
      ] = await Promise.all([
        readTopLevel('employees'),
        readTopLevel('salaries'),
        readTopLevel('purchase_orders'),
        readTopLevel('leave_requests'),
        readTopLevel('approval_requests'),
        readTopLevel('fiscal_budgets'),
        readTopLevel('students'),
        readTopLevel('student_receipts'),
        readTopLevel('staff_profile_update_requests'),
        readTopLevel('staff_documents'),
        readTopLevel('workflow_definitions'),
      ]);

      const pendingAdvances = advances.filter((record) => ['Pending', 'Draft', 'IN_SUMMARY', 'Returned for Correction'].includes(String(record.status || '')));
      const openExpenses = expenses.filter((record) => !['Approved', 'Rejected'].includes(String(record.status || '')));
      const unpaidExpenses = expenses.filter((record) => record.paymentMode === 'To be Paid' || !['Approved', 'Rejected'].includes(String(record.status || '')));
      const advanceAmount = advances.reduce((sum, record) => sum + Number(record.amount || 0), 0);
      const expenseAmount = expenses.reduce((sum, record) => sum + Number(record.amount || 0), 0);
      const payrollAmount = salaryRecords.reduce((sum, record) => sum + Number(record.netPayable ?? record.netSalary ?? 0), 0);
      const allocatedBudget = budgetRecords.reduce((sum, record) => sum + Number(record.revisedAmount ?? record.allocatedAmount ?? 0), 0);
      const feeCollections = receiptRecords.reduce((sum, record) => sum + Number(record.amountPaid ?? record.amount ?? 0), 0);
      const pendingPayrollCount = salaryRecords.filter((record) => ['draft', 'review', 'submitted', 'pending', 'returned_for_correction'].includes(String(record.status || '').toLowerCase())).length;
      const pendingLeaveCount = leaveRecords.filter((record) => !['Approved', 'Rejected'].includes(String(record.status || ''))).length;
      const pendingApprovalCount = approvalRecords.filter((record) => record.status === 'Pending').length;
      const openPurchaseOrderCount = purchaseOrderRecords.filter((record) => !['Paid', 'Closed', 'Rejected by Admin', 'Rejected by Branch'].includes(String(record.status || ''))).length;
      const openPurchaseOrderValue = purchaseOrderRecords
        .filter((record) => !['Paid', 'Closed', 'Rejected by Admin', 'Rejected by Branch'].includes(String(record.status || '')))
        .reduce((sum, record) => sum + Number(record.purchaseDetails?.totalBillAmount ?? (record.items || []).reduce((itemSum: number, item: any) => itemSum + Number(item.estimatedAmount || 0), 0)), 0);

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
        ...purchaseOrderRecords.map((record) => ({
          id: record.id,
          branchId: branchUid,
          branchName: clean(profile.branchName || profile.displayName || profile.name) || branchUid,
          module: 'Purchase Order',
          date: clean(record.createdAt || record.purchaseDetails?.purchaseDate),
          title: clean(record.purpose) || 'Purchase order',
          amount: Number(record.purchaseDetails?.totalBillAmount ?? (record.items || []).reduce((sum: number, item: any) => sum + Number(item.estimatedAmount || 0), 0)),
          status: clean(record.status) || 'Unknown',
        })),
        ...approvalRecords.map((record) => ({
          id: record.id,
          branchId: branchUid,
          branchName: clean(profile.branchName || profile.displayName || profile.name) || branchUid,
          module: 'Approval',
          date: clean(record.updatedAt || record.createdAt),
          title: clean(record.referenceTitle || record.referenceId) || 'Approval request',
          amount: Number(record.amount || 0),
          status: clean(record.status) || 'Unknown',
        })),
        ...budgetRecords.map((record) => ({
          id: record.id,
          branchId: branchUid,
          branchName: clean(profile.branchName || profile.displayName || profile.name) || branchUid,
          module: 'Budget',
          date: clean(record.updatedAt || record.createdAt),
          title: clean(record.budgetHeadName || record.fiscalYear) || 'Budget line',
          amount: Number(record.revisedAmount ?? record.allocatedAmount ?? 0),
          status: clean(record.status) || 'Unknown',
        })),
        ...receiptRecords.map((record) => ({
          id: record.id,
          branchId: branchUid,
          branchName: clean(profile.branchName || profile.displayName || profile.name) || branchUid,
          module: 'Fee Receipt',
          date: clean(record.receiptDate || record.receivedOn || record.transactionDate),
          title: clean(record.receiptNo || record.receiptNumber) || 'Fee receipt',
          amount: Number(record.amountPaid ?? record.amount ?? 0),
          status: clean(record.status) || 'Recorded',
        })),
        ...salaryRecords.map((record) => ({
          id: record.id,
          branchId: branchUid,
          branchName: clean(profile.branchName || profile.displayName || profile.name) || branchUid,
          module: 'Payroll',
          date: String(record.year || '') + '-' + String(record.month || '').padStart(2, '0'),
          title: 'Payroll period ' + String(record.month || '') + '/' + String(record.year || ''),
          amount: Number(record.netPayable ?? record.netSalary ?? 0),
          status: clean(record.status) || 'Unknown',
        })),
        ...leaveRecords.map((record) => ({
          id: record.id,
          branchId: branchUid,
          branchName: clean(profile.branchName || profile.displayName || profile.name) || branchUid,
          module: 'Leave',
          date: clean(record.startDate || record.createdAt),
          title: 'Leave request · ' + clean(record.type || 'Unspecified type'),
          amount: 0,
          status: clean(record.status) || 'Unknown',
        })),
      ].sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 12);

      return {
        branchId: branchUid,
        branchIdentifiers: Array.from(new Set([branchUid, clean(profile.branchId), clean(profile.branchCode), clean(profile.email)].filter(Boolean))),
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
          employees: employeeRecords.length,
          payrollRecords: salaryRecords.length,
          pendingPayroll: pendingPayrollCount,
          purchaseOrders: purchaseOrderRecords.length,
          openPurchaseOrders: openPurchaseOrderCount,
          leaveRequests: leaveRecords.length,
          pendingLeave: pendingLeaveCount,
          approvalRequests: approvalRecords.length,
          pendingApprovals: pendingApprovalCount,
          budgets: budgetRecords.length,
          students: studentRecords.length,
          feeReceipts: receiptRecords.length,
          profileUpdates: profileUpdateRecords.length,
          staffDocuments: staffDocumentRecords.length,
        },
        totals: {
          advances: advanceAmount,
          expenses: expenseAmount,
          unpaidExpenses: unpaidExpenses.reduce((sum, record) => sum + Number(record.amount || 0), 0),
          payroll: payrollAmount,
          allocatedBudget,
          feeCollections,
          procurementValue: openPurchaseOrderValue,
        },
        recentRecords,
        approvalRequests: approvalRecords.map((record) => ({
          ...record,
          branchName: clean(profile.branchName || profile.displayName || profile.name) || branchUid,
        })),
        workflowDefinitions: workflowDefinitionRecords.map((record) => ({
          ...record,
          branchName: clean(profile.branchName || profile.displayName || profile.name) || branchUid,
        })),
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
      branches: branchSummaries.map((branch) => ({
        branchId: branch.branchId,
        branchIdentifiers: branch.branchIdentifiers,
        branchName: branch.branchName,
        status: branch.status,
        counts: branch.counts,
        totals: branch.totals,
      })),
      approvalRequests: Array.from(new Map(
        branchSummaries.flatMap((branch) => branch.approvalRequests).map((request) => [String(request.id), request])
      ).values()),
      workflowDefinitions: Array.from(new Map(
        branchSummaries.flatMap((branch) => branch.workflowDefinitions).map((workflow) => [String(workflow.id), workflow])
      ).values()),
      totals: branchSummaries.reduce((totals, branch) => ({
        advances: totals.advances + branch.totals.advances,
        expenses: totals.expenses + branch.totals.expenses,
        unpaidExpenses: totals.unpaidExpenses + branch.totals.unpaidExpenses,
        payroll: totals.payroll + branch.totals.payroll,
        allocatedBudget: totals.allocatedBudget + branch.totals.allocatedBudget,
        feeCollections: totals.feeCollections + branch.totals.feeCollections,
        procurementValue: totals.procurementValue + branch.totals.procurementValue,
        pendingAdvances: totals.pendingAdvances + branch.counts.pendingAdvances,
        openExpenses: totals.openExpenses + branch.counts.openExpenses,
        bills: totals.bills + branch.counts.bills,
        bankAccounts: totals.bankAccounts + branch.counts.bankAccounts,
        parties: totals.parties + branch.counts.parties,
        employees: totals.employees + branch.counts.employees,
        payrollRecords: totals.payrollRecords + branch.counts.payrollRecords,
        pendingPayroll: totals.pendingPayroll + branch.counts.pendingPayroll,
        purchaseOrders: totals.purchaseOrders + branch.counts.purchaseOrders,
        openPurchaseOrders: totals.openPurchaseOrders + branch.counts.openPurchaseOrders,
        leaveRequests: totals.leaveRequests + branch.counts.leaveRequests,
        pendingLeave: totals.pendingLeave + branch.counts.pendingLeave,
        approvalRequests: totals.approvalRequests + branch.counts.approvalRequests,
        pendingApprovals: totals.pendingApprovals + branch.counts.pendingApprovals,
        budgets: totals.budgets + branch.counts.budgets,
        students: totals.students + branch.counts.students,
        feeReceipts: totals.feeReceipts + branch.counts.feeReceipts,
        profileUpdates: totals.profileUpdates + branch.counts.profileUpdates,
        staffDocuments: totals.staffDocuments + branch.counts.staffDocuments,
      }), {
        advances: 0, expenses: 0, unpaidExpenses: 0, payroll: 0, allocatedBudget: 0, feeCollections: 0, procurementValue: 0,
        pendingAdvances: 0, openExpenses: 0, bills: 0, bankAccounts: 0, parties: 0,
        employees: 0, payrollRecords: 0, pendingPayroll: 0, purchaseOrders: 0, openPurchaseOrders: 0,
        leaveRequests: 0, pendingLeave: 0, approvalRequests: 0, pendingApprovals: 0, budgets: 0,
        students: 0, feeReceipts: 0, profileUpdates: 0, staffDocuments: 0,
      }),
      recentRecords: allRecentRecords,
    });
  } catch (error) {
    console.error('[Admin Institutional Read] Failed to load scoped branch records:', error);
    return NextResponse.json({ success: false, error: 'Unable to load branch financial summaries. Please try again or contact support.' }, { status: 500 });
  }
}
