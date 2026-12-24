/**
 * SGPC Ledger — Voice 4.0 capabilities, microphone mutex & TTS echo lock.
 *
 * Keeps app-shell, session, network, microphone, local STT, local TTS and
 * Gateway statuses independent so UI never collapses them into one error.
 */

import { VOICE_LANGUAGES, type VoiceLanguage } from './voice-intents';

export type VoiceSttLocalState = 'available' | 'downloadable' | 'unavailable';
export type VoiceTtsLocalState = 'available' | 'missing-locale' | 'unavailable';
export type VoiceMicPermissionState = 'granted' | 'prompt' | 'denied' | 'unsupported';

export interface VoiceCapabilitiesSnapshot {
  appShell: 'ready';
  network: 'online' | 'offline';
  micPermission: VoiceMicPermissionState;
  speechRecognitionPresent: boolean;
  localStt: VoiceSttLocalState;
  localSttNote: string;
  localTts: VoiceTtsLocalState;
  localVoiceCount: number;
  matchingLocaleVoiceCount: number;
  isElectronDesktop: boolean;
}

interface SpeechRecognitionStatic {
  new (): unknown;
  available?: (opts: { langs: string[]; processLocally?: boolean }) => Promise<string>;
}

let activeMicOwner: string | null = null;
let ttsSpeakingLock = false;
const lockListeners = new Set<() => void>();

function notifyLockListeners() {
  for (const listener of lockListeners) {
    try {
      listener();
    } catch {
      /* Ignore listener errors. */
    }
  }
}

export function acquireMicLock(ownerId: string): boolean {
  if (ttsSpeakingLock) return false;
  if (activeMicOwner && activeMicOwner !== ownerId) return false;
  activeMicOwner = ownerId;
  notifyLockListeners();
  return true;
}

export function releaseMicLock(ownerId: string): void {
  if (activeMicOwner === ownerId) {
    activeMicOwner = null;
    notifyLockListeners();
  }
}

export function getActiveMicOwner(): string | null {
  return activeMicOwner;
}

export function setTtsSpeakingLock(speaking: boolean): void {
  if (ttsSpeakingLock === speaking) return;
  ttsSpeakingLock = speaking;
  notifyLockListeners();
}

export function isTtsSpeakingLocked(): boolean {
  return ttsSpeakingLock;
}

export function subscribeVoiceLocks(listener: () => void): () => void {
  lockListeners.add(listener);
  return () => {
    lockListeners.delete(listener);
  };
}

export function getSpeechRecognitionCtor(): SpeechRecognitionStatic | null {
  if (typeof window === 'undefined') return null;
  const scoped = window as Window & {
    SpeechRecognition?: SpeechRecognitionStatic;
    webkitSpeechRecognition?: SpeechRecognitionStatic;
  };
  return scoped.SpeechRecognition || scoped.webkitSpeechRecognition || null;
}

export function listLocalTtsVoices(language?: VoiceLanguage): {
  allLocal: SpeechSynthesisVoice[];
  matching: SpeechSynthesisVoice[];
} {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return { allLocal: [], matching: [] };
  }
  const voices = window.speechSynthesis.getVoices() || [];
  const allLocal = voices.filter((v) => v.localService === true);
  if (!language) return { allLocal, matching: allLocal };
  const speechCode = VOICE_LANGUAGES.find((l) => l.id === language)?.speechCode || 'en-IN';
  const langPrefix = speechCode.slice(0, 2).toLowerCase();
  const exact = allLocal.filter((v) => v.lang?.toLowerCase() === speechCode.toLowerCase());
  if (exact.length > 0) return { allLocal, matching: exact };
  return {
    allLocal,
    matching: allLocal.filter((v) => v.lang?.toLowerCase().startsWith(langPrefix)),
  };
}

export async function probeVoiceCapabilities(language: VoiceLanguage): Promise<VoiceCapabilitiesSnapshot> {
  const network: 'online' | 'offline' =
    typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'online';
  const isElectronDesktop =
    typeof window !== 'undefined' &&
    Boolean((window as unknown as { electronAPI?: unknown }).electronAPI);

  const SpeechCtor = getSpeechRecognitionCtor();
  const speechCode = VOICE_LANGUAGES.find((l) => l.id === language)?.speechCode || 'en-IN';

  let micPermission: VoiceMicPermissionState = SpeechCtor ? 'prompt' : 'unsupported';
  if (SpeechCtor && typeof navigator !== 'undefined' && navigator.permissions?.query) {
    try {
      const status = await navigator.permissions.query({ name: 'microphone' as PermissionName });
      if (status.state === 'granted' || status.state === 'denied' || status.state === 'prompt') {
        micPermission = status.state;
      }
    } catch {
      /* Permissions API unavailable for microphone on this host. */
    }
  }

  let localStt: VoiceSttLocalState = 'unavailable';
  let localSttNote = 'Typed commands always work offline. Browser speech recognition may require internet unless on-device speech packs are supported.';
  if (SpeechCtor && typeof SpeechCtor.available === 'function') {
    try {
      const avail = await SpeechCtor.available({ langs: [speechCode], processLocally: true });
      if (avail === 'available' || avail === 'readily') {
        localStt = 'available';
        localSttNote = `On-device speech recognition ready for ${speechCode}.`;
      } else if (avail === 'downloadable' || avail === 'downloading') {
        localStt = 'downloadable';
        localSttNote = `On-device language pack for ${speechCode} can be downloaded while online.`;
      }
    } catch {
      localStt = 'unavailable';
    }
  } else if (SpeechCtor) {
    localSttNote = 'Browser Web Speech detected; offline on-device guarantee is unverified on this runtime. Typed commands remain available offline.';
  } else {
    localSttNote = 'Speech capture unavailable in this browser; use typed commands.';
  }

  const { allLocal, matching } = listLocalTtsVoices(language);
  const hasSynth = typeof window !== 'undefined' && 'speechSynthesis' in window;
  const localTts: VoiceTtsLocalState = !hasSynth
    ? 'unavailable'
    : matching.length > 0
      ? 'available'
      : 'missing-locale';

  return {
    appShell: 'ready',
    network,
    micPermission,
    speechRecognitionPresent: Boolean(SpeechCtor),
    localStt,
    localSttNote,
    localTts,
    localVoiceCount: allLocal.length,
    matchingLocaleVoiceCount: matching.length,
    isElectronDesktop,
  };
}
