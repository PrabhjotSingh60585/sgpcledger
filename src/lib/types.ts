'use client';

export type Role = {
  id: string;
  name: string;
  description: string;
  permissions: string[];
  userId: string;
  branchId: string;
};

export type Shift = {
  id: string;
  userId: string;
  branchId: string;
  name: string;
  timing: string;
  isLocked?: boolean;
};

export type TeamMember = {
  id: string;
  name: string;
  email: string;
  role: string;
  designation?: string;
  systemRole?: string;
  secondaryRole?: 'none' | 'superadmin' | 'admin' | 'branch' | 'user' | null;
  createdBy: string;
  branchId: string;
  assignedDuties?: { [key: string]: boolean };
  granularPermissions?: GranularPermissionMap;
  signatureURL?: string;
  assignedPresetId?: string;
  mustChangePassword?: boolean;
  isTemporaryPassword?: boolean;
  temporaryPassword?: string;
  adminId?: string;
  inviteStatus?: 'pending' | 'active' | 'revoked';
  invitedAt?: string;
  inviteExpiresAt?: string;
  status?: 'active' | 'suspended' | 'deleted';
  employeeId?: string;
  linkedEmployeeDocId?: string;
  twoFactorEnabled?: boolean;
  branchCode?: string;
  staffCategory?: string;
  signupCode?: string;
  verificationStatus?: 'verified' | 'pending_verification' | 'unlinked';
  verificationRemarks?: string;
};

export type NotificationType = 'info' | 'success' | 'warning' | 'error';

export type Notification = {
  id: string;
  userId: string;
  title: string;
  message: string;
  type: NotificationType;
  createdAt: string;
  read: boolean;
};

export type AuditAction =
  | 'SIGN_IN'
  | 'FAILED_SIGN_IN'
  | 'SIGN_OUT'
  | 'PASSWORD_CHANGED'
  | 'PASSWORD_RESET'
  | 'USER_CREATED'
  | 'USER_DELETED'
  | 'USER_SUSPENDED'
  | 'USER_REACTIVATED'
  | 'PERMISSION_CHANGED'
  | 'BRANCH_CREATED'
  | 'BRANCH_PERMISSION_CHANGED'
  | 'UNAUTHORIZED_ACCESS_ATTEMPT'
  | 'SESSION_REVOKED'
  | 'INVITATION_SENT'
  | 'INVITATION_REVOKED'
  | 'TEMP_PASSWORD_LOGIN'
  | 'ADMIN_CREATED'
  | 'ADMIN_DISABLED'
  | 'CONFIG_CHANGED'
  | 'MFA_ENABLED'
  | 'APPROVAL_DECISION'
  | 'EXECUTIVE_ACCESS'
  | 'EXECUTIVE_RECORD_CREATED'
  | 'EXECUTIVE_RECORD_EDITED'
  | 'EXECUTIVE_APPROVAL_GRANTED'
  | 'EXECUTIVE_APPROVAL_REJECTED'
  | 'EXECUTIVE_APPROVAL_RETURNED';

export type AuditLogEntry = {
  id: string;
  timestamp: string;
  userId: string;
  userName?: string;
  userEmail?: string;
  role?: UserProfile['role'];
  userRole?: string;
  branchId?: string | null;
  adminId?: string | null;
  action: AuditAction | string;
  resource?: string;
  resourceId?: string;
  success?: boolean;
  ipAddress?: string;
  sessionId?: string;
  details?: Record<string, unknown>;
};

export type Branch = {
  id: string;
  branchId: string;
  branchCode?: string;
  code?: string;
  branchName: string;
  name?: string;
  city?: string;
  branchType: 'Gurdwara' | 'Hospital' | 'School/College' | 'Section Office' | 'Store Depot' | 'Other';
  contactEmail?: string;
  contactPhone?: string;
  headOfBranch?: string;
  principalName?: string;
  principalEmail?: string;
  principalPhone?: string;
  principalEmployeeId?: string;
  principalUserId?: string;
  principalRegistrationStatus?: 'not_started' | 'pending_verification' | 'verified' | 'rejected';
  coordinatorName?: string;
  coordinatorEmail?: string;
  coordinatorPhone?: string;
  coordinatorEmployeeId?: string;
  profileCompletedAt?: string;
  maxCashInHandLimit?: number;
  monthlyDisbursementBudget?: number;
  maxStaffQuota?: number;
  status: 'active' | 'suspended' | 'audit_lock' | 'closed';
  dispatchPrefix?: string;
  adminId?: string;
  createdAt?: string;
  createdBy?: string;
};

export type UserProfile = {
  uid: string;
  id?: string;
  name?: string;
  displayName?: string;
  email?: string;
  createdAt?: string;
  phone?: string;
  phoneNumber?: string;
  department?: string;
  photoURL?: string;
  signatureURL?: string;
  subheader?: string;
  role?: 'superadmin' | 'super-admin' | 'admin' | 'principal' | 'executive' | 'secretary_education' | 'assistant_director' | 'head_office' | 'branch' | 'branch_manager' | 'user' | 'hr' | 'payroll_officer' | 'staff' | 'student';
  secondaryRole?: 'none' | 'superadmin' | 'admin' | 'executive' | 'assistant_director' | 'head_office' | 'branch' | 'user';
  designation?: string;
  staffCategory?: string;
  employeeId?: string;
  branchId?: string;
  branchCode?: string;
  branchName?: string;
  schoolName?: string;
  principalName?: string;
  principalEmail?: string;
  principalPhone?: string;
  principalEmployeeId?: string;
  principalUserId?: string;
  principalRegistrationStatus?: 'not_started' | 'pending_verification' | 'verified' | 'rejected';
  coordinatorName?: string;
  coordinatorEmail?: string;
  coordinatorPhone?: string;
  coordinatorEmployeeId?: string;
  branchProfileCompletedAt?: string;
  adminId?: string;
  governedBranchIds?: string[];
  createdBy?: string;
  assignedPresetId?: string;
  signupCode?: string;
  studentId?: string;
  siblingGroupVerified?: boolean;
  siblingGroupId?: string;
  studentAccessCode?: string;
  studentPasswordSet?: boolean;
  mustSetStudentPassword?: boolean;
  signupRedeemedAt?: string;
  mustChangePassword?: boolean;
  isTemporaryPassword?: boolean;
  temporaryPassword?: string;
  invitedBy?: string;
  invitedAt?: string;
  inviteExpiresAt?: string;
  inviteStatus?: 'pending' | 'active' | 'revoked';
  status?: 'active' | 'suspended' | 'deleted';
  suspendedAt?: string;
  suspendedBy?: string;
  deletedAt?: string;
  deletedBy?: string;
  lastLoginAt?: string;
  lastLoginIp?: string;
  sessionRevocationTime?: number;
  selectedFont?: 'font-sans' | 'font-roboto' | 'font-punjabi' | 'font-serif';
  selectedFontSize?: 'small' | 'standard' | 'large' | 'extra-large';
  selectedTheme?: 'theme-blue' | 'theme-green' | 'theme-orange' | 'theme-purple' | 'theme-red' | 'theme-slate' | 'theme-rose' | 'theme-amber' | 'theme-emerald' | 'theme-indigo' | 'theme-cyan' | 'theme-zinc';
  salaryPdfSettings?: PdfSettings;
  employeeTableColumns?: Record<string, boolean>;
  defaultBankAccountIdForSummary?: string;
  devSettings?: {
    theme?: string;
    hardwareAcceleration?: boolean;
    fontSize?: number;
    disableFooterAnimation?: boolean;
    disableSidebarAnimation?: boolean;
    hideMaintenanceFolder?: boolean;
    hideSidebarMenu?: boolean;
    highDensityMode?: boolean;
    reducedMotion?: boolean;
  };
  keyboardShortcuts?: ShortcutConfigItem[];
  assignedDuties?: { [key: string]: boolean };
  granularPermissions?: GranularPermissionMap;
  dutyMatrix?: {
    canApproveSalaries?: boolean;
    canDisbursePayments?: boolean;
    canOverrideLeaves?: boolean;
    canSanctionPurchaseOrders?: boolean;
    canIssueStoreInventory?: boolean;
    canExportFinancialReports?: boolean;
    canManageUsers?: boolean;
  };
  subAdminScope?: 'Finance Admin' | 'HR & Payroll Admin' | 'Store & Inventory Admin' | 'None';
  linkedEmployeeDocId?: string;
  verificationStatus?: 'verified' | 'pending_verification' | 'unlinked';
  verificationRemarks?: string;
  gmailAuthorized?: boolean;
  gmailEmail?: string;
  gmailAccessToken?: string;
  appGmailUser?: string;
  reportLanguage?: 'English' | 'Punjabi';
  autoApplySignatures?: boolean;
  twoFactorEnabled?: boolean;
  twoFactorMethod?: 'gmail_otp' | 'google_authenticator';
  twoFactorSecret?: string;
  demoAccount?: boolean;
  demoDataMode?: 'filled' | 'empty';
  twoFactorConfirmedAt?: string;
  defaultFinancialYear?: string;
};

export type BudgetPdfColumnKey = 'sNo' | 'accountHead' | 'previousYear1' | 'previousYear2' | 'previousYear3' | 'q1' | 'q2' | 'q3' | 'q1q2q3' | 'q4' | 'fyTotal' | 'approved' | 'demand';
export type BudgetPdfColumnFormat = {
  widthPt?: number;
  heightPt?: number;
  paddingPt?: number;
  fontSizePt?: number;
  align?: 'left' | 'center' | 'right';
  visible?: boolean;
  bold?: boolean;
};

export type PdfSettings = {
  /** PDF-only per-column settings for the 13-column Approved Budget matrix. */
  budgetColumns?: Partial<Record<BudgetPdfColumnKey, BudgetPdfColumnFormat>>;
  fontSize: number;
  cellPadding: number;
  minCellHeight: number;
  isHeaderBold: boolean;
  nameColumnWidth: number;
  designationColumnWidth: number;
  contractColumnWidth: number;
  balanceColumnWidth: number;
  isAllTextBold: boolean;
  isAllTextCentered: boolean;
  srNoColumnWidth?: number;
  amountColumnWidth?: number;
  attendanceColumnWidth?: number;
  deductionColumnWidth?: number;
  netPayColumnWidth?: number;
  expenseDetailsColumnWidth?: number;
  descriptionColumnWidth?: number;
  paymentDateColumnWidth?: number;
  paymentAmountColumnWidth?: number;
  showExpenseDetails?: boolean;
  showDescription?: boolean;
  showRemarks?: boolean;
  salaryBoxSize?: 'compact' | 'standard' | 'spacious' | 'large';
  salaryBoxScale?: number;
  lineWidth?: number;
  showBalanceLeaves?: boolean;
  pageSize?: 'a4' | 'legal' | 'a3' | 'custom';
  orientation?: 'portrait' | 'landscape';
  customWidthPt?: number;
  customHeightPt?: number;
  pageMarginPt?: number;
  showQr?: boolean;
  showSignatures?: boolean;
  showFooter?: boolean;
  showWatermark?: boolean;
  repeatTableHeaders?: boolean;
  linkQuarterColumns?: boolean;
  footerNote?: string;
  presetName?: string;
};

export type Party = {
  id: string;
  name: string;
  type: 'Staff' | 'Vendor' | 'Contractor' | 'Department' | 'School' | 'College' | 'Budget Head' | 'Grant';
  category?: string;
  tabCategory?: 'vendors' | 'contractors' | 'staff' | 'staff_advance';
  linkedEmployeeId?: string;
  linkedStaffId?: string;
  userId: string;
  branchId: string;
  email?: string;
  phoneNumber?: string;
  address?: string;
  gstin?: string;
  pan?: string;
  srNo?: number;
  parentId?: string | null;
  nature?: 'Income' | 'Expense';
  preapprovedAmount?: number;
  utilizedAmount?: number;
  isLocked?: boolean;
  isActive?: boolean;
  status?: 'Pending' | 'Approved' | 'Rejected';
  // Enhanced Grant Hub Master Attributes
  sanctionedAmount?: number;
  receivedAmount?: number;
  allocatedAmount?: number;
  committedAmount?: number;
  fundingSource?: string;
  sanctionRef?: string;
  sanctionDate?: string;
  fiscalYear?: string;
  validityFrom?: string;
  validityTo?: string;
  restrictions?: string[];
  eligibleBranches?: string[];
  eligibleDepartments?: string[];
  grantClassification?: 'Restricted' | 'Unrestricted' | 'Endowment' | 'Special Project';
  ucRequired?: boolean;
  ucStatus?: 'Pending' | 'In Progress' | 'Submitted' | 'Verified';
  grantStatus?: 'Active' | 'Inactive' | 'Exhausted' | 'Expired' | 'Suspended';
  // Grant Management 3.0 Lifecycle, Sanction & Compliance Attributes
  grantCategoryCode?: 'SALARY_ASSISTANCE' | 'BUILDING_CONSTRUCTION' | 'BUILDING_MAINTENANCE' | 'INFRASTRUCTURE_EQUIPMENT' | 'SPECIAL_ASSISTANCE' | string;
  sgpcHeadCode?: string;
  punjabiTitle?: string;
  instalmentLimit?: number;
  instalmentsReleasedCount?: number;
  eligibleBudgetHeadIds?: string[];
  eligibleBudgetHeadNames?: string[];
  dispatchDocId?: string;
  dispatchLetterNo?: string;
  purposeKeywords?: string[];
  lifecycleStage?: 'Requested' | 'Sanctioned' | 'Partially Received' | 'Fully Received' | 'Under Utilisation' | 'Under Audit' | 'UC Submitted' | 'UC Accepted' | 'Closed';
  interestEarned?: number;
  refundedAmount?: number;
  carryForwardAmount?: number;
  closureRemarks?: string;
  closedAt?: string;
  closedBy?: string;
  multiSourceFunding?: {
    sgpcAssistance: number;
    ownFunds: number;
    donationsAndOthers: number;
  };
};

export interface GrantAllocation {
  id: string;
  grantId: string;
  grantName: string;
  targetBranchId: string;
  targetBranchName: string;
  allocationAmount: number;
  allocationDate: string;
  purpose: string;
  budgetHeadId?: string;
  sanctionRef?: string;
  approvedBy: string;
  approvedByName?: string;
  effectiveFiscalYear: string;
  status: 'Active' | 'Reversed' | 'Expired';
  notes?: string;
  createdAt: string;
}

export interface GrantBalanceBreakdown {
  grantId: string;
  grantName: string;
  classification: string;
  sanctionedAmount: number;
  receivedAmount: number;
  allocatedAmount: number;
  unallocatedAmount: number;
  committedAmount: number; // approved unpaid permissions/POs
  pendingPermissionsAmount: number; // pending requests
  actualExpenditure: number; // realized posted expenses (lifetime)
  paymentsMade: number; // paid expenses & POs (lifetime)
  periodActualExpenditure: number; // realized posted expenses inside the selected period
  periodPaymentsMade: number; // paid expenses & POs inside the selected period
  unspentCashBalance: number; // receivedAmount - paymentsMade
  availableUncommittedBalance: number; // receivedAmount - committedAmount - actualExpenditure
  billsAwaitingVerification: number;
  unverifiedAmount: number;
  paymentsAwaitingAuthorization: number;
  isOvercommitted: boolean;
  // Grant Management 3.0 Reconciled Financial Integrity Metrics
  receivableAssistance?: number; // sanctionedAmount - verifiedReceived
  outstandingLiabilities?: number; // actualExpenditure - paymentsMade
  availableSanctionedAllocation?: number; // sanctionedAmount - committedAmount - actualExpenditure
  pendingVerificationReceipts?: number; // advance receipts awaiting bank verification
  refundsTotal?: number;
  interestEarned?: number;
  salaryExpenditureTotal?: number;
  pendingSalaryLiabilities?: number;
  negativeBalanceAlert?: boolean;
  hasDiscrepancy?: boolean;
  discrepancyNotes?: string[];
  utilisationPercent?: number;
  lifecycleStage?: string;
  reconciledVoucherIds?: string[];
}

export type AdvanceProof = {
  dataUrl: string;
  fileType: string;
  fileName: string;
};

export type Advance = {
  id: string;
  type?: 'advance' | 'manual_credit' | 'arrears' | 'salary_advance';
  requestId: string;
  partyId: string;
  date: string;
  budget: string;
  purpose?: string;
  description: string;
  budgetHeadId?: string;
  amount: number;
  approvedAmount?: number;
  adjustedAmount: number;
  status: 'Draft' | 'IN_SUMMARY' | 'Approved' | 'Rejected' | 'Closed' | 'Pending' | 'Returned for Correction' | 'Disbursed' | 'Settled' | 'Returned' | 'Cancelled';
  remarks?: string;
  approvedBy?: string;
  approvedAt?: string;
  userId: string;
  branchId: string;
  bankAccountId?: string;
  bankAccountName?: string;
  underPrincipalApproval?: boolean;
  underSgpcPermission?: boolean;
  isGrantAdvance?: boolean;
  grantId?: string;
  instalmentNumber?: number;
  utrNumber?: string;
  bankEvidenceType?: 'Bank Statement' | 'Stamped Receipt' | 'Official Bank Email' | 'Imported Bank Entry' | 'Bank API' | string;
  bankEvidenceRef?: string;
  bankVerificationStatus?: 'Pending Verification' | 'Verified' | 'Disputed' | 'Reversed';
  bankVerifiedBy?: string;
  bankVerifiedAt?: string;
  recognitionType?: 'Advance Liability' | 'Recognised Income';
  voucherPostedId?: string;
  isLocked?: boolean;
  proofs?: AdvanceProof[];
  summaryId?: string;
  paymentMode?: 'Bank' | 'Cash' | 'Cheque' | string;
  settled?: boolean;
  balanceRemaining?: number;
  disbursedAmount?: number;
  cancelledAmount?: number;
  verifiedAdjustedAmount?: number;
  verifiedRefundAmount?: number;
  verifiedPayrollRecoveryAmount?: number;
  scheduledPayrollRecoveryAmount?: number;
  dueDate?: string;
  expectedSettlementDate?: string;
  rejectedAt?: string;
  rejectedBy?: string;
  rejectionReason?: string;
  carriedForwardFromId?: string;
  lastSettlementRef?: string;
  lastSettlementAt?: string;
  lastSettlementBy?: string;
  recoveryScheduleRef?: string;
  recoveryScheduledAt?: string;
  recoveryScheduledBy?: string;
  utilizationStatus?: 'Not submitted' | 'Evidence submitted' | 'Under review' | 'Approved' | 'Returned' | 'Disputed';
  financialYear?: string;
  tallyReconciled?: boolean;
  voucherNumber?: string;
  auditObjectionStatus?: string;
  isManualCredit?: boolean;
  isDeleted?: boolean;
  deleted?: boolean;
};

export type Expense = {
  id: string;
  poId?: string;
  partyId: string;
  budgetHeadId?: string;
  budgetHeadName?: string;
  date: string;
  description: string;
  amount: number;
  baseAmount?: number;
  taxType?: string;
  taxRate?: number;
  taxAmount?: number;
  billIds: string[];
  adjustments: { advanceId: string; amount: number }[];
  billStatus: 'Passed Bill' | 'Unpassed Bill';
  paymentMode: 'Bank' | 'Cash' | 'To be Paid';
  category?: string;
  userId: string;
  branchId: string;
  bankAccountId?: string | null;
  status: 'Draft' | 'With Storekeeper' | 'With Accountant' | 'With Branch Manager' | 'With Principal' | 'With Auditor' | 'With Secretary' | 'Pending' | 'Approved' | 'Rejected' | 'Returned for Correction' | string;
  autoAdjust?: boolean;
  srNo?: number;
  billNo?: string;
  firmName?: string;
  letterNo?: string;
  createdBy: string;
  isLocked?: boolean;
  grantId?: string;
  grantName?: string;
  purchasePermissionId?: string;
  verifiedGrnNumber?: string;
  linkedApprovalId?: string;
  proofUrl?: string;
  receiptUrl?: string;
  billProofUrl?: string;
  approvalHistory?: Array<{ fromStatus?: string; toStatus: string; actorUid: string; actorRole: string; actorName?: string; remarks?: string; createdAt: string }>;
};

