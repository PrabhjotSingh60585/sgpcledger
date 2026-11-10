/**
 * SGPC Ledger — Gmail Bank Transaction Service
 * ─────────────────────────────────────────────────────────────────────────────
 * Connects to authorised banking Gmail accounts, queries transaction alert emails,
 * extracts debit/credit parameters via BankEmailParser, checks deduplication,
 * and maintains the Bank Transaction Inbox.
 *
 * Scope: https://www.googleapis.com/auth/gmail.readonly (Restricted Scope)
 */

import { google } from 'googleapis';
import { getValidAccessToken, getBranchGmailConnections } from './gmail-oauth-service';
import { parseBankAlertEmail, isApprovedBankSender, extractAmount, extractTransactionType, sanitizeEmailText, DEFAULT_APPROVED_BANK_SENDERS } from './bank-email-parser-service';
import { hashTransactionKey } from './gmail-crypto';
import type { ParsedBankAlert, GmailSyncLog } from './gmail-types';
import { getAdminDb } from '@/lib/firebase-admin';

/**
 * Retrieves all stored bank alerts for a specific branch.
 */
export async function getBranchBankAlerts(
  branchId?: string,
  filterStatus?: ParsedBankAlert['reconciliationStatus'],
  dateRange?: { startDate?: string; endDate?: string }
): Promise<ParsedBankAlert[]> {
  const db = getAdminDb();
  if (!db) throw new Error('Firestore Admin is unavailable; bank email records cannot be loaded safely.');
  let query: any = db.collection('bank_email_transactions');
  if (branchId && branchId !== 'all-branches') query = query.where('branchId', '==', branchId);
  const snapshot = await query.get();
  return snapshot.docs.map((doc: any) => doc.data() as ParsedBankAlert)
    .filter((alert: ParsedBankAlert) => {
      if (filterStatus && alert.reconciliationStatus !== filterStatus) return false;
      const date = (alert.transactionDate || alert.date || '').slice(0, 10);
      if (dateRange?.startDate && date < dateRange.startDate) return false;
      if (dateRange?.endDate && date > dateRange.endDate) return false;
      return true;
    })
    .sort((left: ParsedBankAlert, right: ParsedBankAlert) => new Date(right.transactionDate || right.date).getTime() - new Date(left.transactionDate || left.date).getTime());
}
/**
 * Retrieves sync logs for banking Gmail connections.
 */
export async function getGmailSyncLogs(branchId?: string, dateRange?: { startDate?: string; endDate?: string }): Promise<GmailSyncLog[]> {
  const db = getAdminDb();
  if (!db) throw new Error('Firestore Admin is unavailable; Gmail sync logs cannot be loaded safely.');
  let query: any = db.collection('gmail_sync_logs').limit(250);
  if (branchId && branchId !== 'all-branches') query = db.collection('gmail_sync_logs').where('branchId', '==', branchId).limit(250);
  const snapshot = await query.get();
  return snapshot.docs.map((doc: any) => doc.data() as GmailSyncLog).filter((log: GmailSyncLog) => {
    const date = String(log.timestamp || '').slice(0, 10);
    return (!dateRange?.startDate || date >= dateRange.startDate) && (!dateRange?.endDate || date <= dateRange.endDate);
  }).sort((left: GmailSyncLog, right: GmailSyncLog) => String(right.timestamp || '').localeCompare(String(left.timestamp || '')));
}
/**
 * Synchronise real bank transaction emails. Gmail authorization and Firestore
 * persistence are mandatory; missing OAuth never falls back to fabricated data.
 */
