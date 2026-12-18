import fs from 'fs';
import path from 'path';
import { getAdminDb } from './firebase-admin';
import { dispatchRealLiveEmail, getActiveSmtpCredentialsAsync } from './smtp';

export type WorkflowCategory = 'hr' | 'finance' | 'procurement' | 'security';

export interface WorkflowTemplateVariable {
  key: string;
  label: string;
  example: string;
}

export interface WorkflowSmtpTemplate {
  id: string;
  category: WorkflowCategory;
  name: string;
  punjabi: string;
  description: string;
  punjabiDesc: string;
  enabled: boolean;
  subject: string;
  bodyHtml: string;
  bodyText?: string;
  variables: WorkflowTemplateVariable[];
}

export interface WorkflowEmailLog {
  id: string;
  workflowId: string;
  action: string;
  toEmail: string;
  recipientName?: string;
  subject: string;
  html: string;
  text?: string;
  status: 'SENT' | 'FAILED' | 'MUTED' | 'EDITED_RESENT';
  timestamp: string;
  metadata?: Record<string, unknown>;
  editedBy?: string;
  editedAt?: string;
  error?: string | null;
}

export interface WorkflowSmtpSettings {
  globalSmtpEnabled: boolean;
  templates: Record<string, WorkflowSmtpTemplate>;
  updatedAt?: string;
  updatedBy?: string;
}

const LOCAL_TEMPLATES_FILE = path.join(process.cwd(), 'src', 'lib', 'workflow-smtp-templates.json');
const LOCAL_LOGS_FILE = path.join(process.cwd(), 'src', 'lib', 'local-workflow-email-logs.json');