export type StoreReceiptItem = {
  id?: string;
  poItemId?: string;
  name: string;
  orderedQuantity?: number;
  receivedQuantity: number;
  unit?: string;
  rate?: number;
  amount?: number;
  notes?: string;
};

export type StoreReceiptRecord = {
  id: string;
  receivedAt: string;
  grnNumber: string;
  stockRegisterFolio?: string;
  storeLocation?: string;
  receivedBy?: string;
  receivedByName?: string;
  conditionNotes?: string;
  items: StoreReceiptItem[];
  challanNumber?: string;
  challanDate?: string;
  deliveryCarrier?: string;
};

export type BillSupportingDocument = {
  id: string;
  type: 'invoice' | 'store_receipt' | 'delivery_challan' | 'purchase_order' | 'quotation' | 'inspection_note' | 'other';
  label?: string;
  url: string;
  fileType: string;
  fileName: string;
  uploadedBy: string;
  uploadedByName?: string;
  uploadedAt: string;
};

export type BillAuditAction = {
  id: string;
  action: 'UPLOADED' | 'DOCUMENT_ADDED' | 'DOCUMENT_REMOVED' | 'STORE_RECEIPT_ADDED' | 'PASSED' | 'REJECTED' | 'RETURNED';
  actorUid: string;
  actorRole: string;
  actorName?: string;
  remarks?: string;
  timestamp: string;
};

export type Bill = {
  id: string;
  expenseId: string;
  userId: string;
  branchId: string;
  url: string;
  fileType: string;
  fileName?: string;
  uploadDate: string;
  uploadedBy: string;
  uploadedByName?: string;
  status: 'Pending' | 'Passed' | 'Rejected' | 'Approved' | 'Draft' | string;
  billNumber?: string;
  vendorName?: string;
  vendorId?: string;
  budgetHeadId?: string;
  totalAmount?: number;
  billDate?: string;
  amount?: number;
  description?: string;
  // Unified Dossier fields
  storeReceiptStatus?: 'not_received' | 'partially_received' | 'fully_received';
  storeReceipts?: StoreReceiptRecord[];
  supportingDocuments?: BillSupportingDocument[];
  auditHistory?: BillAuditAction[];
};

export type BankSyncStatus = 'LIVE' | 'STALE' | 'NOT_CONNECTED' | 'SYNC_FAILED' | 'MANUAL_STATEMENT';

export type BankDetail = {
  id: string;
  userId: string;
  branchId: string;
  bankName: string;
  accountHolderName: string;
  accountNumber: string;
  ifscCode: string;
  accountType?: string;
  /** Institutional purpose; only Management Account is eligible for fee collection. */
  accountPurpose?: 'Management Account' | 'FDR' | 'Daily Expenses';
  /** Optional UPI VPA associated with this bank account. */
  upiId?: string;
  openingBalance?: number;
  isLocked?: boolean;
  statementFirstEntryDate?: string;
  statementLastEntryDate?: string;
  statementEndingBalance?: number;
  statementVerifiedAt?: string;
  statementSourceFile?: string;
  // Bank Authoritative Verification & Sync Metadata
  connectionStatus?: 'Connected' | 'Not Connected' | 'Degraded' | 'Pending Approval';
  syncStatus?: BankSyncStatus;
  bankReportedAvailableBalance?: number | null;
  bankReportedLedgerBalance?: number | null;
  bankReportedCurrency?: string;
  bankDataTimestamp?: string | null;
  lastSuccessfulSync?: string | null;
  syncErrorMessage?: string | null;
  provider?: 'AXIS_CORPORATE' | 'HDFC_CORPORATE' | 'MANUAL' | 'NONE';
  corporateClientId?: string;
  channelId?: string;
  isEncryptedCredentialsConfigured?: boolean;
  unreconciledDifference?: number;
  internalCalculatedBalance?: number;
};

export type Transaction = (Advance & { type: 'advance' }) | (Expense & { type: 'expense' });

export type SalaryCeilingRule = {
  id: string;
  fromDate?: string;
  toDate?: string;
  percentage?: number;
  ceilingCap: number;
};

export type EarningComponent = {
  id: string;
  name: string;
  isCustom: boolean;
  calculationType: 'Fixed' | 'Percentage';
  value: number;
  isAttendanceBased: boolean;
  isApplicable?: boolean;
  hasCeiling?: boolean;
  ceilingCap?: number;
  ceilingRules?: SalaryCeilingRule[];
};

export type DeductionComponent = {
  id: string;
  name: string;
  isCustom: boolean;
  calculationType: 'Fixed' | 'Percentage';
  value: number;
  isAttendanceBased: boolean;
  isApplicable?: boolean;
  hasCeiling?: boolean;
  ceilingCap?: number;
  ceilingRules?: SalaryCeilingRule[];
};

export type ContractType = string;

export type ContractTypeRecord = {
  id: string;
  name: string;
  description?: string;
  userId: string;
  branchId: string;
};

export const ALL_CONTRACT_TYPES: string[] = [
  'Regular',
  'Contract',
  '89 Days',
  'Part-Time',
  'Bill Mukta',
  'Tender',
  'Adhoc',
  'Guest Faculty',
  'Temporary',
  'Probation',
];

export type ContractIncrementRule = {
  enabled: boolean;
  type: 'Percentage' | 'Fixed';
  value: number;
};

export type SalaryStructure = {
  id: string;
  userId: string;
  branchId: string;
  revision?: number;
  name: string;
  paymentMode: 'Fully SGPC Paid' | 'Grant-in-Aid' | 'Bill Mukta';
  predefinedGovernmentShare?: number;
  predefinedSgpcShare?: number;
  adjustableGovernmentShare?: number;
  adjustableSgpcShare?: number;
  liabilityPercentage?: number;
  applyMaxSgpcShareToAll?: boolean;
  // Contract Type Increment Policy
  enableContractTypeIncrements?: boolean;
  eligibleContractTypesForIncrement?: ContractType[];
  contractTypeIncrementRules?: Partial<Record<ContractType, ContractIncrementRule>>;
  earnings: EarningComponent[];
  deductions: DeductionComponent[];
  isLocked?: boolean;
  isActive?: boolean;
};

export type EmployeeGroup = {
  id: string;
  name: string;
  userId: string;
  branchId: string;
  srNo?: number;
  calculationSource?: 'Basic Salary' | 'Daily Wage' | 'Monthly Rent' | 'Gross Salary' | 'Part-time';
  pdfSettings?: PdfSettings;
  isLocked?: boolean;
  proofs?: AdvanceProof[];
};

export type VanDetail = {
  id: string;
  vanNumber: string;
  routeNo?: string;
  amount: number;
  salaryStructureId?: string;
};

export type ExtraBenefit = {
  id: string;
  name: string;
  amount: number;
  type?: 'monthly' | 'yearly' | 'one-time' | 'percentage';
  remarks?: string;
};

export type IncrementCategory =
  | 'Annual Increment'
  | 'Promotion'
  | 'Pay Scale Revision'
  | 'Special Increment'
  | 'Stagnation Increment'
  | 'DA Hike'
  | 'Contractual Revision'
  | 'Other';

export type Increment = {
  id: string;
  date: string;
  previousAmount: number;
  newAmount: number;
  type: 'increase' | 'decrease';
  changeType: 'percentage' | 'fixed';
  changeValue: number;
  remarks?: string;
  effectiveDate: string;
  payScaleName?: string;
  previousPayScaleName?: string;
  grade?: string;
  previousGrade?: string;
  designation?: string;
  previousDesignation?: string;
  category?: IncrementCategory;
  orderNumber?: string;
  orderDate?: string;
  sanctionedBy?: string;
  recordedBy?: string;
  recordedByName?: string;
  extraBenefits?: ExtraBenefit[];
  extraBenefitsTotal?: number;
  newGrossAmount?: number;
  status?: 'Pending' | 'Approved' | 'Rejected' | 'Returned for Correction';
  isApproved?: boolean;
  approvedBy?: string;
  approvedByName?: string;
  approvedAt?: string;
};

export type Employee = {
  id: string;
  srNo?: number;
  title: 'Mr.' | 'Mrs.' | 'Ms.';
  name: string;
  groupId?: string;
  shiftId?: string;
  designation: string;
  salaryStructureId?: string;
  salaryStructureEffectiveDate?: string;
  salaryStructureAssignments?: SalaryStructureAssignment[];
  appointmentDate?: string;
  dateOfBirth?: string;
  endOfContractDate?: string;
  contractStartDate?: string;
  contractEndDate?: string;
  calculationSource: 'Basic Salary' | 'Daily Wage' | 'Monthly Rent' | 'Gross Salary' | 'Part-time';
  amount: number;
  payScaleName?: string;
  grade?: string;
  extraBenefits?: ExtraBenefit[];
  vanNumber?: string;
  vanNumbers?: string;
  fleet?: VanDetail[];
  workingDays?: number;
  contractType: string;
  status: 'Active' | 'Inactive' | 'Resigned' | 'Service Completed' | 'Terminated' | string;
  serviceCompletionDate?: string;
  statusRemarks?: string;
  createdBy: string;
  branchId: string;
  branchCode?: string;
  branchName?: string;
  displayName?: string;
  fullName?: string;
  employeeName?: string;
  userId?: string;
  accountNumber?: string;
  ifscCode?: string;
  allowedCL?: number;
  allowedML?: number;
  allowedOtherLeaves?: number;
  allowedLeavesPerMonth?: number;
  openingCLBalance?: number;
  openingMLBalance?: number;
  openingLWPBalance?: number;
  carriedForwardLeaves?: number;
  usedCL?: number;
  usedML?: number;
  remainingCL?: number;
  remainingML?: number;
  leaveBalanceYear?: number;
  leaveNotes?: string;
  description?: string;
  isLocked?: boolean;
  biometricId?: string;
  phoneNumber?: string;
  phone?: string;
  mobileNumber?: string;
  employeeId?: string;
  empCode?: string;
  role?: string;
  department?: string;
  category?: string;
  staffCategory?: string;
  employeeCategory?: 'Teaching' | 'Non-Teaching' | 'Administrative' | 'Support' | string;
  isTeacher?: boolean;
  groupName?: string;
  userEmail?: string;
  privateVanMobile?: string;
  contractorId?: string;
  increments?: Increment[];
  // SGPC Institutional Norm Fields
  fatherOrHusbandName?: string;
  motherName?: string;
  gender?: 'Male' | 'Female' | 'Other';
  bloodGroup?: string;
  maritalStatus?: 'Single' | 'Married' | 'Widowed' | 'Divorced';
  amritdhariStatus?: 'Amritdhari' | 'Non-Amritdhari' | 'Sehajdhari';
  aadhaarNumber?: string;
  panNumber?: string;
  epfUan?: string;
  esiNumber?: string;
  bankName?: string;
  bankBranch?: string;
  permanentAddress?: string;
  emergencyContact?: string;
  emergencyPhone?: string;
  highestQualification?: string;
  qualificationDetails?: string;
  joiningDate?: string;
  confirmationDate?: string;
  retirementDate?: string;
  appointmentOrderNo?: string;
  appointmentOrderDate?: string;
  photoUrl?: string;
  // Extended Faculty & Dossier Fields
  firstName?: string;
  middleName?: string;
  lastName?: string;
  spouseName?: string;
  nationality?: string;
  socialCategory?: 'General' | 'SC' | 'ST' | 'OBC' | 'EWS' | 'Other';
  differentlyAbled?: 'No' | 'Yes';
  alternateMobile?: string;
  contactDate?: string;
  personalEmail?: string;
  officialEmail?: string;
  email?: string;
  currentAddress?: string;
  facultyType?: 'Teaching' | 'Non-Teaching' | 'Administrative' | 'Support' | 'Driver';
  appointmentType?: 'Regular' | 'Contract' | 'Adhoc' | 'Part-Time' | '89 Days' | 'Guest' | 'Temporary';
  employmentNature?: 'Permanent' | 'Probation' | 'Temporary' | 'Contractual' | 'Tenure';
  subjects?: string[];
  primarySubject?: string;
  /** Class names assigned to this teacher from the Class Management roster. */
  teachingClasses?: string[];
  isDriver?: boolean;
  drivingLicenseNumber?: string;
  assignedVehicleId?: string;
  assignedVehicleRegistration?: string;
  assignedVehicleModel?: string;
  assignedRoute?: string;
  previousExperience?: string;
  remarks?: string;
  dossierStatus?: 'Draft' | 'Submitted' | 'Approved' | 'Review';
  verificationStatus?:
  | 'Unverified'
  | 'Staff ID Required'
  | 'Invitation Sent'
  | 'Awaiting Staff Submission'
  | 'Pending HR Verification'
  | 'Returned by HR'
  | 'Pending Branch Verification'
  | 'Returned by Branch'
  | 'Fully Verified'
  | 'Rejected'
  | 'verified' // legacy
  | 'pending_verification' // legacy
  | 'unlinked'; // legacy
  verificationStage?: 'Roster' | 'Staff_ID' | 'HR_Verification' | 'Branch_Verification' | 'Fully_Verified' | 'Rejected';
  verificationRemarks?: string;
  staffId?: string; // Canonical Staff ID code (e.g. SGPC-EMP-1001)
  invitationStatus?: 'Not Sent' | 'Invitation Sent' | 'Accepted' | 'Expired';
  invitationSentAt?: string;
  staffSubmittedAt?: string;
  hrVerifiedBy?: string;
  hrVerifiedByName?: string;
  hrVerifiedAt?: string;
  hrRemarks?: string;
  branchVerifiedBy?: string;
  branchVerifiedByName?: string;
  branchVerifiedAt?: string;
  branchRemarks?: string;
  verificationAuditTrail?: {
    action: string;
    performedBy: string;
    performedByName?: string;
    timestamp: string;
    fromStatus?: string;
    toStatus: string;
    remarks?: string;
  }[];
  eightyNineDayCycles?: EightyNineDayCycle[];
  // Branch-Prefixed Staff Signup Code
  signupCode?: string;
  signupCodeConsumed?: boolean;
  signupStatus?: 'Not Registered' | 'Registered' | 'Inactive';
  signupRedeemedAt?: string;
  signupRedeemedBy?: string;
  // Branch-Configured Permission Matrix
  assignedDuties?: { [key: string]: boolean };
  assignedPresetId?: string;
  granularPermissions?: GranularPermissionMap;
};

export type SalaryStructureAssignment = {
  id: string;
  salaryStructureId: string;
  fromDate: string;
  toDate?: string;
};

export type SalarySplitItem = {
  id: string;
  recipientName: string;
  bankName: string;
  accountNumber: string;
  ifscCode: string;
  splitType: 'percentage' | 'fixed';
  percentage?: number;
  amount: number;
  paymentMode: 'bank_transfer' | 'cheque' | 'neft_rtgs' | 'cash';
  purpose?: string;
};

export type SalarySplitConfig = {
  enabled: boolean;
  splits: SalarySplitItem[];
  totalSplitAmount: number;
  validationStatus: 'valid' | 'mismatch';
  difference: number;
};

export type Salary = {
  id: string;
  employeeId: string;
  branchId: string;
  month: number;
  year: number;
  totalDays: number;
  cl: number;
  ml: number;
  lwp: number;
  od?: number;
  hd?: number;
  breakDays?: number;
  attendanceSavedAt?: string;
  attendanceVerificationStatus?: 'verified' | 'unverified' | 'missing';
  attendanceLocked?: boolean;
  attendanceVerifiedAt?: string;
  attendanceVerifiedBy?: string;
  calcInputFingerprint?: string;
  payrollPreparedAt?: string;
  payrollQueueRequested?: boolean;
  exemptDays?: number;
  payableDays: number;
  baseAmount: number;
  basicSalary: number;
  calculationRoundingDecimals?: 0 | 2 | null;
  hra: number;
  da: number;
  medicalAllowance: number;
  advance: number;
  advanceDeduction?: number;
  totalDeductions?: number;
  totalEarnings?: number;
  otherAllowances: number;
  employerEpf: number;
  employerEsi: number;
  grossSalary: number;
  epfDeduction: number;
  esiDeduction: number;
  tdsDeduction: number;
  professionalTax: number;
  recovery: number;
  otherDeductions: number;
  netSalary: number;
  netPayable?: number;
  status: 'draft' | 'review' | 'submitted' | 'approved' | 'disbursed' | 'pending' | 'rejected' | 'returned_for_correction';
  auditRemarks?: string;
  isLocked?: boolean;
  isDisbursed?: boolean;
  disbursedAt?: string;
  disbursedBy?: string;
  disbursementVoucherId?: string;
  pendingReason?: string | null;
  createdBy: string;
  approvedBy?: string;
  approvedAt?: string;
  description?: string;
  showDescriptionOnSalaryBill?: boolean;
  showDescriptionOnAttendanceSheet?: boolean;
  forceZeroSalary?: boolean;
  adminCharge?: number;
  arrearsAmount?: number;
  arrearsType?: string | null;
  arrearsMonths?: number | null;
  arrearsRemarks?: string | null;
  arrearsPfApplicable?: boolean | null;
  hraValue?: number;
  daValue?: number;
  proofs?: AdvanceProof[];
  earnings?: EarningComponent[];
  deductions?: DeductionComponent[];
  salaryAdjustment?: {
    type: 'increase' | 'decrease';
    percentage: number;
    amount: number;
  } | null;
  salaryAdjustmentNewBaseAmount?: number | null;
  salaryIncrementAppliedAt?: string;
  fleetBreakdown?: { vanNumber: string; routeNo?: string; amount: number; daysWorked: number; amountPayable: number; tds: number; net: number }[];
  isHistoricalImport?: boolean;
  approvalStatus?: string;
  importedAt?: string;
  importedBy?: string;
  importBatchId?: string;
  rawHistoricalData?: Record<string, any>;
  splitSalary?: SalarySplitConfig | null;
};

export type LeaveRequest = {
  id: string;
  employeeId: string;
  branchId: string;
  staffSnapshot?: {
    staffId: string;
    name: string;
    designation: string;
    srNo?: number;
  };
  salarySnapshot?: {
    month: number;
    year: number;
    payableDays?: number;
    totalDays?: number;
    baseAmount?: number;
    basicSalary?: number;
    hra?: number;
    da?: number;
    medicalAllowance?: number;
    otherAllowances?: number;
    earnings?: { name: string; amount: number }[];
    grossSalary?: number;
    epfDeduction?: number;
    esiDeduction?: number;
    tdsDeduction?: number;
    professionalTax?: number;
    advanceDeduction?: number;
    recovery?: number;
    otherDeductions?: number;
    deductions?: { name: string; amount: number }[];
    totalDeductions?: number;
    employerEpf?: number;
    employerEsi?: number;
    netPayable: number;
  };
  startDate: string; // ISO
  endDate: string; // ISO
  type: 'CL' | 'ML' | 'LWP' | 'OD' | 'Unassigned';
  reason: string;
  status: 'Pending' | 'HR_Verified' | 'Approved' | 'Rejected';
  stage?: 'HR_Review' | 'Branch_Review' | 'Branch_Approval' | 'Approved' | 'Completed' | 'Rejected';
  requestedBy: string;
  hrVerifiedBy?: string;
  hrVerifiedAt?: string;
  hrRemarks?: string;
  approvedBy?: string;
  approvedAt?: string;
  finalApprovedBy?: string;
  finalApprovedAt?: string;
  rejectionReason?: string;
  createdAt: string; // ISO
  proofs?: AdvanceProof[];
  isHistorical?: boolean;
  academicYear?: string;
  referenceDocNo?: string;
  recordedBy?: string;
  leaveCount?: number;
  daysCount?: number;
  isOverriddenByBranch?: boolean;
  branchOverrideBy?: string;
  branchOverrideAt?: string;
  branchOverrideReason?: string;
};

