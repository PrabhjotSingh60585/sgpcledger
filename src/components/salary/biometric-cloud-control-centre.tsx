'use client';

import * as React from 'react';
import {
  Activity,
  CheckCircle2,
  Cloud,
  Cpu,
  Database,
  FileSearch,
  Lock,
  RefreshCw,
  Settings2,
  ShieldCheck,
  Users,
  XCircle,
} from 'lucide-react';
import { getAuth } from 'firebase/auth';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useData } from '@/context/data-context';
import { getBiometricDevicesAction } from '@/app/actions';
import type { BiometricDevice } from '@/lib/types';
import { BiometricDataPullCentre } from './biometric-data-pull-centre';
import {
  DEPRECATED_BIOMETRIC_METHODS,
  type CloudDiagnosticsResult,
} from '@/lib/biometric-cloud-diagnostics';

interface BiometricLogRecord {
  id?: string;
  employeeId?: string;
  biometricId?: string;
  employeeName?: string;
  timestamp?: string;
  punchTime?: string;
  direction?: string;
  deviceId?: string;
  branchId?: string;
  source?: string;
  status?: string;
}

interface DiagnosticsPayload {
  ok: boolean;
  cloudApi?: CloudDiagnosticsResult;
  canonicalEndpoint?: string;
  firestore?: { status: string; details: string };
  checkedAt?: string;
  error?: string;
}

export interface BiometricCloudControlCentreProps {
  branchId: string;
  onOpenApiSettings?: () => void;
  onSyncCompleted?: () => void | Promise<void>;
}

const TABS = [
  { key: 'overview', label: 'Overview', icon: Activity },
  { key: 'config', label: 'Cloud API Config', icon: Settings2 },
  { key: 'sync', label: 'Data Sync Centre', icon: Cloud },
  { key: 'records', label: 'Records Monitor', icon: FileSearch },
  { key: 'mapping', label: 'Employee Mapping', icon: Users },
  { key: 'processing', label: 'Attendance Processing', icon: Cpu },
  { key: 'security', label: 'Security & Access', icon: Lock },
  { key: 'logs', label: 'Sync Logs & Diagnostics', icon: Database },
] as const;