export async function syncBranchBankEmails(
  branchId: string,
  options: { connectionId?: string; maxResults?: number; query?: string; startDate?: string; endDate?: string } = {}
): Promise<{
  success: boolean; alertsFound: number; newAlertsCount: number; duplicateCount: number;
  errorsCount: number; alerts: ParsedBankAlert[]; message: string;
}> {
  const startedAt = new Date();
  const db = getAdminDb();
  if (!db) return { success: false, alertsFound: 0, newAlertsCount: 0, duplicateCount: 0, errorsCount: 1, alerts: [], message: 'Firestore Admin is unavailable. Bank transactions were not imported.' };
  const startDate = options.startDate;
  const endDate = options.endDate;
  if (!startDate || !endDate || startDate > endDate) {
    return { success: false, alertsFound: 0, newAlertsCount: 0, duplicateCount: 0, errorsCount: 1, alerts: [], message: 'A valid inclusive transaction date range is required.' };
  }

  const connections = await getBranchGmailConnections(branchId);
  const connection = connections.find(item => (!options.connectionId || item.id === options.connectionId) &&
    (item.purpose === 'banking' || item.purpose === 'both') && item.status === 'Connected' && item.hasRefreshToken);
  if (!connection) return { success: false, alertsFound: 0, newAlertsCount: 0, duplicateCount: 0, errorsCount: 0, alerts: [], message: 'No verified banking Gmail OAuth connection exists for this institution.' };

  const tokenResult = await getValidAccessToken(connection.id);
  if (!tokenResult.accessToken) return { success: false, alertsFound: 0, newAlertsCount: 0, duplicateCount: 0, errorsCount: 1, alerts: [], message: tokenResult.error || 'Gmail authorization is unavailable. Reconnect the account.' };

  const auth = new google.auth.OAuth2();
  auth.setCredentials({ access_token: tokenResult.accessToken });
  const gmail = google.gmail({ version: 'v1', auth });
  const gmailDate = (value: string, addDays = 0) => {
    const [year, month, day] = value.split('-').map(Number);
    const date = new Date(Date.UTC(year, month - 1, day + addDays));
    return date.toISOString().slice(0, 10).replace(/-/g, '/');
  };
  const baseQuery = options.query || 'label:INBOX (credit OR debit OR credited OR debited OR deposited OR withdrawn OR transferred OR UPI OR NEFT OR RTGS OR "A/C")';
  const query = [baseQuery, 'after:' + gmailDate(startDate, -1), 'before:' + gmailDate(endDate, 1)].join(' ');
  let alertsFound = 0, newAlertsCount = 0, duplicateCount = 0, errorsCount = 0;
  const imported: ParsedBankAlert[] = [];

  try {
    const list = await gmail.users.messages.list({ userId: 'me', q: query, maxResults: Math.min(Math.max(options.maxResults || 50, 1), 100) });
    const messages = list.data.messages || [];
    alertsFound = messages.length;
    for (const item of messages) {
      if (!item.id) continue;
      try {
        const full = await gmail.users.messages.get({ userId: 'me', id: item.id, format: 'full' });
        const headers = full.data.payload?.headers || [];
        const getHeader = (name: string) => headers.find(header => header.name?.toLowerCase() === name.toLowerCase())?.value || '';
        const from = getHeader('from');
        const subject = getHeader('subject');
        const dateHeader = getHeader('date');
        const customSenders = String(process.env.GMAIL_BANK_APPROVED_SENDERS || '').split(',').map(value => value.trim().toLowerCase()).filter(Boolean);
        const customConfigs = customSenders.map((value, index) => ({
          id: 'custom-bank-' + index, bankName: 'Configured Bank', domainPattern: value.includes('@') ? '' : value.replace(/^@/, ''),
          senderEmails: value.includes('@') ? [value] : [], active: true,
        }));
        const sender = isApprovedBankSender(from, [...DEFAULT_APPROVED_BANK_SENDERS, ...customConfigs]);
        if (!sender.isApproved) continue;

        const chunks: string[] = [full.data.snippet || ''];
        const walk = (part: any) => {
          if (part?.body?.data && (part.mimeType === 'text/plain' || part.mimeType === 'text/html')) {
            chunks.push(Buffer.from(part.body.data, 'base64url').toString('utf8'));
          }
          for (const child of part?.parts || []) walk(child);
        };
        walk(full.data.payload);
        const body = sanitizeEmailText(chunks.join(' '));
        const amount = extractAmount(body + ' ' + subject);
        const transactionType = extractTransactionType(body, subject);
        if (!amount || amount <= 0 || !transactionType) continue;

        const parsed = parseBankAlertEmail({
          messageId: item.id, from, to: 'me', subject, dateHeader, body,
          branchId, activeFinancialYear: (() => {
            const date = new Date(startDate + 'T00:00:00');
            const year = date.getFullYear();
            const start = date.getMonth() >= 3 ? year : year - 1;
            return start + '-' + String((start + 1) % 100).padStart(2, '0');
          })(),
        });
        if (!parsed || !Number.isFinite(parsed.amount) || parsed.amount <= 0 || parsed.transactionType !== transactionType) continue;
        const transactionDate = String(parsed.transactionDate || parsed.date || '').slice(0, 10);
        if (transactionDate < startDate || transactionDate > endDate) continue;

        parsed.branchId = branchId;
        parsed.isSimulated = false;
        parsed.paymentMatchStatus = 'NO_MATCH';
        const realReference = parsed.referenceNo && !parsed.referenceNo.startsWith('MSG-');
        if (realReference) {
          const exactSnap = await db.collection('online_fee_payments').where('utrNumber', '==', parsed.referenceNo).limit(5).get();
          const exact = exactSnap.docs.filter((doc: any) => {
            const payment = doc.data() || {};
            return Math.round(Number(payment.amount || 0) * 100) === Math.round(parsed.amount * 100) &&
              (!payment.branchId || payment.branchId === branchId);
          });
          if (exact.length === 1) {
            const payment = exact[0].data();
            parsed.matchedPaymentId = exact[0].id;
            parsed.matchedPaymentName = String(payment.studentName || '');
            parsed.matchedPaymentAdmissionNo = String(payment.admissionNo || '');
            const paymentStatus = String(payment.status || '').toLowerCase();
            parsed.paymentMatchStatus = paymentStatus === 'verified' ? 'ALREADY_VERIFIED' : paymentStatus === 'pending'
              ? 'EXACT_UTR_AMOUNT_MATCH' : 'PAYMENT_STATUS_CONFLICT';
            parsed.requiresAccountantApproval = parsed.paymentMatchStatus !== 'ALREADY_VERIFIED';
          } else if (exact.length > 1) {
            parsed.paymentMatchStatus = 'AMBIGUOUS_MATCH';
            parsed.requiresAccountantApproval = true;
          }
        }
        if (!parsed.matchedPaymentId) {
          const pendingSnap = await db.collection('online_fee_payments').where('status', '==', 'pending').limit(100).get();
          const candidates = pendingSnap.docs.filter((doc: any) => {
            const payment = doc.data() || {};
            return (!payment.branchId || payment.branchId === branchId) &&
              Math.round(Number(payment.amount || 0) * 100) === Math.round(parsed.amount * 100);
          });
          if (candidates.length === 1) {
            const payment = candidates[0].data();
            parsed.matchedPaymentId = candidates[0].id;
            parsed.matchedPaymentName = String(payment.studentName || '');
            parsed.matchedPaymentAdmissionNo = String(payment.admissionNo || '');
            parsed.paymentMatchStatus = 'AMOUNT_ONLY_SUGGESTION';
            parsed.requiresAccountantApproval = true;
          } else if (candidates.length > 1) {
            parsed.paymentMatchStatus = 'AMBIGUOUS_MATCH';
            parsed.requiresAccountantApproval = true;
          }
        }

        const hash = hashTransactionKey([branchId, parsed.bankName, parsed.amount, transactionDate, parsed.referenceNo, parsed.accountSuffix]);
        const messageKey = hashTransactionKey([branchId, item.id]);
        const transactionRef = db.collection('bank_email_transactions').doc(hash);
        const messageRef = db.collection('gmail_message_ingestion').doc(messageKey);
        const saved = await db.runTransaction(async (tx: any) => {
          const [messageSnap, transactionSnap] = await Promise.all([tx.get(messageRef), tx.get(transactionRef)]);
          if (messageSnap.exists || transactionSnap.exists) return false;
          parsed.id = hash;
          parsed.hashKey = hash;
          parsed.createdAt = new Date().toISOString();
          parsed.updatedAt = new Date().toISOString();
          tx.create(transactionRef, parsed);
          tx.create(messageRef, { branchId, connectionId: connection.id, messageId: item.id, transactionId: hash, importedAt: new Date().toISOString() });
          return true;
        });
        if (!saved) { duplicateCount++; continue; }
        imported.push(parsed);
        newAlertsCount++;
      } catch (error) {
        errorsCount++;
        console.error('[Gmail Bank Sync] Message import failed', item.id, error);
      }
    }

    const syncLog: GmailSyncLog = {
      id: 'sync-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8),
      connectionId: connection.id, branchId, type: 'BANKING_ALERT_SCAN',
      timestamp: startedAt.toISOString(), messagesScanned: alertsFound, transactionsImported: newAlertsCount,
      duplicatesDetected: duplicateCount, errorsCount,
      status: errorsCount === 0 ? 'SUCCESS' : newAlertsCount > 0 ? 'PARTIAL' : 'FAILED',
    };
    await db.collection('gmail_sync_logs').doc(syncLog.id).set(syncLog);
    return { success: true, alertsFound, newAlertsCount, duplicateCount, errorsCount, alerts: imported,
      message: 'Scanned ' + alertsFound + ' bank emails for ' + startDate + ' to ' + endDate + '. Imported ' + newAlertsCount + ', duplicates ' + duplicateCount + ', skipped/errors ' + errorsCount + '.' };
  } catch (error: any) {
    console.error('[Gmail Bank Sync] Scan error:', error);
    return { success: false, alertsFound, newAlertsCount, duplicateCount, errorsCount: errorsCount + 1, alerts: imported, message: error.message || 'Failed to scan bank transaction emails.' };
  }
}

