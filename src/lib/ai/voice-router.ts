/**
 * SGPC Ledger — AI Connect routing for voice.
 *
 * The local parser handles known phrases for free. Only when it cannot match a
 * phrase does the server ask the configured AI provider to choose ONE screen
 * from the fixed allowlist. The model never returns a route, a filter or an
 * action: it returns an intent id, and the server rebuilds the command from
 * that id. An unknown or malformed answer is ignored.
 */

import { VOICE_INTENTS, voiceExample } from '@/lib/nextgen/voice-intents';

export const VOICE_ROUTER_SYSTEM_PROMPT = [
  'You map a short spoken command to one screen of an Indian school ERP.',
  'Answer with JSON only: {"intent":"<id>"} or {"intent":null}.',
  'Use only the ids in the list. Never invent an id.',
  'Never answer with a route, a URL, a filter or an action.',
  'If the command asks to pay, approve, post, delete or transfer money, answer {"intent":null}.',
].join(' ');

/** The allowlist the model may choose from, one line per screen. */
export function voiceIntentMenu(): string {
  return VOICE_INTENTS.map((intent) => `${intent.id}: ${intent.label}`).join('\n');
}

/**
 * Read the intent id from a model reply. Accepts a JSON object, a bare id, or
 * an id inside light prose. Returns null for anything not on the allowlist.
 */
export function pickVoiceIntent(reply: unknown): string | null {
  const text = String(reply ?? '').trim();
  if (!text) return null;
  const known = new Set(VOICE_INTENTS.map((intent) => intent.id));

  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (jsonMatch) {
    try {
      const parsed = JSON.parse(jsonMatch[0]) as { intent?: unknown };
      const id = typeof parsed.intent === 'string' ? parsed.intent.trim().toLowerCase() : '';
      if (known.has(id)) return id;
      return null;
    } catch {
      /* Fall through to the plain-text check. */
    }
  }

  const word = text.toLowerCase().match(/[a-z][a-z_]{1,30}/g) || [];
  for (const candidate of word) {
    if (known.has(candidate)) return candidate;
  }
  return null;
}

/**
 * Turn a chosen intent id into a phrase the deterministic parser understands,
 * so the same filters and safety checks still apply.
 */
export function routedCommandText(intentId: string, language: 'en' | 'hi' | 'pa' = 'en'): string | null {
  const intent = VOICE_INTENTS.find((item) => item.id === intentId);
  if (!intent) return null;
  return voiceExample(language, intent.id) || voiceExample('en', intent.id) || intent.label;
}
