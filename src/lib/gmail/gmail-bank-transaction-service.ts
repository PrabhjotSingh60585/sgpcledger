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
  diagnostics?: { unapprovedSender: number; unparsable: number; outsideDateRange: number; errors: number };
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
  // Accept any Connected Gmail account authorised for banking (either via explicit
  // purpose='banking'/'both' or granted gmail.readonly scope during unified OAuth).
  const connection = connections.find(item => (!options.connectionId || item.id === options.connectionId) &&
    item.status === 'Connected' &&
    (item.purpose === 'banking' || item.purpose === 'both' || (item.scopes || []).some(s => String(s).includes('gmail.readonly'))));
  if (!connection) return { success: false, alertsFound: 0, newAlertsCount: 0, duplicateCount: 0, errorsCount: 0, alerts: [], message: 'No verified banking Gmail OAuth connection exists for this institution. Connect Gmail with Banking (Read-Only) permission first.' };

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
  // Search the whole mailbox (excluding spam/trash), not only Inbox: bank alerts
  // are commonly auto-archived or moved into bank-specific labels by Gmail rules.
  const baseQuery = options.query || 'in:anywhere -in:spam -in:trash (credit OR debit OR credited OR debited OR deposited OR withdrawn OR transferred OR UPI OR NEFT OR RTGS OR "A/C")';
  const query = [baseQuery, 'after:' + gmailDate(startDate, -1), 'before:' + gmailDate(endDate, 1)].join(' ');
  let alertsFound = 0, newAlertsCount = 0, duplicateCount = 0, errorsCount = 0;
  let skippedUnapprovedSender = 0, skippedUnparsed = 0, skippedOutOfDateRange = 0;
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
        if (!sender.isApproved) { skippedUnapprovedSender++; continue; }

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
        if (!amount || amount <= 0 || !transactionType) { skippedUnparsed++; continue; }

        const parsed = parseBankAlertEmail({
          messageId: item.id, from, to: 'me', subject, dateHeader, body,
          branchId, activeFinancialYear: (() => {
            const date = new Date(startDate + 'T00:00:00');
            const year = date.getFullYear();
            const start = date.getMonth() >= 3 ? year : year - 1;
            return start + '-' + String((start + 1) % 100).padStart(2, '0');
          })(),
        });
        if (!parsed || !Number.isFinite(parsed.amount) || parsed.amount <= 0 || parsed.transactionType !== transactionType) { skippedUnparsed++; continue; }
        const transactionDate = String(parsed.transactionDate || parsed.date || '').slice(0, 10);
        if (transactionDate < startDate || transactionDate > endDate) { skippedOutOfDateRange++; continue; }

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
          const cleanParsed = Object.fromEntries(
            Object.entries(parsed).filter(([, value]) => value !== undefined)
          );
          tx.create(transactionRef, cleanParsed);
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
    const diagnostics = { unapprovedSender: skippedUnapprovedSender, unparsable: skippedUnparsed, outsideDateRange: skippedOutOfDateRange, errors: errorsCount };
    const skippedTotal = skippedUnapprovedSender + skippedUnparsed + skippedOutOfDateRange + errorsCount;
    return { success: true, alertsFound, newAlertsCount, duplicateCount, errorsCount, alerts: imported, diagnostics,
      message: 'Scanned ' + alertsFound + ' bank emails for ' + startDate + ' to ' + endDate + '. Imported ' + newAlertsCount + ', duplicates ' + duplicateCount + ', skipped ' + skippedTotal + ' (unapproved sender ' + skippedUnapprovedSender + ', unreadable amount/type ' + skippedUnparsed + ', outside date range ' + skippedOutOfDateRange + ', errors ' + errorsCount + ').' };
  } catch (error: unknown) {
    console.error('[Gmail Bank Sync] Scan error:', error);
    return { success: false, alertsFound, newAlertsCount, duplicateCount, errorsCount: errorsCount + 1, alerts: imported, message: (error instanceof Error ? error.message : String(error)) || 'Failed to scan bank transaction emails.' };
  }
}
