import { NextResponse } from 'next/server';
import {
  dispatchRealLiveEmail,
  buildSalaryRejectionEmailHtml,
  buildLeaveStatusEmailHtml,
  build89DayBreakReminderEmailHtml,
  build89DayJoiningReminderEmailHtml,
  buildStaffSubmissionAlertEmailHtml,
  buildHRVerificationAlertEmailHtml,
  buildProfileUpdateStatusEmailHtml,
  buildPOStoreReceiptEmailHtml,
  buildPaymentConfirmationEmailHtml,
  buildBudgetAllocationEmailHtml,
  buildAdvanceSummarySanctionEmailHtml,
  buildAdvanceSettlementEmailHtml,
  buildPayrollBatchDisbursalEmailHtml,
  buildPOIndentCreatedEmailHtml,
  buildPOBranchAuthorizedEmailHtml,
  buildPOFinalExecutiveSanctionEmailHtml,
  buildStoreStockIssuanceEmailHtml,
  buildLowStockCriticalAlertEmailHtml,
  buildGrantSanctionOrderEmailHtml,
  buildGrantPurchasePermissionEmailHtml,
} from '@/lib/smtp';
import { sendEmailInvitationAction, testUniversalSmtpAction } from '@/app/actions';

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const targetEmail = (body.email || body.targetEmail || 'babaajapalsingh@gmail.com').trim().toLowerCase();
    const mode = body.mode || 'demo';

    if (mode === 'demo') {
      const demoResult = await testUniversalSmtpAction({ targetEmail, mode: 'demo' });
      return NextResponse.json(demoResult);
    }
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message }, { status: 500 });
  }

  // Fallback to full execution if mode === 'all'
  return runFullSuite(req);
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const targetEmail = (url.searchParams.get('email') || url.searchParams.get('targetEmail') || 'babaajapalsingh@gmail.com').trim().toLowerCase();
  const mode = url.searchParams.get('mode') || 'demo';

  if (mode === 'demo') {
    const demoResult = await testUniversalSmtpAction({ targetEmail, mode: 'demo' });
    return NextResponse.json(demoResult);
  }

  return runFullSuite(req);
}

