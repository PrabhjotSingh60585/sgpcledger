'use client';

import * as React from 'react';
import {
  Activity,
  Bot,
  CheckCircle2,
  Cpu,
  Mic,
  RefreshCw,
  Save,
  ShieldCheck,
  XCircle,
  Zap,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useData } from '@/context/data-context';
import { getAuth } from 'firebase/auth';
import { useWorkspaceTab } from '@/hooks/use-workspace-tab';
import { AiConfiguration } from '@/components/integrations/ai-configuration';
import { VoiceClient } from '@/app/dashboard/voice/voice-client';
import type { GatewayModelInfo } from '@/lib/ai/gateway-client';
import type { GatewayPolicy } from '@/lib/ai/gateway-policy';
import {
  BYOK_PROVIDER_GUIDE,
  WORKLOAD_ROUTING_PROFILES,
  getFunctionExecutionClass,
  type ErpAiFunctionDef,
} from '@/lib/ai/function-registry';

type HealthState = {
  firebaseSession: { ok: boolean; portal?: string; role?: string };
  firestorePolicy: { ok: boolean; error: string | null };
  vercelGateway: {
    ok: boolean;
    credentialSource: string;
    modelsOk: boolean;
    modelCount: number;
    error: string | null;
  };
};

type GatewayLogEntry = {
  id: string;
  module?: string;
  model?: string;
  ok?: boolean;
  latencyMs?: number;
  totalTokens?: number | null;
  createdAt?: string;
  error?: string;
};

type GatewayStatusPayload = {
  ok: boolean;
  health: HealthState;
  canEditPolicy: boolean;
  policy: GatewayPolicy;
  models: GatewayModelInfo[];
  modelsFetchedAt?: string;
  functions: ErpAiFunctionDef[];
  recentEvents: GatewayLogEntry[];
  error?: string;
};

function StatusTile({
  label,
  ok,
  detail,
}: {
  label: string;
  ok: boolean;
  detail: string;
}) {
  return (
    <div className="flex items-start justify-between gap-3 rounded-xl border bg-card p-4 shadow-sm">
      <div className="min-w-0 space-y-1">
        <p className="text-xs font-medium text-muted-foreground">{label}</p>
        <p className="truncate text-sm font-semibold text-card-foreground">
          {ok ? 'Connected' : 'Unavailable'}
        </p>
        <p className="truncate text-xs text-muted-foreground">{detail}</p>
      </div>
      {ok ? (
        <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
      ) : (
        <XCircle className="h-5 w-5 shrink-0 text-rose-600" />
      )}
    </div>
  );
}

