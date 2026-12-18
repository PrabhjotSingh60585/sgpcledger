import { google } from 'googleapis';
import { getStorage } from 'firebase-admin/storage';
import { getAdminDb, initFirebaseAdmin } from '@/lib/firebase-admin';
import { getValidAccessToken } from './gmail-oauth-service';
import { hashTransactionKey } from './gmail-crypto';
import { sanitizeEmailText, normalizeDateToIso } from './bank-email-parser-service';
import { getEnvValue } from '@/lib/runtime-credentials';

export type DakDirection = 'INWARD' | 'OUTWARD';
export const GMAIL_DAK_ALLOWED_MIME = new Set([
  'application/pdf', 'image/jpeg', 'image/png', 'image/webp',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/plain', 'text/csv',
]);
const MAX_ATTACHMENT_BYTES = 15 * 1024 * 1024;

export function getStorageBucketName(admin?: { app: { options: { storageBucket?: string } } } | null): string {
  return String(
    admin?.app.options.storageBucket ||
    getEnvValue('FIREBASE_STORAGE_BUCKET') ||
    getEnvValue('NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET') ||
    '',
  ).trim();
}

function classifyDak(text: string): { category: string; purpose: string; urgency: string } {
  const value = text.toLowerCase();
  const rules: Array<[string, string, RegExp]> = [
    ['Auction', 'Auction notice / approval', /auction|e-auction|tender sale/],
    ['Financial Sanction', 'Financial sanction / grant', /sanction|grant release|fund release|budget allotment/],
    ['Approval', 'Approval / permission', /approval|approved|permission|consent/],
    ['Purchase', 'Purchase / procurement', /purchase|procurement|quotation|supply order/],
    ['Construction', 'Construction / works', /construction|building|civil work|repair work/],
    ['Staff', 'Staff / service matter', /staff|employee|teacher|service matter|appointment/],
    ['Student', 'Student / academic matter', /student|admission|examination|scholarship/],
    ['Audit', 'Audit / compliance', /audit|inspection|compliance|reconciliation/],
  ];
  const found = rules.find(([, , pattern]) => pattern.test(value));
  return {
    category: found?.[0] || 'General Correspondence',
    purpose: found?.[1] || 'Information / action required',
    urgency: /urgent|immediate|within 24 hours|most urgent/.test(value) ? 'URGENT' : 'ROUTINE',
  };
}

function findDate(text: string): string | undefined {
  const match = text.match(/\b(\d{4}-\d{2}-\d{2}|\d{1,2}[/-]\d{1,2}[/-]\d{4}|\d{1,2}[- ](?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[- ]\d{4})\b/i);
  if (!match) return undefined;
  const parsed = normalizeDateToIso(match[1]);
  return /^\d{4}-\d{2}-\d{2}$/.test(parsed) ? parsed : undefined;
}

function findLetterNumber(text: string): string | undefined {
  return text.match(/(?:letter|memo|reference|ref)\s*(?:no\.?|number|#)?\s*[:/-]?\s*([A-Z0-9/-]{5,30})/i)?.[1];
}

function header(headers: Array<{ name?: string | null; value?: string | null }>, name: string): string {
  return headers.find(item => item.name?.toLowerCase() === name.toLowerCase())?.value || '';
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
  return sanitizeEmailText(chunks.join(' ')).slice(0, 50000);
}

async function extractImageOcr(bytes: Buffer, mimeType: string): Promise<string> {
  const key = process.env.GOOGLE_CLOUD_VISION_API_KEY;
  if (!key || !mimeType.startsWith('image/')) return '';
  const response = await fetch('https://vision.googleapis.com/v1/images:annotate?key=' + encodeURIComponent(key), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ requests: [{ image: { content: bytes.toString('base64') }, features: [{ type: 'DOCUMENT_TEXT_DETECTION' }] }] }),
  });
  if (!response.ok) throw new Error('Document OCR service returned HTTP ' + response.status);
  const result: any = await response.json();
  return result.responses?.[0]?.fullTextAnnotation?.text || '';
}

async function startPdfOcr(bucketName: string, storagePath: string, recordId: string): Promise<{ status: string; operationName?: string }> {
  const key = process.env.GOOGLE_CLOUD_VISION_API_KEY;
  if (!key) return { status: 'PENDING_PDF_OCR' };
  const response = await fetch('https://vision.googleapis.com/v1/files:asyncBatchAnnotate?key=' + encodeURIComponent(key), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ requests: [{
      inputConfig: { gcsSource: { uri: 'gs://' + bucketName + '/' + storagePath }, mimeType: 'application/pdf' },
      features: [{ type: 'DOCUMENT_TEXT_DETECTION' }],
      outputConfig: { gcsDestination: { uri: 'gs://' + bucketName + '/gmail-dak-ocr/' + recordId + '/' }, batchSize: 5 },
    }] }),
  });
  if (!response.ok) throw new Error('PDF OCR service returned HTTP ' + response.status);
  const result: any = await response.json();
  return { status: 'PROCESSING', operationName: result.name };
}

