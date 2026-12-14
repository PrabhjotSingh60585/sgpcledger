'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Mic, Square, X, ArrowRight, ShieldCheck, AlertTriangle, CheckCircle2 } from 'lucide-react';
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
import { useNextgenCapabilities } from '@/hooks/use-nextgen-capabilities';
import {
  VOICE_LANGUAGES,
  parseVoiceCommand,
  voiceExample,
  type VoiceLanguage,
  type VoiceParseResult,
} from '@/lib/nextgen/voice-intents';

interface SpeechResultEvent {
  results: ArrayLike<ArrayLike<{ transcript: string }>>;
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
  const { toast } = useToast();
  const { flags } = useNextgenCapabilities();
  const cardRef = React.useRef<HTMLDivElement>(null);
  const recognitionRef = React.useRef<SpeechRecognitionLike | null>(null);

  const [language, setLanguage] = React.useState<VoiceLanguage>('en');
  const [listening, setListening] = React.useState(false);
  const [transcript, setTranscript] = React.useState('');
  const [parsed, setParsed] = React.useState<VoiceParseResult | null>(null);
  const [micError, setMicError] = React.useState<string | null>(null);
  const [style, setStyle] = React.useState<React.CSSProperties>({ opacity: 0 });

  const activeSpeechCode = React.useMemo(
    () => VOICE_LANGUAGES.find((l) => l.id === language)?.speechCode || 'en-IN',
    [language]
  );

