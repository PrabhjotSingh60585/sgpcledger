/**
 * SGPC Ledger - Gmail OAuth Service
 *
 * Implements Google OAuth 2.0 connection, scope isolation, server-side token encryption,
 * token refreshing, connection testing, and revocation.
 *
 * Scopes:
 * - Bank email scanning: https://www.googleapis.com/auth/gmail.readonly
 * - Institutional sending: https://www.googleapis.com/auth/gmail.send
 * - Identity: https://www.googleapis.com/auth/userinfo.email, profile
 */

import { OAuth2Client } from 'google-auth-library';
import { createHmac, timingSafeEqual } from 'crypto';
import { getEnvValue } from '../runtime-credentials';
import { encryptToken, decryptToken, EncryptedPayload, getGmailOAuthStateSigningKey, hasGmailTokenEncryptionKey } from './gmail-crypto';
import { GmailConnectionRecord, GmailScopePurpose } from './gmail-types';
import { getAdminDb } from '@/lib/firebase-admin';
import type { Query } from 'firebase-admin/firestore';

export const GMAIL_SCOPES = {
  BANKING_READONLY: 'https://www.googleapis.com/auth/gmail.readonly',
  COMMUNICATION_SEND: 'https://www.googleapis.com/auth/gmail.send',
  USER_EMAIL: 'https://www.googleapis.com/auth/userinfo.email',
  USER_PROFILE: 'https://www.googleapis.com/auth/userinfo.profile',
  // Drive, Sheets and Calendar reuse the same Google OAuth consent — no separate setup needed.
  DRIVE_READONLY: 'https://www.googleapis.com/auth/drive.readonly',
  DRIVE_FILE: 'https://www.googleapis.com/auth/drive.file',
  SPREADSHEETS: 'https://www.googleapis.com/auth/spreadsheets',
  SPREADSHEETS_READONLY: 'https://www.googleapis.com/auth/spreadsheets.readonly',
  // Calendar access for holiday sync and academic calendar reminders
  CALENDAR_READONLY: 'https://www.googleapis.com/auth/calendar.readonly',
  CALENDAR_EVENTS: 'https://www.googleapis.com/auth/calendar.events',
  FORMS_BODY: 'https://www.googleapis.com/auth/forms.body',
  FORMS_RESPONSES_READONLY: 'https://www.googleapis.com/auth/forms.responses.readonly',
};

// In-memory / server-cached connection store fallback (for environments without Firestore Admin initialized)
const memoryConnections = new Map<string, GmailConnectionRecord>();
const memoryEncryptedTokens = new Map<string, EncryptedPayload>();
const memoryAuditLogs: Array<{
  timestamp: string;
  branchId: string;
  email: string;
  action: string;
  user: string;
  details?: string;
}> = [];

/**
 * Automatically registers the official institutional account configured in environment
 * (e.g. babaajapalsingh@gmail.com with verified Google App Password / SMTP credentials).
 */
export function ensureDefaultInstitutionalAccount(): GmailConnectionRecord | null {
  // An email address configured in environment variables is not proof of OAuth consent.
  // Connections are created only after a verified Google OAuth callback.
  return null;
}

/**
 * Returns OAuth2 configuration from runtime credentials.
 */
export function getOAuthConfig(customAppUrl?: string) {
  const clean = (value: string | undefined) => String(value || '').trim();
  const clientId =
    clean(getEnvValue('GMAIL_CLIENT_ID')) ||
    clean(getEnvValue('GOOGLE_CLIENT_ID')) ||
    clean(process.env.GMAIL_CLIENT_ID) ||
    clean(process.env.GOOGLE_CLIENT_ID);

  const clientSecret =
    clean(getEnvValue('GMAIL_CLIENT_SECRET')) ||
    clean(getEnvValue('GOOGLE_CLIENT_SECRET')) ||
    clean(process.env.GMAIL_CLIENT_SECRET) ||
    clean(process.env.GOOGLE_CLIENT_SECRET);

  const appUrl =
    customAppUrl ||
    getEnvValue('NEXT_PUBLIC_APP_URL') ||
    getEnvValue('APP_URL') ||
    process.env.NEXT_PUBLIC_APP_URL ||
    'https://www.sgpcledger.org';

  const redirectUri =
    getEnvValue('GMAIL_REDIRECT_URI') ||
    process.env.GMAIL_REDIRECT_URI ||
    `${appUrl.replace(/\/+$/, '')}/api/gmail/oauth/callback`;

  return {
    clientId,
    clientSecret,
    redirectUri,
    isConfigured: Boolean(clientId && clientSecret),
  };
}

