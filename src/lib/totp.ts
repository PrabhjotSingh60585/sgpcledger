import crypto from 'crypto';
import { generateQrDataUrl } from '@/lib/qr-code';

const BASE32_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

/**
 * Encode a Buffer into a Base32 string
 */
export function base32Encode(buffer: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = '';

  for (let i = 0; i < buffer.length; i++) {
    value = (value << 8) | buffer[i];
    bits += 8;

    while (bits >= 5) {
      output += BASE32_CHARS[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }

  if (bits > 0) {
    output += BASE32_CHARS[(value << (5 - bits)) & 31];
  }

  return output;
}

/**
 * Decode a Base32 string into a Buffer
 */
export function base32Decode(base32: string): Buffer {
  const cleaned = base32.toUpperCase().replace(/=+$/, '').replace(/[\s-]/g, '');
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];

  for (let i = 0; i < cleaned.length; i++) {
    const val = BASE32_CHARS.indexOf(cleaned[i]);
    if (val === -1) continue;

    value = (value << 5) | val;
    bits += 5;

    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }

  return Buffer.from(bytes);
}

/**
 * Generate a new random Base32 Secret Key for Google Authenticator (160-bit / 20 bytes)
 */
export function generateTotpSecret(): string {
  const buffer = crypto.randomBytes(20);
  return base32Encode(buffer);
}

/**
 * Generate a standard 6-digit TOTP token for a given timestamp and secret (RFC 6238)
 */
export function generateTotpToken(secret: string, timeStepWindow: number = 30, offsetSteps: number = 0): string {
  const key = base32Decode(secret);
  const epoch = Math.floor(Date.now() / 1000);
  const timeStep = Math.floor(epoch / timeStepWindow) + offsetSteps;

  const buffer = Buffer.alloc(8);
  buffer.writeBigInt64BE(BigInt(timeStep), 0);

  const hmac = crypto.createHmac('sha1', key);
  hmac.update(buffer);
  const digest = hmac.digest();

  const offset = digest[digest.length - 1] & 0xf;
  const binary =
    ((digest[offset] & 0x7f) << 24) |
    ((digest[offset + 1] & 0xff) << 16) |
    ((digest[offset + 2] & 0xff) << 8) |
    (digest[offset + 3] & 0xff);

  const otp = binary % 1000000;
  return otp.toString().padStart(6, '0');
}

/**
 * Verify a 6-digit TOTP code against a secret with ±2 time step tolerance (RFC 6238, ±60s clock drift)
 * Automatically cleans spaces and dashes and checks ±2 intervals.
 */
export function verifyTotpToken(secret: string, token: string, windowSteps: number = 2): boolean {
  if (!secret || !token) return false;
  const cleanSecret = secret.trim().replace(/[\s-]/g, '').toUpperCase();
  const cleanToken = token.trim().replace(/[\s-]/g, '');
  if (cleanToken.length !== 6 || !/^\d{6}$/.test(cleanToken)) return false;

  const steps = Math.max(2, windowSteps);
  for (let offset = -steps; offset <= steps; offset++) {
    try {
      const expected = generateTotpToken(cleanSecret, 30, offset);
      if (expected === cleanToken) {
        return true;
      }
    } catch (_) {}
  }
  return false;
}

/**
 * Build Google Authenticator otpauth:// URI and standard QR code data URL
 */
export async function buildTotpSetupData(email: string, secret: string, issuer: string = 'SGPC Ledger') {
  const cleanEmail = (email || 'admin@sgpcledger.org').trim();
  const cleanSecret = secret.trim().replace(/[\s-]/g, '').toUpperCase();
  const encodedIssuer = encodeURIComponent(issuer);
  const encodedEmail = encodeURIComponent(cleanEmail);
  const otpAuthUri = `otpauth://totp/${encodedIssuer}:${encodedEmail}?secret=${cleanSecret}&issuer=${encodedIssuer}&algorithm=SHA1&digits=6&period=30`;
  
  const qrCodeUrl = await generateQrDataUrl(otpAuthUri, 260);

  return {
    secret: cleanSecret,
    otpAuthUri,
    qrCodeUrl,
    formattedSecret: cleanSecret.match(/.{1,4}/g)?.join(' ') || cleanSecret,
  };
}
