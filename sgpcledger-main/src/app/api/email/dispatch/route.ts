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
  getActiveSmtpCredentialsAsync,
} from '@/lib/smtp';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { action, params } = body;

    if (!action || !params) {
      return NextResponse.json({ success: false, error: 'Missing action or params.' }, { status: 400 });
    }

    // ── Resolve active SMTP credentials once at the start ──
    // Ensures credentials from smtp-config.json / Firestore / .env.local are always
    // used — even after a server restart that wiped in-memory runtime config.
    const activeCreds = await getActiveSmtpCredentialsAsync();

    let subject = '';
    let html = '';
    let text = '';
    let toEmail = params.recipientEmail || params.employeeEmail || params.toEmail;
    const fromName = 'SGPC Ledger System';
    const fromEmail = activeCreds.fromEmail || activeCreds.user;

    if (!toEmail && action !== 'sendStaffSubmissionAlert' && action !== 'sendHRVerificationAlert') {
      return NextResponse.json({ success: false, error: 'No recipient email provided.' }, { status: 400 });
    }

    switch (action) {
      case 'sendSalaryRejectionNotification': {
        const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
        const monthName = monthNames[params.month - 1] || `Month ${params.month}`;
        subject = `SGPC Payroll Audit: Salary Record Returned/Rejected for ${params.employeeName} (${monthName} ${params.year})`;
        html = buildSalaryRejectionEmailHtml({
          employeeName: params.employeeName,
          employeeCode: params.employeeCode,
          monthName,
          year: params.year,
          netSalary: params.netSalary,
          reason: params.reason,
          reviewerName: params.reviewerName,
          branchName: params.branchName || 'Central Administrative Branch',
          portalUrl: params.portalUrl,
        });
        text = `SGPC Institutional Payroll Audit - Salary Record Rejection Notice. Staff Name: ${params.employeeName}. Payroll Period: ${monthName} ${params.year}. Audit Reason: ${params.reason}.`;
        break;
      }

      case 'send89DayContractNotification': {
        const typeStr = params.type === 'break' ? 'Mandatory Break Commencing' : 'Re-Joining Alert';
        subject = `SGPC HR Alert: 89-Day Contract ${typeStr} - ${params.employeeName}`;
        if (params.type === 'break') {
          html = build89DayBreakReminderEmailHtml({
            employeeName: params.employeeName,
            contractEndDate: params.contractEndDate || '',
            breakStartDate: params.breakStartDate || '',
            breakEndDate: params.breakEndDate || params.rejoinDate || '',
            nextCycleStartDate: params.nextCycleStartDate || params.rejoinDate || '',
            portalUrl: params.portalUrl,
          });
        } else {
          html = build89DayJoiningReminderEmailHtml({
            employeeName: params.employeeName,
            nextCycleStartDate: params.nextCycleStartDate || params.rejoinDate || '',
            portalUrl: params.portalUrl,
          });
        }
        text = subject;
        break;
      }

      case 'sendStaffSubmissionAlert': {
        subject = `SGPC Alert: New ${params.requestType} Request Submitted by ${params.employeeName}`;
        toEmail = params.hrEmail;
        html = buildStaffSubmissionAlertEmailHtml({
          staffName: params.employeeName,
          requestType: params.requestType === 'profile' ? 'Profile / Dossier Update' : 'Leave Request',
          summary: params.detailsPreview || `${params.requestType} submitted on ${params.submissionDate || 'today'}`,
          portalUrl: params.portalUrl,
        });
        text = subject;
        break;
      }

      case 'sendHRVerificationAlert': {
        subject = `SGPC HR Action Required: ${params.requestType} Verification for ${params.employeeName}`;
        toEmail = params.verifierEmail;
        html = buildHRVerificationAlertEmailHtml({
          staffName: params.employeeName,
          requestType: params.requestType === 'profile' ? 'Profile / Dossier Update' : 'Leave Application',
          hrOfficerName: params.verifierName || 'HR Officer',
          hrRemarks: params.remarks || 'Verified and forwarded for administrative clearance.',
          summary: params.verificationDeadline ? `Verification Deadline: ${params.verificationDeadline}` : 'Pending final review',
          portalUrl: params.portalUrl,
        });
        text = subject;
        break;
      }

      case 'sendLeaveStatusNotification': {
        const statusStr = params.status === 'approved' ? 'Approved' : 'Rejected';
        subject = `SGPC Leave Update: Your leave request has been ${statusStr}`;
        html = buildLeaveStatusEmailHtml({
          employeeName: params.employeeName,
          leaveType: params.leaveType || 'General Leave',
          startDate: params.startDate || '',
          endDate: params.endDate || '',
          totalDays: Number(params.totalDays) || 1,
          status: params.status === 'approved' ? 'Approved' : 'Rejected',
          approverName: params.approverName || 'Administrator',
          remarks: params.rejectionReason,
          portalUrl: params.portalUrl,
        });
        text = subject;
        break;
      }

      case 'sendBranchOverrideAlert': {
        subject = `SGPC System Alert: Branch Override Executed for ${params.employeeName}`;
        html = `<div style="font-family:sans-serif;color:#333;"><h2 style="color:#b91c1c;">Branch Override Alert</h2><p>A branch-level override was executed.</p><p><strong>Employee:</strong> ${params.employeeName}</p><p><strong>Action:</strong> ${params.overrideType}</p><p><strong>Reason:</strong> ${params.reason}</p><p><strong>Executed By:</strong> ${params.executedBy}</p></div>`;
        text = subject;
        break;
      }

      case 'sendProfileUpdateStatusNotification': {
        const statusStr = params.status === 'approved' ? 'Approved' : 'Rejected';
        subject = `SGPC Profile Update: Your request has been ${statusStr}`;
        html = buildProfileUpdateStatusEmailHtml({
          employeeName: params.employeeName,
          status: params.status === 'approved' ? 'Approved' : 'Rejected',
          updatedFields: params.updatedFields || ['Dossier & Personal Details'],
          approverName: params.approverName || 'Administrator',
          rejectionReason: params.rejectionReason,
          portalUrl: params.portalUrl,
        });
        text = subject;
        break;
      }

      case 'sendEmailInvitation': {
        subject = `Invitation to join SGPC Ledger: ${params.role.toUpperCase()}`;
        html = `<div style="font-family:sans-serif;color:#333;"><h2>Welcome to SGPC Ledger</h2><p>You have been invited to join the system as a <strong>${params.role}</strong>.</p><p><strong>Branch:</strong> ${params.branch}</p><p><a href="${params.portalUrl}">Click here to accept the invitation and set up your account.</a></p></div>`;
        text = subject;
        break;
      }

      case 'testEmailDispatch': {
        subject = 'SGPC Ledger: Email Configuration Test';
        html = `<div style="font-family:sans-serif;color:#333;"><h2>Test Successful</h2><p>Your SMTP configuration is working correctly.</p></div>`;
        text = subject;
        break;
      }

      default:
        return NextResponse.json({ success: false, error: `Unknown action: ${action}` }, { status: 400 });
    }

    // Pass resolved credentials explicitly so delivery works even after a server restart
    const dispatchResult = await dispatchRealLiveEmail({
      toEmail,
      subject,
      html,
      text,
      fromName,
      fromEmail,
      accessToken: params.senderGmailAccessToken,
      user: activeCreds.user,
      pass: activeCreds.pass,
      host: activeCreds.host,
      port: activeCreds.port,
    });

    return NextResponse.json(dispatchResult);

  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message || 'Internal API Error' }, { status: 500 });
  }
}
