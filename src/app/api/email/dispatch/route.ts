import { forwardDesktopGoogleRequest } from '@/lib/desktop-google-broker';
import { NextResponse } from 'next/server';
import { getRequestPrincipal } from '@/lib/api-auth';
import {
  dispatchRealLiveEmail,
  buildSalaryRejectionEmailHtml,
  buildSalaryStatusUpdateEmailHtml,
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
  getActiveSmtpCredentialsAsync,
} from '@/lib/smtp';
import {
  getWorkflowSmtpSettings,
  logGeneratedWorkflowEmail,
  interpolateWorkflowTemplate,
} from '@/lib/workflow-smtp-manager';

export async function POST(req: Request) {
  const hosted = await forwardDesktopGoogleRequest(req);
  if (hosted) return hosted;
  try {
    const principal = await getRequestPrincipal(req);
    if (!principal) {
      return NextResponse.json({ success: false, error: 'Unauthorized: Authenticated session required.' }, { status: 401 });
    }
    const body = await req.json();
    const { action, params } = body;

    if (!action || !params) {
      return NextResponse.json({ success: false, error: 'Missing action or params.' }, { status: 400 });
    }

    // Resolve active SMTP credentials (survives Vercel restarts & cold containers)
    const activeCreds = await getActiveSmtpCredentialsAsync();
    const smtpSettings = await getWorkflowSmtpSettings();

    // Check if Super Admin paused SMTP globally
    if (smtpSettings.globalSmtpEnabled === false) {
      await logGeneratedWorkflowEmail({
        workflowId: action,
        action,
        toEmail: params.recipientEmail || params.employeeEmail || params.toEmail || activeCreds.user || 'unspecified',
        recipientName: params.employeeName || params.recipientName,
        subject: `[MUTED] ${action}`,
        html: '<p>Notification muted by Super Admin master switch.</p>',
        status: 'MUTED',
        error: 'Global SMTP paused by Super Admin.',
        metadata: { params },
      });
      return NextResponse.json({
        success: true,
        muted: true,
        message: 'SMTP is currently paused across all workflows by Super Admin.',
      });
    }

    // Check if this specific workflow notification is disabled
    const activeTemplate = smtpSettings.templates?.[action];
    if (activeTemplate && activeTemplate.enabled === false) {
      await logGeneratedWorkflowEmail({
        workflowId: action,
        action,
        toEmail: params.recipientEmail || params.employeeEmail || params.toEmail || activeCreds.user || 'unspecified',
        recipientName: params.employeeName || params.recipientName,
        subject: `[MUTED] ${activeTemplate.name || action}`,
        html: '<p>Workflow notification disabled by Super Admin policy.</p>',
        status: 'MUTED',
        error: `Notification disabled for ${action} by Super Admin.`,
        metadata: { params },
      });
      return NextResponse.json({
        success: true,
        muted: true,
        message: `SMTP notification for '${activeTemplate.name || action}' is disabled by Super Admin.`,
      });
    }

    let subject = '';
    let html = '';
    let text = '';
    let toEmail = params.recipientEmail || params.employeeEmail || params.toEmail || activeCreds.user;
    const fromName = 'SGPC Ledger System';
    const fromEmail = activeCreds.fromEmail || activeCreds.user;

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

      case 'dispatchSalaryStatusUpdateEmail': {
        const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
        const monthName = monthNames[params.month - 1] || `Month ${params.month}`;
        subject = `SGPC Payroll Update: Monthly Salary Batch Processed (${monthName} ${params.year})`;
        html = buildSalaryStatusUpdateEmailHtml({
          monthName,
          year: params.year,
          totalRecords: params.totalRecords || 0,
          totalNetSalary: params.totalNetSalary || 0,
          statusText: params.statusText || params.status || 'Processed',
          actionRequired: params.actionRequired || 'Review Disbursal Details',
          senderName: params.senderName || 'SGPC Payroll Division',
          recipientName: params.recipientName || 'Institutional Staff',
          branchName: params.branchName || 'Central Administrative Branch',
          portalUrl: params.portalUrl,
        });
        text = subject;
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
        toEmail = params.hrEmail || toEmail;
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
        toEmail = params.verifierEmail || toEmail;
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

      case 'sendAdvanceSummarySanctionNotification': {
        subject = `SGPC Accounts Directive: Advance Summary Sanction Order (${params.periodName}) - ${params.branchName || 'Central'}`;
        html = buildAdvanceSummarySanctionEmailHtml({
          periodName: params.periodName,
          branchName: params.branchName,
          totalRequisitions: Number(params.totalRequisitions) || 0,
          totalSanctionedAmount: Number(params.totalSanctionedAmount) || 0,
          sanctionedBy: params.sanctionedBy,
        });
        text = `SGPC Batch Advance Sanction Order: ${params.totalRequisitions} items sanctioned for total ₹${params.totalSanctionedAmount}.`;
        break;
      }

      case 'sendAdvanceSettlementNotification': {
        subject = `SGPC Accounts Notice: Advance Settlement Adjustment - ${params.employeeName}`;
        html = buildAdvanceSettlementEmailHtml({
          employeeName: params.employeeName,
          advanceId: params.advanceId,
          purpose: params.purpose,
          adjustedAmount: Number(params.adjustedAmount) || 0,
          remainingBalance: Number(params.remainingBalance) || 0,
          settledBy: params.settledBy,
          branchName: params.branchName,
        });
        text = `SGPC Advance Settlement Notice: Adjusted ₹${params.adjustedAmount} for ${params.employeeName}. Remaining Balance: ₹${params.remainingBalance}.`;
        break;
      }

      case 'sendBudgetAllocationNotification': {
        subject = `SGPC Finance Notice: Budget Allocation Approved - ${params.headName || params.budgetHead}`;
        html = buildBudgetAllocationEmailHtml({
          headName: params.headName || params.budgetHead,
          category: params.category,
          preapprovedAmount: Number(params.preapprovedAmount || params.allocatedAmount) || 0,
          branchName: params.branchName,
          fiscalYear: params.fiscalYear,
          allocatingAuthority: params.allocatingAuthority || params.approvedBy,
          portalUrl: params.portalUrl,
        });
        text = `SGPC Budget Allocation Approved: ${params.headName || params.budgetHead} - ₹${params.preapprovedAmount || params.allocatedAmount}.`;
        break;
      }

      case 'sendPayrollBatchDisbursalNotification': {
        const monthName = params.monthName || (params.month ? String(params.month) : 'Current Month');
        const year = Number(params.year) || new Date().getFullYear();
        subject = `SGPC Finance Directive: Payroll Batch Disbursed (${monthName} ${year}) - ${params.branchName || 'Central'}`;
        html = buildPayrollBatchDisbursalEmailHtml({
          monthName,
          year,
          branchName: params.branchName,
          totalStaff: Number(params.totalStaff || params.totalEmployees) || 0,
          totalNetSalary: Number(params.totalNetSalary || params.totalDisbursedAmount) || 0,
          sanctionedBy: params.sanctionedBy || params.disbursedBy || 'Central Directorate',
          portalUrl: params.portalUrl,
        });
        text = `SGPC Payroll Disbursed: ₹${params.totalNetSalary || params.totalDisbursedAmount} to ${params.totalStaff || params.totalEmployees} staff.`;
        break;
      }

      case 'sendPOIndentCreatedNotification': {
        subject = `SGPC Store Alert: New Purchase Indent ${params.poNumber}`;
        html = buildPOIndentCreatedEmailHtml({
          poNumber: params.poNumber,
          vendorName: params.vendorName,
          estimatedTotal: Number(params.estimatedTotal) || 0,
          itemsCount: Number(params.itemsCount) || 1,
          createdBy: params.createdBy || params.initiatedBy || 'Store Incharge',
          branchName: params.branchName,
          portalUrl: params.portalUrl,
        });
        text = `SGPC Store: New Purchase Indent ${params.poNumber} submitted.`;
        break;
      }

      case 'sendPOBranchAuthorizedNotification': {
        subject = `SGPC Store: Purchase Order ${params.poNumber} Authorized by Branch`;
        html = buildPOBranchAuthorizedEmailHtml({
          poNumber: params.poNumber,
          vendorName: params.vendorName,
          totalAmount: Number(params.totalAmount || params.estimatedTotal) || 0,
          authorizedBy: params.authorizedBy,
          branchName: params.branchName,
          portalUrl: params.portalUrl,
        });
        text = `SGPC Store: PO ${params.poNumber} authorized by branch.`;
        break;
      }

      case 'sendPOFinalExecutiveSanctionNotification': {
        subject = `SGPC Executive Order: Final Sanction Granted for Purchase Order ${params.poNumber}`;
        html = buildPOFinalExecutiveSanctionEmailHtml({
          poNumber: params.poNumber,
          vendorName: params.vendorName,
          vendorEmail: params.vendorEmail,
          totalAmount: Number(params.totalAmount || params.sanctionedAmount) || 0,
          presidentSecretaryName: params.presidentSecretaryName || params.executiveAuthority || 'President / Secretary',
          branchName: params.branchName,
          deliveryTerms: params.deliveryTerms,
          portalUrl: params.portalUrl,
        });
        text = `SGPC Executive Order: Final Sanction Granted for PO ${params.poNumber}.`;
        break;
      }

      case 'sendPOStoreReceiptNotification': {
        subject = `SGPC Store Receipt: Goods Received for PO ${params.poNumber}`;
        html = buildPOStoreReceiptEmailHtml({
          initiatorName: params.initiatorName || 'Store Incharge',
          poNumber: params.poNumber,
          vendorName: params.vendorName,
          receivedDate: params.receivedDate,
          grnNumber: params.grnNumber || params.invoiceNumber || `GRN-${Date.now()}`,
          branchName: params.branchName,
          portalUrl: params.portalUrl,
        });
        text = `SGPC Store Receipt: Goods Received for PO ${params.poNumber}.`;
        break;
      }

      case 'sendPaymentConfirmationNotification': {
        subject = `SGPC Payment Advice: Payment Processed for PO ${params.poNumber}`;
        html = buildPaymentConfirmationEmailHtml({
          recipientName: params.recipientName || params.vendorName,
          poNumber: params.poNumber,
          amount: Number(params.amount || params.amountPaid) || 0,
          paymentMode: params.paymentMode,
          transactionRef: params.transactionRef || params.voucherNumber || `TXN-${Date.now()}`,
          paymentDate: params.paymentDate,
          branchName: params.branchName,
          portalUrl: params.portalUrl,
        });
        text = `SGPC Payment Advice: Payment of ₹${params.amount || params.amountPaid} processed.`;
        break;
      }

      case 'sendStoreStockIssuanceNotification': {
        subject = `SGPC Store: Goods Issuance - ${params.itemName}`;
        html = buildStoreStockIssuanceEmailHtml({
          itemName: params.itemName,
          quantity: Number(params.quantity || params.itemCount) || 0,
          issuedTo: params.issuedTo || params.recipientDepartment || 'Department Staff',
          balanceRemaining: Number(params.balanceRemaining) || 0,
          issuedBy: params.issuedBy || 'Store Incharge',
          branchName: params.branchName,
          remarks: params.remarks,
          portalUrl: params.portalUrl,
        });
        text = `SGPC Store: Stock Issued for ${params.itemName}.`;
        break;
      }

      case 'sendLowStockCriticalAlertNotification': {
        subject = `SGPC Store Critical Alert: Low Stock Warning for ${params.itemName}`;
        html = buildLowStockCriticalAlertEmailHtml({
          itemName: params.itemName,
          currentQuantity: Number(params.currentQuantity) || 0,
          minStockLevel: Number(params.minStockLevel || params.minThreshold) || 0,
          branchName: params.branchName,
          storeKeeperName: params.storeKeeperName,
          portalUrl: params.portalUrl,
        });
        text = `SGPC Store Alert: Item ${params.itemName} has reached critical low quantity (${params.currentQuantity}).`;
        break;
      }

      case 'sendGrantSanctionNotification': {
        subject = `SGPC Grants Directive: Grant Sanction Order for ${params.grantName || params.beneficiaryName}`;
        html = buildGrantSanctionOrderEmailHtml({
          grantName: params.grantName || params.beneficiaryName,
          sanctionedAmount: Number(params.sanctionedAmount) || 0,
          branchName: params.branchName,
          sanctionedBy: params.sanctionedBy,
          purpose: params.purpose,
          portalUrl: params.portalUrl,
        });
        text = `SGPC Grants: Sanction Order for ₹${params.sanctionedAmount}.`;
        break;
      }

      case 'sendGrantPurchasePermissionNotification': {
        subject = `SGPC Grants Directive: Purchase Permission for ${params.grantName || params.institutionName}`;
        html = buildGrantPurchasePermissionEmailHtml({
          permissionId: params.permissionId || params.permissionOrderNumber || `PERM-${Date.now()}`,
          grantName: params.grantName || params.institutionName,
          allowedAmount: Number(params.allowedAmount || params.approvedAmount) || 0,
          sanctionedBy: params.sanctionedBy || params.authorizedBy,
          validUntil: params.validUntil,
          branchName: params.branchName,
          portalUrl: params.portalUrl,
        });
        text = `SGPC Grants: Purchase Permission for ₹${params.allowedAmount || params.approvedAmount}.`;
        break;
      }

      case 'sendEmailInvitation': {
        subject = `Invitation to join SGPC Ledger: ${(params.role || 'Staff').toUpperCase()}`;
        html = `<div style="font-family:sans-serif;color:#333;"><h2>Welcome to SGPC Ledger</h2><p>You have been invited to join the system as a <strong>${params.role}</strong>.</p><p><strong>Branch:</strong> ${params.branch || 'Central Branch'}</p><p><a href="${params.portalUrl || 'https://www.sgpcledger.org/login'}">Click here to accept the invitation and set up your account.</a></p></div>`;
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

    if (!toEmail || !toEmail.includes('@')) {
      return NextResponse.json({ success: false, error: 'Valid recipient email required.' }, { status: 400 });
    }

    // If Super Admin has defined custom template subject / body, interpolate params
    if (activeTemplate && activeTemplate.subject && activeTemplate.bodyHtml) {
      const customSub = interpolateWorkflowTemplate(activeTemplate.subject, params);
      const customHtml = interpolateWorkflowTemplate(activeTemplate.bodyHtml, params);
      if (customSub && customSub.trim()) subject = customSub;
      if (customHtml && customHtml.trim()) html = customHtml;
    }

    // Pass resolved credentials explicitly so delivery works even after a server restart
    const dispatchResult = await dispatchRealLiveEmail({
      toEmail,
      subject,
      html,
      text: text || subject,
      fromName,
      fromEmail,
      accessToken: params.senderGmailAccessToken,
      user: activeCreds.user,
      pass: activeCreds.pass,
      host: activeCreds.host,
      port: activeCreds.port,
    });

    // Log generated message into audit trail for Super Admin inspection and editing
    await logGeneratedWorkflowEmail({
      workflowId: action,
      action,
      toEmail,
      recipientName: params.employeeName || params.recipientName,
      subject,
      html,
      text: text || subject,
      status: dispatchResult.success ? 'SENT' : 'FAILED',
      error: dispatchResult.error || null,
      metadata: {
        messageId: dispatchResult.messageId,
        transport: dispatchResult.transport,
      },
    });

    return NextResponse.json(dispatchResult);

  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message || 'Internal API Error' }, { status: 500 });
  }
}
