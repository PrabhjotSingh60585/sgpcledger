'use client';

import * as React from 'react';
import { usePathname, useRouter } from 'next/navigation';
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Ear,
  Globe2,
  Mic,
  ShieldCheck,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { useLanguage } from '@/context/language-context';
import { useData } from '@/context/data-context';
import { useFirestore } from '@/firebase';
import { useNextgenCapabilities } from '@/hooks/use-nextgen-capabilities';
import { exportScreen } from '@/lib/nextgen/voice-export';
import { readAloudText, splitForSpeech } from '@/lib/nextgen/voice-speech';
import { logVoiceCommand } from '@/lib/nextgen/voice-audit';
import {
  readVoicePrefs,
  takePendingVoiceCommand,
  writeVoicePrefs,
  VOICE_COMMAND_EVENT,
  type VoicePrefs,
} from '@/lib/nextgen/voice-prefs';
import {
  VOICE_LANGUAGES,
  parseVoiceCommand,
  voiceExample,
  type VoiceLanguage,
  type VoiceParseResult,
} from '@/lib/nextgen/voice-intents';

interface SpeechResultAlternative {
  transcript: string;
}

interface SpeechResultEvent {
  resultIndex: number;
  results: ArrayLike<ArrayLike<SpeechResultAlternative> & { isFinal?: boolean }>;
}

interface SpeechErrorEvent {
  error?: string;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechResultEvent) => void) | null;
  onerror: ((event: SpeechErrorEvent) => void) | null;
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