/**
 * Instantiates a Google OAuth2Client.
 */
export function createOAuth2Client(customRedirectUri?: string): OAuth2Client {
  const config = getOAuthConfig();
  const redirectUri = customRedirectUri || config.redirectUri;
  return new OAuth2Client(config.clientId, config.clientSecret, redirectUri);
}

/**
 * Generates Google OAuth authorization URL with state encoding and minimal scopes.
 */
export function generateAuthUrl(params: {
  branchId: string;
  institutionName: string;
  purpose: GmailScopePurpose;
  userId: string;
  userName?: string;
  loginHint?: string;
  requestOrigin?: string;
}): { url: string; state: string; isConfigured: boolean; error?: string } {
  const config = getOAuthConfig(params.requestOrigin);

  // Determine minimal scopes for the specified purpose
  const scopes = [GMAIL_SCOPES.USER_EMAIL, GMAIL_SCOPES.USER_PROFILE];

  // Drive, Sheets and Calendar reuse the same Google OAuth consent — always included so no separate setup is needed.
  scopes.push(
    GMAIL_SCOPES.DRIVE_READONLY,
    GMAIL_SCOPES.DRIVE_FILE,
    GMAIL_SCOPES.SPREADSHEETS,
    GMAIL_SCOPES.CALENDAR_READONLY,
    GMAIL_SCOPES.CALENDAR_EVENTS
  );

  if (params.purpose === 'banking' || params.purpose === 'both') {
    scopes.push(GMAIL_SCOPES.BANKING_READONLY);
  }
  if (params.purpose === 'communication' || params.purpose === 'both') {
    scopes.push(GMAIL_SCOPES.COMMUNICATION_SEND);
  }
  if (params.purpose === 'forms') {
    scopes.push(GMAIL_SCOPES.FORMS_BODY, GMAIL_SCOPES.FORMS_RESPONSES_READONLY);
  }

  // Encode state securely
  const statePayload = {
    branchId: params.branchId,
    institutionName: params.institutionName,
    purpose: params.purpose,
    userId: params.userId,
    userName: params.userName,
    redirectUri: config.redirectUri,
    timestamp: Date.now(),
  };

  const stateSecret = getGmailOAuthStateSigningKey();
  const hasTokenEncryptionKey = hasGmailTokenEncryptionKey();
  const statePayloadEncoded = Buffer.from(JSON.stringify(statePayload)).toString('base64url');
  const stateSignature = stateSecret ? createHmac('sha256', stateSecret).update(statePayloadEncoded).digest('base64url') : '';
  const state = stateSignature ? statePayloadEncoded + '.' + stateSignature : '';

  if (!config.isConfigured || !stateSignature || !hasTokenEncryptionKey) {
    const missing = [
      ...(!config.clientId ? ['GMAIL_CLIENT_ID (or GOOGLE_CLIENT_ID)'] : []),
      ...(!config.clientSecret ? ['GMAIL_CLIENT_SECRET (or GOOGLE_CLIENT_SECRET)'] : []),
      ...(!stateSecret ? ['GMAIL_OAUTH_STATE_SECRET, NEXTAUTH_SECRET, or Google OAuth client secret'] : []),
      ...(!hasTokenEncryptionKey ? ['GMAIL_TOKEN_ENCRYPTION_KEY, NEXTAUTH_SECRET, or Google OAuth client secret'] : []),
    ];
    // Return informative configuration state if credentials not set yet
    return {
      url: `/dashboard/communication?tab=gmail_settings&error=missing_credentials`,
      state,
      isConfigured: false,
      error: `The running deployment cannot read: ${missing.join(', ')}. Add them to the Vercel project and redeploy the production deployment.`,
    };
  }

  const oauth2Client = createOAuth2Client(config.redirectUri);

  const url = oauth2Client.generateAuthUrl({
    access_type: 'offline', // Required to obtain refresh_token
    prompt: 'consent', // Forces consent screen to guarantee refresh token
    scope: scopes,
    state,
    include_granted_scopes: true,
    ...(params.loginHint ? { login_hint: params.loginHint } : {}),
  });

  return { url, state, isConfigured: true };
}