export type StaffProfileUpdateRequest = {
  id: string;
  employeeId: string;
  employeeName: string;
  branchId: string;
  requestedBy: string;
  requesterEmail?: string;
  proposedChanges: Partial<Employee>;
  previousValues?: Partial<Employee>;
  reason?: string;
  status: 'Pending' | 'HR_Verified' | 'Approved' | 'Rejected';
  stage?: 'HR_Review' | 'Branch_Review' | 'Branch_Approval' | 'Approved' | 'Completed' | 'Rejected';
  hrVerifiedBy?: string;
  hrVerifiedAt?: string;
  hrRemarks?: string;
  approvedBy?: string;
  approvedAt?: string;
  rejectionReason?: string;
  createdAt: string; // ISO
};

export type BiometricRecord = {
  employeeId: string;
  name: string;
  date: string;
  sourceBiometricId?: string;
  inTime?: string;
  outTime?: string;
  workHours?: string;
  status?: string; // 'P' | 'HD' | 'OD' | 'CL' | 'ML' | 'LWP' | 'WO' | 'H'
  isHalfDay?: boolean;
  isOnDuty?: boolean;
  durationMinutes?: number;
  remarks?: string;
  /** Academic timetable periods this staff member covered as a substitute. */
  substitutionCoveredPeriods?: number;
  /** Academic timetable periods this staff member was relieved from. */
  substitutionRelievedPeriods?: number;
}

export type BiometricData = {
  userId: string;
  branchId: string;
  data: BiometricRecord[];
  updatedAt: string;
}

export type HolidayCategory = 'punjab_govt' | 'sgpc' | 'institutional' | 'national';

export interface HolidayItem {
  id: string;
  date: string; // YYYY-MM-DD
  name: string;
  category: HolidayCategory;
  description?: string;
}

export type HolidayData = {
  userId: string;
  branchId: string;
  holidays: string[];
  holidayItems?: HolidayItem[];
}

export interface EightyNineDayBreakDetail {
  date: string; // YYYY-MM-DD
  dayOfWeek: string;
  isWorkingDay: boolean;
  reason?: string;
}

export interface EightyNineDayCycle {
  cycleNumber: number;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD (89th day)
  totalCalendarDays: number; // 89
  breakStartDate: string; // YYYY-MM-DD
  breakEndDate: string; // YYYY-MM-DD
  breakWorkingDaysCount: number; // e.g. 2
  breakTotalCalendarDays: number;
  breakDetails: EightyNineDayBreakDetail[];
  nextCycleStartDate: string; // YYYY-MM-DD
  status: 'Completed' | 'Active' | 'In Break' | 'Upcoming';
  remainingActiveDays?: number;
  progressPercentage?: number;
}

export interface EightyNineDayScheduleConfig {
  startDate: string | Date;
  totalCycles?: number;
  breakWorkingDays?: number;
  customHolidays?: (HolidayItem | string)[];
  includeSgpcHolidays?: boolean;
  includePunjabGovtHolidays?: boolean;
}

export interface AttendanceTimeLimits {
  enforceTimeLimits?: boolean;
  maxInTime?: string; // e.g. "09:30" (Grace/Morning cutoff)
  halfDayInTimeCutoff?: string; // e.g. "11:00" (Late arrival after this is Half Day)
  minOutTime?: string; // e.g. "17:00" (Evening minimum departure time)
  minFullDayHours?: number; // e.g. 7 hours
  minHalfDayHours?: number; // e.g. 4 hours
}

export type StockCategory = {
  id: string;
  name: string;
  description: string;
  userId: string;
  branchId: string;
};

export type StockItem = {
  id: string;
  name: string;
  categoryId: string;
  quantity: number;
  unit: string;
  reorderLevel: number;
  userId: string;
  branchId: string;
};

export type StockLedgerEntry = {
  id: string;
  srNo: number;
  itemId: string;
  date: string;
  type: 'in' | 'out';
  quantity: number;
  balance: number;
  remarks: string;
  userId: string;
  branchId: string;
  proofs?: AdvanceProof[];
  sourceType?: 'purchase_order' | 'bill' | 'expense' | 'student_receipt' | 'maintenance_challan';
  sourceId?: string;
  sourceRef?: string;
};

export type Store = {
  id: string;
  name: string;
  description: string;
  userId: string;
  branchId: string;
};

export type StoreItem = {
  id: string;
  name: string;
  storeId: string;
  quantity: number;
  unit: string;
  reorderLevel: number;
  userId: string;
  branchId: string;
  adminApproved?: boolean;
  isLocked?: boolean;
  approvalStatus?: 'Draft' | 'Approved' | 'Pending' | 'Locked';
  approvedBy?: string;
  approvedAt?: string;
};

export type StoreLedgerEntry = {
  id: string;
  srNo: number;
  itemId: string;
  date: string;
  type: 'in' | 'out';
  quantity: number;
  balance: number;
  remarks: string;
  userId: string;
  branchId: string;
  proofs?: AdvanceProof[];
  sourceType?: 'purchase_order' | 'bill' | 'expense' | 'student_receipt' | 'maintenance_challan';
  sourceId?: string;
  sourceRef?: string;
};

export type AssetCategory =
  | 'Land & Buildings'
  | 'Gold, Silver & Sacred Artifacts'
  | 'Vehicles & Fleet'
  | 'Langar & Kitchen Machinery'
  | 'IT, Sound & Security Systems'
  | 'Furniture & Fixtures'
  | 'Electrical & Generator Systems'
  | 'Books & Historical Manuscripts'
  | 'General Equipment'
  | (string & {});

export type DepreciationMethod = 'Straight Line (SLM)' | 'Written Down Value (WDV)' | 'None / Non-Depreciating';

export type AssetStatus = 'Active / In Use' | 'Under Maintenance' | 'In Storage' | 'Disposed / Sold' | 'Written Off';

export interface AssetMaintenanceRecord {
  id: string;
  date: string;
  type: 'Preventive' | 'Repair' | 'Overhaul' | 'Inspection';
  cost: number;
  performedBy: string;
  notes: string;
  nextServiceDate?: string;
  invoiceNumber?: string;
  billId?: string;
  billNumber?: string;
  voucherNumber?: string;
  repairStatus?: 'Outward for Repair' | 'Inward Completed' | 'In Repair';
  outwardDate?: string;
  inwardDate?: string;
  gatePassNo?: string;
  linkedStoreItemId?: string;
  linkedStoreItemName?: string;
  stockQuantityOutward?: number;
  stockQuantityInward?: number;
  receiptNumber?: string;
  receiptUrl?: string;
}

export interface AssetCustodyEvent {
  id: string;
  type: 'Issued' | 'Returned' | 'Transferred' | 'Verified' | 'Disposal Proposed';
  at: string;
  custodianName: string;
  location: string;
  note: string;
  amount?: number;
  actorUid: string;
  actorName: string;
}

export interface FixedAsset {
  id: string;
  assetTag: string; // e.g. "SGPC-AST-2026-001"
  name: string;
  category: AssetCategory;
  description?: string;
  location: string; // Gurdwara / Building / Room
  custodianEmployeeId?: string;
  custodianName?: string;
  purchaseDate: string; // YYYY-MM-DD
  purchaseCost: number;
  salvageValue: number;
  usefulLifeYears: number;
  depreciationMethod: DepreciationMethod;
  depreciationRatePercentage?: number; // Optional override
  vendorId?: string;
  vendorName?: string;
  invoiceNumber?: string;
  status: AssetStatus;
  /** Locked assets keep their purchase date and are never removed by delete-all. */
  isLocked?: boolean;
  serialNumber?: string;
  qrCodeData?: string;
  custodyEvents?: AssetCustodyEvent[];
  maintenanceRecords?: AssetMaintenanceRecord[];
  disposalDate?: string;
  disposalAmount?: number;
  disposalReason?: string;
  warrantyExpiryDate?: string;
  branchId: string;
  createdBy: string;
  createdAt: string;
  updatedAt?: string;
}

export type PurchaseOrder = {
  id: string;
  branchId: string;
  budgetHeadId?: string;
  assignedToUserIds?: string[];
  createdAt: string;
  createdBy: string;
  status: 'Draft' | 'Submitted' | 'With Branch Manager' | 'Approved by Branch' | 'With Purchase Committee' | 'Pending Branch Tax Entry' | 'With Store' | 'Pending Final Branch Verification' | 'Rejected by Branch' | 'Paid' | 'Closed' | 'Pending Bill Review' | 'Awaiting Final Approval' | 'Approved' | 'Rejected by Admin' | 'Returned for Correction';
  items: { id: string; name: string; quantity: number; weight?: string; length?: string; estimatedAmount: number }[];
  purpose: string;
  /** Set when this order was raised for a fixed-asset repair (outward challan flow). */
  repairChallanId?: string;
  outwardChallanNumber?: string;
  outwardChallanDate?: string;
  fixedAssetId?: string;
  fixedAssetTag?: string;
  documents: { id: string; stage: string; type: string; url: string; uploadedBy: string; uploadedAt: string; fileName: string; fileType?: string; securityKeyVerified?: boolean; securityKeyVerifiedAt?: string; securityKeyExtracted?: string }[];
  purchaseDetails?: {
    vendorId: string;
    vendorName?: string;
    budgetHeadId?: string;
    billNumber: string;
    purchaseDate: string;
    items: { poItemId: string; name: string; quantity: number; rate: number }[];
    // GST, TDS & Tax Compliance (Items 6 & 7)
    gstin?: string;
    taxableValue?: number;
    cgst?: number;
    sgst?: number;
    igst?: number;
    cess?: number;
    tdsApplicable?: boolean;
    tdsSection?: string;
    tdsRate?: number;
    tdsAmount?: number;
    totalBillAmount?: number;
    taxExemptionReason?: string;
  };
  /** Predefined 3-member purchase committee appointed by Branch */
  committeeDetails?: {
    assignedAt: string;
    assignedBy: string;
    assignedByName?: string;
    members: Array<{
      userId: string;
      name: string;
      role?: string;
      designation?: string;
    }>;
    sanctionRemarks?: string;
  };
  /** Statutory Financial & Tax Data filled by Branch ("Adat" with GST & TDS) */
  branchTaxDetails?: {
    vendorId: string;
    vendorName: string;
    billNumber: string;
    purchaseDate: string;
    taxableValue: number;
    cgst: number;
    sgst: number;
    igst: number;
    cess: number;
    totalTax: number;
    tdsApplicable: boolean;
    tdsSection?: string;
    tdsRate?: number;
    tdsAmount?: number;
    netPayableAmount: number;
    taxExemptionReason?: string;
    verifiedSecurityKey: string;
    enteredAt: string;
    enteredBy: string;
    enteredByName?: string;
  };
  storeDetails?: { 
    receivedAt: string; 
    grnNumber: string; 
    stockRegisterFolio?: string;
    storeLocation?: string;
    receivedBy?: string;
    receivedByName?: string;
    conditionNotes?: string;
    verifiedSecurityKey?: string;
    receiptOcrReviewedAt?: string;
    receiptOcrReviewedBy?: string;
    receiptFrontDocumentId?: string;
    receiptBackDocumentId?: string;
    items: { poItemId: string; name: string; receivedQuantity: number; notes: string }[] 
  };
  /** Consolidated Single Serial PDF Dossier metadata */
  compiledDossier?: {
    compiledAt: string;
    compiledBy: string;
    compiledByName?: string;
    dossierPdfUrl?: string;
    documentSerialOrder: string[];
    verifiedByBranch: boolean;
    verifiedByBranchAt?: string;
    verifiedByBranchName?: string;
    forwardedToAdminAt?: string;
    adminApprovalThreshold: '< ₹5,000' | '>= ₹5,000';
  };
  reviewDetails?: { reviewedBy: string; reviewedAt: string; notes: string };
  approvalDetails?: { approvedBy: string; approvedAt: string; remarks: string };
  // Student-Strength Capped Purchase Delegation (SGPC Resolution)
  studentCappedDetails?: {
    verifiedStudentCount: number;
    categoryTier: 'Category A' | 'Category B' | 'Category C' | 'Category D';
    tierMaxLimit: number;
    requiresHeadOfficeSanction: boolean;
    excessAmount?: number;
    permissionLetterSource?: 'archived_letter' | 'received_dak' | 'dispatch_sanction' | 'none';
    permissionLetterRefNo?: string;
    permissionLetterSubject?: string;
    permissionLetterDate?: string;
    permissionLetterUrl?: string;
    linkedDocumentId?: string;
  };
  paymentDetails?: { paidBy: string; paidAt: string; mode: 'Cash' | 'Bank'; transactionRef: string; bankAccountId?: string };
  grantId?: string;
  grantName?: string;
  purchasePermissionId?: string;
  /** Immutable 8-digit code printed on every page for post-payment physical audit. */
  physicalVerificationKey?: string;
  physicalVerification?: {
    status: 'Pending' | 'Verified' | 'Discrepancy';
    verifiedBy?: string;
    verifiedByName?: string;
    verifiedAt?: string;
    enteredKey?: string;
    remarks?: string;
    /** Independent evidence checks required before an auditor can mark the original bill verified. */
    auditChecks?: {
      vendorIdentityMatched: boolean;
      invoiceNumberMatched: boolean;
      invoiceAmountMatched: boolean;
      poItemsMatched: boolean;
      originalPagesComplete: boolean;
      originalPaperCompared: boolean;
      goodsOrServiceReceiptConfirmed: boolean;
      supplierConfirmationReceived: boolean;
    };
    supplierConfirmationRef?: string;
    receiptEvidenceRef?: string;
  };
  physicalVerificationHistory?: Array<{
    id: string;
    status: 'Verified' | 'Discrepancy';
    actorId: string;
    actorName: string;
    enteredKey: string;
    remarks: string;
    timestamp: string;
  }>;
};

export type PurchasePermission = {
  id: string;
  userId: string;
  branchId: string;
  grantId: string;
  permissionDate: string;
  items: { id: string; name: string; quantity: number; rate: number; amount: number; receivedQty?: number }[];
  totalAmount: number;
  utilizedAmount: number;
  status: 'Pending' | 'Approved' | 'Utilized' | 'Cancelled' | 'Rejected' | 'Under Audit';
  // Enhanced Grant-to-Permission Linkages
  purpose?: string;
  department?: string;
  category?: string;
  requestedBy?: string;
  requestedByName?: string;
  approvedBy?: string;
  approvedAt?: string;
  rejectionReason?: string;
  linkedApprovalRequestId?: string;
  linkedPoId?: string;
  linkedCommunicationId?: string;
  linkedLetterNo?: string;
  quotations?: { vendorName: string; amount: number; fileUrl?: string; isSelected?: boolean }[];
  verifiedBillNo?: string;
  verifiedAmount?: number;
  verificationStatus?: 'Unverified' | 'Partial' | 'Verified' | 'Disputed';
  verificationOfficer?: string;
  verificationDate?: string;
};

export type DispatchLetter = {
  id: string;
  dispatchNo: string;
  date: string;
  recipient: string;
  subject: string;
  content: string;
  language: 'English' | 'Punjabi';
  fontFamily: string;
  fontSize: string;
  lineHeight?: string;
  topMargin?: string;
  sideMargin?: string;
  headerSpacing?: string;
  recipientSpacing?: string;
  subjectSpacing?: string;
  bodySpacing?: string;
  createdBy: string;
  branchId: string;
  dispatchLabel?: string;
  dateLabel?: string;
  toLabel?: string;
  subjectLabel?: string;
  showLetterHead?: boolean;
  showSignatureLines?: boolean;
  headerOrgName?: string;
  headerBranchDetails?: string;
  headerAddress?: string;
  headerContact?: string;
  signeeLeft?: string;
  signeeCenter?: string;
  signeeRight?: string;
  internalRecipientId?: string;
  customLetterheadImage?: string;
  branchLogo?: string;
  useBranchLogo?: boolean;
  confidential?: boolean;
  urgent?: boolean;

  // === OUTWARD DISPATCH & HEAD OFFICE DUTY TRACKING ===
  dispatchTime?: string;
  letterRefNo?: string;
  letterDate?: string;
  category?: OutwardDispatchCategory | string;
  priority?: OutwardDispatchPriority;
  senderOffice?: string;
  senderDesignation?: string;
  senderName?: string;
  recipientDesignation?: string;
  recipientOffice?: string;
  recipientAddress?: string;
  dispatchMethod?: OutwardDispatchMethod;
  trackingNumber?: string;
  trackingUrl?: string;
  originalLetterUrl?: string;
  originalLetterName?: string;
  supportingDocuments?: OutwardDispatchDocument[];
  instructions?: string;
  remarks?: string;
  isInternal?: boolean;

  // Head Office Duty Fields
  requiresHeadOfficeAction?: boolean;
  hoDepartment?: string;
  dutyDepartment?: string;
  assignedOfficerId?: string;
  dutyAssignedStaff?: string[];
  dutyDueDate?: string;
  assignedOfficerName?: string;
  assignedOfficerEmail?: string;
  assignedAt?: string;
  assignedBy?: string;
  assignedByName?: string;
  dueDate?: string;
  dutyStatus?: OutwardDispatchDutyStatus;
  dutyRemarks?: string;
  actionTakenReport?: string;
  dutyEvidenceDocuments?: OutwardDispatchDocument[];

  // Completion details
  completedAt?: string;
  completedBy?: string;
  completedByName?: string;
  completionRemarks?: string;

  // Reopen details
  reopenedAt?: string;
  reopenedBy?: string;
  reopenReason?: string;

  // Lifecycle & status
  status?: 'Draft' | 'Submitted' | 'Dispatched' | 'Completed' | 'Returned' | 'Cancelled';
  approvalStatus?: 'Pending Approval' | 'Approved' | 'Rejected' | 'Not Required';
  approvedBy?: string;
  approvedAt?: string;

  // Audit trail
  auditTrail?: OutwardDispatchAuditLog[];
};


export interface DirectorateQuery {
  id: string;
  referenceNo: string;
  branchId: string;
  branchName: string;
  category: 'Financial Discrepancy' | 'Audit Objection' | 'Budget Variance' | 'Academic Standard' | 'Fee Leakage' | 'Staff Attendance' | 'Unauthorized Procurement' | 'Other';
  sourceRecordId?: string;
  sourceRecordType?: string;
  sourceRecordTitle?: string;
  sourceAmount?: number;
  observation: string;
  issuedByUid: string;
  issuedByName: string;
  issuedByRole: 'secretary_education' | 'assistant_director' | 'head_office' | 'superadmin' | string;
  issuedAt: string;
  deadlineDate: string;
  priority: 'Normal' | 'Urgent' | 'Critical Compliance';
  status: 'Pending Reply' | 'Branch Replied' | 'Under Review' | 'Closed' | 'Escalated to Disciplinary Action';
  branchReplyText?: string;
  branchRepliedAt?: string;
  branchRepliedBy?: string;
  executiveActionRemarks?: string;
  resolvedAt?: string;
}

