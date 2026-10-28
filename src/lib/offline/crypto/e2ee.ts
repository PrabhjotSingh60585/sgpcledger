/**
 * SGPC Ledger 2.0 - End-to-End & At-Rest Cryptographic Engine
 * Uses W3C standard Web Crypto API (AES-GCM-256 + PBKDF2 / SHA-256)
 * Works identically across Node.js 18+, modern browsers, Electron, and Android Capacitor.
 */

import { EncryptedPayloadEnvelope } from '../types';

function getCryptoSubtle(): SubtleCrypto {
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.subtle) {
    return globalThis.crypto.subtle;
  }
  throw new Error('Web Crypto API (subtle) is not available in this environment.');
}

function bufferToBase64(buffer: ArrayBuffer | Uint8Array): string {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBuffer(base64: string): Uint8Array {
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(base64, 'base64'));
  }
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Derives a 256-bit AES-GCM CryptoKey from a secret passphrase and salt using PBKDF2
 */
export async function deriveKeyFromSecret(
  passphrase: string,
  salt: string,
  iterations = 100_000
): Promise<CryptoKey> {
  const subtle = getCryptoSubtle();
  const enc = new TextEncoder();
  const keyMaterial = await subtle.importKey(
    'raw',
    enc.encode(passphrase),
    { name: 'PBKDF2' },
    false,
    ['deriveKey', 'deriveBits']
  );

  return subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: enc.encode(salt),
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt', 'decrypt']
  );
}

/**
 * Computes a SHA-256 fingerprint for a key or string
 */
export async function computeFingerprint(input: string): Promise<string> {
  const subtle = getCryptoSubtle();
  const hash = await subtle.digest('SHA-256', new TextEncoder().encode(input));
  return bufferToBase64(hash).slice(0, 16);
}

/**
 * Encrypts arbitrary serializable data using AES-GCM-256
 */
export async function encryptPayload<T>(
  data: T,
  key: CryptoKey,
  keyId = 'default_key'
): Promise<EncryptedPayloadEnvelope> {
  const subtle = getCryptoSubtle();
  const iv = new Uint8Array(12); // 96-bit standard IV for AES-GCM
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(iv);
  } else {
    for (let i = 0; i < 12; i++) iv[i] = Math.floor(Math.random() * 256);
  }

  const encodedPlaintext = new TextEncoder().encode(JSON.stringify(data));
  const encryptedBuffer = await subtle.encrypt(
    {
      name: 'AES-GCM',
      iv,
      tagLength: 128,
    },
    key,
    encodedPlaintext
  );

  // In Web Crypto AES-GCM, the 128-bit tag is appended to the ciphertext
  const encryptedBytes = new Uint8Array(encryptedBuffer);
  const tagBytes = encryptedBytes.slice(encryptedBytes.length - 16);
  const ciphertextBytes = encryptedBytes.slice(0, encryptedBytes.length - 16);

  const rawKeyExport = await subtle.exportKey('raw', key);
  const keyFingerprint = await computeFingerprint(bufferToBase64(rawKeyExport));

  return {
    version: 1,
    algorithm: 'AES-GCM-256',
    iv: bufferToBase64(iv),
    ciphertext: bufferToBase64(ciphertextBytes),
    tag: bufferToBase64(tagBytes),
    keyFingerprint,
  };
}

/**
 * Decrypts an AES-GCM-256 encrypted envelope back into typed data
 */
export async function decryptPayload<T>(
  envelope: EncryptedPayloadEnvelope,
  key: CryptoKey
): Promise<T> {
  const subtle = getCryptoSubtle();
  const iv = base64ToBuffer(envelope.iv);
  const ciphertextBytes = base64ToBuffer(envelope.ciphertext);
  const tagBytes = base64ToBuffer(envelope.tag);

  // Re-assemble ciphertext + tag for Web Crypto decrypt
  const combined = new Uint8Array(ciphertextBytes.length + tagBytes.length);
  combined.set(ciphertextBytes, 0);
  combined.set(tagBytes, ciphertextBytes.length);

  const decryptedBuffer = await subtle.decrypt(
    {
      name: 'AES-GCM',
      iv: iv as Uint8Array<ArrayBuffer>,
      tagLength: 128,
    },
    key,
    combined as Uint8Array<ArrayBuffer>
  );

  const decodedJson = new TextDecoder().decode(decryptedBuffer);
  return JSON.parse(decodedJson) as T;
}

/**
 * Segregates financial public audit headers from sensitive end-to-end encrypted payloads
 */
export interface ProtectedApprovalPackage<THeader, TPayload> {
  publicHeader: THeader; // Readable by server rules (amount, branchId, date, submitter)
  encryptedPayload: EncryptedPayloadEnvelope; // Only decryptable by authorized recipient
  createdAt: string;
}

export async function createProtectedApprovalPackage<THeader, TPayload>(
  header: THeader,
  sensitivePayload: TPayload,
  key: CryptoKey,
  keyId: string
): Promise<ProtectedApprovalPackage<THeader, TPayload>> {
  const encryptedPayload = await encryptPayload(sensitivePayload, key, keyId);
  return {
    publicHeader: header,
    encryptedPayload,
    createdAt: new Date().toISOString(),
  };
}

export async function openProtectedApprovalPackage<THeader, TPayload>(
  pkg: ProtectedApprovalPackage<THeader, TPayload>,
  key: CryptoKey
): Promise<{ header: THeader; payload: TPayload }> {
  const payload = await decryptPayload<TPayload>(pkg.encryptedPayload, key);
  return {
    header: pkg.publicHeader,
    payload,
  };
}

