import OpenAI from 'openai';

/**
 * Server-side OpenAI Client Configuration for SGPC LedgerLink
 * All calls are routed securely through Next.js server APIs.
 * The API key is stored server-side in OPENAI_API_KEY environment variable
 * and is never exposed to client bundles, Android, or Electron renderer.
 */
const apiKey = process.env.OPENAI_API_KEY;

export const openai = apiKey
  ? new OpenAI({
      apiKey,
    })
  : null;

export const isOpenAIConfigured = Boolean(apiKey);

export const DEFAULT_OPENAI_MODEL = process.env.OPENAI_MODEL || 'gpt-4o-mini';