export interface DirectorateNotice {
  id: string;
  noticeRefNo: string;
  dispatchNo?: string;
  branchId: string;
  branchName: string;
  noticeType: 'Show-Cause Notice' | 'Disbursement Freeze Directive' | 'Financial Audit Summons' | 'Academic Improvement Directive' | 'Executive Directive / Circular';
  subject: string;
  allegationDetails: string;
  prescribedDirectives: string;
  complianceDeadlineDays: number;
  complianceDeadlineDate: string;
  issuedByUid: string;
  issuedByName: string;
  issuedByRole: 'secretary_education' | 'assistant_director' | 'head_office' | 'superadmin' | string;
  issuedAt: string;
  status: 'Active' | 'Under Inquiry' | 'Compliance Received' | 'Penalty Applied' | 'Discharged';
  acknowledgementStatus: 'Dispatched' | 'Delivered' | 'Acknowledged by Principal';
  acknowledgedAt?: string;
  penaltyRemarks?: string;
  linkedQueryId?: string;
  freezeAccountHeads?: string[];
}

export type OutwardDispatchDutyStatus = 
  | 'Pending'
  | 'In Progress'
  | 'Overdue'
  | 'Completed'
  | 'Returned'
  | 'Cancelled'
  | 'No Action Required';

export type OutwardDispatchMethod = 
  | 'Registered Post'
  | 'Speed Post'
  | 'Courier'
  | 'Email'
  | 'Hand Delivery'
  | 'Other';

export type OutwardDispatchPriority = 
  | 'Routine'
  | 'Normal'
  | 'High'
  | 'Urgent'
  | 'Most Urgent'
  | 'Confidential';

export type OutwardDispatchCategory =
  | 'Administrative Directive'
  | 'Financial / Audit'
  | 'Academic & Faculty'
  | 'Procurement & Store'
  | 'Legal & Estate'
  | 'Circular / Memo'
  | 'Staff Grievance'
  | 'Routine Office Order'
  | 'Other';

export type OutwardDispatchDocument = {
  id: string;
  name: string;
  url: string;
  size?: number;
  type?: string;
  uploadedAt: string;
  uploadedBy?: string;
  uploadedByName?: string;
};

export type OutwardDispatchAuditLog = {
  id: string;
  timestamp: string;
  actorId: string;
  actorName: string;
  actorRole: string;
  action: string;
  fromStatus?: string;
  toStatus?: string;
  remarks?: string;
  evidenceUrl?: string;
};

export type ReceiptLetter = {
  id: string;
  receiptNo: string;
  date: string;
  sender: string;
  subject: string;
  fileUrl: string;
  fileName: string;
  fileType: string;
  notes?: string;
  uploadedBy: string;
  branchId: string;
};

export type OfficialCommunication = {
  id: string;
  category: 'Purchasing Approval' | 'Appointment Letter' | 'General Memo' | 'Leave Forwarding' | 'Notice' | 'Grant Sanction' | 'Grant Allocation' | 'Grant Permission' | 'Grant UC' | 'Other';
  subject: string;
  content: string;
  senderId: string; // branchId or 'HEAD_OFFICE'
  senderName: string;
  senderEmail: string;
  recipientId: string; // branchId or 'HEAD_OFFICE'
  recipientName: string;
  recipientEmail: string;
  status: 'Pending Review' | 'Approved' | 'Rejected' | 'Actioned' | 'Closed';
  letterNo?: string;
  fileUrl?: string;
  fileName?: string;
  fileType?: string;
  createdAt: string;
  createdBy: string;
  grantId?: string;
  grantName?: string;
  purchasePermissionId?: string;
  amount?: number;
  replies: {
    id: string;
    senderId: string;
    senderName: string;
    content: string;
    createdAt: string;
  }[];
  attachments?: { name: string; url: string; size: number }[];
};

export type BankStatementUpload = {
  id: string;
  uploadDate: string;
  uploadedByUserId: string;
  branchId: string;
  bankAccountId?: string;
  fileName: string;
  fileType: string;
  fileReference: string;
  periodStartDate: string;
  periodEndDate: string;
  startingBalance: number;
  endingBalance: number;
  status: 'Uploaded' | 'Processing' | 'Processed' | 'Error';
};

export type BankStatementTransaction = {
  id: string;
  bankStatementUploadId: string;
  statementUploaderId?: string;
  branchId?: string;
  bankAccountId?: string;
  transactionDate: string;
  description: string;
  bankReferenceNumber: string;
  amount: number;
  type?: 'Deposit' | 'Withdrawal';
  isMatched?: boolean;
  isReconciled?: boolean;
  reconciliationItemIds?: string[];
};

export type CashBookEntry = {
  id: string;
  entryDate: string;
  description: string;
  amount: number;
  entryType: 'Receipt' | 'Payment';
  paymentMode?: 'Cash' | 'Bank' | 'Cheque' | string;
  status?: string;
  internalReference: string;
  createdByUserId: string;
  branchId: string;
  createdAt: string;
  isMatched: boolean;
  reconciliationItemIds: string[];
  proofs?: AdvanceProof[];
};

export type ReconciliationEntry = {
  id: string;
  bankStatementUploadId: string;
  reconciliationDate: string;
  reconciledByUserId: string;
  branchId: string;
  status: 'Draft' | 'Completed' | 'Approved';
  periodStartDate: string;
  periodEndDate: string;
  bankStatementStartingBalance: number;
  bankStatementEndingBalance: number;
  cashBookStartingBalance: number;
  cashBookEndingBalance: number;
};

export type ReconciliationItem = {
  id: string;
  reconciliationEntryId: string;
  reconciliationCreatorId: string;
  branchId: string;
  type: 'BankOnlyItem' | 'CashBookOnlyItem' | 'Match';
  description: string;
  amount: number;
  bankStatementTransactionId?: string;
  cashBookEntryId?: string;
  isResolved: boolean;
};

export type CashDenominations = {
  d500?: number;
  d200?: number;
  d100?: number;
  d50?: number;
  d20?: number;
  d10?: number;
  coins?: number;
};

export type DailyClosingRecord = {
  id: string;
  branchId: string;
  closingDate: string;
  openingCashBalance: number;
  cashReceivedToday: number;
  cashPaidToday: number;
  expectedClosingCash: number;
  actualPhysicalCash: number;
  cashVariance: number;
  bankReceiptsToday: number;
  bankPaymentsToday: number;
  digitalGatewayCollectionsToday: number;
  unverifiedOnlinePaymentsCount: number;
  vouchersGeneratedCount: number;
  missingSupportingDocsCount: number;
  status: 'draft' | 'submitted' | 'verified' | 'locked';
  closedByUid: string;
  closedByName: string;
  closedAt: string;
  verifiedByUid?: string;
  verifiedAt?: string;
  reopenedByUid?: string;
  reopenedAt?: string;
  reopenReason?: string;
  notes?: string;
  denominations: CashDenominations;
};

export type ChequeStatus =
  | 'Issued'
  | 'Deposited'
  | 'Presented'
  | 'Pending'
  | 'Pending Clearance'
  | 'Cleared'
  | 'Bounced'
  | 'Cancelled'
  | 'Stale'
  | 'Reconciliation Required';

export type Cheque = {
  id: string;
  userId: string;
  branchId: string;
  type: 'Inbound' | 'Outbound';
  chequeNo: string;
  date: string;
  amount: number;
  partyId: string;
  bankName: string;
  status: ChequeStatus;
  image?: { url: string; fileName: string; fileType: string };
  linkedTransactionId?: string;
  createdAt: string;
  // Enhanced Bank Reconciliation Links & Metadata
  bankAccountId?: string;
  accountNumberMasked?: string;
  payeeOrPayerName?: string;
  voucherRef?: string;
  receiptRef?: string;
  clearingDate?: string;
  bankTransactionRef?: string;
  bankStatementTransactionId?: string;
  verificationSource?: 'BANK_STATEMENT_AUTO' | 'BANK_API_DIRECT' | 'MANUAL_OFFICIAL_OVERRIDE' | 'PENDING';
  lastVerifiedAt?: string;
  verifiedBy?: string;
  verifiedByName?: string;
  auditTrail?: {
    action: string;
    fromStatus?: string;
    toStatus: string;
    timestamp: string;
    performedBy: string;
    performedByName?: string;
    referenceEvidence?: string;
    notes?: string;
  }[];
  ambiguousMatches?: {
    transactionId: string;
    date: string;
    amount: number;
    description: string;
    ref?: string;
    confidence: 'HIGH' | 'MEDIUM' | 'LOW';
    matchReason: string;
  }[];
};

export type StationerySet = {
  id: string;
  name: string;
  items: { id: string; itemId: string; name: string; quantity: number; unitPrice: number; source: 'stock' | 'store' }[];
  totalAmount: number;
  userId: string;
  branchId: string;
};

export type Student = {
  id: string;
  admissionNo: string;
  name: string;
  classId: string;
  className?: string;
  section: string;
  gender: 'Male' | 'Female' | 'Other';
  phoneNumber: string;
  privateVanMobile?: string;
  dateOfBirth: string;
  admissionDate: string;
  academicYear: string;
  admissionCategory: string;
  studentType: 'New' | 'Old';
  fatherName: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  photoUrl: string | null;
  status: 'Active' | 'Inactive';
  branchId: string;
  studentAccessCode?: string;
  parentPasscodeSet?: boolean;
  portalUserId?: string;
  /** Branch-verified family grouping; only verified groups are exposed to the parent portal. */
  siblingGroupId?: string;
  siblingGroupVerified?: boolean;
  portalPasswordSet?: boolean;
  stream?: string;
  rollNo?: string;
  rollNumber?: string;
  currentClass?: string;
  fatherPhone?: string;
  fatherEmail?: string;
  motherName?: string;
  aadharNumber?: string;
  contactNumber?: string;
  // Online payment fields
  parentEmail?: string;
  parentPhone?: string;
  onlinePaymentEnabled?: boolean;
  paymentLinkSentAt?: string;
  // Transport & Fleet Allocation fields
  transportEnrolled?: boolean;
  transportRouteId?: string;
  transportRouteName?: string;
  transportVehicleId?: string;
  transportVehicleNo?: string;
  transportTripType?: 'One Side' | 'Both Sides';
  transportRouteNumber?: string;
  transportFare?: number;
  /** Student-specific month amount overrides, keyed by English month name. */
  monthlyFeeOverrides?: Record<string, number>;
  monthlyTransportFareOverrides?: Record<string, number>;
  /** Explanation captured for each month-specific fee override. */
  monthlyFeeOverrideReasons?: Record<string, string>;
  monthlyTransportFareOverrideReasons?: Record<string, string>;
  /** First fiscal month to apply this student's fee structure, when explicitly set. */
  feeStructureStartMonth?: string;
  transportPickupPoint?: string;
  transportStop?: string;
  emergencyContact?: string;
  dob?: string;
  userId?: string;
  transportDriverContact?: string;
  // Individual Student Transport Concession / Discount
  transportDiscountType?: 'None' | 'Percentage' | 'Fixed';
  transportDiscountValue?: number;
  transportDiscountReason?: string;
  // Fee Structure & Concession Allocation
  feeStructureId?: string;
  feeStructureName?: string;
  admissionMonthFeePercent?: number;
  discountId?: string;
  discountName?: string;
  discountType?: 'Percentage' | 'Fixed';
  discountValue?: number;
  customFeeHeads?: { headId: string; headName: string; amount: number }[];
  fineAmount?: number;
  fineWaived?: boolean;
  fineWaiverReason?: string;
  lateFine?: number;
  // Student House & Status Lifecycle
  houseId?: string;
  houseName?: string;
  deactivationReason?: string;
  deactivationDate?: string;
  deactivatedBy?: string;
  // UDISE+ student profile and progression data (optional for legacy records; validated by reporting-year rules).
  udiseStudentNationalCode?: string;
  udiseNameAsPerAadhaar?: string;
  guardianName?: string;
  alternateMobile?: string;
  udiseSocialCategory?: string;
  udiseMinorityGroup?: string;
  bplBeneficiary?: string;
  aayBeneficiary?: string;
  ewsDisadvantagedGroup?: string;
  cwsn?: string;
  cwsnImpairmentType?: string;
  disabilityCertificate?: string;
  disabilityPercentage?: string;
  indianNational?: string;
  outOfSchoolChild?: string;
  mainstreamingYear?: string;
  udiseBloodGroup?: string;
  previousClassResult?: string;
  previousClassName?: string;
  previousClassMarksPercentage?: string;
  previousYearAttendanceDays?: string;
  rteAdmission?: string;
  rteReimbursementAmount?: string;
  scholarshipReceived?: string;
  freeTextbook?: string;
  freeUniform?: string;
  freeTransport?: string;
  freeBicycle?: string;
  freeHostel?: string;
  freeEscort?: string;
  freeDevice?: string;
  cwsnFacilities?: string;
  screenedSpecificLearningDisability?: string;
  specificLearningDisabilityType?: string;
  screenedAutismSpectrumDisorder?: string;
  vocationalSubject?: string;
  udiseMediumOfInstruction?: string;
  udiseAdmissionDateCurrentClass?: string;
  udisePreviousSchoolName?: string;
  udisePreviousSchoolCode?: string;
  customFields?: Record<string, any>;
};

export type ClassFee = {
  id: string;
  name: string;
  className?: string;
  section: string;
  feeStructureId?: string;
  numberOfStudents: number;
  srNo?: number;
  fees: { headId: string; headName: string; amount: number }[];
  collections: { month: string; amount: number }[];
  tuitionFee?: number;
  annualCharges?: number;
  admissionFee?: number;
  inChargeStaffIds?: string[];
  branchId: string;
};

export type FeeStructure = {
  id: string;
  isLocked?: boolean;
  name?: string;
  className?: string;
  branchId: string;
  classId: string;
  section: string;
  studentCategory: string;
  stream: string;
  admissionType: string;
  heads: { id: string; name: string; collectionType: string; monthlyAmounts: Record<string, number> }[];
};

export type FeeDiscount = {
  id: string;
  branchId: string;
  name: string;
  admissionType: 'New' | 'Old' | 'All';
  discountType: 'Percentage' | 'Fixed';
  value: number;
  isActive: boolean;
  createdAt: string;
};

export type StudentReceipt = {
  id: string;
  studentId: string;
  branchId: string;
  receiptNo: string;
  receiptNumber?: string;
  receiptDate?: string;
  amount: number;
  amountPaid?: number;
  balanceAmount: number;
  mode: 'Cash' | 'Cheque' | 'UPI' | 'Card' | 'NEFT' | 'Razorpay' | 'Online' | string;
  receivedOn: string;
  transactionDate: string;
  period: string;
  items: { headId: string; headName: string; dueAmount: number; paidAmount: number }[];
  narration?: string;
  transactionId?: string;
  bankAccountId?: string;
  authorizedBy?: string;
  sourceBank?: string;
  proofs?: AdvanceProof[];
  referenceNo?: string;
  chequeNo?: string;
  bankName?: string;
  chequeStatus?: string;
  source?: 'cash_desk' | 'online_upi' | 'parent_portal' | 'excel_import';
  utrNumber?: string;
  onlinePaymentStatus?: 'pending_verification' | 'verified' | 'rejected';
  paymentMode?: 'Cash' | 'Cheque' | 'UPI' | 'Card' | 'NEFT' | 'Razorpay' | 'Online';
  status?: 'Paid' | 'Pending' | 'Cancelled' | 'Reversed' | 'Active';
  cancellationReason?: string;
  cancelledAt?: string;
  cancelledBy?: string;
  cancelledReceiptPhoto?: AdvanceProof | null;
  cancelledReceiptPhotoUrl?: string;
  calibrationId?: string;
  /** Locked receipts cannot be edited or deleted until an authorised user unlocks them. */
  isLocked?: boolean;
  lockedAt?: string;
  lockedBy?: string;
  studentName?: string;
  admissionNo?: string;
  className?: string;
  section?: string;
  createdAt?: string;
};

export type OnlineFeePayment = {
  id: string;
  studentId: string;
  studentName: string;
  admissionNo: string;
  className?: string;
  section?: string;
  branchId: string;
  amount: number;
  utrNumber: string;
  payerName: string;
  payerPhone: string;
  paymentDate: string;
  screenshotUrl?: string;
  status: 'pending' | 'verified' | 'rejected' | 'failed' | 'expired' | 'cancelled';
  gateway?: 'razorpay' | 'upi' | 'coupi' | 'sgpc' | 'phonepe' | 'cashfree';
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  razorpaySignature?: string;
  phonepeMerchantOrderId?: string;
  phonepeTransactionId?: string;
  cashfreeOrderId?: string;
  cashfreePaymentId?: string;
  cashfreeSessionId?: string;
  coupiPaymentId?: string;
  coupiOrderId?: string;
  checkoutUrl?: string;
  currency?: string;
  amountPaise?: number;
  payerEmail?: string;
  verifiedBy?: string;
  verifiedAt?: string;
  rejectionReason?: string;
  receiptId?: string;
  createdAt: string;
  period?: string;
  narration?: string;
};

export type BranchGatewayConfig = {
  id?: string;
  branchId: string;
  branchName?: string;
  gatewayType?: 'SGPC_GATEWAY' | 'TRUST_GATEWAY';
  merchantId: string;
  terminalId?: string;
  portalUrl: string;
  apiKey?: string;
  secretKey?: string;
  cashfreeAppId?: string;
  cashfreeSecretKey?: string;
  cashfreeEnvironment?: 'SANDBOX' | 'PRODUCTION';
  payeeName: string;
  bankName: string;
  accountNumber: string;
  ifscCode: string;
  upiVpa?: string;
  testMode?: boolean;
  isActive: boolean;
  autoGenerateReceipt?: boolean;
  updatedAt?: string;
  updatedBy?: string;
};

export type ShortcutModifier = 'cmd_ctrl' | 'alt' | null;

export type ShortcutConfigItem = {
  key: string;
  modifier: ShortcutModifier;
  label: string;
  path?: string;
  action?: 'toggleSidebar' | 'openStaffProfileUpdate' | 'openHelp' | 'newRecord' | 'editRecord';
  disabled?: boolean;
};

export type StaffDocumentType =
  | 'DMC / Academic Transcript'
  | 'Joining Report / Joining Letter'
  | 'Appointment / Offer Letter'
  | 'Degree / Diploma Certificate'
  | 'Identity Proof (Aadhaar / Voter ID)'
  | 'PAN Card'
  | 'Experience / Relieving Certificate'
  | 'Bank Passbook / Cancelled Cheque'
  | 'Police Verification / Medical Clearance'
  | 'Other Official Document';

export type StaffDocument = {
  id: string;
  branchId: string;
  employeeId?: string;
  staffUserId?: string;
  staffName: string;
  staffEmail?: string;
  designation?: string;
  documentType: StaffDocumentType | string;
  documentTitle: string;
  documentNumber?: string;
  issueDate?: string;
  expiryDate?: string;
  remarks?: string;
  fileUrl: string;
  fileName: string;
  fileType: string;
  fileSize?: number;
  uploadedBy: string;
  uploadedByName: string;
  uploadedAt: string;
  status: 'Pending' | 'Verified' | 'Rejected';
  verifiedBy?: string;
  verifiedByName?: string;
  verifiedAt?: string;
  verificationRemarks?: string;
  rejectionReason?: string;
};

