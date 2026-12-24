/**
 * SGPC Ledger — multilingual voice speech helpers & persistent TTS controller.
 *
 * Features:
 * - Grapheme-safe sentence chunking via Intl.Segmenter (keeps Gurmukhi/Devanagari
 *   matras and combining marks intact).
 * - Local-only voice discovery (SpeechSynthesisVoice.localService === true),
 *   exact locale matching before language prefix, never silently using an
 *   unrelated voice or remote cloud voice.
 * - Privacy masking for Aadhaar, PAN, OTP/passwords, and long bank accounts.
 * - Persistent playback queue (play, pause, resume, stop, repeat, next, prev).
 */

import { VOICE_LANGUAGES, type VoiceLanguage } from './voice-intents';
import { listLocalTtsVoices, setTtsSpeakingLock } from './voice-capabilities';

export const SPEECH_CHUNK_SIZE = 180;
export const MAX_READ_CHARS = 20000;

function splitOversizedGraphemeSafe(piece: string, limit: number, locale = 'en-IN'): string[] {
  if (piece.length <= limit) return [piece];
  const out: string[] = [];
  const words = piece.split(/\s+/).filter(Boolean);
  let buffer = '';
  for (const word of words) {
    if (word.length > limit) {
      if (buffer) {
        out.push(buffer);
        buffer = '';
      }
      if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
        const segmenter = new Intl.Segmenter(locale, { granularity: 'grapheme' });
        let segBuf = '';
        for (const seg of segmenter.segment(word)) {
          if (segBuf.length + seg.segment.length > limit && segBuf.length > 0) {
            out.push(segBuf);
            segBuf = seg.segment;
          } else {
            segBuf += seg.segment;
          }
        }
        if (segBuf) out.push(segBuf);
      } else {
        let rest = word;
        while (rest.length > limit) {
          out.push(rest.slice(0, limit));
          rest = rest.slice(limit);
        }
        if (rest) out.push(rest);
      }
      continue;
    }
    if ((buffer ? `${buffer} ${word}` : word).length > limit) {
      if (buffer) out.push(buffer);
      buffer = word;
    } else {
      buffer = buffer ? `${buffer} ${word}` : word;
    }
  }
  if (buffer) out.push(buffer);
  return out.filter(Boolean);
}

/** Split text into speakable pieces of at most `maxLength` characters without breaking graphemes. */
export function splitForSpeech(text: string, maxLength: number = SPEECH_CHUNK_SIZE, locale = 'en-IN'): string[] {
  const clean = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  const limit = Math.max(40, maxLength);
  const sentences = clean.match(/[^.!?।॥]+[.!?।॥]?/gu) || [clean];
  const chunks: string[] = [];
  let current = '';

  for (const sentence of sentences) {
    const piece = sentence.trim();
    if (!piece) continue;
    if ((current ? `${current} ${piece}` : piece).length > limit) {
      if (current) {
        chunks.push(current);
        current = '';
      }
      const parts = splitOversizedGraphemeSafe(piece, limit, locale);
      if (parts.length > 1) {
        chunks.push(...parts.slice(0, -1));
        current = parts[parts.length - 1];
      } else if (parts.length === 1) {
        current = parts[0];
      }
    } else {
      current = current ? `${current} ${piece}` : piece;
    }
  }
  if (current) chunks.push(current);
  return chunks.filter((chunk) => chunk.length > 0);
}

