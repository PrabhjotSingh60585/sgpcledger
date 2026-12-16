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
import { useData } from '@/context/data-context';
import { VOICE_LANGUAGES } from '@/lib/nextgen/voice-intents';
import {
  acquireMicLock,
  getActiveMicOwner,
  isTtsSpeakingLocked,
  releaseMicLock,
  subscribeVoiceLocks,
} from '@/lib/nextgen/voice-capabilities';
import {
  readVoicePrefs,
  submitVoiceCommand,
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
  const { flags, loading } = useNextgenCapabilities();
  const { currentUser, currentUserProfile } = useData();
  const [prefs, setPrefs] = React.useState<VoicePrefs>(() => readVoicePrefs());
  const [lockTick, setLockTick] = React.useState(0);

  React.useEffect(() => {
    const sync = () => setPrefs(readVoicePrefs());
    const onStorage = (event: StorageEvent) => {
      if (!event.key || event.key === 'sgpc_voice_prefs_v2') sync();
    };
    const unsubLocks = subscribeVoiceLocks(() => setLockTick((t) => t + 1));
    window.addEventListener(VOICE_PREFS_EVENT, sync);
    window.addEventListener('storage', onStorage);
    return () => {
      unsubLocks();
      window.removeEventListener(VOICE_PREFS_EVENT, sync);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const hasSession = Boolean(currentUser || currentUserProfile);
  const micBusyElsewhere = isTtsSpeakingLocked() || (getActiveMicOwner() !== null && getActiveMicOwner() !== 'wake');
  const enabled = prefs.wakeWord && !loading && flags.voice !== false && hasSession && !micBusyElsewhere;
  const speechCode = VOICE_LANGUAGES.find((item) => item.id === prefs.language)?.speechCode || 'en-IN';

  React.useEffect(() => {
    if (!enabled) return;
    const SpeechCtor = getSpeechConstructor();
    if (!SpeechCtor) return;

    let active = true;
    let recognition: SpeechRecognitionLike | null = null;
    let restartTimer: ReturnType<typeof setTimeout> | null = null;
    let backoffMs = 900;

    const listen = () => {
      if (!active || isTtsSpeakingLocked() || !acquireMicLock('wake')) return;
      try {
        const engine = new SpeechCtor();
        engine.lang = speechCode;
        engine.interimResults = false;
        engine.continuous = true;
        engine.maxAlternatives = 1;
        engine.onresult = (event) => {
          backoffMs = 900;
          if (isTtsSpeakingLocked()) return;
          let heard = '';
          for (let index = event.resultIndex; index < event.results.length; index += 1) {
            if (event.results[index]?.isFinal) heard += event.results[index]?.[0]?.transcript || '';
          }
          if (!WAKE_WORD.test(heard)) return;
          const command = heard.replace(WAKE_WORD, '').replace(/^[,\s]+/, '').trim();
          releaseMicLock('wake');
          submitVoiceCommand(command, prefs.language);
        };
        engine.onerror = () => {
          backoffMs = Math.min(backoffMs * 2, 15000);
        };
        engine.onend = () => {
          releaseMicLock('wake');
          if (active && !isTtsSpeakingLocked()) {
            restartTimer = setTimeout(listen, backoffMs);
            backoffMs = Math.min(backoffMs * 1.5, 15000);
          }
        };
        recognition = engine;
        engine.start();
      } catch {
        releaseMicLock('wake');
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
      releaseMicLock('wake');
    };
  }, [enabled, speechCode, prefs.language, lockTick]);

  return null;
}