export type PasswordResetOtpRecord = {
  email: string;
  otp: string;
  expiresAt: number; // Epoch timestamp ms
  createdAt: number;
  attempts: number;
  verified: boolean;
};

export type SendOtpResponse = {
  success: boolean;
  message?: string;
  messageId?: string;
  sender?: string;
  expiresAt?: number;
  error?: string | null;
};

export type TwoFactorPolicyTree = {
  master2FAEnabled: boolean;
  enforceOnLogin: boolean;
  payrollSalaryDisbursal: boolean;
  procurementPOApproval: boolean;
  leaveExecutiveOverride: boolean;
  userAccountDeletion: boolean;
  superAdminPolicyChange: boolean;
  sessionGraceMinutes: number;
};

export const defaultTwoFactorPolicyTree: TwoFactorPolicyTree = {
  master2FAEnabled: true,
  enforceOnLogin: true,
  payrollSalaryDisbursal: true,
  procurementPOApproval: true,
  leaveExecutiveOverride: true,
  userAccountDeletion: true,
  superAdminPolicyChange: true,
  sessionGraceMinutes: 10,
};

export type Donation = {
  id: string;
  branchId: string;
  donorName: string;
  donorPhone?: string;
  donorEmail?: string;
  donorAddress?: string;
  donorPan?: string;
  amount: number;
  paymentMode: 'Cash' | 'Cheque' | 'Online/UPI' | 'Bank Transfer';
  referenceNo?: string;
  date: string;
  fundType: 'General' | 'Langar' | 'Building' | 'Education' | 'Medical' | 'Other';
  remarks?: string;
  status: 'Pending' | 'Realized' | 'Bounced';
  receiptNo?: string;
  createdBy: string;
  createdAt: string;
};

export type GolakCount = {
  id: string;
  branchId: string;
  date: string;
  golakName: string;
  countedBy: string;
  verifiedBy?: string;
  denominations: {
    '2000'?: number;
    '500'?: number;
    '200'?: number;
    '100'?: number;
    '50'?: number;
    '20'?: number;
    '10'?: number;
    'coins'?: number;
  };
  totalAmount: number;
  status: 'Draft' | 'Submitted' | 'Verified' | 'Deposited';
  bankDepositReference?: string;
  remarks?: string;
  createdAt: string;
};

export type SecureDocumentLog = {
  id: string;
  type: 'PDF' | 'Excel' | string;
  title: string;
  generatedBy: string; // userId or email of creator
  creatorName?: string;
  creatorEmail?: string;
  creatorRole?: string;
  branchId: string;
  branchName?: string;
  timestamp: string;
  checksum: string;
  // Real-time branch & admin approval state
  approvalStatus?: 'Draft' | 'Submitted' | 'Branch Approved' | 'Admin Sanctioned' | 'Rejected' | 'Approved' | 'Revised' | 'Cancelled' | 'Archived' | 'Superseded';
  isApproved?: boolean;
  approvedBy?: string;
  approverName?: string;
  approverRole?: string;
  approverEmail?: string;
  approvedAt?: string;
  signatoryAuthority?: string;
  approvalRemarks?: string;
  institutionName?: string;
  metadata?: Record<string, any>;
};

export type Room = {
  id: string;
  branchId: string;
  roomNumber: string;
  type: 'Single' | 'Double' | 'Family' | 'Dormitory';
  status: 'Available' | 'Occupied' | 'Maintenance' | 'Reserved';
  pricePerNight: number;
  capacity: number;
  amenities: string[];
};

export type Guest = {
  id: string;
  name: string;
  phone: string;
  email?: string;
  idProofType: 'Aadhaar' | 'Passport' | 'Driving License' | 'Other';
  idProofNumber: string;
  address: string;
};

export type Booking = {
  id: string;
  branchId: string;
  roomId: string;
  guestId: string;
  checkInDate: string;
  checkOutDate: string;
  status: 'Reserved' | 'Checked-In' | 'Checked-Out' | 'Cancelled';
  totalAmount: number;
  amountPaid: number;
  securityDeposit: number;
  paymentMode: 'Cash' | 'Online/UPI' | 'Card';
  createdBy: string;
  createdAt: string;
};

export type TransportRoute = {
  id: string;
  branchId: string;
  routeName: string;
  routeNumber?: string;
  source: string;
  destination: string;
  stops?: string[];
  vehicleId?: string;
  vehicleRegistration?: string;
  driverName?: string;
  driverPhone?: string;
  ownershipType: 'Institutional' | 'Private Van';
  fareOneSide: number;
  fareTwoSide: number;
  monthlyFare?: number;
  status: 'Active' | 'Inactive';
  notes?: string;
  createdAt?: string;
};

export type Vehicle = {
  id: string;
  branchId: string;
  registrationNumber: string;
  makeModel: string;
  type: 'Bus' | 'Ambulance' | 'Seva Van' | 'Tractor' | 'Car' | 'Truck' | 'Other';
  capacity: number;
  driverName?: string;
  driverPhone?: string;
  driverAadhar?: string;
  ownershipType?: 'Institutional' | 'Private Van';
  vendorId?: string;
  vendorName?: string;
  contractorId?: string;
  routeAssigned?: string;
  monthlyContractAmount?: number;
  status: 'Active' | 'Under Maintenance' | 'Decommissioned';
  insuranceExpiry?: string;
  fitnessExpiry?: string;
  pollutionExpiry?: string;
  currentOdometer: number;
  notes?: string;
  createdAt?: string;
};

export type FuelLog = {
  id: string;
  branchId: string;
  vehicleId: string;
  date: string;
  odometer: number;
  fuelType: 'Diesel' | 'Petrol' | 'CNG' | 'Electric';
  quantityLiters: number;
  pricePerLiter: number;
  totalCost: number;
  fuelStation: string;
  receiptNumber?: string;
  driverName?: string;
  notes?: string;
  createdBy: string;
  createdAt: string;
};

export type VehicleMaintenance = {
  id: string;
  branchId: string;
  vehicleId: string;
  serviceDate: string;
  serviceType: 'Scheduled Service' | 'Repair' | 'Tire Replacement' | 'Insurance Renewal' | 'Other';
  cost: number;
  garageName: string;
  odometer: number;
  nextServiceDueOdometer?: number;
  nextServiceDueDate?: string;
  details: string;
  status: 'Scheduled' | 'In Progress' | 'Completed';
  createdBy: string;
  createdAt: string;
};

export type FiscalBudget = {
  id: string;
  branchId: string;
  fiscalYear: string; // e.g. "2026-2027"
  budgetHeadId: string;
  budgetHeadName: string;
  allocatedAmount: number;
  revisedAmount?: number;
  warningThresholdPercent: number; // default 80
  hardStop: boolean;
  quarterlyLimits?: { q1?: number; q2?: number; q3?: number; q4?: number };
  notes?: string;
  status?: 'Draft' | 'Submitted' | 'Approved' | 'Rejected' | 'Returned for Correction';
  remarks?: string;
  approvedBy?: string;
  approvedAt?: string;
  updatedAt: string;
  updatedBy: string;
};

export type WorkflowApprovalStep = {
  stepNumber: number;
  role: string;
  assignedUserId?: string;
  actionName: string;
};

export type WorkflowDefinition = {
  id: string;
  branchId: string;
  module: 'Advance' | 'Procurement' | 'Leave' | 'Salary' | 'Expenditure' | 'Budget' | 'Grant' | 'Other';
  title: string;
  minAmount: number;
  maxAmount?: number;
  steps: WorkflowApprovalStep[];
  isActive: boolean;
  createdAt: string;
};

export type ApprovalRequest = {
  id: string;
  branchId: string;
  module: 'Advance' | 'Procurement' | 'Leave' | 'Salary' | 'Expenditure' | 'Budget' | 'Grant' | 'Other';
  referenceId: string;
  referenceTitle: string;
  amount: number;
  requestedBy: string;
  requestedByName: string;
  currentStepIndex: number;
  /** Server-enforced sequential approval stage: principal -> admin -> secretary_education. */
  approvalStage?: 'principal' | 'admin' | 'secretary_education' | 'complete' | 'rejected';
  status: 'Pending' | 'Approved' | 'Rejected' | 'Sent Back';
  grantId?: string;
  grantName?: string;
  grantSanctionRef?: string;
  availableGrantBalance?: number;
  /** Admin has reviewed the record; final Executive sanction may still be pending. */
  adminApprovedBy?: string;
  adminApprovedByName?: string;
  adminApprovedAt?: string;
  /** Executive final sanction for salary, advances, budgets, and bills over ₹5,000. */
  finalApprovedBy?: string;
  finalApprovedByName?: string;
  finalApprovedAt?: string;
  history: {
    stepIndex: number;
    stepRole: string;
    action: 'Approved' | 'Rejected' | 'Sent Back';
    actionBy: string;
    actionByName: string;
    timestamp: string;
    comments?: string;
  }[];
  createdAt: string;
  updatedAt: string;
};

/**
 * Per-user feature permission overrides.
 * Stored in Firestore at system_settings/user_permission_overrides.
 * Structure: { [userId]: { [featureId]: boolean, [featureId__print|featureId__submit]: boolean } }
 * Takes priority over global rolePermissions matrix.
 * Admin-owned permission updates are written through the authenticated Admin SDK endpoint; Super Admin is excluded.
 */
export type UserPermissionOverrides = Record<string, Record<string, boolean>>;

/**
 * Granular Read, Write, Edit permissions for modules and submodules.
 * - read: View information, tables, and reports only
 * - write: Create and submit new records
 * - edit: Update existing records
 */
export type ReadWriteEditPermissions = {
  read: boolean;
  write: boolean;
  edit: boolean;
  /** Allows submitting a record for approval (Draft → Submitted) */
  submit: boolean;
  /** Allows approving or rejecting a submitted record */
  approve: boolean;
  /** Allows printing or exporting a finalized record */
  print: boolean;
};

/**
 * Maps moduleId -> subModuleId -> ReadWriteEditPermissions
 */
export type GranularPermissionMap = Record<string, Record<string, ReadWriteEditPermissions>>;

/**
 * Per-branch module permission boundaries configured only by Admin.
 * Stored in Firestore at system_settings/branch_permission_boundaries.
 * Structure: { [branchId]: GranularPermissionMap }
 */
export type BranchPermissionBoundaries = Record<string, GranularPermissionMap>;

/**
 * Per-user granular module permissions assigned by Branch within Admin boundaries.
 * Stored in Firestore at system_settings/user_granular_permissions or on UserProfile.granularPermissions.
 * Structure: { [userId]: GranularPermissionMap }
 */
export type UserGranularPermissions = Record<string, GranularPermissionMap>;

/**
 * Executive Role Module Access Configuration:
 * Explicitly separates general record Read, Write, and Edit access from Approval & Finalization actions.
 */
export type ExecutiveModuleAccess = {
  moduleId: string;
  canRead: boolean;
  canWrite: boolean;
  canEdit: boolean;
  canApprove: boolean;
  canReject: boolean;
  canReturnForCorrection: boolean;
  canFinalize: boolean; // Reserved for Super Admin signoff unless explicitly delegated
  sensitivePayrollAllowed: boolean;
};

/**
 * Detailed audit payload for Executive data edits and workflow decisions.
 * Logs user ID, timestamp, previous value, updated value, and authorization notes.
 */
export type ExecutiveAuditRecord = {
  id: string;
  timestamp: string;
  executiveUserId: string;
  executiveEmail: string;
  executiveName: string;
  branchId: string;
  branchName?: string;
  actionType: 'READ' | 'CREATE' | 'EDIT' | 'APPROVE' | 'REJECT' | 'RETURN_FOR_CORRECTION';
  module: string;
  resourceId: string;
  resourceType: string;
  previousValue?: Record<string, any> | null;
  updatedValue?: Record<string, any> | null;
  remarks?: string;
  ipAddress?: string;
};

export type ApiKey = {
  id: string;
  branchId: string;
  key: string;
  name: string;
  createdAt: string;
  createdBy: string;
  lastUsedAt?: string;
  status: 'active' | 'revoked';
};

export type AttendanceLogSource =
  | 'biometric_api'
  | 'manual'
  | 'excel_upload'
  | 'MYSQL_DB'
  | 'API_PUSH'
  | 'DIRECT_PULL'
  | 'ADMS_PUSH'
  | 'QR_CODE'
  | 'online_api'
  | 'cloud_fk'
  | 'desktop_direct_tcp'
  | 'desktop_embedded_fk';

/**
 * Raw biometric punch stored in Firestore `attendance_logs`.
 *
 * `monthKey` is the YYYY-MM partition used by month filters and bulk replace
 * deletes, so every writer MUST persist it (see `monthKeyFromDate`).
 */
export type AttendanceLog = {
  id: string;
  branchId: string;
  employeeId?: string;
  employeeName?: string;
  biometricId: string;
  deviceId: string;
  deviceName?: string;
  punchTime: string;
  punchType: string;
  syncStatus: 'success' | 'failed';
  source: AttendanceLogSource;
  monthKey?: string;
  logDate?: string;
  logTime?: string;
  inTime?: string | null;
  outTime?: string | null;
  workHours?: number | null;
  attendanceStatus?: string;
  rawStatus?: string;
  metadata?: Record<string, any>;
  createdAt: string;
};

export type BiometricDevice = {
  id: string;
  serialNumber: string;
  name: string;
  branchId: string;
  model?: string;
  ipAddress?: string;
  firmwareVersion?: string;
  pushVersion?: string;
  status: 'online' | 'offline' | 'pending_authorization';
  allowlisted: boolean;
  connectionType?: 'cloud_api' | 'cloud_fk' | 'tcp_direct' | 'embedded_fk' | string;
  lastSeenAt?: string;
  lastPunchAt?: string;
  totalPunchesReceived?: number;
  pendingCommandsCount?: number;
  createdAt: string;
  updatedAt?: string;
};

export type BiometricCommandType =
  | 'DATA_USER'
  | 'DATA_USER_DELETE'
  | 'SET_TIME'
  | 'CHECK'
  | 'INFO'
  | 'REBOOT'
  | 'CLEAR_LOG';

export type BiometricCommand = {
  id: string;
  deviceId?: string;
  serialNumber: string;
  branchId: string;
  type: BiometricCommandType;
  payload: string;
  status: 'pending' | 'dispatched' | 'acknowledged' | 'failed';
  returnCode?: number;
  errorDetails?: string;
  createdAt: string;
  dispatchedAt?: string;
  acknowledgedAt?: string;
};

// ==========================================
// INSTITUTIONAL ACCOUNTS & ERP MODULE TYPES
// ==========================================

export type AccountCategory = 'Asset' | 'Liability' | 'Income' | 'Expense' | 'Equity';

export type AccountGroup =
  | 'Bank Accounts'
  | 'Accounting Ledgers'
  | 'Cash & Financial Accounts'
  | 'Income Ledgers'
  | 'Expense Ledgers'
  | 'Student Fee Ledgers'
  | 'Advance Ledgers'
  | 'Salary Payable'
  | 'Supplier Payable'
  | 'Assets & Liabilities'
  | 'Capital & Fund Ledgers';

export type AccountHead = {
  id: string;
  code: string;
  name: string;
  punjabiName?: string;
  category: AccountCategory;
  subCategory: string;
  accountGroup?: AccountGroup | string;
  parentAccountId?: string | null;
  openingBalance: number;
  /** Normal side of the opening balance, preserved separately from the current balance side. */
  openingBalanceType?: 'Dr' | 'Cr';
  balanceType: 'Dr' | 'Cr';
  currentBalance: number;
  description?: string;
  isActive: boolean;
  status?: 'Active' | 'Inactive' | 'Locked';
  branchId?: string;
  createdAt: string;
  /** Master Identity & Tally Integration attributes */
  tallyLedgerId?: string;
  tallyLedgerName?: string;
  bankDetailId?: string;
  bankName?: string;
  bankAccountNumber?: string;
  ifscCode?: string;
  accountPurpose?: 'Management Account' | 'Fee Collection' | 'Daily Expenses' | 'Salary Account' | 'FDR' | 'Other' | string;
  bankAccountType?: 'Management Account' | 'Fee Collection' | 'Daily Expenses' | 'Salary Account' | 'FDR' | 'Other' | string;
  transactionPermissions?: {
    allowDebit?: boolean;
    allowCredit?: boolean;
    restrictedRoles?: string[];
  };
  effectiveDate?: string;
  auditHistory?: Array<{
    action: string;
    timestamp: string;
    user: string;
    details?: string;
  }>;
};

export type UnifiedFinancialTransaction = {
  transactionId: string;
  branchId: string;
  accountId: string;
  ledgerId: string;
  transactionDate: string; // YYYY-MM-DD
  financialYear: string;
  amount: number;
  currency: string;
  sourceModule:
    | 'fee_collection'
    | 'payroll_disbursement'
    | 'advance_disbursement'
    | 'advance_settlement'
    | 'bill_payment'
    | 'purchase_payment'
    | 'grant_disbursement'
    | 'bank_transfer'
    | 'bank_adjustment'
    | 'tally_import'
    | 'manual_journal';
  approvalStatus: 'Draft' | 'Pending' | 'Approved' | 'Rejected' | 'Not_Required';
  paymentStatus: 'Unpaid' | 'Pending_Disbursement' | 'Paid' | 'Reconciled';
  tallyVoucherReference?: string;
  tallyImportBatchId?: string;
  isTallyAuthoritative?: boolean;
  narration?: string;
  particulars?: string;
  referenceNumber?: string;
  debitAccountId?: string;
  creditAccountId?: string;
  debitAccountName?: string;
  creditAccountName?: string;
  debitAmount?: number;
  creditAmount?: number;
  reversalOfTransactionId?: string;
  isReversed?: boolean;
  reversedAt?: string;
  reversedBy?: string;
  auditReason?: string;
  auditHistory: Array<{ action: string; timestamp: string; user: string; details?: string }>;
  metadata?: Record<string, any>;
  createdAt: string;
  createdBy: string;
};

export type JournalVoucherEntry = {
  id: string;
  accountId: string;
  accountName: string;
  accountCode: string;
  debit: number;
  credit: number;
  particulars?: string;
  // Tally–ERP Three-Identity Model
  tallyLedgerName?: string;           // original Tally ledger name for audit
  erpMappingId?: string;              // FK to tallyAccountMappings collection
  erpAccountId?: string;              // resolved ERP account ID
  erpBudgetHeadName?: string;         // ERP institutional name for reports
  tallyVoucherNumber?: string;        // original Tally voucher number
  tallyGuid?: string;                 // Tally GUID for deduplication
  reconciliationStatus?: 'tally_only' | 'erp_only' | 'matched' | 'superseded';
  supersededErpEntryId?: string;      // ID of ERP entry this Tally tx replaced
  accountingSource?: 'TALLY' | 'ERP' | 'MANUAL';
};

export type VoucherAttachment = {
  id: string;
  name: string;
  dataUrl: string;
  type?: string;
  size?: number;
  uploadedAt: string;
  docType?: 'bill' | 'store_receipt' | 'supporting_evidence' | 'sanction_order' | 'quotation' | 'other';
};

export type VoucherLifecycleStatus = 
  | 'Draft' 
  | 'Submitted' 
  | 'Approved' 
  | 'Posted' 
  | 'Reconciled' 
  | 'Closed' 
  | 'Voided' 
  | 'Reversed';

