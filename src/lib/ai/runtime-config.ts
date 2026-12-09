import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'crypto';
import { getAdminDb } from '@/lib/firebase-admin';
import { getEnvValue } from '@/lib/runtime-credentials';

const CONFIG_DOC = 'system_secrets/ai_provider';
const DEFAULT_MODEL = 'meta/llama-3.1-70b-instruct';

function encryptionKey(): Buffer {
  const secret = getEnvValue('AI_SETTINGS_ENCRYPTION_KEY') || getEnvValue('FIREBASE_PRIVATE_KEY');
  if (!secret) throw new Error('Configure AI_SETTINGS_ENCRYPTION_KEY on the server before saving an AI provider key.');
  return createHash('sha256').update(secret).digest();
}

function encrypt(value: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', encryptionKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  return [iv.toString('base64'), cipher.getAuthTag().toString('base64'), ciphertext.toString('base64')].join('.');
}

function decrypt(value: string): string {
  const [ivText, tagText, ciphertextText] = value.split('.');
  const decipher = createDecipheriv('aes-256-gcm', encryptionKey(), Buffer.from(ivText, 'base64'));
  decipher.setAuthTag(Buffer.from(tagText, 'base64'));
  return Buffer.concat([decipher.update(Buffer.from(ciphertextText, 'base64')), decipher.final()]).toString('utf8');
}

export async function getRuntimeAiConfig() {
  const db = getAdminDb();
  if (!db) return { apiKey: '', model: getEnvValue('NVIDIA_NIM_MODEL') || DEFAULT_MODEL, configured: false };
  const snap = await db.doc(CONFIG_DOC).get();
  const data = snap.data() || {};
  let apiKey = '';
  if (typeof data.encryptedApiKey === 'string' && data.encryptedApiKey) {
    try { apiKey = decrypt(data.encryptedApiKey); } catch (error) {
      console.error('[AI config] Stored NVIDIA key could not be decrypted.');
    }
  }
  apiKey ||= getEnvValue('NVIDIA_API_KEY') || getEnvValue('NIM_API_KEY') || '';
  return {
    apiKey,
    model: String(data.model || getEnvValue('NVIDIA_NIM_MODEL') || DEFAULT_MODEL),
    configured: Boolean(apiKey),
  };
}

export async function saveRuntimeAiConfig(apiKey: string, model: string) {
  const db = getAdminDb();
  if (!db) throw new Error('AI settings storage is unavailable.');
  const current = await db.doc(CONFIG_DOC).get();
  const currentData = current.data() || {};
  await db.doc(CONFIG_DOC).set({
    encryptedApiKey: apiKey ? encrypt(apiKey) : currentData.encryptedApiKey || '',
    model: model || DEFAULT_MODEL,
    configured: apiKey ? true : Boolean(currentData.encryptedApiKey),
    updatedAt: new Date().toISOString(),
  }, { merge: true });
}

export async function clearRuntimeAiConfig() {
  const db = getAdminDb();
  if (!db) throw new Error('AI settings storage is unavailable.');
  await db.doc(CONFIG_DOC).delete();
}

export { DEFAULT_MODEL };
