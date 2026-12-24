/**
 * SGPC Ledger — Gmail sync diagnostics (mailbox scanner)
 * ─────────────────────────────────────────────────────────────────────────────
 * Reads a real authorised mailbox and reports, per message, whether the bank
 * alert sync or the inward/outward Dak sync would import it, treat it as a
 * duplicate, or skip it — and why.
 *
 * The scan deliberately lists a wider set of mail than the syncs do (no sender
 * or keyword filters) so unapproved senders and unparsable alerts become
 * visible reasons instead of silently missing mail.
 */

import { google } from 'googleapis';
import { getAdminDb } from '@/lib/firebase-admin';
import { getBranchGmailConnections, getValidAccessToken } from './gmail-oauth-service';
import { GMAIL_DAK_ALLOWED_MIME } from './gmail-dak-service';
import { sanitizeEmailText } from './bank-email-parser-service';
import { hashTransactionKey } from './gmail-crypto';
import {
  evaluateBankMessage,
  evaluateDakMessage,
  type DiagnosticAttachment,
  type DiagnosticDirection,
  type DiagnosticVerdict,
} from './gmail-sync-diagnostics-core';

const MAX_ATTACHMENT_BYTES = 15 * 1024 * 1024;
const MAX_MESSAGES_PER_DIRECTION = 100;

export interface DiagnosticsRequest {
  branchId: string;
  connectionId?: string;
  startDate: string;
  endDate: string;
  directions?: DiagnosticDirection[];
  maxResults?: number;
  /** Mirrors the Dak desk toggle so "would be skipped: no attachment" is reported accurately. */
  attachmentsOnly?: boolean;
}

export interface DiagnosticMessageRow {
  direction: DiagnosticDirection;
  messageId: string;
  from: string;
  subject: string;
  receivedAt: string;
  verdict: DiagnosticVerdict;
  reasonCode: string;
  reason: string;
  attachmentCount: number;
  allowedAttachmentCount: number;
  parsed?: Record<string, string | number | null>;
}

export interface DiagnosticDirectionSummary {
  scanned: number;
  wouldImport: number;
  duplicates: number;
  skipped: number;
  byReason: Record<string, number>;
}

export interface DiagnosticsResult {
  branchId: string;
  connection: { id: string; email: string; purpose: string; status: string };
  range: { startDate: string; endDate: string };
  config: {
    approvedDakSenders: string[];
    approvedBankSenderCount: number;
    attachmentsOnly: boolean;
    messagesScannedPerDirectionLimit: number;
  };
  summary: Record<DiagnosticDirection, DiagnosticDirectionSummary>;
  rows: DiagnosticMessageRow[];
}

function shiftDate(value: string, days: number): string {
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return date.toISOString().slice(0, 10).replace(/-/g, '/');
}

function validIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function header(headers: Array<{ name?: string | null; value?: string | null }>, name: string): string {
  return headers.find((item) => item.name?.toLowerCase() === name.toLowerCase())?.value || '';
}

function decodeBody(payload: any): string {
  const chunks: string[] = [];
  const walk = (part: any) => {
    if (part?.body?.data && (part.mimeType === 'text/plain' || part.mimeType === 'text/html')) {
      chunks.push(Buffer.from(part.body.data, 'base64url').toString('utf8'));
    }
    for (const child of part?.parts || []) walk(child);
  };
  walk(payload);
  return sanitizeEmailText(chunks.join(' '));
}

function collectAttachments(payload: any): DiagnosticAttachment[] {
  const attachments: DiagnosticAttachment[] = [];
  const walk = (part: any) => {
    if (part?.filename) {
      const size = Number(part.body?.size || 0);
      attachments.push({
        filename: String(part.filename),
        mimeType: String(part.mimeType || 'application/octet-stream'),
        size,
        allowed: GMAIL_DAK_ALLOWED_MIME.has(String(part.mimeType || '')) && size <= MAX_ATTACHMENT_BYTES,
      });
    }
    for (const child of part?.parts || []) walk(child);
  };
  walk(payload);
  return attachments;
}

