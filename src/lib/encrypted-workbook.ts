const MAGIC = new TextEncoder().encode('SGPC-XLSX-1\n');
const MAX_WORKBOOK_BYTES = 20 * 1024 * 1024;
const SALT_SIZE = 16;
const IV_SIZE = 12;

async function workbookKey(password: string, salt: Uint8Array<ArrayBuffer>, usage: KeyUsage) {
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 600_000 },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    [usage],
  );
}

export async function encryptWorkbook(bytes: Uint8Array<ArrayBuffer>, password: string, owner: string, filename: string) {
  if (!bytes.length || bytes.length > MAX_WORKBOOK_BYTES) throw new Error('Local workbooks must be 20 MB or smaller.');
  if (password.length < 12) throw new Error('Use a passphrase with at least 12 characters.');
  const salt = crypto.getRandomValues(new Uint8Array(SALT_SIZE));
  const iv = crypto.getRandomValues(new Uint8Array(IV_SIZE));
  const metadata = new TextEncoder().encode(JSON.stringify({ owner, filename, savedAt: new Date().toISOString() }));
  const plaintext = new Uint8Array(4 + metadata.length + bytes.length);
  new DataView(plaintext.buffer).setUint32(0, metadata.length);
  plaintext.set(metadata, 4);
  plaintext.set(bytes, 4 + metadata.length);
  const key = await workbookKey(password, salt, 'encrypt');
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: MAGIC }, key, plaintext);
  return new Blob([MAGIC, salt, iv, ciphertext], { type: 'application/octet-stream' });
}

export async function decryptWorkbook(file: File, password: string, owner: string) {
  if (file.size > MAX_WORKBOOK_BYTES + 4096) throw new Error('This encrypted workbook exceeds the 20 MB limit.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!MAGIC.every((byte, index) => byte === bytes[index]) || bytes.length < MAGIC.length + SALT_SIZE + IV_SIZE + 20) {
    throw new Error('This file is not a supported encrypted Ledger workbook.');
  }
  const headerEnd = MAGIC.length + SALT_SIZE + IV_SIZE;
  const salt = bytes.slice(MAGIC.length, MAGIC.length + SALT_SIZE);
  const iv = bytes.slice(MAGIC.length + SALT_SIZE, headerEnd);
  const key = await workbookKey(password, salt, 'decrypt');
  let plaintext: ArrayBuffer;
  try {
    plaintext = await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: MAGIC }, key, bytes.subarray(headerEnd));
  } catch {
    throw new Error('The passphrase is incorrect or the encrypted file has been damaged.');
  }
  const metadataEnd = 4 + new DataView(plaintext).getUint32(0);
  if (metadataEnd > plaintext.byteLength || metadataEnd > 4096) throw new Error('Encrypted workbook metadata is invalid.');
  const metadata = JSON.parse(new TextDecoder().decode(plaintext.slice(4, metadataEnd)));
  if (metadata.owner !== owner) throw new Error('This workbook belongs to a different Ledger account.');
  if (typeof metadata.filename !== 'string') throw new Error('Encrypted workbook has no filename.');
  return { bytes: new Uint8Array(plaintext.slice(metadataEnd)), filename: metadata.filename };
}