export function FloatingVoiceControl({
  isOpen,
  onClose,
  position,
}: {
  isOpen: boolean;
  onClose: () => void;
  position: { x: number; y: number };
}) {
  const router = useRouter();
  const pathname = usePathname();
  const { toast } = useToast();
  const { setLanguage } = useLanguage();
  const { flags } = useNextgenCapabilities();
  const { currentUser, currentUserProfile } = useData();
  const db = useFirestore();
  const cardRef = React.useRef<HTMLDivElement>(null);
  const recognitionRef = React.useRef<SpeechRecognitionLike | null>(null);

  const [prefs, setPrefs] = React.useState<VoicePrefs>(() => readVoicePrefs());
  const [listening, setListening] = React.useState(false);
  const [pushToTalk, setPushToTalk] = React.useState(false);
  const [transcript, setTranscript] = React.useState('');
  const [interim, setInterim] = React.useState('');
  const [parsed, setParsed] = React.useState<VoiceParseResult | null>(null);
  const [micError, setMicError] = React.useState<string | null>(null);
  const [dragOffset, setDragOffset] = React.useState({ x: 0, y: 0 });
  const [style, setStyle] = React.useState<React.CSSProperties>({ opacity: 0 });
  const [speaking, setSpeaking] = React.useState(false);
  const [pendingConfirm, setPendingConfirm] = React.useState(false);
  const [isMobile, setIsMobile] = React.useState(false);
  const [expanded, setExpanded] = React.useState(false);
  const [aiRouted, setAiRouted] = React.useState(false);

  const { language, wakeWord, speakReplies, minimized, compact } = prefs;

  const updatePrefs = React.useCallback((change: Partial<VoicePrefs>) => {
    setPrefs((previous) => {
      const next = { ...previous, ...change };
      writeVoicePrefs(next);
      return next;
    });
  }, []);

  const activeSpeechCode = React.useMemo(
    () => VOICE_LANGUAGES.find((item) => item.id === language)?.speechCode || 'en-IN',
    [language]
  );

  const speechSupported = React.useMemo(() => Boolean(getSpeechConstructor()), []);

  React.useEffect(() => {
    setPrefs(readVoicePrefs());
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const query = window.matchMedia('(max-width: 767px)');
    const sync = () => setIsMobile(query.matches);
    sync();
    query.addEventListener('change', sync);
    return () => query.removeEventListener('change', sync);
  }, []);

  React.useLayoutEffect(() => {
    if (!isOpen) return;
    const timer = setTimeout(() => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const w = cardRef.current?.offsetWidth || 390;
      const h = cardRef.current?.offsetHeight || 380;
      let left = vw - position.x - w - 84 + dragOffset.x;
      let top = vh - position.y - h + dragOffset.y;
      left = Math.max(12, Math.min(left, vw - w - 12));
      top = Math.max(12, Math.min(top, vh - h - 12));
      setStyle({ top: `${top}px`, left: `${left}px`, opacity: 1 });
    }, 0);
    return () => clearTimeout(timer);
  }, [isOpen, position.x, position.y, dragOffset.x, dragOffset.y, minimized, expanded, isMobile, compact]);

  const stopSpeaking = React.useCallback(() => {
    try {
      window.speechSynthesis?.cancel();
    } catch {
      /* Nothing to stop. */
    }
    setSpeaking(false);
  }, []);

  const speak = React.useCallback(
    (text: string) => {
      if (!speakReplies || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
      const chunks = splitForSpeech(text);
      if (chunks.length === 0) return;
      try {
        window.speechSynthesis.cancel();
        chunks.forEach((chunk, index) => {
          const utterance = new SpeechSynthesisUtterance(chunk);
          utterance.lang = activeSpeechCode;
          utterance.rate = 1;
          const match = window.speechSynthesis
            .getVoices()
            .find((voice) => voice.lang?.toLowerCase().startsWith(activeSpeechCode.slice(0, 2).toLowerCase()));
          if (match) utterance.voice = match;
          if (index === 0) utterance.onstart = () => setSpeaking(true);
          if (index === chunks.length - 1) {
            utterance.onend = () => setSpeaking(false);
            utterance.onerror = () => setSpeaking(false);
          }
          window.speechSynthesis.speak(utterance);
        });
      } catch {
        /* Speech output is optional. */
      }
    },
    [activeSpeechCode, speakReplies]
  );

  React.useEffect(() => {
    return () => {
      try {
        window.speechSynthesis?.cancel();
      } catch {
        /* Nothing to stop. */
      }
    };
  }, []);

  /**
   * Only a phrase the local list cannot match is sent to the AI Connect
   * router. The server may answer with one allowlisted screen, never a route.
   */
  const routeWithAi = React.useCallback(
    async (text: string, local: VoiceParseResult) => {
      if (local.status !== 'unclear') return;
      try {
        const token = await currentUser?.getIdToken?.();
        if (!token) return;
        const response = await fetch('/api/ai/voice', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ transcript: text, language, pathname }),
        });
        if (!response.ok) return;
        const data = (await response.json()) as { routedBy?: string; result?: VoiceParseResult };
        if (data?.routedBy === 'ai' && data.result?.status === 'ready') {
          setParsed(data.result);
          setAiRouted(true);
          speak(data.result.spokenReply || data.result.message);
        }
      } catch {
        /* The local answer stands. */
      }
    },
    [currentUser, language, pathname, speak]
  );

  const evaluate = React.useCallback(
    (text: string) => {
      setTranscript(text);
      setPendingConfirm(false);
      setAiRouted(false);
      const trimmed = text.trim();
      if (!trimmed) {
        setParsed(null);
        return;
      }
      const result = parseVoiceCommand(trimmed, language, { pathname, moduleLabel: null });
      setParsed(result);
      if (result.status === 'ready' && result.spokenReply) speak(result.spokenReply);
      void routeWithAi(trimmed, result);
    },
    [language, pathname, routeWithAi, speak]
  );

  const stopListening = React.useCallback((finalText?: string) => {
    try {
      recognitionRef.current?.stop();
    } catch {
      /* Already stopped. */
    }
    recognitionRef.current = null;
    setListening(false);
    setPushToTalk(false);
    setInterim('');
    if (finalText) evaluate(finalText);
  }, [evaluate]);

  const startListening = React.useCallback(
    (mode: 'toggle' | 'push') => {
      setMicError(null);
      const SpeechCtor = getSpeechConstructor();
      if (!SpeechCtor) {
        setMicError('This browser cannot capture speech. Type the command below instead.');
        return;
      }
      try {
        recognitionRef.current?.stop();
      } catch {
        /* Fine. */
      }
      try {
        const recognition = new SpeechCtor();
        recognition.lang = activeSpeechCode;
        recognition.interimResults = true;
        recognition.continuous = false;
        recognition.maxAlternatives = 1;
        recognition.onresult = (event) => {
          let finalText = '';
          let interimText = '';
          for (let index = event.resultIndex; index < event.results.length; index += 1) {
            const result = event.results[index];
            const text = result?.[0]?.transcript || '';
            if (result?.isFinal) finalText += text;
            else interimText += text;
          }
          if (finalText) {
            setInterim('');
            evaluate(finalText);
          } else {
            setInterim(interimText);
          }
        };
        recognition.onerror = (event) => {
          setMicError(
            event.error === 'not-allowed'
              ? 'Microphone permission denied. Allow the microphone or type the command below.'
              : `Speech recognition error: ${event.error || 'unknown'}`
          );
          stopListening();
        };
        recognition.onend = () => {
          setListening(false);
          setPushToTalk(false);
          setInterim('');
        };
        recognitionRef.current = recognition;
        recognition.start();
        setListening(true);
        setPushToTalk(mode === 'push');
      } catch (error) {
        setMicError(error instanceof Error ? error.message : 'Unable to start voice capture.');
        setListening(false);
      }
    },
    [activeSpeechCode, evaluate, stopListening]
  );

  // A wake-word command arrives from the background listener, which runs even
  // when this panel is closed.
  React.useEffect(() => {
    if (!isOpen) return;
    const pending = takePendingVoiceCommand();
    if (pending) {
      setExpanded(true);
      evaluate(pending);
    }
    const onCommand = (event: Event) => {
      const detail = (event as CustomEvent<{ transcript?: string }>).detail;
      const text = String(detail?.transcript || '').trim();
      if (!text) return;
      setExpanded(true);
      evaluate(text);
    };
    window.addEventListener(VOICE_COMMAND_EVENT, onCommand);
    return () => window.removeEventListener(VOICE_COMMAND_EVENT, onCommand);
  }, [isOpen, evaluate]);

  React.useEffect(() => {
    if (!isOpen) {
      stopListening();
      stopSpeaking();
    }
  }, [isOpen, stopListening, stopSpeaking]);

  const audit = React.useCallback(
    (result: VoiceParseResult) => {
      void logVoiceCommand(db, {
        uid: currentUserProfile?.uid || currentUser?.uid || '',
        email: currentUserProfile?.email || currentUser?.email || '',
        role: String(currentUserProfile?.role || ''),
        branchId: currentUserProfile?.branchId || null,
        transcript: result.transcript,
        language: result.language,
        intentId: result.intentId,
        action: result.action,
        href: result.href,
        status: result.status,
        sensitive: result.sensitive,
        source: 'floating',
      });
    },
    [db, currentUser, currentUserProfile]
  );

  const runCommand = React.useCallback(() => {
    if (!parsed || parsed.status !== 'ready') return;

    // A sensitive command asks a second time before it does anything.
    if (parsed.sensitive && !pendingConfirm) {
      setPendingConfirm(true);
      return;
    }
    setPendingConfirm(false);
    audit(parsed);

    if (parsed.action === 'language') {
      const next = parsed.params.appLanguage;
      if (next) setLanguage(next);
      toast({ title: 'Voice language', description: parsed.spokenReply || parsed.message });
      onClose();
      return;
    }

    if (parsed.action === 'export') {
      const main = document.querySelector('main');
      const format = parsed.exportFormat === 'excel' ? 'excel' : 'pdf';
      void (async () => {
        try {
          const result = await exportScreen(main, format, {
            pathname: typeof window === 'undefined' ? undefined : window.location.pathname,
          });
          toast({
            title: `${format === 'excel' ? 'Excel' : 'PDF'} exported`,
            description: `${result.filename} — ${result.rowCount} rows in ${result.tableCount} table${result.tableCount === 1 ? '' : 's'}${
              format === 'pdf' ? ` on ${result.pages} page${result.pages === 1 ? '' : 's'}` : ''
            }.`,
          });
        } catch (error) {
          toast({
            variant: 'destructive',
            title: 'Export failed',
            description: error instanceof Error ? error.message : 'The file could not be generated.',
          });
        }
      })();
      onClose();
      return;
    }

    if (parsed.action === 'read-aloud') {
      const main = document.querySelector('main');
      const text = readAloudText(main?.innerText);
      speak(text || 'There is no readable text on this screen.');
      return;
    }

    const target = parsed.href || parsed.route;
    if (!target) return;
    toast({ title: `Voice action confirmed: ${parsed.label}`, description: `Opening ${target}` });
    if (parsed.steps.length > 0) {
      toast({ title: 'Multi-step command', description: parsed.steps.map((step) => step.label).join(' → ') });
    }
    onClose();
    router.push(target);
  }, [audit, onClose, parsed, pendingConfirm, router, setLanguage, speak, toast]);

  const onHeaderPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    const startX = event.clientX;
    const startY = event.clientY;
    const origin = { ...dragOffset };
    const move = (moveEvent: PointerEvent) => {
      setDragOffset({ x: origin.x + (moveEvent.clientX - startX), y: origin.y + (moveEvent.clientY - startY) });
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  if (!isOpen) return null;

  const voiceAllowed = flags.voice !== false;
  const lastReply = parsed?.spokenReply || parsed?.message || interim || transcript;

  // Phone layout: a short bar that opens the full panel.
  if (isMobile && compact && !expanded) {
    return (
      <div style={style} className="fixed z-50">
        <div className="flex items-center gap-1 rounded-full border border-white/20 bg-indigo-950 py-1 pl-1 pr-2 text-white shadow-2xl">
          <Button
            type="button"
            size="icon"
            onClick={() => startListening('toggle')}
            className={`h-10 w-10 rounded-full ${listening ? 'bg-rose-600 hover:bg-rose-700' : 'bg-indigo-700 hover:bg-indigo-600'}`}
            aria-label={listening ? 'Stop listening' : 'Speak a command'}
          >
            {listening ? <Square className="h-4 w-4" /> : <Mic className={`h-4 w-4 ${listening ? 'animate-pulse' : ''}`} />}
          </Button>
          <button
            type="button"
            onClick={() => setExpanded(true)}
            className="max-w-[150px] text-left"
            aria-label="Open SGPC Voice Assistant"
          >
            <span className="block text-[9px] font-black uppercase tracking-widest text-amber-300">SGPC Voice</span>
            <span className="block truncate text-[11px] text-slate-200">{lastReply || 'Tap to speak'}</span>
          </button>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            onClick={() => setExpanded(true)}
            className="h-8 w-8 rounded-full text-white hover:bg-white/10"
            aria-label="Expand voice assistant"
          >
            <ChevronUp className="h-4 w-4" />
          </Button>
        </div>
      </div>
    );
  }

  if (minimized) {
    return (
      <div style={style} className="fixed z-50">
        <Button
          type="button"
          onClick={() => updatePrefs({ minimized: false })}
          className={`h-12 gap-2 rounded-full px-4 shadow-xl ${listening ? 'bg-rose-600 hover:bg-rose-700' : 'bg-indigo-700 hover:bg-indigo-800'}`}
          title="Open SGPC Voice Assistant"
        >
          <Mic className={`h-4 w-4 ${listening ? 'animate-pulse' : ''}`} />
          <span className="text-xs font-bold">SGPC Voice</span>
          <ChevronUp className="h-3.5 w-3.5" />
        </Button>
      </div>
    );
  }

  return (
    <Card
      ref={cardRef}
      style={style}
      className="fixed z-50 w-[calc(100vw-24px)] max-w-[400px] overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl"
    >
      <CardHeader
        onPointerDown={onHeaderPointerDown}
        className="flex cursor-grab flex-row items-center justify-between bg-gradient-to-r from-indigo-950 via-slate-900 to-indigo-950 px-4 py-3 text-white active:cursor-grabbing"
      >
        <CardTitle className="flex items-center gap-2 text-xs font-black uppercase tracking-wide">
          <Mic className={`h-4 w-4 ${listening ? 'animate-pulse text-rose-400' : 'text-amber-400'}`} />
          <span>SGPC Voice Assistant</span>
        </CardTitle>
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => updatePrefs({ speakReplies: !speakReplies })}
            className="h-7 w-7 rounded-full text-white hover:bg-white/10"
            title={speakReplies ? 'Spoken replies on' : 'Spoken replies off'}
          >
            {speakReplies ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => (isMobile ? setExpanded(false) : updatePrefs({ minimized: true }))}
            className="h-7 w-7 rounded-full text-white hover:bg-white/10"
            title={isMobile ? 'Collapse to the short bar' : 'Minimize'}
          >
            <ChevronDown className="h-4 w-4" />
          </Button>
          <Button variant="ghost" size="icon" onClick={onClose} className="h-7 w-7 rounded-full text-white hover:bg-white/10">
            <X className="h-4 w-4" />
          </Button>
        </div>
      </CardHeader>

      <CardContent className="space-y-3 p-4">
        {!voiceAllowed ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            Voice Control is turned off by an institutional administrator in Settings.
          </div>
        ) : (
          <>
            {!speechSupported && (
              <div className="rounded-xl border border-sky-200 bg-sky-50 p-3 text-[11px] text-sky-900">
                This browser cannot listen to speech. Chrome and Edge can. Type the command below instead.
              </div>
            )}

            <div className="flex items-center gap-2">
              <Select
                value={language}
                onValueChange={(value) => {
                  const nextLanguage = value as VoiceLanguage;
                  updatePrefs({ language: nextLanguage });
                  if (transcript.trim()) setParsed(parseVoiceCommand(transcript, nextLanguage, { pathname }));
                }}
              >
                <SelectTrigger className="h-9 flex-1 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {VOICE_LANGUAGES.map((item) => (
                    <SelectItem key={item.id} value={item.id} className="text-xs">
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                size="sm"
                variant={listening ? 'destructive' : 'default'}
                onPointerDown={() => startListening('push')}
                onPointerUp={() => stopListening()}
                onPointerLeave={() => listening && pushToTalk && stopListening()}
                onClick={() => {
                  if (!pushToTalk) startListening('toggle');
                }}
                className="h-9 shrink-0 gap-1.5"
                title="Hold to talk, or click to start"
              >
                {listening ? <Square className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                {listening ? 'Stop' : 'Speak'}
              </Button>
            </div>

            <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-2.5 py-1.5">
              <span className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600">
                <Ear className="h-3.5 w-3.5" /> Wake word &ldquo;Hey Ledger&rdquo;
              </span>
              <Button
                type="button"
                size="sm"
                variant={wakeWord ? 'default' : 'outline'}
                className="h-6 px-2 text-[10px] font-bold"
                onClick={() => updatePrefs({ wakeWord: !wakeWord })}
              >
                {wakeWord ? 'On' : 'Off'}
              </Button>
            </div>

            {listening && (
              <div className="flex items-center gap-2 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs text-indigo-800">
                <span className="h-2 w-2 animate-ping rounded-full bg-rose-500" />
                <span>Listening ({activeSpeechCode})…</span>
              </div>
            )}

            {interim && <div className="rounded-lg bg-slate-50 px-3 py-2 text-[11px] italic text-slate-600">{interim}</div>}

            {micError && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-800">{micError}</div>
            )}

            <Input
              value={transcript}
              onChange={(event) => {
                setTranscript(event.target.value);
                setPendingConfirm(false);
                setParsed(parseVoiceCommand(event.target.value, language, { pathname }));
              }}
              placeholder={`Try: "${voiceExample(language, 'fees')}"`}
              className="h-9 text-xs"
            />

            {speaking && (
              <div className="flex items-center justify-between gap-2 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-[11px] text-indigo-900">
                <span className="flex items-center gap-1.5 font-semibold">
                  <Volume2 className="h-3.5 w-3.5" /> Reading aloud
                </span>
                <Button type="button" size="sm" variant="outline" className="h-6 px-2 text-[10px]" onClick={stopSpeaking}>
                  Stop
                </Button>
              </div>
            )}

            {parsed && parsed.status === 'ready' && (
              <div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 font-semibold text-emerald-900">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                    {parsed.label}
                  </span>
                  <Badge variant="outline" className="bg-white text-[10px]">
                    {parsed.sensitive ? 'Confirm required' : aiRouted ? 'AI matched' : 'Read only'}
                  </Badge>
                </div>
                <p className="text-[11px] text-emerald-800">{parsed.message}</p>
                {parsed.action === 'multi' && (
                  <ol className="list-decimal space-y-0.5 pl-4 text-[11px] text-emerald-800">
                    {parsed.steps.map((step) => (
                      <li key={`${step.intentId}-${step.href}`}>{step.label}</li>
                    ))}
                  </ol>
                )}

                {pendingConfirm && (
                  <div className="rounded-lg border border-amber-300 bg-amber-50 p-2.5 text-[11px] text-amber-900">
                    <div className="font-bold">This command needs a second check.</div>
                    <div className="mt-0.5">
                      It opens {parsed.label}
                      {parsed.href && parsed.href !== parsed.route ? ` with ${parsed.href.split('?')[1] || 'filters'}` : ''}. It
                      does not pay, approve or post anything.
                    </div>
                    <div className="mt-2 flex gap-2">
                      <Button size="sm" className="h-7 text-[11px]" onClick={runCommand}>
                        Continue
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-[11px]"
                        onClick={() => setPendingConfirm(false)}
                      >
                        Cancel
                      </Button>
                    </div>
                  </div>
                )}

                {!pendingConfirm && (
                  <Button size="sm" onClick={runCommand} className="h-8 w-full gap-1.5 text-xs">
                    <span>
                      {parsed.action === 'read-aloud'
                        ? 'Read aloud'
                        : parsed.action === 'language'
                          ? 'Switch language'
                          : parsed.action === 'export'
                            ? `Export ${parsed.exportFormat === 'excel' ? 'Excel' : 'PDF'}`
                            : 'Confirm'}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                )}
              </div>
            )}

            {parsed && parsed.status !== 'ready' && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-[11px] text-slate-600">
                {parsed.message}
              </div>
            )}

            <div className="flex items-center justify-between border-t pt-1 text-[10px] text-slate-500">
              <span className="flex items-center gap-1">
                <ShieldCheck className="h-3 w-3 text-emerald-600" />
                Allowlisted routes · no approval bypass
              </span>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  router.push('/dashboard/voice');
                }}
                className="flex items-center gap-1 font-medium text-indigo-600 hover:underline"
              >
                <Globe2 className="h-3 w-3" /> Voice console
              </button>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
