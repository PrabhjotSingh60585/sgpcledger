/**
 * SGPC Ledger — shared voice preferences & actor-scoped context.
 *
 * The floating assistant, Voice Centre and wake-word listener share these
 * preferences and expiring context. Logging out or switching branch/role clears
 * the scoped context immediately.
 */

import type { VoiceLanguage, VoiceParseResult } from './voice-intents';

export type VoiceReplyLanguage = 'match' | VoiceLanguage;

export interface VoicePrefs {
  language: VoiceLanguage;
  replyLanguage: VoiceReplyLanguage;
  voiceUri: string | null;
  rate: number;
  pitch: number;
  volume: number;
  wakeWord: boolean;
  speakReplies: boolean;
  privacyMask: boolean;
  pushToTalkKey: string;
  focusInputKey: string;
  minimized: boolean;
  /** Phone layout: a short bar instead of the full panel. */
  compact: boolean;
}

export const VOICE_PREFS_KEY = 'sgpc_voice_prefs_v2';
export const VOICE_PREFS_EVENT = 'sgpc:voice-prefs';
export const VOICE_OPEN_EVENT = 'sgpc:voice-open';
export const VOICE_COMMAND_EVENT = 'sgpc:voice-command';

export const DEFAULT_VOICE_PREFS: VoicePrefs = {
  language: 'en',
  replyLanguage: 'match',
  voiceUri: null,
  rate: 1,
  pitch: 1,
  volume: 1,
  wakeWord: false,
  speakReplies: true,
  privacyMask: true,
  pushToTalkKey: 'Alt+Shift+V',
  focusInputKey: 'Alt+Shift+K',
  minimized: false,
  compact: true,
};

function clampNum(raw: unknown, fallback: number, min: number, max: number): number {
  const n = typeof raw === 'number' ? raw : Number(raw);
  return Number.isFinite(n) && n >= min && n <= max ? Number(n.toFixed(2)) : fallback;
}

export function readVoicePrefs(): VoicePrefs {
  if (typeof window === 'undefined') return { ...DEFAULT_VOICE_PREFS };
  try {
    const raw = window.localStorage.getItem(VOICE_PREFS_KEY);
    if (!raw) return { ...DEFAULT_VOICE_PREFS };
    const parsed = JSON.parse(raw) as Partial<VoicePrefs>;
    return {
      language: parsed.language === 'hi' || parsed.language === 'pa' ? parsed.language : 'en',
      replyLanguage:
        parsed.replyLanguage === 'en' || parsed.replyLanguage === 'hi' || parsed.replyLanguage === 'pa'
          ? parsed.replyLanguage
          : 'match',
      voiceUri: typeof parsed.voiceUri === 'string' && parsed.voiceUri.trim() ? parsed.voiceUri.trim() : null,
      rate: clampNum(parsed.rate, 1, 0.6, 1.6),
      pitch: clampNum(parsed.pitch, 1, 0.7, 1.4),
      volume: clampNum(parsed.volume, 1, 0.1, 1),
      wakeWord: parsed.wakeWord === true,
      speakReplies: parsed.speakReplies !== false,
      privacyMask: parsed.privacyMask !== false,
      pushToTalkKey: typeof parsed.pushToTalkKey === 'string' && parsed.pushToTalkKey.trim() ? parsed.pushToTalkKey.trim() : 'Alt+Shift+V',
      focusInputKey: typeof parsed.focusInputKey === 'string' && parsed.focusInputKey.trim() ? parsed.focusInputKey.trim() : 'Alt+Shift+K',
      minimized: parsed.minimized === true,
      compact: parsed.compact !== false,
    };
  } catch {
    return { ...DEFAULT_VOICE_PREFS };
  }
}

export function writeVoicePrefs(prefs: VoicePrefs): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(VOICE_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    /* Storage may be blocked; the session still works. */
  }
  try {
    window.dispatchEvent(new CustomEvent(VOICE_PREFS_EVENT, { detail: prefs }));
  } catch {
    /* No listener. */
  }
}

let pendingCommand: { transcript: string; language: VoiceLanguage } | null = null;

export function submitVoiceCommand(text: string, language: VoiceLanguage = readVoicePrefs().language): void {
  const transcript = String(text || '').trim();
  pendingCommand = transcript ? { transcript, language } : null;
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(VOICE_OPEN_EVENT));
  if (pendingCommand) window.dispatchEvent(new CustomEvent(VOICE_COMMAND_EVENT));
}

export function setPendingVoiceCommand(text: string): void {
  const transcript = String(text || '').trim();
  pendingCommand = transcript ? { transcript, language: readVoicePrefs().language } : null;
}

export function takePendingVoiceCommand(): typeof pendingCommand {
  const value = pendingCommand;
  pendingCommand = null;
  return value;
}

export interface ScopedVoiceContext {
  scopeKey: string;
  previous: VoiceParseResult;
  expiresAt: number;
}

const CONTEXT_TTL_MS = 10 * 60 * 1000;
let activeScopedContext: ScopedVoiceContext | null = null;

export function setScopedVoiceContext(scopeKey: string, previous: VoiceParseResult, now: number = Date.now()): void {
  if (!scopeKey) {
    activeScopedContext = null;
    return;
  }
  activeScopedContext = { scopeKey, previous, expiresAt: now + CONTEXT_TTL_MS };
}

export function getScopedVoiceContext(scopeKey: string, now: number = Date.now()): VoiceParseResult | null {
  if (!activeScopedContext || !scopeKey) {
    activeScopedContext = null;
    return null;
  }
  if (activeScopedContext.scopeKey !== scopeKey || now > activeScopedContext.expiresAt) {
    activeScopedContext = null;
    return null;
  }
  return activeScopedContext.previous;
}

export function clearScopedVoiceContext(): void {
  activeScopedContext = null;
}