// Default SGPC Institutional Templates
export const DEFAULT_WORKFLOW_TEMPLATES: Record<string, WorkflowSmtpTemplate> = {
  // HR & PAYROLL
  sendLeaveStatusNotification: {
    id: 'sendLeaveStatusNotification',
    category: 'hr',
    name: 'Leave Status Notification',
    punjabi: 'ਛੁੱਟੀ ਦੀ ਪ੍ਰਵਾਨਗੀ ਜਾਂ ਰੱਦ ਹੋਣ ਦੀ ਸੂਚਨਾ',
    description: 'Triggered when a staff leave request is approved, rejected, or updated.',
    punjabiDesc: 'ਜਦੋਂ ਕਿਸੇ ਕਰਮਚਾਰੀ ਦੀ ਛੁੱਟੀ ਦੀ ਅਰਜ਼ੀ ਪ੍ਰਵਾਨ ਜਾਂ ਰੱਦ ਕੀਤੀ ਜਾਂਦੀ ਹੈ।',
    enabled: true,
    subject: 'SGPC Leave Update: Leave Request {{status}} for {{employeeName}}',
    bodyHtml: `
<div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0;">
  <div style="background: linear-gradient(135deg, #1e293b, #0f172a); padding: 24px; text-align: center; color: #ffffff;">
    <p style="margin: 0; font-size: 11px; letter-spacing: 2px; color: #fbbf24; font-weight: 700;">ੴ ਵਾਹਿਗੁਰੂ ਜੀ ਕੀ ਫਤਹਿ॥</p>
    <h1 style="margin: 8px 0 0 0; font-size: 20px; font-weight: 800; letter-spacing: -0.5px;">ਸ਼੍ਰੋਮਣੀ ਗੁਰਦੁਆਰਾ ਪ੍ਰਬੰਧਕ ਕਮੇਟੀ</h1>
    <p style="margin: 4px 0 0 0; font-size: 12px; color: #94a3b8;">Human Resources & Personnel Directorate</p>
  </div>
  <div style="padding: 32px 24px;">
    <h2 style="margin: 0 0 16px 0; font-size: 18px; color: #0f172a; font-weight: 700;">ਵਾਹਿਗੁਰੂ ਜੀ ਕਾ ਖਾਲਸਾ, ਵਾਹਿਗੁਰੂ ਜੀ ਕੀ ਫਤਹਿ॥</h2>
    <p style="font-size: 14px; color: #475569; line-height: 1.6; margin: 0 0 20px 0;">Dear <strong>{{employeeName}}</strong>, your leave application has been formally reviewed and registered with status: <strong style="color: #2563eb;">{{status}}</strong>.</p>
    <table style="width: 100%; border-collapse: collapse; margin-bottom: 24px; font-size: 13px;">
      <tr style="border-bottom: 1px solid #f1f5f9;"><td style="padding: 10px 0; color: #64748b;">Leave Type:</td><td style="padding: 10px 0; color: #0f172a; font-weight: 600; text-align: right;">{{leaveType}}</td></tr>
      <tr style="border-bottom: 1px solid #f1f5f9;"><td style="padding: 10px 0; color: #64748b;">Duration:</td><td style="padding: 10px 0; color: #0f172a; font-weight: 600; text-align: right;">{{startDate}} to {{endDate}} ({{totalDays}} Days)</td></tr>
      <tr style="border-bottom: 1px solid #f1f5f9;"><td style="padding: 10px 0; color: #64748b;">Reviewing Officer:</td><td style="padding: 10px 0; color: #0f172a; font-weight: 600; text-align: right;">{{approverName}}</td></tr>
      <tr style="border-bottom: 1px solid #f1f5f9;"><td style="padding: 10px 0; color: #64748b;">Branch / Institution:</td><td style="padding: 10px 0; color: #0f172a; font-weight: 600; text-align: right;">{{branchName}}</td></tr>
    </table>
    <div style="background-color: #f8fafc; border-left: 4px solid #3b82f6; padding: 12px 16px; border-radius: 4px; font-size: 12px; color: #475569;">
      <strong>Official Note:</strong> {{remarks}}
    </div>
  </div>
  <div style="background-color: #f8fafc; padding: 16px; text-align: center; border-top: 1px solid #e2e8f0; font-size: 11px; color: #64748b;">
    Sri Amritsar Sahib, Punjab • SGPC Institutional ERP Ledger
  </div>
</div>
    `.trim(),
    variables: [
      { key: 'employeeName', label: 'Employee Name', example: 'Harpreet Singh' },
      { key: 'status', label: 'Status (Approved/Rejected)', example: 'Approved' },
      { key: 'leaveType', label: 'Leave Type', example: 'Casual Leave' },
      { key: 'startDate', label: 'Start Date', example: '2026-10-01' },
      { key: 'endDate', label: 'End Date', example: '2026-10-03' },
      { key: 'totalDays', label: 'Total Days', example: '3' },
      { key: 'approverName', label: 'Approver Name', example: 'Secretary Sahib' },
      { key: 'branchName', label: 'Branch Name', example: 'Sri Darbar Sahib' },
      { key: 'remarks', label: 'Remarks / Reason', example: 'Sanctioned under annual staff quota.' },
    ],
  },

  sendSalaryRejectionNotification: {
    id: 'sendSalaryRejectionNotification',
    category: 'hr',
    name: 'Payroll Audit Salary Rejection',
    punjabi: 'ਤਨਖਾਹ ਰਿਕਾਰਡ ਆਡਿਟ ਇਤਰਾਜ਼ / ਵਾਪਸੀ ਸੂਚਨਾ',
    description: 'Triggered when salary calculation or payroll record is rejected by audit/approver.',
    punjabiDesc: 'ਜਦੋਂ ਆਡਿਟ ਜਾਂ ਮੁੱਖ ਦਫ਼ਤਰ ਵੱਲੋਂ ਕਿਸੇ ਤਨਖਾਹ ਰਿਕਾਰਡ ਵਿੱਚ ਇਤਰਾਜ਼ ਲਗਾਇਆ ਜਾਵੇ।',
    enabled: true,
    subject: 'SGPC Payroll Audit: Salary Record Returned for {{employeeName}} ({{monthName}} {{year}})',
    bodyHtml: `
<div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 12px; overflow: hidden; border: 1px solid #fee2e2;">
  <div style="background: linear-gradient(135deg, #991b1b, #7f1d1d); padding: 24px; text-align: center; color: #ffffff;">
    <p style="margin: 0; font-size: 11px; letter-spacing: 2px; color: #fecaca; font-weight: 700;">ੴ ਵਾਹਿਗੁਰੂ ਜੀ ਕੀ ਫਤਹਿ॥</p>
    <h1 style="margin: 8px 0 0 0; font-size: 20px; font-weight: 800;">Payroll Audit Clearance Notice</h1>
    <p style="margin: 4px 0 0 0; font-size: 12px; color: #fca5a5;">Central Accounts & Internal Audit Directorate</p>
  </div>
  <div style="padding: 32px 24px;">
    <p style="font-size: 14px; color: #374151; line-height: 1.6; margin: 0 0 20px 0;">The monthly salary record for <strong>{{employeeName}}</strong> (Code: <code>{{employeeCode}}</code>) for period <strong>{{monthName}} {{year}}</strong> has been returned with audit remarks.</p>
    <div style="background-color: #fef2f2; border: 1px solid #fecaca; border-radius: 8px; padding: 16px; margin-bottom: 20px;">
      <p style="margin: 0 0 8px 0; font-size: 12px; font-weight: 700; color: #991b1b; text-transform: uppercase;">Audit Objection / Reason:</p>
      <p style="margin: 0; font-size: 13px; color: #7f1d1d; font-weight: 600;">{{reason}}</p>
    </div>
    <table style="width: 100%; border-collapse: collapse; font-size: 13px;">
      <tr style="border-bottom: 1px solid #f1f5f9;"><td style="padding: 8px 0; color: #6b7280;">Net Salary Amount:</td><td style="padding: 8px 0; text-align: right; font-weight: 700;">₹{{netSalary}}</td></tr>
      <tr style="border-bottom: 1px solid #f1f5f9;"><td style="padding: 8px 0; color: #6b7280;">Auditing Officer:</td><td style="padding: 8px 0; text-align: right; font-weight: 600;">{{reviewerName}}</td></tr>
      <tr style="border-bottom: 1px solid #f1f5f9;"><td style="padding: 8px 0; color: #6b7280;">Branch:</td><td style="padding: 8px 0; text-align: right; font-weight: 600;">{{branchName}}</td></tr>
    </table>
  </div>
</div>
    `.trim(),
    variables: [
      { key: 'employeeName', label: 'Employee Name', example: 'Gurpreet Singh' },
      { key: 'employeeCode', label: 'Employee Code', example: 'EMP-1049' },
      { key: 'monthName', label: 'Month', example: 'October' },
      { key: 'year', label: 'Year', example: '2026' },
      { key: 'netSalary', label: 'Net Salary', example: '38,500' },
      { key: 'reason', label: 'Audit Reason', example: 'Leave deduction discrepancy on biometric record.' },
      { key: 'reviewerName', label: 'Reviewer Name', example: 'Chief Accounts Officer' },
      { key: 'branchName', label: 'Branch Name', example: 'Section 4 Head Office' },
    ],
  },

  sendPayrollBatchDisbursalNotification: {
    id: 'sendPayrollBatchDisbursalNotification',
    category: 'hr',
    name: 'Payroll Batch Disbursal Directive',
    punjabi: 'ਤਨਖਾਹ ਬੈਚ ਜਾਰੀ ਕਰਨ ਦਾ ਹੁਕਮ',
    description: 'Triggered when a monthly salary batch is sanctioned and disbursed to staff bank accounts.',
    punjabiDesc: 'ਜਦੋਂ ਮਹੀਨਾਵਾਰ ਤਨਖਾਹ ਬੈਚ ਪ੍ਰਵਾਨ ਹੋ ਕੇ ਬੈਂਕ ਖਾਤਿਆਂ ਵਿੱਚ ਜਾਰੀ ਕੀਤਾ ਜਾਂਦਾ ਹੈ।',
    enabled: true,
    subject: 'SGPC Finance Directive: Payroll Batch Disbursed ({{monthName}} {{year}}) - {{branchName}}',
    bodyHtml: `
<div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 12px; overflow: hidden; border: 1px solid #d1fae5;">
  <div style="background: linear-gradient(135deg, #065f46, #047857); padding: 24px; text-align: center; color: #ffffff;">
    <p style="margin: 0; font-size: 11px; letter-spacing: 2px; color: #a7f3d0; font-weight: 700;">ੴ ਵਾਹਿਗੁਰੂ ਜੀ ਕੀ ਫਤਹਿ॥</p>
    <h1 style="margin: 8px 0 0 0; font-size: 20px; font-weight: 800;">Payroll Batch Disbursal Sanction</h1>
    <p style="margin: 4px 0 0 0; font-size: 12px; color: #6ee7b7;">Institutional Treasury & Bank Transfer Division</p>
  </div>
  <div style="padding: 32px 24px;">
    <p style="font-size: 14px; color: #1f2937; line-height: 1.6; margin: 0 0 20px 0;">Official notice of salary disbursal execution for <strong>{{monthName}} {{year}}</strong> at <strong>{{branchName}}</strong>.</p>
    <div style="background-color: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 8px; padding: 20px; text-align: center; margin-bottom: 24px;">
      <p style="margin: 0; font-size: 11px; text-transform: uppercase; font-weight: 700; color: #065f46; letter-spacing: 1px;">Total Disbursed Net Amount</p>
      <p style="margin: 8px 0 0 0; font-size: 28px; font-weight: 900; color: #047857;">₹{{totalNetSalary}}</p>
      <p style="margin: 4px 0 0 0; font-size: 12px; color: #059669;">Disbursed to {{totalStaff}} staff members</p>
    </div>
    <p style="font-size: 12px; color: #6b7280; margin: 0;">Authorized & Sanctioned By: <strong>{{sanctionedBy}}</strong></p>
  </div>
</div>
    `.trim(),
    variables: [
      { key: 'monthName', label: 'Month', example: 'October' },
      { key: 'year', label: 'Year', example: '2026' },
      { key: 'branchName', label: 'Branch Name', example: 'Sri Anandpur Sahib' },
      { key: 'totalStaff', label: 'Total Staff Count', example: '142' },
      { key: 'totalNetSalary', label: 'Total Net Salary', example: '42,85,600' },
      { key: 'sanctionedBy', label: 'Sanctioning Authority', example: 'Secretary Finance' },
    ],
  },

  // FINANCE & ACCOUNTS
  sendAdvanceSummarySanctionNotification: {
    id: 'sendAdvanceSummarySanctionNotification',
    category: 'finance',
    name: 'Advance Requisition Sanction Order',
    punjabi: 'ਕਰਮਚਾਰੀ ਪੇਸ਼ਗੀ (ਐਡਵਾਂਸ) ਪ੍ਰਵਾਨਗੀ ਹੁਕਮ',
    description: 'Triggered when staff advance payment requisitions are formally approved.',
    punjabiDesc: 'ਜਦੋਂ ਕਰਮਚਾਰੀਆਂ ਦੀ ਪੇਸ਼ਗੀ ਰਕਮ ਸੰਸਥਾ ਵੱਲੋਂ ਪ੍ਰਵਾਨ ਕੀਤੀ ਜਾਂਦੀ ਹੈ।',
    enabled: true,
    subject: 'SGPC Accounts Directive: Advance Summary Sanction Order ({{periodName}}) - {{branchName}}',
    bodyHtml: `
<div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 12px; overflow: hidden; border: 1px solid #e0e7ff;">
  <div style="background: linear-gradient(135deg, #3730a3, #4338ca); padding: 24px; text-align: center; color: #ffffff;">
    <p style="margin: 0; font-size: 11px; letter-spacing: 2px; color: #c7d2fe; font-weight: 700;">ੴ ਵਾਹਿਗੁਰੂ ਜੀ ਕੀ ਫਤਹਿ॥</p>
    <h1 style="margin: 8px 0 0 0; font-size: 20px; font-weight: 800;">Advance Payment Sanction Order</h1>
    <p style="margin: 4px 0 0 0; font-size: 12px; color: #a5b4fc;">Central Finance & Audit Commission</p>
  </div>
  <div style="padding: 32px 24px;">
    <p style="font-size: 14px; color: #374151; line-height: 1.6; margin: 0 0 20px 0;">Advance requisitions summary for <strong>{{periodName}}</strong> at <strong>{{branchName}}</strong> has been reviewed and sanctioned.</p>
    <div style="display: flex; gap: 12px; margin-bottom: 20px;">
      <div style="flex: 1; background: #f8fafc; padding: 16px; border-radius: 8px; border: 1px solid #e2e8f0; text-align: center;">
        <span style="font-size: 11px; color: #64748b; font-weight: 600;">Requisitions</span>
        <h3 style="margin: 6px 0 0 0; font-size: 20px; color: #0f172a;">{{totalRequisitions}}</h3>
      </div>
      <div style="flex: 1; background: #f8fafc; padding: 16px; border-radius: 8px; border: 1px solid #e2e8f0; text-align: center;">
        <span style="font-size: 11px; color: #64748b; font-weight: 600;">Sanctioned Total</span>
        <h3 style="margin: 6px 0 0 0; font-size: 20px; color: #4338ca;">₹{{totalSanctionedAmount}}</h3>
      </div>
    </div>
    <p style="font-size: 12px; color: #6b7280; margin: 0;">Authorized & Sanctioned By: <strong>{{sanctionedBy}}</strong></p>
  </div>
</div>
    `.trim(),
    variables: [
      { key: 'periodName', label: 'Period / Month', example: 'October 2026' },
      { key: 'branchName', label: 'Branch Name', example: 'Amritsar Central' },
      { key: 'totalRequisitions', label: 'Total Count', example: '12' },
      { key: 'totalSanctionedAmount', label: 'Sanctioned Amount', example: '1,45,000' },
      { key: 'sanctionedBy', label: 'Sanctioned By', example: 'Head Accountant' },
    ],
  },

  sendBudgetAllocationNotification: {
    id: 'sendBudgetAllocationNotification',
    category: 'finance',
    name: 'Budget Allocation Approval Notice',
    punjabi: 'ਬਜਟ ਅਲਾਟਮੈਂਟ ਪ੍ਰਵਾਨਗੀ ਸੂਚਨਾ',
    description: 'Triggered when a budget head allocation is approved or adjusted.',
    punjabiDesc: 'ਜਦੋਂ ਕਿਸੇ ਮੱਦ (Budget Head) ਦਾ ਬਜਟ ਪ੍ਰਵਾਨ ਜਾਂ ਸੋਧਿਆ ਜਾਵੇ।',
    enabled: true,
    subject: 'SGPC Finance Notice: Budget Allocation Approved - {{headName}}',
    bodyHtml: `
<div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0;">
  <div style="background: linear-gradient(135deg, #1e3a8a, #172554); padding: 24px; text-align: center; color: #ffffff;">
    <p style="margin: 0; font-size: 11px; letter-spacing: 2px; color: #93c5fd; font-weight: 700;">ੴ ਵਾਹਿਗੁਰੂ ਜੀ ਕੀ ਫਤਹਿ॥</p>
    <h1 style="margin: 8px 0 0 0; font-size: 20px; font-weight: 800;">Budget Allocation Sanction</h1>
    <p style="margin: 4px 0 0 0; font-size: 12px; color: #bfdbfe;">Institutional Budget & Planning Directorate</p>
  </div>
  <div style="padding: 32px 24px;">
    <p style="font-size: 14px; color: #334155; line-height: 1.6; margin: 0 0 20px 0;">Official allocation granted for budget head: <strong>{{headName}}</strong> (Category: {{category}}).</p>
    <table style="width: 100%; border-collapse: collapse; font-size: 13px; margin-bottom: 20px;">
      <tr style="border-bottom: 1px solid #f1f5f9;"><td style="padding: 10px 0; color: #64748b;">Sanctioned Amount:</td><td style="padding: 10px 0; font-size: 16px; font-weight: 800; color: #1e3a8a; text-align: right;">₹{{preapprovedAmount}}</td></tr>
      <tr style="border-bottom: 1px solid #f1f5f9;"><td style="padding: 10px 0; color: #64748b;">Fiscal Year:</td><td style="padding: 10px 0; font-weight: 600; text-align: right;">{{fiscalYear}}</td></tr>
      <tr style="border-bottom: 1px solid #f1f5f9;"><td style="padding: 10px 0; color: #64748b;">Branch / Institution:</td><td style="padding: 10px 0; font-weight: 600; text-align: right;">{{branchName}}</td></tr>
      <tr style="border-bottom: 1px solid #f1f5f9;"><td style="padding: 10px 0; color: #64748b;">Allocating Authority:</td><td style="padding: 10px 0; font-weight: 600; text-align: right;">{{allocatingAuthority}}</td></tr>
    </table>
  </div>
</div>
    `.trim(),
    variables: [
      { key: 'headName', label: 'Budget Head Name', example: 'Langar Rasad & Provisions' },
      { key: 'category', label: 'Category', example: 'Religious & Welfare' },
      { key: 'preapprovedAmount', label: 'Allocated Amount', example: '50,00,000' },
      { key: 'fiscalYear', label: 'Fiscal Year', example: '2026-2027' },
      { key: 'branchName', label: 'Branch Name', example: 'Sri Fatehgarh Sahib' },
      { key: 'allocatingAuthority', label: 'Allocating Authority', example: 'Budget Committee' },
    ],
  },

  // PROCUREMENT & STORE
  sendPOFinalExecutiveSanctionNotification: {
    id: 'sendPOFinalExecutiveSanctionNotification',
    category: 'procurement',
    name: 'Purchase Order Final Executive Sanction',
    punjabi: 'ਖ਼ਰੀਦ ਆਰਡਰ ਅੰਤਿਮ ਪ੍ਰਵਾਨਗੀ ਹੁਕਮ',
    description: 'Triggered when a high-value purchase order receives final executive clearance from President/Secretary.',
    punjabiDesc: 'ਜਦੋਂ ਪ੍ਰਧਾਨ/ਸਕੱਤਰ ਸਾਹਿਬ ਵੱਲੋਂ ਖ਼ਰੀਦ ਆਰਡਰ ਨੂੰ ਅੰਤਿਮ ਪ੍ਰਵਾਨਗੀ ਦਿੱਤੀ ਜਾਵੇ।',
    enabled: true,
    subject: 'SGPC Executive Order: Final Sanction Granted for Purchase Order {{poNumber}}',
    bodyHtml: `
<div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 12px; overflow: hidden; border: 1px solid #fef3c7;">
  <div style="background: linear-gradient(135deg, #78350f, #92400e); padding: 24px; text-align: center; color: #ffffff;">
    <p style="margin: 0; font-size: 11px; letter-spacing: 2px; color: #fde68a; font-weight: 700;">ੴ ਵਾਹਿਗੁਰੂ ਜੀ ਕੀ ਫਤਹਿ॥</p>
    <h1 style="margin: 8px 0 0 0; font-size: 20px; font-weight: 800;">Executive Purchase Sanction</h1>
    <p style="margin: 4px 0 0 0; font-size: 12px; color: #fef08a;">Office of the Executive Secretariat</p>
  </div>
  <div style="padding: 32px 24px;">
    <p style="font-size: 14px; color: #374151; line-height: 1.6; margin: 0 0 20px 0;">Executive clearance granted for Purchase Order: <strong>{{poNumber}}</strong> in favor of vendor <strong>{{vendorName}}</strong>.</p>
    <table style="width: 100%; border-collapse: collapse; font-size: 13px; margin-bottom: 20px;">
      <tr style="border-bottom: 1px solid #fef3c7;"><td style="padding: 10px 0; color: #78350f;">Sanctioned Total:</td><td style="padding: 10px 0; font-size: 16px; font-weight: 800; color: #92400e; text-align: right;">₹{{totalAmount}}</td></tr>
      <tr style="border-bottom: 1px solid #fef3c7;"><td style="padding: 10px 0; color: #78350f;">Branch / Gurdwara:</td><td style="padding: 10px 0; font-weight: 600; text-align: right;">{{branchName}}</td></tr>
      <tr style="border-bottom: 1px solid #fef3c7;"><td style="padding: 10px 0; color: #78350f;">Delivery Terms:</td><td style="padding: 10px 0; font-weight: 600; text-align: right;">{{deliveryTerms}}</td></tr>
      <tr style="border-bottom: 1px solid #fef3c7;"><td style="padding: 10px 0; color: #78350f;">Executive Authority:</td><td style="padding: 10px 0; font-weight: 600; text-align: right;">{{presidentSecretaryName}}</td></tr>
    </table>
  </div>
</div>
    `.trim(),
    variables: [
      { key: 'poNumber', label: 'PO Number', example: 'PO-2026-0891' },
      { key: 'vendorName', label: 'Vendor Name', example: 'Amritsar Steel Fabricators' },
      { key: 'totalAmount', label: 'Total Amount', example: '3,85,000' },
      { key: 'branchName', label: 'Branch Name', example: 'General Store Central' },
      { key: 'deliveryTerms', label: 'Delivery Terms', example: 'Within 15 days at site' },
      { key: 'presidentSecretaryName', label: 'Executive Authority', example: 'Secretary SGPC' },
    ],
  },

  sendLowStockCriticalAlertNotification: {
    id: 'sendLowStockCriticalAlertNotification',
    category: 'procurement',
    name: 'Critical Low Stock Warning',
    punjabi: 'ਸਟੋਰ ਵਿੱਚ ਵਸਤੂ ਘੱਟਣ ਦੀ ਗੰਭੀਰ ਚੇਤਾਵਨੀ',
    description: 'Triggered when inventory level falls below defined re-order threshold.',
    punjabiDesc: 'ਜਦੋਂ ਸਟੋਰ ਵਿੱਚ ਕਿਸੇ ਲੋੜੀਂਦੀ ਵਸਤੂ ਦਾ ਸਟਾਕ ਮਿਥੀ ਸੀਮਾ ਤੋਂ ਘੱਟ ਜਾਵੇ।',
    enabled: true,
    subject: 'SGPC Store Critical Alert: Low Stock Warning for {{itemName}}',
    bodyHtml: `
<div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 12px; overflow: hidden; border: 1px solid #fed7aa;">
  <div style="background: linear-gradient(135deg, #c2410c, #9a3412); padding: 24px; text-align: center; color: #ffffff;">
    <p style="margin: 0; font-size: 11px; letter-spacing: 2px; color: #ffedd5; font-weight: 700;">ੴ ਵਾਹਿਗੁਰੂ ਜੀ ਕੀ ਫਤਹਿ॥</p>
    <h1 style="margin: 8px 0 0 0; font-size: 20px; font-weight: 800;">Inventory Threshold Warning</h1>
    <p style="margin: 4px 0 0 0; font-size: 12px; color: #fed7aa;">Central Store & Supply Chain Management</p>
  </div>
  <div style="padding: 32px 24px;">
    <p style="font-size: 14px; color: #374151; line-height: 1.6; margin: 0 0 20px 0;">Item <strong>{{itemName}}</strong> at <strong>{{branchName}}</strong> has dropped below the minimum critical buffer level.</p>
    <div style="display: flex; gap: 12px; margin-bottom: 20px;">
      <div style="flex: 1; background: #fff7ed; padding: 16px; border-radius: 8px; border: 1px solid #fed7aa; text-align: center;">
        <span style="font-size: 11px; color: #9a3412; font-weight: 600;">Remaining Balance</span>
        <h3 style="margin: 6px 0 0 0; font-size: 22px; color: #c2410c;">{{currentQuantity}}</h3>
      </div>
      <div style="flex: 1; background: #fff7ed; padding: 16px; border-radius: 8px; border: 1px solid #fed7aa; text-align: center;">
        <span style="font-size: 11px; color: #9a3412; font-weight: 600;">Minimum Required</span>
        <h3 style="margin: 6px 0 0 0; font-size: 22px; color: #431407;">{{minStockLevel}}</h3>
      </div>
    </div>
    <p style="font-size: 12px; color: #6b7280; margin: 0;">Store Keeper In-charge: <strong>{{storeKeeperName}}</strong></p>
  </div>
</div>
    `.trim(),
    variables: [
      { key: 'itemName', label: 'Item Name', example: 'Desi Ghee (Tin 15kg)' },
      { key: 'branchName', label: 'Branch Name', example: 'Sri Harmandir Sahib Store' },
      { key: 'currentQuantity', label: 'Current Quantity', example: '14 Tins' },
      { key: 'minStockLevel', label: 'Minimum Buffer', example: '50 Tins' },
      { key: 'storeKeeperName', label: 'Store Keeper', example: 'Bhai Avtar Singh' },
    ],
  },

  // SECURITY, USER ONBOARDING & BIOMETRICS
  sendEmailInvitation: {
    id: 'sendEmailInvitation',
    category: 'security',
    name: 'Institutional Staff Onboarding Invitation',
    punjabi: 'ਸਟਾਫ਼ ਖਾਤਾ ਸੱਦਾ-ਪੱਤਰ (ਆਨਬੋਰਡਿੰਗ)',
    description: 'Triggered when a new administrator, branch manager, or staff user is invited.',
    punjabiDesc: 'ਜਦੋਂ ਕਿਸੇ ਨਵੇਂ ਕਰਮਚਾਰੀ ਜਾਂ ਪ੍ਰਬੰਧਕ ਨੂੰ ਸਿਸਟਮ ਵਰਤੋਂ ਲਈ ਸੱਦਾ ਭੇਜਿਆ ਜਾਵੇ।',
    enabled: true,
    subject: 'SGPC Ledger: Official Invitation to join as {{role}} - {{branch}}',
    bodyHtml: `
<div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0;">
  <div style="background: linear-gradient(135deg, #1e293b, #0f172a); padding: 24px; text-align: center; color: #ffffff;">
    <p style="margin: 0; font-size: 11px; letter-spacing: 2px; color: #fbbf24; font-weight: 700;">ੴ ਵਾਹਿਗੁਰੂ ਜੀ ਕੀ ਫਤਹਿ॥</p>
    <h1 style="margin: 8px 0 0 0; font-size: 20px; font-weight: 800;">ਸ਼੍ਰੋਮਣੀ ਗੁਰਦੁਆਰਾ ਪ੍ਰਬੰਧਕ ਕਮੇਟੀ</h1>
    <p style="margin: 4px 0 0 0; font-size: 12px; color: #94a3b8;">Institutional ERP Ledger Platform</p>
  </div>
  <div style="padding: 32px 24px;">
    <h2 style="margin: 0 0 16px 0; font-size: 18px; color: #0f172a; font-weight: 700;">ਜੀ ਆਇਆਂ ਨੂੰ (Welcome)</h2>
    <p style="font-size: 14px; color: #475569; line-height: 1.6; margin: 0 0 20px 0;">You have been officially invited to access the SGPC Institutional ERP Ledger platform in capacity of <strong>{{role}}</strong> at <strong>{{branch}}</strong>.</p>
    <div style="text-align: center; margin: 28px 0;">
      <a href="{{portalUrl}}" style="display: inline-block; background-color: #2563eb; color: #ffffff; text-decoration: none; padding: 14px 28px; border-radius: 8px; font-weight: 700; font-size: 14px; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);">Accept Official Invitation</a>
    </div>
    <p style="font-size: 12px; color: #94a3b8; text-align: center; margin: 0;">Link valid for official staff activation only.</p>
  </div>
</div>
    `.trim(),
    variables: [
      { key: 'role', label: 'Assigned Role', example: 'Branch Manager' },
      { key: 'branch', label: 'Branch / Gurdwara', example: 'Sri Damdama Sahib' },
      { key: 'portalUrl', label: 'Portal Link', example: 'https://www.sgpcledger.org/login' },
    ],
  },

  sendBiometricAnomalyAlert: {
    id: 'sendBiometricAnomalyAlert',
    category: 'security',
    name: 'Biometric Attendance Exception Alert',
    punjabi: 'ਬਾਇਓਮੈਟ੍ਰਿਕ ਹਾਜ਼ਰੀ ਅਸੰਗਤਤਾ ਚੇਤਾਵਨੀ',
    description: 'Triggered when biometric machine records late arrivals, punch mismatches, or missing logs.',
    punjabiDesc: 'ਜਦੋਂ ਬਾਇਓਮੈਟ੍ਰਿਕ ਮਸ਼ੀਨ ਰਾਹੀਂ ਹਾਜ਼ਰੀ ਵਿੱਚ ਦੇਰੀ ਜਾਂ ਗ਼ੈਰ-ਹਾਜ਼ਰੀ ਦਰਜ ਹੋਵੇ।',
    enabled: true,
    subject: 'SGPC Biometric Alert: Attendance Irregularity Recorded for {{employeeName}}',
    bodyHtml: `
<div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 12px; overflow: hidden; border: 1px solid #fed7aa;">
  <div style="background: linear-gradient(135deg, #7c2d12, #9a3412); padding: 24px; text-align: center; color: #ffffff;">
    <p style="margin: 0; font-size: 11px; letter-spacing: 2px; color: #fed7aa; font-weight: 700;">ੴ ਵਾਹਿਗੁਰੂ ਜੀ ਕੀ ਫਤਹਿ॥</p>
    <h1 style="margin: 8px 0 0 0; font-size: 20px; font-weight: 800;">Biometric Attendance Alert</h1>
    <p style="margin: 4px 0 0 0; font-size: 12px; color: #ffedd5;">Automated Hardware Webhook Telemetry</p>
  </div>
  <div style="padding: 32px 24px;">
    <p style="font-size: 14px; color: #374151; line-height: 1.6; margin: 0 0 20px 0;">An attendance anomaly has been detected on biometric machine <strong>{{deviceSerial}}</strong> at <strong>{{branchName}}</strong>.</p>
    <table style="width: 100%; border-collapse: collapse; font-size: 13px; margin-bottom: 20px;">
      <tr style="border-bottom: 1px solid #ffedd5;"><td style="padding: 8px 0; color: #9a3412;">Staff Name:</td><td style="padding: 8px 0; font-weight: 700; text-align: right;">{{employeeName}} ({{employeeCode}})</td></tr>
      <tr style="border-bottom: 1px solid #ffedd5;"><td style="padding: 8px 0; color: #9a3412;">Timestamp:</td><td style="padding: 8px 0; font-weight: 600; text-align: right;">{{punchTime}}</td></tr>
      <tr style="border-bottom: 1px solid #ffedd5;"><td style="padding: 8px 0; color: #9a3412;">Exception Type:</td><td style="padding: 8px 0; font-weight: 700; color: #dc2626; text-align: right;">{{anomalyType}}</td></tr>
    </table>
  </div>
</div>
    `.trim(),
    variables: [
      { key: 'employeeName', label: 'Employee Name', example: 'Bhai Jaswant Singh' },
      { key: 'employeeCode', label: 'Employee Code', example: 'EMP-2041' },
      { key: 'deviceSerial', label: 'Device / IP', example: 'ESSL-BIO-04 (192.168.1.200)' },
      { key: 'branchName', label: 'Branch Name', example: 'Central Accounts Office' },
      { key: 'punchTime', label: 'Punch Time', example: '2026-10-01 10:45 AM' },
      { key: 'anomalyType', label: 'Anomaly Type', example: 'Late Arrival (Grace Exceeded)' },
    ],
  },
};