/**
 * Exchanges authorization code for tokens, saves connection record and encrypted refresh token.
 */
export async function exchangeCodeForTokens(code: string, state: string): Promise<{
  success: boolean;
  connection?: GmailConnectionRecord;
  error?: string;
}> {
  try {
    const stateSecret = getGmailOAuthStateSigningKey();
    const stateParts = String(state || '').split('.');
    if (!stateSecret || stateParts.length !== 2) throw new Error('Invalid or expired Gmail OAuth state. Restart the connection flow.');
    const expectedSignature = createHmac('sha256', stateSecret).update(stateParts[0]).digest();
    const suppliedSignature = Buffer.from(stateParts[1], 'base64url');
    if (suppliedSignature.length !== expectedSignature.length || !timingSafeEqual(suppliedSignature, expectedSignature)) throw new Error('Gmail OAuth state signature is invalid.');
    const stateData: any = JSON.parse(Buffer.from(stateParts[0], 'base64url').toString('utf8'));
    if (!stateData.branchId || !stateData.userId || !stateData.timestamp || Date.now() - Number(stateData.timestamp) > 10 * 60 * 1000 || Date.now() < Number(stateData.timestamp)) throw new Error('Gmail OAuth state is incomplete or expired.');

    const oauth2Client = createOAuth2Client(stateData.redirectUri);
    const { tokens } = await oauth2Client.getToken(code);

    oauth2Client.setCredentials(tokens);

    // Fetch user info from Google
    const ticket = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    });

    if (!ticket.ok) {
      throw new Error(`Failed to fetch user profile: ${ticket.statusText}`);
    }

    const profile = await ticket.json();
    const email = profile.email || 'unknown@institution.sgpc.org';
    const displayName = profile.name || stateData.institutionName || 'Institutional Account';
    const avatarUrl = profile.picture;

    // Canonicalise identity so email casing/whitespace cannot create parallel
    // connection records for the same mailbox in the same institution.
    const canonicalEmail = String(email).trim().toLowerCase();
    const connectionId = `${String(stateData.branchId).trim()}_${canonicalEmail}`.replace(/[^a-zA-Z0-9_-]/g, '_');

    const adminDb = getAdminDb();
    if (!adminDb) return { success: false, error: 'Firestore Admin is unavailable; Google connection was not saved.' };
    const previousConnectionDoc = await adminDb.collection('gmail_connections').doc(connectionId).get();
    const previousConnection = previousConnectionDoc.exists ? previousConnectionDoc.data() as GmailConnectionRecord : undefined;
    // Encrypt refresh token once; preserve the previously stored token when Google omits it on re-consent.
    let existingToken = memoryEncryptedTokens.get(connectionId);
    if (!existingToken) {
      const previous = await adminDb.collection('gmail_tokens').doc(connectionId).get();
      existingToken = previous.exists ? previous.data()?.encryptedRefreshToken as EncryptedPayload : undefined;
    }
    if (!tokens.refresh_token && !existingToken) return { success: false, error: 'Google did not return a refresh token. Revoke the previous grant and reconnect with offline access.' };
    const encryptedToken = tokens.refresh_token ? encryptToken(tokens.refresh_token) : existingToken!;
    memoryEncryptedTokens.set(connectionId, encryptedToken);
    await adminDb.collection('gmail_tokens').doc(connectionId).set({ connectionId, branchId: stateData.branchId, email, encryptedRefreshToken: encryptedToken, updatedAt: new Date().toISOString() }, { merge: true });

    const grantedScopes = Array.from(new Set([
      ...(previousConnection?.scopes || []),
      ...(tokens.scope || '').split(' ').filter(Boolean),
    ]));
    const connection: GmailConnectionRecord = {
      id: connectionId,
      branchId: stateData.branchId,
      institutionName: stateData.institutionName || previousConnection?.institutionName || 'SGPC Campus',
      email,
      displayName,
      avatarUrl,
      // A Forms-only incremental consent must not downgrade an existing Gmail
      // connection's banking/communication purpose or erase its granted scopes.
      purpose: stateData.purpose === 'forms' && previousConnection?.purpose
        ? previousConnection.purpose
        : stateData.purpose || previousConnection?.purpose || 'both',
      lastAuthorizationPurpose: stateData.purpose || 'both',
      scopes: grantedScopes,
      hasDriveAccess: grantedScopes.includes(GMAIL_SCOPES.DRIVE_READONLY) && grantedScopes.includes(GMAIL_SCOPES.DRIVE_FILE),
      status: 'Connected',
      connectedAt: new Date().toISOString(),
      lastVerifiedAt: new Date().toISOString(),
      lastSyncAt: new Date().toISOString(),
      authorizedByUserId: stateData.userId || 'admin',
      authorizedByUserName: stateData.userName || 'Accountant',
      hasRefreshToken: Boolean(tokens.refresh_token || memoryEncryptedTokens.has(connectionId)),
    };

    memoryConnections.set(connectionId, connection);
    await adminDb.collection('gmail_connections').doc(connectionId).set(connection, { merge: true });

    // Log in access history
    logGmailAccessAudit({
      branchId: stateData.branchId,
      email,
      action: 'OAUTH_CONNECTED',
      user: stateData.userName || 'Admin',
      details: `Granted scopes: ${connection.scopes.join(', ')}`,
    });

    return { success: true, connection };
  } catch (err: unknown) {
    return { success: false, error: (err instanceof Error ? err.message : String(err)) || 'OAuth code exchange failed' };
  }
}

