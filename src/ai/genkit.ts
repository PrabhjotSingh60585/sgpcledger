import { z, genkit } from 'genkit';
import { googleAI } from '@genkit-ai/google-genai';

// AI Agent configuration for the Genkit + Google Gemini finance assistant.
// It works with any of these environment variables. When none is set, the
// assistant runs in offline-heuristic mode (fallback replies) instead of
// failing, so the app stays usable until the key is provided.
const aiApiKey =
  process.env.GEMINI_API_KEY ||
  process.env.GOOGLE_GENAI_API_KEY ||
  process.env.GOOGLE_API_KEY;

export const ai = genkit({
  plugins: [googleAI({ apiKey: aiApiKey || undefined })],
});

if (!aiApiKey) {
  // eslint-disable-next-line no-console
  console.warn(
    '[SGPC Ledger AI Agent] No Gemini API key found. Set GEMINI_API_KEY (or ' +
      'GOOGLE_GENAI_API_KEY / GOOGLE_API_KEY) to enable real AI replies. ' +
      'The Assistant continues in offline fallback mode until configured.',
  );
}

export { z };
export const aiEnabled = Boolean(aiApiKey);

