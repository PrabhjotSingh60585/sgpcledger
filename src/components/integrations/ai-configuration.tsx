'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { Network } from 'lucide-react';
import { AiInstitutionSettings } from './ai-institution-settings';
import { requestAiApi } from '@/lib/ai/api-response';
import { AI_PROVIDER_CATALOGUE, type GatewayModelDescriptor } from '@/lib/ai/provider-catalog';
import { useUser } from '@/firebase/auth/use-user';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

const labels = { vercel_gateway: 'Vercel AI Gateway' };
const modules = ['copilot', 'ocr', 'examinations', 'documents'];
const samples = {
  summary: 'Summarize a notice',
  translation: 'Translate a sample',
  classification: 'Classify a document',
  json: 'Structured JSON output check',
  vision: 'Synthetic 1x1 PNG vision check',
};
const probeModes = {
  text: 'Text OK probe',
  json: 'JSON schema probe',
  vision: 'Vision 1x1 PNG probe',
};
type Provider = keyof typeof labels;
type Sample = keyof typeof samples;
type ProbeMode = keyof typeof probeModes;
type PeriodFilter = 'all' | '24h' | '7d' | '30d';
type ProviderMap<T> = Partial<Record<Provider, T>>;
type Settings = {
  models: ProviderMap<string>; rates: ProviderMap<number>;
  backupModel: string | null; visionModel: string; visionBackupModel: string | null;
  daily: number; monthly: number; dailyUsd: number | null; monthlyUsd: number | null;
  paused: boolean; disabled: string[]; privacy: ProviderMap<string[]>;
  policyVersion?: number;
};
type Entry = {
  at: string; module: string; provider?: Provider; model?: string; institution?: string | null;
  status: string; tokens?: number; promptTokens?: number | null; completionTokens?: number | null;
  upstreamProvider?: string | null; requestId?: string | null; correlationId?: string | null;
  estimatedUsd?: number;
};
type Snapshot = {
  hardware?: {architecture:string;cpuThreads:number;memoryGiB:number};
  buildInfo?: { gitSha: string | null; environment: string };
  settings: Settings; configured: ProviderMap<boolean>;
  health: ProviderMap<{ status: string; at: string; latencyMs: number | null }>;
  activity: Entry[]; functions: { id: string; label: string; mode?: 'deterministic' | 'advisory' }[]; partial?: boolean;
};
const ids = Object.keys(labels) as Provider[];
const selectStyle = 'mt-1 block h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';
const rowStyle = 'grid gap-3 sm:grid-cols-2';
const groupStyle = 'space-y-4 border-t pt-4';
const legendStyle = 'text-sm font-semibold';
const errorMessage = (error: unknown) => error instanceof Error ? error.message : 'Request failed.';

export function AiConfiguration({ refreshRevision = 0 }: { refreshRevision?: number } = {}) {
  const { user } = useUser();
  return user ? <ConnectCentre key={user.uid} user={user} refreshRevision={refreshRevision} /> : null;
}

