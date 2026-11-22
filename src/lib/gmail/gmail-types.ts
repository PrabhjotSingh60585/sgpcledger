/**
 * SGPC Ledger - Gmail API Integration
 * Unified Types and Data Models
 */

export type GmailScopePurpose = 'communication' | 'banking' | 'both' | 'forms';

export type GmailConnectionStatus =
  | 'Connected'
  | 'Needs Reconnect'
  | 'Disconnected'
  | 'Pending Verification';

export interface GmailConnectionRecord {
  id: string; // e.g. branchId_email
  branchId: string;
  institutionName: string;
  email: string;
  displayName?: string;
  avatarUrl?: string;
  purpose: GmailScopePurpose;
  /** Last requested OAuth purpose, used to return the administrator to the correct module. */
  lastAuthorizationPurpose?: GmailScopePurpose;
  scopes: string[];
  status: GmailConnectionStatus;
  connectedAt: string;
  lastVerifiedAt: string;
  lastSyncAt?: string;
  authorizedByUserId: string;
  authorizedByUserName?: string;
  error?: string;
  // Encrypted tokens are managed server-side only in gmail_tokens collection
  hasRefreshToken: boolean;
  // Whether the stored Gmail OAuth consent includes Drive access.
  // The Drive scopes are part of the same consent as the Gmail scopes, so no
  // separate Drive app or setup is required.
  hasDriveAccess: boolean;
  encryptedRefreshToken?: string;
  accessToken?: string;
  tokenExpiresAt?: number;
}

export interface BankSenderConfig {
  id: string;
  bankName: string;
  domainPattern: string; // e.g. "hdfcbank.net" or "sbi.co.in"
  senderEmails: string[]; // e.g. ["alerts@hdfcbank.net"]
  active: boolean;
  notes?: string;
}

export type BankTransactionType = 'CREDIT' | 'DEBIT';

export type BankAlertReconciliationStatus =
  | 'NEW'
  | 'MATCHED'
  | 'UNMATCHED'
  | 'DUPLICATE'
  | 'DUPLICATE_ALERT'
  | 'REQUIRES_VERIFICATION'
  | 'VERIFIED'
  | 'FAILED'
  | 'REJECTED';

export interface ParsedBankAlert {
  id: string; // Deterministic hash
  branchId: string;
  institutionName?: string;
  bankName: string;
  senderEmail?: string;
  recipientEmail?: string;
  transactionType: BankTransactionType;
  type?: BankTransactionType;
  amount: number;
  currency?: string;
  transactionDate: string; // YYYY-MM-DD
  date: string; // YYYY-MM-DD
  rawTimestamp?: string;
  accountSuffix: string; // Last 4-5 digits e.g. "30129", "8812", "4099"
  referenceNo: string; // UTR, UPI Ref, Cheque No, or Bank Txn ID
  referenceNumber?: string;
  narration: string;
  partyName?: string;
  availableBalance?: number;
  messageId?: string; // Gmail Message-ID header or ID
  threadId?: string;
  snippet?: string;
  status: BankAlertReconciliationStatus;
  reconciliationStatus: BankAlertReconciliationStatus;
  confidenceScore?: number; // 0 to 100
  matchedVoucherId?: string;
  matchedVoucherType?: string;
  matchedPaymentId?: string;
  matchedPaymentName?: string;
  matchedPaymentAdmissionNo?: string;
  isSimulated?: boolean;
  isCashDeposit?: boolean;
  linkedCashDepositId?: string;
  paymentMatchStatus?: 'EXACT_UTR_AMOUNT_MATCH' | 'AMOUNT_ONLY_SUGGESTION' | 'AMBIGUOUS_MATCH' | 'PAYMENT_STATUS_CONFLICT' | 'NO_MATCH' | 'ALREADY_VERIFIED';
  postedJournalId?: string;
  approvedBy?: string;
  approvedAt?: string;
  rejectionReason?: string;
  financialYear?: string;
  createdAt?: string;
  updatedAt?: string;
  requiresAccountantApproval?: boolean;
  matchedLedgerEntries?: any[];
  hashKey?: string;
  originalEmailReference: {
    messageId: string;
    sender: string;
    subject: string;
    receivedAt: string;
  };
}

export interface GmailSyncLog {
  id: string;
  branchId: string;
  connectionId?: string;
  email?: string;
  type?: string;
  syncType?: 'BANK_EMAIL_SCAN' | 'COMMUNICATION_SYNC' | 'DIAGNOSTIC_TEST';
  status: 'SUCCESS' | 'PARTIAL' | 'FAILED';
  emailsScanned?: number;
  messagesScanned?: number;
  alertsFound?: number;
  transactionsImported?: number;
  duplicatesSkipped?: number;
  duplicatesDetected?: number;
  newAlertsSaved?: number;
  errorsCount?: number;
  errorMessage?: string;
  timestamp: string;
  triggeredBy?: string;
}

export interface GmailAccessLog {
  id: string;
  connectionId: string;
  branchId: string;
  action: string;
  performedBy: string;
  timestamp: string;
  status: 'SUCCESS' | 'FAILED';
  ipAddress?: string;
  details?: string;
}

export interface GmailMessageItem {
  id: string;
  threadId: string;
  from: string;
  to: string[] | string;
  cc?: string;
  bcc?: string;
  subject: string;
  date: string;
  snippet: string;
  bodyHtml?: string;
  bodyText?: string;
  labels?: string[];
  labelIds?: string[];
  hasAttachments: boolean;
  attachments?: Array<{
    filename: string;
    mimeType: string;
    size: number;
    attachmentId?: string;
  }>;
  isRead: boolean;
  isImportant?: boolean;
}

export interface SendGmailPayload {
  branchId?: string;
  to: string[] | string;
  cc?: string[] | string;
  bcc?: string[] | string;
  subject: string;
  body?: string;
  bodyHtml?: string;
  bodyText?: string;
  purpose?: string;
  templateId?: string;
  threadId?: string;
  inReplyTo?: string;
  attachments?: Array<{
    filename: string;
    mimeType?: string;
    base64Content?: string;
    contentBase64?: string;
  }>;
  isAnnouncement?: boolean;
  recipientType?: 'STUDENTS' | 'PARENTS' | 'STAFF' | 'MANAGEMENT' | 'EXTERNAL';
}