export function BiometricCloudControlCentre({
  branchId,
  onOpenApiSettings,
  onSyncCompleted,
}: BiometricCloudControlCentreProps) {
  const { currentUser } = useData();
  const [activeTab, setActiveTab] = React.useState<(typeof TABS)[number]['key']>('overview');
  const [loading, setLoading] = React.useState(false);
  const [diagnostics, setDiagnostics] = React.useState<DiagnosticsPayload | null>(null);
  const [records, setRecords] = React.useState<BiometricLogRecord[]>([]);
  const [devices, setDevices] = React.useState<BiometricDevice[]>([]);
  const [error, setError] = React.useState('');

  const getToken = React.useCallback(async (): Promise<string> => {
    try {
      const live = getAuth().currentUser;
      if (live && typeof live.getIdToken === 'function') return live.getIdToken();
    } catch {
      // Fallback to context user
    }
    if (currentUser && typeof (currentUser as any).getIdToken === 'function') {
      return (currentUser as any).getIdToken();
    }
    return '';
  }, [currentUser]);

  const runDiagnostics = React.useCallback(async () => {
    if (!branchId) return;
    setLoading(true);
    setError('');
    try {
      const token = await getToken();
      const headers: HeadersInit = token ? { Authorization: `Bearer ${token}` } : {};
      const res = await fetch(`/api/biometric/test?branchId=${encodeURIComponent(branchId)}`, {
        headers,
        cache: 'no-store',
      });
      const data = (await res.json()) as DiagnosticsPayload;
      setDiagnostics(data);
      if (!res.ok && data.error) setError(data.error);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach Biometric Cloud diagnostics.');
    } finally {
      setLoading(false);
    }
  }, [branchId, getToken]);

  const loadRecentRecords = React.useCallback(async () => {
    if (!branchId) return;
    try {
      const token = await getToken();
      const headers: HeadersInit = token ? { Authorization: `Bearer ${token}` } : {};
      const res = await fetch(`/api/biometric/sync?branchId=${encodeURIComponent(branchId)}&limit=50`, {
        headers,
        cache: 'no-store',
      });
      if (!res.ok) return;
      const data = (await res.json()) as { logs?: BiometricLogRecord[]; records?: BiometricLogRecord[]; data?: BiometricLogRecord[] };
      const list = Array.isArray(data.logs)
        ? data.logs
        : Array.isArray(data.records)
          ? data.records
          : Array.isArray(data.data)
            ? data.data
            : [];
      setRecords(list);
    } catch {
      // Keep UI clean; diagnostics surfaces connection errors
    }
  }, [branchId, getToken]);

  const loadDevices = React.useCallback(async () => {
    if (!branchId) return;
    try {
      const token = await getToken();
      if (!token) return;
      const res = await getBiometricDevicesAction(branchId, token);
      if (res.success && Array.isArray(res.devices)) {
        setDevices(res.devices);
      }
    } catch {
      // Keep list empty; never show fake/demo devices
    }
  }, [branchId, getToken]);

  React.useEffect(() => {
    void runDiagnostics();
    void loadRecentRecords();
    void loadDevices();
  }, [runDiagnostics, loadRecentRecords, loadDevices]);

  const cloud = diagnostics?.cloudApi;
  const isConnected = cloud?.status === 'connected';

  return (
    <div className="space-y-4">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-gradient-to-r from-slate-950 via-emerald-950 to-slate-900 px-5 py-4 text-white shadow-md">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Cloud className="h-5 w-5 text-emerald-300" />
            <h2 className="text-lg font-bold tracking-tight">Biometric Cloud Control Centre</h2>
            <Badge
              variant="outline"
              className={
                isConnected
                  ? 'border-emerald-300/40 bg-emerald-500/20 text-emerald-100'
                  : 'border-amber-300/40 bg-amber-500/20 text-amber-100'
              }
            >
              {cloud?.label || 'Awaiting live verification'}
            </Badge>
          </div>
          <p className="text-xs text-slate-300">
            Single cloud API architecture · Canonical endpoint: <code className="font-mono text-emerald-200">/api/biometric/sync</code> · Branch: <b>{branchId || '—'}</b>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              void runDiagnostics();
              void loadRecentRecords();
            }}
            disabled={loading}
            className="h-9 gap-1.5 border-white/20 bg-white/10 text-xs font-bold text-white hover:bg-white/20"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Run Cloud Check
          </Button>
          {onOpenApiSettings && (
            <Button
              type="button"
              size="sm"
              onClick={onOpenApiSettings}
              className="h-9 gap-1.5 bg-emerald-600 text-xs font-bold text-white hover:bg-emerald-500"
            >
              <Settings2 className="h-3.5 w-3.5" /> API Key &amp; Webhook Setup
            </Button>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-800">
          {error}
        </div>
      )}

      {/* Live DB-backed KPI strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: 'Records received', value: cloud ? String(cloud.metrics.received) : '—' },
          { label: 'Records saved', value: cloud ? String(cloud.metrics.saved) : '—' },
          { label: 'Duplicates', value: cloud ? String(cloud.metrics.duplicated) : '—' },
          { label: 'Rejected records', value: cloud ? String(cloud.metrics.rejected) : '—' },
        ].map((kpi) => (
          <Card key={kpi.label} className="rounded-2xl">
            <CardContent className="p-4">
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                {kpi.label}
              </p>
              <p className="mt-1 text-2xl font-black tabular-nums">{kpi.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* 8-Tab Control Centre */}
      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as (typeof TABS)[number]['key'])} className="space-y-4">
        <div className="overflow-x-auto pb-1">
          <TabsList className="inline-flex h-auto min-w-full gap-1 rounded-2xl border bg-muted/60 p-1.5">
            {TABS.map((t) => {
              const Icon = t.icon;
              return (
                <TabsTrigger
                  key={t.key}
                  value={t.key}
                  className="gap-1.5 rounded-xl px-3 py-2 text-xs font-bold whitespace-nowrap data-[state=active]:bg-background data-[state=active]:shadow-sm"
                >
                  <Icon className="h-3.5 w-3.5" /> {t.label}
                </TabsTrigger>
              );
            })}
          </TabsList>
        </div>

        {/* 01. Overview */}
        <TabsContent value="overview" className="mt-0">
          <Card className="rounded-2xl">
            <CardHeader>
              <CardTitle className="text-base">Biometric Cloud Health</CardTitle>
              <CardDescription>{cloud?.summary || 'Run a cloud check to verify Firestore, API credentials, and webhook delivery.'}</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-3 text-xs">
              <div className="rounded-xl border p-3.5 space-y-1">
                <p className="font-bold text-muted-foreground uppercase text-[10px]">Firestore Store</p>
                <p className="flex items-center gap-1.5 font-bold">
                  {diagnostics?.firestore?.status === 'Connected' ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  ) : (
                    <XCircle className="h-4 w-4 text-rose-500" />
                  )}
                  {diagnostics?.firestore?.status || 'Pending check'}
                </p>
              </div>
              <div className="rounded-xl border p-3.5 space-y-1">
                <p className="font-bold text-muted-foreground uppercase text-[10px]">Sync Mode</p>
                <p className="font-bold">
                  {cloud?.mode === 'webhook_push_and_pull' ? 'Webhook Push + Pull' : 'Webhook Push Only'}
                </p>
              </div>
              <div className="rounded-xl border p-3.5 space-y-1">
                <p className="font-bold text-muted-foreground uppercase text-[10px]">Last Verified Sync</p>
                <p className="font-bold">{cloud?.metrics.lastDeliveryAt || 'None recorded'}</p>
              </div>
              <div className="rounded-xl border p-3.5 space-y-1.5 sm:col-span-3">
                <p className="font-bold text-muted-foreground uppercase text-[10px]">Registered Real Biometric Devices ({devices.length})</p>
                {devices.length === 0 ? (
                  <p className="text-muted-foreground">No biometric devices registered for this branch yet. Register a real device serial number to enable automatic pulls — no demo devices are shown.</p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {devices.map((d, idx) => {
                      const devId = String((d as any).serialNumber || (d as any).deviceId || d.id || '');
                      return (
                        <Badge key={devId || idx} variant="outline" className="font-mono text-[11px]">
                          {(d as any).name || 'Device'} · ID: {devId}
                        </Badge>
                      );
                    })}
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* 02. Cloud API Configuration */}
        <TabsContent value="config" className="mt-0">
          <Card className="rounded-2xl">
            <CardHeader>
              <CardTitle className="text-base">Cloud API Configuration</CardTitle>
              <CardDescription>
                One authoritative configuration per branch. Only documented provider parameters are enabled.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border p-3"><b>Canonical Ingestion Endpoint:</b> <code>POST /api/biometric/sync</code></div>
                <div className="rounded-xl border p-3"><b>Branch Binding:</b> <code>{branchId || 'Unselected'}</code></div>
                <div className="rounded-xl border p-3"><b>Authentication:</b> Bearer API Key (branch-bound)</div>
                <div className="rounded-xl border p-3"><b>Outbound Pull Status:</b> {cloud?.mode === 'webhook_push_and_pull' ? 'Configured' : 'Awaiting documented RealTime pull API'}</div>
              </div>
              {onOpenApiSettings && (
                <Button type="button" size="sm" onClick={onOpenApiSettings} className="gap-1.5">
                  <Settings2 className="h-3.5 w-3.5" /> Manage API Keys &amp; Webhook
                </Button>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* 03. Data Synchronisation Centre */}
        <TabsContent value="sync" className="mt-0">
          <BiometricDataPullCentre
            currentBranchId={branchId}
            onPullCompleted={async () => {
              await runDiagnostics();
              await loadRecentRecords();
              if (onSyncCompleted) await onSyncCompleted();
            }}
          />
        </TabsContent>

        {/* 04. Biometric Records Monitor */}
        <TabsContent value="records" className="mt-0">
          <Card className="rounded-2xl">
            <CardHeader>
              <CardTitle className="text-base">Recent Persisted Biometric Records</CardTitle>
              <CardDescription>Loaded directly from Firestore via <code>GET /api/biometric/sync</code>.</CardDescription>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b bg-muted/40 text-[11px] uppercase text-muted-foreground">
                  <tr>
                    <th className="p-2.5">Employee ID</th>
                    <th className="p-2.5">Name</th>
                    <th className="p-2.5">Timestamp</th>
                    <th className="p-2.5">Device</th>
                    <th className="p-2.5">Direction</th>
                    <th className="p-2.5">Source</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {records.slice(0, 50).map((r, idx) => (
                    <tr key={r.id || idx}>
                      <td className="p-2.5 font-mono">{r.employeeId || r.biometricId || '—'}</td>
                      <td className="p-2.5 font-medium">{r.employeeName || 'Unmapped'}</td>
                      <td className="p-2.5 tabular-nums">{r.timestamp || r.punchTime || '—'}</td>
                      <td className="p-2.5">{r.deviceId || '—'}</td>
                      <td className="p-2.5">{r.direction || '—'}</td>
                      <td className="p-2.5">{r.source || 'cloud_api'}</td>
                    </tr>
                  ))}
                  {records.length === 0 && (
                    <tr>
                      <td colSpan={6} className="p-6 text-center text-muted-foreground">
                        No biometric records found in Firestore for branch {branchId || '—'}.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* 05. Employee Mapping */}
        <TabsContent value="mapping" className="mt-0">
          <Card className="rounded-2xl p-6 text-xs text-muted-foreground space-y-2">
            <h3 className="text-sm font-bold text-foreground">Employee &amp; Device Mapping</h3>
            <p>
              Biometric punches are matched strictly by <b>employee ID</b> (`lib/biometric-employee-mapping.ts`) — never guessed by name alone. Unmapped IDs are preserved as exceptions for review without corrupting payroll.
            </p>
          </Card>
        </TabsContent>

        {/* 06. Attendance Processing */}
        <TabsContent value="processing" className="mt-0">
          <Card className="rounded-2xl p-6 text-xs text-muted-foreground space-y-2">
            <h3 className="text-sm font-bold text-foreground">Attendance Matrix &amp; ERP Integration</h3>
            <p>
              Validated cloud punches flow through the central Attendance Ingestion Engine (`lib/attendance-ingest.ts`) and Attendance Auto-Process Engine (`lib/attendance-auto-process.ts`) into Staff Attendance, Timetable Studio 2.0 availability checks, Leave, and Salary Approval. Finalized salary periods remain locked.
            </p>
          </Card>
        </TabsContent>

        {/* 07. Security & Access */}
        <TabsContent value="security" className="mt-0">
          <Card className="rounded-2xl p-6 space-y-3 text-xs">
            <div className="flex items-center gap-2 font-bold text-sm">
              <ShieldCheck className="h-4 w-4 text-emerald-600" /> Security &amp; Deprecated Methods
            </div>
            <p className="text-muted-foreground">
              Every cloud request is authenticated server-side, cryptographically bound to a single branch ID, and protected against duplicate replay batches.
            </p>
            <div className="space-y-1.5">
              <p className="font-bold text-[11px] uppercase text-muted-foreground">Removed / Deprecated Legacy Paths</p>
              <ul className="list-disc pl-5 text-muted-foreground space-y-0.5">
                {DEPRECATED_BIOMETRIC_METHODS.map((m) => (
                  <li key={m}>{m}</li>
                ))}
              </ul>
            </div>
          </Card>
        </TabsContent>

        {/* 08. Sync Logs & Diagnostics */}
        <TabsContent value="logs" className="mt-0">
          <Card className="rounded-2xl">
            <CardHeader>
              <CardTitle className="text-base">Diagnostic Snapshot</CardTitle>
              <CardDescription>Last checked: {diagnostics?.checkedAt || 'Not run yet'}</CardDescription>
            </CardHeader>
            <CardContent>
              <pre className="overflow-x-auto rounded-xl border bg-muted/40 p-3 text-[11px]">
                {JSON.stringify(diagnostics || { status: 'pending' }, null, 2)}
              </pre>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