function ConnectCentre({ user, refreshRevision }: { user: User; refreshRevision: number }) {
  const [snapshot, setSnapshot] = useState<Snapshot>();
  const [draft, setDraft] = useState<Settings>();
  const selected: Provider = 'vercel_gateway';
  const [testModel, setTestModel] = useState('');
  const [testMode, setTestMode] = useState<ProbeMode>('text');
  const [models, setModels] = useState<string[]>([]);
  const [catalog, setCatalog] = useState<GatewayModelDescriptor[]>([]);
  const [catalogMeta, setCatalogMeta] = useState<{ fetchedAt: string | null; cached: boolean }>();
  const [catalogQuery, setCatalogQuery] = useState('');
  const [catalogFilter, setCatalogFilter] = useState<'all' | 'vision' | 'reasoning'>('all');
  const [sample, setSample] = useState<Sample>('summary');
  const [playgroundModel, setPlaygroundModel] = useState('');
  const [answer, setAnswer] = useState('');
  const [search, setSearch] = useState('');
  const [activityModuleFilter, setActivityModuleFilter] = useState('');
  const [activityModelFilter, setActivityModelFilter] = useState('');
  const [activityBranchFilter, setActivityBranchFilter] = useState('');
  const [activityPeriodFilter, setActivityPeriodFilter] = useState<PeriodFilter>('all');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [verified, setVerified] = useState(false);
  const endpoint = useRef<string | undefined>(undefined);
  const autoConnectedRef = useRef(false);
  const reqGenRef = useRef(0);
  const call = useCallback(async (body?: unknown) => {
    const token = await user.getIdToken();
    if (!token || token === 'offline-token') {
      throw new Error('Online Firebase sign-in required. Offline or anonymous sessions cannot access cloud AI settings.');
    }
    const doFetch = (bearer: string) =>
      requestAiApi('settings', {
        method: body ? 'POST' : 'GET', cache: 'no-store',
        headers: { Authorization: 'Bearer ' + bearer, 'Content-Type': 'application/json', Accept: 'application/json' },
        body: body ? JSON.stringify(body) : undefined,
      }, endpoint.current);

    let response;
    try {
      response = await doFetch(token);
    } catch (err) {
      // A04: On GET 401, force-refresh the Firebase ID token once and retry the same route.
      const msg = err instanceof Error ? err.message : String(err);
      if (!body && /authentication required|expired|401/i.test(msg)) {
        const refreshed = await user.getIdToken(true);
        if (!refreshed || refreshed === 'offline-token') {
          throw new Error('Online Firebase sign-in required.');
        }
        response = await doFetch(refreshed);
      } else {
        throw err;
      }
    }
    endpoint.current = response.endpoint;
    return response.data;
  }, [user]);
  const reload = useCallback(async (replaceDraft: boolean) => {
    const gen = ++reqGenRef.current;
    setVerified(false);
    const data: Snapshot = await call();
    if (gen !== reqGenRef.current) return;
    if (!data.settings || !data.configured || !data.health || !Array.isArray(data.activity) || !Array.isArray(data.functions)) {
      throw new Error('AI configuration response is incomplete. Please retry.');
    }
    setSnapshot(data);
    setVerified(true);
    if (replaceDraft) setDraft(data.settings);
  }, [call]);
  useEffect(() => { setError(''); void reload(true).catch(e => setError(errorMessage(e))); }, [reload, refreshRevision]);

  useEffect(() => {
    if (!verified || !snapshot?.configured.vercel_gateway || snapshot.settings.paused || autoConnectedRef.current) return;
    autoConnectedRef.current = true;
    let cancelled = false;
    (async () => {
      try {
        const modelsRes = await call({ action: 'models', provider: selected });
        if (cancelled) return;
        const list = Array.isArray(modelsRes.models) ? modelsRes.models : [];
        const items = Array.isArray(modelsRes.catalog) ? modelsRes.catalog : [];
        setModels(list);
        setCatalog(items);
        setCatalogMeta({ fetchedAt: modelsRes.fetchedAt || null, cached: Boolean(modelsRes.cached) });
        if (snapshot.health.vercel_gateway?.status !== 'healthy') {
          const testRes = await call({ action: 'test', provider: selected, mode: 'text' });
          if (cancelled) return;
          if (testRes?.message) setNotice(String(testRes.message));
          await reload(false);
        }
      } catch {
        // Keep manual controls available if auto-connect probe fails
      }
    })();
    return () => { cancelled = true; };
  }, [verified, snapshot, call, reload]);

  function patch(changes: Partial<Settings>) {
    setDraft(value => value && { ...value, ...changes });
  }
  async function run(action: 'save' | 'test' | 'models' | 'refreshModels' | 'playground' | 'reload') {
    setBusy(true);
    setError('');
    setNotice('');
    if (action === 'playground') setAnswer('');
    try {
      if (action === 'reload') { await reload(true); return; }
      if (!verified) throw new Error('Reload verified server settings before making changes.');
      const apiAction = action === 'refreshModels' ? 'models' : action;
      const result = await call(apiAction === 'save'
        ? { action: 'save', settings: draft }
        : {
            action: apiAction,
            provider: selected,
            ...(action === 'refreshModels' ? { forceRefresh: true } : {}),
            ...(action === 'playground' ? { sample, ...(playgroundModel ? { model: playgroundModel } : {}) } : {}),
            ...(action === 'test' ? { mode: testMode, ...(testModel ? { model: testModel } : {}) } : {}),
          });
      if (apiAction === 'models') {
        const list = Array.isArray(result.models) ? result.models : [];
        const items = Array.isArray(result.catalog) ? result.catalog : [];
        setModels(list);
        setCatalog(items);
        setCatalogMeta({ fetchedAt: result.fetchedAt || null, cached: Boolean(result.cached) });
        setNotice(`${list.length} available models for ${labels[selected]}${result.cached ? ' (cached)' : ''}.`);
      } else if (apiAction === 'save') {
        setTestModel('');
        setNotice(result.message);
        await reload(true);
      } else if (apiAction === 'test') {
        const meta = [result.upstreamProvider, result.correlationId ? `cid:${result.correlationId.slice(0, 8)}` : ''].filter(Boolean).join(' · ');
        setNotice(result.message + (meta ? ` (${meta})` : ''));
        await reload(false);
      } else {
        const meta = [result.model, result.latencyMs ? `${result.latencyMs} ms` : ''].filter(Boolean).join(' · ');
        setAnswer(meta ? `[${meta}]\n${result.text}` : result.text);
        await reload(false);
      }
    } catch (e) {
      setError(errorMessage(e));
      if (action === 'test' || action === 'playground') await reload(false).catch(() => {});
    } finally { setBusy(false); }
  }

  const registry = (snapshot?.functions || []).filter(f => (f.id + ' ' + f.label).toLowerCase().includes(search.trim().toLowerCase()));
  const allowed = draft?.privacy[selected] ?? modules;
  const dirty = JSON.stringify(draft) !== JSON.stringify(snapshot?.settings);
  const savedModels = [...new Set([snapshot?.settings.models.vercel_gateway, snapshot?.settings.backupModel,
    snapshot?.settings.visionModel, snapshot?.settings.visionBackupModel].filter((m):m is string => Boolean(m)))];
  const filteredCatalog = catalog.filter(item => {
    const q = catalogQuery.trim().toLowerCase();
    if (q && !(item.id + ' ' + item.creator + ' ' + item.name).toLowerCase().includes(q)) return false;
    if (catalogFilter === 'vision' && item.capabilities.vision !== true) return false;
    if (catalogFilter === 'reasoning' && item.capabilities.reasoning !== true) return false;
    return true;
  }).slice(0, 40);
  const filteredActivity = (snapshot?.activity || []).filter(row => {
    if (activityModuleFilter && row.module !== activityModuleFilter) return false;
    if (activityModelFilter && !String(row.model || '').toLowerCase().includes(activityModelFilter.trim().toLowerCase())) return false;
    if (activityBranchFilter && !String(row.institution || '').toLowerCase().includes(activityBranchFilter.trim().toLowerCase())) return false;
    if (activityPeriodFilter !== 'all') {
      const ts = Date.parse(row.at || '');
      const windowMs = activityPeriodFilter === '24h' ? 86400000 : activityPeriodFilter === '7d' ? 7 * 86400000 : 30 * 86400000;
      if (!Number.isFinite(ts) || Date.now() - ts > windowMs) return false;
    }
    return true;
  });
  const activityModules = [...new Set((snapshot?.activity || []).map(a => a.module).filter(Boolean))];
  const spendCapActive = draft ? (draft.dailyUsd !== null || draft.monthlyUsd !== null) : false;

  return <section id="ai-configuration" aria-labelledby="connect-centre-title" className="min-w-0 overflow-hidden rounded-xl border bg-card text-card-foreground shadow-sm">
    <header className="flex flex-wrap items-center justify-between gap-3 border-b p-5">
      <div className="flex items-center gap-3">
        <Network aria-hidden="true" className="h-6 w-6 shrink-0 text-emerald-700 dark:text-emerald-400" />
        <div><p className="text-xs font-medium text-muted-foreground">SGPC Ledger Intelligence Engine</p>
          <h2 id="connect-centre-title" className="text-xl font-semibold tracking-tight">AI Connect Centre</h2></div>
      </div>
      {snapshot?.buildInfo && <p className="text-xs text-muted-foreground">
        Env: {snapshot.buildInfo.environment}{snapshot.buildInfo.gitSha ? ` · Build ${snapshot.buildInfo.gitSha}` : ''}
        {snapshot.settings.policyVersion ? ` · Policy v${snapshot.settings.policyVersion}` : ''}
      </p>}
    </header>
    <div className="space-y-4 p-4 sm:p-5">
      {!draft && !error && <p role="status" className="text-sm text-muted-foreground">Loading gateway settings…</p>}
      {!verified && error && <div className="rounded-md border bg-muted/40 p-3 space-y-2 text-sm">
        <p className="font-semibold">Gateway catalogue · read-only</p>
        <p className="text-muted-foreground">Saved settings could not be verified. Saving and connection tests are disabled until the server responds.</p>
        <ul className="grid gap-2 sm:grid-cols-2">{AI_PROVIDER_CATALOGUE.map(item => <li key={item.provider} className="rounded border bg-background p-2"><p className="font-medium">{item.label}</p><p className="text-xs text-muted-foreground">Connection status unavailable</p></li>)}</ul>
      </div>}
      {snapshot?.partial && verified && <p className="rounded-md border border-amber-300 p-3 text-xs text-amber-900">Provider settings loaded. Some registry or activity entries could not be retrieved; their absence is not a health result.</p>}
      {draft && snapshot && <fieldset disabled={busy || !verified} className="min-w-0 text-sm">
        <legend className="sr-only">AI Connect Centre settings and diagnostics</legend>
        <Tabs defaultValue="gateway">
          <TabsList aria-label="Connect Centre sections" className="flex w-full flex-wrap justify-start">
            {['Gateway', 'Policies', 'Institution', 'Playground', 'Registry', 'Activity'].map(name =>
              <TabsTrigger key={name} value={name.toLowerCase()}>{name}</TabsTrigger>)}
          </TabsList>
          <TabsContent value="gateway" className="space-y-5 pt-3">
            <h3 className={legendStyle}>Vercel AI Gateway</h3>
            <div className="rounded-md border bg-muted/30 p-3 space-y-2">
              <p className="font-medium">{snapshot.configured.vercel_gateway ? 'Server credential configured' : 'Server credential missing'}</p>
              <p className="text-xs text-muted-foreground">One server-only AI_GATEWAY_API_KEY. Set it in Vercel Project Settings → Environment Variables. Manage other provider credentials using Vercel BYOK; no keys are entered or stored in SGPC Ledger.</p>
              <a href="https://vercel.com/docs/ai-gateway/authentication-and-byok/byok" target="_blank" rel="noopener noreferrer" className="text-sm underline">Manage provider credentials in Vercel</a>
            </div>
            <div className={rowStyle}>
              <label>Primary text model<Input className="mt-1 font-mono" list="ai-models" value={draft.models.vercel_gateway ?? ''} onChange={e => patch({ models: { vercel_gateway: e.target.value } })} /></label>
              <label>Backup text model<Input className="mt-1 font-mono" list="ai-models" placeholder="No backup" value={draft.backupModel ?? ''} onChange={e => patch({backupModel:e.target.value || null})} /></label>
              <label>Vision / OCR model<Input className="mt-1 font-mono" list="ai-models" value={draft.visionModel} onChange={e => patch({visionModel:e.target.value})} /></label>
              <label>Backup vision model<Input className="mt-1 font-mono" list="ai-models" placeholder="No backup" value={draft.visionBackupModel ?? ''} onChange={e => patch({visionBackupModel:e.target.value || null})} /></label>
              <datalist id="ai-models">{models.map(model => <option key={model} value={model} />)}</datalist>
            </div>
            <p className="text-xs text-muted-foreground">Select creator/model IDs from the Gateway catalogue. Choose image-input capable models for vision and OCR. Backup attempts use the same Gateway key and count against usage limits.</p>
            <label className="block">Conservative estimated USD per million tokens (all approved models)<Input className="mt-1" type="number" min="0" step="any" value={draft.rates[selected] ?? ''} onChange={e => patch({ rates: { ...draft.rates, [selected]: e.target.value === '' ? undefined : Number(e.target.value) } })} /></label>
            <p className="text-xs text-muted-foreground">Use an upper-bound input/output rate across your selected models. Estimates are not invoices; review actual charges in Vercel.</p>
            {spendCapActive && <p className="rounded-md border border-amber-300 bg-amber-50 p-2.5 text-xs text-amber-900">Spend limit notice: Vision/OCR image calls are blocked when Daily or Monthly USD caps are active because image tokenization cannot be reliably pre-estimated.</p>}
            <div className="flex flex-wrap items-end gap-2">
              <Button type="button" variant="outline" onClick={() => run('models')}>Load available models</Button>
              {catalogMeta && <Button type="button" variant="ghost" onClick={() => run('refreshModels')}>Refresh list</Button>}
              <label className="min-w-0">Test saved model<select className={selectStyle} value={testModel} onChange={e=>setTestModel(e.target.value)}><option value="">Primary text model</option>{savedModels.map(m => <option key={m} value={m}>{m}</option>)}</select></label>
              <label className="min-w-0">Probe type<select className={selectStyle} value={testMode} onChange={e=>setTestMode(e.target.value as ProbeMode)}>{Object.entries(probeModes).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
              <Button type="button" variant="outline" onClick={() => run('test')}>Test saved connection</Button>
            </div>
            {catalog.length > 0 && <div className="space-y-3 rounded-md border p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold">Gateway Model Catalogue ({catalog.length}{catalogMeta?.fetchedAt ? ` · synced ${new Date(catalogMeta.fetchedAt).toLocaleTimeString()}` : ''})</p>
                <div className="flex flex-wrap gap-2">
                  <Input type="search" aria-label="Filter Gateway models" placeholder="Search creator or model" className="h-8 w-52 text-xs" value={catalogQuery} onChange={e => setCatalogQuery(e.target.value)} />
                  <select aria-label="Filter by capability" className="h-8 rounded-md border border-input bg-background px-2 text-xs" value={catalogFilter} onChange={e => setCatalogFilter(e.target.value as 'all'|'vision'|'reasoning')}>
                    <option value="all">All capabilities</option>
                    <option value="vision">Vision declared</option>
                    <option value="reasoning">Reasoning declared</option>
                  </select>
                </div>
              </div>
              <ul className="max-h-64 divide-y overflow-y-auto text-xs">
                {filteredCatalog.map(item => <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <div>
                    <p className="font-mono font-medium">{item.id} <span className="font-sans text-muted-foreground">({item.creator} · {item.capabilityStatus})</span></p>
                    <p className="text-muted-foreground">
                      Vision: {item.capabilities.vision === true ? 'Yes' : item.capabilities.vision === false ? 'No' : 'Unknown'}
                      {item.capabilities.reasoning ? ' · Reasoning' : ''}
                      {item.contextWindow ? ` · ${item.contextWindow.toLocaleString()} ctx` : ''}
                      {item.pricing.inputPerMillionUsd != null ? ` · $${item.pricing.inputPerMillionUsd}/1M in` : ''}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    <Button type="button" size="sm" variant="outline" className="h-7 px-2 text-[11px]" onClick={() => patch({ models: { vercel_gateway: item.id } })}>Primary</Button>
                    <Button type="button" size="sm" variant="outline" className="h-7 px-2 text-[11px]" onClick={() => patch({ backupModel: item.id })}>Backup</Button>
                    <Button type="button" size="sm" variant="outline" className="h-7 px-2 text-[11px]" disabled={item.capabilities.vision === false} onClick={() => patch({ visionModel: item.id })}>Vision</Button>
                  </div>
                </li>)}
                {filteredCatalog.length === 0 && <li className="py-2 text-muted-foreground">No matching models in loaded catalogue.</li>}
              </ul>
            </div>}
          </TabsContent>
          <TabsContent value="policies" className="space-y-5 pt-3">
            <div className="rounded-md border p-3"><label className="flex items-center gap-2 font-semibold"><input type="checkbox" checked={!!draft.paused} onChange={e => patch({ paused: e.target.checked })} />Pause AI gateway</label>
              <p className="mt-1 text-xs text-muted-foreground">Save to pause every Gateway model.</p></div>
            <h3 className={legendStyle}>Usage limits · UTC</h3>
            <div className={rowStyle}>{(['daily', 'monthly'] as const).map(period =>
              <label key={period}><span className="capitalize">{period}</span> request limit<Input type="number" min="0" value={draft[period]} onChange={e => patch({ [period]: Number(e.target.value) })} /></label>)}
              {(['dailyUsd', 'monthlyUsd'] as const).map(period =>
                <label key={period}>{period === 'dailyUsd' ? 'Daily' : 'Monthly'} spend limit (USD)<Input type="number" step="any" min="0" placeholder="No cap" value={draft[period] ?? ''} onChange={e => patch({ [period]: e.target.value === '' ? null : Number(e.target.value) })} /></label>)}
            </div>
            {spendCapActive && <p className="rounded-md border border-amber-300 bg-amber-50 p-2.5 text-xs text-amber-900">Active USD spend caps block unknown-priced Vision/OCR image uploads so spend cannot exceed configured limits.</p>}
            <fieldset className={groupStyle}><legend className={legendStyle}>Modules allowed to use AI</legend>
              <div className="flex flex-wrap gap-4">{modules.map(m => <label key={m} className="capitalize"><input type="checkbox" checked={!draft.disabled.includes(m)} onChange={e => patch({ disabled: e.target.checked ? draft.disabled.filter(x => x !== m) : [...draft.disabled, m] })} /> {m}</label>)}</div>
            </fieldset>
            <fieldset className={groupStyle}><legend className={legendStyle}>Gateway data permissions</legend>
              <div className="flex flex-wrap gap-4">{modules.map(m => <label key={m} className="capitalize"><input type="checkbox" checked={allowed.includes(m)} onChange={e => patch({ privacy: { ...draft.privacy, [selected]: e.target.checked ? [...allowed, m] : allowed.filter(x => x !== m) } })} /> {m}</label>)}</div>
            </fieldset>
          </TabsContent>
          <TabsContent value="institution" className="pt-3"><AiInstitutionSettings call={call} /></TabsContent>
          <TabsContent value="playground" className="space-y-4 pt-3"><h3 className={legendStyle}>Model playground</h3>
            <p className="text-muted-foreground">Run a non-production sample using a saved Gateway model (text, JSON schema, or synthetic 1x1 PNG).</p>
            <div className={rowStyle}>
              <label>Sample task<select className={selectStyle} value={sample} onChange={e => { setSample(e.target.value as Sample); setAnswer(''); }}>
                {Object.entries(samples).map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
              <label>Saved model override<select className={selectStyle} value={playgroundModel} onChange={e => setPlaygroundModel(e.target.value)}>
                <option value="">Default saved primary</option>{savedModels.map(m => <option key={m} value={m}>{m}</option>)}</select></label>
            </div>
            <Button type="button" variant="outline" onClick={() => run('playground')}>Run sample</Button>
            {answer && <div role="status" className="whitespace-pre-wrap break-words rounded-lg border-l-2 border-emerald-600 bg-muted p-4">{answer}</div>}
          </TabsContent>
          <TabsContent value="registry" className="space-y-3 pt-3"><h3 className={legendStyle}>Function registry</h3>
            <Input type="search" aria-label="Search registered ERP functions" placeholder="Search functions" value={search} onChange={e => setSearch(e.target.value)} />
            {registry.length ? <ul className="divide-y">{registry.map(f => <li key={f.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <div><p>{f.label}</p><code className="break-all text-xs text-muted-foreground">{f.id}</code></div>
              <span className="rounded border px-2 py-0.5 text-[11px] text-muted-foreground">{f.mode === 'deterministic' ? 'Deterministic engine' : 'Gateway advisory'}</span>
            </li>)}</ul>
              : <p className="text-muted-foreground">{search ? 'No matching functions.' : 'No functions registered.'}</p>}
          </TabsContent>
          <TabsContent value="activity" className="space-y-4 pt-3">
            <h3 className={legendStyle}>Connection health</h3>
            <ul className="divide-y">{ids.map(id => {
              const probe = snapshot.health[id];
              return <li key={id} className="flex flex-wrap items-baseline justify-between gap-x-3 py-2">
                <span className="font-medium">{labels[id]}</span><span className="text-xs text-muted-foreground">{snapshot.configured[id] ? 'Configured' : 'Unconfigured'} · {probe ? probe.status + ' · ' + new Date(probe.at).toLocaleString() + (probe.latencyMs != null ? ' · ' + probe.latencyMs + ' ms' : '') : 'Untested'}</span>
              </li>;
            })}</ul>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className={legendStyle}>Recent AI activity ({filteredActivity.length})</h3>
              <div className="flex flex-wrap gap-2 text-xs">
                <select aria-label="Filter activity by module" className="h-8 rounded-md border border-input bg-background px-2" value={activityModuleFilter} onChange={e => setActivityModuleFilter(e.target.value)}>
                  <option value="">All modules</option>{activityModules.map(m => <option key={m} value={m}>{m}</option>)}
                </select>
                <Input aria-label="Filter activity by model" placeholder="Filter model" className="h-8 w-36 text-xs" value={activityModelFilter} onChange={e => setActivityModelFilter(e.target.value)} />
                <Input aria-label="Filter activity by branch" placeholder="Filter branch" className="h-8 w-32 text-xs" value={activityBranchFilter} onChange={e => setActivityBranchFilter(e.target.value)} />
                <select aria-label="Filter activity by period" className="h-8 rounded-md border border-input bg-background px-2" value={activityPeriodFilter} onChange={e => setActivityPeriodFilter(e.target.value as PeriodFilter)}>
                  <option value="all">All recent</option><option value="24h">Last 24h</option><option value="7d">Last 7d</option><option value="30d">Last 30d</option>
                </select>
              </div>
            </div>
            {filteredActivity.length ? <ol className="divide-y">{filteredActivity.map((row, i) => <li key={row.at + i} className="space-y-1 py-2">
              <p>{row.module} · {row.status}{row.provider && ' · ' + (labels[row.provider] || row.provider)}{row.model ? ` · ${row.model}` : ''}</p>
              <p className="text-xs text-muted-foreground">
                {new Date(row.at).toLocaleString()}
                {row.institution ? ` · Branch ${row.institution}` : ''}
                {row.tokens != null && ` · ${row.tokens} tokens`}
                {row.estimatedUsd != null && ` · $${row.estimatedUsd.toFixed(6)}`}
                {row.upstreamProvider ? ` · via ${row.upstreamProvider}` : ''}
                {row.correlationId ? ` · ${row.correlationId.slice(0, 8)}` : ''}
              </p>
            </li>)}</ol> : <p className="text-muted-foreground">No matching activity recorded.</p>}
          </TabsContent>
        </Tabs>
        {dirty && <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t pt-4">
          <p className="text-xs text-muted-foreground">Unsaved configuration</p><Button type="button" onClick={() => run('save')}>Save configuration</Button>
        </div>}
      </fieldset>}
      {(busy || notice) && <p role="status" className="text-sm text-muted-foreground">{busy ? 'Working…' : notice}</p>}
      {error && <div role="alert" className="space-y-2 rounded-md border border-destructive/30 p-3 text-sm text-destructive"><p>{error}</p>{!verified && <Button type="button" variant="outline" disabled={busy} onClick={() => run('reload')}>Retry server settings</Button>}</div>}
    </div>
  </section>;
}
