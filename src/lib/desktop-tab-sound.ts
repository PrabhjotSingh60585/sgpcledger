/**
 * SGPC Ledger Desktop 6.0 — First-Party Tab-Opening Signature Audio Service
 *
 * Nonblocking desktop-only audio cue for user-initiated, authorized,
 * committed tab/slide navigation. Defaults to OFF and never blocks navigation.
 */

export interface TabSoundPlayParams {
  intentId: string;
  previousDestination: string;
  nextDestination: string;
  userInitiated: boolean;
  enabled: boolean;
}

const SOUND_ASSET_PATH = '/audio/sgpc-tab-open-signature.wav';
const MIN_BURST_INTERVAL_MS = 200;

class DesktopTabSoundService {
  private audioCtx: AudioContext | null = null;
  private decodedBuffer: AudioBuffer | null = null;
  private loadingPromise: Promise<AudioBuffer | null> | null = null;
  private activeSource: AudioBufferSourceNode | null = null;
  private lastStartMs = 0;
  private seenIntentIds = new Set<string>();
  private unloadBound = false;

  private isTrustedDesktopVisible(): boolean {
    if (typeof window === 'undefined' || typeof document === 'undefined') return false;
    if (document.documentElement?.dataset?.sgpcDesktop !== '1') return false;
    if (document.visibilityState !== 'visible') return false;
    if (typeof document.hasFocus === 'function' && !document.hasFocus()) return false;
    return true;
  }

  private bindUnload(): void {
    if (this.unloadBound || typeof window === 'undefined') return;
    this.unloadBound = true;
    window.addEventListener('beforeunload', () => this.stopAll());
  }

  private async ensureBuffer(): Promise<AudioBuffer | null> {
    if (this.decodedBuffer) return this.decodedBuffer;
    if (this.loadingPromise) return this.loadingPromise;

    this.loadingPromise = (async () => {
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return null;
        if (!this.audioCtx) {
          this.audioCtx = new AudioCtx();
        }
        const res = await fetch(SOUND_ASSET_PATH, { cache: 'force-cache' });
        if (!res.ok) return null;
        const arr = await res.arrayBuffer();
        const decoded = await this.audioCtx.decodeAudioData(arr);
        this.decodedBuffer = decoded;
        return decoded;
      } catch {
        return null;
      } finally {
        this.loadingPromise = null;
      }
    })();

    return this.loadingPromise;
  }

  public stopAll(): void {
    if (this.activeSource) {
      try {
        this.activeSource.stop();
        this.activeSource.disconnect();
      } catch {
        // Ignore already stopped source
      }
      this.activeSource = null;
    }
  }

  public async playTabOpenSignature(params: TabSoundPlayParams): Promise<boolean> {
    if (!params.enabled || !params.userInitiated) return false;
    if (params.previousDestination === params.nextDestination) return false;
    if (!this.isTrustedDesktopVisible()) return false;
    if (this.seenIntentIds.has(params.intentId)) return false;

    const now = Date.now();
    if (now - this.lastStartMs < MIN_BURST_INTERVAL_MS) {
      return false;
    }

    this.bindUnload();
    this.seenIntentIds.add(params.intentId);
    if (this.seenIntentIds.size > 64) {
      const first = this.seenIntentIds.values().next().value;
      if (first) this.seenIntentIds.delete(first);
    }

    try {
      const buffer = await this.ensureBuffer();
      if (!buffer || !this.audioCtx) return false;
      if (this.audioCtx.state === 'suspended') {
        await this.audioCtx.resume().catch(() => {});
      }
      if (this.audioCtx.state !== 'running') return false;

      this.stopAll();
      const source = this.audioCtx.createBufferSource();
      source.buffer = buffer;
      source.connect(this.audioCtx.destination);
      source.onended = () => {
        if (this.activeSource === source) {
          this.activeSource = null;
        }
      };
      this.lastStartMs = Date.now();
      this.activeSource = source;
      source.start(0);
      return true;
    } catch {
      return false;
    }
  }
}

let singleton: DesktopTabSoundService | null = null;

export function getDesktopTabSoundService(): DesktopTabSoundService {
  if (!singleton) {
    singleton = new DesktopTabSoundService();
  }
  return singleton;
}
