'use client';

import * as React from 'react';
import { usePathname, useRouter } from 'next/navigation';
import {
  ArrowUpRight,
  Database,
  Mic,
  MicOff,
  Pause,
  Play,
  Send,
  ShieldAlert,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { SgpcAssistantIcon } from '@/components/system/sgpc-assistant-icon';
import {
  answerAppDataQuestion,
  buildAppDataSummary,
  buildGatewayAppDataContext,
} from '@/lib/ai/app-data-assistant';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { useData } from '@/context/data-context';
import {
  buildPortalQuickActions,
  isSensitiveWriteRequest,
  parseLocalAssistantIntent,
  type ValidatedAssistantCommand,
} from '@/lib/ai/floating-assistant-commands';

interface AssistantMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  command?: ValidatedAssistantCommand;
  warning?: boolean;
  timestamp: string;
}

interface FloatingAiAssistantProps {
  isOpen: boolean;
  onClose: () => void;
  position: { x: number; y: number };
}

type SpeechRecognitionLike = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((ev: { results: ArrayLike<{ 0: { transcript: string } }> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

export function FloatingAiAssistant({ isOpen, onClose, position }: FloatingAiAssistantProps) {
  const router = useRouter();
  const pathname = usePathname();
  const data = useData() as unknown as Record<string, unknown>;
  const { currentUser, currentUserRole, currentUserProfile, currentBranchId } = useData();

  const portal = String(currentUserProfile?.role || currentUserRole || 'user').toLowerCase().trim();
  const storageKey = `sgpc_floating_ai_history_${currentUser?.uid || 'anon'}`;

  const appDataSummary = React.useMemo(
    () =>
      buildAppDataSummary({
        portal,
        branchId: currentBranchId,
        branches: data.branches as unknown[],
        employees: (data.employees || data.staff) as unknown[],
        students: data.students as unknown[],
        feeReceipts: (data.feeReceipts || data.fees) as unknown[],
        salaries: data.salaries as unknown[],
        expenses: data.expenses as unknown[],
        advances: data.advances as unknown[],
        budgets: data.budgets as unknown[],
        grants: data.grants as unknown[],
        inventoryItems: (data.inventoryItems || data.stockItems) as unknown[],
        vehicles: data.vehicles as unknown[],
        leaves: data.leaves as unknown[],
        vouchers: data.vouchers as unknown[],
      }),
    [portal, currentBranchId, data]
  );

  const scrollEndRef = React.useRef<HTMLDivElement | null>(null);

  const [messages, setMessages] = React.useState<AssistantMessage[]>([]);
  const [input, setInput] = React.useState('');
  const [isSending, setIsSending] = React.useState(false);

  // Voice Input (STT)
  const [voiceLang, setVoiceLang] = React.useState<'en-IN' | 'pa-IN' | 'hi-IN'>('en-IN');
  const [isListening, setIsListening] = React.useState(false);
  const recognitionRef = React.useRef<SpeechRecognitionLike | null>(null);

  // Speech Output (TTS)
  const [autoSpeak, setAutoSpeak] = React.useState(false);
  const [speechRate, setSpeechRate] = React.useState(1);
  const [isSpeaking, setIsSpeaking] = React.useState(false);
  const [isPaused, setIsPaused] = React.useState(false);

  // Restore conversation across route changes for the same signed-in user
  React.useEffect(() => {
    try {
      const saved = sessionStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) setMessages(parsed.slice(-30));
      }
    } catch {}
  }, [storageKey]);

  React.useEffect(() => {
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(messages.slice(-30)));
    } catch {}
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, storageKey]);

  const stopSpeech = React.useCallback(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
    setIsPaused(false);
  }, []);

  const speakText = React.useCallback(
    (text: string) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window) || !text.trim()) return;
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = voiceLang;
      utterance.rate = speechRate;
      utterance.onstart = () => {
        setIsSpeaking(true);
        setIsPaused(false);
      };
      utterance.onend = () => {
        setIsSpeaking(false);
        setIsPaused(false);
      };
      utterance.onerror = () => {
        setIsSpeaking(false);
        setIsPaused(false);
      };
      window.speechSynthesis.speak(utterance);
    },
    [voiceLang, speechRate]
  );

  const togglePauseSpeech = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (isPaused) {
      window.speechSynthesis.resume();
      setIsPaused(false);
    } else {
      window.speechSynthesis.pause();
      setIsPaused(true);
    }
  };

  const toggleListening = () => {
    if (typeof window === 'undefined') return;
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }
    const SpeechRec =
      (window as unknown as Record<string, new () => SpeechRecognitionLike>).SpeechRecognition ||
      (window as unknown as Record<string, new () => SpeechRecognitionLike>).webkitSpeechRecognition;
    if (!SpeechRec) {
      setMessages((prev) => [
        ...prev,
        {
          id: `msg_${Date.now()}`,
          role: 'assistant',
          text: 'Speech recognition is not supported in this browser. Type your command below.',
          warning: true,
          timestamp: new Date().toISOString(),
        },
      ]);
      return;
    }
    try {
      const rec = new SpeechRec();
      rec.lang = voiceLang;
      rec.interimResults = false;
      rec.continuous = false;
      rec.onresult = (ev) => {
        const transcript = ev.results?.[0]?.[0]?.transcript || '';
        if (transcript.trim()) {
          setInput(transcript.trim());
          void handleSend(transcript.trim());
        }
      };
      rec.onerror = () => setIsListening(false);
      rec.onend = () => setIsListening(false);
      recognitionRef.current = rec;
      rec.start();
      setIsListening(true);
    } catch {
      setIsListening(false);
    }
  };

  const handleSend = async (rawText?: string) => {
    const prompt = String(rawText ?? input).trim();
    if (!prompt || isSending) return;
    setInput('');

    const userMsg: AssistantMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      text: prompt,
      timestamp: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMsg]);

    // Block sensitive write/delete/approval requests immediately
    if (isSensitiveWriteRequest(prompt)) {
      const replyText =
        'Financial writes, approvals, deletions, and salary processing require explicit confirmation inside the authorized module screen. Voice/AI never bypasses ERP permissions.';
      setMessages((prev) => [
        ...prev,
        { id: `a_${Date.now()}`, role: 'assistant', text: replyText, warning: true, timestamp: new Date().toISOString() },
      ]);
      if (autoSpeak) speakText(replyText);
      return;
    }

    // Instant live app-data Q&A (works offline and even if AI Gateway is unavailable)
    const dataReply = answerAppDataQuestion(prompt, appDataSummary);
    if (dataReply) {
      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: 'assistant',
          text: dataReply,
          timestamp: new Date().toISOString(),
        },
      ]);
      if (autoSpeak) speakText(dataReply);
      return;
    }

    // Check deterministic allowlisted command registry first (instant & offline-safe)
    const localCmd = parseLocalAssistantIntent(prompt, portal);
    if (localCmd) {
      const replyText = `Opening ${localCmd.label}${localCmd.filters ? ' with requested filters' : ''}.`;
      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: 'assistant',
          text: replyText,
          command: localCmd,
          timestamp: new Date().toISOString(),
        },
      ]);
      if (autoSpeak) speakText(replyText);
      router.push(localCmd.route);
      return;
    }

    // Fallback to Vercel AI Gateway advisory chat
    setIsSending(true);
    try {
      if (!currentUser) throw new Error('Sign in to ask AI questions.');
      const token = await currentUser.getIdToken();
      const res = await fetch('/api/ai/gateway', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          action: 'complete',
          module: 'copilot',
          systemPrompt: `You are SGPC Ledger Assistant, the unified AI & Voice Assistant for SGPC Ledger ERP. Context: portal=${portal}, route=${pathname}. Live ERP Snapshot (already permission-filtered, read-only): ${buildGatewayAppDataContext(appDataSummary)}. Answer concisely in plain text about app data, navigation, and reports. Never claim to modify data or bypass approvals.`,
          prompt,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; text?: string; error?: string };
      const replyText =
        res.ok && data.ok && data.text
          ? data.text
          : data.error || 'AI Gateway is currently unavailable. Navigation commands still work locally.';
      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: 'assistant',
          text: replyText,
          warning: !(res.ok && data.ok),
          timestamp: new Date().toISOString(),
        },
      ]);
      if (autoSpeak && res.ok && data.ok && data.text) speakText(data.text);
    } catch (err) {
      const replyText =
        err instanceof Error ? err.message : 'Unable to reach AI Gateway right now.';
      setMessages((prev) => [
        ...prev,
        { id: `a_${Date.now()}`, role: 'assistant', text: replyText, warning: true, timestamp: new Date().toISOString() },
      ]);
    } finally {
      setIsSending(false);
    }
  };

  if (!isOpen) return null;

  const quickActions = buildPortalQuickActions(portal);
  const bottomPx = Math.max(24, position.y + 72);
  const rightPx = Math.max(16, position.x);

  return (
    <aside
      aria-label="SGPC Ledger Floating AI Assistant"
      style={{ bottom: `${bottomPx}px`, right: `${rightPx}px` }}
      className="no-print fixed z-50 flex h-[500px] max-h-[80vh] w-[calc(100vw-2rem)] max-w-[390px] flex-col overflow-hidden rounded-2xl border bg-card text-card-foreground shadow-2xl"
    >
      <header className="flex items-center justify-between gap-2 border-b bg-gradient-to-r from-slate-950 via-emerald-950 to-teal-950 px-3.5 py-3 text-white">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-amber-200/40 bg-white/10 text-amber-300">
              <SgpcAssistantIcon className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h2 className="truncate text-sm font-bold tracking-tight">SGPC Ledger Assistant</h2>
                <Badge variant="outline" className="border-emerald-300/40 bg-emerald-500/20 text-[10px] text-emerald-100">AI + Voice</Badge>
              </div>
              <p className="truncate text-[10px] text-emerald-100/75">
                {portal} · {pathname}
              </p>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-0.5 text-white">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-7 text-white/80 hover:bg-white/15 hover:text-white"
            title="Clear history"
            onClick={() => {
              setMessages([]);
              stopSpeech();
            }}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-7 text-white/80 hover:bg-white/15 hover:text-white"
            title={autoSpeak ? 'Mute auto-speak' : 'Enable auto-speak'}
            onClick={() => {
              if (autoSpeak) stopSpeech();
              setAutoSpeak((v) => !v);
            }}
          >
            {autoSpeak ? <Volume2 className="h-3.5 w-3.5 text-amber-300" /> : <VolumeX className="h-3.5 w-3.5" />}
          </Button>
          <Button type="button" variant="ghost" size="icon" className="h-7 w-7 text-white/80 hover:bg-white/15 hover:text-white" onClick={onClose} title="Close">
            <X className="h-4 w-4" />
          </Button>
        </div>
      </header>

      <div className="flex items-center justify-between gap-2 border-b bg-emerald-50/60 px-3 py-1.5 text-[10px] text-emerald-950 dark:bg-emerald-950/30 dark:text-emerald-100">
        <span className="flex items-center gap-1.5 truncate font-medium">
          <Database className="h-3 w-3 shrink-0 text-emerald-600 dark:text-emerald-400" />
          Live data connected: {appDataSummary.staffCount} staff · {appDataSummary.studentsCount} students · {appDataSummary.expensesCount} bills
        </span>
      </div>

      <div className="flex items-center justify-between gap-2 border-b px-3 py-1.5 text-[11px] text-muted-foreground">
        <div className="flex items-center gap-1">
          {(['en-IN', 'pa-IN', 'hi-IN'] as const).map((lang) => (
            <button
              key={lang}
              type="button"
              onClick={() => setVoiceLang(lang)}
              className={cn(
                'rounded px-1.5 py-0.5 font-medium transition-colors',
                voiceLang === lang ? 'bg-primary text-primary-foreground' : 'hover:bg-muted'
              )}
            >
              {lang === 'en-IN' ? 'EN' : lang === 'pa-IN' ? 'PA' : 'HI'}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1">
          <span>Speed</span>
          <select
            aria-label="Speech speed"
            value={speechRate}
            onChange={(e) => setSpeechRate(Number(e.target.value))}
            className="rounded border bg-background px-1 py-0.5 text-[11px]"
          >
            <option value={0.8}>0.8x</option>
            <option value={1}>1.0x</option>
            <option value={1.25}>1.25x</option>
            <option value={1.5}>1.5x</option>
          </select>
          {isSpeaking && (
            <>
              <Button type="button" variant="ghost" size="icon" className="h-6 w-6" onClick={togglePauseSpeech}>
                {isPaused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
              </Button>
              <Button type="button" variant="ghost" size="icon" className="h-6 w-6" onClick={stopSpeech}>
                <Square className="h-3 w-3" />
              </Button>
            </>
          )}
        </div>
      </div>

      <div className="flex-1 space-y-2.5 overflow-y-auto p-3 text-xs">
        {messages.length === 0 && (
          <div className="space-y-3 pt-1">
            <p className="text-muted-foreground">
              Chat about your live ERP data or speak a command in <span className="font-medium text-foreground">English, Punjabi, or Hindi</span>.
            </p>
            <div className="space-y-1.5">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Ask about app data</p>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { label: 'App Summary', prompt: 'Give me a live app data summary' },
                  { label: 'Fees Total', prompt: 'What is the total fee summary?' },
                  { label: 'Pending Bills', prompt: 'How many pending expenses?' },
                  { label: 'Staff & Students', prompt: 'How many students?' },
                ].map((qa) => (
                  <button
                    key={qa.label}
                    type="button"
                    onClick={() => void handleSend(qa.prompt)}
                    className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-2.5 py-1 text-[11px] font-medium text-emerald-900 hover:bg-emerald-100 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-100"
                  >
                    {qa.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-1.5">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Quick navigation</p>
              <div className="flex flex-wrap gap-1.5">
                {quickActions.map((qa) => (
                  <button
                    key={qa.label}
                    type="button"
                    onClick={() => void handleSend(qa.prompt)}
                    className="rounded-lg border bg-muted/40 px-2.5 py-1 text-[11px] font-medium hover:bg-muted"
                  >
                    {qa.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {messages.map((m) => (
          <div
            key={m.id}
            className={cn(
              'rounded-xl px-3 py-2 leading-relaxed',
              m.role === 'user'
                ? 'ml-8 bg-primary text-primary-foreground'
                : m.warning
                  ? 'mr-4 border border-amber-200 bg-amber-50 text-amber-950 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-100'
                  : 'mr-4 border bg-muted/40'
            )}
          >
            {m.warning && <ShieldAlert className="mb-1 inline-block mr-1 h-3.5 w-3.5 text-amber-600" />}
            <span className="whitespace-pre-line">{m.text}</span>
            {m.role === 'assistant' && !m.warning && (
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                {m.command && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-6 gap-1 px-2 text-[10px]"
                    onClick={() => router.push(m.command!.route)}
                  >
                    Open {m.command.label} <ArrowUpRight className="h-3 w-3" />
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-6 gap-1 px-1.5 text-[10px]"
                  onClick={() => speakText(m.text)}
                >
                  <Volume2 className="h-3 w-3" /> Listen
                </Button>
              </div>
            )}
          </div>
        ))}
        {isSending && (
          <p className="text-[11px] text-muted-foreground">Thinking via Vercel AI Gateway…</p>
        )}
        <div ref={scrollEndRef} />
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void handleSend();
        }}
        className="flex items-center gap-1.5 border-t bg-muted/30 p-2.5"
      >
        <Button
          type="button"
          size="icon"
          variant={isListening ? 'destructive' : 'outline'}
          className="h-9 w-9 shrink-0"
          onClick={toggleListening}
          title={isListening ? 'Stop listening' : 'Speak command'}
          aria-label={isListening ? 'Stop listening' : 'Speak command'}
        >
          {isListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
        </Button>
        <Input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask AI or type command…"
          className="h-9 text-xs"
        />
        <Button type="submit" size="icon" className="h-9 w-9 shrink-0" disabled={isSending || !input.trim()}>
          <Send className="h-4 w-4" />
        </Button>
      </form>
    </aside>
  );
}
