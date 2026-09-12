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
} from '@/lib/smtp';
import { sendEmailInvitationAction } from '@/app/actions';

export async function GET(req: Request) {
  const targetEmail = 'kamalsandhu2109@gmail.com';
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

  return NextResponse.json({
    message: 'Demo tests executed',
    targetEmail,
    results
  });
}