/**
 * Retrieves valid Access Token for a branch connection, refreshing if expired.
 */
export async function getValidAccessToken(connectionId: string): Promise<{
  accessToken?: string;
  error?: string;
}> {
  let encryptedPayload = memoryEncryptedTokens.get(connectionId);
  if (!encryptedPayload) {
    const adminDb = getAdminDb();
    if (!adminDb) return { error: 'Firestore Admin is unavailable; cannot retrieve the Gmail token.' };
    const tokenDoc = await adminDb.collection('gmail_tokens').doc(connectionId).get();
    const stored = tokenDoc.exists ? tokenDoc.data()?.encryptedRefreshToken as EncryptedPayload | undefined : undefined;
    if (stored) { encryptedPayload = stored; memoryEncryptedTokens.set(connectionId, stored); }
  }
  if (!encryptedPayload) return { error: 'No refresh token stored for this connection. Reconnection required.' };

  try {
    const refreshToken = decryptToken(encryptedPayload);
    const oauth2Client = createOAuth2Client();
    oauth2Client.setCredentials({ refresh_token: refreshToken });

    const { token } = await oauth2Client.getAccessToken();
    if (!token) {
      throw new Error('Google OAuth did not return a valid access token');
    }

    return { accessToken: token };
  } catch (err: unknown) {
    const conn = memoryConnections.get(connectionId);
    let errMsg = `Token refresh failed: ${(err instanceof Error ? err.message : String(err))}`;
    if (/invalid_grant|unauthorized_client|interaction_required|two_step|2fa/i.test((err instanceof Error ? err.message : String(err)))) {
      errMsg = `Google 2-Step Verification (2FA) / OAuth Session Expired: Please reconnect this Gmail account in Gmail Connection Centre. If using direct SMTP for bank alerts, generate a 16-character Google App Password (myaccount.google.com/apppasswords). Original: ${(err instanceof Error ? err.message : String(err))}`;
    }
    if (conn) { conn.status = 'Needs Reconnect'; conn.error = errMsg; }
    const adminDb = getAdminDb();
    if (adminDb) await adminDb.collection('gmail_connections').doc(connectionId).set({ status: 'Needs Reconnect', error: errMsg, updatedAt: new Date().toISOString() }, { merge: true });
    return { error: errMsg };
  }
}

