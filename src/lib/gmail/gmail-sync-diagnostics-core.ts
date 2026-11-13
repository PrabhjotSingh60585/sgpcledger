/**
 * SGPC Ledger — Gmail sync diagnostics (evaluation core)
 * ─────────────────────────────────────────────────────────────────────────────
 * Pure functions that explain, message by message, what the bank-alert sync and
 * the inward/outward Dak sync would do with a piece of mail. They hold no Gmail
 * or Firestore clients so the rules can be unit tested without credentials.
 *
 * The decision order intentionally mirrors syncBranchBankEmails() and
 * syncGmailDak(): sender allowlist → parsable content → date range → duplicate.
 */

import {
  DEFAULT_APPROVED_BANK_SENDERS,
  extractAmount,
  extractTransactionType,
  isApprovedBankSender,
  parseBankAlertEmail,
} from './bank-email-parser-service';
import type { BankSenderConfig } from './gmail-types';

export type DiagnosticDirection = 'BANK' | 'INWARD' | 'OUTWARD';
export type DiagnosticVerdict = 'WOULD_IMPORT' | 'DUPLICATE' | 'SKIPPED';

export interface DiagnosticAttachment {
  filename: string;
  mimeType: string;
  size: number;
  allowed: boolean;
}

export interface DiagnosticEvaluation {
  verdict: DiagnosticVerdict;
  reasonCode: string;
  reason: string;
  parsed?: Record<string, string | number | null>;
}

const SKIPPED = 'SKIPPED' as const;
const DUPLICATE = 'DUPLICATE' as const;
const WOULD_IMPORT = 'WOULD_IMPORT' as const;

/** Extracts the bare address from a From header. */
function bareAddress(fromHeader: string): string {
  const raw = String(fromHeader || '').toLowerCase();
  return (raw.match(/<\s*([^>]+)\s*>/)?.[1] || raw.match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/)?.[0] || '').trim();
}

/**
 * Mirrors the Gmail `from:` semantics used by the inward sync: an allowlist
 * entry containing "@" must match the sender address exactly, otherwise it is
 * treated as a domain.
 */
export function senderMatchesAllowlist(fromHeader: string, entries: string[]): boolean {
  const address = bareAddress(fromHeader);
  if (!address) return false;
  const domain = address.slice(address.lastIndexOf('@') + 1);
  return (entries || [])
    .map((value) => String(value || '').trim().toLowerCase().replace(/^@/, ''))
    .filter(Boolean)
    .some((entry) => (entry.includes('@') ? address === entry : domain === entry));
}

function financialYearFor(date: string): string {
  const [year, month] = String(date).split('-').map(Number);
  const start = month >= 4 ? year : year - 1;
  return start + '-' + String((start + 1) % 100).padStart(2, '0');
}

export interface BankMessageInput {
  branchId: string;
  messageId: string;
  from: string;
  subject: string;
  body: string;
  dateHeader?: string;
  startDate: string;
  endDate: string;
  alreadyIngested: boolean;
  customSenders?: string[];
}

/**
 * Explains how syncBranchBankEmails() would treat one bank alert email.
 */