  React.useLayoutEffect(() => {
    if (!isOpen) return;
    const timer = setTimeout(() => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const w = cardRef.current?.offsetWidth || 380;
      const h = cardRef.current?.offsetHeight || 360;
      let left = vw - position.x - w - 84;
      let top = vh - position.y - h;
      if (left < 16) left = 16;
      if (top < 16) top = 16;
      if (left + w > vw - 16) left = Math.max(16, vw - w - 16);
      if (top + h > vh - 16) top = Math.max(16, vh - h - 16);
      setStyle({ top: `${top}px`, left: `${left}px`, opacity: 1 });
    }, 0);
    return () => clearTimeout(timer);
  }, [isOpen, position.x, position.y]);

  React.useEffect(() => {
    if (!isOpen && recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {}
      setListening(false);
    }
  }, [isOpen]);

  const evaluateTranscript = React.useCallback(
    (text: string) => {
      setTranscript(text);
      const trimmed = text.trim();
      if (!trimmed) {
        setParsed(null);
        return;
      }
      setParsed(parseVoiceCommand(trimmed, language));
    },
    [language]
  );

  const toggleListening = () => {
    setMicError(null);
    if (listening && recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {}
      setListening(false);
      return;
    }

    const SpeechCtor = getSpeechConstructor();
    if (!SpeechCtor) {
      setMicError('Browser speech recognition is unavailable here. Type a command below instead.');
      return;
    }

    try {
      const recognition = new SpeechCtor();
      recognition.lang = activeSpeechCode;
      recognition.interimResults = false;
      recognition.continuous = false;
      recognition.maxAlternatives = 1;
      recognition.onresult = (event) => {
        const spoken = event.results?.[0]?.[0]?.transcript || '';
        evaluateTranscript(spoken);
        setListening(false);
      };
      recognition.onerror = (event) => {
        setMicError(
          event.error === 'not-allowed'
            ? 'Microphone permission denied. Allow microphone access or type your command below.'
            : `Speech recognition error: ${event.error || 'unknown'}`
        );
        setListening(false);
      };
      recognition.onend = () => {
        setListening(false);
      };
      recognitionRef.current = recognition;
      setListening(true);
      recognition.start();
    } catch (err) {
      setMicError(err instanceof Error ? err.message : 'Unable to start voice capture.');
      setListening(false);
    }
  };

  const confirmAndRun = () => {
    if (!parsed || parsed.status !== 'ready' || !parsed.route) return;
    const targetRoute = parsed.route;
    toast({
      title: `Voice Action Confirmed: ${parsed.label}`,
      description: `Opening ${targetRoute}`,
    });
    onClose();
    router.push(targetRoute);
  };

  if (!isOpen) return null;

  const voiceAllowed = flags.voice !== false;

  return (
    <Card
      ref={cardRef}
      style={style}
      className="fixed z-50 w-full max-w-[390px] shadow-2xl rounded-3xl border border-slate-200 bg-white overflow-hidden"
    >
      <CardHeader className="flex flex-row items-center justify-between bg-gradient-to-r from-indigo-950 via-slate-900 to-indigo-950 text-white py-3 px-4">
        <CardTitle className="text-xs font-black uppercase tracking-wide flex items-center gap-2">
          <Mic className={`h-4 w-4 ${listening ? 'text-rose-400 animate-pulse' : 'text-amber-400'}`} />
          <span>Voice Control (EN / PA / HI)</span>
        </CardTitle>
        <Button variant="ghost" size="icon" onClick={onClose} className="rounded-full h-7 w-7 hover:bg-white/10 text-white">
          <X className="h-4 w-4" />
        </Button>
      </CardHeader>

      <CardContent className="p-4 space-y-3">
        {!voiceAllowed ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            Voice Control has been turned off by an institutional administrator in Settings.
          </div>
        ) : (
          <>
            <div className="flex items-center gap-2">
              <Select
                value={language}
                onValueChange={(v) => {
                  const nextLang = v as VoiceLanguage;
                  setLanguage(nextLang);
                  if (transcript.trim()) setParsed(parseVoiceCommand(transcript, nextLang));
                }}
              >
                <SelectTrigger className="h-9 text-xs flex-1">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {VOICE_LANGUAGES.map((lang) => (
                    <SelectItem key={lang.id} value={lang.id} className="text-xs">
                      {lang.label} ({lang.speechCode})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                size="sm"
                variant={listening ? 'destructive' : 'default'}
                onClick={toggleListening}
                className="h-9 gap-1.5 shrink-0"
              >
                {listening ? <Square className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                {listening ? 'Stop' : 'Speak'}
              </Button>
            </div>

            {listening && (
              <div className="flex items-center gap-2 rounded-lg bg-indigo-50 border border-indigo-200 px-3 py-2 text-xs text-indigo-800">
                <span className="h-2 w-2 rounded-full bg-rose-500 animate-ping" />
                <span>Listening in {activeSpeechCode}… speak a navigation, search, or report command.</span>
              </div>
            )}

            {micError && (
              <div className="flex items-start gap-2 rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-[11px] text-amber-800">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                <span>{micError}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <Input
                value={transcript}
                onChange={(e) => evaluateTranscript(e.target.value)}
                placeholder={`Try: "${voiceExample(language, 'fees')}"`}
                className="h-9 text-xs"
              />
            </div>

            {parsed && parsed.status === 'ready' && parsed.route && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-emerald-900 flex items-center gap-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                    {parsed.label}
                  </span>
                  <Badge variant="outline" className="text-[10px] bg-white">
                    Confirm Required
                  </Badge>
                </div>
                <p className="text-[11px] text-emerald-800">{parsed.message}</p>
                <Button size="sm" onClick={confirmAndRun} className="w-full h-8 gap-1.5 text-xs">
                  <span>Confirm &amp; Open {parsed.route}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            )}

            {parsed && parsed.status !== 'ready' && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-[11px] text-slate-600">
                {parsed.message}
              </div>
            )}

            <div className="flex items-center justify-between text-[10px] text-slate-500 pt-1 border-t">
              <span className="flex items-center gap-1">
                <ShieldCheck className="h-3 w-3 text-emerald-600" />
                Allowlisted routes · Human confirmation required
              </span>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  router.push('/dashboard/voice');
                }}
                className="text-indigo-600 hover:underline font-medium"
              >
                Full Console
              </button>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