/**
 * Pings Google Gmail API or SMTP service to verify connection status and measure latency.
 */
export async function testGmailConnection(connectionId: string): Promise<{
  success: boolean;
  email?: string;
  latencyMs?: number;
  scopes?: string[];
  messageCount?: number;
  error?: string;
}> {
  const startTime = Date.now();
  const adminDb = getAdminDb();
  const connDoc = adminDb ? await adminDb.collection('gmail_connections').doc(connectionId).get() : null;
  const conn = connDoc?.exists ? connDoc.data() as GmailConnectionRecord : memoryConnections.get(connectionId);
  const email = conn?.email || '';

  const tokenResult = await getValidAccessToken(connectionId);

  if (tokenResult.accessToken) {
    try {
      const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/profile', {
        headers: { Authorization: `Bearer ${tokenResult.accessToken}` },
      });

      const latencyMs = Date.now() - startTime;

      if (res.ok) {
        const data = await res.json();
        if (conn) {
          conn.status = 'Connected';
          conn.lastVerifiedAt = new Date().toISOString();
          delete conn.error;
          if (adminDb) await adminDb.collection('gmail_connections').doc(connectionId).set({ status: 'Connected', lastVerifiedAt: conn.lastVerifiedAt, error: null }, { merge: true });
        }

        return {
          success: true,
          email: data.emailAddress || email,
          latencyMs,
          messageCount: data.messagesTotal,
          scopes: conn?.scopes || [],
        };
      }
    } catch (_) {
      // Gmail API verification failed; do not treat SMTP as Gmail API read authorization.
    }
  }

  return {
    success: false,
    error: tokenResult.error || 'Gmail credentials not configured or token expired.'
  };
}

/**
 * Disconnects and revokes a Gmail connection.
 */
export async function disconnectGmailConnection(connectionId: string, user: string): Promise<{
  success: boolean;
  message: string;
}> {
  const adminDb = getAdminDb();
  const connDoc = adminDb ? await adminDb.collection('gmail_connections').doc(connectionId).get() : null;
  const conn = connDoc?.exists ? connDoc.data() as GmailConnectionRecord : memoryConnections.get(connectionId);
  let encryptedPayload = memoryEncryptedTokens.get(connectionId);
  if (!encryptedPayload && adminDb) {
    const tokenDoc = await adminDb.collection('gmail_tokens').doc(connectionId).get();
    encryptedPayload = tokenDoc.exists ? tokenDoc.data()?.encryptedRefreshToken as EncryptedPayload : undefined;
  }

  if (encryptedPayload) {
    try {
      const refreshToken = decryptToken(encryptedPayload);
      const oauth2Client = createOAuth2Client();
      await oauth2Client.revokeToken(refreshToken);
    } catch (_) {
      // Best-effort revocation
    }
  }

  memoryEncryptedTokens.delete(connectionId);
  if (adminDb) {
    await adminDb.collection('gmail_tokens').doc(connectionId).delete().catch(() => undefined);
    await adminDb.collection('gmail_connections').doc(connectionId).set({ status: 'Disconnected', hasRefreshToken: false, updatedAt: new Date().toISOString() }, { merge: true });
  }

  if (conn) {
    conn.status = 'Disconnected';
    conn.hasRefreshToken = false;
    logGmailAccessAudit({
      branchId: conn.branchId,
      email: conn.email,
      action: 'OAUTH_DISCONNECTED_REVOKED',
      user,
      details: 'User revoked Gmail access token and refresh token.',
    });
  }

  return { success: true, message: 'Gmail account successfully disconnected and revoked.' };
}

/**
 * Lists all connected Gmail accounts for a specific branch or institution.
 */