async function runFullSuite(req: Request) {
  const url = new URL(req.url);
  const targetEmail = (url.searchParams.get('email') || url.searchParams.get('targetEmail') || 'babaajapalsingh@gmail.com').trim().toLowerCase();
  const results: any[] = [];

  const dispatch = async (subject: string, html: string) => {
    try {
      const res = await dispatchRealLiveEmail({
        toEmail: targetEmail,
        subject,
        html,
      });
      results.push({ subject, success: res.success, messageId: res.messageId, error: res.error });
    } catch (e: any) {
      results.push({ subject, success: false, error: e.message });
    }
  };

  // 1. Quick Config Test
  await dispatch(

    `SGPC LEDGER: Demo Test - Quick Config`,
    `<div><h1>Demo Test: Quick Config</h1><p>SMTP is working correctly on port 587.</p></div>`
  );

  // 2. 2FA OTP Code
  await dispatch(
    `SGPC LEDGER: Demo Test - 2FA Code`,
    `<div><h1>Your Security Code: 123456</h1><p>Demo OTP code test.</p></div>`
  );

  // 3. Salary Rejection Email
  const salaryHtml = buildSalaryRejectionEmailHtml({
    employeeName: 'Test Admin',
    employeeCode: 'EMP-001',
    monthName: 'September',
    year: 2026,
    netSalary: 55000,
    reason: 'Missing attendance records',
    reviewerName: 'Admin Approver',
  });
  await dispatch(`SGPC LEDGER: Demo Test - Salary Rejection`, salaryHtml);

  // 4. Leave Status (Approved)
  const leaveHtml = buildLeaveStatusEmailHtml({
    employeeName: 'Test Admin',
    leaveType: 'Annual Leave',
    startDate: '2026-10-01',
    endDate: '2026-10-05',
    totalDays: 5,
    status: 'Approved',
    approverName: 'Admin Approver'
  });
  await dispatch(`SGPC LEDGER: Demo Test - Leave Status`, leaveHtml);

  // 5. 89-Day Break Reminder
  const breakHtml = build89DayBreakReminderEmailHtml({
    employeeName: 'Test Employee',
    contractEndDate: '2026-11-30',
    breakStartDate: '2026-12-01',
    breakEndDate: '2026-12-02',
    nextCycleStartDate: '2026-12-03',
  });
  await dispatch(`SGPC LEDGER: Demo Test - 89 Day Break`, breakHtml);

  // 6. 89-Day Joining Reminder
  const joinHtml = build89DayJoiningReminderEmailHtml({
    employeeName: 'Test Employee',
    nextCycleStartDate: '2026-12-03',
  });
  await dispatch(`SGPC LEDGER: Demo Test - 89 Day Join`, joinHtml);

  // 7. Staff Submission Alert
  const submissionHtml = buildStaffSubmissionAlertEmailHtml({
    staffName: 'Test Employee',
    requestType: 'Leave Request',
    summary: 'Requesting 5 days of annual leave',
  });
  await dispatch(`SGPC LEDGER: Demo Test - Staff Submission`, submissionHtml);

  // 8. HR Verification Alert
  const hrHtml = buildHRVerificationAlertEmailHtml({
    staffName: 'Test Employee',
    requestType: 'Leave Application',
    hrOfficerName: 'HR Admin',
    hrRemarks: 'Verified attendance and quota',
    summary: '5 Days Annual Leave',
  });
  await dispatch(`SGPC LEDGER: Demo Test - HR Verification`, hrHtml);

  // 9. Profile Update Status
  const profileHtml = buildProfileUpdateStatusEmailHtml({
    employeeName: 'Test Employee',
    status: 'Approved',
    updatedFields: ['Phone Number', 'Address'],
    approverName: 'Admin Approver'
  });
  await dispatch(`SGPC LEDGER: Demo Test - Profile Update`, profileHtml);

  // 10. PO Store Receipt
  const poHtml = buildPOStoreReceiptEmailHtml({
    initiatorName: 'Admin Initiator',
    poNumber: 'PO-9999',
    vendorName: 'Vendor XYZ',
    receivedDate: '2026-09-12',
    grnNumber: 'GRN-001',
  });
  await dispatch(`SGPC LEDGER: Demo Test - PO Store Receipt`, poHtml);

  // 11. Payment Confirmation
  const paymentHtml = buildPaymentConfirmationEmailHtml({
    recipientName: 'Vendor XYZ',
    poNumber: 'PO-9999',
    amount: 25000,
    paymentMode: 'Bank Transfer',
    transactionRef: 'TXN-987654321',
    paymentDate: '2026-09-12',
  });
  await dispatch(`SGPC LEDGER: Demo Test - Payment Confirmation`, paymentHtml);

  // 12. App Gmail User Invitation (via Actions)
  try {
    const inviteRes = await sendEmailInvitationAction({
      recipientEmail: targetEmail,
      recipientName: 'Prabhjot Singh',
      designation: 'System Administrator',
      role: 'admin',
      temporaryPassword: 'TempPassword123!',
    });
    results.push({ subject: 'Invitation', success: inviteRes.success, error: inviteRes.error });
  } catch (e: any) {
    results.push({ subject: 'Invitation', success: false, error: e.message });
  }

  // 13. Budget Allocation Sanction Order
  const budgetHtml = buildBudgetAllocationEmailHtml({
    headName: 'Langar & Community Kitchen Reserve',
    category: 'Institutional Essential',
    preapprovedAmount: 5000000,
    branchName: 'Sri Darbar Sahib Central Complex',
    fiscalYear: '2026-2027',
    allocatingAuthority: 'Central Finance Directorate',
  });
  await dispatch(`SGPC LEDGER: Demo Test - Budget Allocation Order`, budgetHtml);

  // 14. Advance Summary Report Sanction Order
  const advanceSummaryHtml = buildAdvanceSummarySanctionEmailHtml({
    periodName: 'September 2026',
    branchName: 'Central Secretariat',
    totalRequisitions: 14,
    totalSanctionedAmount: 785000,
    sanctionedBy: 'Executive Secretary',
  });
  await dispatch(`SGPC LEDGER: Demo Test - Advance Summary Sanction`, advanceSummaryHtml);

  // 15. Advance Settlement Voucher
  const advanceSettleHtml = buildAdvanceSettlementEmailHtml({
    employeeName: 'Bhai Gurpreet Singh',
    advanceId: 'ADV-2026-088',
    purpose: 'Gurmat Camp Supplies',
    adjustedAmount: 45000,
    remainingBalance: 5000,
    settledBy: 'Central Accounts Desk',
    branchName: 'Sri Amritsar Central Branch',
  });
  await dispatch(`SGPC LEDGER: Demo Test - Advance Settlement Voucher`, advanceSettleHtml);

  // 16. Monthly Payroll Batch Disbursal Sanction
  const payrollDisbursalHtml = buildPayrollBatchDisbursalEmailHtml({
    monthName: 'September',
    year: 2026,
    branchName: 'Central Secretariat & Darbar Sahib Desk',
    totalStaff: 48,
    totalNetSalary: 2340500,
    sanctionedBy: 'Secretary (Admin)',
  });
  await dispatch(`SGPC LEDGER: Demo Test - Payroll Batch Disbursal Sanction`, payrollDisbursalHtml);

  // 17. PO Indent Created (Level 1)
  const poIndentHtml = buildPOIndentCreatedEmailHtml({
    poNumber: 'PO-2026-042',
    vendorName: 'Amritsar Printing Press & Stationery',
    estimatedTotal: 185000,
    itemsCount: 8,
    createdBy: 'Store Incharge',
    branchName: 'Central Administrative Branch',
  });
  await dispatch(`SGPC LEDGER: Demo Test - PO Indent Created (Level 1)`, poIndentHtml);

  // 18. PO Branch Authorized (Level 2)
  const poBranchAuthHtml = buildPOBranchAuthorizedEmailHtml({
    poNumber: 'PO-2026-042',
    vendorName: 'Amritsar Printing Press & Stationery',
    totalAmount: 185000,
    authorizedBy: 'Branch Incharge (General Administration)',
    branchName: 'Central Administrative Branch',
  });
  await dispatch(`SGPC LEDGER: Demo Test - PO Branch Authorized (Level 2)`, poBranchAuthHtml);

  // 19. PO Final Executive Sanction (Level 3)
  const poFinalExecHtml = buildPOFinalExecutiveSanctionEmailHtml({
    poNumber: 'PO-2026-042',
    vendorName: 'Amritsar Printing Press & Stationery',
    vendorEmail: 'vendor.amritsar@example.com',
    totalAmount: 185000,
    presidentSecretaryName: 'General Secretary SGPC',
    branchName: 'Central Administrative Branch',
    deliveryTerms: 'Within 7 business days to Central Store',
  });
  await dispatch(`SGPC LEDGER: Demo Test - PO Final Executive Sanction (Level 3)`, poFinalExecHtml);

  // 20. Store Stock Goods Issuance Advice
  const storeIssuanceHtml = buildStoreStockIssuanceEmailHtml({
    itemName: 'Official SGPC Letterhead & Envelopes',
    quantity: 500,
    issuedTo: 'Public Relations Directorate',
    balanceRemaining: 1200,
    issuedBy: 'Central Storekeeper',
    branchName: 'Central Store Directorate',
    remarks: 'Approved by Branch Administrator',
  });
  await dispatch(`SGPC LEDGER: Demo Test - Store Stock Issuance Voucher`, storeIssuanceHtml);

  // 21. Critical Low Stock Alert
  const lowStockHtml = buildLowStockCriticalAlertEmailHtml({
    itemName: 'Diwan Sound & Mic Cables',
    currentQuantity: 3,
    minStockLevel: 15,
    branchName: 'Teja Singh Samundri Hall Store',
    storeKeeperName: 'Sound Equipment Custodian',
  });
  await dispatch(`SGPC LEDGER: Demo Test - Critical Low Stock Alert`, lowStockHtml);

  // 22. Grant Sanction Order
  const grantSanctionHtml = buildGrantSanctionOrderEmailHtml({
    grantName: 'Sikligar Sikh Welfare & Educational Grant 2026',
    sanctionedAmount: 2500000,
    branchName: 'Education Directorate',
    sanctionedBy: 'President, SGPC',
    purpose: 'Higher education and vocational scholarships',
  });
  await dispatch(`SGPC LEDGER: Demo Test - Grant Sanction Order`, grantSanctionHtml);

  // 23. Grant Purchase Permission Sanction
  const grantPermHtml = buildGrantPurchasePermissionEmailHtml({
    permissionId: 'PP-2026-009',
    grantName: 'Gurdwara Library Modernization Grant',
    allowedAmount: 350000,
    sanctionedBy: 'Library Sub-Committee & Secretary',
    validUntil: '31 March 2027',
    branchName: 'Central Sikh Reference Library',
  });
  await dispatch(`SGPC LEDGER: Demo Test - Grant Purchase Permission Sanction`, grantPermHtml);

  return NextResponse.json({
    message: 'All institutional demo tests executed',
    targetEmail,
    totalTestsRun: results.length,
    results
  });
}