/**
 * Realistic Simulation / Diagnostic Test Generator:
 * Generates official mock bank alerts (SBI, PNB, HDFC) for testing the Bank
 * Transaction Inbox & Reconciliation Desk when live Google OAuth credentials
 * are not yet supplied in .env.
 */
export function simulateMockBankAlerts(branchId: string = 'central'): ParsedBankAlert[] {
  const now = new Date();
  const formatIsoDate = (d: Date) => d.toISOString().split('T')[0];

  const mockSamples: Omit<ParsedBankAlert, 'id' | 'hashKey'>[] = [
    {
      transactionType: 'CREDIT',
      type: 'CREDIT',
      amount: 48500,
      currency: 'INR',
      transactionDate: formatIsoDate(now),
      date: formatIsoDate(now),
      bankName: 'State Bank of India',
      accountSuffix: '30129',
      referenceNo: 'UPI/503920194821/COLLECTION',
      referenceNumber: 'UPI/503920194821/COLLECTION',
      narration: 'UPI Inflow from Student Parent Prabhjot Singh towards Tuition Fees',
      originalEmailReference: {
        messageId: `sim-sbi-${Date.now()}-1`,
        sender: 'alerts@sbi.co.in',
        subject: 'Credit Alert: Your A/C *30129 has been credited by Rs 48,500.00',
        receivedAt: now.toISOString(),
      },
      branchId,
      status: 'NEW',
      reconciliationStatus: 'NEW',
      requiresAccountantApproval: true,
      matchedLedgerEntries: [],
    },
    {
      transactionType: 'CREDIT',
      type: 'CREDIT',
      amount: 14700,
      currency: 'INR',
      transactionDate: formatIsoDate(now),
      date: formatIsoDate(now),
      bankName: 'HDFC Bank',
      accountSuffix: '4099',
      referenceNo: 'HDFC00294821901',
      referenceNumber: 'HDFC00294821901',
      narration: 'IMPS/P2A/4099/Fee Counter Deposit Session 2026-27',
      originalEmailReference: {
        messageId: `sim-hdfc-${Date.now()}-2`,
        sender: 'alerts@hdfcbank.net',
        subject: 'HDFC Bank InstaAlert: Rs. 14,700.00 credited to account ending 4099',
        receivedAt: now.toISOString(),
      },
      branchId,
      status: 'NEW',
      reconciliationStatus: 'NEW',
      requiresAccountantApproval: true,
      matchedLedgerEntries: [],
    },
    {
      transactionType: 'DEBIT',
      type: 'DEBIT',
      amount: 12651,
      currency: 'INR',
      transactionDate: formatIsoDate(now),
      date: formatIsoDate(now),
      bankName: 'Punjab National Bank',
      accountSuffix: '8812',
      referenceNo: 'NEFT/PNBN2026110901',
      referenceNumber: 'NEFT/PNBN2026110901',
      narration: 'NEFT Dr to Staff Salary Disbursement Batch Nov 2026',
      originalEmailReference: {
        messageId: `sim-pnb-${Date.now()}-3`,
        sender: 'pnbalert@pnb.co.in',
        subject: 'PNB SMS Alert: Rs. 12,651.00 debited from A/C *8812',
        receivedAt: now.toISOString(),
      },
      branchId,
      status: 'NEW',
      reconciliationStatus: 'NEW',
      requiresAccountantApproval: true,
      matchedLedgerEntries: [],
    },
    {
      transactionType: 'DEBIT',
      type: 'DEBIT',
      amount: 3500,
      currency: 'INR',
      transactionDate: formatIsoDate(new Date(Date.now() - 86400000)),
      date: formatIsoDate(new Date(Date.now() - 86400000)),
      bankName: 'State Bank of India',
      accountSuffix: '30129',
      referenceNo: 'POS/9920149021',
      referenceNumber: 'POS/9920149021',
      narration: 'POS Purchase at Khalsa Stationery & Printing Store',
      originalEmailReference: {
        messageId: `sim-sbi-${Date.now()}-4`,
        sender: 'alerts@sbi.co.in',
        subject: 'Txn Alert: Debit of Rs 3,500.00 from A/C *30129',
        receivedAt: new Date(Date.now() - 86400000).toISOString(),
      },
      branchId,
      status: 'NEW',
      reconciliationStatus: 'NEW',
      requiresAccountantApproval: true,
      matchedLedgerEntries: [],
    },
  ];

  const generated: ParsedBankAlert[] = [];
  for (const sample of mockSamples) {
    const alertId = `alert-sim-${Math.random().toString(36).substring(2, 9)}`;
    const fullAlert: ParsedBankAlert = {
      ...sample,
      id: alertId,
      hashKey: hashTransactionKey([sample.branchId, sample.bankName, sample.amount, sample.date, sample.referenceNo, sample.accountSuffix]),
    };
    generated.push(fullAlert);
  }

  return generated;
}
