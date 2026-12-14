'use client';

/**
 * SGPC Ledger — background wake word.
 *
 * This component has no visible UI. It listens for "Hey Ledger" while the
 * dashboard is open, even when the assistant panel is closed, then opens the
 * panel and passes the rest of the phrase to it.
 *
 * The browser's speech engine stops on its own after a pause, so the listener
 * restarts it. It stops for good when the person turns the wake word off, when
 * the institution disables voice, or when the component unmounts.
 */

import * as React from 'react';
import { useNextgenCapabilities } from '@/hooks/use-nextgen-capabilities';
import { VOICE_LANGUAGES } from '@/lib/nextgen/voice-intents';
import {
  readVoicePrefs,
  setPendingVoiceCommand,
  VOICE_COMMAND_EVENT,
  VOICE_OPEN_EVENT,
  VOICE_PREFS_EVENT,
  type VoicePrefs,
} from '@/lib/nextgen/voice-prefs';

interface SpeechResultEvent {
  resultIndex: number;
  results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal?: boolean }>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechResultEvent) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

function getSpeechConstructor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const scoped = window as Window & {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return scoped.SpeechRecognition || scoped.webkitSpeechRecognition || null;
}

const WAKE_WORD = /\b(?:hey|hay)\s+ledger\b/i;

export function VoiceWakeListener() {
  const { flags } = useNextgenCapabilities();
  const [prefs, setPrefs] = React.useState<VoicePrefs>(() => readVoicePrefs());

  React.useEffect(() => {
    const sync = () => setPrefs(readVoicePrefs());
    const onStorage = (event: StorageEvent) => {
      if (!event.key || event.key === 'sgpc_voice_prefs_v2') sync();
    };
    window.addEventListener(VOICE_PREFS_EVENT, sync);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(VOICE_PREFS_EVENT, sync);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const enabled = prefs.wakeWord && flags.voice !== false;
  const speechCode = VOICE_LANGUAGES.find((item) => item.id === prefs.language)?.speechCode || 'en-IN';

  React.useEffect(() => {
    if (!enabled) return;
    const SpeechCtor = getSpeechConstructor();
    if (!SpeechCtor) return;

    let active = true;
    let recognition: SpeechRecognitionLike | null = null;
    let restartTimer: ReturnType<typeof setTimeout> | null = null;

    const listen = () => {
      if (!active) return;
      try {
        const engine = new SpeechCtor();
        engine.lang = speechCode;
        engine.interimResults = true;
        engine.continuous = true;
        engine.maxAlternatives = 1;
        engine.onresult = (event) => {
          let heard = '';
          for (let index = 0; index < event.results.length; index += 1) {
            heard += event.results[index]?.[0]?.transcript || '';
          }
          if (!WAKE_WORD.test(heard)) return;
          const command = heard.replace(WAKE_WORD, '').replace(/^[,\s]+/, '').trim();
          setPendingVoiceCommand(command);
          window.dispatchEvent(new CustomEvent(VOICE_OPEN_EVENT));
          if (command) window.dispatchEvent(new CustomEvent(VOICE_COMMAND_EVENT, { detail: { transcript: command } }));
        };
        engine.onerror = () => {
          /* The browser stops the engine; onend restarts it. */
        };
        engine.onend = () => {
          if (active) restartTimer = setTimeout(listen, 700);
        };
        recognition = engine;
        engine.start();
      } catch {
        active = false;
      }
    };

    listen();

    return () => {
      active = false;
      if (restartTimer) clearTimeout(restartTimer);
      try {
        recognition?.stop();
      } catch {
        /* Already stopped. */
      }
    };
  }, [enabled, speechCode]);

  return null;
}