export type VoucherAuditAction = 
  | 'CREATED'
  | 'CREATED_DRAFT'
  | 'SUBMITTED'
  | 'APPROVED'
  | 'POSTED'
  | 'RECONCILED'
  | 'REVERSED'
  | 'CLOSED'
  | 'VOIDED'
  | 'MODIFIED';

export interface VoucherAuditTrailEntry {
  id: string;
  voucherId: string;
  fromStatus?: VoucherLifecycleStatus | string;
  toStatus: VoucherLifecycleStatus;
  action: VoucherAuditAction;
  performedByUserId: string;
  performedByUserName: string;
  timestamp: string;
  reason?: string;
  notes?: string;
}

export type JournalVoucher = {
  id: string;
  voucherNumber: string;
  date: string;
  referenceNumber?: string;
  narration: string;
  entries: JournalVoucherEntry[];
  totalDebit: number;
  totalCredit: number;
  status: VoucherLifecycleStatus;
  preparedBy: string;
  approvedBy?: string;
  submittedBy?: string;
  submittedAt?: string;
  approvedAt?: string;
  postedBy?: string;
  postedAt?: string;
  reconciledAt?: string;
  reconciledBy?: string;
  closedAt?: string;
  closedBy?: string;
  branchId?: string;
  createdAt: string;
  isLocked?: boolean;
  lockedAt?: string;
  lockedBy?: string;
  isHistorical?: boolean;
  isExpense?: boolean;
  voucherType?: 'Journal' | 'Contra' | 'Payment' | 'Receipt' | 'Reversal';
  attachments?: VoucherAttachment[];
  
  // Phase 1B: Universal Transaction Lifecycle & Reversal Traceability
  isReversal?: boolean;
  reversalOfVoucherId?: string;
  reversalOfVoucherNumber?: string;
  reversedByVoucherId?: string;
  reversedByVoucherNumber?: string;
  reversalReason?: string;
  auditTrail?: VoucherAuditTrailEntry[];
  
  // Multi-Source ERP Traceability
  sourceModule?: 'fee_receipt' | 'salary_disbursement' | 'vendor_bill' | 'staff_advance' | 'cheque_entry' | 'bank_statement' | 'manual' | 'tally';
  sourceRecordId?: string;
  sourceReferenceNo?: string;

  /** Set when a Tally reconciliation adopted the Tally date for this voucher. */
  dateAdoption?: {
    previousDate: string;
    adoptedDate: string;
    source: 'TALLY';
    batchId?: string;
    adoptedBy?: string;
    adoptedAt: string;
  };
};

export type DayBookEntry = {
  id: string;
  date: string;
  time?: string;
  voucherNumber: string;
  voucherNo?: string;
  voucherType: 'Receipt' | 'Payment' | 'Contra' | 'Journal';
  type?: 'Receipt' | 'Payment' | 'Contra' | 'Journal' | string;
  debitAccount: string;
  creditAccount: string;
  accountHead?: string;
  particulars: string;
  paymentMode: 'Cash' | 'Bank' | 'Cheque' | 'Online' | 'Journal';
  chequeOrRefNo?: string;
  amount: number;
  sourceType: 'voucher' | 'advance' | 'expense' | 'fee' | 'manual' | 'bank_statement';
  sourceId?: string;
  branchId?: string;
  // Tally–ERP Three-Identity Model
  tallyLedgerName?: string;           // original Tally ledger name for audit
  erpMappingId?: string;              // FK to tallyAccountMappings collection
  erpAccountId?: string;              // resolved ERP account ID
  erpBudgetHeadName?: string;         // ERP institutional name for reports
  tallyVoucherNumber?: string;        // original Tally voucher number
  tallyGuid?: string;                 // Tally GUID for deduplication
  reconciliationStatus?: 'tally_only' | 'erp_only' | 'matched' | 'superseded';
  supersededErpEntryId?: string;      // ID of ERP entry this Tally tx replaced
  accountingSource?: 'TALLY' | 'ERP' | 'MANUAL';
  attachments?: VoucherAttachment[];
  isHistorical?: boolean;
  isReversal?: boolean;
  reversalOfVoucherNo?: string;
  /** Set when a Tally reconciliation adopted the Tally date for this row. */
  dateAdoption?: {
    previousDate: string;
    adoptedDate: string;
    source: 'TALLY';
    batchId?: string;
    adoptedBy?: string;
    adoptedAt: string;
  };
};

export type ArchivedDayBookEntry = {
  id: string;
  financialYear: string;
  date: string;
  voucherNo: string;
  voucherType: string;
  accountHead: string;
  particulars: string;
  inflow: number;
  outflow: number;
  balance: number;
  sourceFile?: string;
};

export type EventPlan = {
  id: string;
  title: string;
  punjabiTitle?: string;
  eventType: 'Gurpurab' | 'Annual Function' | 'Seminar / Conference' | 'Sports Meet' | 'Examination' | 'General Meeting' | 'Other';
  startDate: string;
  endDate: string;
  venue: string;
  allocatedBudget: number;
  estimatedExpense: number;
  actualExpense: number;
  coordinatorName: string;
  coordinatorContact?: string;
  status: 'Upcoming' | 'In Progress' | 'Completed' | 'Postponed' | 'Cancelled';
  description?: string;
  notes?: string;
  branchId?: string;
  createdAt: string;
};

// ==========================================
// SURVEYS & FORMS TYPES
// ==========================================
export type SurveyQuestionType =
  | 'text'
  | 'textarea'
  | 'number'
  | 'date'
  | 'boolean' // Yes/No
  | 'radio'   // Multiple choice single select
  | 'dropdown'
  | 'checkbox'// Multiple select
  | 'file';   // File / photo upload

export type SurveyQuestion = {
  id: string;
  type: SurveyQuestionType;
  label: string;
  punjabiLabel?: string;
  description?: string;
  placeholder?: string;
  required: boolean;
  options?: string[]; // for radio, dropdown, checkbox
  unit?: string;      // e.g., "Students", "Rooms", "Computers", "sq.ft"
  min?: number;
  max?: number;
};

export type SurveyRepeatFrequency = 'none' | 'monthly' | 'quarterly' | 'yearly';

export type SurveyFormStatus = 'draft' | 'published' | 'closed';

export type SurveyForm = {
  id: string;
  title: string;
  punjabiTitle?: string;
  description: string;
  instructions?: string;
  category?: 'Infrastructure' | 'Academic' | 'Audit & Inventory' | 'Religious & Langar' | 'General';
  targetBranchIds: string[]; // ['all'] or array of specific branch IDs
  // Two-level Google-Form flow:
  // - audience 'branches': Admin/Head-office form, filled once per branch.
  // - audience 'staff': Branch form, filled once per staff member (branch can create for its staff).
  audience?: 'branches' | 'staff';
  createdByRole?: 'admin' | 'branch' | 'staff' | string;
  ownerBranchId?: string; // branch that created a staff-level form
  ownerBranchName?: string;
  deadline: string; // ISO date string or YYYY-MM-DD
  repeatFrequency: SurveyRepeatFrequency;
  status: SurveyFormStatus;
  questions: SurveyQuestion[];
  createdBy: string;
  createdByName?: string;
  createdAt: string;
  updatedAt: string;
  isTemplate?: boolean;
  /** Google Forms provider linkage; legacy records intentionally omit these fields. */
  provider?: 'legacy' | 'google_forms';
  googleFormId?: string;
  googleFormUrl?: string;
  googleEditorUrl?: string;
  googleConnectionId?: string;
  googleQuestionIdMap?: Record<string, string>;
  googleItemIdMap?: Record<string, string>;
  googleSyncStatus?: 'pending' | 'synced' | 'failed';
  googleLastSyncedAt?: string;
  googleResponseCount?: number;
};

export type SurveyAttachment = {
  name: string;
  type?: string;
  size?: number;
  dataUrl?: string; // base64 or storage url
  uploadedAt: string;
};

export type SurveyResponseStatus = 'draft' | 'submitted';

export type SurveyResponse = {
  id: string; // `${surveyId}_${branchId}` for branch forms, `${surveyId}_${branchId}_${staffKey}` for staff forms
  surveyId: string;
  branchId: string;
  branchName: string;
  staffKey?: string; // employee/user id when audience === 'staff'
  staffName?: string;
  status: SurveyResponseStatus;
  answers: Record<string, any>; // questionId -> answer (string, number, boolean, string[])
  attachments?: Record<string, SurveyAttachment[]>; // questionId -> array of attachments
  submittedBy: string;
  submittedByName?: string;
  submittedByRole?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
  submittedAt?: string;
};

// ---------------------------------------------------------------------------
// TIMETABLE & ACADEMIC SCHEDULING
// ---------------------------------------------------------------------------
export type DayOfWeek = 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday' | 'Saturday';

export type SubjectCategory = 'Core Academic' | 'Science & Lab' | 'Languages' | 'Divinity & Moral Science' | 'Vocational & Computer' | 'Sports & Co-Curricular' | 'Other';

export type AcademicBoard = 'PSEB' | 'CBSE' | 'ICSE' | 'Cambridge / IB' | 'General';

export type AcademicSubject = {
  id: string;
  name: string;
  code?: string;
  category: SubjectCategory;
  branchId?: string;
  board?: AcademicBoard;
  isElective?: boolean;
};

export type TimetablePeriod = {
  id: string;
  branchId?: string;
  periodNumber: number;
  periodName?: string; // e.g. "Period 1", "Zero Period", "Recess"
  startTime: string; // "08:30"
  endTime: string;   // "09:15"
  day: DayOfWeek;
  classId: string;
  className: string;
  section?: string;
  subject: string;
  subjectCategory?: SubjectCategory;
  teacherId?: string; // employeeId or user uid
  teacherName?: string;
  roomNumber?: string;
  isSubstitution?: boolean;
  substitutionTeacherId?: string;
  substitutionTeacherName?: string;
  substitutionReason?: string;
  originalTeacherId?: string;
  originalTeacherName?: string;
  substitutionDate?: string;
  notes?: string;
};

export type TeacherSubjectMapping = {
  id: string;
  teacherId: string; // employee id
  teacherName: string;
  employeeId?: string;
  department?: string;
  branchId: string;
  academicYear?: string;
  primarySubjects: string[]; // primary subject names or codes
  secondarySubjects?: string[];
  electiveSubjects?: string[]; // optional / elective subjects
  subjectCategory?: SubjectCategory;
  classes: string[]; // e.g. ["10th-A", "9th-B"]
  sections?: string[];
  maxPeriodsPerWeek?: number;
  maxPeriodsPerDay?: number;
  assignedPeriodsPerWeek?: number;
  teachingEligibility?: string[];
  notes?: string;
  updatedAt?: string;
};

export type TeacherAvailability = {
  id: string; // teacherId or custom id
  teacherId: string;
  teacherName: string;
  branchId: string;
  availableDays: DayOfWeek[]; // default Monday-Saturday
  maxDailyPeriods: number; // default 6
  maxWeeklyPeriods: number; // default 30
  minDailyPeriods?: number;
  preferredFreePeriods?: number[];
  // Day -> array of period numbers that are marked unavailable / free
  unavailablePeriods: Partial<Record<DayOfWeek, number[]>>;
  workloadStatus?: 'underloaded' | 'balanced' | 'overloaded' | 'unassigned';
  notes?: string;
  updatedAt?: string;
};

export type TimetableSubstitutionLog = {
  id: string;
  periodId: string;
  branchId: string;
  date: string;
  day: DayOfWeek;
  periodNumber: number;
  className: string;
  section?: string;
  subject: string;
  originalTeacherId: string;
  originalTeacherName: string;
  substituteTeacherId: string;
  substituteTeacherName: string;
  reason: string;
  status: 'active' | 'cancelled';
  recordedBy?: string;
  createdAt: string;
};

export type TimetableSchedule = {
  id: string;
  branchId: string;
  title: string; // e.g. "Session 2025-26 Master Schedule"
  academicYear: string;
  periods: TimetablePeriod[];
  effectiveFrom: string;
  effectiveTo?: string;
  createdAt: string;
  updatedAt: string;
  status: 'Draft' | 'Active' | 'Archived';
};

// ---------------------------------------------------------------------------
// STAFF MANAGEMENT: NON-TEACHING DUTIES, TASKS, RECRUITMENT, SERVICE BOOK & TRAINING
// ---------------------------------------------------------------------------
export type NonTeachingDuty = {
  id: string;
  employeeId: string;
  employeeName: string;
  branchId: string;
  branchName?: string;
  department: string;
  dutyTitle: string;
  description: string;
  frequency: 'daily' | 'weekly' | 'monthly' | 'as_needed' | 'event_based';
  assignedDate: string;
  dueDate?: string;
  assignedOfficerName: string;
  assignedOfficerId?: string;
  status: 'pending' | 'in_progress' | 'completed' | 'overdue' | 'reassigned';
  reassignedToId?: string;
  reassignedToName?: string;
  remarks?: string;
  supportingDocUrl?: string;
  createdAt: string;
  updatedAt: string;
  createdBy?: string;
  createdByName?: string;
  verificationStatus?: 'pending' | 'verified' | 'rejected' | 'expired';
  schemaVersion?: number;
};

export type HrTask = {
  id: string;
  title: string;
  description: string;
  assignedEmployeeIds: string[];
  assignedEmployeeNames: string[];
  branchId: string;
  department: string;
  priority: 'low' | 'medium' | 'high' | 'urgent';
  dueDate: string;
  status: 'todo' | 'in_progress' | 'completed' | 'blocked' | 'cancelled';
  instructions?: string;
  attachments?: { name: string; url: string }[];
  progressPercent: number; // 0 - 100
  completionRemarks?: string;
  createdBy: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
  verificationStatus?: 'pending' | 'verified' | 'rejected' | 'expired';
  schemaVersion?: number;
};

export type RecruitmentVacancy = {
  id: string;
  branchId: string;
  branchName?: string;
  title: string;
  department: string;
  designation: string;
  category: 'Teaching' | 'Non-Teaching' | 'Administrative' | 'Support';
  numberOfPositions: number;
  requiredQualification: string;
  requiredExperience: string;
  approvalStatus: 'Draft' | 'Submitted' | 'Approved' | 'Rejected' | 'Closed';
  approvedBy?: string;
  approvedDate?: string;
  jobDescription?: string;
  applicantsCount?: number;
  hiredCount?: number;
  closingDate?: string;
  createdAt: string;
  updatedAt: string;
};

export type VacancyApplicant = {
  id: string;
  vacancyId: string;
  vacancyTitle: string;
  branchId: string;
  fullName: string;
  email: string;
  phone: string;
  qualification: string;
  experienceYears: number;
  resumeUrl?: string;
  appliedDate: string;
  status: 'applied' | 'shortlisted' | 'interview_scheduled' | 'selected' | 'rejected' | 'hired';
  interviewDate?: string;
  interviewRemarks?: string;
  selectionRemarks?: string;
  convertedEmployeeId?: string;
  createdAt: string;
  updatedAt: string;
};

export type ServiceBookEntryType =
  | 'Initial Appointment'
  | 'Confirmation'
  | 'Designation Change'
  | 'Department Transfer'
  | 'Branch Transfer'
  | 'Promotion'
  | 'Annual Increment'
  | 'Special Pay Increment'
  | 'Sanctioned Leave'
  | 'Training & Qualification'
  | 'Disciplinary Action'
  | 'Commendation / Award'
  | 'Retirement / Relieving';

export type EmployeeServiceBookEntry = {
  id: string;
  employeeId: string;
  employeeName: string;
  branchId: string;
  entryType: ServiceBookEntryType;
  entryDate: string; // YYYY-MM-DD
  title: string;
  description: string;
  orderNumber?: string;
  previousDesignation?: string;
  newDesignation?: string;
  previousBranch?: string;
  newBranch?: string;
  previousBasicPay?: number;
  newBasicPay?: number;
  authorizedBy: string;
  verificationStatus?: 'pending' | 'verified' | 'rejected' | 'expired';
  verifiedBy?: string | null;
  verifiedAt?: string | null;
  createdBy?: string;
  createdByName?: string;
  schemaVersion?: number;
  supportingDocUrl?: string;
  remarks?: string;
  createdAt: string;
};

export type EmployeeTrainingRecord = {
  id: string;
  employeeId: string;
  employeeName: string;
  branchId: string;
  programmeTitle: string;
  conductedBy: string;
  category: 'Pedagogy' | 'Curriculum' | 'Technical / IT' | 'Administrative' | 'Gurmat & Sikh Values' | 'Safety & Compliance';
  startDate: string;
  endDate: string;
  durationHours: number;
  certificateUrl?: string;
  remarks?: string;
  status: 'enrolled' | 'completed' | 'exempted';
  createdAt: string;
};

export type EmployeeAppraisalReview = {
  id: string;
  employeeId: string;
  employeeName: string;
  branchId: string;
  reviewPeriod: string; // e.g. "2024-2025 Annual"
  reviewDate: string;
  reviewerId: string;
  reviewerName: string;
  ratingScore: number; // 1-5 or 1-10
  strengths: string;
  areasOfImprovement: string;
  recommendations: string;
  promotionRecommended: boolean;
  incrementRecommended: boolean;
  status: 'draft' | 'submitted' | 'approved';
  createdAt: string;
};

// ---------------------------------------------------------------------------
// DIGITAL DIARY (TEACHER & STUDENT / BRANCH)
// ---------------------------------------------------------------------------
export type DigitalDiaryEntry = {
  id: string;
  branchId: string;
  branchName?: string;
  date: string; // YYYY-MM-DD
  classId?: string;
  class?: string;
  className?: string;
  section?: string;
  subject: string;
  teacherId: string;
  teacherName: string;
  topicCovered: string;
  homeworkAssigned: string;
  submissionDeadline?: string;
  remarks?: string;
  attachments?: ({ name: string; url: string; type?: string } | string)[];
  lectureCompleted?: boolean;
  status: 'Published' | 'Draft' | 'published' | 'draft';
  createdAt: string;
  updatedAt?: string;
  // --- Chapter workflow linkage (chapter workspace <-> digital diary sync) ---
  /** What kind of activity produced this diary line item. */
  activityType?: AcademicWorkType | 'lecture';
  /** Manual entries and chapter-driven entries can both be opened from the diary. */
  linkType?: 'manual' | 'chapter_assignment' | 'chapter_material';
  chapterId?: string;
  chapterTitle?: string;
  chapterNumber?: number;
  /** Set when this diary entry was published from a chapter assignment. */
  assignmentId?: string;
  /** Set when this diary entry was published from a chapter material upload. */
  materialId?: string;
  /** Mirrors the linked assignment lifecycle so the diary stays synchronized. */
  assignmentStatus?: AcademicAssignmentStatus;
  /** Live roll-up of submissions for the linked assignment (staff/management views). */
  submissionStats?: AcademicSubmissionStats;
};

// ---------------------------------------------------------------------------
// CHAPTER LEARNING WORKFLOW (CHAPTER CONTENT, CLASSWORK, HOMEWORK & SUBMISSIONS)
// ---------------------------------------------------------------------------

/** Work types a teacher can publish directly from a chapter. */
export type AcademicWorkType =
  | 'homework'
  | 'classwork'
  | 'notebook'
  | 'worksheet'
  | 'announcement'
  | 'deadline';

/**
 * ASSIGNMENT STATUS (lifecycle, stored on the assignment document)
 *  draft      -> authored but not visible to students/parents
 *  published  -> visible to the class; students may submit (late flag after deadline)
 *  closed     -> no further submissions accepted
 *  completed  -> teacher finished reviewing/marking the whole task
 *  cancelled  -> withdrawn from the class (diary entry is archived alongside)
 */
