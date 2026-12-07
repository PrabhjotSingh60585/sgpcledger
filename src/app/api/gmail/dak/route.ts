import { forwardDesktopGoogleRequest } from '@/lib/desktop-google-broker';
import { NextRequest, NextResponse } from 'next/server';
import { google } from 'googleapis';
import { getStorage } from 'firebase-admin/storage';
import { v4 as uuidv4 } from 'uuid';
import { getAdminDb, initFirebaseAdmin } from '@/lib/firebase-admin';
import { authorizeGmailBranch, canManageGmail } from '@/lib/gmail/gmail-api-auth';
import { createDakAttachmentReadUrl, getStorageBucketName, listGmailDak, syncGmailDak, type DakDirection } from '@/lib/gmail/gmail-dak-service';
import { sendGmailMessage } from '@/lib/gmail/gmail-communication-service';
import { getBranchGmailConnections, getValidAccessToken } from '@/lib/gmail/gmail-oauth-service';
import { dispatchRealLiveEmail } from '@/lib/smtp';

const MAX_FORWARD_ATTACHMENT_BYTES = 15 * 1024 * 1024;

function escapeHtml(value: unknown): string {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[character] as string));
}

async function authorize(request: NextRequest, branchId: string) {
  return authorizeGmailBranch(request, branchId);
}
function validDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

export async function GET(request: NextRequest) {
  const hosted = await forwardDesktopGoogleRequest(request);
  if (hosted) return hosted;
  try {
    const { searchParams } = new URL(request.url);
    const branchId = searchParams.get('branchId') || '';
    const startDate = searchParams.get('startDate') || '';
    const endDate = searchParams.get('endDate') || '';
    const direction = (searchParams.get('direction') || undefined) as DakDirection | undefined;
    if (!branchId || !validDate(startDate) || !validDate(endDate) || startDate > endDate) return NextResponse.json({ success: false, error: 'branchId and a valid date range are required.' }, { status: 400 });
    await authorize(request, branchId);
    const [records, senderSnapshot] = await Promise.all([
      listGmailDak({ branchId, direction, startDate, endDate }),
      getAdminDb()!.collection('gmail_dak_senders').where('branchId', '==', branchId).get(),
    ]);
    return NextResponse.json({ success: true, records, senderConfigs: senderSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })) });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message || 'Unable to load Dak records.' }, { status: /Sign in|permission/.test(error.message) ? 403 : 500 });
  }
}

