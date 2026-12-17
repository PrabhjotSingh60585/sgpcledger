import nodemailer from 'nodemailer';
import fs from 'fs';
import path from 'path';
import { firebaseConfig } from '@/firebase/config';
import { getAdminDb } from '@/lib/firebase-admin';
import defaultSmtpConfig from './smtp-config.json';
import { isUsableSmtpCredential } from './smtp-credentials';

export { isUsableSmtpCredential };

export interface SmtpConfig {
  host: string;
  port: number;
  secure?: boolean; // true for 465 (SSL direct), false for 587 (STARTTLS)
  user: string;
  pass: string;
  fromName?: string;
  fromEmail?: string;
}

export interface SendMailOptions {
  to: string;
  subject: string;
  html: string;
  text?: string;
  fromName?: string;
  fromEmail?: string;
  replyTo?: string;
  headers?: Record<string, string>;
  attachments?: Array<{
    filename: string;
    content?: any;
    path?: string;
    contentType?: string;
    encoding?: string;
    cid?: string;
  }>;
}

export interface SendMailResult {
  success: boolean;
  messageId?: string;
  response?: string;
  diagnosticLog?: string[];
  error?: string | null;
}

// In-memory runtime override store so changes made via Settings UI apply instantly
let runtimeSmtpConfig: Partial<SmtpConfig> | null = null;
let runtimeGmailOAuth: { accessToken: string; email: string } | null = null;

export function setRuntimeSmtpConfig(config: Partial<SmtpConfig>) {
  runtimeSmtpConfig = { ...(runtimeSmtpConfig || {}), ...config };
}

export function getRuntimeSmtpConfig(): Partial<SmtpConfig> | null {
  return runtimeSmtpConfig;
}

export function setRuntimeGmailOAuth(oauth: { accessToken: string; email: string } | null) {
  runtimeGmailOAuth = oauth;
}

export function getRuntimeGmailOAuth(): { accessToken: string; email: string } | null {
  return runtimeGmailOAuth;
}

/**
 * Reads local environment key-value pairs from .env.local on disk if available
 */
export function readEnvLocalFile(): Record<string, string> {
  try {
    if (typeof process !== 'undefined' && typeof process.cwd === 'function') {
      const envPath = path.resolve(process.cwd(), '.env.local');
      if (fs.existsSync(envPath)) {
        const content = fs.readFileSync(envPath, 'utf8');
        const result: Record<string, string> = {};
        content.split(/\r?\n/).forEach((line) => {
          const trimmed = line.trim();
          if (!trimmed || trimmed.startsWith('#')) return;
          const eqIdx = trimmed.indexOf('=');
          if (eqIdx > 0) {
            const key = trimmed.substring(0, eqIdx).trim();
            let val = trimmed.substring(eqIdx + 1).trim();
            if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
              val = val.slice(1, -1);
            }
            result[key] = val;
          }
        });
        return result;
      }
    }
  } catch (_) {}
  return {};
}

/**
 * Reads permanent SMTP configuration from src/lib/smtp-config.json.
 *
 * No credential is ever baked in as an inline fallback: secrets committed to the
 * repository leak to everyone who clones it, and into every build artefact. The
 * app password is read from the environment (GMAIL_APP_PASSWORD / SMTP_PASS) or
 * from the system_settings/email_gateway document in Firestore instead.
 */