function emptySummary(): DiagnosticDirectionSummary {
  return { scanned: 0, wouldImport: 0, duplicates: 0, skipped: 0, byReason: {} };
}

export async function runGmailSyncDiagnostics(request: DiagnosticsRequest): Promise<DiagnosticsResult> {
  const { branchId, startDate, endDate } = request;
  if (!branchId) throw new Error('A branch identifier is required.');
  if (!validIsoDate(startDate) || !validIsoDate(endDate) || startDate > endDate) throw new Error('A valid inclusive date range is required.');

  const db = getAdminDb();
  if (!db) throw new Error('Firestore Admin is unavailable; diagnostics need durable connection records.');

  const requestedDirections: string[] = request.directions && request.directions.length
    ? request.directions
    : ['BANK', 'INWARD', 'OUTWARD'];
  const directions: DiagnosticDirection[] = requestedDirections.filter((direction) =>
    ['BANK', 'INWARD', 'OUTWARD'].includes(direction)
  ) as DiagnosticDirection[];
  if (!directions.length) throw new Error('Select at least one direction: BANK, INWARD or OUTWARD.');
  const maxResults = Math.min(Math.max(Number(request.maxResults) || 25, 1), MAX_MESSAGES_PER_DIRECTION);
  const attachmentsOnly = request.attachmentsOnly === true;

  const connections = await getBranchGmailConnections(branchId);
  const connection = request.connectionId
    ? connections.find((item) => item.id === request.connectionId)
    : connections.find((item) => item.status === 'Connected' && (item.purpose === 'banking' || item.purpose === 'both'));
  if (!connection) {
    throw new Error(
      request.connectionId
        ? 'The selected Gmail connection does not belong to this institution or no longer exists.'
        : 'No connected Gmail account with read access exists for this institution. Connect a Banking or Banking + Communication mailbox first.'
    );
  }

  const tokenResult = await getValidAccessToken(connection.id);
  if (!tokenResult.accessToken) throw new Error(tokenResult.error || 'Gmail authorization is unavailable. Reconnect the account.');

  const auth = new google.auth.OAuth2();
  auth.setCredentials({ access_token: tokenResult.accessToken });
  const gmail = google.gmail({ version: 'v1', auth });

  const senderSnapshot = await db.collection('gmail_dak_senders').where('branchId', '==', branchId).get();
  const configuredSenders = senderSnapshot.docs
    .filter((doc) => doc.data()?.active === true)
    .map((doc) => String(doc.data()?.emailOrDomain || '').trim().toLowerCase())
    .filter(Boolean);
  const envSenders = String(process.env.GMAIL_DAK_ALLOWED_SENDERS || '')
    .split(',')
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);
  const approvedDakSenders = Array.from(new Set([...configuredSenders, ...envSenders]));
  const customBankSenders = String(process.env.GMAIL_BANK_APPROVED_SENDERS || '')
    .split(',')
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);

  const range = 'after:' + shiftDate(startDate, -1) + ' before:' + shiftDate(endDate, 1);
  const queries: Record<DiagnosticDirection, string> = {
    BANK: ['in:anywhere -in:spam -in:trash', range].join(' '),
    INWARD: ['in:anywhere -in:sent', range].join(' '),
    OUTWARD: ['in:sent', range].join(' '),
  };

  const summary: Record<DiagnosticDirection, DiagnosticDirectionSummary> = {
    BANK: emptySummary(),
    INWARD: emptySummary(),
    OUTWARD: emptySummary(),
  };
  const rows: DiagnosticMessageRow[] = [];

  for (const direction of directions) {
    let listed: Array<{ id?: string | null }> = [];
    try {
      const list = await gmail.users.messages.list({ userId: 'me', q: queries[direction], maxResults });
      listed = list.data.messages || [];
    } catch (error: unknown) {
      rows.push({
        direction,
        messageId: '',
        from: '',
        subject: '(mailbox query failed)',
        receivedAt: new Date().toISOString(),
        verdict: 'SKIPPED',
        reasonCode: 'MAILBOX_QUERY_FAILED',
        reason: (error instanceof Error ? error.message : String(error)) || 'Gmail rejected the diagnostic search query.',
        attachmentCount: 0,
        allowedAttachmentCount: 0,
      });
      summary[direction].skipped += 1;
      summary[direction].byReason.MAILBOX_QUERY_FAILED = (summary[direction].byReason.MAILBOX_QUERY_FAILED || 0) + 1;
      continue;
    }

    for (const item of listed) {
      if (!item.id) continue;
      const messageId = item.id;
      summary[direction].scanned += 1;
      try {
        const full = await gmail.users.messages.get({ userId: 'me', id: messageId, format: 'full' });
        const headers = full.data.payload?.headers || [];
        const from = header(headers, 'From');
        const subject = header(headers, 'Subject') || '(No subject)';
        const dateHeader = header(headers, 'Date');
        const receivedAt = dateHeader && !Number.isNaN(new Date(dateHeader).getTime()) ? new Date(dateHeader).toISOString() : new Date().toISOString();
        const attachments = collectAttachments(full.data.payload);
        const body = (decodeBody(full.data.payload) + ' ' + sanitizeEmailText(full.data.snippet || '')).trim();

        let evaluation;
        if (direction === 'BANK') {
          const duplicateRef = db.collection('gmail_message_ingestion').doc(hashTransactionKey([branchId, messageId]));
          const alreadyIngested = (await duplicateRef.get()).exists;
          evaluation = evaluateBankMessage({
            branchId,
            messageId,
            from,
            subject,
            body,
            dateHeader,
            startDate,
            endDate,
            alreadyIngested,
            customSenders: customBankSenders,
          });
        } else {
          const duplicateRef = db.collection('gmail_dak_documents').doc(hashTransactionKey([branchId, direction, messageId]));
          const alreadyIngested = (await duplicateRef.get()).exists;
          evaluation = evaluateDakMessage({
            direction,
            from,
            senders: approvedDakSenders,
            attachmentsOnly,
            attachments,
            alreadyIngested,
          });
        }

        rows.push({
          direction,
          messageId,
          from,
          subject,
          receivedAt,
          verdict: evaluation.verdict,
          reasonCode: evaluation.reasonCode,
          reason: evaluation.reason,
          attachmentCount: attachments.length,
          allowedAttachmentCount: attachments.filter((attachment) => attachment.allowed).length,
          parsed: evaluation.parsed,
        });

        if (evaluation.verdict === 'WOULD_IMPORT') summary[direction].wouldImport += 1;
        else if (evaluation.verdict === 'DUPLICATE') summary[direction].duplicates += 1;
        else summary[direction].skipped += 1;
        summary[direction].byReason[evaluation.reasonCode] = (summary[direction].byReason[evaluation.reasonCode] || 0) + 1;
      } catch (error: unknown) {
        rows.push({
          direction,
          messageId,
          from: '',
          subject: '(message could not be read)',
          receivedAt: new Date().toISOString(),
          verdict: 'SKIPPED',
          reasonCode: 'READ_ERROR',
          reason: (error instanceof Error ? error.message : String(error)) || 'Gmail returned an error while reading this message.',
          attachmentCount: 0,
          allowedAttachmentCount: 0,
        });
        summary[direction].skipped += 1;
        summary[direction].byReason.READ_ERROR = (summary[direction].byReason.READ_ERROR || 0) + 1;
      }
    }
  }

  return {
    branchId,
    connection: {
      id: connection.id,
      email: connection.email,
      purpose: connection.purpose,
      status: connection.status,
    },
    range: { startDate, endDate },
    config: {
      approvedDakSenders,
      approvedBankSenderCount: customBankSenders.length + 6,
      attachmentsOnly,
      messagesScannedPerDirectionLimit: maxResults,
    },
    summary,
    rows: rows.sort((left, right) => String(right.receivedAt).localeCompare(String(left.receivedAt))),
  };
}
