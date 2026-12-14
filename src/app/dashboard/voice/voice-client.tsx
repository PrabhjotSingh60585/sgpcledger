'use client';

import * as React from 'react';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { useNextgenCapabilities } from '@/hooks/use-nextgen-capabilities';
import { CapabilityOffCard } from '@/components/nextgen/capability-off-card';
import { AlertTriangle, ArrowRight, Mic, ShieldCheck, Square } from 'lucide-react';
import {
  VOICE_INTENTS,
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

export function VoiceClient() {
  const { toast } = useToast();
  const { flags, loading: capabilityLoading, error: capabilityError } = useNextgenCapabilities();

  const [language, setLanguage] = React.useState<VoiceLanguage>('en');
  const [transcript, setTranscript] = React.useState('');
  const [listening, setListening] = React.useState(false);
  const [result, setResult] = React.useState<VoiceParseResult | null>(null);
  const recognitionRef = React.useRef<SpeechRecognitionLike | null>(null);

  const speechSupported = React.useMemo(() => Boolean(getSpeechConstructor()), []);

  const stopListening = React.useCallback(() => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // The browser may already have stopped the recogniser.
    }
    setListening(false);
  }, []);

  React.useEffect(() => () => stopListening(), [stopListening]);

  const startListening = () => {
    const Recognition = getSpeechConstructor();
    if (!Recognition) {
      toast({
        variant: 'destructive',
        title: 'Voice capture is not available',
        description: 'This browser cannot capture speech. Type the command below instead.',
      });
      return;
    }
    stopListening();
    const recognition = new Recognition();
    recognition.lang = VOICE_LANGUAGES.find((item) => item.id === language)?.speechCode || 'en-IN';
    recognition.interimResults = false;
    recognition.continuous = false;
    recognition.maxAlternatives = 1;
    recognition.onresult = (event) => {
      const spoken = event.results?.[0]?.[0]?.transcript || '';
      if (spoken) setTranscript(spoken);
    };
    recognition.onerror = (event) => {
      setListening(false);
      toast({
        variant: 'destructive',
        title: 'Could not hear the command',
        description: event.error ? `Speech capture reported: ${event.error}.` : 'Try again or type the command.',
      });
    };
    recognition.onend = () => setListening(false);
    recognitionRef.current = recognition;
    try {
      recognition.start();
      setListening(true);
      setResult(null);
    } catch {
      setListening(false);
      toast({
        variant: 'destructive',
        title: 'Microphone did not start',
        description: 'Check microphone permission, or type the command below.',
      });
    }
  };

  const readCommand = () => {
    const parsed = parseVoiceCommand(transcript, language);
    setResult(parsed);
  };

  if (capabilityLoading || flags.voice !== true) {
    return (
      <CapabilityOffCard
        title="Voice Commands"
        capabilityId="voice"
        loading={capabilityLoading}
        error={capabilityError}
      />
    );
  }

  return (
    <div className="mx-auto w-full max-w-3xl space-y-5 pb-12">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-gradient-to-r from-indigo-50 to-sky-50 p-5">
        <div>
          <h1 className="text-2xl font-black tracking-tight text-slate-900">Voice Commands</h1>
          <p className="mt-1 text-xs text-slate-600">
            Say a screen name in Punjabi, Hindi or English. Voice only opens a screen. It cannot pay, approve, post or
            delete.
          </p>
        </div>
        <Badge variant="outline" className="border-amber-300 bg-amber-50 text-[10px] font-bold text-amber-900">
          Read only · voice off by default
        </Badge>
      </div>

      <Card className="border border-slate-200 shadow-sm">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-bold">1. Speak or type</CardTitle>
          <CardDescription className="text-xs">
            The microphone uses the speech service built into your browser. If it is not available, type the command.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap items-end gap-2">
            <div className="w-40 space-y-1">
              <label className="text-xs font-bold" htmlFor="voice-language">Language</label>
              <Select
                value={language}
                onValueChange={(value) => {
                  setLanguage(value as VoiceLanguage);
                  setResult(null);
                }}
              >
                <SelectTrigger id="voice-language" className="h-9 text-xs">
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
            </div>
            <Button
              type="button"
              size="sm"
              variant={listening ? 'destructive' : 'default'}
              className="h-9"
              onClick={listening ? stopListening : startListening}
            >
              {listening ? <Square className="mr-1.5 h-3.5 w-3.5" /> : <Mic className="mr-1.5 h-3.5 w-3.5" />}
              {listening ? 'Stop' : 'Speak'}
            </Button>
            {!speechSupported && (
              <span className="text-[11px] text-muted-foreground">Microphone capture is not available here. Type instead.</span>
            )}
          </div>

          <textarea
            value={transcript}
            onChange={(event) => {
              setTranscript(event.target.value);
              setResult(null);
            }}
            rows={2}
            placeholder={voiceExample(language, 'fees')}
            className="w-full rounded-xl border bg-white p-3 text-sm outline-none focus:ring-2 focus:ring-brand-200"
          />

          <div className="flex flex-wrap gap-1.5">
            {VOICE_INTENTS.slice(0, 7).map((intent) => (
              <Button
                key={intent.id}
                type="button"
                size="sm"
                variant="outline"
                className="h-7 text-[11px]"
                onClick={() => {
                  setTranscript(voiceExample(language, intent.id));
                  setResult(null);
                }}
              >
                {voiceExample(language, intent.id)}
              </Button>
            ))}
          </div>

          <Button type="button" size="sm" disabled={!transcript.trim()} onClick={readCommand}>
            <ArrowRight className="mr-1.5 h-3.5 w-3.5" /> Read command
          </Button>
        </CardContent>
      </Card>

      {result && (
        <Card className="border border-slate-200 shadow-sm">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-bold">2. Result</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {result.status === 'ready' ? (
              <>
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3">
                  <div className="text-xs font-bold text-emerald-900">{result.label}</div>
                  <div className="font-mono text-[11px] text-emerald-800">{result.href || result.route}</div>
                  <div className="mt-1 text-[10px] font-semibold uppercase tracking-wide text-emerald-700">
                    {result.action === 'export'
                      ? 'Export the open screen'
                      : result.action === 'read-aloud'
                        ? 'Read aloud'
                        : result.action === 'language'
                          ? 'Switch interface language'
                          : result.action === 'multi'
                            ? `${result.steps.length} steps prepared`
                            : 'Open screen'}
                  </div>
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Heard: &ldquo;{result.transcript}&rdquo; · matched &ldquo;{result.matchedKeyword}&rdquo;
                </p>
                <Button asChild size="sm">
                  <Link href={result.href || result.route || '/dashboard'}>
                    <ArrowRight className="mr-1.5 h-3.5 w-3.5" /> Open screen
                  </Link>
                </Button>
              </>
            ) : result.status === 'blocked' ? (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-900">
                <div className="mb-1 flex items-center gap-1.5 font-bold">
                  <ShieldCheck className="h-3.5 w-3.5" /> Command refused
                </div>
                {result.message}
              </div>
            ) : (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                <div className="mb-1 flex items-center gap-1.5 font-bold">
                  <AlertTriangle className="h-3.5 w-3.5" /> Command not clear
                </div>
                {result.message}
                {result.suggestions.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {result.suggestions.map((suggestion) => (
                      <button
                        key={suggestion}
                        type="button"
                        className="rounded-md border border-amber-300 bg-white px-2 py-0.5 text-[11px] font-semibold"
                        onClick={() => {
                          setTranscript(suggestion);
                          setResult(null);
                        }}
                      >
                        {suggestion}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <div className="rounded-2xl border bg-slate-50 p-3 text-[11px] text-slate-600">
        <span className="font-bold">Safety:</span> voice returns a screen from a fixed list. It has no write action and
        no language model. Missing speech is never guessed.
      </div>
    </div>
  );
}
