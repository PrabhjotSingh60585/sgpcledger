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

/**
 * Derives a consistent 32-byte encryption key from the dedicated server-only secret.
 * Token encryption is disabled when that secret is missing; no deterministic fallback is allowed.
 */
function getEncryptionKey(): Buffer {
  const secret = getEnvValue('GMAIL_TOKEN_ENCRYPTION_KEY') || process.env.GMAIL_TOKEN_ENCRYPTION_KEY;
  if (!secret || secret.trim().length < 32) {
    throw new Error('GMAIL_TOKEN_ENCRYPTION_KEY must be configured with at least 32 characters before Gmail OAuth tokens can be stored.');
  }
  return crypto.createHash('sha256').update(secret).digest();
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