// In-memory runtime cache for templates and logs
let cachedSettings: WorkflowSmtpSettings | null = null;
let cachedLogs: WorkflowEmailLog[] = [];

/**
 * Reads settings from Firestore first, falls back to local file, then defaults
 */
export async function getWorkflowSmtpSettings(): Promise<WorkflowSmtpSettings> {
  if (cachedSettings) return cachedSettings;

  const settings: WorkflowSmtpSettings = {
    globalSmtpEnabled: true,
    templates: { ...DEFAULT_WORKFLOW_TEMPLATES },
  };

  // 1. Try local JSON
  try {
    if (fs.existsSync(LOCAL_TEMPLATES_FILE)) {
      const content = fs.readFileSync(LOCAL_TEMPLATES_FILE, 'utf-8');
      const parsed = JSON.parse(content);
      if (parsed && typeof parsed.globalSmtpEnabled === 'boolean') {
        settings.globalSmtpEnabled = parsed.globalSmtpEnabled;
      }
      if (parsed && parsed.templates) {
        settings.templates = { ...settings.templates, ...parsed.templates };
      }
    }
  } catch (err) {
    console.warn('[WorkflowSmtp] Local file read warning:', err);
  }

  // 2. Try Firestore
  try {
    const adminDb = getAdminDb();
    if (adminDb) {
      const snap = await adminDb.collection('system_settings').doc('workflow_smtp_templates').get();
      if (snap.exists) {
        const cloudData = snap.data() as any;
        if (typeof cloudData.globalSmtpEnabled === 'boolean') {
          settings.globalSmtpEnabled = cloudData.globalSmtpEnabled;
        }
        if (cloudData.templates) {
          settings.templates = { ...settings.templates, ...cloudData.templates };
        }
      }
    }
  } catch (err) {
    console.warn('[WorkflowSmtp] Firestore read warning:', err);
  }

  cachedSettings = settings;
  return settings;
}

