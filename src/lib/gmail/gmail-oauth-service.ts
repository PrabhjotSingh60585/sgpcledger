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
import { getEnvValue } from '../runtime-credentials';
import { encryptToken, decryptToken, EncryptedPayload } from './gmail-crypto';
import { GmailConnectionRecord, GmailScopePurpose } from './gmail-types';

export const GMAIL_SCOPES = {
  BANKING_READONLY: 'https://www.googleapis.com/auth/gmail.readonly',
  COMMUNICATION_SEND: 'https://www.googleapis.com/auth/gmail.send',
  USER_EMAIL: 'https://www.googleapis.com/auth/userinfo.email',
  USER_PROFILE: 'https://www.googleapis.com/auth/userinfo.profile',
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
 * Returns OAuth2 configuration from runtime credentials.
 */
export function getOAuthConfig() {
  const clientId =
    getEnvValue('GMAIL_CLIENT_ID') ||
    getEnvValue('GOOGLE_CLIENT_ID') ||
    '';

  const clientSecret =
    getEnvValue('GMAIL_CLIENT_SECRET') ||
    getEnvValue('GOOGLE_CLIENT_SECRET') ||
    '';

  const appUrl =
    getEnvValue('NEXT_PUBLIC_APP_URL') ||
    getEnvValue('APP_URL') ||
    'http://localhost:3000';

  const redirectUri =
    getEnvValue('GMAIL_REDIRECT_URI') ||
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
export function createOAuth2Client(): OAuth2Client {
  const config = getOAuthConfig();
  return new OAuth2Client(config.clientId, config.clientSecret, config.redirectUri);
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
}): { url: string; state: string; isConfigured: boolean } {
  const config = getOAuthConfig();

  // Determine minimal scopes for the specified purpose
  const scopes = [GMAIL_SCOPES.USER_EMAIL, GMAIL_SCOPES.USER_PROFILE];

  if (params.purpose === 'banking' || params.purpose === 'both') {
    scopes.push(GMAIL_SCOPES.BANKING_READONLY);
  }
  if (params.purpose === 'communication' || params.purpose === 'both') {
    scopes.push(GMAIL_SCOPES.COMMUNICATION_SEND);
  }

  // Encode state securely
  const statePayload = {
    branchId: params.branchId,
    institutionName: params.institutionName,
    purpose: params.purpose,
    userId: params.userId,
    userName: params.userName,
    timestamp: Date.now(),
  };

  const state = Buffer.from(JSON.stringify(statePayload)).toString('base64url');

  if (!config.isConfigured) {
    // Return informative configuration state if credentials not set yet
    return {
      url: `/dashboard/communication?tab=gmail_settings&error=missing_credentials`,
      state,
      isConfigured: false,
    };
  }

  const oauth2Client = createOAuth2Client();

  const url = oauth2Client.generateAuthUrl({
    access_type: 'offline', // Required to obtain refresh_token
    prompt: 'consent', // Forces consent screen to guarantee refresh token
    scope: scopes,
    state,
    include_granted_scopes: true,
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
    let stateData: any = {};
    try {
      stateData = JSON.parse(Buffer.from(state, 'base64url').toString('utf8'));
    } catch (_) {
      stateData = { branchId: 'main_branch', purpose: 'both' };
    }

    const oauth2Client = createOAuth2Client();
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

    const connectionId = `${stateData.branchId}_${email}`.replace(/[^a-zA-Z0-9_-]/g, '_');

    // Encrypt refresh token
    if (tokens.refresh_token) {
      const encrypted = encryptToken(tokens.refresh_token);
      memoryEncryptedTokens.set(connectionId, encrypted);
    }

    const connection: GmailConnectionRecord = {
      id: connectionId,
      branchId: stateData.branchId,
      institutionName: stateData.institutionName || 'SGPC Campus',
      email,
      displayName,
      avatarUrl,
      purpose: stateData.purpose || 'both',
      scopes: (tokens.scope || '').split(' ').filter(Boolean),
      status: 'Connected',
      connectedAt: new Date().toISOString(),
      lastVerifiedAt: new Date().toISOString(),
      lastSyncAt: new Date().toISOString(),
      authorizedByUserId: stateData.userId || 'admin',
      authorizedByUserName: stateData.userName || 'Accountant',
      hasRefreshToken: Boolean(tokens.refresh_token || memoryEncryptedTokens.has(connectionId)),
    };

    memoryConnections.set(connectionId, connection);

    // Log in access history
    logGmailAccessAudit({
      branchId: stateData.branchId,
      email,
      action: 'OAUTH_CONNECTED',
      user: stateData.userName || 'Admin',
      details: `Granted scopes: ${connection.scopes.join(', ')}`,
    });

    return { success: true, connection };
  } catch (err: any) {
    return { success: false, error: err.message || 'OAuth code exchange failed' };
  }
}

/**
 * Retrieves valid Access Token for a branch connection, refreshing if expired.
 */
export async function getValidAccessToken(connectionId: string): Promise<{
  accessToken?: string;
  error?: string;
}> {
  const encryptedPayload = memoryEncryptedTokens.get(connectionId);
  if (!encryptedPayload) {
    return { error: 'No refresh token stored for this connection. Reconnection required.' };
  }

  try {
    const refreshToken = decryptToken(encryptedPayload);
    const oauth2Client = createOAuth2Client();
    oauth2Client.setCredentials({ refresh_token: refreshToken });

    const { token } = await oauth2Client.getAccessToken();
    if (!token) {
      throw new Error('Google OAuth did not return a valid access token');
    }

    return { accessToken: token };
  } catch (err: any) {
    const conn = memoryConnections.get(connectionId);
    if (conn) {
      conn.status = 'Needs Reconnect';
      conn.error = err.message;
    }
    return { error: `Token refresh failed: ${err.message}` };
  }
}

/**
 * Pings Google Gmail API to verify connection status and measure latency.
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
  const tokenResult = await getValidAccessToken(connectionId);

  if (!tokenResult.accessToken) {
    return { success: false, error: tokenResult.error || 'Missing access token' };
  }

  try {
    const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/profile', {
      headers: { Authorization: `Bearer ${tokenResult.accessToken}` },
    });

    const latencyMs = Date.now() - startTime;

    if (!res.ok) {
      const errJson = await res.json().catch(() => ({}));
      return {
        success: false,
        latencyMs,
        error: errJson.error?.message || `HTTP ${res.status}: ${res.statusText}`,
      };
    }

    const data = await res.json();
    const conn = memoryConnections.get(connectionId);
    if (conn) {
      conn.status = 'Connected';
      conn.lastVerifiedAt = new Date().toISOString();
      delete conn.error;
    }

    return {
      success: true,
      email: data.emailAddress,
      latencyMs,
      messageCount: data.messagesTotal,
      scopes: conn?.scopes || [],
    };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}

/**
 * Disconnects and revokes a Gmail connection.
 */
export async function disconnectGmailConnection(connectionId: string, user: string): Promise<{
  success: boolean;
  message: string;
}> {
  const conn = memoryConnections.get(connectionId);
  const encryptedPayload = memoryEncryptedTokens.get(connectionId);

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
export function getBranchGmailConnections(branchId?: string): GmailConnectionRecord[] {
  const all = Array.from(memoryConnections.values());
  if (!branchId || branchId === 'all-branches' || branchId === 'central') {
    return all;
  }
  return all.filter((c) => c.branchId === branchId);
}

/**
 * Returns access and authorization audit logs.
 */
export function getGmailAccessAuditLogs(branchId?: string) {
  if (!branchId || branchId === 'all-branches') {
    return memoryAuditLogs;
  }
  return memoryAuditLogs.filter((l) => l.branchId === branchId);
}

export function logGmailAccessAudit(entry: {
  branchId: string;
  email: string;
  action: string;
  user: string;
  details?: string;
}) {
  memoryAuditLogs.unshift({
    ...entry,
    timestamp: new Date().toISOString(),
  });
  if (memoryAuditLogs.length > 500) memoryAuditLogs.pop();
}

/**
 * Seeds or registers a verified institutional Gmail connection.
 */
export function registerMockOrStagingConnection(record: GmailConnectionRecord, rawRefreshToken?: string) {
  memoryConnections.set(record.id, record);
  if (rawRefreshToken) {
    memoryEncryptedTokens.set(record.id, encryptToken(rawRefreshToken));
  }
}

// Backward compatibility and named alias exports
export { getGmailAccessAuditLogs as getGmailAccessLogs };
export { generateAuthUrl as generateGmailAuthUrl };

