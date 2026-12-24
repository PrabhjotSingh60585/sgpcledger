/**
 * SGPC Ledger - Bank Email Parser Service
 *
 * High-accuracy multi-bank regex parser specialized for Indian institutional bank alerts:
 * - State Bank of India (SBI)
 * - Punjab National Bank (PNB)
 * - HDFC Bank
 * - ICICI Bank
 * - Axis Bank
 * - Bank of Baroda
 * - Robust Generic Indian Bank Fallback
 *
 * Extracts: Transaction Type (CREDIT/DEBIT), Amount, Date, Account Suffix, UTR/Ref #, Narration, Available Balance.
 */

import { ParsedBankAlert, BankSenderConfig, BankTransactionType } from './gmail-types';
import { hashTransactionKey } from './gmail-crypto';

export const DEFAULT_APPROVED_BANK_SENDERS: BankSenderConfig[] = [
  {
    id: 'sbi',
    bankName: 'State Bank of India',
    domainPattern: 'sbi.co.in',
    senderEmails: ['alerts@sbi.co.in', 'ibankingalerts@sbi.co.in', 'donotreply@sbi.co.in'],
    active: true,
    notes: 'Treasury & main operational disbursement account',
  },
  {
    id: 'pnb',
    bankName: 'Punjab National Bank',
    domainPattern: 'pnb.co.in',
    senderEmails: ['pnbalert@pnb.co.in', 'alerts@pnb.co.in', 'donotreply@pnb.co.in'],
    active: true,
    notes: 'Development funds and infrastructure grants account',
  },
  {
    id: 'hdfc',
    bankName: 'HDFC Bank',
    domainPattern: 'hdfcbank.net',
    senderEmails: ['alerts@hdfcbank.net', 'alerts@hdfcbank.com'],
    active: true,
    notes: 'Coupi fee collection and student online payments account',
  },
  {
    id: 'icici',
    bankName: 'ICICI Bank',
    domainPattern: 'icicibank.com',
    senderEmails: ['alerts@icicibank.com', 'donotreply@icicibank.com'],
    active: true,
    notes: 'Campus operational expenditure',
  },
  {
    id: 'axis',
    bankName: 'Axis Bank',
    domainPattern: 'axisbank.com',
    senderEmails: ['alerts@axisbank.com'],
    active: true,
    notes: 'Institutional auxiliary account',
  },
  {
    id: 'bob',
    bankName: 'Bank of Baroda',
    domainPattern: 'bankofbaroda.com',
    senderEmails: ['alerts@bankofbaroda.com', 'bobalerts@bankofbaroda.com'],
    active: true,
    notes: 'Regional educational account',
  },
];

export interface RawEmailInput {
  messageId: string;
  threadId?: string;
  from: string;
  to: string;
  subject: string;
  body: string; // Plaintext or HTML converted to text
  dateHeader?: string;
  branchId: string;
  institutionName?: string;
  activeFinancialYear: string;
}

/**
 * Checks whether an incoming sender email matches an approved institutional bank domain or email.
 */
export function isApprovedBankSender(
  fromEmail: string,
  approvedSenders: BankSenderConfig[] = DEFAULT_APPROVED_BANK_SENDERS
): { isApproved: boolean; bankName?: string } {
  const header = String(fromEmail || '').toLowerCase();
  const address = (header.match(/<\s*([^>]+)\s*>/)?.[1] || header.match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/)?.[0] || '').trim();
  const separator = address.lastIndexOf('@');
  if (separator < 1) return { isApproved: false };
  const email = address.slice(0, separator + 1) + address.slice(separator + 1).replace(/\.$/, '');
  const domain = email.slice(email.lastIndexOf('@') + 1);

  for (const config of approvedSenders) {
    if (!config.active) continue;
    const exactEmails = config.senderEmails.map(value => value.toLowerCase());
    if (exactEmails.includes(email)) return { isApproved: true, bankName: config.bankName };
    if (domain === config.domainPattern.toLowerCase()) return { isApproved: true, bankName: config.bankName };
  }
  return { isApproved: false };
}
/**
 * Cleans HTML tags, &nbsp;, and excessive whitespace into plain text.
 */