export default function AiConnectCentrePage() {
  const { currentUser } = useData();
  const [activeTab, setActiveTab] = useWorkspaceTab(
    ['providers', 'settings', 'functions', 'voice', 'security'] as const,
    'providers'
  );
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState('');
  const [payload, setPayload] = React.useState<GatewayStatusPayload | null>(null);
  const [draftPolicy, setDraftPolicy] = React.useState<GatewayPolicy | null>(null);
  const [testMessage, setTestMessage] = React.useState('');
  const [isTesting, setIsTesting] = React.useState(false);
  const [isSaving, setIsSaving] = React.useState(false);
  const [saveMessage, setSaveMessage] = React.useState('');

  const fetchWithAuth = React.useCallback(
    async (url: string, init: RequestInit = {}) => {
      const resolveUser = () => {
        try {
          const liveUser = getAuth().currentUser;
          if (liveUser && typeof liveUser.getIdToken === 'function') return liveUser;
        } catch {
          // Ignore if Firebase app isn't initialized yet
        }
        return currentUser;
      };
      const user = resolveUser();
      if (!user || typeof user.getIdToken !== 'function') {
        throw new Error('Sign in to access AI Connect Centre.');
      }

      const send = async (forceRefresh: boolean) => {
        const token = await user.getIdToken(forceRefresh);
        const headers = new Headers(init.headers);
        headers.set('Authorization', `Bearer ${token}`);
        if (!headers.has('Accept')) headers.set('Accept', 'application/json');
        return fetch(url, { ...init, headers, cache: 'no-store' });
      };

      const res = await send(false);
      if (res.status === 401) {
        return send(true);
      }
      return res;
    },
    [currentUser]
  );

  const loadStatus = React.useCallback(
    async (refreshModels = false) => {
      if (!currentUser) {
        setLoading(false);
        setError('Sign in to access AI Connect Centre.');
        setPayload(null);
        return;
      }
      setLoading(true);
      setError('');
      try {
        const url = refreshModels ? '/api/ai/gateway?refresh=1' : '/api/ai/gateway';
        const res = await fetchWithAuth(url);
        const data = (await res.json()) as GatewayStatusPayload;
        if (!res.ok || !data?.ok) {
          throw new Error(data?.error || `HTTP ${res.status}`);
        }
        setPayload(data);
        setDraftPolicy(data.policy);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not reach /api/ai/gateway.');
      } finally {
        setLoading(false);
      }
    },
    [currentUser, fetchWithAuth]
  );

  React.useEffect(() => {
    void loadStatus(false);
  }, [loadStatus]);

  const handlePing = async () => {
    if (!currentUser) return;
    setIsTesting(true);
    setTestMessage('Sending synthetic test prompt to Vercel AI Gateway...');
    try {
      const res = await fetchWithAuth('/api/ai/gateway', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'test', model: draftPolicy?.primaryModel }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        model?: string;
        latencyMs?: number;
        text?: string;
        error?: string;
      };
      setTestMessage(
        data.ok
          ? `Healthy: ${data.model} replied "${data.text}" in ${data.latencyMs}ms.`
          : `Failed: ${data.error || `HTTP ${res.status}`}`
      );
      void loadStatus(false);
    } catch (err) {
      setTestMessage(`Failed: ${err instanceof Error ? err.message : 'Network error'}`);
    } finally {
      setIsTesting(false);
    }
  };

  const handleSavePolicy = async () => {
    if (!currentUser || !draftPolicy) return;
    setIsSaving(true);
    setSaveMessage('');
    try {
      const res = await fetchWithAuth('/api/ai/gateway', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'save_policy', policy: draftPolicy }),
      });
      const data = (await res.json()) as { ok?: boolean; policy?: GatewayPolicy; error?: string };
      if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
      if (data.policy) setDraftPolicy(data.policy);
      setSaveMessage('Gateway policy saved.');
      void loadStatus(false);
    } catch (err) {
      setSaveMessage(`Save failed: ${err instanceof Error ? err.message : 'Unknown error'}`);
    } finally {
      setIsSaving(false);
    }
  };

  const health = payload?.health;

  return (
    <div className="mx-auto w-full max-w-6xl space-y-5 p-4">
      <header className="flex flex-wrap items-center justify-between gap-4 rounded-xl border bg-card p-4 shadow-sm sm:p-5">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            <Bot className="h-4 w-4 text-primary" /> SGPC Ledger Intelligence Engine
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-card-foreground sm:text-2xl">
            AI Connect Centre
          </h1>
          <p className="text-sm text-muted-foreground">
            Single Vercel AI Gateway connection powering ERP copilot, voice, OCR, documents, and exam AI.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void loadStatus(true)}
            disabled={loading}
          >
            <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          <Badge variant="outline" className="gap-1">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
            Advisory &amp; Approval-Gated
          </Badge>
        </div>
      </header>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-3">
        <StatusTile
          label="Firebase Session"
          ok={Boolean(health?.firebaseSession.ok)}
          detail={
            health?.firebaseSession.ok
              ? `${health.firebaseSession.portal || 'portal'} · ${health.firebaseSession.role || 'user'}`
              : 'Sign in required'
          }
        />
        <StatusTile
          label="Firestore Policy"
          ok={Boolean(health?.firestorePolicy.ok)}
          detail={
            health?.firestorePolicy.ok
              ? draftPolicy?.paused
                ? 'Paused by administrator'
                : `Primary: ${draftPolicy?.primaryModel || '—'}`
              : health?.firestorePolicy.error || 'Waiting for server'
          }
        />
        <StatusTile
          label="Vercel AI Gateway"
          ok={Boolean(health?.vercelGateway.ok)}
          detail={
            health?.vercelGateway.ok
              ? `${health.vercelGateway.credentialSource} · ${health.vercelGateway.modelCount} live models`
              : health?.vercelGateway.error || 'Configure AI_GATEWAY_API_KEY or OIDC'
          }
        />
      </div>

      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as typeof activeTab)} className="space-y-4">
        <div className="overflow-x-auto pb-1">
          <TabsList className="inline-flex h-auto gap-1 rounded-md bg-muted p-1">
            <TabsTrigger value="providers" className="gap-1.5 rounded-sm px-3 py-1.5 text-sm font-medium whitespace-nowrap">
              <Zap className="h-3.5 w-3.5" /> Status &amp; Test
            </TabsTrigger>
            <TabsTrigger value="settings" className="gap-1.5 rounded-sm px-3 py-1.5 text-sm font-medium whitespace-nowrap">
              <Cpu className="h-3.5 w-3.5" /> Models &amp; Settings
            </TabsTrigger>
            <TabsTrigger value="functions" className="gap-1.5 rounded-sm px-3 py-1.5 text-sm font-medium whitespace-nowrap">
              <Bot className="h-3.5 w-3.5" /> ERP Function Registry
            </TabsTrigger>
            <TabsTrigger value="voice" className="gap-1.5 rounded-sm px-3 py-1.5 text-sm font-medium whitespace-nowrap">
              <Mic className="h-3.5 w-3.5" /> Voice Control
            </TabsTrigger>
            <TabsTrigger value="security" className="gap-1.5 rounded-sm px-3 py-1.5 text-sm font-medium whitespace-nowrap">
              <Activity className="h-3.5 w-3.5" /> Usage &amp; Security
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="providers">
          <Card className="rounded-xl shadow-sm">
            <CardHeader>
              <CardTitle className="text-base">Live Connection Test</CardTitle>
              <CardDescription>
                Sends a minimal synthetic ping directly to https://ai-gateway.vercel.sh/v1/chat/completions with no failover.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  onClick={() => void handlePing()}
                  disabled={isTesting || !currentUser || !health?.vercelGateway.ok}
                >
                  <Zap className="mr-1.5 h-4 w-4" />
                  {isTesting ? 'Testing...' : 'Test Vercel AI Gateway'}
                </Button>
                <span className="text-xs text-muted-foreground">
                  Model: <code className="font-mono">{draftPolicy?.primaryModel || '—'}</code>
                </span>
              </div>
              {testMessage && (
                <div className="rounded-lg border bg-muted/40 px-3 py-2 text-xs font-medium">
                  {testMessage}
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="rounded-xl shadow-sm border-amber-200/80">
            <CardHeader>
              <CardTitle className="text-base">Multi-Provider BYOK Setup (Vercel AI Gateway)</CardTitle>
              <CardDescription>
                SGPC Ledger never collects or stores raw provider keys in Firestore. Configure OpenAI, Anthropic, Google, DeepSeek, or Mistral keys directly in Vercel AI Gateway BYOK settings.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="rounded-lg border bg-amber-50/70 px-3 py-2 text-xs text-amber-950">
                <strong>Credential distinction:</strong> <code>AI_GATEWAY_API_KEY</code> / Vercel OIDC authenticates this app to Vercel AI Gateway. Provider BYOK spend is typically billed directly by the provider (separate from Gateway credits).
              </div>
              <div className="overflow-x-auto rounded-lg border">
                <table className="w-full text-left text-xs">
                  <thead className="bg-muted text-muted-foreground uppercase text-[10px]">
                    <tr>
                      <th className="p-2">Provider</th>
                      <th className="p-2">Gateway Prefix</th>
                      <th className="p-2">Example Models</th>
                      <th className="p-2">Billing Note</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {BYOK_PROVIDER_GUIDE.map((p) => (
                      <tr key={p.provider}>
                        <td className="p-2 font-semibold">{p.provider}</td>
                        <td className="p-2 font-mono">{p.creatorPrefix}</td>
                        <td className="p-2 text-muted-foreground">{p.examples}</td>
                        <td className="p-2 text-muted-foreground">{p.billingNote}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="settings" className="space-y-4">
          <Card className="rounded-xl shadow-sm">
            <CardHeader>
              <CardTitle className="text-base">Vercel AI Gateway Policy</CardTitle>
              <CardDescription>
                {payload?.canEditPolicy
                  ? 'Select approved creator/model IDs (e.g. openai/gpt-4o-mini, google/gemini-2.5-flash).'
                  : 'Read-only view. Admin or Developer role required to edit policy.'}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {draftPolicy ? (
                <>
                  <div className="flex items-center justify-between rounded-lg border bg-muted/30 p-3">
                    <div>
                      <p className="text-sm font-medium">Pause All AI Requests</p>
                      <p className="text-xs text-muted-foreground">Emergency kill switch across Web and Desktop.</p>
                    </div>
                    <Switch
                      checked={draftPolicy.paused}
                      disabled={!payload?.canEditPolicy}
                      onCheckedChange={(checked) => setDraftPolicy({ ...draftPolicy, paused: checked })}
                    />
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label>Primary Text Model</Label>
                      <Input
                        value={draftPolicy.primaryModel}
                        disabled={!payload?.canEditPolicy}
                        onChange={(e) => setDraftPolicy({ ...draftPolicy, primaryModel: e.target.value })}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Backup Text Model</Label>
                      <Input
                        value={draftPolicy.backupModel || ''}
                        disabled={!payload?.canEditPolicy}
                        onChange={(e) =>
                          setDraftPolicy({ ...draftPolicy, backupModel: e.target.value.trim() || null })
                        }
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Vision / OCR Model</Label>
                      <Input
                        value={draftPolicy.visionModel}
                        disabled={!payload?.canEditPolicy}
                        onChange={(e) => setDraftPolicy({ ...draftPolicy, visionModel: e.target.value })}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Daily Request Cap</Label>
                      <Input
                        type="number"
                        min={0}
                        value={draftPolicy.dailyLimit}
                        disabled={!payload?.canEditPolicy}
                        onChange={(e) =>
                          setDraftPolicy({ ...draftPolicy, dailyLimit: Math.max(0, Number(e.target.value) || 0) })
                        }
                      />
                    </div>
                  </div>

                  {payload?.canEditPolicy && (
                    <div className="flex items-center gap-3">
                      <Button type="button" onClick={() => void handleSavePolicy()} disabled={isSaving}>
                        <Save className="mr-1.5 h-4 w-4" />
                        {isSaving ? 'Saving...' : 'Save Gateway Policy'}
                      </Button>
                      {saveMessage && <span className="text-xs text-muted-foreground">{saveMessage}</span>}
                    </div>
                  )}
                </>
              ) : (
                <p className="rounded-lg border border-dashed bg-muted/30 px-4 py-8 text-center text-sm text-muted-foreground">
                  Load status to inspect gateway settings.
                </p>
              )}
            </CardContent>
          </Card>
          <Card className="rounded-xl shadow-sm">
            <CardHeader>
              <CardTitle className="text-base">Workload Routing &amp; Fallback Matrix</CardTitle>
              <CardDescription>
                Capability-based routing recommendations for Vercel AI Gateway.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto rounded-lg border">
                <table className="w-full text-left text-xs">
                  <thead className="bg-muted text-muted-foreground uppercase text-[10px]">
                    <tr>
                      <th className="p-2">Workload</th>
                      <th className="p-2">Capability</th>
                      <th className="p-2">Recommended Profile</th>
                      <th className="p-2">Fallback Policy</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {WORKLOAD_ROUTING_PROFILES.map((row) => (
                      <tr key={row.workload}>
                        <td className="p-2 font-semibold">{row.workload}</td>
                        <td className="p-2 font-mono">{row.capability}</td>
                        <td className="p-2 text-muted-foreground">{row.recommendedModelProfile}</td>
                        <td className="p-2 text-muted-foreground">{row.fallbackBehavior}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
          {payload?.canEditPolicy && <AiConfiguration />}
        </TabsContent>

        <TabsContent value="functions">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {(payload?.functions || []).length === 0 ? (
              <p className="col-span-full rounded-lg border border-dashed bg-muted/30 px-4 py-8 text-center text-sm text-muted-foreground">
                No AI functions available for this portal.
              </p>
            ) : (
              (payload?.functions || []).map((fn) => {
                const execClass = getFunctionExecutionClass(fn);
                return (
                  <Card key={fn.id} className="rounded-xl shadow-sm">
                    <CardHeader className="pb-2">
                      <div className="flex items-start justify-between gap-2">
                        <CardTitle className="text-sm">{fn.name}</CardTitle>
                        <Badge
                          variant={execClass === 'READ' ? 'secondary' : 'outline'}
                          className={`text-[10px] font-mono shrink-0 ${
                            execClass === 'PREPARE'
                              ? 'border-amber-400 text-amber-800 bg-amber-50'
                              : execClass === 'EXECUTE'
                                ? 'border-rose-400 text-rose-800 bg-rose-50'
                                : ''
                          }`}
                        >
                          {execClass}
                        </Badge>
                      </div>
                      <CardDescription className="text-xs">{fn.module}</CardDescription>
                    </CardHeader>
                    <CardContent className="text-xs text-muted-foreground">
                      Route: <code className="font-mono">{fn.targetRoute}</code>
                    </CardContent>
                  </Card>
                );
              })
            )}
          </div>
        </TabsContent>

        <TabsContent value="security">
          <Card className="rounded-xl shadow-sm">
            <CardHeader>
              <CardTitle className="text-base">Recent Gateway Activity &amp; Security</CardTitle>
              <CardDescription>
                Emails, PANs, and 12-digit identifiers are redacted automatically before leaving the server.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {(payload?.recentEvents || []).length === 0 ? (
                <p className="rounded-lg border border-dashed bg-muted/30 px-4 py-8 text-center text-sm text-muted-foreground">
                  No gateway requests logged yet.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-lg border">
                  <table className="w-full text-xs">
                    <thead className="bg-muted/50 text-left uppercase text-muted-foreground">
                      <tr>
                        <th className="px-3 py-2">Module</th>
                        <th className="px-3 py-2">Model</th>
                        <th className="px-3 py-2">Status</th>
                        <th className="px-3 py-2 text-right">Latency</th>
                        <th className="px-3 py-2 text-right">Tokens</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {(payload?.recentEvents || []).map((ev) => (
                        <tr key={ev.id}>
                          <td className="px-3 py-2 font-medium">{ev.module || '—'}</td>
                          <td className="px-3 py-2 font-mono">{ev.model || '—'}</td>
                          <td className="px-3 py-2">
                            <Badge variant={ev.ok ? 'secondary' : 'destructive'}>
                              {ev.ok ? 'OK' : 'Error'}
                            </Badge>
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums">
                            {ev.latencyMs ? `${ev.latencyMs}ms` : '—'}
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums">{ev.totalTokens ?? '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
        <TabsContent value="voice" className="mt-0">
          <VoiceClient />
        </TabsContent>
      </Tabs>
    </div>
  );
}