async function pollPdfOcr(bucket: any, bucketName: string, attachment: any): Promise<{ status: string; text?: string }> {
  const key = process.env.GOOGLE_CLOUD_VISION_API_KEY;
  if (!key || !attachment.operationName) return { status: attachment.ocrStatus || 'PENDING_PDF_OCR' };
  const response = await fetch('https://vision.googleapis.com/v1/' + attachment.operationName + '?key=' + encodeURIComponent(key));
  if (!response.ok) return { status: 'PROCESSING' };
  const operation: any = await response.json();
  if (!operation.done) return { status: 'PROCESSING' };
  if (operation.error) return { status: 'FAILED' };
  const prefix = 'gmail-dak-ocr/' + attachment.recordId + '/';
  const [files] = await bucket.getFiles({ prefix });
  const texts: string[] = [];
  for (const file of files) {
    if (!file.name.endsWith('.json')) continue;
    try {
      const [bytes] = await file.download();
      const output: any = JSON.parse(bytes.toString('utf8'));
      for (const item of output.responses || []) {
        const text = item.fullTextAnnotation?.text;
        if (text) texts.push(text);
      }
    } catch (error) { console.warn('[Gmail Dak PDF OCR output]', error); }
  }
  return { status: texts.length ? 'COMPLETED' : 'COMPLETED_NO_TEXT', text: texts.join('\n').slice(0, 30000) };
}