export function sanitizeEmailText(rawHtmlOrText: string): string {
  if (!rawHtmlOrText) return '';
  return rawHtmlOrText
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Normalizes Indian date strings (e.g., "08-Nov-2026", "08/11/2026", "2026-11-08") to ISO "YYYY-MM-DD".
 */
export function normalizeDateToIso(rawDate: string): string {
  if (!rawDate) return new Date().toISOString().slice(0, 10);

  // Already YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(rawDate.trim())) {
    return rawDate.trim();
  }

  // DD-MM-YYYY or DD/MM/YYYY
  const dmyMatch = rawDate.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/);
  if (dmyMatch) {
    const day = dmyMatch[1].padStart(2, '0');
    const month = dmyMatch[2].padStart(2, '0');
    const year = dmyMatch[3].length === 2 ? `20${dmyMatch[3]}` : dmyMatch[3];
    return `${year}-${month}-${day}`;
  }

  // DD-Mon-YYYY or DD Mon YYYY (e.g. 08-Nov-2026 or 08 Nov 2026)
  const monthNames: Record<string, string> = {
    jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06',
    jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12',
  };

  const monMatch = rawDate.match(/(\d{1,2})[-/.\s]([a-zA-Z]{3})[-/.\s](\d{2,4})/);
  if (monMatch) {
    const day = monMatch[1].padStart(2, '0');
    const mon = monthNames[monMatch[2].toLowerCase()];
    const year = monMatch[3].length === 2 ? `20${monMatch[3]}` : monMatch[3];
    if (mon) return `${year}-${mon}-${day}`;
  }

  // Native Date parsing fallback
  const parsed = new Date(rawDate);
  if (!isNaN(parsed.getTime())) {
    return parsed.toISOString().slice(0, 10);
  }

  return new Date().toISOString().slice(0, 10);
}

/**
 * Parses numeric currency amount from string, cleaning out commas and symbols.
 */
export function extractAmount(text: string): number | null {
  // Matches "Rs. 25,000.00", "INR 1,50,000", "₹ 4,500.50"
  // Alerts are routinely sent without thousands separators ("Rs.48500.00",
  // "INR 125651"), so accept a full digit run with optional Indian/Western
  // grouping instead of capping the integer part at three digits.
  const patterns = [
    /(?:INR|Rs\.?|₹)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/i,
    /(?:amount\s*(?:of)?\s*(?:INR|Rs\.?|₹)?)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/i,
    /(?:for|by|with)\s*(?:INR|Rs\.?|₹)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/i,
  ];

  for (const pat of patterns) {
    const match = text.match(pat);
    if (match && match[1]) {
      const clean = match[1].replace(/,/g, '');
      const val = parseFloat(clean);
      if (!isNaN(val) && val > 0) return val;
    }
  }

  return null;
}

/**
 * Determines transaction type (CREDIT vs DEBIT) with priority weighting.
 */
export function extractTransactionType(text: string, subject: string): BankTransactionType | null {
  const combined = `${subject} ${text}`.toLowerCase();

  const creditMatches = (combined.match(/\b(credit|credited|deposited|inward|received|transferred to your|cr\b)/g) || []).length;
  const debitMatches = (combined.match(/\b(debit|debited|withdrawn|outward|payment of|spent|dr\b|deducted)/g) || []).length;

  if (creditMatches > debitMatches) return 'CREDIT';
  if (debitMatches > creditMatches) return 'DEBIT';

  // Fallback explicit patterns
  if (/has been credited|credited with|received rs|deposited/i.test(combined)) return 'CREDIT';
  if (/has been debited|debited for|withdrawn from|debited from/i.test(combined)) return 'DEBIT';

  return null;
}

/**
 * Extracts bank account suffix (e.g. *30129, **4099, 8812).
 */
export function extractAccountSuffix(text: string): string {
  const patterns = [
    /(?:A\/C|A\/c|Account|acct|acc)[^\d]*([0-9]{3,6})/i,
    /(?:X{2,}|[*]{2,})([0-9]{3,6})/i,
    /(?:ending\s*(?:in|with)?\s*)([0-9]{3,6})/i,
  ];

  for (const pat of patterns) {
    const match = text.match(pat);
    if (match && match[1]) return match[1];
  }

  return 'General';
}

/**
 * Extracts Reference Number / UTR / UPI Ref / Cheque No.
 */