export type AcademicAssignmentStatus = 'draft' | 'published' | 'closed' | 'completed' | 'cancelled';

/**
 * ASSIGNMENT PHASE (derived from deadline + status, never stored)
 *  upcoming -> before the 24h reminder window
 *  due_soon -> deadline within the next 24 hours
 *  overdue  -> deadline passed while still accepting work
 *  closed   -> status is closed / completed / cancelled
 */
export type AcademicAssignmentPhase = 'upcoming' | 'due_soon' | 'overdue' | 'closed';

/**
 * SUBMISSION STATUS (lifecycle, stored on the submission document)
 *  submitted         -> first hand-in by the student
 *  under_review      -> teacher has opened the work for review
 *  changes_requested -> teacher asked the student to correct/resubmit
 *  resubmitted       -> student sent a new attempt after corrections
 *  reviewed          -> marks/remarks recorded by the teacher
 *  completed         -> work accepted and closed for the student
 *
 * DERIVED STATES (no submission document exists yet)
 *  not_submitted -> deadline still open
 *  missing       -> deadline passed with nothing handed in
 */
export type AcademicSubmissionStatus =
  | 'submitted'
  | 'under_review'
  | 'changes_requested'
  | 'resubmitted'
  | 'reviewed'
  | 'completed';

export type AcademicSubmissionState = AcademicSubmissionStatus | 'not_submitted' | 'missing';

/** Chapter learning-material categories uploaded by teachers. */
export type AcademicMaterialKind = 'notebook' | 'bookwork' | 'worksheet' | 'reference' | 'other';

export type AcademicMaterialStatus = 'draft' | 'published' | 'archived';

/** Lightweight reference to a file stored in the `academic_files` collection. */
export type AcademicFileRef = {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  previewable?: boolean;
};

export type AcademicSubmissionStats = {
  total: number;
  submitted: number;
  pending: number;
  reviewed: number;
  completed: number;
  missing: number;
};

/** Chapter content upload (notebook work / bookwork / worksheets / references). */
export type ChapterMaterial = {
  id: string;
  branchId: string;
  branchName?: string;
  classId: string;
  className: string;
  section?: string;
  subjectId?: string;
  subjectName: string;
  chapterId: string;
  chapterTitle?: string;
  chapterNumber?: number;
  kind: AcademicMaterialKind;
  title: string;
  instructions?: string;
  dueDate?: string;
  files: AcademicFileRef[];
  status: AcademicMaterialStatus;
  teacherId: string;
  teacherName: string;
  academicYear?: string;
  createdAt: string;
  updatedAt?: string;
  publishedAt?: string;
};

/** Chapter-driven classwork / homework / notebook / worksheet / announcement / deadline. */
export type ChapterAssignment = {
  id: string;
  branchId: string;
  branchName?: string;
  classId: string;
  className: string;
  /** Targeted sections; `['all']` means the whole class. */
  sections: string[];
  subjectId?: string;
  subjectName: string;
  chapterId: string;
  chapterTitle?: string;
  chapterNumber?: number;
  workType: AcademicWorkType;
  title: string;
  instructions: string;
  /** Submission deadline (YYYY-MM-DD or ISO timestamp). */
  deadline?: string;
  maxMarks?: number;
  attachmentFiles: AcademicFileRef[];
  linkedMaterialIds: string[];
  status: AcademicAssignmentStatus;
  teacherId: string;
  teacherName: string;
  /** Assignment-level feedback shown to students once work is completed. */
  feedback?: string;
  /** Digital diary entry kept in sync with this assignment. */
  diaryEntryId?: string;
  /** Optional targeted students (defaults to the whole class/section). */
  targetStudentIds?: string[];
  /** Idempotent reminder markers (ISO dates). */
  remindersSent?: { dueSoon?: string; overdue?: string };
  submissionSummary?: AcademicSubmissionStats;
  academicYear?: string;
  createdAt: string;
  updatedAt?: string;
  createdBy?: string;
};

/** One student's hand-in for one assignment (single doc per student + assignment). */
export type ChapterSubmission = {
  id: string;
  assignmentId: string;
  branchId: string;
  classId: string;
  className: string;
  section?: string;
  subjectName: string;
  chapterId: string;
  chapterTitle?: string;
  workType: AcademicWorkType;
  /** Denormalized copies so lists render without extra joins. */
  assignmentTitle: string;
  deadline?: string;
  studentId: string;
  studentName: string;
  admissionNo?: string;
  answerText?: string;
  files: AcademicFileRef[];
  attempt: number;
  submittedAt: string;
  isLate: boolean;
  status: AcademicSubmissionStatus;
  marks?: number;
  remarks?: string;
  reviewedBy?: string;
  reviewedByName?: string;
  reviewedAt?: string;
  correctionRequest?: string;
  correctionsRequestedAt?: string;
  createdAt: string;
  updatedAt?: string;
};

/** In-app notification events emitted by the academic workflow. */
export type AcademicNotificationEvent =
  | 'assignment_published'
  | 'material_published'
  | 'reminder_due_soon'
  | 'reminder_overdue'
  | 'submission_received'
  | 'corrections_requested'
  | 'work_reviewed'
  | 'work_completed';

// ---------------------------------------------------------------------------
// STUDENT & STAFF ID CARDS
// ---------------------------------------------------------------------------
export type IdCardTemplate = {
  id: string;
  branchId: string;
  targetType: 'Student' | 'Staff';
  templateName: string;
  layout: 'Vertical' | 'Horizontal';
  primaryColor: string;
  accentColor: string;
  institutionName: string;
  institutionSubtitle?: string;
  showQrCode: boolean;
  showBarcode: boolean;
  showBloodGroup: boolean;
  showEmergencyContact: boolean;
  showTransportRoute: boolean;
  signatoryTitle: string;
  authorizedSignatoryUrl?: string;
  logoUrl?: string;
  isDefault?: boolean;
  createdAt: string;
};

export type GeneratedIdCard = {
  id: string;
  branchId: string;
  branchName?: string;
  targetType: 'Student' | 'Staff' | 'student' | 'staff';
  targetId?: string; // studentId or employeeId
  holderId?: string;
  holderName?: string;
  name?: string;
  identifier?: string; // Admission No or Biometric/Staff ID
  classNameOrDesignation?: string;
  classOrDesignation?: string;
  rollNoOrEmpCode?: string;
  fatherOrHusbandName?: string;
  phoneNumber?: string;
  emergencyPhone?: string;
  emergencyContact?: string;
  bloodGroup?: string;
  address?: string;
  photoUrl?: string;
  validThrough?: string;
  validUpto?: string;
  routeAssigned?: string;
  issuedAt?: string;
  qrCodeData?: string;
  status: 'Issued' | 'Expired' | 'Revoked' | 'active' | 'expired' | 'revoked';
};

// ---------------------------------------------------------------------------
// BUS PASS / TRANSPORT PASS
// ---------------------------------------------------------------------------
export type BusPass = {
  id: string;
  passNumber: string; // e.g. "PASS-2026-0042"
  branchId: string;
  branchName?: string;
  targetType: 'Student' | 'Staff' | 'student' | 'staff';
  targetId?: string;
  holderId?: string;
  holderName?: string;
  name?: string;
  identifier?: string; // Admission No or Staff ID
  classNameOrDesignation?: string;
  classOrDesignation?: string;
  photoUrl?: string;
  vehicleRegistration?: string;
  vehicleModel?: string;
  busNumber?: string;
  seatNumber?: string;
  pickupStop?: string;
  dropStop?: string;
  routeId?: string;
  routeName?: string;
  routeNumber?: string;
  stopName?: string;
  tripType?: 'Both Ways' | 'Morning Only' | 'Afternoon Only';
  fareAmount: number;
  paymentStatus?: 'Paid' | 'Pending' | 'Exempt';
  fareStatus?: 'paid' | 'pending' | 'exempt' | 'Paid' | 'Pending' | 'Exempt';
  validFrom: string;
  validUntil?: string;
  validUpto?: string;
  qrCodeData?: string;
  status: 'Active' | 'Expired' | 'Suspended' | 'active' | 'expired' | 'suspended';
  issuedAt?: string;
  issuedBy?: string;
  emergencyPhone?: string;
};

// ---------------------------------------------------------------------------
// INSTITUTIONAL CERTIFICATES (BONAFIDE, CHARACTER, TRANSFER, MERIT, SERVICE)
// ---------------------------------------------------------------------------
export type CertificateType =
  | 'Bonafide Certificate'
  | 'Character Certificate'
  | 'Transfer Certificate (TC)'
  | 'Date of Birth Certificate'
  | 'Merit & Achievement Certificate'
  | 'Fee Concession Certificate'
  | 'Experience / Service Certificate'
  | 'No Objection Certificate (NOC)'
  | 'bonafide'
  | 'character'
  | 'transfer'
  | 'service';

export type CertificateTemplate = {
  id: string;
  branchId?: string;
  name?: string;
  title: string;
  certificateType: CertificateType;
  headerTitle?: string;
  headerSubtitle?: string;
  bodyTemplate: string; // supports {{name}}, {{fatherName}}, {{admissionNo}}, {{class}}, {{session}}, {{conduct}}, {{date}}
  signatory1Title?: string;
  signatory2Title?: string;
  signatory3Title?: string;
  signatoryName?: string;
  signatoryTitle?: string;
  hasQrVerification?: boolean;
  showSeal?: boolean;
  borderStyle?: 'Ornate' | 'Modern' | 'Minimalist' | 'Classic SGPC Gold';
  createdAt?: string;
  status?: 'Draft' | 'Issued' | 'Revoked' | 'approved';
};

export type IssuedCertificate = {
  id: string;
  certificateNumber: string; // e.g. "SGPC/CERT/2026/014"
  branchId: string;
  branchName?: string;
  templateId?: string;
  title?: string;
  certificateType: CertificateType;
  targetType?: 'Student' | 'Staff';
  recipientType?: 'student' | 'staff' | 'Student' | 'Staff';
  targetId?: string;
  recipientId?: string;
  recipientName: string;
  fatherOrHusbandName?: string;
  motherName?: string;
  admissionNoOrStaffId?: string;
  classOrDesignation?: string;
  classOrDepartment?: string;
  academicSession?: string;
  dateOfBirth?: string;
  conduct?: 'Excellent' | 'Good' | 'Satisfactory';
  leavingReason?: string;
  purpose?: string;
  issueDate: string;
  validUntil?: string;
  renderedContent?: string;
  issuedByName?: string;
  issuedByRole?: string;
  signatoryName?: string;
  signatoryTitle?: string;
  status: 'Issued' | 'Draft' | 'Revoked' | 'approved';
  qrVerificationCode?: string;
  qrCodeData?: string;
};

export type CommunicationRequestPurpose =
  | 'Permission Request'
  | 'Purchase Approval'
  | 'Duty Assignment / Duty Permission'
  | 'Information / Intimation'
  | 'Official Reply / Compliance Report'
  | 'Action Required'
  | 'General Correspondence'
  | 'Survey / Form Assignment';

export type BranchLetterheadTemplate = {
  id: string;
  branchId: string;
  branchName: string;
  version: number;
  isActive: boolean;
  effectiveDate?: string;
  templateType: 'custom_image' | 'pdf' | 'docx' | 'standard_branding' | 'image' | 'digital_config';
  letterheadImageUrl?: string;
  headerImageUrl?: string;
  footerImageUrl?: string;
  branchLogoUrl?: string;
  logoUrl?: string;
  institutionHeader?: string;
  subHeader?: string;
  addressLine?: string;
  contactPhone?: string;
  contactEmail?: string;
  authorizedSignatory?: string;
  signatoryDesignation?: string;
  paperSize?: string;
  marginTopMm?: number;
  marginBottomMm?: number;
  marginLeftMm?: number;
  marginRightMm?: number;
  orgName?: string;
  branchDetails?: string;
  address?: string;
  contact?: string;
  topMargin?: number;
  bottomMargin?: number;
  leftMargin?: number;
  rightMargin?: number;
  refPlacement?: 'left' | 'right';
  datePlacement?: 'left' | 'right';
  signatory1?: string;
  signatory2?: string;
  signatory3?: string;
  uploadedBy?: string;
  uploadedByName?: string;
  createdAt?: string;
  updatedAt?: string;
};

export type OfficialWorkflowStatus =
  | 'Pending Approval' // Pending Approval — Official Response Awaited
  | 'Under Review'
  | 'More Info Required'
  | 'Returned for Correction'
  | 'On Hold'
  | 'Approved'
  | 'Rejected'
  | 'Execution Pending'
  | 'Work in Progress'
  | 'Completion Submitted'
  | 'Completed'
  | 'Cancelled';

export type OfficialWorkflowRequest = {
  id: string;
  referenceNo: string;
  referenceNumber?: string;
  letterId?: string;
  surveyId?: string;
  branchId: string;
  branchName: string;
  senderUid: string;
  senderName: string;
  requesterName?: string;
  senderEmail: string;
  recipientId: string; // branchId, 'HEAD_OFFICE', or user uid
  recipientName: string;
  purpose: CommunicationRequestPurpose;
  subcategory?: string;
  subject: string;
  description: string;
  priority: 'Routine' | 'Urgent' | 'Immediate' | 'Confidential';
  requiredAction?: string;
  dueDate?: string;

  // Specific payload for Purchase
  purchaseDetails?: {
    itemDescription: string;
    quantity: number;
    estimatedAmount: number;
    vendorQuotationUrl?: string;
    budgetHead?: string;
    actualAmount?: number;
    invoiceUrl?: string;
  };

  // Specific payload for Duty
  dutyDetails?: {
    dutyType: string;
    staffIds: string[];
    staffNames: string[];
    staffInvolved?: string[];
    startDate: string;
    endDate?: string;
    destination?: string;
    purpose: string;
    invitationOrderUrl?: string;
  };

  // Status & Lifecycle
  status: OfficialWorkflowStatus;

  // Official Response / Decision Letter Verification
  officialResponse?: {
    letterRefNo: string;
    responseRefNumber?: string;
    issuingAuthority: string;
    decisionDate: string;
    decision: 'Approved' | 'Rejected' | 'Returned for Correction';
    decisionLetterUrl?: string;
    decisionLetterBase64?: string;
    verifiedByUid: string;
    verifiedByName: string;
    verifiedAt: string;
    verificationNotes?: string;
  };

  // Completion Evidence
  completion?: {
    submittedByUid: string;
    submittedByName: string;
    submittedAt: string;
    completionNotes: string;
    evidenceUrls?: string[];
    verifiedByUid?: string;
    verifiedByName?: string;
    verifiedAt?: string;
    isVerified: boolean;
  };
  completionEvidence?: any;

  // Audit and History
  history: {
    stage: string;
    actionBy: string;
    actionByName: string;
    actionRole?: string;
    timestamp: string;
    remarks?: string;
  }[];

  createdAt: string;
  updatedAt: string;
};

export type FeedbackCategory =
  | 'Institutional Issue'
  | 'Grievance / Complaint'
  | 'Workplace Environment'
  | 'Suggestion / Improvement'
  | 'Developer Feedback / Suggestion'
  | 'Harassment / Safety'
  | 'General Query'
  | string;

export type FeedbackPriority = 'Low' | 'Medium' | 'High' | 'Urgent';

/** The concrete action the developer desk took on a ticket, not just a status flip. */
export type FeedbackResolutionAction =
  | 'In Review'
  | 'Fixed / Deployed'
  | 'Configuration Updated'
  | 'Data Corrected'
  | 'Duplicate'
  | 'Rejected / Not Reproducible'
  | 'Needs More Information';

export type StaffFeedback = {
  id: string;
  staffUserId: string;
  staffEmployeeId?: string;
  staffName: string;
  staffDesignation?: string;
  staffEmail?: string;
  staffPhone?: string;
  branchId: string;
  branchName: string;
  submitterRole: string;
  targetStaffId?: string;
  targetStaffName?: string;
  category: FeedbackCategory;
  priority: FeedbackPriority;
  subject: string;
  description: string;
  attachmentUrl?: string;
  attachmentName?: string;
  isAnonymous?: boolean;
  status: 'Pending' | 'In Review' | 'Resolved' | 'Dismissed';
  adminResponse?: string;
  respondedBy?: string;
  respondedAt?: string;
  /** What was actually done when the desk answered this ticket. */
  resolutionAction?: FeedbackResolutionAction;
  /** Help Desk ticket reference, when the item arrived through that channel. */
  ticketRef?: string;
  source?: 'help_desk' | 'staff_hub' | 'developer_desk';
  /** Every action taken on the ticket, newest last. */
  adminActionLog?: { action: FeedbackResolutionAction | string; note?: string; by: string; at: string }[];
  createdAt: string;
  updatedAt: string;
};

export type StaffNotice = {
  id: string;
  title: string;
  noticeNumber?: string;
  noticeType?: string;
  referenceNo?: string;
  issueDate?: string;
  content: string;
  issuedBy: string;
  issuedByName: string;
  branchId?: string;
  targetBranchId?: string;
  targetType: 'all' | 'branch' | 'individual';
  targetStaffId?: string;
  isRead?: boolean;
  acknowledgedAt?: string;
  attachmentUrl?: string;
  createdAt: string;
  updatedAt?: string;
};

// =============================================================================
// ACADEMIC & E-LEARNING SCHOOL ERP CORE TYPES
// =============================================================================

