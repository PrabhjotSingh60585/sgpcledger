/**
 * SGPC Ledger - Gmail API Integration
 * Token Encryption & Cryptographic Utilities
 *
 * Implements AES-256-GCM authenticated encryption for Google OAuth refresh tokens.
 * Complies with Google Limited Use and security standards: OAuth secrets and refresh
 * tokens are never stored in plaintext and never leaked to frontend code.
 */

import * as crypto from 'crypto';
import { getEnvValue } from '../runtime-credentials';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12; // Standard for AES-GCM
const AUTH_TAG_LENGTH = 16;

function getOAuthClientSecret(): string | undefined {
  const candidates = [
    getEnvValue('GMAIL_CLIENT_SECRET'),
    getEnvValue('GOOGLE_CLIENT_SECRET'),
    process.env.GMAIL_CLIENT_SECRET,
    process.env.GOOGLE_CLIENT_SECRET,
  ];
  return candidates.map(value => String(value || '').trim()).find(value => value.length >= 16);
}

function deriveGmailKey(secret: string, purpose: string): Buffer {
  return Buffer.from(crypto.hkdfSync(
    'sha256',
    Buffer.from(secret, 'utf8'),
    Buffer.from('sgpc-ledger-gmail-v1', 'utf8'),
    Buffer.from(purpose, 'utf8'),
    32,
  ));
}

/** State and token keys use separate HKDF contexts when dedicated secrets are absent. */
export function getGmailOAuthStateSigningKey(): Buffer | null {
  const dedicated = String(getEnvValue('GMAIL_OAUTH_STATE_SECRET') || process.env.GMAIL_OAUTH_STATE_SECRET || '').trim();
  if (dedicated.length >= 32) return Buffer.from(dedicated, 'utf8');
  const shared = String(getEnvValue('NEXTAUTH_SECRET') || process.env.NEXTAUTH_SECRET || '').trim();
  if (shared.length >= 32) return deriveGmailKey(shared, 'oauth-state-signing');
  const clientSecret = getOAuthClientSecret();
  return clientSecret ? deriveGmailKey(clientSecret, 'oauth-state-signing') : null;
}

/**
 * Derives a stable 32-byte encryption key. A dedicated Gmail key takes priority;
 * otherwise derive a purpose-specific key from the server-only OAuth client secret.
 */
function getEncryptionKey(): Buffer {
  const dedicated = String(getEnvValue('GMAIL_TOKEN_ENCRYPTION_KEY') || process.env.GMAIL_TOKEN_ENCRYPTION_KEY || '').trim();
  if (dedicated.length >= 32) return crypto.createHash('sha256').update(dedicated).digest();
  const shared = String(getEnvValue('NEXTAUTH_SECRET') || process.env.NEXTAUTH_SECRET || '').trim();
  if (shared.length >= 32) return deriveGmailKey(shared, 'token-encryption');
  const clientSecret = getOAuthClientSecret();
  if (clientSecret) return deriveGmailKey(clientSecret, 'token-encryption');
  throw new Error('Configure GMAIL_TOKEN_ENCRYPTION_KEY, NEXTAUTH_SECRET, or a valid Google OAuth client secret before storing Gmail tokens.');
}

export function hasGmailTokenEncryptionKey(): boolean {
  try {
    getEncryptionKey();
    return true;
  } catch {
    return false;
  }
}

export interface EncryptedPayload {
  iv: string; // Hex
  data: string; // Hex
  tag: string; // Hex
}

/**
 * Encrypts a plaintext string (e.g. Google OAuth refresh token) using AES-256-GCM.
 */
export function encryptToken(plainText: string): EncryptedPayload {
  if (!plainText) {
    throw new Error('Cannot encrypt empty token string');
  }

  const key = getEncryptionKey();
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);

  let encrypted = cipher.update(plainText, 'utf8', 'hex');
  encrypted += cipher.final('hex');

  const tag = cipher.getAuthTag();

  return {
    iv: iv.toString('hex'),
    data: encrypted,
    tag: tag.toString('hex'),
  };
}

/**
 * Decrypts an AES-256-GCM encrypted payload back to plaintext.
 */
export function decryptToken(payload: EncryptedPayload): string {
  if (!payload || !payload.iv || !payload.data || !payload.tag) {
    throw new Error('Invalid encrypted payload: missing iv, data, or auth tag');
  }

  const key = getEncryptionKey();
  const iv = Buffer.from(payload.iv, 'hex');
  const tag = Buffer.from(payload.tag, 'hex');

  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(tag);

  let decrypted = decipher.update(payload.data, 'hex', 'utf8');
  decrypted += decipher.final('utf8');

  return decrypted;
}

/**
 * Creates a deterministic SHA-256 hash for deduplication (e.g. bank alert identity).
 */
export function hashTransactionKey(parts: (string | number)[]): string {
  const normalized = parts.map((p) => String(p).trim().toLowerCase()).join('|');
  return crypto.createHash('sha256').update(normalized).digest('hex').slice(0, 24);
}