export function evaluateBankMessage(input: BankMessageInput): DiagnosticEvaluation {
  const customConfigs: BankSenderConfig[] = (input.customSenders || [])
    .map((value) => String(value || '').trim().toLowerCase())
    .filter(Boolean)
    .map((value, index) => ({
      id: 'custom-bank-' + index,
      bankName: 'Configured Bank',
      domainPattern: value.includes('@') ? '' : value,
      senderEmails: value.includes('@') ? [value] : [],
      active: true,
    }));

  const sender = isApprovedBankSender(input.from, [...DEFAULT_APPROVED_BANK_SENDERS, ...customConfigs]);
  if (!sender.isApproved) {
    return {
      verdict: SKIPPED,
      reasonCode: 'UNAPPROVED_SENDER',
      reason:
        'Sender is not an approved bank address or domain, so the sync drops this mail. Add the sender to GMAIL_BANK_APPROVED_SENDERS (or use an approved bank domain).',
    };
  }

  const fullText = input.subject + ' ' + input.body;
  const amount = extractAmount(fullText);
  if (!amount || amount <= 0) {
    return {
      verdict: SKIPPED,
      reasonCode: 'NO_AMOUNT',
      reason: 'No rupee amount could be read from the subject or body, so the alert is not importable as a transaction.',
    };
  }

  const transactionType = extractTransactionType(input.body, input.subject);
  if (!transactionType) {
    return {
      verdict: SKIPPED,
      reasonCode: 'NO_TRANSACTION_TYPE',
      reason: 'The alert does not say whether money was credited or debited, so the transaction type is unknown.',
    };
  }

  const parsed = parseBankAlertEmail({
    messageId: input.messageId,
    from: input.from,
    to: 'me',
    subject: input.subject,
    dateHeader: input.dateHeader,
    body: input.body,
    branchId: input.branchId,
    activeFinancialYear: financialYearFor(input.startDate),
  });

  const transactionDate = String(parsed.transactionDate || parsed.date || '').slice(0, 10);
  if (transactionDate < input.startDate || transactionDate > input.endDate) {
    return {
      verdict: SKIPPED,
      reasonCode: 'OUTSIDE_DATE_RANGE',
      reason:
        'The parsed transaction date (' + transactionDate + ') falls outside the selected range, so the sync discards it. Widen the range if this date is wrong for the selected period.',
    };
  }

  if (input.alreadyIngested) {
    return {
      verdict: DUPLICATE,
      reasonCode: 'DUPLICATE_MESSAGE',
      reason: 'This Gmail message was already ingested into the bank inbox.',
    };
  }

  return {
    verdict: WOULD_IMPORT,
    reasonCode: 'READY',
    reason: 'Approved sender with a parsable ' + transactionType.toLowerCase() + ' amount inside the selected range.',
    parsed: {
      bankName: parsed.bankName,
      amount: parsed.amount,
      transactionType: parsed.transactionType,
      transactionDate,
      referenceNo: parsed.referenceNo,
      accountSuffix: parsed.accountSuffix,
      narration: parsed.narration,
    },
  };
}

export interface DakMessageInput {
  direction: 'INWARD' | 'OUTWARD';
  from: string;
  senders: string[];
  attachmentsOnly: boolean;
  attachments: DiagnosticAttachment[];
  alreadyIngested: boolean;
}

/**
 * Explains how syncGmailDak() would treat one inward or outward email.
 */
export function evaluateDakMessage(input: DakMessageInput): DiagnosticEvaluation {
  if (input.direction === 'INWARD') {
    if (!input.senders.length) {
      return {
        verdict: SKIPPED,
        reasonCode: 'NO_APPROVED_SENDERS',
        reason:
          'No approved inward senders are configured for this institution, so inward sync aborts before reading any mail. Add the Head Office / auction sender addresses or domains.',
      };
    }
    if (!senderMatchesAllowlist(input.from, input.senders)) {
      return {
        verdict: SKIPPED,
        reasonCode: 'UNAPPROVED_SENDER',
        reason: 'Sender is not in the approved Head Office / auction allowlist for this institution, so the message is not imported.',
      };
    }
  }

  if (input.attachmentsOnly && !input.attachments.length) {
    return {
      verdict: SKIPPED,
      reasonCode: 'NO_ATTACHMENT',
      reason: 'The sync is filtered to attachment mail and this message has no attachments. Clear "Only mail with attachments" to import plain correspondence.',
    };
  }

  if (input.attachmentsOnly && !input.attachments.some((attachment) => attachment.allowed)) {
    return {
      verdict: SKIPPED,
      reasonCode: 'NO_SUPPORTED_ATTACHMENT',
      reason: 'Every attachment uses a file type the Dak pipeline does not store (supported: PDF, JPEG, PNG, WEBP, DOC/DOCX, XLS/XLSX, TXT, CSV).',
    };
  }

  if (input.alreadyIngested) {
    return {
      verdict: DUPLICATE,
      reasonCode: 'DUPLICATE_MESSAGE',
      reason: 'This Gmail message already has a Dak record for this direction.',
    };
  }

  return {
    verdict: WOULD_IMPORT,
    reasonCode: 'READY',
    reason:
      input.direction === 'INWARD'
        ? 'Approved sender and the mail satisfies the active filters.'
        : 'Sent mail satisfies the active filters and has no Dak record yet.',
    parsed: { attachmentCount: input.attachments.length },
  };
}