export interface AcademicSession {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  isActive: boolean;
  terms: { id: string; name: string; startDate: string; endDate: string }[];
  branchId?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface AcademicClass {
  id: string;
  name: string;
  code: string;
  sections: string[];
  branchId?: string;
  orderIndex: number;
}

export interface AcademicTextbook {
  id: string;
  title: string;
  author?: string;
  publisher?: string;
  edition?: string;
  coverImageUrl?: string;
  pdfUrl?: string;
}

export interface AcademicChapter {
  id: string;
  subjectId: string;
  subjectName?: string;
  classId: string;
  className?: string;
  textbookId?: string;
  chapterNumber: number;
  title: string;
  punjabiTitle?: string;
  learningOutcomes: string[];
  plannedHours: number;
  completedHours?: number;
  status: 'draft' | 'under_review' | 'approved' | 'published';
  version: number;
  branchId?: string;
  createdBy: string;
  createdAt: string;
  updatedAt?: string;
}

export interface ConceptMasteryItem {
  id: string;
  conceptName: string;
  punjabiName?: string;
  status: 'Mastered' | 'Developing' | 'Weak' | 'Not Assessed';
  evidenceScore: number; // 0-100
  evidenceSource: string; // e.g., 'Chapter Quiz 1, Notebook Assignment'
  explanation: string;
  lastAssessedDate?: string;
  recommendedAction?: string;
}

export interface MisconceptionItem {
  id: string;
  conceptId?: string;
  conceptName: string;
  misconception: string;
  whyIncorrect: string;
  remedialExplanation: string;
  targetedVideoUrl?: string;
  suggestedPracticeQuestion?: string;
  isConfirmedByTeacher?: boolean;
}

export interface AdaptivePracticeQuestion {
  id: string;
  conceptName: string;
  difficulty: 'Foundation' | 'Standard' | 'Advanced';
  question: string;
  options?: string[];
  correctAnswer: string;
  explanation: string;
  scaffoldingHint?: string;
}

export interface PersonalizedRevisionItem {
  id: string;
  conceptName: string;
  urgency: 'High' | 'Medium' | 'Low';
  reason: string; // e.g. "Repeated mistakes in exam prep", "Upcoming Midterm Exam"
  suggestedResource: string;
  recommendedRetestDate: string;
  status: 'Pending' | 'Completed';
}

export interface TextbookAlignmentReport {
  overallScore: number; // 0-100
  status: 'Aligned' | 'Needs Review' | 'Discrepancies Found';
  auditedDate: string;
  alignedOutcomes: string[];
  omittedOutcomes: string[];
  unsupportedClaims: string[];
  suggestedCorrections: string[];
  teacherApproved?: boolean;
  teacherRemarks?: string;
}

export interface TextbookUploadMetadata {
  fileUrl?: string;
  fileName: string;
  fileSizeMb?: number;
  pageRange?: string;
  extractedTextPreview?: string;
  keyHeadings?: string[];
  diagramCount?: number;
  confirmedByTeacher: boolean;
  verifiedAt?: string;
  verifiedBy?: string;
}

export type AcademicMaterialType = 'textbook' | 'notebook' | 'workbook';

export interface AcademicUploadedMaterial {
  id: string;
  type: AcademicMaterialType;
  title: string;
  fileName: string;
  fileId?: string;
  fileSizeBytes?: number;
  mimeType?: string;
  contentPreview?: string;
  chapterId?: string;
  uploadedAt: string;
  uploadedBy?: string;
  status: 'uploaded' | 'processed' | 'needs_review';
}

export interface ChapterResourceBundle {
  id: string;
  chapterId: string;
  branchId?: string;
  textbookUpload?: TextbookUploadMetadata;
  uploadedMaterials?: AcademicUploadedMaterial[];
  curatedVideos: {
    id: string;
    title: string;
    url: string;
    platform: 'youtube' | 'local' | 'vimeo';
    durationSec?: number;
    description?: string;
    verifiedByExpert?: boolean;
    language?: 'English' | 'Punjabi' | 'Hindi';
    approvedByTeacher?: boolean;
  }[];
  textbookQA: {
    id: string;
    question: string;
    answer: string;
    pageNumber?: number;
    difficulty?: 'Easy' | 'Medium' | 'Hard';
    conceptName?: string;
  }[];
  notebookWork: {
    id: string;
    topic: string;
    notes: string;
    important: boolean;
    conceptName?: string;
  }[];
  summary: {
    keyDefinitions: string[];
    summaryText: string;
    punjabiSummary?: string;
    additionalFacts?: string[];
    learningOutcomes?: string[];
  };
  worksheets: {
    id: string;
    title: string;
    description?: string;
    fileUrl?: string;
    isPrintable: boolean;
    questionCount?: number;
    difficulty?: 'Easy' | 'Medium' | 'Hard' | 'Foundation' | 'Standard' | 'Advanced';
    digitalQuestions?: any[];
  }[];
  flashcards: {
    id: string;
    front: string;
    back: string;
    hint?: string;
    conceptName?: string;
  }[];
  masteryMap?: ConceptMasteryItem[];
  misconceptions?: MisconceptionItem[];
  adaptiveQuestions?: AdaptivePracticeQuestion[];
  revisionSchedule?: PersonalizedRevisionItem[];
  alignmentReport?: TextbookAlignmentReport;
  approvalStatus: 'draft' | 'expert_review' | 'approved' | 'published';
  assignedExpertId?: string;
  reviewedBy?: string;
  reviewRemarks?: string;
  approvedBy?: string;
  approvalDate?: string;
  version: number;
  createdAt: string;
  updatedAt?: string;
}

export interface LessonPlanEntry {
  id: string;
  teacherId: string;
  teacherName: string;
  classId: string;
  className: string;
  section: string;
  subjectId: string;
  subjectName: string;
  chapterId: string;
  chapterTitle: string;
  planDate: string;
  topicsPlanned: string[];
  topicsTaught: string[];
  homeworkAssigned?: string;
  status: 'Draft' | 'Submitted' | 'Approved' | 'Handed Over' | 'Completed';
  substituteTeacherId?: string;
  substituteTeacherName?: string;
  handoverRemarks?: string;
  branchId: string;
  createdAt: string;
  updatedAt?: string;
}

export interface BatchModuleJob {
  id: string;
  branchId: string;
  createdBy: string;
  createdByName?: string;
  createdAt: string;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  totalChapters: number;
  completedChapters: number;
  targetClasses: string[];
  targetSubjects: string[];
  failedChapters: { chapterTitle: string; reason: string }[];
  options: {
    generateAiSummaries: boolean;
    generateWorksheets: boolean;
    generateQuizzes: boolean;
    generateFlashcards: boolean;
  };
  log?: string[];
}

export interface LiveClassroomSession {
  id: string;
  branchId: string;
  classId: string;
  section: string;
  subjectId: string;
  chapterId?: string;
  teacherId: string;
  teacherName: string;
  topic: string;
  startTime: string;
  durationMinutes: number;
  zoomMeetingId: string;
  joinUrl: string;
  startUrl?: string;
  password?: string;
  platform?: 'zoom' | 'google_meet' | 'teams' | 'custom';
  status: 'scheduled' | 'live' | 'completed' | 'cancelled';
  recordingUrl?: string;
  attendeesCount?: number;
  createdAt: string;
}

// =============================================================================
// STUDENT PERFORMANCE, RANKING & ADAPTIVE ACADEMIC SYSTEM
// =============================================================================

export type LearningLevel = 'Level 1 — Foundation' | 'Level 2 — Developing' | 'Level 3 — Proficient' | 'Level 4 — Advanced' | 'Level 5 — Enrichment';

export type RecognitionCategory =
  | 'Academic Excellence'
  | 'Best Behaviour'
  | 'Best Classwork'
  | 'Best Homework'
  | 'Most Improved Student'
  | 'Consistent Effort'
  | 'All-Round Performance';

export interface StudentMonthlyEvaluation {
  id: string;
  studentId: string;
  studentName: string;
  rollNumber: string;
  classId: string;
  className: string;
  section: string;
  branchId: string;
  month: string; // e.g., "2026-03"
  academicSession: string; // e.g., "2026-2027"

  // Category scores (0 - 100)
  academicScore: number;
  behaviourScore: number;
  classworkScore: number;
  homeworkScore: number;
  attendanceScore: number;
  overallScore: number;

  // Adaptive Learning Level per subject
  subjectLevels: Record<string, LearningLevel>; // subjectId -> LearningLevel

  // Remarks & Tracking
  teacherRemarks: string;
  coordinatorRemarks?: string;
  academicRemarks?: string;
  strengths: string[];
  areasOfImprovement: string[];
  recommendedInterventions: string[];

  // Nomination & Status
  nominatedForRecognition?: RecognitionCategory[];
  status: 'Draft' | 'Submitted' | 'Coordinator_Reviewed' | 'Approved' | 'Published';
  approvedBy?: string;
  approvedByName?: string;
  approvalDate?: string;

  evaluatedBy: string;
  evaluatedByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface StudentRankRecord {
  rank: number;
  previousRank?: number;
  studentId: string;
  studentName: string;
  rollNumber: string;
  className: string;
  section: string;
  academicScore: number;
  behaviourScore: number;
  classworkScore: number;
  homeworkScore: number;
  attendanceScore: number;
  overallScore: number;
  isJointRank: boolean;
  coordinatorRemarks?: string;
  trend: 'up' | 'down' | 'same';
}

export interface StudentOfTheMonthAward {
  id: string;
  studentId: string;
  studentName: string;
  rollNumber: string;
  className: string;
  section: string;
  branchId: string;
  month: string; // "2026-03"
  academicSession: string;
  category: RecognitionCategory;
  citation: string;
  nominationScore: number;
  status: 'Nominated' | 'Approved' | 'Published';
  approvedBy?: string;
  approvedDate?: string;
  certificateGenerated: boolean;
  certificateUrl?: string;
  createdAt: string;
}

export interface AdaptiveLearningPath {
  studentId: string;
  subjectId: string;
  subjectName: string;
  currentLevel: LearningLevel;
  consecutiveHighScores: number;
  consecutiveLowScores: number;
  recommendedQuizzes: string[];
  recommendedWorksheets: string[];
  recommendedVideos: string[];
  remedialConceptGaps: string[];
  advancedChallenges: string[];
  lastEvaluated: string;
}

// ---------------------------------------------------------------------------
// CLASS LEARNING GROUPS & REMEDIAL SYSTEM
// ---------------------------------------------------------------------------
export type LearningGroupTier = 'Beginner' | 'Intermediate' | 'Advanced';

export interface ClassLearningGroup {
  id: string;
  branchId: string;
  className: string;
  section?: string;
  subjectName?: string;
  name: string; // e.g. "Foundation Builders (Beginner)", "Curriculum Achievers (Intermediate)", "Olympiad Scholars (Advanced)"
  tier: LearningGroupTier;
  color?: string;
  teacherId?: string;
  teacherName?: string;
  studentIds: string[];
  studentCount?: number;
  description?: string;
  focusConcepts?: string[];
  recommendedDifficulty: 'Foundation' | 'Standard' | 'Advanced';
  remedialEnabled: boolean;
  remedialSchedule?: {
    days: string[];
    timeSlot: string;
    room?: string;
    teacherName?: string;
  };
  createdAt: string;
  updatedAt?: string;
}

export interface RemedialClassSession {
  id: string;
  branchId: string;
  className: string;
  subjectName: string;
  groupId: string;
  groupName: string;
  groupTier: LearningGroupTier;
  topic: string;
  date: string;
  startTime: string;
  endTime: string;
  roomOrMode: string;
  instructorId?: string;
  instructorName: string;
  learningGapsAddressed: string[];
  status: 'Scheduled' | 'Live' | 'Completed' | 'Cancelled';
  attendanceStudentIds: string[];
  outcomeNotes?: string;
  materialsProvided?: string[];
  meetingLink?: string;
  createdAt: string;
}

// ---------------------------------------------------------------------------
// STUDENT HOUSES & POINTS
// ---------------------------------------------------------------------------
export interface StudentHouse {
  id: string;
  branchId: string;
  name: string; // e.g. "Sahibzada Ajit Singh Ji House"
  code: string; // e.g. "SAS"
  color: string; // hex or tailwind class
  houseMasterId?: string;
  houseMasterName?: string;
  totalPoints: number;
  motto?: string;
  description?: string;
  studentCount?: number;
  createdAt: string;
  updatedAt?: string;
}

export interface HousePointLog {
  id: string;
  branchId: string;
  houseId: string;
  houseName: string;
  studentId?: string;
  studentName?: string;
  points: number;
  category: 'Sports' | 'Academics' | 'Discipline' | 'Cultural' | 'Gatka' | 'Divinity' | 'Other';
  reason: string;
  awardedBy: string;
  awardedByName?: string;
  date: string;
  createdAt: string;
}

// ---------------------------------------------------------------------------
// RECEPTION & FRONT DESK
// ---------------------------------------------------------------------------
export interface AdmissionEnquiry {
  id: string;
  branchId: string;
  candidateName: string;
  fatherName: string;
  motherName?: string;
  phone: string;
  email?: string;
  classApplyingFor: string;
  academicSession: string;
  previousSchool?: string;
  address?: string;
  city?: string;
  state?: string;
  pincode?: string;
  gender?: 'Male' | 'Female' | 'Other';
  section?: string;
  dateOfBirth?: string;
  status: 'Enquired' | 'Follow-up' | 'Registered' | 'Approved' | 'Rejected' | 'Closed';
  notes?: string;
  assignedTo?: string;
  assignedToName?: string;
  nextFollowUpDate?: string;
  enquiryDate: string;
  createdAt: string;
  registeredStudentId?: string;
}

export interface VisitorLog {
  id: string;
  branchId: string;
  visitorName: string;
  phone: string;
  purpose: string;
  whomToMeet: string;
  whomToMeetType: 'Staff' | 'Principal' | 'Student' | 'Office';
  checkInTime: string;
  checkOutTime?: string;
  idProofType?: string;
  idProofNumber?: string;
  passNumber: string;
  status: 'Checked-In' | 'Checked-Out';
  remarks?: string;
  recordedBy: string;
  date: string;
  createdAt: string;
}

export interface GatePass {
  id: string;
  branchId: string;
  passNumber: string;
  passType: 'Student' | 'Staff' | 'Visitor';
  personId?: string;
  personName: string;
  className?: string;
  reason: string;
  accompanyingPerson?: string;
  approvedBy: string;
  approvedByName?: string;
  outTime: string;
  expectedReturnTime?: string;
  actualReturnTime?: string;
  status: 'Active' | 'Returned' | 'Overdue' | 'Closed';
  date: string;
  createdAt: string;
}

export interface CallLog {
  id: string;
  branchId: string;
  callerName: string;
  phone: string;
  callType: 'Incoming' | 'Outgoing';
  purpose: string;
  durationMinutes?: number;
  followUpDate?: string;
  notes: string;
  recordedBy: string;
  date: string;
  createdAt: string;
}

export interface PostalRecord {
  id: string;
  branchId: string;
  referenceNo: string;
  type: 'Dispatch' | 'Receive';
  senderTitle: string;
  recipientTitle: string;
  address: string;
  trackingNumber?: string;
  courierAgency?: string;
  description: string;
  date: string;
  recordedBy: string;
  createdAt: string;
}

export interface FrontDeskComplaint {
  id: string;
  branchId: string;
  complaintNumber: string;
  complainantName: string;
  phone: string;
  category: 'Academic' | 'Transport' | 'Facilities' | 'Staff' | 'Fee' | 'General';
  description: string;
  status: 'Pending' | 'In-Progress' | 'Resolved' | 'Closed';
  assignedTo?: string;
  assignedToName?: string;
  resolutionNotes?: string;
  date: string;
  createdAt: string;
}

// ---------------------------------------------------------------------------
// LIBRARY & CIRCULATION
// ---------------------------------------------------------------------------
export interface BookCategory {
  id: string;
  branchId: string;
  name: string;
  code?: string;
  description?: string;
  createdAt: string;
}

export interface LibraryBook {
  id: string;
  branchId: string;
  accessionNumber: string;
  title: string;
  author: string;
  publisher?: string;
  edition?: string;
  isbn?: string;
  categoryId: string;
  categoryName: string;
  shelfLocation?: string;
  totalCopies: number;
  availableCopies: number;
  price?: number;
  status: 'Available' | 'Low' | 'Out of Stock' | 'Archived';
  description?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface BookIssueRecord {
  id: string;
  branchId: string;
  bookId: string;
  accessionNumber: string;
  bookTitle: string;
  borrowerType: 'Student' | 'Staff';
  borrowerId: string;
  borrowerName: string;
  borrowerAdmissionNo?: string;
  borrowerPhone?: string;
  issueDate: string;
  dueDate: string;
  returnDate?: string;
  finePerDay: number;
  calculatedFine: number;
  paidFine: number;
  status: 'Issued' | 'Returned' | 'Overdue';
  remarks?: string;
  issuedBy: string;
  createdAt: string;
}

// ---------------------------------------------------------------------------
// SMS, EMAIL & BULK MESSAGING
// ---------------------------------------------------------------------------
export interface CommunicationTemplate {
  id: string;
  branchId: string;
  channel: 'SMS' | 'Email' | 'WhatsApp';
  name: string;
  subject?: string;
  body: string;
  variables: string[]; // e.g. ["{{student_name}}", "{{due_amount}}"]
  isActive: boolean;
  createdAt: string;
}

export interface MessageQueueItem {
  id: string;
  branchId: string;
  channel: 'SMS' | 'Email' | 'WhatsApp';
  recipientType: 'Student' | 'Staff' | 'Parent' | 'Custom';
  recipientContact: string; // phone or email
  recipientName?: string;
  subject?: string;
  message: string;
  status: 'Pending' | 'Sent' | 'Failed' | 'Queued';
  sentAt?: string;
  error?: string;
  scheduledFor?: string;
  triggerType?: 'Manual' | 'Birthday' | 'FeeReminder' | 'AttendanceAlert' | 'Broadcast';
  createdAt: string;
}

export interface SmsProviderConfig {
  branchId: string;
  provider: 'Fast2SMS' | 'Twilio' | 'MSG91' | 'CustomHTTP';
  apiKey: string;
  senderId?: string;
  accountSid?: string;
  authToken?: string;
  balance?: number;
  currency?: string;
  isEnabled: boolean;
  updatedAt: string;
}

// ---------------------------------------------------------------------------
// INTERNAL AUDIT ENGINE, OBJECTIONS, INSPECTIONS & HEALTH SCORING
// ---------------------------------------------------------------------------
export type AuditObjectionSeverity = 'Minor' | 'Major' | 'Critical';

export type AuditObjectionStatus =
  | 'Open'
  | 'Branch Responded'
  | 'Reopened'
  | 'Escalated to Secretary'
  | 'Resolved';

export type AuditModuleCategory =
  | 'Fee Management'
  | 'Salary Management'
  | 'Financial Accounting'
  | 'Budget & Grants'
  | 'Purchase & Bills'
  | 'Banking & Cash Control'
  | 'Advances & Recovery'
  | 'Inventory & Assets';

export interface AuditObjectionResponse {
  id: string;
  respondedBy: string;
  responderName: string;
  responderRole: string;
  message: string;
  evidenceRef?: string;
  evidenceUrl?: string;
  respondedAt: string;
}

export interface AuditResolutionCertificate {
  certificateNo: string;
  resolvedBy: string;
  resolvedByName: string;
  resolvedAt: string;
  closingRemarks: string;
}

export interface AuditObjection {
  id: string;
  referenceNo: string;
  branchId: string;
  branchName: string;
  module: AuditModuleCategory | string;
  transactionId?: string;
  transactionRef?: string;
  transactionType?: string;
  amount: number;
  severity: AuditObjectionSeverity;
  observation: string;
  requiredAction: string;
  deadline: string;
  supportingRefs?: string;
  status: AuditObjectionStatus;
  issuedBy: string;
  issuedByName: string;
  issuedAt: string;
  financialYear?: string;
  responses: AuditObjectionResponse[];
  resolutionCertificate?: AuditResolutionCertificate | null;
  updatedAt: string;
}

export interface AuditInspectionRecord {
  id: string;
  inspectionNo: string;
  branchId: string;
  branchName: string;
  inspectionType: 'Physical' | 'Digital' | 'Special Audit' | 'Annual Verification';
  scheduledDate: string;
  completedDate?: string;
  inspectorUid: string;
  inspectorName: string;
  scopeModules: string[];
  findingsSummary: string;
  recommendations: string;
  status: 'Scheduled' | 'In Progress' | 'Report Issued' | 'Closed';
  createdAt: string;
  updatedAt: string;
}

export interface AuditCalendarEntry {
  id: string;
  branchId: string;
  branchName: string;
  cadence: 'Monthly' | 'Quarterly' | 'Annual' | 'Special';
  title: string;
  periodLabel: string;
  dueDate: string;
  assignedAuditorName: string;
  status: 'Scheduled' | 'In Progress' | 'Completed' | 'Overdue';
  createdAt: string;
}

export interface AuditComplianceNotice {
  id: string;
  noticeNo: string;
  branchId: string;
  branchName: string;
  subject: string;
  statutoryRequirement: string;
  dueDate: string;
  issuedBy: string;
  issuedByName: string;
  status: 'Pending Submission' | 'Submitted' | 'Verified';
  branchRemarks?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AuditRuleConfig {
  id: string;
  ruleKey: string;
  name: string;
  module: AuditModuleCategory;
  severity: AuditObjectionSeverity;
  thresholdAmount?: number;
  daysThreshold?: number;
  enabled: boolean;
  effectiveDate: string;
  exceptionPolicy: string;
  updatedBy?: string;
  updatedAt?: string;
}