export async function POST(request: NextRequest) {
  const hosted = await forwardDesktopGoogleRequest(request);
  if (hosted) return hosted;
  try {
    const body = await request.json();
    const { action, branchId, connectionId, direction, startDate, endDate, attachmentsOnly, storagePath, recordId, category, purpose, urgency, register, registerReference, registerType } = body;
    if (!branchId) return NextResponse.json({ success: false, error: 'branchId is required.' }, { status: 400 });
    const principal = await authorize(request, branchId);
    if (['add-sender', 'remove-sender'].includes(action) && !canManageGmail(principal.role)) return NextResponse.json({ success: false, error: 'Only authorised institution managers can change approved Dak senders.' }, { status: 403 });
    if (action === 'add-sender') {
      const clean = String(body.emailOrDomain || '').trim().toLowerCase();
      const label = String(body.label || '').trim().slice(0, 100);
      if (!clean || clean.length > 254 || !/^(?:[^\s@]+@[^\s@]+|[a-z0-9.-]+\.[a-z]{2,})$/.test(clean)) return NextResponse.json({ success: false, error: 'Enter a valid sender email address or domain.' }, { status: 400 });
      const db = getAdminDb();
      const id = clean.replace(/[^a-z0-9]/g, '_');
      await db!.collection('gmail_dak_senders').doc(branchId + '_' + id).set({ branchId, emailOrDomain: clean, label, active: true, createdAt: new Date().toISOString() }, { merge: true });
      return NextResponse.json({ success: true });
    }
    if (action === 'remove-sender') {
      const senderId = String(body.senderId || '');
      const db = getAdminDb();
      const ref = db!.collection('gmail_dak_senders').doc(senderId);
      const snap = await ref.get();
      if (!snap.exists || snap.data()?.branchId !== branchId) return NextResponse.json({ success: false, error: 'Sender configuration not found.' }, { status: 404 });
      await ref.delete();
      return NextResponse.json({ success: true });
    }
    if (action === 'sync') {
      if (!connectionId || !['INWARD', 'OUTWARD'].includes(direction) || !validDate(startDate) || !validDate(endDate) || startDate > endDate) return NextResponse.json({ success: false, error: 'Connection, direction and valid date range are required.' }, { status: 400 });
      const result = await syncGmailDak({ branchId, connectionId, direction, startDate, endDate, attachmentsOnly: attachmentsOnly !== false });
      return NextResponse.json(result);
    }
    if (action === 'attachment-url') {
      if (!storagePath) return NextResponse.json({ success: false, error: 'storagePath is required.' }, { status: 400 });
      const url = await createDakAttachmentReadUrl(branchId, storagePath);
      return NextResponse.json({ success: true, url });
    }
    if (action === 'attachment-content') {
      const db = getAdminDb();
      if (!db || !recordId) return NextResponse.json({ success: false, error: 'recordId is required.' }, { status: 400 });
      const recordSnap = await db.collection('gmail_dak_documents').doc(String(recordId)).get();
      const record = recordSnap.data() as any;
      if (!recordSnap.exists || record?.branchId !== branchId) return NextResponse.json({ success: false, error: 'Dak record not found.' }, { status: 404 });
      const attachment = (record.attachments || []).find((item: any) => item.attachmentId === body.attachmentId || (!body.attachmentId && item.filename === body.filename));
      if (!attachment || !record.gmailMessageId || !record.connectionId) return NextResponse.json({ success: false, error: 'Attachment source is unavailable.' }, { status: 404 });
      const tokenResult = await getValidAccessToken(record.connectionId);
      if (!tokenResult.accessToken) return NextResponse.json({ success: false, error: tokenResult.error || 'Gmail connection expired.' }, { status: 401 });
      const auth = new google.auth.OAuth2();
      auth.setCredentials({ access_token: tokenResult.accessToken });
      const gmail = google.gmail({ version: 'v1', auth });
      let attachmentId = attachment.attachmentId || '';
      if (!attachmentId) {
        const message = await gmail.users.messages.get({ userId: 'me', id: record.gmailMessageId, format: 'full' });
        const pending = [message.data.payload];
        while (pending.length && !attachmentId) {
          const part: any = pending.pop();
          if (part?.filename && part.body?.attachmentId && String(part.filename).replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120) === attachment.filename) attachmentId = part.body.attachmentId;
          pending.push(...(part?.parts || []));
        }
      }
      if (!attachmentId) return NextResponse.json({ success: false, error: 'Could not find this file in the original Gmail message.' }, { status: 404 });
      const result = await gmail.users.messages.attachments.get({ userId: 'me', messageId: record.gmailMessageId, id: attachmentId });
      const encoded = result.data.data || '';
      if (!encoded) return NextResponse.json({ success: false, error: 'Gmail returned an empty attachment.' }, { status: 404 });
      const bytes = Buffer.from(encoded.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
      if (bytes.length > MAX_FORWARD_ATTACHMENT_BYTES) return NextResponse.json({ success: false, error: 'This attachment is too large to preview here.' }, { status: 413 });
      return NextResponse.json({ success: true, attachmentId, dataUrl: `data:${attachment.mimeType || 'application/octet-stream'};base64,${bytes.toString('base64')}`, mimeType: attachment.mimeType || 'application/octet-stream' });
    }
    if (action === 'forward') {
      if (!canManageGmail(principal.role)) return NextResponse.json({ success: false, error: 'Your role can read Dak but cannot dispatch official correspondence. Ask an institution manager to forward this letter.' }, { status: 403 });
      if (!recordId) return NextResponse.json({ success: false, error: 'recordId is required.' }, { status: 400 });
      const db = getAdminDb();
      if (!db) return NextResponse.json({ success: false, error: 'Database service unavailable.' }, { status: 503 });
      const recordRef = db.collection('gmail_dak_documents').doc(String(recordId));
      const recordSnap = await recordRef.get();
      if (!recordSnap.exists || recordSnap.data()?.branchId !== branchId) return NextResponse.json({ success: false, error: 'Dak record not found.' }, { status: 404 });
      const record = recordSnap.data() as any;

      const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      const parseEmails = (value: unknown): string[] => {
        const items = Array.isArray(value) ? value : String(value || '').split(/[,;\s]+/);
        return Array.from(new Set(items.map((item) => String(item || '').trim().toLowerCase()).filter(Boolean)));
      };
      const toEmails = parseEmails(body.toEmails);
      const ccEmails = parseEmails(body.cc);
      if (!toEmails.length) return NextResponse.json({ success: false, error: 'At least one receiving office email is required.' }, { status: 400 });
      if (toEmails.length > 10 || ccEmails.length > 10) return NextResponse.json({ success: false, error: 'A maximum of 10 recipients and 10 copies is allowed.' }, { status: 400 });
      if (![...toEmails, ...ccEmails].every((email) => emailPattern.test(email))) return NextResponse.json({ success: false, error: 'One or more recipient email addresses are not valid.' }, { status: 400 });

      const department = String(body.department || 'General Administration').trim().slice(0, 120) || 'General Administration';
      const priorities = ['Routine', 'Normal', 'High', 'Urgent', 'Most Urgent', 'Confidential'];
      const priority = priorities.includes(String(body.priority)) ? String(body.priority) : 'Normal';
      const dueDate = /^\d{4}-\d{2}-\d{2}$/.test(String(body.dueDate || '')) ? String(body.dueDate) : '';
      const remarks = String(body.remarks || '').trim().slice(0, 2000);

      const nowIso = new Date().toISOString();
      const chosenPaths = Array.isArray(body.attachmentPaths) ? body.attachmentPaths.map((value: unknown) => String(value)) : [];
      const sourceAttachments = (record.attachments || []).filter((attachment: any) =>
        attachment?.storagePath &&
        chosenPaths.includes(String(attachment.storagePath)) &&
        String(attachment.storagePath).startsWith('gmail-dak/' + branchId + '/'),
      );

      const admin = initFirebaseAdmin();
      const bucketName = getStorageBucketName(admin);
      const bucket = admin && bucketName ? getStorage(admin.app).bucket(bucketName) : null;
      if (sourceAttachments.length && !bucket) {
        return NextResponse.json({ success: false, error: 'Firebase Storage is not configured, so the original attachments cannot be mailed. Attach the files manually instead.' }, { status: 503 });
      }

      const mailAttachments: Array<{ filename: string; mimeType?: string; base64Content: string }> = [];
      const supportingDocuments: any[] = [];
      for (const [index, attachment] of sourceAttachments.entries()) {
        try {
          const file = bucket!.file(String(attachment.storagePath));
          const [bytes] = await file.download();
          if (bytes.length > MAX_FORWARD_ATTACHMENT_BYTES) throw new Error('attachment exceeds the 15 MB mailing limit');
          mailAttachments.push({ filename: String(attachment.filename || 'attachment'), mimeType: String(attachment.mimeType || 'application/octet-stream'), base64Content: bytes.toString('base64') });
          const [signedUrl] = await file.getSignedUrl({ action: 'read', expires: Date.now() + 7 * 24 * 60 * 60 * 1000 }).catch(() => ['']);
          supportingDocuments.push({ id: String(recordId) + '-source-' + index, name: String(attachment.filename || 'attachment'), url: signedUrl || '', size: Number(attachment.size || bytes.length), type: String(attachment.mimeType || ''), uploadedAt: nowIso, uploadedBy: principal.uid, storagePath: String(attachment.storagePath), source: 'GMAIL_DAK' });
        } catch (error: any) {
          return NextResponse.json({ success: false, error: 'Could not read attachment ' + String(attachment.filename || '') + ': ' + (error?.message || 'storage read failed') }, { status: 500 });
        }
      }

      const extras = Array.isArray(body.extraAttachments) ? body.extraAttachments.slice(0, 5) : [];
      for (const [index, extra] of extras.entries()) {
        const filename = String(extra?.filename || '').replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120);
        const base64Content = String(extra?.base64Content || '').replace(/\s/g, '');
        if (!filename || !base64Content) continue;
        const size = Math.floor((base64Content.length * 3) / 4);
        if (size > MAX_FORWARD_ATTACHMENT_BYTES) return NextResponse.json({ success: false, error: filename + ' exceeds the 15 MB mailing limit.' }, { status: 400 });
        const mimeType = String(extra?.mimeType || 'application/octet-stream');
        mailAttachments.push({ filename, mimeType, base64Content });
        supportingDocuments.push({ id: String(recordId) + '-upload-' + index, name: filename, url: '', size, type: mimeType, uploadedAt: nowIso, uploadedBy: principal.uid, source: 'MANUAL_UPLOAD' });
      }

      const officerSnap = body.assignedOfficerId ? await db.collection('users').doc(String(body.assignedOfficerId)).get() : null;
      const officer = officerSnap?.exists ? (officerSnap.data() as any) : null;
      const principalSnap = await db.collection('users').doc(principal.uid).get();
      const principalName = String((principalSnap.data() as any)?.displayName || principal.email || 'Authorised Officer');
      const branchSnap = await db.collection('branches').doc(branchId).get();
      const branchName = branchSnap.exists ? String((branchSnap.data() as any)?.name || branchId) : branchId;

      const htmlBody = [
        '<div style="font-family:Arial,sans-serif;font-size:13px;color:#1f2937;line-height:1.6">',
        '<p><strong>SGPC Institutional Correspondence — Forwarded Dak</strong></p>',
        '<p>The following received correspondence is forwarded to <strong>' + escapeHtml(department) + '</strong> for necessary action.</p>',
        '<table style="border-collapse:collapse;font-size:12px">',
        '<tr><td style="padding:4px 8px;border:1px solid #e5e7eb"><strong>Original subject</strong></td><td style="padding:4px 8px;border:1px solid #e5e7eb">' + escapeHtml(record.subject) + '</td></tr>',
        '<tr><td style="padding:4px 8px;border:1px solid #e5e7eb">Received from</td><td style="padding:4px 8px;border:1px solid #e5e7eb">' + escapeHtml(record.sender || "—") + '</td></tr>',
        '<tr><td style="padding:4px 8px;border:1px solid #e5e7eb">Received on</td><td style="padding:4px 8px;border:1px solid #e5e7eb">' + escapeHtml(String(record.emailReceivedAt || "").slice(0, 10)) + '</td></tr>',
        '<tr><td style="padding:4px 8px;border:1px solid #e5e7eb">Category</td><td style="padding:4px 8px;border:1px solid #e5e7eb">' + escapeHtml(record.category || "—") + '</td></tr>',
        '<tr><td style="padding:4px 8px;border:1px solid #e5e7eb">Letter reference</td><td style="padding:4px 8px;border:1px solid #e5e7eb">' + escapeHtml(record.letterNumber || "—") + " / " + escapeHtml(record.letterDate || "—") + '</td></tr>',
        '<tr><td style="padding:4px 8px;border:1px solid #e5e7eb">Duty assigned to</td><td style="padding:4px 8px;border:1px solid #e5e7eb">' + escapeHtml(officer?.displayName || "Office in-charge") + '</td></tr>',
        '<tr><td style="padding:4px 8px;border:1px solid #e5e7eb">Action due date</td><td style="padding:4px 8px;border:1px solid #e5e7eb">' + escapeHtml(dueDate || "As early as possible") + '</td></tr>',
        "</table>",
        remarks ? '<p><strong>Instructions:</strong><br/>' + escapeHtml(remarks).replace(/\n/g, "<br/>") + "</p>" : "",
        '<p style="color:#6b7280;font-size:11px">Attachments: ' + escapeHtml(mailAttachments.map((attachment) => attachment.filename).join(", ") || "None") + "</p>",
        '<p style="color:#6b7280;font-size:11px">This directive is logged in Permissions &amp; Duty Orders and stays Pending until the receiving office submits a completion report.</p>',
        "</div>",
      ].filter(Boolean).join("\n");

      let emailSent = false;
      let messageId: string | undefined;
      let emailError: string | null = null;
      let transport = 'SMTP';
      try {
        const connections = await getBranchGmailConnections(branchId);
        const requested = body.connectionId ? connections.find((connection) => connection.id === String(body.connectionId)) : undefined;
        const connection = requested ||
          connections.find((item) => item.status === 'Connected' && (item.purpose === 'both' || item.purpose === 'communication')) ||
          connections.find((item) => item.status === 'Connected');
        if (connection) {
          const result = await sendGmailMessage(connection.id, {
            to: toEmails,
            cc: ccEmails.length ? ccEmails : undefined,
            subject: 'FWD: ' + String(record.subject || 'Received Dak'),
            body: htmlBody,
            attachments: mailAttachments,
          });
          emailSent = result.success;
          messageId = result.messageId;
          emailError = result.error || null;
          transport = 'Gmail API';
        } else {
          const result = await dispatchRealLiveEmail({
            toEmail: toEmails.join(', '),
            subject: 'FWD: ' + String(record.subject || 'Received Dak'),
            html: htmlBody,
            attachments: mailAttachments.map((attachment) => ({ filename: attachment.filename, content: Buffer.from(attachment.base64Content, "base64"), contentType: attachment.mimeType })),
          });
          emailSent = result.success;
          messageId = result.messageId;
          emailError = result.error || null;
          transport = result.transport || 'SMTP';
        }
      } catch (error: any) {
        emailError = error?.message || 'Email delivery failed.';
      }

      const dispatchId = uuidv4();
      const dispatchNo = 'SGPC/' + branchId.replace(/[^a-zA-Z0-9]/g, '').slice(0, 8).toUpperCase() + '/FWD/' + new Date().getFullYear() + '/' + Math.floor(10000 + Math.random() * 90000);
      const dispatch = {
        id: dispatchId,
        dispatchNo,
        date: nowIso.slice(0, 10),
        dispatchTime: nowIso.slice(11, 16),
        letterRefNo: record.letterNumber || String(recordId),
        letterDate: record.letterDate || String(record.emailReceivedAt || '').slice(0, 10),
        subject: 'FWD: ' + String(record.subject || 'Received Dak'),
        content: (remarks || 'Forwarded received Dak for office action.') + '\n\n' + String(record.extractedText || '').slice(0, 4000),
        description: remarks || 'Forwarded received Dak for office action.',
        recipient: department,
        recipientOffice: department,
        recipientDesignation: officer?.displayName || 'Office in-charge',
        recipientAddress: toEmails.join(', '),
        recipientEmail: toEmails.join(', '),
        senderOffice: branchName,
        senderName: principalName,
        senderDesignation: principal.role,
        category: String(record.category || 'Other'),
        priority,
        dispatchMethod: 'Email',
        isInternal: true,
        internalRecipientId: 'HEAD_OFFICE',
        originalLetterUrl: supportingDocuments[0]?.url || '',
        originalLetterName: supportingDocuments[0]?.name || '',
        supportingDocuments,
        instructions: remarks,
        remarks: 'Forwarded from Gmail Dak record ' + String(recordId),
        requiresHeadOfficeAction: true,
        hoDepartment: department,
        dutyDepartment: department,
        assignedOfficerId: officer ? String(body.assignedOfficerId) : undefined,
        assignedOfficerName: officer?.displayName || undefined,
        assignedOfficerEmail: officer?.email || undefined,
        assignedAt: nowIso,
        assignedBy: principal.uid,
        assignedByName: principalName,
        dueDate: dueDate || undefined,
        dutyDueDate: dueDate || undefined,
        dutyStatus: 'Pending',
        status: 'Dispatched',
        approvalStatus: 'Not Required',
        deliveryStatus: emailSent ? 'EMAIL_SENT' : 'REGISTERED_EMAIL_PENDING',
        emailMessageId: messageId || null,
        emailError,
        emailTransport: transport,
        sourceDakRecordId: String(recordId),
        sourceGmailMessageId: record.gmailMessageId || null,
        createdBy: principal.uid,
        branchId,
        createdAt: nowIso,
        updatedAt: nowIso,
        auditTrail: [{
          id: uuidv4(),
          action: 'FORWARDED_FROM_DAK',
          performedBy: principal.uid,
          performedByName: principalName,
          performedAt: nowIso,
          details: 'Forwarded received Dak ' + String(recordId) + ' to ' + department + ' (' + toEmails.join(', ') + '). Email ' + (emailSent ? 'sent' : 'pending') + '.',
        }],
      };

      await db.collection('dispatch_letters').doc(dispatchId).set(dispatch);
      await recordRef.update({
        status: 'REGISTERED',
        registered: true,
        registeredAt: nowIso,
        registeredReference: dispatchNo,
        registeredType: 'OUTWARD_DISPATCH',
        forwardedAt: nowIso,
        forwardedBy: principal.uid,
        forwardedTo: toEmails,
        forwardDispatchNo: dispatchNo,
        dutyDepartment: department,
        dutyStatus: 'Pending',
        updatedAt: nowIso,
      });

      return NextResponse.json({ success: true, dispatchId, dispatchNo, emailSent, messageId: messageId || null, emailError, transport, attachmentCount: mailAttachments.length });
    }

    if (action === 'review') {
      if (register === true && !canManageGmail(principal.role)) return NextResponse.json({ success: false, error: 'Only authorised institution managers can register official Dak.' }, { status: 403 });
      if (!recordId) return NextResponse.json({ success: false, error: 'recordId is required.' }, { status: 400 });
      const db = getAdminDb();
      const ref = db!.collection('gmail_dak_documents').doc(recordId);
      const snap = await ref.get();
      if (!snap.exists || snap.data()?.branchId !== branchId) return NextResponse.json({ success: false, error: 'Dak record not found.' }, { status: 404 });
      const update: any = { updatedAt: new Date().toISOString() };
      if (typeof category === 'string') update.category = category.slice(0, 80);
      if (typeof purpose === 'string') update.suggestedPurpose = purpose.slice(0, 200);
      if (typeof urgency === 'string' && ['URGENT', 'ROUTINE'].includes(urgency)) update.urgency = urgency;
      if (register === true) {
        update.status = 'REGISTERED';
        update.registered = true;
        update.registeredAt = new Date().toISOString();
        update.registeredReference = typeof registerReference === 'string' ? registerReference.slice(0, 120) : null;
        update.registeredType = ['INWARD_RECEIPT', 'OUTWARD_DISPATCH'].includes(registerType) ? registerType : null;
      } else update.status = 'REVIEWED';
      await ref.update(update);
      return NextResponse.json({ success: true, record: { ...snap.data(), ...update } });
    }
    return NextResponse.json({ success: false, error: 'Unknown action.' }, { status: 400 });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message || 'Dak operation failed.' }, { status: /Sign in|permission/.test(error.message) ? 403 : 500 });
  }
}