/**
 * Saves settings to Firestore and local JSON
 */
export async function saveWorkflowSmtpSettings(
  newSettings: Partial<WorkflowSmtpSettings>,
  updatedBy?: string
): Promise<WorkflowSmtpSettings> {
  const current = await getWorkflowSmtpSettings();
  const merged: WorkflowSmtpSettings = {
    globalSmtpEnabled: typeof newSettings.globalSmtpEnabled === 'boolean' ? newSettings.globalSmtpEnabled : current.globalSmtpEnabled,
    templates: { ...current.templates, ...(newSettings.templates || {}) },
    updatedAt: new Date().toISOString(),
    updatedBy: updatedBy || 'super-admin',
  };

  cachedSettings = merged;

  // 1. Write local file
  try {
    fs.writeFileSync(LOCAL_TEMPLATES_FILE, JSON.stringify(merged, null, 2), 'utf-8');
  } catch (err) {
    console.warn('[WorkflowSmtp] Failed writing local templates file:', err);
  }

  // 2. Write to Firestore
  try {
    const adminDb = getAdminDb();
    if (adminDb) {
      await adminDb.collection('system_settings').doc('workflow_smtp_templates').set(merged, { merge: true });
    }
  } catch (err) {
    console.warn('[WorkflowSmtp] Failed updating Firestore templates:', err);
  }

  return merged;
}

