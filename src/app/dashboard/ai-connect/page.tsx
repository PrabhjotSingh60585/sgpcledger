'use client';

import * as React from 'react';
import Link from 'next/link';
import { Bot, CheckCircle2, Cpu, Lock, RefreshCw, Settings2, ShieldCheck, XCircle, Zap } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useData } from '@/context/data-context';
import { AiConfiguration } from '@/components/integrations/ai-configuration';
import { readAiApiJson } from '@/lib/ai/api-response';
import type { AiProviderDiagnostic } from '@/lib/ai/provider-router';
import type { ErpAiFunctionDef } from '@/lib/ai/function-registry';

export default function AiConnectCentrePage() {
  const { currentUser } = useData();
  const [providers, setProviders] = React.useState<AiProviderDiagnostic[]>([]);
  const [functions, setFunctions] = React.useState<ErpAiFunctionDef[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string>('');
  const [policyWarning, setPolicyWarning] = React.useState(false);
  const [testResult, setTestResult] = React.useState<string>('');
  const [activeTab, setActiveTab] = React.useState<string>('providers');

  const loadDiagnostics = React.useCallback(async () => {
    if (!currentUser) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError('');
    setPolicyWarning(false);
    try {
      const token = await currentUser.getIdToken();
      const res = await fetch('/api/ai-connect', {
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
        cache: 'no-store',
      });
      const data = await readAiApiJson(res);
      if (!res.ok || !data?.ok) {
        setLoadError(data?.error || 'Could not load AI Connect Centre diagnostics.');
        return;
      }
      setProviders(data.providers || []);
      setPolicyWarning(data.policyAvailable === false);
      setFunctions(data.functions || []);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Could not connect to AI Connect Centre diagnostics.');
    } finally {
      setLoading(false);
    }
  }, [currentUser]);

  React.useEffect(() => {
    void loadDiagnostics();
  }, [loadDiagnostics]);

  const handleTestProvider = async (provider: string) => {
    if (!currentUser) {
      setTestResult('Sign in is required to test AI providers.');
      return;
    }
    setTestResult(`Testing ${provider}...`);
    try {
      const token = await currentUser.getIdToken();
      const res = await fetch('/api/ai-connect', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ action: 'test_provider', provider }),
      });
      const data = await readAiApiJson(res);
      setTestResult(
        data.ok
          ? `${data.provider} (${data.model}) responded in ${data.latencyMs}ms [${data.status}]`
          : `${data.provider || provider}: ${data.fallbackReason || data.error || data.status || 'Not configured'}`
      );
    } catch (error) {
      setTestResult(`${provider}: ${error instanceof Error ? error.message : 'Connection check failed'}`);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-4 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#CBD5E1] pb-3">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#0E7490]">
            SGPC Ledger Intelligence Engine
          </div>
          <h1 className="text-xl font-black text-[#102D50] flex items-center gap-2">
            <Bot className="h-5 w-5 text-[#D4A843]" />
            AI Connect Centre
          </h1>
          <p className="text-xs text-[#52657C]">
            Centralized, permission-aware AI gateway across NVIDIA NIM, Ollama Local, DeepSeek, Hugging Face, and OpenAI-compatible endpoints.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant={activeTab === 'settings' ? 'default' : 'outline'}
            onClick={() => setActiveTab('settings')}
            className="h-8 gap-1.5 text-xs font-semibold"
          >
            <Settings2 className="h-3.5 w-3.5" /> Provider Settings
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => void loadDiagnostics()}
            className="h-8 gap-1 text-xs font-semibold"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </Button>
          <Badge variant="outline" className="border-emerald-300 bg-emerald-50 text-emerald-800 text-xs font-semibold gap-1">
            <ShieldCheck className="h-3.5 w-3.5" /> Read-Only &amp; Approval-Gated
          </Badge>
        </div>
      </div>

      {loadError && (
        <div className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800">
          {loadError}
        </div>
      )}

      {policyWarning && (
        <div role="status" className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          Saved provider settings could not be loaded. Showing deployment configuration only; live tests require the saved policy to be available.
        </div>
      )}

      {testResult && (
        <div className="rounded-md border border-[#CBD5E1] bg-[#F1F4F8] px-3 py-2 text-xs font-medium text-[#172B45]">
          {testResult}
        </div>
      )}

      <Tabs
        value={activeTab}
        onValueChange={(tab) => {
          setActiveTab(tab);
          if (tab === 'providers') {
            void loadDiagnostics();
          }
        }}
        className="space-y-3"
      >
        <TabsList className="sgpc-desktop-tabs-list">
          <TabsTrigger value="providers" className="sgpc-desktop-tabs-trigger">Providers ({providers.length})</TabsTrigger>
          <TabsTrigger value="settings" className="sgpc-desktop-tabs-trigger">Provider Settings &amp; Keys</TabsTrigger>
          <TabsTrigger value="functions" className="sgpc-desktop-tabs-trigger">ERP Function Registry ({functions.length})</TabsTrigger>
          <TabsTrigger value="security" className="sgpc-desktop-tabs-trigger">Security &amp; Routing Policy</TabsTrigger>
        </TabsList>

        <TabsContent value="providers">
          {loading ? (
            <p className="text-xs text-[#52657C]">Loading AI Connect Centre diagnostics...</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {providers.map((p) => (
                <Card key={p.provider} className="border-[#CBD5E1] shadow-xs">
                  <CardHeader className="pb-2">
                    <div className="flex items-center justify-between gap-2">
                      <CardTitle className="text-sm font-bold text-[#102D50]">{p.label}</CardTitle>
                      {p.configured ? (
                        <Badge className="bg-emerald-100 text-emerald-800 border-emerald-300 text-[10px] gap-1">
                          <CheckCircle2 className="h-3 w-3" /> Configured
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="text-[10px] text-slate-500 gap-1">
                          <XCircle className="h-3 w-3" /> Unconfigured
                        </Badge>
                      )}
                    </div>
                    <CardDescription className="text-[11px] font-mono">{p.model}</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-2 text-xs">
                    <div className="text-[#52657C]">Host: <span className="font-mono text-[#172B45]">{p.endpointHost}</span></div>
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={policyWarning}
                        onClick={() => handleTestProvider(p.provider)}
                        className="h-7 text-[11px] flex-1"
                      >
                        <Zap className="h-3 w-3 mr-1" /> Test Connection
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => setActiveTab('settings')}
                        className="h-7 text-[11px]"
                      >
                        Configure
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="settings">
          <AiConfiguration />
        </TabsContent>

        <TabsContent value="functions">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {functions.map((fn) => (
              <Card key={fn.id} className="border-[#CBD5E1] shadow-xs">
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between gap-2">
                    <CardTitle className="text-xs font-mono font-bold text-[#102D50]">{fn.name}</CardTitle>
                    <Badge variant="outline" className="text-[10px]">{fn.module}</Badge>
                  </div>
                  <CardDescription className="text-xs">{fn.purpose}</CardDescription>
                </CardHeader>
                <CardContent className="flex items-center justify-between text-[11px]">
                  <span className="inline-flex items-center gap-1 text-[#52657C]">
                    <Cpu className="h-3 w-3" /> Preferred: <strong>{fn.preferredEngine}</strong>
                  </span>
                  <Link href={fn.targetRoute} className="font-semibold text-[#0E7490] hover:underline">
                    Open Module →
                  </Link>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>

        <TabsContent value="security">
          <Card className="border-[#CBD5E1]">
            <CardHeader>
              <CardTitle className="text-sm font-bold text-[#102D50] flex items-center gap-2">
                <Lock className="h-4 w-4 text-[#D4A843]" />
                AI Governance &amp; Isolation Guarantees
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-1.5 text-xs text-[#172B45]">
              <p>• Server-side API key isolation only; zero keys in client bundles or MSI packages.</p>
              <p>• Sensitive salary and student tasks route to local Ollama or deterministic fallback.</p>
              <p>• Zero autonomous financial transactions; all writes require existing ERP approval chains.</p>
              <p>• Existing ERP modules continue operating normally when all AI providers are disabled.</p>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
