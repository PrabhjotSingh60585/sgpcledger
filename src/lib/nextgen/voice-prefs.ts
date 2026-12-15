/**
 * SGPC Ledger — shared voice preferences.
 *
 * The floating assistant and the background wake-word listener are separate
 * components, so they read and write the same small record here. Every write
 * also fires an event, which lets the listener restart without a page reload.
 */

import type { VoiceLanguage } from './voice-intents';

export interface VoicePrefs {
  language: VoiceLanguage;
  wakeWord: boolean;
  speakReplies: boolean;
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
  wakeWord: false,
  speakReplies: true,
  minimized: false,
  compact: true,
};

export function readVoicePrefs(): VoicePrefs {
  if (typeof window === 'undefined') return { ...DEFAULT_VOICE_PREFS };
  try {
    const raw = window.localStorage.getItem(VOICE_PREFS_KEY);
    if (!raw) return { ...DEFAULT_VOICE_PREFS };
    const parsed = JSON.parse(raw) as Partial<VoicePrefs>;
    return {
      language: parsed.language === 'hi' || parsed.language === 'pa' ? parsed.language : 'en',
      wakeWord: parsed.wakeWord === true,
      speakReplies: parsed.speakReplies !== false,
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

/**
 * A wake-word command is captured before the panel exists. It waits here until
 * the panel mounts and takes it.
 */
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