/**
 * Interpolate placeholders like {{employeeName}} into text/html
 */
export function interpolateWorkflowTemplate(
  templateStr: string,
  params: Record<string, unknown>
): string {
  if (!templateStr) return '';
  return templateStr.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, key) => {
    const val = params[key];
    return val !== undefined && val !== null ? String(val) : '';
  });
}

/**
 * Record a generated or received email into the audit trail
 */
export async function logGeneratedWorkflowEmail(log: Omit<WorkflowEmailLog, 'id' | 'timestamp'>): Promise<WorkflowEmailLog> {
  const fullLog: WorkflowEmailLog = {
    ...log,
    id: `wfl_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    timestamp: new Date().toISOString(),
  };

  // In-memory prepend
  cachedLogs.unshift(fullLog);
  if (cachedLogs.length > 200) cachedLogs = cachedLogs.slice(0, 200);

  // Local file
  try {
    let diskLogs: WorkflowEmailLog[] = [];
    if (fs.existsSync(LOCAL_LOGS_FILE)) {
      diskLogs = JSON.parse(fs.readFileSync(LOCAL_LOGS_FILE, 'utf-8') || '[]');
    }
    diskLogs.unshift(fullLog);
    if (diskLogs.length > 200) diskLogs = diskLogs.slice(0, 200);
    fs.writeFileSync(LOCAL_LOGS_FILE, JSON.stringify(diskLogs, null, 2), 'utf-8');
  } catch (err) {
    console.warn('[WorkflowSmtp] Local log write warning:', err);
  }

  // Cloud Firestore
  try {
    const adminDb = getAdminDb();
    if (adminDb) {
      await adminDb.collection('workflow_email_logs').doc(fullLog.id).set(fullLog);
    }
  } catch (err) {
    console.warn('[WorkflowSmtp] Firestore log write warning:', err);
  }

  return fullLog;
}

/**
 * Retrieve recent email logs for Super Admin audit & editing
 */
export async function getRecentWorkflowEmailLogs(limitCount = 60): Promise<WorkflowEmailLog[]> {
  // Try Firestore first
  try {
    const adminDb = getAdminDb();
    if (adminDb) {
      const snap = await adminDb.collection('workflow_email_logs').orderBy('timestamp', 'desc').limit(limitCount).get();
      if (!snap.empty) {
        const logs = snap.docs.map((d) => d.data() as WorkflowEmailLog);
        cachedLogs = logs;
        return logs;
      }
    }
  } catch (err) {
    console.warn('[WorkflowSmtp] Firestore read logs warning:', err);
  }

  // Fallback to local file
  try {
    if (fs.existsSync(LOCAL_LOGS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(LOCAL_LOGS_FILE, 'utf-8') || '[]');
      cachedLogs = Array.isArray(parsed) ? parsed.slice(0, limitCount) : [];
      return cachedLogs;
    }
  } catch (err) {
    console.warn('[WorkflowSmtp] Local read logs warning:', err);
  }

  return cachedLogs.slice(0, limitCount);
}

/**
 * Super Admin edits a received or generated message and immediately re-dispatches it!
 */
export async function editAndDispatchWorkflowMessage(params: {
  logId?: string;
  toEmail: string;
  subject: string;
  html: string;
  text?: string;
  editedBy: string;
}): Promise<{ success: boolean; messageId?: string; error?: string | null; log?: WorkflowEmailLog }> {
  const activeCreds = await getActiveSmtpCredentialsAsync();

  const dispatchResult = await dispatchRealLiveEmail({
    toEmail: params.toEmail,
    subject: params.subject,
    html: params.html,
    text: params.text || params.subject,
    fromName: 'SGPC Ledger Central Dispatch',
    fromEmail: activeCreds.fromEmail || activeCreds.user,
    user: activeCreds.user,
    pass: activeCreds.pass,
    host: activeCreds.host,
    port: activeCreds.port,
  });

  const updatedLog = await logGeneratedWorkflowEmail({
    workflowId: 'super_admin_custom_override',
    action: 'edit_and_resend',
    toEmail: params.toEmail,
    subject: params.subject,
    html: params.html,
    text: params.text,
    status: dispatchResult.success ? 'EDITED_RESENT' : 'FAILED',
    editedBy: params.editedBy,
    editedAt: new Date().toISOString(),
    error: dispatchResult.error || null,
    metadata: {
      originalLogId: params.logId,
      dispatchedVia: dispatchResult.transport,
    },
  });

  return {
    success: dispatchResult.success,
    messageId: dispatchResult.messageId,
    error: dispatchResult.error,
    log: updatedLog,
  };
}