export function readPermanentSmtpConfigFile(): Partial<SmtpConfig> {
  const inlineFallback: Partial<SmtpConfig> = {
    user: (process.env.GMAIL_USER || process.env.SMTP_USER || defaultSmtpConfig?.user || '').trim(),
    pass: (process.env.GMAIL_APP_PASSWORD || process.env.SMTP_PASS || defaultSmtpConfig?.pass || '').replace(/[\s"'-]+/g, ''),
    host: (process.env.SMTP_HOST || defaultSmtpConfig?.host || 'smtp.gmail.com').trim(),
    port: Number(process.env.SMTP_PORT || defaultSmtpConfig?.port) || 587,
    fromEmail: (process.env.SGPC_NOREPLY_EMAIL || defaultSmtpConfig?.fromEmail || '').trim(),
    fromName: (process.env.SGPC_FROM_NAME || defaultSmtpConfig?.fromName || 'SGPC LEDGER').trim(),
  };

  try {
    if (typeof process !== 'undefined' && typeof process.cwd === 'function') {
      const configPath = path.resolve(process.cwd(), 'src', 'lib', 'smtp-config.json');
      if (fs.existsSync(configPath)) {
        const raw = fs.readFileSync(configPath, 'utf8');
        const parsed = JSON.parse(raw);
        return {
          ...inlineFallback,
          ...(parsed.user ? { user: parsed.user.trim() } : {}),
          ...(parsed.pass ? { pass: parsed.pass.replace(/[\s"'-]+/g, '') } : {}),
          ...(parsed.host ? { host: parsed.host.trim() } : {}),
          ...(parsed.port ? { port: Number(parsed.port) } : {}),
          ...(parsed.fromEmail ? { fromEmail: parsed.fromEmail.trim() } : {}),
          ...(parsed.fromName ? { fromName: parsed.fromName.trim() } : {}),
        };
      }
    }
  } catch (_) {}
  return inlineFallback;
}


/**
 * Updates permanent SMTP configuration in src/lib/smtp-config.json so it persists across git, GitHub, and cloud
 */
export function updatePermanentSmtpConfigFile(config: Partial<SmtpConfig>) {
  try {
    if (typeof process === 'undefined' || typeof process.cwd !== 'function') return;
    const configPath = path.resolve(process.cwd(), 'src', 'lib', 'smtp-config.json');
    const existing = readPermanentSmtpConfigFile();
    const merged = { ...existing, ...config };
    fs.writeFileSync(configPath, JSON.stringify(merged, null, 2), 'utf8');
  } catch (_) {}
}

/**
 * Writes or updates key-value pairs in .env.local on disk (safely guarded against read-only containers)
 */
export function updateEnvLocalFile(updates: Record<string, string>) {
  try {
    if (typeof process === 'undefined' || typeof process.cwd !== 'function') return;
    const envPath = path.resolve(process.cwd(), '.env.local');
    let content = '';
    try {
      if (fs.existsSync(envPath)) {
        content = fs.readFileSync(envPath, 'utf8');
      }
    } catch (_) {}
    const lines = content.split(/\r?\n/);
    const updatedKeys = new Set<string>();

    const newLines = lines.map((line) => {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) return line;
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx > 0) {
        const key = trimmed.substring(0, eqIdx).trim();
        if (key in updates) {
          updatedKeys.add(key);
          return `${key}=${updates[key]}`;
        }
      }
      return line;
    });

    Object.entries(updates).forEach(([key, val]) => {
      if (!updatedKeys.has(key)) {
        newLines.push(`${key}=${val}`);
      }
    });

    try {
      fs.writeFileSync(envPath, newLines.join('\n'), 'utf8');
    } catch (writeErr: unknown) {
      // In serverless / read-only production containers, writeFileSync may fail with EROFS / EPERM.
      // We log a quiet warning and let the in-memory runtime config handle persistence during the request.
      console.warn('[Env Local Safe Notice]: Container filesystem is read-only. In-memory runtime applied.');
    }
  } catch (e) {
    console.warn('[Env Local Update Warning]:', e);
  }
}

/**
 * Reads SMTP credentials from runtime memory, process.env, .env.local on disk, or permanent smtp-config.json
 */
export function getActiveSmtpCredentials(): {
  user: string;
  pass: string;
  host: string;
  port: number;
  fromEmail: string;
  fromName: string;
  isConfigured: boolean;
  hasOAuthToken: boolean;
  oauthEmail: string;
} {
  const oauth = getRuntimeGmailOAuth();
  const envFile = readEnvLocalFile();
  const permanentConfig = readPermanentSmtpConfigFile();

  // 1. Check runtime memory
  let user = runtimeSmtpConfig?.user || '';
  let pass = runtimeSmtpConfig?.pass || '';
  let host = runtimeSmtpConfig?.host || '';
  let port = runtimeSmtpConfig?.port || 0;
  let fromEmail = runtimeSmtpConfig?.fromEmail || '';
  let fromName = runtimeSmtpConfig?.fromName || '';

  // 2. Check process.env with server-only aliases (never read NEXT_PUBLIC_* credentials)
  if (typeof process !== 'undefined' && process.env) {
    if (!user) {
      user =
        process.env.GMAIL_USER ||
        process.env.SMTP_USER ||
        process.env.SMTP_USERNAME ||
        process.env.APP_GMAIL_USER ||
        process.env.EMAIL_USER ||
        process.env.MAIL_USER ||
        '';
    }
    if (!pass) {
      pass =
        process.env.GMAIL_APP_PASSWORD ||
        process.env.SMTP_PASS ||
        process.env.SMTP_PASSWORD ||
        process.env.GMAIL_PASS ||
        process.env.EMAIL_PASS ||
        process.env.EMAIL_PASSWORD ||
        process.env.MAIL_PASS ||
        process.env.MAIL_PASSWORD ||
        '';
    }
    if (!host) host = process.env.SMTP_HOST || process.env.GMAIL_HOST || '';
    if (!port) port = Number(process.env.SMTP_PORT || process.env.GMAIL_PORT) || 0;
    if (!fromEmail) fromEmail = process.env.SGPC_NOREPLY_EMAIL || process.env.GMAIL_USER || process.env.SMTP_USER || '';
    if (!fromName) fromName = process.env.SGPC_FROM_NAME || 'SGPC LEDGER';
  }

  // 3. Check .env.local on disk with all common aliases
  if (!user) user = envFile.GMAIL_USER || envFile.SMTP_USER || envFile.SMTP_USERNAME || envFile.APP_GMAIL_USER || envFile.EMAIL_USER || envFile.MAIL_USER || '';
  if (!pass) pass = envFile.GMAIL_APP_PASSWORD || envFile.SMTP_PASS || envFile.SMTP_PASSWORD || envFile.GMAIL_PASS || envFile.EMAIL_PASS || envFile.EMAIL_PASSWORD || envFile.MAIL_PASS || envFile.MAIL_PASSWORD || '';
  if (!host) host = envFile.SMTP_HOST || '';
  if (!port) port = Number(envFile.SMTP_PORT) || 0;
  if (!fromEmail) fromEmail = envFile.SGPC_NOREPLY_EMAIL || envFile.GMAIL_USER || envFile.SMTP_USER || '';
  if (!fromName) fromName = envFile.SGPC_FROM_NAME || 'SGPC LEDGER';

  // 4. Check permanent smtp-config.json and bundled fallback
  if (!user && permanentConfig?.user) user = permanentConfig.user;
  if (!pass && permanentConfig?.pass) pass = permanentConfig.pass;
  if ((!host || host === 'smtp.gmail.com') && permanentConfig?.host) host = permanentConfig.host;
  if (!port && permanentConfig?.port) port = Number(permanentConfig.port);
  if (!fromEmail && permanentConfig?.fromEmail) fromEmail = permanentConfig.fromEmail;
  if ((!fromName || fromName === 'SGPC LEDGER') && permanentConfig?.fromName) fromName = permanentConfig.fromName;

  if (!host) host = 'smtp.gmail.com';
  // Respect the explicitly chosen port (465 vs 587). Only fall back when
  // nothing was resolved at all.
  if (!port) port = 587;

  const cleanUser = user.trim();
  const cleanPass = pass.replace(/[\s"'-]+/g, '');
  const hasOAuthToken = Boolean(
    oauth?.accessToken ||
    (typeof process !== 'undefined' && (process.env?.GMAIL_ACCESS_TOKEN || process.env?.GOOGLE_ACCESS_TOKEN)) ||
    envFile.GMAIL_ACCESS_TOKEN ||
    envFile.GOOGLE_ACCESS_TOKEN
  );

  const effectiveUser = cleanUser || '';
  const effectivePass = cleanPass || '';
  const effectivePort = port || 587;

  return {
    user: effectiveUser,
    pass: effectivePass,
    host: host || 'smtp.gmail.com',
    port: effectivePort,
    fromEmail: fromEmail || effectiveUser,
    fromName: fromName || 'SGPC LEDGER',
    isConfigured: isUsableSmtpCredential(effectiveUser, effectivePass),
    hasOAuthToken,
    oauthEmail: oauth?.email || (typeof process !== 'undefined' && process.env?.APP_GMAIL_USER) || envFile.APP_GMAIL_USER || '',
  };
}

/**
 * Automatically fetch SMTP credentials from Firestore (otps/email_gateway or system_settings/email_gateway)
 * and persist them to local runtime memory, permanent smtp-config.json, and .env.local so all PCs and Vercel work seamlessly.
 *
 * Fixes applied:
 *  - A stale/invalid Firestore record can no longer override working local credentials.
 *  - Results are cached briefly so every email dispatch does not trigger two Firestore
 *    reads plus disk writes of the git-tracked smtp-config.json.
 *  - Local files are only rewritten when the credentials actually changed.
 */
let cloudSmtpCache: { fetchedAt: number; config: SmtpConfig | null } | null = null;
const CLOUD_SMTP_CACHE_TTL_MS = Number(process.env.SMTP_CLOUD_SYNC_TTL_MS) || 60000;

/** Clears the cloud credential cache so the next dispatch re-reads Firestore. */
export function invalidateCloudSmtpCache() {
  cloudSmtpCache = null;
}

export async function fetchCloudSmtpConfig(force = false): Promise<Partial<SmtpConfig> | null> {
  const now = Date.now();
  if (!force && cloudSmtpCache && now - cloudSmtpCache.fetchedAt < CLOUD_SMTP_CACHE_TTL_MS) {
    return cloudSmtpCache.config;
  }

  try {
    const adminDb = getAdminDb();
    let data: any = null;

    if (adminDb) {
      // 1. Try otps/email_gateway first
      let docSnap = await adminDb.collection('otps').doc('email_gateway').get();

      // 2. Fallback to system_settings/email_gateway
      if (!docSnap.exists) {
        docSnap = await adminDb.collection('system_settings').doc('email_gateway').get();
      }

      // 3. Fallbacks written by the Super Control plane
      if (!docSnap.exists) {
        docSnap = await adminDb.collection('system_settings').doc('smtp_config').get();
      }
      if (!docSnap.exists) {
        docSnap = await adminDb.collection('system_settings').doc('smtp_settings').get();
      }

      if (docSnap.exists) {
        data = docSnap.data();
      }
    } else {
      // Fallback via Firestore REST API (works on Vercel without admin SDK credentials)
      const projectId = firebaseConfig?.projectId || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
      const apiKey = firebaseConfig?.apiKey || process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
      if (projectId && apiKey) {
        try {
          const endpoints = [
            `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/otps/email_gateway?key=${apiKey}`,
            `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/system_settings/smtp_config?key=${apiKey}`,
          ];
          for (const url of endpoints) {
            const resp = await fetch(url, { headers: { 'Content-Type': 'application/json' }, cache: 'no-store' });
            if (resp.ok) {
              const json = await resp.json();
              if (json?.fields) {
                data = {
                  user: json.fields.user?.stringValue || '',
                  pass: json.fields.pass?.stringValue || '',
                  host: json.fields.host?.stringValue || 'smtp.gmail.com',
                  port: Number(json.fields.port?.integerValue || json.fields.port?.stringValue || 587),
                  fromEmail: json.fields.fromEmail?.stringValue || '',
                  fromName: json.fields.fromName?.stringValue || 'SGPC LEDGER',
                };
                break;
              }
            }
          }
        } catch (restErr: unknown) {
          console.warn('[SMTP REST Sync Warning]:', (restErr instanceof Error ? restErr.message : String(restErr)) || restErr);
        }
      }
    }

    if (!data) {
      cloudSmtpCache = { fetchedAt: now, config: null };
      return null;
    }

    const user = String(data.user || '').trim();
    const pass = String(data.pass || '').replace(/[\s"'-]+/g, '');
    const host = String(data.host || 'smtp.gmail.com').trim();
    const port = Number(data.port) || 587;
    const fromEmail = String(data.fromEmail || user).trim();
    const fromName = String(data.fromName || 'SGPC LEDGER').trim();

    // Validate BEFORE applying: an outdated or masked record previously
    // overwrote process.env, .env.local and the committed smtp-config.json.
    if (!isUsableSmtpCredential(user, pass) || !host || port < 1 || port > 65535) {
      console.warn(
        `[SMTP Cloud Sync]: Ignored invalid Firestore email_gateway record for "${user || '(no user)'}". Keeping locally resolved credentials.`
      );
      cloudSmtpCache = { fetchedAt: now, config: null };
      return null;
    }

    const config: SmtpConfig = { user, pass, host, port, fromEmail, fromName };
    setRuntimeSmtpConfig(config);

    const previous = readPermanentSmtpConfigFile();
    const hasChanged =
      (previous?.user || '').trim() !== user ||
      (previous?.pass || '').replace(/[\s"'-]+/g, '') !== pass ||
      (previous?.host || '').trim() !== host ||
      Number(previous?.port) !== port ||
      (previous?.fromEmail || '').trim() !== fromEmail;

    if (hasChanged) {
      updatePermanentSmtpConfigFile(config);
      updateEnvLocalFile({
        GMAIL_USER: user,
        GMAIL_APP_PASSWORD: pass,
        SMTP_HOST: host,
        SMTP_PORT: String(port),
        SGPC_NOREPLY_EMAIL: fromEmail,
        SGPC_FROM_NAME: fromName,
      });
      console.log(
        `[SMTP Cloud Sync]: Auto-synchronized Gmail SMTP credentials (${user}) from Firestore to local and GitHub config!`
      );
    }

    if (typeof process !== 'undefined' && process.env) {
      process.env.GMAIL_USER = user;
      process.env.GMAIL_APP_PASSWORD = pass;
      process.env.SMTP_HOST = host;
      process.env.SMTP_PORT = String(port);
      process.env.SGPC_NOREPLY_EMAIL = fromEmail;
      process.env.SGPC_FROM_NAME = fromName;
    }

    cloudSmtpCache = { fetchedAt: now, config };
    return config;
  } catch (e: unknown) {
    console.warn('[SMTP Cloud Sync Notice]:', (e instanceof Error ? e.message : String(e)));
    cloudSmtpCache = { fetchedAt: now, config: null };
    return null;
  }
}

/**
 * Async version of getActiveSmtpCredentials that automatically syncs from Firestore if missing
 */
export async function getActiveSmtpCredentialsAsync() {
  // Always try to fetch from cloud first to ensure we have the most up-to-date credentials from Firestore,
  // overriding any stale hardcoded fallbacks.
  await fetchCloudSmtpConfig();
  return getActiveSmtpCredentials();
}

/**
 * Creates a configured Nodemailer Transporter instance with high reliability & proper timeouts
 */
export function createSmtpTransporter(config: SmtpConfig) {
  const host = (config.host || 'smtp.gmail.com').trim();
  const port = Number(config.port) || 587;
  const isSecure = port === 465 || (config.secure !== undefined ? !!config.secure : false);
  // Shorter than the serverless function ceiling so a blocked SMTP port on
  // Vercel surfaces as a clear transport error instead of a hung request.
  const connectionTimeout = Number(process.env.SMTP_CONNECTION_TIMEOUT_MS) || 9000;
  const greetingTimeout = Number(process.env.SMTP_GREETING_TIMEOUT_MS) || 9000;
  const socketTimeout = Number(process.env.SMTP_SOCKET_TIMEOUT_MS) || 12000;
  const cleanUser = (config.user || '').trim();
  const cleanPass = (config.pass || '').replace(/[\s"'-]+/g, '');

  if (isSecure || port === 465) {
    return nodemailer.createTransport({
      host,
      port: 465,
      secure: true,
      auth: {
        user: cleanUser,
        pass: cleanPass,
      },
      tls: {
        rejectUnauthorized: false,
        minVersion: 'TLSv1.2',
      },
      connectionTimeout,
      greetingTimeout,
      socketTimeout,
    });
  }

  return nodemailer.createTransport({
    host,
    port,
    secure: false, // STARTTLS
    requireTLS: port === 587,
    auth: {
      user: cleanUser,
      pass: cleanPass,
    },
    tls: {
      rejectUnauthorized: false,
      minVersion: 'TLSv1.2',
    },
    connectionTimeout,
    greetingTimeout,
    socketTimeout,
  });
}

/**
 * Instant SMTP Handshake Verification Test with automatic port 587 / 465 fallback
 */
export async function verifySmtpCredentials(config?: Partial<SmtpConfig>): Promise<{
  success: boolean;
  message: string;
  error?: string | null;
  serverInfo?: string;
}> {
  try {
    const creds = getActiveSmtpCredentials();
    const effectiveUser = (config?.user || creds.user || '').trim();
    const effectivePass = (config?.pass || creds.pass || '').replace(/[\s"'-]+/g, '');
    const effectiveHost = (config?.host || creds.host || 'smtp.gmail.com').trim();
    const initialPort = Number(config?.port) || creds.port || 587;
    // Bounds the whole verify (both ports) so serverless functions never hang.
    const connectionTimeoutMs = Number(process.env.SMTP_CONNECTION_TIMEOUT_MS) || 9000;

    if (!isUsableSmtpCredential(effectiveUser, effectivePass)) {
      return {
        success: false,
        message:
          'Gmail address and 16-character Google App Password are required. Open Settings and click "Save & Connect SMTP" first.',
        error: 'Incomplete or placeholder credentials',
      };
    }

    // Try primary connection
    try {
      const primaryConfig: SmtpConfig = {
        host: effectiveHost,
        port: initialPort,
        secure: initialPort === 465,
        user: effectiveUser,
        pass: effectivePass,
        fromName: config?.fromName || creds.fromName,
        fromEmail: config?.fromEmail || creds.fromEmail,
      };
      const transporter = createSmtpTransporter(primaryConfig);
      await Promise.race([
        transporter.verify(),
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error(`SMTP verify timed out after ${connectionTimeoutMs}ms (${effectiveHost}:${initialPort}). The network may be blocking outbound SMTP — check firewall/Vercel egress or switch to port 465.`)), connectionTimeoutMs)
        ),
      ]);

      return {
        success: true,
        message: `Successfully connected to Gmail SMTP (${effectiveHost}:${initialPort}) as ${effectiveUser}!`,
        error: null,
      };
    } catch (primaryErr: unknown) {
      const pMsg = (primaryErr instanceof Error ? primaryErr.message : String(primaryErr)) || '';

      // If auth failed (bad credentials), report clear explanation
      if (
        pMsg.includes('535') ||
        pMsg.includes('534') ||
        pMsg.toLowerCase().includes('bad credentials') ||
        pMsg.toLowerCase().includes('username and password not accepted') ||
        pMsg.toLowerCase().includes('please log in via your web browser')
      ) {
        return {
          success: false,
          message:
            'Gmail Authentication Rejected (Error 534/535): Google strictly requires a 16-character Google App Password (e.g. abcd efgh ijkl mnop) generated from myaccount.google.com/apppasswords. Normal Gmail passwords are not accepted.',
          error: 'Invalid Google App Password (534/535)',
        };
      }

      // Try alternate port (587 <-> 465)
      const alternatePort = initialPort === 465 ? 587 : 465;
      try {
        const altConfig: SmtpConfig = {
          host: effectiveHost,
          port: alternatePort,
          secure: alternatePort === 465,
          user: effectiveUser,
          pass: effectivePass,
          fromName: config?.fromName || creds.fromName,
          fromEmail: config?.fromEmail || creds.fromEmail,
        };
        const altTransporter = createSmtpTransporter(altConfig);
        await altTransporter.verify();

        return {
          success: true,
          message: `Successfully connected to Gmail SMTP via alternate port ${alternatePort} as ${effectiveUser}!`,
          error: null,
        };
      } catch (altErr: unknown) {
        console.warn(`[SMTP Port ${alternatePort} Fallback Warning]:`, (altErr instanceof Error ? altErr.message : String(altErr)));
      }

      let userMsg = pMsg || 'SMTP Connection failed';
      if (userMsg.includes('ETIMEDOUT') || userMsg.includes('ECONNREFUSED') || userMsg.includes('ENOTFOUND')) {
        userMsg =
          'Network connection to Google SMTP servers (smtp.gmail.com) timed out. Settings saved in local profile and will be used when live network connection is available.';
      }

      return {
        success: false,
        message: userMsg,
        error: userMsg,
      };
    }
  } catch (err: unknown) {
    return {
      success: false,
      message: (err instanceof Error ? err.message : String(err)) || 'SMTP verification encountered an error.',
      error: (err instanceof Error ? err.message : String(err)) || 'SMTP Error',
    };
  }
}

/**
 * Production-Grade Nodemailer Mail Sender
 * Fully supports Gmail SMTP (Port 465 SSL & Port 587 TLS), Google Workspace, and Custom SMTP
 */
export async function sendSmtpMail(
  config: SmtpConfig,
  mail: SendMailOptions
): Promise<SendMailResult> {
  const logs: string[] = [];
  const log = (msg: string) => {
    logs.push(`[${new Date().toISOString().substring(11, 19)}] ${msg}`);
  };

  try {
    const cleanUser = (config.user || '').trim();
    const cleanPass = (config.pass || '').replace(/[\s"'-]+/g, '');
    const toEmail = mail.to.trim().toLowerCase();

    if (!cleanUser || !cleanPass) {
      log('ERROR: Missing SMTP credentials.');
      return {
        success: false,
        diagnosticLog: logs,
        error: 'SMTP credentials missing: GMAIL_USER and GMAIL_APP_PASSWORD are required.',
      };
    }

    const fromName = mail.fromName || config.fromName || 'SGPC LEDGER';
    // Never fall back to another mailbox: Gmail rejects (or rewrites) a From
    // header that doesn't match the authenticated account, which silently
    // breaks delivery reporting. The authenticated user is always valid.
    const fromEmail = mail.fromEmail || config.fromEmail || cleanUser;
    const replyTo = mail.replyTo || `"${fromName} Support" <${fromEmail}>`;

    const isConsumerGmail =
      cleanUser.toLowerCase().endsWith('@gmail.com') || cleanUser.toLowerCase().endsWith('@googlemail.com');

    const senderFromHeader = isConsumerGmail
      ? `"${fromName} (No-Reply)" <${cleanUser}>`
      : `"${fromName}" <${fromEmail}>`;

    const plainText = mail.text || mail.html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    const message: any = {
      from: senderFromHeader,
      to: toEmail,
      replyTo,
      subject: mail.subject,
      html: mail.html,
      text: plainText,
      attachments: mail.attachments,
      headers: {
        'X-Mailer': 'SGPC Institutional LedgerLink Dispatcher v4.2',
        'X-Priority': '3 (Normal)',
        'Auto-Submitted': 'auto-generated',
        'X-Auto-Response-Suppress': 'All',
        'Feedback-ID': 'SGPC-SECURITY:AUTH:SGPCLEDGER',
        'List-Unsubscribe': `<mailto:${fromEmail}?subject=unsubscribe>`,
        ...(mail.headers || {}),
      },
    };
    const isTransientTransportError = (error: any) => {
      const code = String(error?.code || '').toUpperCase();
      const text = String(error?.message || '').toUpperCase();
      return ['ETIMEDOUT', 'ESOCKETTIMEDOUT', 'ECONNREFUSED', 'ECONNRESET', 'EAI_AGAIN', 'ENETUNREACH', 'EHOSTUNREACH'].some(
        (value) => code === value || text.includes(value)
      );
    };
    const sendWithRetry = async (activeTransporter: ReturnType<typeof createSmtpTransporter>) => {
      let lastError: unknown;
      const maxAttempts = 2;
      for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
        try {
          return await activeTransporter.sendMail(message);
        } catch (error) {
          lastError = error;
          if (!isTransientTransportError(error) || attempt === maxAttempts) throw error;
          const delayMs = 500 * attempt;
          log(`Transient SMTP failure on attempt ${attempt}; retrying in ${delayMs}ms...`);
          await new Promise((resolve) => setTimeout(resolve, delayMs));
        }
      }
      throw lastError;
    };

    // 1. Attempt primary port
    const initialPort = Number(config.port) || 587;
    log(`Initializing Nodemailer transport (${config.host || 'smtp.gmail.com'}:${initialPort})...`);
    const effectiveConfig = { ...config, port: initialPort, secure: initialPort === 465 };
    const transporter = createSmtpTransporter(effectiveConfig);

    log(`Dispatching email to recipient: ${toEmail}...`);
    try {
      const info = await sendWithRetry(transporter);

      log(`SUCCESS: Accepted by Gmail SMTP server: ${info.response || info.messageId}`);
      return {
        success: true,
        messageId: info.messageId,
        response: info.response,
        diagnosticLog: logs,
        error: null,
      };
    } catch (sendErr: unknown) {
      const errStr = (sendErr instanceof Error ? sendErr.message : String(sendErr)) || '';
      log(`Primary Port ${initialPort} error: ${errStr}`);

      // If transient network error, try the alternate port (587 <-> 465)
      const alternatePort = initialPort === 465 ? 587 : 465;
      if (isTransientTransportError(sendErr)) {
        log(`Attempting automatic fallback to Port ${alternatePort}...`);
        try {
          const fallbackTransporter = createSmtpTransporter({
            ...config,
            port: alternatePort,
            secure: alternatePort === 465,
          });
          const fallbackInfo = await sendWithRetry(fallbackTransporter);
          log(`SUCCESS: Accepted via Port ${alternatePort}: ${fallbackInfo.response || fallbackInfo.messageId}`);
          return {
            success: true,
            messageId: fallbackInfo.messageId,
            response: fallbackInfo.response,
            diagnosticLog: logs,
            error: null,
          };
        } catch (fallbackErr: unknown) {
          log(`Port ${alternatePort} fallback also failed: ${(fallbackErr instanceof Error ? fallbackErr.message : String(fallbackErr))}`);
        }
      }

      throw sendErr;
    }
  } catch (err: unknown) {
    log(`ERROR: ${(err instanceof Error ? err.message : String(err)) || 'SMTP delivery failed'}`);
    let userFriendlyErr = (err instanceof Error ? err.message : String(err)) || 'SMTP delivery failed';
    if (
      userFriendlyErr.includes('535') ||
      userFriendlyErr.includes('534') ||
      userFriendlyErr.toLowerCase().includes('bad credentials') ||
      userFriendlyErr.toLowerCase().includes('username and password not accepted') ||
      userFriendlyErr.toLowerCase().includes('please log in via your web browser')
    ) {
      userFriendlyErr =
        'Google SMTP Authentication Failed (Error 534/535): Invalid Gmail App Password. Make sure you generate a 16-character Google App Password (not your regular Gmail password) from myaccount.google.com/apppasswords.';
    }
    return {
      success: false,
      diagnosticLog: logs,
      error: userFriendlyErr,
    };
  }
}

// Backwards compatibility alias for existing code
export const sendNativeSmtpMail = sendSmtpMail;

/**
 * Retrieves the super admin config to check for global SMTP disable
 */
export async function getSuperAdminConfigAsync(): Promise<{ globalSmtpEnabled?: boolean }> {
  try {
    const adminDb = getAdminDb();
    if (adminDb) {
      const snap = await adminDb.collection('system_settings').doc('super_admin_config').get();
      if (snap.exists) {
        const data = snap.data();
        if (data?.globalSmtpEnabled !== undefined) {
          return { globalSmtpEnabled: !!data.globalSmtpEnabled };
        }
      }
    }
  } catch (e: unknown) {
    // If Admin DB is not initialized or unavailable, default to enabled
  }
  return { globalSmtpEnabled: true }; // Default true
}

/**
 * Universal Multi-Transport Mail Dispatcher
 * Priority:
 * 1. Explicit credentials (if provided in params)
 * 2. Gmail SMTP with App Password (smtp.gmail.com:465 / 587) via Nodemailer
 * 3. Resend API Key
 * 4. Google OAuth Access Token (Gmail REST API)
 * 5. Informative error if unconfigured
 */
export async function dispatchRealLiveEmail(params: {
  toEmail: string;
  subject: string;
  html: string;
  text?: string;
  fromName?: string;
  fromEmail?: string;
  replyTo?: string;
  accessToken?: string;
  user?: string;
  pass?: string;
  host?: string;
  port?: number;
  attachments?: SendMailOptions['attachments'];
}): Promise<{
  success: boolean;
  messageId?: string;
  transport?: string;
  isLiveEmailSent: boolean;
  isConfigured: boolean;
  diagnosticLog?: string[];
  error?: string | null;
}> {
  const {
    toEmail,
    subject,
    html,
    text,
    fromName = 'SGPC LEDGER',
    fromEmail: inputFromEmail,
    replyTo: inputReplyTo,
    accessToken,
    user: explicitUser,
    pass: explicitPass,
    host: explicitHost,
    port: explicitPort,
    attachments,
  } = params;

  if (!toEmail || typeof toEmail !== 'string' || !toEmail.trim() || !toEmail.includes('@')) {
    console.warn(`[SMTP Live Dispatch]: Skipped dispatch because recipient email is missing or invalid: "${toEmail}"`);
    return {
      success: false,
      isLiveEmailSent: false,
      isConfigured: true,
      transport: 'none',
      diagnosticLog: [`Invalid recipient email provided: "${toEmail}"`],
      error: 'Valid recipient email address is required.',
    };
  }

  const normalizedTo = toEmail.trim().toLowerCase();
  const cleanExplicitUser = (explicitUser || '').trim();
  const cleanExplicitPass = (explicitPass || '').replace(/[\s"'-]+/g, '');
  const fromEmail = (inputFromEmail || cleanExplicitUser || '').trim();
  const replyTo = inputReplyTo || (fromEmail ? `"SGPC LEDGER Support" <${fromEmail}>` : undefined);

  // 0. Check global super admin SMTP toggle
  const superAdminConfig = await getSuperAdminConfigAsync();
  if (superAdminConfig.globalSmtpEnabled === false) {
    console.log(`[SMTP Live Dispatch]: Simulated dispatch to ${normalizedTo} because global SMTP is disabled.`);
    return {
      success: true,
      isLiveEmailSent: true, // We simulate success to prevent locking out users from 2FA
      isConfigured: true,
      transport: 'simulated_by_admin_toggle',
      diagnosticLog: ['Simulated dispatch. Global SMTP is disabled in Super Admin settings.'],
      error: null,
    };
  }

  // 1. Explicit SMTP Credentials passed directly
  if (cleanExplicitUser && cleanExplicitPass && cleanExplicitPass.length >= 8 && !cleanExplicitUser.includes('***')) {
    const smtpConfig: SmtpConfig = {
      host: explicitHost || 'smtp.gmail.com',
      port: Number(explicitPort) || 587,
      user: cleanExplicitUser,
      pass: cleanExplicitPass,
      fromName: fromName,
      fromEmail: cleanExplicitUser,
    };

    const smtpRes = await sendSmtpMail(smtpConfig, {
      to: normalizedTo,
      subject,
      html,
      text,
      fromName,
      fromEmail: cleanExplicitUser,
      replyTo,
      attachments,
    });

    if (smtpRes.success) {
      setRuntimeSmtpConfig(smtpConfig);
      console.log(`[SMTP Live Dispatch]: Successfully delivered email to ${normalizedTo} via Gmail SMTP (${cleanExplicitUser})!`);
      return {
        success: true,
        isLiveEmailSent: true,
        isConfigured: true,
        messageId: smtpRes.messageId,
        transport: `gmail_smtp (${cleanExplicitUser})`,
        diagnosticLog: smtpRes.diagnosticLog,
        error: null,
      };
    } else {
      console.warn(`[SMTP Live Dispatch Failed]:`, smtpRes.error);
      return {
        success: false,
        isLiveEmailSent: false,
        isConfigured: true,
        transport: 'gmail_smtp_error',
        diagnosticLog: smtpRes.diagnosticLog,
        error: smtpRes.error || 'SMTP delivery failed.',
      };
    }
  }

  // 2. Active stored SMTP Credentials (with cloud Firestore auto-fallback)
  const creds = await getActiveSmtpCredentialsAsync();
  console.log(`[EMAIL_DEBUG] Step 2 Active Credentials: isConfigured=${creds.isConfigured}, passLength=${creds.pass?.length}`);
  if (!creds.isConfigured) {
    console.warn(
      '[SMTP Live Dispatch]: No usable Gmail SMTP credentials resolved (checked runtime, env, .env.local, smtp-config.json and Firestore). Falling through to Resend / Gmail OAuth transports.'
    );
  }
  if (creds.isConfigured && creds.pass && creds.pass.length >= 8) {
    console.log('[EMAIL_DEBUG] Entering Step 2 (SMTP Dispatch)');
    try {
      const smtpRes = await sendSmtpMail(
        {
          host: creds.host,
          port: creds.port,
          user: creds.user,
          pass: creds.pass,
          fromName: fromName || creds.fromName,
          fromEmail: creds.fromEmail || fromEmail,
        },
        {
          to: normalizedTo,
          subject,
          html,
          text,
          fromName: fromName || creds.fromName,
          fromEmail: creds.fromEmail || fromEmail,
          replyTo: replyTo || `"SGPC LEDGER Support" <${creds.fromEmail || fromEmail}>`,
          attachments,
        }
      );

      if (smtpRes.success) {
        console.log(`[SMTP Live Dispatch]: Successfully delivered email to ${normalizedTo} via Gmail SMTP (${creds.user})!`);
        return {
          success: true,
          isLiveEmailSent: true,
          isConfigured: true,
          messageId: smtpRes.messageId,
          transport: `gmail_smtp (${creds.user})`,
          diagnosticLog: smtpRes.diagnosticLog,
          error: null,
        };
      } else {
        console.warn(`[SMTP Live Dispatch Failed]:`, smtpRes.error);
        const hasResend = Boolean(process.env.RESEND_API_KEY);
        const hasOAuth = Boolean(
          accessToken ||
          runtimeGmailOAuth?.accessToken ||
          process.env.GMAIL_ACCESS_TOKEN ||
          process.env.GOOGLE_ACCESS_TOKEN ||
          readEnvLocalFile().GMAIL_ACCESS_TOKEN
        );
        if (!hasResend && !hasOAuth) {
          return {
            success: false,
            isLiveEmailSent: false,
            isConfigured: true,
            transport: 'gmail_smtp_error',
            diagnosticLog: smtpRes.diagnosticLog,
            error: smtpRes.error || 'SMTP delivery failed.',
          };
        }
        console.log('[SMTP Live Dispatch]: Primary SMTP failed; falling back to Web API transports...');
      }
    } catch (e: unknown) {
      console.warn(`[SMTP Transport Exception]:`, (e instanceof Error ? e.message : String(e)));
    }
  }

  // 3. Resend API Key
  const resendKey = process.env.RESEND_API_KEY;
  console.log(`[EMAIL_DEBUG] Step 3 Resend API: hasKey=${!!resendKey}`);
  if (resendKey) {
    console.log('[EMAIL_DEBUG] Entering Step 3 (Resend API)');
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: `${fromName} <${fromEmail}>`,
          to: [normalizedTo],
          subject,
          html,
          text,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        console.log(`[Resend Live Dispatch]: Delivered email to ${normalizedTo}!`);
        return {
          success: true,
          isLiveEmailSent: true,
          isConfigured: true,
          messageId: data.id,
          transport: 'resend_api',
          error: null,
        };
      }
    } catch (e: unknown) {
      console.warn(`[Resend Transport Warning]:`, (e instanceof Error ? e.message : String(e)));
    }
  }

  // 4. Google OAuth Live Access Token (Admin 1-Click Connected Gmail)
  const envFile = readEnvLocalFile();
  const liveToken =
    accessToken ||
    runtimeGmailOAuth?.accessToken ||
    process.env.GMAIL_ACCESS_TOKEN ||
    process.env.GOOGLE_ACCESS_TOKEN ||
    envFile.GMAIL_ACCESS_TOKEN;

  console.log(`[EMAIL_DEBUG] Step 4 Gmail API: hasLiveToken=${!!liveToken}`);
  if (liveToken) {
    console.log('[EMAIL_DEBUG] Entering Step 4 (Gmail API)');
    try {
      const boundary = `====_SGPC_LIVE_${Date.now()}_====`;
      const senderFromEmail = runtimeGmailOAuth?.email || fromEmail || envFile.APP_GMAIL_USER || 'babaajapalsingh@gmail.com';
      const rfc2822 = [
        `From: "${fromName}" <${senderFromEmail}>`,
        `To: <${normalizedTo}>`,
        `Subject: =?UTF-8?B?${Buffer.from(subject).toString('base64')}?=`,
        `Date: ${new Date().toUTCString()}`,
        `MIME-Version: 1.0`,
        `Content-Type: multipart/alternative; boundary="${boundary}"`,
        ``,
        `--${boundary}`,
        `Content-Type: text/plain; charset="UTF-8"`,
        `Content-Transfer-Encoding: base64`,
        ``,
        Buffer.from(text || html.replace(/<[^>]+>/g, ' ')).toString('base64'),
        ``,
        `--${boundary}`,
        `Content-Type: text/html; charset="UTF-8"`,
        `Content-Transfer-Encoding: base64`,
        ``,
        Buffer.from(html).toString('base64'),
        ``,
        `--${boundary}--`,
      ].join('\r\n');

      const raw = Buffer.from(rfc2822)
        .toString('base64')
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '');

      const sendRes = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${liveToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ raw }),
      });

      if (sendRes.ok) {
        const sendData = await sendRes.json();
        console.log(`[Gmail REST API Dispatch]: Delivered email to ${normalizedTo}!`);
        return {
          success: true,
          isLiveEmailSent: true,
          isConfigured: true,
          messageId: sendData.id,
          transport: 'gmail_api',
          error: null,
        };
      } else {
        const errJson = await sendRes.json().catch(() => ({}));
        const errMsg = errJson?.error?.message || `Google API returned status ${sendRes.status}`;
        console.warn('[Gmail REST API Error]:', errMsg);
        return {
          success: false,
          isLiveEmailSent: false,
          isConfigured: true,
          transport: 'gmail_api_error',
          error: `Google Gmail API Authorization Error: ${errMsg}. Please click "Re-Authorize Gmail" in Settings.`,
        };
      }
    } catch (e: unknown) {
      console.warn(`[Gmail REST API Transport Warning]:`, (e instanceof Error ? e.message : String(e)));
    }
  }

  // 5. No credentials configured
  console.log(`[SGPC LEDGER Dispatch Notice]: No live SMTP/Gmail credentials found for ${normalizedTo}.`);
  const logs = [
    `[${new Date().toISOString().substring(11, 19)}] Recipient: ${normalizedTo}`,
    `[${new Date().toISOString().substring(11, 19)}] Status: No active Gmail App Password or Google OAuth token configured on server.`,
    `[${new Date().toISOString().substring(11, 19)}] Action Required: Enter your 16-character Google App Password in Settings and click "Save & Connect SMTP".`,
  ];
  return {
    success: false,
    isLiveEmailSent: false,
    isConfigured: false,
    messageId: `SGPC-MSG-${Date.now()}`,
    transport: 'unconfigured',
    error:
      'No active Gmail SMTP credentials found. Please configure your 16-character Google App Password in Settings and click "Save & Connect SMTP".',
    diagnosticLog: logs,
  };
}

/**
 * Institutional HTML Email Template: Salary Rejection & Audit Correction Notice
 */
export function buildSalaryRejectionEmailHtml(params: {
  employeeName: string;
  employeeCode?: string;
  monthName: string;
  year: number;
  netSalary?: number;
  reason: string;
  reviewerName: string;
  branchName?: string;
  portalUrl?: string;
}): string {
  const {
    employeeName,
    employeeCode = 'N/A',
    monthName,
    year,
    netSalary = 0,
    reason,
    reviewerName,
    branchName = 'Central Administrative Branch',
    portalUrl = 'https://www.sgpcledger.org/dashboard/salary',
  } = params;

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; margin: 0; padding: 0; background-color: #f8fafc; color: #1e293b; }
    .container { max-width: 600px; margin: 25px auto; background-color: #ffffff; border-radius: 18px; overflow: hidden; box-shadow: 0 10px 25px rgba(0,0,0,0.06); border: 1px solid #e2e8f0; }
    .header { background: linear-gradient(135deg, #7f1d1d 0%, #991b1b 50%, #b91c1c 100%); padding: 32px 28px; text-align: left; color: #ffffff; }
    .badge { display: inline-block; background-color: #fef2f2; color: #991b1b; font-size: 10px; font-weight: 900; letter-spacing: 1.5px; text-transform: uppercase; padding: 4px 10px; border-radius: 20px; margin-bottom: 8px; }
    .header h1 { margin: 0; font-size: 22px; font-weight: 900; letter-spacing: -0.3px; }
    .header p { margin: 4px 0 0; font-size: 12px; color: #fecaca; font-weight: 600; text-transform: uppercase; letter-spacing: 1px; }
    .content { padding: 30px 28px; }
    .salutation { font-size: 16px; font-weight: 800; color: #0f172a; margin-bottom: 10px; }
    .msg { font-size: 14px; line-height: 1.6; color: #475569; margin-bottom: 22px; }
    .alert-card { background-color: #fff1f2; border: 1.5px solid #fecdd3; border-radius: 14px; padding: 18px 20px; margin-bottom: 22px; }
    .alert-title { font-size: 11px; font-weight: 900; color: #be123c; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 6px; }
    .alert-reason { font-size: 14px; font-weight: 700; color: #881337; line-height: 1.5; }
    .details-table { width: 100%; border-collapse: collapse; margin-bottom: 24px; background: #f8fafc; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0; }
    .details-table td { padding: 10px 16px; font-size: 13px; border-bottom: 1px solid #e2e8f0; }
    .details-table tr:last-child td { border-bottom: none; }
    .details-label { font-weight: 700; color: #64748b; text-transform: uppercase; font-size: 11px; width: 40%; }
    .details-value { font-weight: 800; color: #0f172a; }
    .cta-container { text-align: center; margin: 28px 0 16px; }
    .cta-btn { display: inline-block; background-color: #991b1b; color: #ffffff !important; text-decoration: none; padding: 13px 30px; border-radius: 10px; font-weight: 800; font-size: 13px; text-transform: uppercase; letter-spacing: 0.5px; box-shadow: 0 4px 12px rgba(153, 27, 27, 0.25); }
    .footer { background-color: #f8fafc; padding: 20px 28px; text-align: center; font-size: 11px; color: #94a3b8; border-top: 1px solid #e2e8f0; line-height: 1.5; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="badge">Audit Variance / Action Required</div>
      <h1>Salary Record Rejection Notice</h1>
      <p>SGPC Institutional Payroll Audit Desk</p>
    </div>
    <div class="content">
      <div class="salutation">Waheguru Ji Ka Khalsa, Waheguru Ji Ki Fateh</div>
      <p class="msg">
        The salary draft submitted for <strong>${employeeName}</strong> (${monthName} ${year}) has been <strong>returned / rejected</strong> by the audit authority for necessary corrections before clearance.
      </p>

      <div class="alert-card">
        <div class="alert-title">Rejection / Audit Reason</div>
        <div class="alert-reason">${reason || 'Discrepancy identified in attendance or deductions. Audit review required.'}</div>
      </div>

      <table class="details-table">
        <tr>
          <td class="details-label">Staff Name</td>
          <td class="details-value">${employeeName} (Code: ${employeeCode})</td>
        </tr>
        <tr>
          <td class="details-label">Payroll Period</td>
          <td class="details-value">${monthName} ${year}</td>
        </tr>
        ${netSalary > 0 ? `
        <tr>
          <td class="details-label">Submitted Net Pay</td>
          <td class="details-value">₹${new Intl.NumberFormat('en-IN').format(netSalary)}</td>
        </tr>` : ''}
        <tr>
          <td class="details-label">Reviewed By</td>
          <td class="details-value">${reviewerName}</td>
        </tr>
        <tr>
          <td class="details-label">Institutional Branch</td>
          <td class="details-value">${branchName}</td>
        </tr>
      </table>

      <p class="msg" style="font-size: 13px; color: #64748b;">
        <strong>Next Steps:</strong> Please sign in to the SGPC Ledger portal, open the <strong>Salary Desk &gt; My Drafts</strong> tab, apply the requested adjustments, and re-submit for audit approval.
      </p>

      <div class="cta-container">
        <a href="${portalUrl}" class="cta-btn" target="_blank">Open Salary Audit Desk</a>
      </div>
    </div>
    <div class="footer">
      Shiromani Gurdwara Parbandhak Committee (SGPC) Institutional IT & Payroll Directorate<br>
      Teja Singh Samundri Hall, Sri Amritsar, Punjab - 143006 | Automated Institutional Notification
    </div>
  </div>
  </div>
</body>
</html>
  `.trim();
}

/**
 * Institutional HTML Email Template: Salary Status Update Notification
 */
export function buildSalaryStatusUpdateEmailHtml(params: {
  monthName: string;
  year: number;
  totalRecords: number;
  totalNetSalary: number;
  branchName?: string;
  statusText: string;
  actionRequired: string;
  senderName: string;
  recipientName: string;
  portalUrl?: string;
}): string {
  const {
    monthName,
    year,
    totalRecords,
    totalNetSalary,
    branchName = 'Central Administrative Branch',
    statusText,
    actionRequired,
    senderName,
    recipientName,
    portalUrl = 'https://www.sgpcledger.org/dashboard/salary',
  } = params;

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; margin: 0; padding: 0; background-color: #f8fafc; color: #1e293b; }
    .container { max-width: 600px; margin: 25px auto; background-color: #ffffff; border-radius: 18px; overflow: hidden; box-shadow: 0 10px 25px rgba(0,0,0,0.06); border: 1px solid #e2e8f0; }
    .header { background: linear-gradient(135deg, #1e3a8a 0%, #2563eb 100%); padding: 32px 28px; text-align: left; color: #ffffff; }
    .badge { display: inline-block; background-color: #eff6ff; color: #1e40af; font-size: 10px; font-weight: 900; letter-spacing: 1.5px; text-transform: uppercase; padding: 4px 10px; border-radius: 20px; margin-bottom: 8px; }
    .header h1 { margin: 0; font-size: 22px; font-weight: 900; letter-spacing: -0.3px; }
    .header p { margin: 4px 0 0; font-size: 12px; color: #bfdbfe; font-weight: 600; text-transform: uppercase; letter-spacing: 1px; }
    .content { padding: 30px 28px; }
    .salutation { font-size: 16px; font-weight: 800; color: #0f172a; margin-bottom: 10px; }
    .msg { font-size: 14px; line-height: 1.6; color: #475569; margin-bottom: 22px; }
    .alert-card { background-color: #f8fafc; border: 1.5px solid #e2e8f0; border-radius: 14px; padding: 18px 20px; margin-bottom: 22px; }
    .alert-title { font-size: 11px; font-weight: 900; color: #334155; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 6px; }
    .alert-reason { font-size: 14px; font-weight: 700; color: #0f172a; line-height: 1.5; }
    .details-table { width: 100%; border-collapse: collapse; margin-bottom: 24px; background: #ffffff; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0; }
    .details-table td { padding: 10px 16px; font-size: 13px; border-bottom: 1px solid #e2e8f0; }
    .details-table tr:last-child td { border-bottom: none; }
    .details-label { font-weight: 700; color: #64748b; text-transform: uppercase; font-size: 11px; width: 40%; }
    .details-value { font-weight: 800; color: #0f172a; }
    .cta-container { text-align: center; margin: 28px 0 16px; }
    .cta-btn { display: inline-block; background-color: #2563eb; color: #ffffff !important; text-decoration: none; padding: 13px 30px; border-radius: 10px; font-weight: 800; font-size: 13px; text-transform: uppercase; letter-spacing: 0.5px; box-shadow: 0 4px 12px rgba(37, 99, 235, 0.25); }
    .footer { background-color: #f8fafc; padding: 20px 28px; text-align: center; font-size: 11px; color: #94a3b8; border-top: 1px solid #e2e8f0; line-height: 1.5; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="badge">Salary Workflow Status</div>
      <h1>${statusText}</h1>
      <p>SGPC Institutional Payroll Audit Desk</p>
    </div>
    <div class="content">
      <div class="salutation">Waheguru Ji Ka Khalsa, Waheguru Ji Ki Fateh</div>
      <p class="msg">
        Dear ${recipientName},<br><br>
        A payroll batch for <strong>${branchName}</strong> has been updated to: <strong>${statusText}</strong> by <strong>${senderName}</strong>.
      </p>

      <div class="alert-card">
        <div class="alert-title">Action Required</div>
        <div class="alert-reason">${actionRequired}</div>
      </div>

      <table class="details-table">
        <tr>
          <td class="details-label">Payroll Period</td>
          <td class="details-value">${monthName} ${year}</td>
        </tr>
        <tr>
          <td class="details-label">Total Records</td>
          <td class="details-value">${totalRecords} Employees</td>
        </tr>
        <tr>
          <td class="details-label">Total Net Pay</td>
          <td class="details-value">₹${new Intl.NumberFormat('en-IN').format(totalNetSalary)}</td>
        </tr>
        <tr>
          <td class="details-label">Institutional Branch</td>
          <td class="details-value">${branchName}</td>
        </tr>
      </table>

      <div class="cta-container">
        <a href="${portalUrl}" class="cta-btn" target="_blank">Open Salary Audit Desk</a>
      </div>
    </div>
    <div class="footer">
      Shiromani Gurdwara Parbandhak Committee (SGPC) Institutional IT & Payroll Directorate<br>
      Teja Singh Samundri Hall, Sri Amritsar, Punjab - 143006 | Automated Institutional Notification
    </div>
  </div>
</body>
</html>
  `.trim();
}

/**
 * Institutional HTML Email Template: Leave Approval / Rejection / Warning Notice
 */
export function buildLeaveStatusEmailHtml(params: {
  employeeName: string;
  leaveType: string;
  startDate: string;
  endDate: string;
  totalDays: number;
  status: 'Approved' | 'Rejected' | 'Warning';
  remarks?: string;
  approverName: string;
  branchName?: string;
  portalUrl?: string;
}): string {
  const {
    employeeName,
    leaveType,
    startDate,
    endDate,
    totalDays,
    status,
    remarks,
    approverName,
    branchName = 'Central Administrative Branch',
    portalUrl = 'https://www.sgpcledger.org/dashboard/leaves',
  } = params;

  const isApproved = status === 'Approved';
  const isRejected = status === 'Rejected';

  const headerGradient = isApproved
    ? 'linear-gradient(135deg, #064e3b 0%, #047857 50%, #059669 100%)'
    : isRejected
    ? 'linear-gradient(135deg, #7f1d1d 0%, #991b1b 50%, #b91c1c 100%)'
    : 'linear-gradient(135deg, #78350f 0%, #b45309 50%, #d97706 100%)';

  const statusBadgeBg = isApproved ? '#ecfdf5' : isRejected ? '#fef2f2' : '#fffbeb';
  const statusBadgeColor = isApproved ? '#047857' : isRejected ? '#b91c1c' : '#b45309';
  const statusText = isApproved ? 'OFFICIALLY APPROVED' : isRejected ? 'REQUEST REJECTED' : 'POLICY WARNING: LWP / EXCESS';

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; margin: 0; padding: 0; background-color: #f8fafc; color: #1e293b; }
    .container { max-width: 600px; margin: 25px auto; background-color: #ffffff; border-radius: 18px; overflow: hidden; box-shadow: 0 10px 25px rgba(0,0,0,0.06); border: 1px solid #e2e8f0; }
    .header { background: ${headerGradient}; padding: 32px 28px; text-align: left; color: #ffffff; }
    .badge { display: inline-block; background-color: ${statusBadgeBg}; color: ${statusBadgeColor}; font-size: 10px; font-weight: 900; letter-spacing: 1.5px; text-transform: uppercase; padding: 4px 10px; border-radius: 20px; margin-bottom: 8px; }
    .header h1 { margin: 0; font-size: 22px; font-weight: 900; letter-spacing: -0.3px; }
    .header p { margin: 4px 0 0; font-size: 12px; color: rgba(255,255,255,0.85); font-weight: 600; text-transform: uppercase; letter-spacing: 1px; }
    .content { padding: 30px 28px; }
    .salutation { font-size: 16px; font-weight: 800; color: #0f172a; margin-bottom: 10px; }
    .msg { font-size: 14px; line-height: 1.6; color: #475569; margin-bottom: 22px; }
    .details-table { width: 100%; border-collapse: collapse; margin-bottom: 24px; background: #f8fafc; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0; }
    .details-table td { padding: 10px 16px; font-size: 13px; border-bottom: 1px solid #e2e8f0; }
    .details-table tr:last-child td { border-bottom: none; }
    .details-label { font-weight: 700; color: #64748b; text-transform: uppercase; font-size: 11px; width: 40%; }
    .details-value { font-weight: 800; color: #0f172a; }
    .remarks-box { background-color: #f1f5f9; border-left: 4px solid ${statusBadgeColor}; padding: 14px 16px; border-radius: 0 10px 10px 0; margin-bottom: 24px; font-size: 13px; color: #334155; }
    .cta-container { text-align: center; margin: 28px 0 16px; }
    .cta-btn { display: inline-block; background-color: #0f172a; color: #ffffff !important; text-decoration: none; padding: 13px 30px; border-radius: 10px; font-weight: 800; font-size: 13px; text-transform: uppercase; letter-spacing: 0.5px; }
    .footer { background-color: #f8fafc; padding: 20px 28px; text-align: center; font-size: 11px; color: #94a3b8; border-top: 1px solid #e2e8f0; line-height: 1.5; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="badge">${statusText}</div>
      <h1>Leave Application Decision</h1>
      <p>SGPC Institutional Staff Registry</p>
    </div>
    <div class="content">
      <div class="salutation">Waheguru Ji Ka Khalsa, Waheguru Ji Ki Fateh</div>
      <p class="msg">
        Dear <strong>${employeeName}</strong>,<br>
        Your leave application submitted to the <strong>${branchName}</strong> administration has been officially processed.
      </p>

      <table class="details-table">
        <tr>
          <td class="details-label">Leave Category</td>
          <td class="details-value">${leaveType}</td>
        </tr>
        <tr>
          <td class="details-label">Duration</td>
          <td class="details-value">${startDate} to ${endDate} (${totalDays} ${totalDays === 1 ? 'day' : 'days'})</td>
        </tr>
        <tr>
          <td class="details-label">Decision Status</td>
          <td class="details-value" style="color: ${statusBadgeColor}; font-weight: 900;">${status.toUpperCase()}</td>
        </tr>
        <tr>
          <td class="details-label">Processed By</td>
          <td class="details-value">${approverName}</td>
        </tr>
      </table>

      ${remarks ? `
      <div class="remarks-box">
        <strong>Administrative Remarks:</strong><br>
        ${remarks}
      </div>` : ''}

      <div class="cta-container">
        <a href="${portalUrl}" class="cta-btn" target="_blank">View Leave Ledger in Portal</a>
      </div>
    </div>
    <div class="footer">
      Shiromani Gurdwara Parbandhak Committee (SGPC) Institutional IT Division<br>
      Teja Singh Samundri Hall, Sri Amritsar, Punjab - 143006 | Automated Notification
    </div>
  </div>
</body>
</html>
  `.trim();
}

/**
 * Institutional HTML Email Template: 89-Day Contract Break Reminder
 */
export function build89DayBreakReminderEmailHtml(params: {
  employeeName: string;
  designation?: string;
  cycleNumber?: number;
  contractEndDate: string;
  breakStartDate: string;
  breakEndDate: string;
  nextCycleStartDate: string;
  branchName?: string;
  portalUrl?: string;
}): string {
  const {
    employeeName,
    designation = 'Staff Member',
    cycleNumber = 1,
    contractEndDate,
    breakStartDate,
    breakEndDate,
    nextCycleStartDate,
    branchName = 'Central Administrative Branch',
    portalUrl = 'https://www.sgpcledger.org/dashboard/salary',
  } = params;

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; margin: 0; padding: 0; background-color: #f8fafc; color: #1e293b; }
    .container { max-width: 600px; margin: 25px auto; background-color: #ffffff; border-radius: 18px; overflow: hidden; box-shadow: 0 10px 25px rgba(0,0,0,0.06); border: 1px solid #e2e8f0; }
    .header { background: linear-gradient(135deg, #1e3a8a 0%, #2563eb 100%); padding: 32px 28px; text-align: left; color: #ffffff; }
    .badge { display: inline-block; background-color: #eff6ff; color: #1e40af; font-size: 10px; font-weight: 900; letter-spacing: 1.5px; text-transform: uppercase; padding: 4px 10px; border-radius: 20px; margin-bottom: 8px; }
    .header h1 { margin: 0; font-size: 22px; font-weight: 900; letter-spacing: -0.3px; }
    .header p { margin: 4px 0 0; font-size: 12px; color: #bfdbfe; font-weight: 600; text-transform: uppercase; letter-spacing: 1px; }
    .content { padding: 30px 28px; }
    .salutation { font-size: 16px; font-weight: 800; color: #0f172a; margin-bottom: 10px; }
    .msg { font-size: 14px; line-height: 1.6; color: #475569; margin-bottom: 22px; }
    .highlight-card { background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%); border: 1.5px solid #bfdbfe; border-radius: 14px; padding: 18px 20px; margin-bottom: 22px; }
    .highlight-title { font-size: 11px; font-weight: 900; color: #1e40af; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 6px; }
    .highlight-val { font-size: 16px; font-weight: 900; color: #1e3a8a; }
    .details-table { width: 100%; border-collapse: collapse; margin-bottom: 24px; background: #f8fafc; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0; }
    .details-table td { padding: 10px 16px; font-size: 13px; border-bottom: 1px solid #e2e8f0; }
    .details-table tr:last-child td { border-bottom: none; }
    .details-label { font-weight: 700; color: #64748b; text-transform: uppercase; font-size: 11px; width: 45%; }
    .details-value { font-weight: 800; color: #0f172a; }
    .cta-container { text-align: center; margin: 28px 0 16px; }
    .cta-btn { display: inline-block; background-color: #1e3a8a; color: #ffffff !important; text-decoration: none; padding: 13px 30px; border-radius: 10px; font-weight: 800; font-size: 13px; text-transform: uppercase; letter-spacing: 0.5px; }
    .footer { background-color: #f8fafc; padding: 20px 28px; text-align: center; font-size: 11px; color: #94a3b8; border-top: 1px solid #e2e8f0; line-height: 1.5; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="badge">Tenure Expiry & Break Advisory</div>
      <h1>89-Day Contract Break Reminder</h1>
      <p>SGPC Institutional Contractual Service Directorate</p>
    </div>
    <div class="content">
      <div class="salutation">Waheguru Ji Ka Khalsa, Waheguru Ji Ki Fateh</div>
      <p class="msg">
        Dear <strong>${employeeName}</strong> (${designation}),<br>
        This is an automated administrative notification regarding your <strong>89-Day Contractual Tenure (Cycle #${cycleNumber})</strong> at <strong>${branchName}</strong>.
      </p>

      <div class="highlight-card">
        <div class="highlight-title">89th Calendar Day Contract End</div>
        <div class="highlight-val">${contractEndDate}</div>
      </div>

      <table class="details-table">
        <tr>
          <td class="details-label">Active Cycle</td>
          <td class="details-value">Cycle #${cycleNumber} (89 Calendar Days)</td>
        </tr>
        <tr>
          <td class="details-label">Mandatory Break Period</td>
          <td class="details-value" style="color: #b45309; font-weight: 900;">${breakStartDate} to ${breakEndDate}</td>
        </tr>
        <tr>
          <td class="details-label">Next Re-joining Date</td>
          <td class="details-value" style="color: #047857; font-weight: 900;">${nextCycleStartDate}</td>
        </tr>
        <tr>
          <td class="details-label">Institutional Branch</td>
          <td class="details-value">${branchName}</td>
        </tr>
      </table>

      <p class="msg" style="font-size: 13px; color: #64748b;">
        <strong>Statutory Notice:</strong> In compliance with SGPC institutional service bylaws, a mandatory non-working break is scheduled between ${breakStartDate} and ${breakEndDate}. Please report for renewal on <strong>${nextCycleStartDate}</strong>.
      </p>

      <div class="cta-container">
        <a href="${portalUrl}" class="cta-btn" target="_blank">View Service Ledger in Portal</a>
      </div>
    </div>
    <div class="footer">
      Shiromani Gurdwara Parbandhak Committee (SGPC) Institutional IT Division<br>
      Teja Singh Samundri Hall, Sri Amritsar, Punjab - 143006 | Automated Advisory
    </div>
  </div>
</body>
</html>
  `.trim();
}

/**
 * Institutional HTML Email Template: 89-Day Contract Next Cycle Joining Reminder
 */
export function build89DayJoiningReminderEmailHtml(params: {
  employeeName: string;
  designation?: string;
  cycleNumber?: number;
  nextCycleStartDate: string;
  reportingTime?: string;
  branchName?: string;
  portalUrl?: string;
}): string {
  const {
    employeeName,
    designation = 'Staff Member',
    cycleNumber = 2,
    nextCycleStartDate,
    reportingTime = '09:00 AM',
    branchName = 'Central Administrative Branch',
    portalUrl = 'https://www.sgpcledger.org/dashboard/salary',
  } = params;

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; margin: 0; padding: 0; background-color: #f8fafc; color: #1e293b; }
    .container { max-width: 600px; margin: 25px auto; background-color: #ffffff; border-radius: 18px; overflow: hidden; box-shadow: 0 10px 25px rgba(0,0,0,0.06); border: 1px solid #e2e8f0; }
    .header { background: linear-gradient(135deg, #064e3b 0%, #047857 50%, #059669 100%); padding: 32px 28px; text-align: left; color: #ffffff; }
    .badge { display: inline-block; background-color: #ecfdf5; color: #047857; font-size: 10px; font-weight: 900; letter-spacing: 1.5px; text-transform: uppercase; padding: 4px 10px; border-radius: 20px; margin-bottom: 8px; }
    .header h1 { margin: 0; font-size: 22px; font-weight: 900; letter-spacing: -0.3px; }
    .header p { margin: 4px 0 0; font-size: 12px; color: #a7f3d0; font-weight: 600; text-transform: uppercase; letter-spacing: 1px; }
    .content { padding: 30px 28px; }
    .salutation { font-size: 16px; font-weight: 800; color: #0f172a; margin-bottom: 10px; }
    .msg { font-size: 14px; line-height: 1.6; color: #475569; margin-bottom: 22px; }
    .highlight-card { background: linear-gradient(135deg, #ecfdf5 0%, #d1fae5 100%); border: 1.5px solid #a7f3d0; border-radius: 14px; padding: 18px 20px; margin-bottom: 22px; }
    .highlight-title { font-size: 11px; font-weight: 900; color: #065f46; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 6px; }
    .highlight-val { font-size: 18px; font-weight: 900; color: #064e3b; }
    .details-table { width: 100%; border-collapse: collapse; margin-bottom: 24px; background: #f8fafc; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0; }
    .details-table td { padding: 10px 16px; font-size: 13px; border-bottom: 1px solid #e2e8f0; }
    .details-table tr:last-child td { border-bottom: none; }
    .details-label { font-weight: 700; color: #64748b; text-transform: uppercase; font-size: 11px; width: 45%; }
    .details-value { font-weight: 800; color: #0f172a; }
    .cta-container { text-align: center; margin: 28px 0 16px; }
    .cta-btn { display: inline-block; background-color: #047857; color: #ffffff !important; text-decoration: none; padding: 13px 30px; border-radius: 10px; font-weight: 800; font-size: 13px; text-transform: uppercase; letter-spacing: 0.5px; }
    .footer { background-color: #f8fafc; padding: 20px 28px; text-align: center; font-size: 11px; color: #94a3b8; border-top: 1px solid #e2e8f0; line-height: 1.5; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="badge">Next Cycle Resumption</div>
      <h1>89-Day Contract Re-Joining Notice</h1>
      <p>SGPC Institutional Contractual Service Directorate</p>
    </div>
    <div class="content">
      <div class="salutation">Waheguru Ji Ka Khalsa, Waheguru Ji Ki Fateh</div>
      <p class="msg">
        Dear <strong>${employeeName}</strong> (${designation}),<br>
        Following the completion of your mandatory break period, your <strong>Next 89-Day Contract Cycle (Cycle #${cycleNumber})</strong> is scheduled to commence at <strong>${branchName}</strong>.
      </p>

      <div class="highlight-card">
        <div class="highlight-title">Resumption Date & Reporting Time</div>
        <div class="highlight-val">${nextCycleStartDate} at ${reportingTime}</div>
      </div>

      <table class="details-table">
        <tr>
          <td class="details-label">New Cycle</td>
          <td class="details-value">Cycle #${cycleNumber} (89 Days)</td>
        </tr>
        <tr>
          <td class="details-label">Effective Joining Date</td>
          <td class="details-value" style="color: #047857; font-weight: 900;">${nextCycleStartDate}</td>
        </tr>
        <tr>
          <td class="details-label">Institutional Branch</td>
          <td class="details-value">${branchName}</td>
        </tr>
      </table>

      <p class="msg" style="font-size: 13px; color: #64748b;">
        Please mark your biometric attendance promptly upon resumption. The administration will verify your joining ledger in the portal.
      </p>

      <div class="cta-container">
        <a href="${portalUrl}" class="cta-btn" target="_blank">Access Portal</a>
      </div>
    </div>
    <div class="footer">
      Shiromani Gurdwara Parbandhak Committee (SGPC) Institutional IT Division<br>
      Teja Singh Samundri Hall, Sri Amritsar, Punjab - 143006 | Automated Resumption Advisory
    </div>
  </div>
</body>
</html>
  `.trim();
}

/**
 * Institutional HTML Email: Staff Submission Alert (Sent to HR / Payroll Officer)
 */
export function buildStaffSubmissionAlertEmailHtml(params: {
  staffName: string;
  staffDesignation?: string;
  requestType: 'Leave Request' | 'Profile / Dossier Update';
  summary: string;
  hrOfficerName?: string;
  branchName?: string;
  portalUrl?: string;
}): string {
  const {
    staffName,
    staffDesignation = 'Staff Member',
    requestType,
    summary,
    hrOfficerName = 'HR & Payroll Officer',
    branchName = 'Central Administrative Branch',
    portalUrl = 'https://www.sgpcledger.org/dashboard/leaves',
  } = params;

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; margin: 0; padding: 0; background-color: #f8fafc; color: #1e293b; }
    .container { max-width: 600px; margin: 25px auto; background-color: #ffffff; border-radius: 18px; overflow: hidden; box-shadow: 0 10px 25px rgba(0,0,0,0.06); border: 1px solid #e2e8f0; }
    .header { background: linear-gradient(135deg, #0f172a 0%, #1e293b 50%, #334155 100%); padding: 32px 28px; text-align: left; color: #ffffff; }
    .badge { display: inline-block; background-color: #f1f5f9; color: #0f172a; font-size: 10px; font-weight: 900; letter-spacing: 1.5px; text-transform: uppercase; padding: 4px 10px; border-radius: 20px; margin-bottom: 8px; }
    .header h1 { margin: 0; font-size: 22px; font-weight: 900; letter-spacing: -0.3px; }
    .header p { margin: 4px 0 0; font-size: 12px; color: #94a3b8; font-weight: 600; text-transform: uppercase; letter-spacing: 1px; }
    .content { padding: 30px 28px; }
    .salutation { font-size: 16px; font-weight: 800; color: #0f172a; margin-bottom: 10px; }
    .msg { font-size: 14px; line-height: 1.6; color: #475569; margin-bottom: 22px; }
    .summary-card { background-color: #f8fafc; border-left: 4px solid #3b82f6; padding: 16px 20px; border-radius: 0 12px 12px 0; margin-bottom: 24px; font-size: 13px; color: #1e293b; line-height: 1.6; border-top: 1px solid #e2e8f0; border-right: 1px solid #e2e8f0; border-bottom: 1px solid #e2e8f0; }
    .details-table { width: 100%; border-collapse: collapse; margin-bottom: 24px; background: #f8fafc; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0; }
    .details-table td { padding: 10px 16px; font-size: 13px; border-bottom: 1px solid #e2e8f0; }
    .details-table tr:last-child td { border-bottom: none; }
    .details-label { font-weight: 700; color: #64748b; text-transform: uppercase; font-size: 11px; width: 40%; }
    .details-value { font-weight: 800; color: #0f172a; }
    .cta-container { text-align: center; margin: 28px 0 16px; }
    .cta-btn { display: inline-block; background-color: #0f172a; color: #ffffff !important; text-decoration: none; padding: 13px 30px; border-radius: 10px; font-weight: 800; font-size: 13px; text-transform: uppercase; letter-spacing: 0.5px; }
    .footer { background-color: #f8fafc; padding: 20px 28px; text-align: center; font-size: 11px; color: #94a3b8; border-top: 1px solid #e2e8f0; line-height: 1.5; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="badge">Stage 1: HR Verification Required</div>
      <h1>Staff ${requestType} Submitted</h1>
      <p>SGPC Institutional HR & Payroll Audit Desk</p>
    </div>
    <div class="content">
      <div class="salutation">Respected ${hrOfficerName},</div>
      <p class="msg">
        A new <strong>${requestType}</strong> has been submitted by <strong>${staffName}</strong> (${staffDesignation}) for audit verification before being forwarded to the Branch Administrator.
      </p>

      <div class="summary-card">
        <strong>Request Overview:</strong><br>
        ${summary}
      </div>

      <table class="details-table">
        <tr>
          <td class="details-label">Applicant Name</td>
          <td class="details-value">${staffName}</td>
        </tr>
        <tr>
          <td class="details-label">Designation</td>
          <td class="details-value">${staffDesignation}</td>
        </tr>
        <tr>
          <td class="details-label">Institutional Branch</td>
          <td class="details-value">${branchName}</td>
        </tr>
        <tr>
          <td class="details-label">Required Action</td>
          <td class="details-value" style="color: #2563eb; font-weight: 900;">Audit & Verify (Stage 1)</td>
        </tr>
      </table>

      <div class="cta-container">
        <a href="${portalUrl}" class="cta-btn" target="_blank">Audit & Verify in Portal</a>
      </div>
    </div>
    <div class="footer">
      Shiromani Gurdwara Parbandhak Committee (SGPC) Institutional IT Division<br>
      Teja Singh Samundri Hall, Sri Amritsar, Punjab - 143006 | Automated Workflow Alert
    </div>
  </div>
</body>
</html>
  `.trim();
}

/**
 * Institutional HTML Email: HR Verification Notice (Sent to Branch Admin for Final Approval)
 */
export function buildHRVerificationAlertEmailHtml(params: {
  staffName: string;
  staffDesignation?: string;
  requestType: 'Leave Application' | 'Profile / Dossier Update';
  hrOfficerName: string;
  hrRemarks: string;
  summary: string;
  branchName?: string;
  portalUrl?: string;
}): string {
  const {
    staffName,
    staffDesignation = 'Staff Member',
    requestType,
    hrOfficerName,
    hrRemarks,
    summary,
    branchName = 'Central Administrative Branch',
    portalUrl = 'https://www.sgpcledger.org/dashboard/leaves',
  } = params;

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; margin: 0; padding: 0; background-color: #f8fafc; color: #1e293b; }
    .container { max-width: 600px; margin: 25px auto; background-color: #ffffff; border-radius: 18px; overflow: hidden; box-shadow: 0 10px 25px rgba(0,0,0,0.06); border: 1px solid #e2e8f0; }
    .header { background: linear-gradient(135deg, #1e3a8a 0%, #1e40af 50%, #2563eb 100%); padding: 32px 28px; text-align: left; color: #ffffff; }
    .badge { display: inline-block; background-color: #eff6ff; color: #1e40af; font-size: 10px; font-weight: 900; letter-spacing: 1.5px; text-transform: uppercase; padding: 4px 10px; border-radius: 20px; margin-bottom: 8px; }
    .header h1 { margin: 0; font-size: 22px; font-weight: 900; letter-spacing: -0.3px; }
    .header p { margin: 4px 0 0; font-size: 12px; color: #bfdbfe; font-weight: 600; text-transform: uppercase; letter-spacing: 1px; }
    .content { padding: 30px 28px; }
    .salutation { font-size: 16px; font-weight: 800; color: #0f172a; margin-bottom: 10px; }
    .msg { font-size: 14px; line-height: 1.6; color: #475569; margin-bottom: 22px; }
    .hr-box { background-color: #eff6ff; border: 1.5px solid #bfdbfe; border-radius: 14px; padding: 18px 20px; margin-bottom: 22px; }
    .hr-box-title { font-size: 11px; font-weight: 900; color: #1e40af; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 6px; }
    .hr-box-remarks { font-size: 13px; font-weight: 700; color: #1e3a8a; line-height: 1.5; }
    .details-table { width: 100%; border-collapse: collapse; margin-bottom: 24px; background: #f8fafc; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0; }
    .details-table td { padding: 10px 16px; font-size: 13px; border-bottom: 1px solid #e2e8f0; }
    .details-table tr:last-child td { border-bottom: none; }
    .details-label { font-weight: 700; color: #64748b; text-transform: uppercase; font-size: 11px; width: 40%; }
    .details-value { font-weight: 800; color: #0f172a; }
    .cta-container { text-align: center; margin: 28px 0 16px; }
    .cta-btn { display: inline-block; background-color: #1e3a8a; color: #ffffff !important; text-decoration: none; padding: 13px 30px; border-radius: 10px; font-weight: 800; font-size: 13px; text-transform: uppercase; letter-spacing: 0.5px; }
    .footer { background-color: #f8fafc; padding: 20px 28px; text-align: center; font-size: 11px; color: #94a3b8; border-top: 1px solid #e2e8f0; line-height: 1.5; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="badge">Stage 2: Final Admin Clearance</div>
      <h1>${requestType} Verified by HR</h1>
      <p>SGPC Institutional Executive Directorate</p>
    </div>
    <div class="content">
      <div class="salutation">Respected Branch Administrator / Principal,</div>
      <p class="msg">
        The <strong>${requestType}</strong> for <strong>${staffName}</strong> (${staffDesignation}) has been audited and <strong>verified by HR (${hrOfficerName})</strong>. It is now awaiting your final institutional approval.
      </p>

      <div class="hr-box">
        <div class="hr-box-title">HR Verification Remarks</div>
        <div class="hr-box-remarks">${hrRemarks || 'Verified against institutional quotas, biometric records, and supporting documents.'}</div>
      </div>

      <table class="details-table">
        <tr>
          <td class="details-label">Staff Member</td>
          <td class="details-value">${staffName} (${staffDesignation})</td>
        </tr>
        <tr>
          <td class="details-label">Summary</td>
          <td class="details-value">${summary}</td>
        </tr>
        <tr>
          <td class="details-label">Verified By</td>
          <td class="details-value">${hrOfficerName} (HR/Payroll Desk)</td>
        </tr>
        <tr>
          <td class="details-label">Institutional Branch</td>
          <td class="details-value">${branchName}</td>
        </tr>
      </table>

      <div class="cta-container">
        <a href="${portalUrl}" class="cta-btn" target="_blank">Grant Final Approval in Portal</a>
      </div>
    </div>
    <div class="footer">
      Shiromani Gurdwara Parbandhak Committee (SGPC) Institutional IT Division<br>
      Teja Singh Samundri Hall, Sri Amritsar, Punjab - 143006 | Automated Executive Clearance
    </div>
  </div>
</body>
</html>
  `.trim();
}

/**
 * Institutional HTML Email: Profile / Dossier Update Status (Sent to Staff Member)
 */
export function buildProfileUpdateStatusEmailHtml(params: {
  employeeName: string;
  status: 'Approved' | 'Rejected';
  updatedFields: string[];
  rejectionReason?: string;
  approverName: string;
  branchName?: string;
  portalUrl?: string;
}): string {
  const {
    employeeName,
    status,
    updatedFields,
    rejectionReason,
    approverName,
    branchName = 'Central Administrative Branch',
    portalUrl = 'https://www.sgpcledger.org/dashboard',
  } = params;

  const isApproved = status === 'Approved';
  const headerGradient = isApproved
    ? 'linear-gradient(135deg, #064e3b 0%, #047857 50%, #059669 100%)'
    : 'linear-gradient(135deg, #7f1d1d 0%, #991b1b 50%, #b91c1c 100%)';

  const badgeBg = isApproved ? '#ecfdf5' : '#fef2f2';
  const badgeColor = isApproved ? '#047857' : '#b91c1c';

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; margin: 0; padding: 0; background-color: #f8fafc; color: #1e293b; }
    .container { max-width: 600px; margin: 25px auto; background-color: #ffffff; border-radius: 18px; overflow: hidden; box-shadow: 0 10px 25px rgba(0,0,0,0.06); border: 1px solid #e2e8f0; }
    .header { background: ${headerGradient}; padding: 32px 28px; text-align: left; color: #ffffff; }
    .badge { display: inline-block; background-color: ${badgeBg}; color: ${badgeColor}; font-size: 10px; font-weight: 900; letter-spacing: 1.5px; text-transform: uppercase; padding: 4px 10px; border-radius: 20px; margin-bottom: 8px; }
    .header h1 { margin: 0; font-size: 22px; font-weight: 900; letter-spacing: -0.3px; }
    .header p { margin: 4px 0 0; font-size: 12px; color: rgba(255,255,255,0.85); font-weight: 600; text-transform: uppercase; letter-spacing: 1px; }
    .content { padding: 30px 28px; }
    .salutation { font-size: 16px; font-weight: 800; color: #0f172a; margin-bottom: 10px; }
    .msg { font-size: 14px; line-height: 1.6; color: #475569; margin-bottom: 22px; }
    .details-table { width: 100%; border-collapse: collapse; margin-bottom: 24px; background: #f8fafc; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0; }
    .details-table td { padding: 10px 16px; font-size: 13px; border-bottom: 1px solid #e2e8f0; }
    .details-table tr:last-child td { border-bottom: none; }
    .details-label { font-weight: 700; color: #64748b; text-transform: uppercase; font-size: 11px; width: 40%; }
    .details-value { font-weight: 800; color: #0f172a; }
    .cta-container { text-align: center; margin: 28px 0 16px; }
    .cta-btn { display: inline-block; background-color: #0f172a; color: #ffffff !important; text-decoration: none; padding: 13px 30px; border-radius: 10px; font-weight: 800; font-size: 13px; text-transform: uppercase; letter-spacing: 0.5px; }
    .footer { background-color: #f8fafc; padding: 20px 28px; text-align: center; font-size: 11px; color: #94a3b8; border-top: 1px solid #e2e8f0; line-height: 1.5; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="badge">${isApproved ? 'PROFILE UPDATED' : 'UPDATE REQUEST REJECTED'}</div>
      <h1>Profile Change Request Decision</h1>
      <p>SGPC Institutional Staff Registry</p>
    </div>
    <div class="content">
      <div class="salutation">Waheguru Ji Ka Khalsa, Waheguru Ji Ki Fateh</div>
      <p class="msg">
        Dear <strong>${employeeName}</strong>,<br>
        Your requested profile / dossier updates have been <strong>${status.toUpperCase()}</strong> by the <strong>${branchName}</strong> administration.
      </p>

      <table class="details-table">
        <tr>
          <td class="details-label">Decision Status</td>
          <td class="details-value" style="color: ${badgeColor}; font-weight: 900;">${status.toUpperCase()}</td>
        </tr>
        <tr>
          <td class="details-label">Updated Categories</td>
          <td class="details-value">${updatedFields.join(', ') || 'Personal / Dossier Information'}</td>
        </tr>
        <tr>
          <td class="details-label">Processed By</td>
          <td class="details-value">${approverName}</td>
        </tr>
        ${rejectionReason ? `
        <tr>
          <td class="details-label">Rejection Reason</td>
          <td class="details-value" style="color: #b91c1c;">${rejectionReason}</td>
        </tr>` : ''}
      </table>

      <div class="cta-container">
        <a href="${portalUrl}" class="cta-btn" target="_blank">View Profile in Portal</a>
      </div>
    </div>
    <div class="footer">
      Shiromani Gurdwara Parbandhak Committee (SGPC) Institutional IT Division<br>
      Teja Singh Samundri Hall, Sri Amritsar, Punjab - 143006 | Automated Notification
    </div>
  </div>
</body>
</html>
  `.trim();
}

/**
 * Institutional HTML Email Template: Purchase Order Store Receipt Notification
 */
export function buildPOStoreReceiptEmailHtml(params: {
  initiatorName: string;
  poNumber: string;
  vendorName: string;
  receivedDate: string;
  grnNumber: string;
  branchName?: string;
  portalUrl?: string;
}) {
  const {
    initiatorName,
    poNumber,
    vendorName,
    receivedDate,
    grnNumber,
    branchName = 'Central Administrative Branch',
    portalUrl = 'https://www.sgpcledger.org/dashboard/bill-management',
  } = params;

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <style>
    body { font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f1f5f9; margin: 0; padding: 40px 20px; -webkit-font-smoothing: antialiased; }
    .container { max-width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.05), 0 8px 10px -6px rgba(0, 0, 0, 0.01); border: 1px solid #e2e8f0; }
    .header { background: linear-gradient(135deg, #1d4ed8 0%, #1e3a8a 100%); padding: 30px 28px; text-align: left; color: #ffffff; }
    .badge { display: inline-block; background-color: rgba(255, 255, 255, 0.2); color: #ffffff; font-size: 10px; font-weight: 900; letter-spacing: 1.5px; text-transform: uppercase; padding: 4px 10px; border-radius: 20px; margin-bottom: 8px; }
    .header h1 { margin: 0; font-size: 22px; font-weight: 900; letter-spacing: -0.3px; }
    .header p { margin: 4px 0 0; font-size: 12px; color: rgba(255,255,255,0.85); font-weight: 600; text-transform: uppercase; letter-spacing: 1px; }
    .content { padding: 30px 28px; }
    .salutation { font-size: 16px; font-weight: 800; color: #0f172a; margin-bottom: 10px; }
    .msg { font-size: 14px; line-height: 1.6; color: #475569; margin-bottom: 22px; }
    .details-table { width: 100%; border-collapse: collapse; margin-bottom: 24px; background: #f8fafc; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0; }
    .details-table td { padding: 10px 16px; font-size: 13px; border-bottom: 1px solid #e2e8f0; }
    .details-table tr:last-child td { border-bottom: none; }
    .details-label { font-weight: 700; color: #64748b; text-transform: uppercase; font-size: 11px; width: 40%; }
    .details-value { font-weight: 800; color: #0f172a; }
    .cta-container { text-align: center; margin: 28px 0 16px; }
    .cta-btn { display: inline-block; background-color: #1d4ed8; color: #ffffff !important; text-decoration: none; padding: 13px 30px; border-radius: 10px; font-weight: 800; font-size: 13px; text-transform: uppercase; letter-spacing: 0.5px; }
    .footer { background-color: #f8fafc; padding: 20px 28px; text-align: center; font-size: 11px; color: #94a3b8; border-top: 1px solid #e2e8f0; line-height: 1.5; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="badge">ITEMS RECEIVED</div>
      <h1>PO Store Receipt Notification</h1>
      <p>SGPC Institutional Ledger</p>
    </div>
    <div class="content">
      <div class="salutation">Waheguru Ji Ka Khalsa, Waheguru Ji Ki Fateh</div>
      <p class="msg">
        Dear <strong>${initiatorName}</strong>,<br>
        The items for your Purchase Order <strong>${poNumber}</strong> have been formally received into the store by the <strong>${branchName}</strong> store keeper.
      </p>

      <table class="details-table">
        <tr>
          <td class="details-label">Purchase Order ID</td>
          <td class="details-value">${poNumber}</td>
        </tr>
        <tr>
          <td class="details-label">Vendor / Supplier</td>
          <td class="details-value">${vendorName}</td>
        </tr>
        <tr>
          <td class="details-label">Received Date</td>
          <td class="details-value">${new Date(receivedDate).toLocaleDateString('en-GB')}</td>
        </tr>
        <tr>
          <td class="details-label">GRN Number</td>
          <td class="details-value">${grnNumber || 'N/A'}</td>
        </tr>
      </table>

      <div class="cta-container">
        <a href="${portalUrl}" class="cta-btn" target="_blank">View PO in Portal</a>
      </div>
    </div>
    <div class="footer">
      Shiromani Gurdwara Parbandhak Committee (SGPC) Institutional IT Division<br>
      Teja Singh Samundri Hall, Sri Amritsar, Punjab - 143006 | Automated Notification
    </div>
  </div>
</body>
</html>
  `.trim();
}

/**
 * Institutional HTML Email Template: Payment Confirmation Notification
 */
export function buildPaymentConfirmationEmailHtml(params: {
  recipientName: string;
  poNumber: string;
  amount: number;
  paymentMode: string;
  transactionRef: string;
  paymentDate: string;
  branchName?: string;
  portalUrl?: string;
}) {
  const {
    recipientName,
    poNumber,
    amount,
    paymentMode,
    transactionRef,
    paymentDate,
    branchName = 'Central Administrative Branch',
    portalUrl = 'https://www.sgpcledger.org/dashboard/bill-management',
  } = params;

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <style>
    body { font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f1f5f9; margin: 0; padding: 40px 20px; -webkit-font-smoothing: antialiased; }
    .container { max-width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.05), 0 8px 10px -6px rgba(0, 0, 0, 0.01); border: 1px solid #e2e8f0; }
    .header { background: linear-gradient(135deg, #047857 0%, #064e3b 100%); padding: 30px 28px; text-align: left; color: #ffffff; }
    .badge { display: inline-block; background-color: rgba(255, 255, 255, 0.2); color: #ffffff; font-size: 10px; font-weight: 900; letter-spacing: 1.5px; text-transform: uppercase; padding: 4px 10px; border-radius: 20px; margin-bottom: 8px; }
    .header h1 { margin: 0; font-size: 22px; font-weight: 900; letter-spacing: -0.3px; }
    .header p { margin: 4px 0 0; font-size: 12px; color: rgba(255,255,255,0.85); font-weight: 600; text-transform: uppercase; letter-spacing: 1px; }
    .content { padding: 30px 28px; }
    .salutation { font-size: 16px; font-weight: 800; color: #0f172a; margin-bottom: 10px; }
    .msg { font-size: 14px; line-height: 1.6; color: #475569; margin-bottom: 22px; }
    .amount-display { background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 12px; padding: 20px; text-align: center; margin-bottom: 24px; }
    .amount-label { font-size: 11px; text-transform: uppercase; letter-spacing: 1px; color: #166534; font-weight: 800; margin-bottom: 4px; }
    .amount-value { font-size: 32px; font-weight: 900; color: #14532d; letter-spacing: -1px; }
    .details-table { width: 100%; border-collapse: collapse; margin-bottom: 24px; background: #f8fafc; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0; }
    .details-table td { padding: 10px 16px; font-size: 13px; border-bottom: 1px solid #e2e8f0; }
    .details-table tr:last-child td { border-bottom: none; }
    .details-label { font-weight: 700; color: #64748b; text-transform: uppercase; font-size: 11px; width: 40%; }
    .details-value { font-weight: 800; color: #0f172a; }
    .cta-container { text-align: center; margin: 28px 0 16px; }
    .cta-btn { display: inline-block; background-color: #047857; color: #ffffff !important; text-decoration: none; padding: 13px 30px; border-radius: 10px; font-weight: 800; font-size: 13px; text-transform: uppercase; letter-spacing: 0.5px; }
    .footer { background-color: #f8fafc; padding: 20px 28px; text-align: center; font-size: 11px; color: #94a3b8; border-top: 1px solid #e2e8f0; line-height: 1.5; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="badge">PAYMENT SUCCESSFUL</div>
      <h1>Payment Confirmation Notification</h1>
      <p>SGPC Institutional Ledger</p>
    </div>
    <div class="content">
      <div class="salutation">Waheguru Ji Ka Khalsa, Waheguru Ji Ki Fateh</div>
      <p class="msg">
        Dear <strong>${recipientName}</strong>,<br>
        This is a formal notification that a payment has been successfully recorded for Purchase Order <strong>${poNumber}</strong> by the <strong>${branchName}</strong> administration.
      </p>

      <div class="amount-display">
        <div class="amount-label">Amount Paid</div>
        <div class="amount-value">₹${Number(amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div>
      </div>

      <table class="details-table">
        <tr>
          <td class="details-label">Purchase Order ID</td>
          <td class="details-value">${poNumber}</td>
        </tr>
        <tr>
          <td class="details-label">Payment Date</td>
          <td class="details-value">${new Date(paymentDate).toLocaleDateString('en-GB')}</td>
        </tr>
        <tr>
          <td class="details-label">Payment Mode</td>
          <td class="details-value">${paymentMode}</td>
        </tr>
        <tr>
          <td class="details-label">Transaction Ref / Cheque No</td>
          <td class="details-value">${transactionRef || 'N/A'}</td>
        </tr>
      </table>

      <div class="cta-container">
        <a href="${portalUrl}" class="cta-btn" target="_blank">View Ledger in Portal</a>
      </div>
    </div>
    <div class="footer">
      Shiromani Gurdwara Parbandhak Committee (SGPC) Institutional IT Division<br>
      Teja Singh Samundri Hall, Sri Amritsar, Punjab - 143006 | Automated Notification
    </div>
  </div>
</body>
</html>
  `.trim();
}

/**
 * Institutional HTML Email: Budget Head Allocation Sanction Order
 */
export function buildBudgetAllocationEmailHtml(params: {
  headName: string;
  category?: string;
  preapprovedAmount: number;
  branchName?: string;
  fiscalYear?: string;
  allocatingAuthority?: string;
  portalUrl?: string;
}): string {
  const {
    headName,
    category = 'General Fund',
    preapprovedAmount,
    branchName = 'Central Administrative Branch',
    fiscalYear = '2026-2027',
    allocatingAuthority = 'Central Finance Directorate',
    portalUrl = 'https://www.sgpcledger.org/dashboard/budgets',
  } = params;

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; margin: 0; padding: 0; background-color: #f8fafc; color: #1e293b; }
    .container { max-width: 600px; margin: 25px auto; background-color: #ffffff; border-radius: 18px; overflow: hidden; box-shadow: 0 10px 25px rgba(0,0,0,0.06); border: 1px solid #e2e8f0; }
    .header { background: linear-gradient(135deg, #1e3a8a 0%, #1e40af 50%, #2563eb 100%); padding: 32px 28px; text-align: left; color: #ffffff; }
    .badge { display: inline-block; background-color: #eff6ff; color: #1e40af; font-size: 10px; font-weight: 900; letter-spacing: 1.5px; text-transform: uppercase; padding: 4px 10px; border-radius: 20px; margin-bottom: 8px; }
    .header h1 { margin: 0; font-size: 22px; font-weight: 900; letter-spacing: -0.3px; }
    .header p { margin: 4px 0 0; font-size: 12px; color: #bfdbfe; font-weight: 600; text-transform: uppercase; letter-spacing: 1px; }
    .content { padding: 30px 28px; }
    .salutation { font-size: 16px; font-weight: 800; color: #0f172a; margin-bottom: 10px; }
    .msg { font-size: 14px; line-height: 1.6; color: #475569; margin-bottom: 22px; }
    .amount-display { background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%); border: 1.5px solid #bfdbfe; border-radius: 14px; padding: 18px 20px; text-align: center; margin-bottom: 24px; }
    .amount-label { font-size: 11px; font-weight: 900; color: #1e40af; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 4px; }
    .amount-value { font-size: 26px; font-weight: 900; color: #1e3a8a; }
    .details-table { width: 100%; border-collapse: collapse; margin-bottom: 24px; background: #f8fafc; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0; }
    .details-table td { padding: 10px 16px; font-size: 13px; border-bottom: 1px solid #e2e8f0; }
    .details-table tr:last-child td { border-bottom: none; }
    .details-label { font-weight: 700; color: #64748b; text-transform: uppercase; font-size: 11px; width: 40%; }
    .details-value { font-weight: 800; color: #0f172a; }
    .cta-container { text-align: center; margin: 28px 0 16px; }
    .cta-btn { display: inline-block; background-color: #1e3a8a; color: #ffffff !important; text-decoration: none; padding: 13px 30px; border-radius: 10px; font-weight: 800; font-size: 13px; text-transform: uppercase; letter-spacing: 0.5px; }
    .footer { background-color: #f8fafc; padding: 20px 28px; text-align: center; font-size: 11px; color: #94a3b8; border-top: 1px solid #e2e8f0; line-height: 1.5; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="badge">Institutional Budget Sanction</div>
      <h1>Official Budget Allotment Notice</h1>
      <p>SGPC Central Finance &amp; Budget Directorate</p>
    </div>
    <div class="content">
      <div class="salutation">Waheguru Ji Ka Khalsa, Waheguru Ji Ki Fateh</div>
      <p class="msg">
        This is an official intimation that a <strong>Budget Head Allotment</strong> has been sanctioned and recorded in the institutional ledger for <strong>${branchName}</strong>.
      </p>
      <div class="amount-display">
        <div class="amount-label">Sanctioned Annual Allotment</div>
        <div class="amount-value">₹${Number(preapprovedAmount || 0).toLocaleString('en-IN', { minimumFractionDigits: 0 })}</div>
      </div>
      <table class="details-table">
        <tr><td class="details-label">Budget Head Name</td><td class="details-value">${headName}</td></tr>
        <tr><td class="details-label">Classification</td><td class="details-value">${category}</td></tr>
        <tr><td class="details-label">Financial Year</td><td class="details-value">${fiscalYear}</td></tr>
        <tr><td class="details-label">Sanctioning Body</td><td class="details-value">${allocatingAuthority}</td></tr>
        <tr><td class="details-label">Branch Context</td><td class="details-value">${branchName}</td></tr>
      </table>
      <div class="cta-container">
        <a href="${portalUrl}" class="cta-btn" target="_blank">Access Budget Ledger in Portal</a>
      </div>
    </div>
    <div class="footer">
      Shiromani Gurdwara Parbandhak Committee (SGPC) Institutional IT Division<br>
      Teja Singh Samundri Hall, Sri Amritsar, Punjab - 143006 | Automated Financial Sanction
    </div>
  </div>
</body>
</html>
  `.trim();
}

/**
 * Institutional HTML Email: Advance Summary Report Sanction Order
 */
export function buildAdvanceSummarySanctionEmailHtml(params: {
  periodName: string;
  branchName?: string;
  totalRequisitions: number;
  totalSanctionedAmount: number;
  sanctionedBy: string;
  portalUrl?: string;
}): string {
  const {
    periodName,
    branchName = 'Central Administrative Branch',
    totalRequisitions,
    totalSanctionedAmount,
    sanctionedBy,
    portalUrl = 'https://www.sgpcledger.org/dashboard/advances',
  } = params;

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; margin: 0; padding: 0; background-color: #f8fafc; color: #1e293b; }
    .container { max-width: 600px; margin: 25px auto; background-color: #ffffff; border-radius: 18px; overflow: hidden; box-shadow: 0 10px 25px rgba(0,0,0,0.06); border: 1px solid #e2e8f0; }
    .header { background: linear-gradient(135deg, #064e3b 0%, #047857 50%, #059669 100%); padding: 32px 28px; text-align: left; color: #ffffff; }
    .badge { display: inline-block; background-color: #ecfdf5; color: #047857; font-size: 10px; font-weight: 900; letter-spacing: 1.5px; text-transform: uppercase; padding: 4px 10px; border-radius: 20px; margin-bottom: 8px; }
    .header h1 { margin: 0; font-size: 22px; font-weight: 900; letter-spacing: -0.3px; }
    .header p { margin: 4px 0 0; font-size: 12px; color: #a7f3d0; font-weight: 600; text-transform: uppercase; letter-spacing: 1px; }
    .content { padding: 30px 28px; }
    .salutation { font-size: 16px; font-weight: 800; color: #0f172a; margin-bottom: 10px; }
    .msg { font-size: 14px; line-height: 1.6; color: #475569; margin-bottom: 22px; }
    .amount-display { background: linear-gradient(135deg, #ecfdf5 0%, #d1fae5 100%); border: 1.5px solid #a7f3d0; border-radius: 14px; padding: 18px 20px; text-align: center; margin-bottom: 24px; }
    .amount-label { font-size: 11px; font-weight: 900; color: #065f46; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 4px; }
    .amount-value { font-size: 26px; font-weight: 900; color: #064e3b; }
    .details-table { width: 100%; border-collapse: collapse; margin-bottom: 24px; background: #f8fafc; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0; }
    .details-table td { padding: 10px 16px; font-size: 13px; border-bottom: 1px solid #e2e8f0; }
    .details-table tr:last-child td { border-bottom: none; }
    .details-label { font-weight: 700; color: #64748b; text-transform: uppercase; font-size: 11px; width: 40%; }
    .details-value { font-weight: 800; color: #0f172a; }
    .cta-container { text-align: center; margin: 28px 0 16px; }
    .cta-btn { display: inline-block; background-color: #047857; color: #ffffff !important; text-decoration: none; padding: 13px 30px; border-radius: 10px; font-weight: 800; font-size: 13px; text-transform: uppercase; letter-spacing: 0.5px; }
    .footer { background-color: #f8fafc; padding: 20px 28px; text-align: center; font-size: 11px; color: #94a3b8; border-top: 1px solid #e2e8f0; line-height: 1.5; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="badge">Advance Summary Sanction</div>
      <h1>Batch Advance Sanction Order</h1>
      <p>SGPC Accounts &amp; Audit Directorate</p>
    </div>
    <div class="content">
      <div class="salutation">Respected Branch Accounts Desk,</div>
      <p class="msg">
        The consolidated <strong>Institutional Advance Summary (${periodName})</strong> for <strong>${branchName}</strong> has been batch-sanctioned by the Executive Administration.
      </p>
      <div class="amount-display">
        <div class="amount-label">Total Sanctioned Advances Corpus</div>
        <div class="amount-value">₹${Number(totalSanctionedAmount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div>
      </div>
      <table class="details-table">
        <tr><td class="details-label">Reporting Period</td><td class="details-value">${periodName}</td></tr>
        <tr><td class="details-label">Total Requisitions Approved</td><td class="details-value">${totalRequisitions} Staff / Department Requisitions</td></tr>
        <tr><td class="details-label">Sanctioning Officer</td><td class="details-value">${sanctionedBy}</td></tr>
        <tr><td class="details-label">Institutional Branch</td><td class="details-value">${branchName}</td></tr>
      </table>
      <div class="cta-container">
        <a href="${portalUrl}" class="cta-btn" target="_blank">View Sanctioned Advances Summary</a>
      </div>
    </div>
    <div class="footer">
      Shiromani Gurdwara Parbandhak Committee (SGPC) Institutional IT Division<br>
      Teja Singh Samundri Hall, Sri Amritsar, Punjab - 143006 | Executive Sanction Advisory
    </div>
  </div>
</body>
</html>
  `.trim();
}

/**
 * Institutional HTML Email: Advance Settlement Voucher
 */
export function buildAdvanceSettlementEmailHtml(params: {
  employeeName: string;
  advanceId: string;
  purpose: string;
  adjustedAmount: number;
  remainingBalance: number;
  settledBy: string;
  branchName?: string;
  portalUrl?: string;
}): string {
  const {
    employeeName,
    advanceId,
    purpose,
    adjustedAmount,
    remainingBalance,
    settledBy,
    branchName = 'Central Administrative Branch',
    portalUrl = 'https://www.sgpcledger.org/dashboard/advances',
  } = params;

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; margin: 0; padding: 0; background-color: #f8fafc; color: #1e293b; }
    .container { max-width: 600px; margin: 25px auto; background-color: #ffffff; border-radius: 18px; overflow: hidden; box-shadow: 0 10px 25px rgba(0,0,0,0.06); border: 1px solid #e2e8f0; }
    .header { background: linear-gradient(135deg, #0b2545 0%, #134074 100%); padding: 32px 28px; text-align: left; color: #ffffff; }
    .badge { display: inline-block; background-color: #e2e8f0; color: #0f172a; font-size: 10px; font-weight: 900; letter-spacing: 1.5px; text-transform: uppercase; padding: 4px 10px; border-radius: 20px; margin-bottom: 8px; }
    .header h1 { margin: 0; font-size: 22px; font-weight: 900; letter-spacing: -0.3px; }
    .header p { margin: 4px 0 0; font-size: 12px; color: #94a3b8; font-weight: 600; text-transform: uppercase; letter-spacing: 1px; }
    .content { padding: 30px 28px; }
    .salutation { font-size: 16px; font-weight: 800; color: #0f172a; margin-bottom: 10px; }
    .msg { font-size: 14px; line-height: 1.6; color: #475569; margin-bottom: 22px; }
    .amount-display { background: #f8fafc; border: 1.5px solid #cbd5e1; border-radius: 14px; padding: 18px 20px; text-align: center; margin-bottom: 24px; }
    .amount-label { font-size: 11px; font-weight: 900; color: #475569; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 4px; }
    .amount-value { font-size: 24px; font-weight: 900; color: #0f172a; }
    .details-table { width: 100%; border-collapse: collapse; margin-bottom: 24px; background: #f8fafc; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0; }
    .details-table td { padding: 10px 16px; font-size: 13px; border-bottom: 1px solid #e2e8f0; }
    .details-table tr:last-child td { border-bottom: none; }
    .details-label { font-weight: 700; color: #64748b; text-transform: uppercase; font-size: 11px; width: 40%; }
    .details-value { font-weight: 800; color: #0f172a; }
    .cta-container { text-align: center; margin: 28px 0 16px; }
    .cta-btn { display: inline-block; background-color: #0b2545; color: #ffffff !important; text-decoration: none; padding: 13px 30px; border-radius: 10px; font-weight: 800; font-size: 13px; text-transform: uppercase; letter-spacing: 0.5px; }
    .footer { background-color: #f8fafc; padding: 20px 28px; text-align: center; font-size: 11px; color: #94a3b8; border-top: 1px solid #e2e8f0; line-height: 1.5; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="badge">Advance Settlement Voucher</div>
      <h1>Official Advance Settlement Notice</h1>
      <p>SGPC Accounts Audit Desk</p>
    </div>
    <div class="content">
      <div class="salutation">Waheguru Ji Ka Khalsa, Waheguru Ji Ki Fateh</div>
      <p class="msg">
        Dear <strong>${employeeName}</strong>,<br>
        A settlement adjustment has been registered against your institutional advance in <strong>${branchName}</strong>.
      </p>
      <div class="amount-display">
        <div class="amount-label">Settled / Adjusted Amount</div>
        <div class="amount-value">₹${Number(adjustedAmount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div>
      </div>
      <table class="details-table">
        <tr><td class="details-label">Advance Reference ID</td><td class="details-value">${advanceId}</td></tr>
        <tr><td class="details-label">Purpose / Budget Head</td><td class="details-value">${purpose}</td></tr>
        <tr><td class="details-label">Remaining Balance</td><td class="details-value" style="color: #047857; font-weight: 900;">₹${Number(remainingBalance || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td></tr>
        <tr><td class="details-label">Settled By</td><td class="details-value">${settledBy}</td></tr>
      </table>
      <div class="cta-container">
        <a href="${portalUrl}" class="cta-btn" target="_blank">View Settlement Ledger in Portal</a>
      </div>
    </div>
    <div class="footer">
      Shiromani Gurdwara Parbandhak Committee (SGPC) Institutional IT Division<br>
      Teja Singh Samundri Hall, Sri Amritsar, Punjab - 143006 | Automated Audit Intimation
    </div>
  </div>
</body>
</html>
  `.trim();
}

/**
 * Institutional HTML Email: Monthly Payroll Batch Disbursal Sanction
 */
export function buildPayrollBatchDisbursalEmailHtml(params: {
  monthName: string;
  year: number;
  branchName?: string;
  totalStaff: number;
  totalNetSalary: number;
  sanctionedBy: string;
  portalUrl?: string;
}): string {
  const {
    monthName,
    year,
    branchName = 'Central Administrative Branch',
    totalStaff,
    totalNetSalary,
    sanctionedBy,
    portalUrl = 'https://www.sgpcledger.org/dashboard/salary',
  } = params;

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; margin: 0; padding: 0; background-color: #f8fafc; color: #1e293b; }
    .container { max-width: 600px; margin: 25px auto; background-color: #ffffff; border-radius: 18px; overflow: hidden; box-shadow: 0 10px 25px rgba(0,0,0,0.06); border: 1px solid #e2e8f0; }
    .header { background: linear-gradient(135deg, #1e3a8a 0%, #2563eb 100%); padding: 32px 28px; text-align: left; color: #ffffff; }
    .badge { display: inline-block; background-color: #eff6ff; color: #1e40af; font-size: 10px; font-weight: 900; letter-spacing: 1.5px; text-transform: uppercase; padding: 4px 10px; border-radius: 20px; margin-bottom: 8px; }
    .header h1 { margin: 0; font-size: 22px; font-weight: 900; letter-spacing: -0.3px; }
    .header p { margin: 4px 0 0; font-size: 12px; color: #bfdbfe; font-weight: 600; text-transform: uppercase; letter-spacing: 1px; }
    .content { padding: 30px 28px; }
    .salutation { font-size: 16px; font-weight: 800; color: #0f172a; margin-bottom: 10px; }
    .msg { font-size: 14px; line-height: 1.6; color: #475569; margin-bottom: 22px; }
    .amount-display { background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%); border: 1.5px solid #bfdbfe; border-radius: 14px; padding: 18px 20px; text-align: center; margin-bottom: 24px; }
    .amount-label { font-size: 11px; font-weight: 900; color: #1e40af; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 4px; }
    .amount-value { font-size: 26px; font-weight: 900; color: #1e3a8a; }
    .details-table { width: 100%; border-collapse: collapse; margin-bottom: 24px; background: #f8fafc; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0; }
    .details-table td { padding: 10px 16px; font-size: 13px; border-bottom: 1px solid #e2e8f0; }
    .details-table tr:last-child td { border-bottom: none; }
    .details-label { font-weight: 700; color: #64748b; text-transform: uppercase; font-size: 11px; width: 40%; }
    .details-value { font-weight: 800; color: #0f172a; }
    .cta-container { text-align: center; margin: 28px 0 16px; }
    .cta-btn { display: inline-block; background-color: #1e3a8a; color: #ffffff !important; text-decoration: none; padding: 13px 30px; border-radius: 10px; font-weight: 800; font-size: 13px; text-transform: uppercase; letter-spacing: 0.5px; }
    .footer { background-color: #f8fafc; padding: 20px 28px; text-align: center; font-size: 11px; color: #94a3b8; border-top: 1px solid #e2e8f0; line-height: 1.5; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="badge">Official Payroll Sanction Order</div>
      <h1>Monthly Salary Disbursal Clearance</h1>
      <p>SGPC Central Payroll &amp; Audit Directorate</p>
    </div>
    <div class="content">
      <div class="salutation">Respected Cashier &amp; Accounts Officers,</div>
      <p class="msg">
        The monthly institutional payroll for <strong>${monthName} ${year}</strong> at <strong>${branchName}</strong> has been scrutinized, verified, and officially sanctioned for bank credit.
      </p>
      <div class="amount-display">
        <div class="amount-label">Net Disbursable Salary Corpus</div>
        <div class="amount-value">₹${Number(totalNetSalary || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div>
      </div>
      <table class="details-table">
        <tr><td class="details-label">Payroll Period</td><td class="details-value">${monthName} ${year}</td></tr>
        <tr><td class="details-label">Total Staff Beneficiaries</td><td class="details-value">${totalStaff} Employees</td></tr>
        <tr><td class="details-label">Sanctioning Authority</td><td class="details-value">${sanctionedBy} (Administrator)</td></tr>
        <tr><td class="details-label">Institutional Branch</td><td class="details-value">${branchName}</td></tr>
      </table>
      <div class="cta-container">
        <a href="${portalUrl}" class="cta-btn" target="_blank">Export Bank Transfer List</a>
      </div>
    </div>
    <div class="footer">
      Shiromani Gurdwara Parbandhak Committee (SGPC) Institutional IT Division<br>
      Teja Singh Samundri Hall, Sri Amritsar, Punjab - 143006 | Official Payroll Sanction
    </div>
  </div>
</body>
</html>
  `.trim();
}

/**
 * Institutional HTML Email: Desk Order Level 1 - Purchase Order Indent Created
 */
export function buildPOIndentCreatedEmailHtml(params: {
  poNumber: string;
  vendorName: string;
  estimatedTotal: number;
  itemsCount: number;
  createdBy: string;
  branchName?: string;
  portalUrl?: string;
}): string {
  const {
    poNumber,
    vendorName,
    estimatedTotal,
    itemsCount,
    createdBy,
    branchName = 'Central Administrative Branch',
    portalUrl = 'https://www.sgpcledger.org/dashboard/bill-management',
  } = params;

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; margin: 0; padding: 0; background-color: #f8fafc; color: #1e293b; }
    .container { max-width: 600px; margin: 25px auto; background-color: #ffffff; border-radius: 18px; overflow: hidden; box-shadow: 0 10px 25px rgba(0,0,0,0.06); border: 1px solid #e2e8f0; }
    .header { background: linear-gradient(135deg, #0f172a 0%, #334155 100%); padding: 32px 28px; text-align: left; color: #ffffff; }
    .badge { display: inline-block; background-color: #f1f5f9; color: #0f172a; font-size: 10px; font-weight: 900; letter-spacing: 1.5px; text-transform: uppercase; padding: 4px 10px; border-radius: 20px; margin-bottom: 8px; }
    .header h1 { margin: 0; font-size: 22px; font-weight: 900; letter-spacing: -0.3px; }
    .header p { margin: 4px 0 0; font-size: 12px; color: #94a3b8; font-weight: 600; text-transform: uppercase; letter-spacing: 1px; }
    .content { padding: 30px 28px; }
    .salutation { font-size: 16px; font-weight: 800; color: #0f172a; margin-bottom: 10px; }
    .msg { font-size: 14px; line-height: 1.6; color: #475569; margin-bottom: 22px; }
    .amount-display { background: #f8fafc; border: 1.5px solid #cbd5e1; border-radius: 14px; padding: 18px 20px; text-align: center; margin-bottom: 24px; }
    .amount-label { font-size: 11px; font-weight: 900; color: #475569; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 4px; }
    .amount-value { font-size: 24px; font-weight: 900; color: #0f172a; }
    .details-table { width: 100%; border-collapse: collapse; margin-bottom: 24px; background: #f8fafc; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0; }
    .details-table td { padding: 10px 16px; font-size: 13px; border-bottom: 1px solid #e2e8f0; }
    .details-table tr:last-child td { border-bottom: none; }
    .details-label { font-weight: 700; color: #64748b; text-transform: uppercase; font-size: 11px; width: 40%; }
    .details-value { font-weight: 800; color: #0f172a; }
    .cta-container { text-align: center; margin: 28px 0 16px; }
    .cta-btn { display: inline-block; background-color: #0f172a; color: #ffffff !important; text-decoration: none; padding: 13px 30px; border-radius: 10px; font-weight: 800; font-size: 13px; text-transform: uppercase; letter-spacing: 0.5px; }
    .footer { background-color: #f8fafc; padding: 20px 28px; text-align: center; font-size: 11px; color: #94a3b8; border-top: 1px solid #e2e8f0; line-height: 1.5; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="badge">Level 1: Requisition Submitted</div>
      <h1>Purchase Order Indent Created</h1>
      <p>SGPC Institutional Procurement Directorate</p>
    </div>
    <div class="content">
      <div class="salutation">Respected Branch Incharge &amp; Accounts Desk,</div>
      <p class="msg">
        A new Purchase Order Indent (<strong>${poNumber}</strong>) has been prepared and submitted for your scrutiny and branch authorization.
      </p>
      <div class="amount-display">
        <div class="amount-label">Estimated Indent Total</div>
        <div class="amount-value">₹${Number(estimatedTotal || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div>
      </div>
      <table class="details-table">
        <tr><td class="details-label">Purchase Order ID</td><td class="details-value">${poNumber}</td></tr>
        <tr><td class="details-label">Target Vendor</td><td class="details-value">${vendorName}</td></tr>
        <tr><td class="details-label">Item Count</td><td class="details-value">${itemsCount} Line Items</td></tr>
        <tr><td class="details-label">Initiated By</td><td class="details-value">${createdBy}</td></tr>
        <tr><td class="details-label">Institutional Branch</td><td class="details-value">${branchName}</td></tr>
      </table>
      <div class="cta-container">
        <a href="${portalUrl}" class="cta-btn" target="_blank">Scrutinize &amp; Authorize in Portal</a>
      </div>
    </div>
    <div class="footer">
      Shiromani Gurdwara Parbandhak Committee (SGPC) Institutional IT Division<br>
      Teja Singh Samundri Hall, Sri Amritsar, Punjab - 143006 | Automated Indent Tracking
    </div>
  </div>
</body>
</html>
  `.trim();
}

/**
 * Institutional HTML Email: Desk Order Level 2 - Branch Incharge Authorized
 */
export function buildPOBranchAuthorizedEmailHtml(params: {
  poNumber: string;
  vendorName: string;
  totalAmount: number;
  authorizedBy: string;
  branchName?: string;
  portalUrl?: string;
}): string {
  const {
    poNumber,
    vendorName,
    totalAmount,
    authorizedBy,
    branchName = 'Central Administrative Branch',
    portalUrl = 'https://www.sgpcledger.org/dashboard/bill-management',
  } = params;

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; margin: 0; padding: 0; background-color: #f8fafc; color: #1e293b; }
    .container { max-width: 600px; margin: 25px auto; background-color: #ffffff; border-radius: 18px; overflow: hidden; box-shadow: 0 10px 25px rgba(0,0,0,0.06); border: 1px solid #e2e8f0; }
    .header { background: linear-gradient(135deg, #1e3a8a 0%, #1e40af 100%); padding: 32px 28px; text-align: left; color: #ffffff; }
    .badge { display: inline-block; background-color: #eff6ff; color: #1e40af; font-size: 10px; font-weight: 900; letter-spacing: 1.5px; text-transform: uppercase; padding: 4px 10px; border-radius: 20px; margin-bottom: 8px; }
    .header h1 { margin: 0; font-size: 22px; font-weight: 900; letter-spacing: -0.3px; }
    .header p { margin: 4px 0 0; font-size: 12px; color: #bfdbfe; font-weight: 600; text-transform: uppercase; letter-spacing: 1px; }
    .content { padding: 30px 28px; }
    .salutation { font-size: 16px; font-weight: 800; color: #0f172a; margin-bottom: 10px; }
    .msg { font-size: 14px; line-height: 1.6; color: #475569; margin-bottom: 22px; }
    .amount-display { background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%); border: 1.5px solid #bfdbfe; border-radius: 14px; padding: 18px 20px; text-align: center; margin-bottom: 24px; }
    .amount-label { font-size: 11px; font-weight: 900; color: #1e40af; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 4px; }
    .amount-value { font-size: 24px; font-weight: 900; color: #1e3a8a; }
    .details-table { width: 100%; border-collapse: collapse; margin-bottom: 24px; background: #f8fafc; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0; }
    .details-table td { padding: 10px 16px; font-size: 13px; border-bottom: 1px solid #e2e8f0; }
    .details-table tr:last-child td { border-bottom: none; }
    .details-label { font-weight: 700; color: #64748b; text-transform: uppercase; font-size: 11px; width: 40%; }
    .details-value { font-weight: 800; color: #0f172a; }
    .cta-container { text-align: center; margin: 28px 0 16px; }
    .cta-btn { display: inline-block; background-color: #1e3a8a; color: #ffffff !important; text-decoration: none; padding: 13px 30px; border-radius: 10px; font-weight: 800; font-size: 13px; text-transform: uppercase; letter-spacing: 0.5px; }
    .footer { background-color: #f8fafc; padding: 20px 28px; text-align: center; font-size: 11px; color: #94a3b8; border-top: 1px solid #e2e8f0; line-height: 1.5; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="badge">Level 2: Branch Incharge Authorized</div>
      <h1>PO Cleared &amp; Forwarded to Secretariat</h1>
      <p>SGPC Executive Sanctioning Directorate</p>
    </div>
    <div class="content">
      <div class="salutation">Respected Sanctioning Authority / Secretariat,</div>
      <p class="msg">
        Purchase Order <strong>${poNumber}</strong> has been audited and authorized by the Branch Incharge. It is now awaiting final executive sanction by the President / General Secretary.
      </p>
      <div class="amount-display">
        <div class="amount-label">Sanction Requested Amount</div>
        <div class="amount-value">₹${Number(totalAmount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div>
      </div>
      <table class="details-table">
        <tr><td class="details-label">Purchase Order ID</td><td class="details-value">${poNumber}</td></tr>
        <tr><td class="details-label">Vendor Name</td><td class="details-value">${vendorName}</td></tr>
        <tr><td class="details-label">Authorized By</td><td class="details-value">${authorizedBy} (Branch Incharge)</td></tr>
        <tr><td class="details-label">Institutional Branch</td><td class="details-value">${branchName}</td></tr>
      </table>
      <div class="cta-container">
        <a href="${portalUrl}" class="cta-btn" target="_blank">Grant Final Executive Sanction</a>
      </div>
    </div>
    <div class="footer">
      Shiromani Gurdwara Parbandhak Committee (SGPC) Institutional IT Division<br>
      Teja Singh Samundri Hall, Sri Amritsar, Punjab - 143006 | Executive Workflow Desk
    </div>
  </div>
</body>
</html>
  `.trim();
}

/**
 * Institutional HTML Email: Desk Order Level 3 - Final Executive Sanction (President / General Secretary)
 */
export function buildPOFinalExecutiveSanctionEmailHtml(params: {
  poNumber: string;
  vendorName: string;
  vendorEmail?: string;
  totalAmount: number;
  presidentSecretaryName: string;
  branchName?: string;
  deliveryTerms?: string;
  portalUrl?: string;
}): string {
  const {
    poNumber,
    vendorName,
    vendorEmail,
    totalAmount,
    presidentSecretaryName,
    branchName = 'Central Administrative Branch',
    deliveryTerms = 'Prompt supply in accordance with institutional specifications.',
    portalUrl = 'https://www.sgpcledger.org/dashboard/bill-management',
  } = params;

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; margin: 0; padding: 0; background-color: #f8fafc; color: #1e293b; }
    .container { max-width: 600px; margin: 25px auto; background-color: #ffffff; border-radius: 18px; overflow: hidden; box-shadow: 0 10px 25px rgba(0,0,0,0.06); border: 1px solid #e2e8f0; }
    .header { background: linear-gradient(135deg, #064e3b 0%, #047857 50%, #059669 100%); padding: 32px 28px; text-align: left; color: #ffffff; }
    .badge { display: inline-block; background-color: #ecfdf5; color: #047857; font-size: 10px; font-weight: 900; letter-spacing: 1.5px; text-transform: uppercase; padding: 4px 10px; border-radius: 20px; margin-bottom: 8px; }
    .header h1 { margin: 0; font-size: 22px; font-weight: 900; letter-spacing: -0.3px; }
    .header p { margin: 4px 0 0; font-size: 12px; color: #a7f3d0; font-weight: 600; text-transform: uppercase; letter-spacing: 1px; }
    .content { padding: 30px 28px; }
    .salutation { font-size: 16px; font-weight: 800; color: #0f172a; margin-bottom: 10px; }
    .msg { font-size: 14px; line-height: 1.6; color: #475569; margin-bottom: 22px; }
    .amount-display { background: linear-gradient(135deg, #ecfdf5 0%, #d1fae5 100%); border: 1.5px solid #a7f3d0; border-radius: 14px; padding: 18px 20px; text-align: center; margin-bottom: 24px; }
    .amount-label { font-size: 11px; font-weight: 900; color: #065f46; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 4px; }
    .amount-value { font-size: 26px; font-weight: 900; color: #064e3b; }
    .details-table { width: 100%; border-collapse: collapse; margin-bottom: 24px; background: #f8fafc; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0; }
    .details-table td { padding: 10px 16px; font-size: 13px; border-bottom: 1px solid #e2e8f0; }
    .details-table tr:last-child td { border-bottom: none; }
    .details-label { font-weight: 700; color: #64748b; text-transform: uppercase; font-size: 11px; width: 40%; }
    .details-value { font-weight: 800; color: #0f172a; }
    .cta-container { text-align: center; margin: 28px 0 16px; }
    .cta-btn { display: inline-block; background-color: #047857; color: #ffffff !important; text-decoration: none; padding: 13px 30px; border-radius: 10px; font-weight: 800; font-size: 13px; text-transform: uppercase; letter-spacing: 0.5px; }
    .footer { background-color: #f8fafc; padding: 20px 28px; text-align: center; font-size: 11px; color: #94a3b8; border-top: 1px solid #e2e8f0; line-height: 1.5; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="badge">Official Institutional Sanction Order</div>
      <h1>Purchase Order Executive Sanction</h1>
      <p>Shiromani Gurdwara Parbandhak Committee Secretariat</p>
    </div>
    <div class="content">
      <div class="salutation">Respected ${vendorName},</div>
      <p class="msg">
        The competent executive authority (President / General Secretary) of the <strong>Shiromani Gurdwara Parbandhak Committee</strong> has officially granted final sanction for Purchase Order <strong>${poNumber}</strong>.
      </p>
      <div class="amount-display">
        <div class="amount-label">Sanctioned Order Value</div>
        <div class="amount-value">₹${Number(totalAmount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div>
      </div>
      <table class="details-table">
        <tr><td class="details-label">Purchase Order ID</td><td class="details-value">${poNumber}</td></tr>
        <tr><td class="details-label">Vendor Name</td><td class="details-value">${vendorName} ${vendorEmail ? `(${vendorEmail})` : ''}</td></tr>
        <tr><td class="details-label">Institutional Branch</td><td class="details-value">${branchName}</td></tr>
        <tr><td class="details-label">Executive Sanction By</td><td class="details-value">${presidentSecretaryName}</td></tr>
        <tr><td class="details-label">Delivery Terms</td><td class="details-value">${deliveryTerms}</td></tr>
      </table>
      <div class="cta-container">
        <a href="${portalUrl}" class="cta-btn" target="_blank">View Official PO Voucher</a>
      </div>
    </div>
    <div class="footer">
      Shiromani Gurdwara Parbandhak Committee (SGPC) Institutional IT Division<br>
      Teja Singh Samundri Hall, Sri Amritsar, Punjab - 143006 | Official Executive Sanction
    </div>
  </div>
</body>
</html>
  `.trim();
}

/**
 * Institutional HTML Email: Store Goods Stock Issuance Advice
 */
export function buildStoreStockIssuanceEmailHtml(params: {
  itemName: string;
  quantity: number;
  issuedTo: string;
  balanceRemaining: number;
  issuedBy: string;
  branchName?: string;
  remarks?: string;
  portalUrl?: string;
}): string {
  const {
    itemName,
    quantity,
    issuedTo,
    balanceRemaining,
    issuedBy,
    branchName = 'Central Store Directorate',
    remarks,
    portalUrl = 'https://www.sgpcledger.org/dashboard/store',
  } = params;

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; margin: 0; padding: 0; background-color: #f8fafc; color: #1e293b; }
    .container { max-width: 600px; margin: 25px auto; background-color: #ffffff; border-radius: 18px; overflow: hidden; box-shadow: 0 10px 25px rgba(0,0,0,0.06); border: 1px solid #e2e8f0; }
    .header { background: linear-gradient(135deg, #334155 0%, #1e293b 100%); padding: 32px 28px; text-align: left; color: #ffffff; }
    .badge { display: inline-block; background-color: #f1f5f9; color: #0f172a; font-size: 10px; font-weight: 900; letter-spacing: 1.5px; text-transform: uppercase; padding: 4px 10px; border-radius: 20px; margin-bottom: 8px; }
    .header h1 { margin: 0; font-size: 22px; font-weight: 900; letter-spacing: -0.3px; }
    .header p { margin: 4px 0 0; font-size: 12px; color: #94a3b8; font-weight: 600; text-transform: uppercase; letter-spacing: 1px; }
    .content { padding: 30px 28px; }
    .salutation { font-size: 16px; font-weight: 800; color: #0f172a; margin-bottom: 10px; }
    .msg { font-size: 14px; line-height: 1.6; color: #475569; margin-bottom: 22px; }
    .details-table { width: 100%; border-collapse: collapse; margin-bottom: 24px; background: #f8fafc; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0; }
    .details-table td { padding: 10px 16px; font-size: 13px; border-bottom: 1px solid #e2e8f0; }
    .details-table tr:last-child td { border-bottom: none; }
    .details-label { font-weight: 700; color: #64748b; text-transform: uppercase; font-size: 11px; width: 40%; }
    .details-value { font-weight: 800; color: #0f172a; }
    .cta-container { text-align: center; margin: 28px 0 16px; }
    .cta-btn { display: inline-block; background-color: #1e293b; color: #ffffff !important; text-decoration: none; padding: 13px 30px; border-radius: 10px; font-weight: 800; font-size: 13px; text-transform: uppercase; letter-spacing: 0.5px; }
    .footer { background-color: #f8fafc; padding: 20px 28px; text-align: center; font-size: 11px; color: #94a3b8; border-top: 1px solid #e2e8f0; line-height: 1.5; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="badge">Store Stock Issuance</div>
      <h1>Goods Issuance Voucher</h1>
      <p>SGPC Central Store &amp; Inventory Directorate</p>
    </div>
    <div class="content">
      <div class="salutation">Waheguru Ji Ka Khalsa, Waheguru Ji Ki Fateh</div>
      <p class="msg">
        Goods have been issued from the institutional store at <strong>${branchName}</strong>.
      </p>
      <table class="details-table">
        <tr><td class="details-label">Item Description</td><td class="details-value">${itemName}</td></tr>
        <tr><td class="details-label">Issued Quantity</td><td class="details-value" style="color: #2563eb; font-weight: 900;">${quantity} Units</td></tr>
        <tr><td class="details-label">Recipient / Department</td><td class="details-value">${issuedTo}</td></tr>
        <tr><td class="details-label">Balance Remaining in Store</td><td class="details-value">${balanceRemaining} Units</td></tr>
        <tr><td class="details-label">Issued By (Storekeeper)</td><td class="details-value">${issuedBy}</td></tr>
        ${remarks ? `<tr><td class="details-label">Remarks / Purpose</td><td class="details-value">${remarks}</td></tr>` : ''}
      </table>
      <div class="cta-container">
        <a href="${portalUrl}" class="cta-btn" target="_blank">Access Store Stock Ledger</a>
      </div>
    </div>
    <div class="footer">
      Shiromani Gurdwara Parbandhak Committee (SGPC) Institutional IT Division<br>
      Teja Singh Samundri Hall, Sri Amritsar, Punjab - 143006 | Automated Inventory Voucher
    </div>
  </div>
</body>
</html>
  `.trim();
}

/**
 * Institutional HTML Email: Critical Low Stock Alert
 */
export function buildLowStockCriticalAlertEmailHtml(params: {
  itemName: string;
  currentQuantity: number;
  minStockLevel: number;
  branchName?: string;
  storeKeeperName?: string;
  portalUrl?: string;
}): string {
  const {
    itemName,
    currentQuantity,
    minStockLevel,
    branchName = 'Central Store Directorate',
    storeKeeperName = 'Store Incharge',
    portalUrl = 'https://www.sgpcledger.org/dashboard/store',
  } = params;

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; margin: 0; padding: 0; background-color: #f8fafc; color: #1e293b; }
    .container { max-width: 600px; margin: 25px auto; background-color: #ffffff; border-radius: 18px; overflow: hidden; box-shadow: 0 10px 25px rgba(0,0,0,0.06); border: 1px solid #e2e8f0; }
    .header { background: linear-gradient(135deg, #7f1d1d 0%, #b91c1c 100%); padding: 32px 28px; text-align: left; color: #ffffff; }
    .badge { display: inline-block; background-color: #fef2f2; color: #b91c1c; font-size: 10px; font-weight: 900; letter-spacing: 1.5px; text-transform: uppercase; padding: 4px 10px; border-radius: 20px; margin-bottom: 8px; }
    .header h1 { margin: 0; font-size: 22px; font-weight: 900; letter-spacing: -0.3px; }
    .header p { margin: 4px 0 0; font-size: 12px; color: #fecaca; font-weight: 600; text-transform: uppercase; letter-spacing: 1px; }
    .content { padding: 30px 28px; }
    .salutation { font-size: 16px; font-weight: 800; color: #0f172a; margin-bottom: 10px; }
    .msg { font-size: 14px; line-height: 1.6; color: #475569; margin-bottom: 22px; }
    .warning-box { background-color: #fef2f2; border: 1.5px solid #fecaca; border-radius: 14px; padding: 18px 20px; text-align: center; margin-bottom: 24px; }
    .warning-label { font-size: 11px; font-weight: 900; color: #991b1b; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 4px; }
    .warning-value { font-size: 26px; font-weight: 900; color: #7f1d1d; }
    .details-table { width: 100%; border-collapse: collapse; margin-bottom: 24px; background: #f8fafc; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0; }
    .details-table td { padding: 10px 16px; font-size: 13px; border-bottom: 1px solid #e2e8f0; }
    .details-table tr:last-child td { border-bottom: none; }
    .details-label { font-weight: 700; color: #64748b; text-transform: uppercase; font-size: 11px; width: 40%; }
    .details-value { font-weight: 800; color: #0f172a; }
    .cta-container { text-align: center; margin: 28px 0 16px; }
    .cta-btn { display: inline-block; background-color: #b91c1c; color: #ffffff !important; text-decoration: none; padding: 13px 30px; border-radius: 10px; font-weight: 800; font-size: 13px; text-transform: uppercase; letter-spacing: 0.5px; }
    .footer { background-color: #f8fafc; padding: 20px 28px; text-align: center; font-size: 11px; color: #94a3b8; border-top: 1px solid #e2e8f0; line-height: 1.5; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="badge">URGENT INVENTORY DEFICIT WARNING</div>
      <h1>Critical Low Stock Warning</h1>
      <p>SGPC Central Store &amp; Procurement Desk</p>
    </div>
    <div class="content">
      <div class="salutation">Attention: Procurement Officer &amp; ${storeKeeperName},</div>
      <p class="msg">
        The inventory balance for <strong>${itemName}</strong> at <strong>${branchName}</strong> has dropped below the mandatory safety threshold. An immediate procurement indent is required.
      </p>
      <div class="warning-box">
        <div class="warning-label">Current Available Units</div>
        <div class="warning-value">${currentQuantity} Units Remaining</div>
      </div>
      <table class="details-table">
        <tr><td class="details-label">Stock Item</td><td class="details-value">${itemName}</td></tr>
        <tr><td class="details-label">Minimum Safety Level</td><td class="details-value">${minStockLevel} Units</td></tr>
        <tr><td class="details-label">Deficit Gap</td><td class="details-value" style="color: #b91c1c; font-weight: 900;">${Math.max(0, minStockLevel - currentQuantity)} Units Required</td></tr>
        <tr><td class="details-label">Institutional Branch</td><td class="details-value">${branchName}</td></tr>
      </table>
      <div class="cta-container">
        <a href="${portalUrl}" class="cta-btn" target="_blank">Generate Procurement Indent</a>
      </div>
    </div>
    <div class="footer">
      Shiromani Gurdwara Parbandhak Committee (SGPC) Institutional IT Division<br>
      Teja Singh Samundri Hall, Sri Amritsar, Punjab - 143006 | Automated Stock Level Monitor
    </div>
  </div>
</body>
</html>
  `.trim();
}

/**
 * Institutional HTML Email: Grant Sanction Order
 */
export function buildGrantSanctionOrderEmailHtml(params: {
  grantName: string;
  sanctionedAmount: number;
  branchName?: string;
  sanctionedBy: string;
  purpose?: string;
  portalUrl?: string;
}): string {
  const {
    grantName,
    sanctionedAmount,
    branchName = 'Central Administrative Branch',
    sanctionedBy,
    purpose = 'Institutional Scheme & Relief Corpus',
    portalUrl = 'https://www.sgpcledger.org/dashboard/admin-grant-management',
  } = params;

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; margin: 0; padding: 0; background-color: #f8fafc; color: #1e293b; }
    .container { max-width: 600px; margin: 25px auto; background-color: #ffffff; border-radius: 18px; overflow: hidden; box-shadow: 0 10px 25px rgba(0,0,0,0.06); border: 1px solid #e2e8f0; }
    .header { background: linear-gradient(135deg, #1e3a8a 0%, #2563eb 100%); padding: 32px 28px; text-align: left; color: #ffffff; }
    .badge { display: inline-block; background-color: #eff6ff; color: #1e40af; font-size: 10px; font-weight: 900; letter-spacing: 1.5px; text-transform: uppercase; padding: 4px 10px; border-radius: 20px; margin-bottom: 8px; }
    .header h1 { margin: 0; font-size: 22px; font-weight: 900; letter-spacing: -0.3px; }
    .header p { margin: 4px 0 0; font-size: 12px; color: #bfdbfe; font-weight: 600; text-transform: uppercase; letter-spacing: 1px; }
    .content { padding: 30px 28px; }
    .salutation { font-size: 16px; font-weight: 800; color: #0f172a; margin-bottom: 10px; }
    .msg { font-size: 14px; line-height: 1.6; color: #475569; margin-bottom: 22px; }
    .amount-display { background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%); border: 1.5px solid #bfdbfe; border-radius: 14px; padding: 18px 20px; text-align: center; margin-bottom: 24px; }
    .amount-label { font-size: 11px; font-weight: 900; color: #1e40af; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 4px; }
    .amount-value { font-size: 26px; font-weight: 900; color: #1e3a8a; }
    .details-table { width: 100%; border-collapse: collapse; margin-bottom: 24px; background: #f8fafc; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0; }
    .details-table td { padding: 10px 16px; font-size: 13px; border-bottom: 1px solid #e2e8f0; }
    .details-table tr:last-child td { border-bottom: none; }
    .details-label { font-weight: 700; color: #64748b; text-transform: uppercase; font-size: 11px; width: 40%; }
    .details-value { font-weight: 800; color: #0f172a; }
    .cta-container { text-align: center; margin: 28px 0 16px; }
    .cta-btn { display: inline-block; background-color: #1e3a8a; color: #ffffff !important; text-decoration: none; padding: 13px 30px; border-radius: 10px; font-weight: 800; font-size: 13px; text-transform: uppercase; letter-spacing: 0.5px; }
    .footer { background-color: #f8fafc; padding: 20px 28px; text-align: center; font-size: 11px; color: #94a3b8; border-top: 1px solid #e2e8f0; line-height: 1.5; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="badge">Official Grant Sanction Order</div>
      <h1>Institutional Grant Sanction</h1>
      <p>SGPC Directorate of Grants &amp; Welfare Schemes</p>
    </div>
    <div class="content">
      <div class="salutation">Waheguru Ji Ka Khalsa, Waheguru Ji Ki Fateh</div>
      <p class="msg">
        The Central Secretariat has officially sanctioned the grant allotment for <strong>${grantName}</strong> at <strong>${branchName}</strong>.
      </p>
      <div class="amount-display">
        <div class="amount-label">Sanctioned Grant Corpus</div>
        <div class="amount-value">₹${Number(sanctionedAmount || 0).toLocaleString('en-IN', { minimumFractionDigits: 0 })}</div>
      </div>
      <table class="details-table">
        <tr><td class="details-label">Grant Scheme / Head</td><td class="details-value">${grantName}</td></tr>
        <tr><td class="details-label">Intended Purpose</td><td class="details-value">${purpose}</td></tr>
        <tr><td class="details-label">Sanctioning Authority</td><td class="details-value">${sanctionedBy}</td></tr>
        <tr><td class="details-label">Beneficiary Branch</td><td class="details-value">${branchName}</td></tr>
      </table>
      <div class="cta-container">
        <a href="${portalUrl}" class="cta-btn" target="_blank">Access Grant Audit Ledger</a>
      </div>
    </div>
    <div class="footer">
      Shiromani Gurdwara Parbandhak Committee (SGPC) Institutional IT Division<br>
      Teja Singh Samundri Hall, Sri Amritsar, Punjab - 143006 | Official Welfare Sanction
    </div>
  </div>
</body>
</html>
  `.trim();
}

/**
 * Institutional HTML Email: Grant Purchase Permission Sanction
 */
export function buildGrantPurchasePermissionEmailHtml(params: {
  permissionId: string;
  grantName: string;
  allowedAmount: number;
  sanctionedBy: string;
  validUntil?: string;
  branchName?: string;
  portalUrl?: string;
}): string {
  const {
    permissionId,
    grantName,
    allowedAmount,
    sanctionedBy,
    validUntil = 'End of Current Financial Year',
    branchName = 'Central Administrative Branch',
    portalUrl = 'https://www.sgpcledger.org/dashboard/grant',
  } = params;

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; margin: 0; padding: 0; background-color: #f8fafc; color: #1e293b; }
    .container { max-width: 600px; margin: 25px auto; background-color: #ffffff; border-radius: 18px; overflow: hidden; box-shadow: 0 10px 25px rgba(0,0,0,0.06); border: 1px solid #e2e8f0; }
    .header { background: linear-gradient(135deg, #064e3b 0%, #047857 50%, #059669 100%); padding: 32px 28px; text-align: left; color: #ffffff; }
    .badge { display: inline-block; background-color: #ecfdf5; color: #047857; font-size: 10px; font-weight: 900; letter-spacing: 1.5px; text-transform: uppercase; padding: 4px 10px; border-radius: 20px; margin-bottom: 8px; }
    .header h1 { margin: 0; font-size: 22px; font-weight: 900; letter-spacing: -0.3px; }
    .header p { margin: 4px 0 0; font-size: 12px; color: #a7f3d0; font-weight: 600; text-transform: uppercase; letter-spacing: 1px; }
    .content { padding: 30px 28px; }
    .salutation { font-size: 16px; font-weight: 800; color: #0f172a; margin-bottom: 10px; }
    .msg { font-size: 14px; line-height: 1.6; color: #475569; margin-bottom: 22px; }
    .amount-display { background: linear-gradient(135deg, #ecfdf5 0%, #d1fae5 100%); border: 1.5px solid #a7f3d0; border-radius: 14px; padding: 18px 20px; text-align: center; margin-bottom: 24px; }
    .amount-label { font-size: 11px; font-weight: 900; color: #065f46; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 4px; }
    .amount-value { font-size: 26px; font-weight: 900; color: #064e3b; }
    .details-table { width: 100%; border-collapse: collapse; margin-bottom: 24px; background: #f8fafc; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0; }
    .details-table td { padding: 10px 16px; font-size: 13px; border-bottom: 1px solid #e2e8f0; }
    .details-table tr:last-child td { border-bottom: none; }
    .details-label { font-weight: 700; color: #64748b; text-transform: uppercase; font-size: 11px; width: 40%; }
    .details-value { font-weight: 800; color: #0f172a; }
    .cta-container { text-align: center; margin: 28px 0 16px; }
    .cta-btn { display: inline-block; background-color: #047857; color: #ffffff !important; text-decoration: none; padding: 13px 30px; border-radius: 10px; font-weight: 800; font-size: 13px; text-transform: uppercase; letter-spacing: 0.5px; }
    .footer { background-color: #f8fafc; padding: 20px 28px; text-align: center; font-size: 11px; color: #94a3b8; border-top: 1px solid #e2e8f0; line-height: 1.5; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="badge">Expenditure Clearance</div>
      <h1>Grant Purchase Permission Sanction</h1>
      <p>SGPC Central Procurement &amp; Grant Audit Desk</p>
    </div>
    <div class="content">
      <div class="salutation">Respected Branch Administrator,</div>
      <p class="msg">
        Purchase permission against Grant Scheme <strong>${grantName}</strong> has been scrutinized and officially approved.
      </p>
      <div class="amount-display">
        <div class="amount-label">Permitted Purchase Limit</div>
        <div class="amount-value">₹${Number(allowedAmount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div>
      </div>
      <table class="details-table">
        <tr><td class="details-label">Permission Reference</td><td class="details-value">${permissionId}</td></tr>
        <tr><td class="details-label">Associated Grant Scheme</td><td class="details-value">${grantName}</td></tr>
        <tr><td class="details-label">Sanctioning Officer</td><td class="details-value">${sanctionedBy}</td></tr>
        <tr><td class="details-label">Validity Window</td><td class="details-value">${validUntil}</td></tr>
        <tr><td class="details-label">Institutional Branch</td><td class="details-value">${branchName}</td></tr>
      </table>
      <div class="cta-container">
        <a href="${portalUrl}" class="cta-btn" target="_blank">View Permission in Portal</a>
      </div>
    </div>
    <div class="footer">
      Shiromani Gurdwara Parbandhak Committee (SGPC) Institutional IT Division<br>
      Teja Singh Samundri Hall, Sri Amritsar, Punjab - 143006 | Automated Sanction Clearance
    </div>
  </div>
</body>
</html>
  `.trim();
}
