/**
 * SGPC Ledger — Gmail Communication Service
 * ─────────────────────────────────────────────────────────────────────────────
 * Handles composing, MIME encoding (RFC 2822), sending, retrieving, and searching
 * institutional emails via the official Google Gmail API (googleapis).
 *
 * Scopes:
 * - https://www.googleapis.com/auth/gmail.send (sending emails)
 * - https://www.googleapis.com/auth/gmail.readonly (reading authorised emails)
 */

import { google } from 'googleapis';
import { getValidAccessToken, getBranchGmailConnections } from './gmail-oauth-service';
import type { SendGmailPayload, GmailMessageItem } from './gmail-types';

/**
 * Encodes a string to base64url format required by Gmail API.
 */
function base64UrlEncode(str: string): string {
  return Buffer.from(str, 'utf-8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function formatRecipientList(recipient: string[] | string | undefined): string {
  if (!recipient) return '';
  return Array.isArray(recipient) ? recipient.join(', ') : recipient;
}

/**
 * Builds an RFC 2822 compliant MIME email string.
 */
export function buildMimeMessage(senderEmail: string, payload: SendGmailPayload): string {
  const boundary = `====_SGPC_MIME_BOUNDARY_${Date.now()}_====`;
  const headers: string[] = [
    `From: ${senderEmail}`,
    `To: ${formatRecipientList(payload.to)}`,
  ];

  const formattedCc = formatRecipientList(payload.cc);
  if (formattedCc) headers.push(`Cc: ${formattedCc}`);

  const formattedBcc = formatRecipientList(payload.bcc);
  if (formattedBcc) headers.push(`Bcc: ${formattedBcc}`);

  // Subject encoding (UTF-8)
  const encodedSubject = `=?UTF-8?B?${Buffer.from(payload.subject).toString('base64')}?=`;
  headers.push(`Subject: ${encodedSubject}`);
  headers.push(`Date: ${new Date().toUTCString()}`);
  headers.push('MIME-Version: 1.0');

  if (payload.inReplyTo) {
    headers.push(`In-Reply-To: <${payload.inReplyTo}>`);
    headers.push(`References: <${payload.inReplyTo}>`);
  }

  const hasAttachments = payload.attachments && payload.attachments.length > 0;

  if (hasAttachments) {
    headers.push(`Content-Type: multipart/mixed; boundary="${boundary}"`);
  } else {
    headers.push('Content-Type: text/html; charset="UTF-8"');
  }

  let body = headers.join('\r\n') + '\r\n\r\n';
  const content = payload.body || payload.bodyHtml || payload.bodyText || '';

  if (hasAttachments) {
    // Text / HTML Part
    body += `--${boundary}\r\n`;
    body += 'Content-Type: text/html; charset="UTF-8"\r\n';
    body += 'Content-Transfer-Encoding: 7bit\r\n\r\n';
    body += content + '\r\n\r\n';

    // Attachment Parts
    for (const att of payload.attachments!) {
      const b64 = att.base64Content || att.contentBase64 || '';
      body += `--${boundary}\r\n`;
      body += `Content-Type: ${att.mimeType || 'application/octet-stream'}; name="${att.filename}"\r\n`;
      body += 'Content-Transfer-Encoding: base64\r\n';
      body += `Content-Disposition: attachment; filename="${att.filename}"\r\n\r\n`;
      body += b64.replace(/\s/g, '') + '\r\n\r\n';
    }

    body += `--${boundary}--\r\n`;
  } else {
    body += content;
  }

  return body;
}

/**
 * Sends an email using the authorised Gmail connection.
 */
export async function sendGmailMessage(
  connectionId: string,
  payload: SendGmailPayload
): Promise<{ success: boolean; messageId?: string; threadId?: string; error?: string }> {
  try {
    const tokenResult = await getValidAccessToken(connectionId);
    const token = tokenResult.accessToken;

    if (!token) {
      // Fallback: Dispatch reliably via configured Nodemailer transport
      try {
        const { dispatchRealLiveEmail } = await import('@/lib/smtp');
        const toStr = Array.isArray(payload.to) ? payload.to.join(', ') : payload.to;
        const res = await dispatchRealLiveEmail({
          toEmail: toStr,
          subject: payload.subject,
          html: payload.body || '',
        });

        if (res.success) {
          return {
            success: true,
            messageId: res.messageId || `smtp-${Date.now()}`,
          };
        }
        return {
          success: false,
          error: res.error || 'Failed to dispatch email via SMTP service.',
        };
      } catch (smtpErr: unknown) {
        return { success: false, error: (smtpErr instanceof Error ? smtpErr.message : String(smtpErr)) || 'Gmail connection not authorised or token expired.' };
      }
    }

    // Retrieve sender email from connection record
    const connections = await getBranchGmailConnections();
    const connection = connections.find(c => c.id === connectionId);
    const senderEmail = connection?.email || 'me';

    const auth = new google.auth.OAuth2();
    auth.setCredentials({ access_token: token });

    const gmail = google.gmail({ version: 'v1', auth });
    const rawMessage = buildMimeMessage(senderEmail, payload);
    const encodedMessage = base64UrlEncode(rawMessage);

    const res = await gmail.users.messages.send({
      userId: 'me',
      requestBody: {
        raw: encodedMessage,
        threadId: payload.threadId || undefined,
      },
    });

    return {
      success: true,
      messageId: res.data.id || undefined,
      threadId: res.data.threadId || undefined,
    };
  } catch (err: unknown) {
    console.error('[Gmail Communication Service] Send error:', err);
    return {
      success: false,
      error: (err as { response?: { data?: { error?: { message?: string } } }; message?: string }).response?.data?.error?.message || (err as { response?: { data?: { error?: { message?: string } } }; message?: string }).message || 'Failed to dispatch email via Gmail API.',
    };
  }
}

/**
 * Lists messages from Gmail with optional search query and label filtering.
 */
export async function listGmailMessages(
  connectionId: string,
  options: {
    q?: string;
    maxResults?: number;
    pageToken?: string;
    labelIds?: string[];
  } = {}
): Promise<{ messages: GmailMessageItem[]; nextPageToken?: string; error?: string }> {
  try {
    const tokenResult = await getValidAccessToken(connectionId);
    const token = tokenResult.accessToken;
    if (!token) return { messages: [], error: tokenResult.error || 'Reconnect Gmail to read real messages.' };

    const auth = new google.auth.OAuth2();
    auth.setCredentials({ access_token: token });

    const gmail = google.gmail({ version: 'v1', auth });

    const listRes = await gmail.users.messages.list({
      userId: 'me',
      q: options.q,
      maxResults: options.maxResults || 20,
      pageToken: options.pageToken,
      labelIds: options.labelIds,
    });

    const rawList = listRes.data.messages || [];
    if (rawList.length === 0) {
      return { messages: [], nextPageToken: listRes.data.nextPageToken || undefined };
    }

    // Fetch batch details (headers & snippets)
    const messages: GmailMessageItem[] = [];
    for (const item of rawList.slice(0, 15)) {
      if (!item.id) continue;
      try {
        const msgRes = await gmail.users.messages.get({
          userId: 'me',
          id: item.id,
          format: 'metadata',
          metadataHeaders: ['From', 'To', 'Subject', 'Date', 'Message-ID'],
        });

        const headers = msgRes.data.payload?.headers || [];
        const getHeader = (name: string) => headers.find(h => h.name?.toLowerCase() === name.toLowerCase())?.value || '';

        messages.push({
          id: item.id,
          threadId: item.threadId || item.id,
          subject: getHeader('Subject') || '(No Subject)',
          from: getHeader('From'),
          to: getHeader('To').split(',').map(s => s.trim()),
          date: getHeader('Date') ? new Date(getHeader('Date')).toISOString() : new Date().toISOString(),
          snippet: msgRes.data.snippet || '',
          labels: msgRes.data.labelIds || [],
          labelIds: msgRes.data.labelIds || [],
          isRead: !(msgRes.data.labelIds || []).includes('UNREAD'),
          hasAttachments: (msgRes.data.payload?.parts || []).some(p => Boolean(p.filename)),
        });
      } catch (innerErr) {
        console.warn(`[Gmail] Failed to fetch metadata for ${item.id}:`, innerErr);
      }
    }

    return {
      messages,
      nextPageToken: listRes.data.nextPageToken || undefined,
    };
  } catch (err: unknown) {
    console.error('[Gmail Communication Service] List error:', err);
    return {
      messages: [],
      error: (err as { response?: { data?: { error?: { message?: string } } }; message?: string }).response?.data?.error?.message || (err as { response?: { data?: { error?: { message?: string } } }; message?: string }).message || 'Failed to list Gmail messages.',
    };
  }
}

/**
 * Fetches full details for a single email (decodes HTML/plain text body).
 */
export async function getGmailMessageDetails(
  connectionId: string,
  messageId: string
): Promise<{ success: boolean; message?: GmailMessageItem; bodyHtml?: string; error?: string }> {
  try {
    const tokenResult = await getValidAccessToken(connectionId);
    const token = tokenResult.accessToken;
    if (!token) return { success: false, error: tokenResult.error || 'Reconnect Gmail to read the original message.' };

    const auth = new google.auth.OAuth2();
    auth.setCredentials({ access_token: token });

    const gmail = google.gmail({ version: 'v1', auth });

    const msgRes = await gmail.users.messages.get({
      userId: 'me',
      id: messageId,
      format: 'full',
    });

    const headers = msgRes.data.payload?.headers || [];
    const getHeader = (name: string) => headers.find(h => h.name?.toLowerCase() === name.toLowerCase())?.value || '';

    // Extract body and attachments from parts
    let bodyHtml = '';
    const attachments: Array<{
      filename: string;
      mimeType: string;
      size: number;
      attachmentId?: string;
    }> = [];

    const extractBodyAndAttachments = (part: any) => {
      if (part.mimeType === 'text/html' && part.body?.data) {
        bodyHtml = Buffer.from(part.body.data, 'base64').toString('utf-8');
      } else if (part.mimeType === 'text/plain' && part.body?.data && !bodyHtml) {
        bodyHtml = `<pre style="white-space: pre-wrap; font-family: inherit;">${Buffer.from(part.body.data, 'base64').toString('utf-8')}</pre>`;
      }

      if (part.filename && part.filename.trim()) {
        attachments.push({
          filename: part.filename,
          mimeType: part.mimeType || 'application/octet-stream',
          size: part.body?.size || 0,
          attachmentId: part.body?.attachmentId,
        });
      }

      if (part.parts) {
        for (const sub of part.parts) extractBodyAndAttachments(sub);
      }
    };

    if (msgRes.data.payload) {
      extractBodyAndAttachments(msgRes.data.payload);
    }

    const item: GmailMessageItem = {
      id: messageId,
      threadId: msgRes.data.threadId || messageId,
      subject: getHeader('Subject') || '(No Subject)',
      from: getHeader('From'),
      to: getHeader('To').split(',').map(s => s.trim()),
      date: getHeader('Date') ? new Date(getHeader('Date')).toISOString() : new Date().toISOString(),
      snippet: msgRes.data.snippet || '',
      labels: msgRes.data.labelIds || [],
      labelIds: msgRes.data.labelIds || [],
      isRead: !(msgRes.data.labelIds || []).includes('UNREAD'),
      hasAttachments: attachments.length > 0,
      attachments,
    };

    return {
      success: true,
      message: item,
      bodyHtml,
    };
  } catch (err: unknown) {
    console.error('[Gmail Communication Service] Details error:', err);
    return {
      success: false,
      error: (err as { response?: { data?: { error?: { message?: string } } }; message?: string }).response?.data?.error?.message || (err as { response?: { data?: { error?: { message?: string } } }; message?: string }).message || 'Failed to read message details.',
    };
  }
}