/** Mask Aadhaar, PAN, OTP/passwords, and long bank account numbers before speaking. */
export function sanitizeForSpeech(raw: unknown, maskSensitive = true): string {
  let text = String(raw ?? '').replace(/\s+/g, ' ').trim();
  if (!text) return '';
  if (!maskSensitive) return text;
  text = text
    .replace(/\b\d{4}[ -]?\d{4}[ -]?\d{4}\b/g, '[masked ID]')
    .replace(/\b[A-Z]{5}\d{4}[A-Z]\b/g, '[masked PAN]')
    .replace(/\b(?:otp|pin|password|passkey)\s*[:#-]?\s*\S+/gi, '[secret omitted]')
    .replace(/\b\d{9,18}\b/g, (m) => `account ending ${m.slice(-4)}`);
  return text;
}

/** Text that is safe to read aloud from the open screen. */
export function readAloudText(raw: unknown, maxLength: number = MAX_READ_CHARS, maskSensitive = true): string {
  return sanitizeForSpeech(raw, maskSensitive).slice(0, maxLength);
}

/** Extract structured, readable ERP content (selected text, visible headings, table headers/rows) instead of raw nav chrome. */
export function extractStructuredReadAloud(
  root: HTMLElement | null,
  opts: { maskSensitive?: boolean; maxRows?: number } = {}
): { text: string; truncated: boolean } {
  const mask = opts.maskSensitive !== false;
  if (typeof window !== 'undefined') {
    const sel = window.getSelection?.()?.toString().trim();
    if (sel && sel.length >= 3) {
      return { text: readAloudText(sel, MAX_READ_CHARS, mask), truncated: false };
    }
  }
  if (!root) return { text: '', truncated: false };

  const parts: string[] = [];
  const heading = root.querySelector('h1, h2')?.textContent?.trim();
  if (heading) parts.push(heading);

  const tables = Array.from(root.querySelectorAll('table')).slice(0, 2);
  let truncated = false;
  const maxRows = opts.maxRows ?? 10;

  if (tables.length > 0) {
    tables.forEach((table, tIdx) => {
      const headers = Array.from(table.querySelectorAll('thead th'))
        .map((th) => th.textContent?.trim() || '')
        .filter(Boolean);
      const rows = Array.from(table.querySelectorAll('tbody tr'));
      if (rows.length > maxRows) truncated = true;
      parts.push(`Table ${tIdx + 1}: ${rows.length} rows.`);
      rows.slice(0, maxRows).forEach((row, rIdx) => {
        const cells = Array.from(row.querySelectorAll('td, th')).map((c) => c.textContent?.trim() || '');
        const line = cells
          .map((val, cIdx) => (headers[cIdx] ? `${headers[cIdx]}: ${val}` : val))
          .filter(Boolean)
          .join(', ');
        if (line) parts.push(`Row ${rIdx + 1}. ${line}.`);
      });
    });
    if (truncated) {
      parts.push(`Read first ${maxRows} rows. Export PDF or Excel for the complete table.`);
    }
  } else {
    parts.push(root.innerText || root.textContent || '');
  }

  return { text: readAloudText(parts.join(' '), MAX_READ_CHARS, mask), truncated };
}

export type TtsPlaybackState = 'idle' | 'speaking' | 'paused' | 'error';

export interface TtsPlaybackSnapshot {
  state: TtsPlaybackState;
  currentIndex: number;
  totalChunks: number;
  lastText: string;
  error: string | null;
}

class VoiceSpeechController {
  private chunks: string[] = [];
  private index = 0;
  private state: TtsPlaybackState = 'idle';
  private lastText = '';
  private error: string | null = null;
  private sessionSeq = 0;
  private currentOpts: { language: VoiceLanguage; voiceUri?: string | null; rate?: number; pitch?: number; volume?: number } = {
    language: 'en',
  };
  private listeners = new Set<(snap: TtsPlaybackSnapshot) => void>();

  subscribe(listener: (snap: TtsPlaybackSnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(this.snapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  snapshot(): TtsPlaybackSnapshot {
    return {
      state: this.state,
      currentIndex: this.index,
      totalChunks: this.chunks.length,
      lastText: this.lastText,
      error: this.error,
    };
  }

  private emit() {
    const snap = this.snapshot();
    setTtsSpeakingLock(this.state === 'speaking');
    for (const listener of this.listeners) {
      try {
        listener(snap);
      } catch {
        /* Ignore subscriber errors. */
      }
    }
  }

  private pickVoice(language: VoiceLanguage, voiceUri?: string | null): SpeechSynthesisVoice | null {
    const { allLocal, matching } = listLocalTtsVoices(language);
    if (voiceUri) {
      const explicit = allLocal.find((v) => v.voiceURI === voiceUri);
      if (explicit) return explicit;
    }
    return matching[0] || null;
  }

  private speakFrom(startIdx: number) {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      this.state = 'error';
      this.error = 'Local speech synthesis is unavailable in this browser.';
      this.emit();
      return;
    }
    if (startIdx < 0 || startIdx >= this.chunks.length) {
      this.state = 'idle';
      this.index = 0;
      this.emit();
      return;
    }
    const seq = ++this.sessionSeq;
    const speechCode = VOICE_LANGUAGES.find((l) => l.id === this.currentOpts.language)?.speechCode || 'en-IN';
    const voice = this.pickVoice(this.currentOpts.language, this.currentOpts.voiceUri);
    if (!voice) {
      this.state = 'error';
      this.error = `No local ${this.currentOpts.language.toUpperCase()} voice is installed on this device. Install an OS speech voice or read the text reply.`;
      this.emit();
      return;
    }
    try {
      window.speechSynthesis.cancel();
      this.state = 'speaking';
      this.error = null;
      this.index = startIdx;
      this.emit();

      const speakChunk = (idx: number) => {
        if (seq !== this.sessionSeq) return;
        if (idx >= this.chunks.length) {
          this.state = 'idle';
          this.index = 0;
          this.emit();
          return;
        }
        this.index = idx;
        this.emit();
        const utterance = new SpeechSynthesisUtterance(this.chunks[idx]);
        utterance.voice = voice;
        utterance.lang = voice.lang || speechCode;
        utterance.rate = this.currentOpts.rate ?? 1;
        utterance.pitch = this.currentOpts.pitch ?? 1;
        utterance.volume = this.currentOpts.volume ?? 1;
        utterance.onend = () => {
          if (seq === this.sessionSeq && this.state === 'speaking') {
            speakChunk(idx + 1);
          }
        };
        utterance.onerror = () => {
          if (seq === this.sessionSeq) {
            this.state = 'error';
            this.error = 'Speech playback interrupted.';
            this.emit();
          }
        };
        window.speechSynthesis.speak(utterance);
      };

      speakChunk(startIdx);
    } catch {
      this.state = 'error';
      this.error = 'Could not start speech synthesis.';
      this.emit();
    }
  }

  speak(text: string, opts: { language: VoiceLanguage; voiceUri?: string | null; rate?: number; pitch?: number; volume?: number }) {
    const speechCode = VOICE_LANGUAGES.find((l) => l.id === opts.language)?.speechCode || 'en-IN';
    const chunks = splitForSpeech(text, SPEECH_CHUNK_SIZE, speechCode);
    if (!chunks.length) return;
    this.chunks = chunks;
    this.lastText = text;
    this.currentOpts = opts;
    this.speakFrom(0);
  }

  pause() {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window && this.state === 'speaking') {
      try {
        window.speechSynthesis.pause();
        this.state = 'paused';
        this.emit();
      } catch {
        this.stop();
      }
    }
  }

  resume() {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window && this.state === 'paused') {
      try {
        window.speechSynthesis.resume();
        this.state = 'speaking';
        this.emit();
      } catch {
        this.speakFrom(this.index);
      }
    }
  }

  stop() {
    this.sessionSeq++;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        /* Nothing to stop. */
      }
    }
    this.state = 'idle';
    this.index = 0;
    this.emit();
  }

  repeat() {
    if (this.lastText) this.speakFrom(0);
  }

  nextChunk() {
    if (this.index + 1 < this.chunks.length) this.speakFrom(this.index + 1);
  }

  previousChunk() {
    if (this.index > 0) this.speakFrom(this.index - 1);
  }
}

export const voiceSpeechController = new VoiceSpeechController();
