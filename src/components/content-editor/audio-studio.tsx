'use client';

import * as React from 'react';
import {
  AudioLines,
  CheckCircle2,
  Download,
  FolderPlus,
  Mic,
  MicOff,
  Pause,
  Play,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import {
  getMediaBlob,
  listMediaBlobs,
  saveMediaBlob,
  type StoredMediaSummary,
} from '@/lib/video-editor-idb';

function encodeWav16Bit(audioBuffer: AudioBuffer): Blob {
  const numChannels = audioBuffer.numberOfChannels;
  const sampleRate = audioBuffer.sampleRate;
  const format = 1; // PCM
  const bitDepth = 16;
  const bytesPerSample = bitDepth / 8;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = audioBuffer.length * blockAlign;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, format, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitDepth, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  const channels: Float32Array[] = [];
  for (let ch = 0; ch < numChannels; ch += 1) {
    channels.push(audioBuffer.getChannelData(ch));
  }

  let offset = 44;
  for (let i = 0; i < audioBuffer.length; i += 1) {
    for (let ch = 0; ch < numChannels; ch += 1) {
      const sample = Math.max(-1, Math.min(1, channels[ch][i] || 0));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }
  return new Blob([buffer], { type: 'audio/wav' });
}

interface AudioStudioProps {
  onAssetSaved?: () => void;
  onUseInEditor?: (assetKey: string) => void;
}

export function AudioStudio({ onAssetSaved, onUseInEditor }: AudioStudioProps) {
  const [sourceName, setSourceName] = React.useState('');
  const [duration, setDuration] = React.useState(0);
  const [trimStart, setTrimStart] = React.useState(0);
  const [trimEnd, setTrimEnd] = React.useState(0);
  const [gainPct, setGainPct] = React.useState(100);
  const [fadeIn, setFadeIn] = React.useState(0.2);
  const [fadeOut, setFadeOut] = React.useState(0.3);
  const [speed, setSpeed] = React.useState(1);
  const [highPass, setHighPass] = React.useState(true);
  const [voiceBoost, setVoiceBoost] = React.useState(false);
  const [normalize, setNormalize] = React.useState(true);
  const [recording, setRecording] = React.useState(false);
  const [playing, setPlaying] = React.useState(false);
  const [rendering, setRendering] = React.useState(false);
  const [statusMsg, setStatusMsg] = React.useState('');
  const [libraryAudios, setLibraryAudios] = React.useState<StoredMediaSummary[]>([]);
  const [lastSavedAssetKey, setLastSavedAssetKey] = React.useState('');

  const decodedBufferRef = React.useRef<AudioBuffer | null>(null);
  const waveformCanvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const playCtxRef = React.useRef<AudioContext | null>(null);
  const playSourceRef = React.useRef<AudioBufferSourceNode | null>(null);
  const micRecorderRef = React.useRef<MediaRecorder | null>(null);

  const refreshLibraryAudios = React.useCallback(async () => {
    try {
      const list = await listMediaBlobs();
      setLibraryAudios(list.filter((a) => a.type.startsWith('audio/')));
    } catch {
      setLibraryAudios([]);
    }
  }, []);

  React.useEffect(() => {
    void refreshLibraryAudios();
    return () => {
      if (playSourceRef.current) {
        try { playSourceRef.current.stop(); } catch { /* ignore */ }
      }
      if (playCtxRef.current && playCtxRef.current.state !== 'closed') {
        void playCtxRef.current.close().catch(() => {});
      }
    };
  }, [refreshLibraryAudios]);

  const drawWaveform = React.useCallback(() => {
    const canvas = waveformCanvasRef.current;
    const buf = decodedBufferRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.fillStyle = '#071120';
    ctx.fillRect(0, 0, w, h);

    // Center line
    ctx.strokeStyle = 'rgba(148,163,184,0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();

    if (!buf) {
      ctx.fillStyle = '#64748b';
      ctx.font = '600 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Record voice-over or load an audio file to inspect waveform', w / 2, h / 2);
      return;
    }

    const data = buf.getChannelData(0);
    const step = Math.max(1, Math.floor(data.length / w));
    const amp = h / 2 - 12;

    for (let x = 0; x < w; x += 1) {
      let min = 1;
      let max = -1;
      const startIdx = x * step;
      for (let i = 0; i < step; i += 1) {
        const s = data[startIdx + i] || 0;
        if (s < min) min = s;
        if (s > max) max = s;
      }
      const sec = (x / w) * buf.duration;
      const active = sec >= trimStart && sec <= trimEnd;
      ctx.fillStyle = active ? '#38bdf8' : 'rgba(100,116,139,0.35)';
      ctx.fillRect(x, h / 2 + min * amp, 1, Math.max(2, (max - min) * amp));
    }

    // Trim markers
    const sx = (trimStart / Math.max(0.01, buf.duration)) * w;
    const ex = (trimEnd / Math.max(0.01, buf.duration)) * w;
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(sx, 0, 2, h);
    ctx.fillRect(ex - 2, 0, 2, h);
  }, [trimEnd, trimStart]);

  React.useEffect(() => {
    drawWaveform();
  }, [drawWaveform]);

  const stopPlayback = React.useCallback(() => {
    if (playSourceRef.current) {
      try { playSourceRef.current.stop(); } catch { /* ignore */ }
      playSourceRef.current = null;
    }
    setPlaying(false);
  }, []);

  const loadAudioBlob = async (blob: Blob, label: string) => {
    stopPlayback();
    try {
      const AudioCtxCtor =
        window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtxCtor) throw new Error('Web Audio API is unavailable in this browser.');
      const ctx = new AudioCtxCtor();
      const ab = await blob.arrayBuffer();
      const decoded = await ctx.decodeAudioData(ab.slice(0));
      await ctx.close();
      decodedBufferRef.current = decoded;
      const dur = Number(decoded.duration.toFixed(2));
      setSourceName(label);
      setDuration(dur);
      setTrimStart(0);
      setTrimEnd(dur);
      drawWaveform();
      setStatusMsg(`Loaded "${label}" (${dur.toFixed(2)}s · ${decoded.sampleRate} Hz · ${decoded.numberOfChannels} ch).`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? `Unable to decode audio: ${err.message}` : 'Audio decode failed.');
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    void loadAudioBlob(file, file.name);
  };

  const handleLoadFromLibrary = async (asset: StoredMediaSummary) => {
    try {
      const entry = await getMediaBlob(asset.key);
      if (!entry?.blob) throw new Error('Local audio blob is missing.');
      await loadAudioBlob(entry.blob, entry.name);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Unable to load library audio.');
    }
  };

  const toggleRecord = async () => {
    if (recording && micRecorderRef.current) {
      micRecorderRef.current.stop();
      setRecording(false);
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setStatusMsg('Microphone recording is not supported in this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      micRecorderRef.current = rec;
      const chunks: BlobPart[] = [];
      rec.ondataavailable = (ev) => { if (ev.data.size > 0) chunks.push(ev.data); };
      rec.onstop = () => {
        stream.getTracks().forEach((tr) => tr.stop());
        const blob = new Blob(chunks, { type: 'audio/webm' });
        const fname = `StudioVoice_${new Date().toISOString().slice(11, 19).replace(/:/g, '-')}.webm`;
        void loadAudioBlob(blob, fname);
      };
      rec.start();
      setRecording(true);
      setStatusMsg('Recording microphone… Click "Stop Recording" when ready.');
    } catch (err) {
      setStatusMsg(`Microphone access denied: ${err instanceof Error ? err.message : 'Permission required'}`);
    }
  };

  const computeEffectiveGain = (buf: AudioBuffer): number => {
    let baseGain = Math.max(0.01, gainPct / 100);
    if (!normalize) return baseGain;
    let peak = 0;
    const startIdx = Math.floor(trimStart * buf.sampleRate);
    const endIdx = Math.min(buf.length, Math.ceil(trimEnd * buf.sampleRate));
    for (let ch = 0; ch < buf.numberOfChannels; ch += 1) {
      const d = buf.getChannelData(ch);
      for (let i = startIdx; i < endIdx; i += 1) {
        const v = Math.abs(d[i]);
        if (v > peak) peak = v;
      }
    }
    if (peak > 0.001) {
      const normFactor = Math.min(3.5, 0.89 / peak);
      baseGain *= normFactor;
    }
    return Math.min(4, baseGain);
  };

  const renderProcessedBuffer = async (): Promise<AudioBuffer> => {
    const srcBuf = decodedBufferRef.current;
    if (!srcBuf) throw new Error('Load or record an audio clip first.');
    const safeStart = Math.max(0, Math.min(srcBuf.duration - 0.05, trimStart));
    const safeEnd = Math.max(safeStart + 0.05, Math.min(srcBuf.duration, trimEnd));
    const sliceDur = safeEnd - safeStart;
    const outDur = Math.max(0.05, sliceDur / Math.max(0.5, Math.min(2, speed)));
    const outFrames = Math.max(1, Math.ceil(outDur * srcBuf.sampleRate));
    const offline = new OfflineAudioContext(srcBuf.numberOfChannels, outFrames, srcBuf.sampleRate);

    const source = offline.createBufferSource();
    source.buffer = srcBuf;
    source.playbackRate.value = Math.max(0.5, Math.min(2, speed));

    let node: AudioNode = source;
    if (highPass) {
      const hp = offline.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 85;
      node.connect(hp);
      node = hp;
    }
    if (voiceBoost) {
      const boost = offline.createBiquadFilter();
      boost.type = 'peaking';
      boost.frequency.value = 2800;
      boost.Q.value = 1.2;
      boost.gain.value = 4.5;
      node.connect(boost);
      node = boost;
    }

    const gain = offline.createGain();
    const targetGain = computeEffectiveGain(srcBuf);
    const fi = Math.min(fadeIn, outDur / 2.2);
    const fo = Math.min(fadeOut, outDur / 2.2);
    gain.gain.setValueAtTime(fi > 0 ? 0.0001 : targetGain, 0);
    if (fi > 0) gain.gain.linearRampToValueAtTime(targetGain, fi);
    if (fo > 0) {
      gain.gain.setValueAtTime(targetGain, Math.max(fi, outDur - fo));
      gain.gain.linearRampToValueAtTime(0.0001, outDur);
    }

    node.connect(gain);
    gain.connect(offline.destination);
    source.start(0, safeStart, sliceDur);
    return offline.startRendering();
  };

  const togglePreview = async () => {
    if (playing) {
      stopPlayback();
      return;
    }
    if (!decodedBufferRef.current) {
      setStatusMsg('Load or record an audio file first.');
      return;
    }
    try {
      const processed = await renderProcessedBuffer();
      const AudioCtxCtor =
        window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtxCtor) throw new Error('Web Audio API unavailable.');
      if (!playCtxRef.current || playCtxRef.current.state === 'closed') {
        playCtxRef.current = new AudioCtxCtor();
      }
      if (playCtxRef.current.state === 'suspended') {
        await playCtxRef.current.resume();
      }
      const src = playCtxRef.current.createBufferSource();
      src.buffer = processed;
      src.connect(playCtxRef.current.destination);
      src.onended = () => setPlaying(false);
      playSourceRef.current = src;
      src.start();
      setPlaying(true);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Preview failed.');
    }
  };

  const exportWav = async (saveToLibrary: boolean) => {
    setRendering(true);
    try {
      const processed = await renderProcessedBuffer();
      const wavBlob = encodeWav16Bit(processed);
      const base = (sourceName || 'sgpc-audio').replace(/\.[^.]+$/, '').replace(/[^a-z0-9-_]+/gi, '_').slice(0, 50);
      const fileName = `${base}_mastered.wav`;
      if (saveToLibrary) {
        const key = `aud-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}-${fileName}`;
        await saveMediaBlob(key, wavBlob, fileName);
        setLastSavedAssetKey(key);
        onAssetSaved?.();
        await refreshLibraryAudios();
        setStatusMsg(`Saved mastered audio "${fileName}" (${(wavBlob.size / 1024).toFixed(0)} KB) to Media Library.`);
      } else {
        const dlUrl = URL.createObjectURL(wavBlob);
        const a = document.createElement('a');
        a.href = dlUrl;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(dlUrl), 3000);
        setStatusMsg(`Downloaded "${fileName}" (${(wavBlob.size / 1024).toFixed(0)} KB · 16-bit PCM WAV).`);
      }
    } catch (err) {
      setStatusMsg(err instanceof Error ? `Audio export failed: ${err.message}` : 'Audio export failed.');
    } finally {
      setRendering(false);
    }
  };

  return (
    <section className="rounded-2xl border bg-card p-5 md:p-6 space-y-5">
      <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
            <AudioLines className="h-3 w-3" /> Audio &amp; Voice Studio
          </div>
          <h2 className="mt-1 text-xl font-bold">Waveform Trim, Voice EQ &amp; WAV Mastering</h2>
          <p className="text-sm text-muted-foreground">
            Real Web Audio API processing — record, trim, remove rumble, boost speech clarity, normalize volume, and export 16-bit PCM WAV directly to the Media Library.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" disabled={rendering || !duration} onClick={() => void exportWav(true)} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/10 px-3 text-xs font-semibold text-sky-700 hover:bg-sky-500/20 dark:text-sky-300 disabled:opacity-50">
            <FolderPlus className="h-3.5 w-3.5" /> {rendering ? 'Rendering…' : 'Save WAV to Library'}
          </button>
          <button type="button" disabled={rendering || !duration} onClick={() => void exportWav(false)} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground disabled:opacity-50">
            <Download className="h-3.5 w-3.5" /> Export WAV
          </button>
        </div>
      </div>

      {statusMsg && (
        <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-4 py-2 text-xs text-emerald-800 dark:text-emerald-200">
          <span className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 shrink-0" />{statusMsg}</span>
          <div className="flex items-center gap-2">
            {lastSavedAssetKey && onUseInEditor && (
              <button type="button" onClick={() => onUseInEditor(lastSavedAssetKey)} className="rounded bg-primary px-2 py-0.5 font-semibold text-primary-foreground">
                Use in Video Editor →
              </button>
            )}
            <button type="button" onClick={() => setStatusMsg('')} aria-label="Dismiss"><X className="h-3.5 w-3.5" /></button>
          </div>
        </div>
      )}

      {/* Input toolbar */}
      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={() => void toggleRecord()}
          className={`inline-flex h-10 items-center gap-2 rounded-xl px-4 text-xs font-bold transition ${recording ? 'bg-rose-600 text-white animate-pulse' : 'border bg-emerald-500/10 border-emerald-500/30 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300'}`}
        >
          {recording ? <><MicOff className="h-4 w-4" /> Stop Recording</> : <><Mic className="h-4 w-4" /> Record Voice-Over</>}
        </button>
        <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border px-4 text-xs font-semibold hover:bg-muted">
          <Upload className="h-4 w-4" /> Load Audio File
          <input type="file" accept="audio/*" className="sr-only" onChange={handleFileUpload} />
        </label>
        <button
          type="button"
          disabled={!duration}
          onClick={() => void togglePreview()}
          className="inline-flex h-10 items-center gap-2 rounded-xl bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900 disabled:opacity-40"
        >
          {playing ? <><Pause className="h-4 w-4" /> Stop Preview</> : <><Play className="h-4 w-4" /> Preview Processed</>}
        </button>
        {sourceName && (
          <span className="text-xs font-medium text-muted-foreground">
            Active: <strong>{sourceName}</strong> ({duration.toFixed(2)}s)
          </span>
        )}
      </div>

      {/* Waveform Canvas */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-bold text-muted-foreground">Presets:</span>
          {[
            { label: 'Podcast Voice', apply: () => { setHighPass(true); setVoiceBoost(true); setNormalize(true); setFadeIn(0.2); setFadeOut(0.4); setGainPct(105); setSpeed(1); } },
            { label: 'Assembly Announcement', apply: () => { setHighPass(true); setVoiceBoost(true); setNormalize(true); setFadeIn(0.1); setFadeOut(0.3); setGainPct(120); setSpeed(0.95); } },
            { label: 'Music Bed', apply: () => { setHighPass(false); setVoiceBoost(false); setNormalize(false); setFadeIn(1.2); setFadeOut(1.5); setGainPct(65); setSpeed(1); } },
            { label: 'Flat / Raw', apply: () => { setHighPass(false); setVoiceBoost(false); setNormalize(false); setFadeIn(0); setFadeOut(0); setGainPct(100); setSpeed(1); } },
          ].map((preset) => (
            <button key={preset.label} type="button" onClick={preset.apply} className="rounded-lg border px-2.5 py-1 text-[11px] font-semibold hover:border-primary hover:bg-muted">
              {preset.label}
            </button>
          ))}
        </div>
        {duration > 0 && (() => {
          const outSec = Math.max(0.05, (trimEnd - trimStart) / Math.max(0.5, speed));
          const sr = decodedBufferRef.current?.sampleRate || 48000;
          const ch = decodedBufferRef.current?.numberOfChannels || 1;
          const estKb = Math.round((44 + outSec * sr * ch * 2) / 1024);
          return (
            <span className="font-mono text-[11px] text-muted-foreground">
              Output: <strong>{outSec.toFixed(2)}s</strong> · ~{estKb >= 1024 ? `${(estKb / 1024).toFixed(2)} MB` : `${estKb} KB`} WAV
            </span>
          );
        })()}
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-800 bg-[#071120] p-3">
        <canvas ref={waveformCanvasRef} width={980} height={170} className="w-full h-[170px] block" />
      </div>

      {/* Controls */}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4 text-xs">
        <div className="rounded-xl border p-3.5 space-y-2.5">
          <p className="font-bold uppercase tracking-wider text-muted-foreground text-[10px]">Trim Range</p>
          <label className="block space-y-1">
            <span className="flex justify-between"><span>Start</span><span>{trimStart.toFixed(2)}s</span></span>
            <input type="range" min="0" max={Math.max(0.1, duration)} step="0.05" value={trimStart} disabled={!duration} onChange={(e) => setTrimStart(Math.min(Number(e.target.value), Math.max(0, trimEnd - 0.1)))} className="w-full accent-primary" />
          </label>
          <label className="block space-y-1">
            <span className="flex justify-between"><span>End</span><span>{trimEnd.toFixed(2)}s</span></span>
            <input type="range" min="0" max={Math.max(0.1, duration)} step="0.05" value={trimEnd} disabled={!duration} onChange={(e) => setTrimEnd(Math.max(Number(e.target.value), trimStart + 0.1))} className="w-full accent-primary" />
          </label>
        </div>

        <div className="rounded-xl border p-3.5 space-y-2.5">
          <p className="font-bold uppercase tracking-wider text-muted-foreground text-[10px]"><Volume2 className="inline h-3 w-3 mr-1" />Level &amp; Speed</p>
          <label className="block space-y-1">
            <span className="flex justify-between"><span>Gain</span><span>{gainPct}%</span></span>
            <input type="range" min="20" max="200" value={gainPct} onChange={(e) => setGainPct(Number(e.target.value))} className="w-full accent-primary" />
          </label>
          <label className="block space-y-1">
            <span className="flex justify-between"><span>Speed</span><span>{speed.toFixed(2)}x</span></span>
            <input type="range" min="0.75" max="1.5" step="0.05" value={speed} onChange={(e) => setSpeed(Number(e.target.value))} className="w-full accent-primary" />
          </label>
        </div>

        <div className="rounded-xl border p-3.5 space-y-2.5">
          <p className="font-bold uppercase tracking-wider text-muted-foreground text-[10px]">Fades</p>
          <label className="block space-y-1">
            <span className="flex justify-between"><span>Fade In</span><span>{fadeIn.toFixed(1)}s</span></span>
            <input type="range" min="0" max="3" step="0.1" value={fadeIn} onChange={(e) => setFadeIn(Number(e.target.value))} className="w-full accent-primary" />
          </label>
          <label className="block space-y-1">
            <span className="flex justify-between"><span>Fade Out</span><span>{fadeOut.toFixed(1)}s</span></span>
            <input type="range" min="0" max="3" step="0.1" value={fadeOut} onChange={(e) => setFadeOut(Number(e.target.value))} className="w-full accent-primary" />
          </label>
        </div>

        <div className="rounded-xl border p-3.5 space-y-2">
          <p className="font-bold uppercase tracking-wider text-muted-foreground text-[10px]">Voice Processing</p>
          <label className="flex items-center justify-between gap-2">
            <span>High-Pass Rumble Cut (85 Hz)</span>
            <input type="checkbox" checked={highPass} onChange={(e) => setHighPass(e.target.checked)} className="accent-primary" />
          </label>
          <label className="flex items-center justify-between gap-2">
            <span>Vocal Clarity Boost (2.8 kHz)</span>
            <input type="checkbox" checked={voiceBoost} onChange={(e) => setVoiceBoost(e.target.checked)} className="accent-primary" />
          </label>
          <label className="flex items-center justify-between gap-2">
            <span>Normalize Peak (-1 dBFS)</span>
            <input type="checkbox" checked={normalize} onChange={(e) => setNormalize(e.target.checked)} className="accent-primary" />
          </label>
        </div>
      </div>

      {/* Load from Media Library */}
      {libraryAudios.length > 0 && (
        <div className="space-y-2 border-t pt-4">
          <p className="text-xs font-bold text-muted-foreground">Load Audio from Media Library ({libraryAudios.length})</p>
          <div className="flex flex-wrap gap-2">
            {libraryAudios.map((a) => (
              <button
                key={a.key}
                type="button"
                onClick={() => void handleLoadFromLibrary(a)}
                className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold hover:border-primary hover:bg-muted"
              >
                <AudioLines className="h-3.5 w-3.5 text-emerald-600" /> {a.name}
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