export function extractReferenceNo(text: string, messageId: string): string {
  const patterns = [
    /(?:UTR|UTR\s*No\.?|Ref\s*No\.?|Reference\s*No\.?|Ref)[:\s#]*([a-zA-Z0-9]{6,24})/i,
    /(?:UPI\s*Ref(?:\s*No\.?)?|UPI\s*Txn\s*ID)[:\s#]*([0-9]{10,16})/i,
    /(?:Txn\s*ID|Transaction\s*ID)[:\s#]*([a-zA-Z0-9]{8,24})/i,
    /(?:Cheque\s*No\.?|Chq\s*No\.?)[:\s#]*([0-9]{6})/i,
  ];

  for (const pat of patterns) {
    const match = text.match(pat);
    if (match && match[1]) return match[1].trim().toUpperCase();
  }

  // Fallback to deterministic clean message ID hash so reference is never completely blank
  return `MSG-${messageId.replace(/[^a-zA-Z0-9]/g, '').slice(-8).toUpperCase()}`;
}

/**
 * Extracts Narration or Party details.
 */
export function extractNarration(text: string, bankName: string, type: BankTransactionType): string {
  // Look for info / info: / by / to / narration phrases
  const infoMatch = text.match(/(?:Info|Description|Narration|Remarks|by|to)\s*[:\-]\s*([^\n\r.]+)/i);
  if (infoMatch && infoMatch[1]) {
    const raw = infoMatch[1].trim();
    if (raw.length > 3 && raw.length < 80) return raw;
  }

  return `${bankName} ${type === 'CREDIT' ? 'Inward Inflow' : 'Outward Disbursement'} Alert`;
}

/**
 * Master parser: Converts raw email into a structured ParsedBankAlert.
 */
export function parseBankAlertEmail(input: RawEmailInput): ParsedBankAlert {
  const cleanBody = sanitizeEmailText(input.body);
  const cleanSubject = sanitizeEmailText(input.subject);
  const fullText = `${cleanSubject} ${cleanBody}`;

  const approved = isApprovedBankSender(input.from);
  const bankName = approved.bankName || 'Institutional Bank';

  const transactionType = extractTransactionType(cleanBody, cleanSubject) || 'CREDIT';
  const amount = extractAmount(fullText) || 0;
  const accountSuffix = extractAccountSuffix(fullText);
  const referenceNo = extractReferenceNo(fullText, input.messageId);
  const narration = extractNarration(cleanBody, bankName, transactionType);

  const isCashDeposit = transactionType === 'CREDIT' && /(?:cash\s*dep(?:osit)?|cdm\s*cash|by\s*cash|cash\s*receipt|cdm-cash|branch\s*cash|deposit\s*slip)/i.test(fullText);

  // Extract date from email text, or fallback to header date, or current date
  const dateMatch = fullText.match(/\b(\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}|\d{1,2}[-/.\s][a-zA-Z]{3}[-/.\s]\d{2,4})\b/);
  const rawDateStr = dateMatch ? dateMatch[0] : input.dateHeader || new Date().toISOString();
  const transactionDate = normalizeDateToIso(rawDateStr);

  // Deterministic ID for deduplication
  const id = hashTransactionKey([input.branchId, bankName, amount, transactionDate, referenceNo, accountSuffix]);

  const isFailed = amount <= 0;

  return {
    id,
    branchId: input.branchId,
    institutionName: input.institutionName || 'SGPC Campus',
    bankName,
    senderEmail: input.from,
    recipientEmail: input.to,
    transactionType,
    type: transactionType,
    amount,
    isCashDeposit,
    transactionDate,
    date: transactionDate,
    rawTimestamp: input.dateHeader || new Date().toISOString(),
    accountSuffix,
    referenceNo,
    referenceNumber: referenceNo,
    narration,
    messageId: input.messageId,
    threadId: input.threadId,
    snippet: cleanBody.slice(0, 180),
    status: isFailed ? 'FAILED' : 'NEW',
    reconciliationStatus: isFailed ? 'FAILED' : 'NEW',
    requiresAccountantApproval: true,
    matchedLedgerEntries: [],
    originalEmailReference: {
      messageId: input.messageId,
      sender: input.from,
      subject: input.subject,
      receivedAt: input.dateHeader || new Date().toISOString(),
    },
    financialYear: input.activeFinancialYear || '2026-27',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}