export async function getBranchGmailConnections(branchId?: string): Promise<GmailConnectionRecord[]> {
  const adminDb = getAdminDb();
  if (!adminDb) return [];
  let query: Query = adminDb.collection('gmail_connections');
  if (branchId && branchId !== 'all-branches') query = query.where('branchId', '==', branchId);
  const snapshot = await query.get();
  const activeRecords = snapshot.docs
    .map(doc => ({ ...(doc.data() as GmailConnectionRecord), id: String(doc.data()?.id || doc.id) }))
    .filter(record => record.status !== 'Disconnected');

  // Older OAuth attempts or pre-canonical IDs can leave more than one Firestore
  // document for the same mailbox. Present one card per branch + normalised email.
  // Prefer the record with a persisted refresh token, then the most recently
  // verified record; do not delete legacy documents or token material here.
  const unique = new Map<string, GmailConnectionRecord>();
  for (const record of activeRecords) {
    const key = `${String(record.branchId || '').trim().toLowerCase()}::${String(record.email || '').trim().toLowerCase()}`;
    if (!record.email || !record.branchId) continue;
    const previous = unique.get(key);
    if (!previous) {
      unique.set(key, record);
      continue;
    }
    const score = (item: GmailConnectionRecord) =>
      (item.status === 'Connected' ? 4 : 0) +
      (item.hasRefreshToken ? 2 : 0) +
      (item.lastVerifiedAt ? new Date(item.lastVerifiedAt).getTime() / 1e13 : 0);
    const preferred = score(record) > score(previous) ? record : previous;
    const other = preferred === record ? previous : record;
    unique.set(key, {
      ...preferred,
      purpose: preferred.purpose === other.purpose ? preferred.purpose : 'both',
      scopes: Array.from(new Set([...(preferred.scopes || []), ...(other.scopes || [])])),
    });
  }
  const records = Array.from(unique.values());
  records.forEach(record => memoryConnections.set(record.id, record));
  return records;
}
/**
 * Returns access and authorization audit logs.
 */
export async function getGmailAccessAuditLogs(branchId?: string) {
  const adminDb = getAdminDb();
  if (!adminDb) return [];
  let query: Query = adminDb.collection('gmail_access_audit').limit(500);
  if (branchId && branchId !== 'all-branches') {
    query = adminDb.collection('gmail_access_audit').where('branchId', '==', branchId).limit(500);
  }
  const snapshot = await query.get();
  return snapshot.docs.map(doc => doc.data()).sort((a: any, b: any) => String(b.timestamp || '').localeCompare(String(a.timestamp || '')));
}
export function logGmailAccessAudit(entry: {
  branchId: string;
  email: string;
  action: string;
  user: string;
  details?: string;
}) {
  const audit = { ...entry, timestamp: new Date().toISOString() };
  memoryAuditLogs.unshift(audit);
  if (memoryAuditLogs.length > 500) memoryAuditLogs.pop();
  const adminDb = getAdminDb();
  if (adminDb) {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    void adminDb.collection('gmail_access_audit').doc(id).set(audit).catch(error => console.error('[Gmail audit persistence]', error));
  }
}

/**
 * Staging helper: only real OAuth refresh tokens can create durable connections.
 */
export async function registerMockOrStagingConnection(record: GmailConnectionRecord, rawRefreshToken?: string) {
  if (!rawRefreshToken) throw new Error('A real Gmail OAuth refresh token is required.');
  const db = getAdminDb();
  if (!db) throw new Error('Firestore Admin is unavailable.');
  const encrypted = encryptToken(rawRefreshToken);
  await db.collection('gmail_connections').doc(record.id).set({ ...record, hasRefreshToken: true }, { merge: true });
  await db.collection('gmail_tokens').doc(record.id).set({ connectionId: record.id, branchId: record.branchId, email: record.email, encryptedRefreshToken: encrypted, updatedAt: new Date().toISOString() }, { merge: true });
  memoryConnections.set(record.id, { ...record, hasRefreshToken: true });
  memoryEncryptedTokens.set(record.id, encrypted);
}

// Backward compatibility and named alias exports
export { getGmailAccessAuditLogs as getGmailAccessLogs };
export { generateAuthUrl as generateGmailAuthUrl };

