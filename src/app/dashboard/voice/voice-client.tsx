'use client';

import * as React from 'react';
import { submitVoiceCommand } from '@/lib/nextgen/voice-prefs';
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
import { ArrowRight, Mic, Square } from 'lucide-react';
import {
  VOICE_INTENTS,
  VOICE_LANGUAGES,
  voiceExample,
  type VoiceLanguage,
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
      if (spoken) { setTranscript(spoken); recognition.onresult = null; submitVoiceCommand(spoken, language); }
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
    submitVoiceCommand(transcript, language);
  };

  if (capabilityLoading || flags.voice === false) {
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
            Say a screen name in Punjabi, Hindi or English. Voice opens authorized screens and applies read-only filters automatically. It cannot pay, approve, post or
            delete.
          </p>
        </div>
        <Badge variant="outline" className="border-amber-300 bg-amber-50 text-[10px] font-bold text-amber-900">
          Read only · an admin can turn voice off
        </Badge>
      </div>

      {!speechSupported && (
        <div className="rounded-xl border border-sky-200 bg-sky-50 p-3 text-[11px] text-sky-900">
          This browser cannot listen to speech. Chrome and Edge can. Type the command below, or use the buttons.
        </div>
      )}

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

          </div>

          <textarea
            value={transcript}
            onChange={(event) => {
              setTranscript(event.target.value);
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
                }}
              >
                {voiceExample(language, intent.id)}
              </Button>
            ))}
          </div>

          <Button type="button" size="sm" disabled={!transcript.trim()} onClick={readCommand}>
            <ArrowRight className="mr-1.5 h-3.5 w-3.5" /> Run command
          </Button>
        </CardContent>
      </Card>

    </div>
  );
}