export async function syncGmailDak(params: {
  branchId: string;
  connectionId: string;
  direction: DakDirection;
  startDate: string;
  endDate: string;
  attachmentsOnly?: boolean;
}): Promise<{ success: boolean; scanned: number; imported: number; duplicates: number; skipped: number; skippedNoAttachment?: number; skippedStorageOrReadError?: number; attachmentStorageErrors?: number; records: any[]; message: string }> {
  const { branchId, connectionId, direction, startDate, endDate, attachmentsOnly = true } = params;
  const db = getAdminDb();
  const admin = initFirebaseAdmin();
  if (!db || !admin) throw new Error('Firebase Admin is unavailable. Dak sync requires durable Firestore and Storage.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate) || startDate > endDate) throw new Error('A valid inclusive date range is required.');

  const tokenResult = await getValidAccessToken(connectionId);
  if (!tokenResult.accessToken) throw new Error(tokenResult.error || 'Reconnect the Gmail account.');
  const auth = new google.auth.OAuth2();
  auth.setCredentials({ access_token: tokenResult.accessToken });
  const gmail = google.gmail({ version: 'v1', auth });

  const dateAfter = new Date(startDate + 'T00:00:00Z');
  dateAfter.setUTCDate(dateAfter.getUTCDate() - 1);
  const after = dateAfter.toISOString().slice(0, 10).replace(/-/g, '/');
  const endExclusive = new Date(endDate + 'T00:00:00Z');
  endExclusive.setUTCDate(endExclusive.getUTCDate() + 1);
  const before = endExclusive.toISOString().slice(0, 10).replace(/-/g, '/');

  let senderFilter = '';
  if (direction === 'INWARD') {
    const senderSnap = await db.collection('gmail_dak_senders').where('branchId', '==', branchId).get();
    const configured = senderSnap.docs.filter(doc => doc.data().active === true).map(doc => String(doc.data().emailOrDomain || '').trim()).filter(Boolean);
    const envSenders = (process.env.GMAIL_DAK_ALLOWED_SENDERS || '').split(',').map(value => value.trim()).filter(Boolean);
    const senders = [...new Set([...configured, ...envSenders])];
    if (!senders.length) throw new Error('No approved Head Office / auction sender is configured. Add sender addresses or domains in Gmail Dak Sender Settings before syncing inward mail.');
    senderFilter = '(' + senders.map(sender => sender.includes('@') ? 'from:' + sender : 'from:' + sender.replace(/^@/, '')).join(' OR ') + ')';
  }

  const query = [direction === 'INWARD' ? 'in:anywhere -in:sent' : 'in:sent', 'after:' + after, 'before:' + before, attachmentsOnly ? 'has:attachment' : '', senderFilter].filter(Boolean).join(' ');
  const list = await gmail.users.messages.list({ userId: 'me', q: query, maxResults: 100 });
  const messages = list.data.messages || [];
  const bucketName = getStorageBucketName(admin);
  const bucket = bucketName ? getStorage(admin.app).bucket(bucketName) : null;
  const records: any[] = [];
  let duplicates = 0;
  let skipped = 0;
  let skippedNoAttachment = 0;
  let skippedStorageOrReadError = 0;
  let attachmentStorageErrors = 0;

  for (const item of messages) {
    if (!item.id) continue;
    const recordId = hashTransactionKey([branchId, direction, item.id]);
    const recordRef = db.collection('gmail_dak_documents').doc(recordId);
    if ((await recordRef.get()).exists) { duplicates++; continue; }
    try {
      const full = await gmail.users.messages.get({ userId: 'me', id: item.id, format: 'full' });
      const headers = full.data.payload?.headers || [];
      const subject = header(headers, 'Subject') || '(No subject)';
      const from = header(headers, 'From');
      const to = header(headers, 'To');
      const emailDate = header(headers, 'Date');
      const receivedAt = emailDate && !Number.isNaN(new Date(emailDate).getTime()) ? new Date(emailDate).toISOString() : new Date().toISOString();
      let extractedText = decodeBody(full.data.payload);
      const attachmentRecords: any[] = [];
      const walk = async (part: any) => {
        if (part?.filename && part.body?.attachmentId && GMAIL_DAK_ALLOWED_MIME.has(part.mimeType || '')) {
          const size = Number(part.body.size || 0);
          if (size > MAX_ATTACHMENT_BYTES) { skipped++; return; }
          const attachment = await gmail.users.messages.attachments.get({ userId: 'me', messageId: item.id!, id: part.body.attachmentId });
          const encoded = attachment.data.data || '';
          const bytes = Buffer.from(encoded, 'base64url');
          if (bytes.length > MAX_ATTACHMENT_BYTES) { skipped++; return; }
          const safeName = String(part.filename).replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120) || 'attachment';
          const storagePath = 'gmail-dak/' + branchId + '/' + direction.toLowerCase() + '/' + recordId + '/' + safeName;
          let stored = false;
          if (bucket && bucketName) {
            try {
              await bucket.file(storagePath).save(bytes, { resumable: false, metadata: { contentType: part.mimeType, metadata: { gmailMessageId: item.id!, branchId, direction } } });
              stored = true;
            } catch (error: unknown) {
              attachmentStorageErrors++;
              console.error('[Gmail Dak Sync] Attachment storage failed', item.id, safeName, (error instanceof Error ? error.message : String(error)) || error);
            }
          } else {
            attachmentStorageErrors++;
            console.error('[Gmail Dak Sync] Attachment storage failed', item.id, safeName, 'Firebase Storage bucket is not configured.');
          }
          let ocrText = '';
          if (part.mimeType.startsWith('image/')) {
            try { ocrText = await extractImageOcr(bytes, part.mimeType); } catch (error) { console.warn('[Gmail Dak OCR]', error); }
          }
          extractedText += ' ' + ocrText;
          let pdfOcr: { status: string; operationName?: string } | null = null;
          if (stored && part.mimeType === 'application/pdf') {
            try { pdfOcr = await startPdfOcr(bucketName, storagePath, recordId); }
            catch (error) { console.warn('[Gmail Dak PDF OCR]', error); pdfOcr = { status: 'FAILED' }; }
          }
          attachmentRecords.push({ filename: safeName, mimeType: part.mimeType, size: bytes.length, attachmentId: part.body.attachmentId, storagePath: stored ? storagePath : null, storageStatus: stored ? 'STORED' : 'FAILED', recordId, operationName: pdfOcr?.operationName, ocrStatus: pdfOcr?.status || (stored ? (ocrText ? 'COMPLETED' : 'NOT_CONFIGURED') : 'STORAGE_UNAVAILABLE'), ocrText: ocrText.slice(0, 20000) });
        }
        for (const child of part?.parts || []) await walk(child);
      };
      await walk(full.data.payload);
      if (attachmentsOnly && !attachmentRecords.length) { skipped++; skippedNoAttachment++; continue; }
      const classification = classifyDak(subject + ' ' + extractedText);
      const letterNumber = (subject + ' ' + extractedText).match(/(?:letter|memo|reference|ref)\s*(?:no\.?|number|#)?\s*[:/-]?\s*([A-Z0-9/-]{5,30})/i)?.[1];
      const letterDate = findDate(extractedText);
      const record = {
        id: recordId, branchId, direction, connectionId, gmailMessageId: item.id, threadId: full.data.threadId || item.id,
        sender: from, recipient: to, subject, emailReceivedAt: receivedAt, letterDate: letterDate || null, letterNumber: letterNumber || null,
        category: classification.category, suggestedPurpose: classification.purpose, urgency: classification.urgency,
        extractedText: extractedText.slice(0, 50000), attachments: attachmentRecords,
        status: 'NEEDS_REVIEW', registered: false, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
      };
      await db.runTransaction(async (tx: any) => {
        const existing = await tx.get(recordRef);
        if (!existing.exists) tx.create(recordRef, record);
      });
      records.push(record);
    } catch (error: unknown) {
      skipped++;
      skippedStorageOrReadError++;
      console.error('[Gmail Dak Sync] Message processing failed', item.id, (error instanceof Error ? error.message : String(error)) || error);
    }
  }

  await db.collection('gmail_sync_logs').add({
    id: 'dak-' + Date.now() + '-' + direction.toLowerCase(), branchId, connectionId, type: 'DAK_' + direction,
    timestamp: new Date().toISOString(), messagesScanned: messages.length, transactionsImported: records.length,
    duplicatesDetected: duplicates, errorsCount: skipped, status: skipped ? 'PARTIAL' : 'SUCCESS',
  });
  return { success: true, scanned: messages.length, imported: records.length, duplicates, skipped, skippedNoAttachment, skippedStorageOrReadError, attachmentStorageErrors, records,
    message: direction + ' Dak sync completed for ' + startDate + ' to ' + endDate + '. Scanned ' + messages.length + ', imported ' + records.length + ', duplicates ' + duplicates + ', skipped ' + skipped + ' (no matching attachment ' + skippedNoAttachment + ', message read/write errors ' + skippedStorageOrReadError + ', attachment storage errors ' + attachmentStorageErrors + ').' };
}

export async function listGmailDak(params: { branchId: string; direction?: DakDirection; startDate: string; endDate: string }) {
  const db = getAdminDb();
  if (!db) throw new Error('Firestore Admin is unavailable.');
  const query: any = db.collection('gmail_dak_documents').where('branchId', '==', params.branchId);

  const snapshot = await query.get();
  const admin = initFirebaseAdmin();
  const bucketName = getStorageBucketName(admin);
  const bucket = admin && bucketName ? getStorage(admin.app).bucket(bucketName) : null;
  const records = snapshot.docs.map((doc: any) => doc.data()).filter((record: any) => {
    if (params.direction && record.direction !== params.direction) return false;
    const date = String(record.emailReceivedAt || '').slice(0, 10);
    return date >= params.startDate && date <= params.endDate;
  });
  if (bucket && bucketName && process.env.GOOGLE_CLOUD_VISION_API_KEY) {
    for (const record of records) {
      let changed = false;
      const additions: string[] = [];
      for (const attachment of record.attachments || []) {
        if (attachment.mimeType !== 'application/pdf' || !['PROCESSING', 'PENDING_PDF_OCR'].includes(attachment.ocrStatus)) continue;
        const result = await pollPdfOcr(bucket, bucketName, attachment);
        attachment.ocrStatus = result.status;
        if (result.text) { attachment.ocrText = result.text; additions.push(result.text); }
        changed = true;
      }
      if (changed) {
        if (additions.length) {
          record.extractedText = (record.extractedText + ' ' + additions.join(' ')).slice(0, 50000);
          const classification = classifyDak(record.subject + ' ' + record.extractedText);
          record.category = classification.category;
          record.suggestedPurpose = classification.purpose;
          record.urgency = classification.urgency;
          record.letterDate = findDate(record.extractedText) || record.letterDate;
          record.letterNumber = findLetterNumber(record.extractedText) || record.letterNumber;
        }
        record.updatedAt = new Date().toISOString();
        await db.collection('gmail_dak_documents').doc(record.id).set(record, { merge: true });
      }
    }
  }
  return records.sort((a: any, b: any) => String(b.emailReceivedAt).localeCompare(String(a.emailReceivedAt)));
}

export async function createDakAttachmentReadUrl(branchId: string, storagePath: string) {
  const db = getAdminDb();
  const admin = initFirebaseAdmin();
  if (!db || !admin || !storagePath.startsWith('gmail-dak/' + branchId + '/')) throw new Error('Attachment not found or access denied.');
  const snapshot = await db.collection('gmail_dak_documents').where('branchId', '==', branchId).get();
  const permitted = snapshot.docs.some(doc => (doc.data().attachments || []).some((attachment: any) => attachment.storagePath === storagePath));
  if (!permitted) throw new Error('Attachment not found or access denied.');
  const bucketName = getStorageBucketName(admin);
  if (!bucketName) throw new Error('Firebase Storage bucket is not configured.');
  const [url] = await getStorage(admin.app).bucket(bucketName).file(storagePath).getSignedUrl({ action: 'read', expires: Date.now() + 7 * 24 * 60 * 60 * 1000 });
  return url;
}
