'use client';

import * as React from 'react';
import {
  Activity,
  CheckCircle2,
  Cloud,
  Cpu,
  Database,
  Download,
  FileSearch,
  HardDrive,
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
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useData } from '@/context/data-context';
import { getBiometricDevicesAction } from '@/app/actions';
import type { BiometricDevice } from '@/lib/types';
import { BiometricDataPullCentre } from './biometric-data-pull-centre';
import { OfflineBiometricImporter } from './offline-biometric-importer';
import {
  DEPRECATED_BIOMETRIC_METHODS,
  type CloudDiagnosticsResult,
} from '@/lib/biometric-cloud-diagnostics';
import { computeDailyAttendanceFromPunches } from '@/lib/biometric-attendance-calculator';

interface BiometricLogRecord {
  id?: string;
  employeeId?: string;
  biometricId?: string;
  employeeName?: string;
  logDate?: string;
  logTime?: string;
  timestamp?: string;
  punchTime?: string;
  direction?: string;
  deviceId?: string;
  deviceNo?: string;
  serialNumber?: string;
  branchId?: string;
  source?: string;
  status?: string;
}

function getTodayYmd(): string {
  return new Date(Date.now() + 330 * 60 * 1000).toISOString().slice(0, 10);
}

function shiftYmd(ymd: string, deltaDays: number): string {
  const dt = new Date(`${ymd}T00:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return dt.toISOString().slice(0, 10);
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
  attendanceMonth?: number;
  attendanceYear?: number;
  onAttendancePeriodChange?: (month: number, year: number) => void;
  onOpenApiSettings?: () => void;
  onSyncCompleted?: () => void | Promise<void>;
}

const TABS = [
  { key: 'overview', label: 'Overview', icon: Activity },
  { key: 'config', label: 'Cloud API Config', icon: Settings2 },
  { key: 'sync', label: 'Data Sync Centre', icon: Cloud },
  { key: 'offline', label: 'Offline Upload', icon: HardDrive },
  { key: 'records', label: 'Records Monitor', icon: FileSearch },
  { key: 'mapping', label: 'Employee Mapping', icon: Users },
  { key: 'processing', label: 'Attendance Processing', icon: Cpu },
  { key: 'security', label: 'Security & Access', icon: Lock },
  { key: 'logs', label: 'Sync Logs & Diagnostics', icon: Database },
] as const;

export function BiometricCloudControlCentre({
  branchId,
  attendanceMonth = new Date().getMonth() + 1,
  attendanceYear = new Date().getFullYear(),
  onAttendancePeriodChange,
  onOpenApiSettings,
  onSyncCompleted,
}: BiometricCloudControlCentreProps) {
  const { currentUser } = useData();
  const [activeTab, setActiveTab] = React.useState<(typeof TABS)[number]['key']>('overview');
  const [webhookStatus, setWebhookStatus] = React.useState<any | null>(null);
  const [loadingWebhookStatus, setLoadingWebhookStatus] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [diagnostics, setDiagnostics] = React.useState<DiagnosticsPayload | null>(null);
  const [records, setRecords] = React.useState<BiometricLogRecord[]>([]);
  const [devices, setDevices] = React.useState<BiometricDevice[]>([]);
  const [error, setError] = React.useState('');

  // Date-wise Attendance Log filters (no manual device registration gate required!)
  const [logFromDate, setLogFromDate] = React.useState(() => getTodayYmd());
  const [logToDate, setLogToDate] = React.useState(() => getTodayYmd());
  const [logEmployeeFilter, setLogEmployeeFilter] = React.useState('');
  const [logDeviceFilter, setLogDeviceFilter] = React.useState('ALL');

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

  const loadWebhookStatus = React.useCallback(async () => {
    if (!branchId) return;
    setLoadingWebhookStatus(true);
    try {
      const headers: Record<string, string> = {};
      const token = await getToken();
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch(`/api/biometric/api-key?branchId=${encodeURIComponent(branchId)}`, {
        headers,
        cache: 'no-store',
      });
      if (res.ok) {
        const json = await res.json();
        setWebhookStatus(json?.lastWebhook || json?.webhookStatus || null);
      }
    } catch {
      // Non-fatal diagnostic read
    } finally {
      setLoadingWebhookStatus(false);
    }
  }, [branchId, getToken]);

  React.useEffect(() => {
    if (activeTab === 'logs' || activeTab === 'overview') {
      loadWebhookStatus();
    }
  }, [activeTab, loadWebhookStatus]);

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
      const qs = new URLSearchParams({ branchId, limit: '500' });
      if (logFromDate) qs.set('fromDate', logFromDate);
      if (logToDate) qs.set('toDate', logToDate);
      if (logEmployeeFilter.trim()) qs.set('employeeId', logEmployeeFilter.trim());
      if (logDeviceFilter !== 'ALL') qs.set('deviceId', logDeviceFilter);
      const res = await fetch(`/api/biometric/sync?${qs.toString()}`, {
        headers,
        cache: 'no-store',
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        logs?: BiometricLogRecord[];
        records?: BiometricLogRecord[];
        data?: BiometricLogRecord[];
        discoveredDevices?: string[];
      };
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
  }, [branchId, getToken, logFromDate, logToDate, logEmployeeFilter, logDeviceFilter]);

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

  // Auto-discover real device IDs returned inside the received attendance logs (never fabricate IDs).
  const discoveredDeviceIds = React.useMemo(() => {
    const set = new Set<string>();
    for (const r of records) {
      const id = String(r.serialNumber || r.deviceId || r.deviceNo || '').trim();
      if (id && id.toLowerCase() !== 'biometric_device') set.add(id);
    }
    return Array.from(set).sort();
  }, [records]);

  const filteredRecords = React.useMemo(() => {
    const empQ = logEmployeeFilter.trim().toLowerCase();
    return records.filter((r) => {
      const dateStr = String(r.logDate || r.timestamp || r.punchTime || '').slice(0, 10);
      if (logFromDate && dateStr && dateStr < logFromDate) return false;
      if (logToDate && dateStr && dateStr > logToDate) return false;
      const devId = String(r.serialNumber || r.deviceId || r.deviceNo || '').trim();
      if (logDeviceFilter !== 'ALL' && devId !== logDeviceFilter) return false;
      if (empQ) {
        const hay = `${r.employeeId || ''} ${r.biometricId || ''} ${r.employeeName || ''}`.toLowerCase();
        if (!hay.includes(empQ)) return false;
      }
      return true;
    });
  }, [records, logFromDate, logToDate, logDeviceFilter, logEmployeeFilter]);

  const dailyAttendance = React.useMemo(
    () => computeDailyAttendanceFromPunches({ punches: filteredRecords }),
    [filteredRecords]
  );

  const unmappedEmployeeIds = React.useMemo(() => {
    const set = new Set<string>();
    for (const r of records) {
      const id = String(r.biometricId || r.employeeId || '').trim();
      const name = String(r.employeeName || '').trim().toLowerCase();
      if (id && (!name || name === 'unmapped')) set.add(id);
    }
    return Array.from(set).sort();
  }, [records]);

  const exportLiveLogsCsv = () => {
    const header = 'Employee ID,Name,Date/Time,Device ID,Direction,Source\n';
    const body = filteredRecords
      .map((r) => {
        const realDev = String(r.serialNumber || r.deviceId || r.deviceNo || '').trim();
        const showDev = realDev && realDev.toLowerCase() !== 'biometric_device' ? realDev : 'Unavailable';
        const dt = r.logDate && r.logTime ? `${r.logDate} ${r.logTime}` : r.timestamp || r.punchTime || '';
        return `"${r.employeeId || r.biometricId || ''}","${(r.employeeName || 'Unmapped').replace(/"/g, '""')}","${dt}","${showDev}","${r.direction || ''}","${r.source || 'cloud_api'}"`;
      })
      .join('\n');
    const blob = new Blob([header + body], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `SGPC_Biometric_Logs_${branchId || 'branch'}_${logFromDate || 'all'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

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
          {
            label: 'Records received',
            value: cloud ? String(cloud.metrics.received) : '—',
            accent: 'border-t-indigo-500',
            icon: Activity,
            iconBox: 'bg-indigo-50 text-indigo-600 ring-indigo-100',
          },
          {
            label: 'Records saved',
            value: cloud ? String(cloud.metrics.saved) : '—',
            accent: 'border-t-emerald-500',
            icon: CheckCircle2,
            iconBox: 'bg-emerald-50 text-emerald-600 ring-emerald-100',
          },
          {
            label: 'Duplicates',
            value: cloud ? String(cloud.metrics.duplicated) : '—',
            accent: 'border-t-amber-500',
            icon: Database,
            iconBox: 'bg-amber-50 text-amber-600 ring-amber-100',
          },
          {
            label: 'Rejected records',
            value: cloud ? String(cloud.metrics.rejected) : '—',
            accent: cloud && cloud.metrics.rejected > 0 ? 'border-t-rose-500' : 'border-t-slate-300',
            icon: XCircle,
            iconBox:
              cloud && cloud.metrics.rejected > 0
                ? 'bg-rose-50 text-rose-600 ring-rose-100'
                : 'bg-slate-100 text-slate-600 ring-slate-200/70',
          },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Card
              key={kpi.label}
              className={`rounded-2xl border-slate-200/90 border-t-[3px] shadow-xs transition-all hover:-translate-y-0.5 hover:shadow-md ${kpi.accent}`}
            >
              <CardContent className="flex items-start justify-between gap-2 p-4">
                <div className="min-w-0">
                  <p className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">
                    {kpi.label}
                  </p>
                  <p className="mt-1 text-2xl font-black tabular-nums">{kpi.value}</p>
                </div>
                <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ring-1 ${kpi.iconBox}`}>
                  <Icon className="h-4 w-4" />
                </span>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* 8-Tab Control Centre */}
      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as (typeof TABS)[number]['key'])} className="space-y-4">
        <div className="overflow-x-auto pb-1">
          <TabsList className="inline-flex h-auto min-w-full gap-1 rounded-2xl border border-slate-200/90 bg-white/95 p-1.5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            {TABS.map((t) => {
              const Icon = t.icon;
              return (
                <TabsTrigger
                  key={t.key}
                  value={t.key}
                  className="gap-1.5 rounded-xl px-3 py-2 text-xs font-bold whitespace-nowrap text-slate-600 transition-all hover:bg-slate-100 hover:text-slate-900 data-[state=active]:bg-gradient-to-r data-[state=active]:from-emerald-600 data-[state=active]:to-teal-600 data-[state=active]:text-white data-[state=active]:shadow-sm"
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
        <TabsContent value="sync" className="mt-0 space-y-3">
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-950 space-y-1">
            <p className="font-bold">FKWeb Device Poll Diagnostics</p>
            <p className="text-[11px] leading-relaxed">
              Queued <code className="font-mono">GET_LOG_DATA</code> commands execute when your terminal polls{' '}
              <code className="font-mono">GET/POST /api/biometric/realtime-fkweb</code> with{' '}
              <code className="font-mono">request_code=receive_cmd</code>, its registered <code className="font-mono">dev_id</code>, and the branch API key (<code className="font-mono">?apiKey=KEY</code> or <code className="font-mono">X-API-Key</code>). Live poll status and stuck-command cleanup appear below. If the device is offline, use{' '}
              <button type="button" className="font-bold underline" onClick={() => setActiveTab('offline')}>Offline Upload</button> or check{' '}
              <button type="button" className="font-bold underline" onClick={() => setActiveTab('security')}>API Keys</button>.
            </p>
          </div>
          <BiometricDataPullCentre
            currentBranchId={branchId}
            onPullCompleted={async () => {
              await runDiagnostics();
              await loadRecentRecords();
              if (onSyncCompleted) await onSyncCompleted();
            }}
          />
        </TabsContent>

        {/* 03B. Offline File Upload (USB / CSV / Excel / .dat) */}
        <TabsContent value="offline" className="mt-0">
          <OfflineBiometricImporter
            attendanceMonth={attendanceMonth}
            attendanceYear={attendanceYear}
            onAttendancePeriodChange={onAttendancePeriodChange}
            onImported={async () => {
              await runDiagnostics();
              await loadRecentRecords();
              if (onSyncCompleted) await onSyncCompleted();
            }}
          />
        </TabsContent>

        {/* 04. Biometric Records Monitor */}
        <TabsContent value="records" className="mt-0">
          <Card className="rounded-2xl">
            <CardHeader className="pb-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-base">Date-Wise Attendance Logs (No Serial Gate)</CardTitle>
                  <CardDescription>
                    Viewing received cloud logs directly from Firestore via <code>GET /api/biometric/sync</code>.{' '}
                    {cloud?.mode === 'webhook_push_only'
                      ? 'Current mode receives pushed cloud logs; outbound historical pull awaits the provider API.'
                      : 'Select any date range to filter logs.'}
                  </CardDescription>
                </div>
                <Badge variant="outline" className="tabular-nums text-[11px]">
                  {filteredRecords.length} / {records.length} shown
                </Badge>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-8 text-xs"
                  onClick={() => {
                    const t = getTodayYmd();
                    setLogFromDate(t);
                    setLogToDate(t);
                  }}
                >
                  Today
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-8 text-xs"
                  onClick={() => {
                    const y = shiftYmd(getTodayYmd(), -1);
                    setLogFromDate(y);
                    setLogToDate(y);
                  }}
                >
                  Yesterday
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-8 text-xs"
                  onClick={() => {
                    const t = getTodayYmd();
                    setLogFromDate(shiftYmd(t, -6));
                    setLogToDate(t);
                  }}
                >
                  Last 7 Days
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-8 text-xs"
                  onClick={() => {
                    setLogFromDate('');
                    setLogToDate('');
                    setLogDeviceFilter('ALL');
                    setLogEmployeeFilter('');
                  }}
                >
                  All Recent
                </Button>
                <Input
                  type="date"
                  value={logFromDate}
                  onChange={(e) => setLogFromDate(e.target.value)}
                  className="h-8 w-36 text-xs"
                  aria-label="From date"
                />
                <span className="text-xs text-muted-foreground">to</span>
                <Input
                  type="date"
                  value={logToDate}
                  onChange={(e) => setLogToDate(e.target.value)}
                  className="h-8 w-36 text-xs"
                  aria-label="To date"
                />
                <Input
                  value={logEmployeeFilter}
                  onChange={(e) => setLogEmployeeFilter(e.target.value)}
                  placeholder="Employee ID / name..."
                  className="h-8 w-44 text-xs"
                />
                <select
                  aria-label="Filter by discovered device ID"
                  value={logDeviceFilter}
                  onChange={(e) => setLogDeviceFilter(e.target.value)}
                  className="h-8 rounded-md border bg-background px-2 text-xs"
                >
                  <option value="ALL">All Devices ({discoveredDeviceIds.length || 0})</option>
                  {discoveredDeviceIds.map((id) => (
                    <option key={id} value={id}>
                      {id}
                    </option>
                  ))}
                </select>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-8 gap-1.5 text-xs"
                  onClick={exportLiveLogsCsv}
                  disabled={filteredRecords.length === 0}
                >
                  <Download className="h-3.5 w-3.5" /> CSV
                </Button>
              </div>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b bg-muted/40 text-[11px] uppercase text-muted-foreground">
                  <tr>
                    <th className="p-2.5">Employee ID</th>
                    <th className="p-2.5">Name</th>
                    <th className="p-2.5">Date / Time</th>
                    <th className="p-2.5">Device ID (Provider)</th>
                    <th className="p-2.5">Direction</th>
                    <th className="p-2.5">Source</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {filteredRecords.slice(0, 100).map((r, idx) => {
                    const realDev = String(r.serialNumber || r.deviceId || r.deviceNo || '').trim();
                    const showDev = realDev && realDev.toLowerCase() !== 'biometric_device' ? realDev : 'Unavailable';
                    return (
                      <tr key={r.id || idx}>
                        <td className="p-2.5 font-mono">{r.employeeId || r.biometricId || '—'}</td>
                        <td className="p-2.5 font-medium">{r.employeeName || 'Unmapped'}</td>
                        <td className="p-2.5 tabular-nums">
                          {r.logDate && r.logTime ? `${r.logDate} ${r.logTime}` : r.timestamp || r.punchTime || '—'}
                        </td>
                        <td className="p-2.5 font-mono">{showDev}</td>
                        <td className="p-2.5">{r.direction || '—'}</td>
                        <td className="p-2.5">{r.source || 'cloud_api'}</td>
                      </tr>
                    );
                  })}
                  {filteredRecords.length === 0 && (
                    <tr>
                      <td colSpan={6} className="p-6 text-center text-muted-foreground">
                        No received attendance logs match the selected date/filter for branch {branchId || '—'}.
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
          <Card className="rounded-2xl">
            <CardHeader>
              <CardTitle className="text-base">Employee &amp; Device Mapping</CardTitle>
              <CardDescription>
                Biometric punches are matched strictly by <b>employee ID</b> — never guessed by name alone.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="flex flex-wrap gap-2">
                <Badge variant="outline">Registered Devices: {devices.length}</Badge>
                <Badge variant="outline">Discovered Device IDs: {discoveredDeviceIds.length}</Badge>
                <Badge variant={unmappedEmployeeIds.length > 0 ? 'destructive' : 'secondary'}>
                  Unmapped Employee IDs: {unmappedEmployeeIds.length}
                </Badge>
              </div>
              {unmappedEmployeeIds.length > 0 ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3 space-y-1.5">
                  <p className="font-bold text-amber-950">Unmapped Biometric IDs Detected</p>
                  <div className="flex flex-wrap gap-1.5">
                    {unmappedEmployeeIds.map((id) => (
                      <Badge key={id} variant="outline" className="font-mono text-[11px] bg-white">
                        {id}
                      </Badge>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="text-muted-foreground">No unmapped employee IDs found in the currently loaded biometric logs.</p>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* 06. Attendance Processing */}
        <TabsContent value="processing" className="mt-0">
          <Card className="rounded-2xl">
            <CardHeader className="pb-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-base">Live Daily Attendance Register (Calculated)</CardTitle>
                  <CardDescription>
                    Computed deterministically from raw immutable punches (First In · Last Out · Duration · Grace · Missing Punch verification).
                  </CardDescription>
                </div>
                <Badge variant="outline" className="tabular-nums text-[11px]">
                  {dailyAttendance.length} employee-day row(s)
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b bg-muted/40 text-[11px] uppercase text-muted-foreground">
                  <tr>
                    <th className="p-2.5">Date</th>
                    <th className="p-2.5">Employee ID</th>
                    <th className="p-2.5">Name</th>
                    <th className="p-2.5">First In</th>
                    <th className="p-2.5">Last Out</th>
                    <th className="p-2.5">Duration</th>
                    <th className="p-2.5">Status</th>
                    <th className="p-2.5">Verification Flags</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {dailyAttendance.slice(0, 100).map((row) => (
                    <tr key={row.key}>
                      <td className="p-2.5 tabular-nums">{row.date}</td>
                      <td className="p-2.5 font-mono">{row.employeeKey}</td>
                      <td className="p-2.5 font-medium">{row.employeeName}</td>
                      <td className="p-2.5 tabular-nums">{row.firstIn || '—'}</td>
                      <td className="p-2.5 tabular-nums">{row.lastOut || '—'}</td>
                      <td className="p-2.5 tabular-nums">{row.durationFormatted}</td>
                      <td className="p-2.5">
                        <Badge
                          variant={
                            row.status === 'missing_punch'
                              ? 'destructive'
                              : row.status === 'present' || row.status === 'leave_approved'
                                ? 'secondary'
                                : 'outline'
                          }
                          className="text-[10px] capitalize"
                        >
                          {row.status.replace('_', ' ')}
                        </Badge>
                      </td>
                      <td className="p-2.5 text-[11px] text-muted-foreground">
                        {row.flags.join(' · ') || 'OK'}
                      </td>
                    </tr>
                  ))}
                  {dailyAttendance.length === 0 && (
                    <tr>
                      <td colSpan={8} className="p-6 text-center text-muted-foreground">
                        No punches available in the selected date range to compute attendance.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </CardContent>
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

        {/* 08. Sync Logs & Exception Centre Diagnostics */}
        <TabsContent value="logs" className="mt-0 space-y-4">
          <Card className="rounded-2xl border-slate-200">
            <CardHeader className="flex flex-row items-start justify-between gap-3">
              <div>
                <CardTitle className="text-base">Exception Centre &amp; Last API Delivery</CardTitle>
                <CardDescription>
                  HTTP 200 does not guarantee attendance was saved—always check Saved vs Invalid counts below.
                </CardDescription>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={loadWebhookStatus}
                disabled={loadingWebhookStatus}
                className="h-8 text-xs font-bold shrink-0"
              >
                {loadingWebhookStatus ? 'Checking…' : 'Refresh Delivery'}
              </Button>
            </CardHeader>
            <CardContent className="space-y-4">
              {!webhookStatus ? (
                <p className="text-xs text-muted-foreground">
                  No cloud webhook delivery recorded for this branch yet.
                </p>
              ) : (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
                    <div className="rounded-xl border bg-muted/40 p-2.5">
                      <span className="text-[10px] uppercase font-bold text-muted-foreground">HTTP Status</span>
                      <div className="font-black text-sm">{webhookStatus.httpStatus ?? '—'}</div>
                    </div>
                    <div className="rounded-xl border bg-emerald-50 border-emerald-200 p-2.5">
                      <span className="text-[10px] uppercase font-bold text-emerald-700">Saved</span>
                      <div className="font-black text-sm text-emerald-900">{webhookStatus.saved ?? 0}</div>
                    </div>
                    <div className="rounded-xl border bg-slate-50 p-2.5">
                      <span className="text-[10px] uppercase font-bold text-slate-600">Duplicates</span>
                      <div className="font-black text-sm">{webhookStatus.duplicates ?? 0}</div>
                    </div>
                    <div className="rounded-xl border bg-rose-50 border-rose-200 p-2.5">
                      <span className="text-[10px] uppercase font-bold text-rose-700">Invalid</span>
                      <div className="font-black text-sm text-rose-900">{webhookStatus.invalid ?? 0}</div>
                    </div>
                    <div className="rounded-xl border bg-amber-50 border-amber-200 p-2.5">
                      <span className="text-[10px] uppercase font-bold text-amber-700">Outcome</span>
                      <div className="font-black text-xs truncate">{webhookStatus.reason || '—'}</div>
                    </div>
                  </div>

                  {webhookStatus.invalidReasonCounts && Object.keys(webhookStatus.invalidReasonCounts).length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {Object.entries(webhookStatus.invalidReasonCounts).map(([code, count]) => (
                        <Badge key={code} variant="destructive" className="text-[10px] font-mono">
                          {code}: {String(count)}
                        </Badge>
                      ))}
                    </div>
                  )}

                  {Array.isArray(webhookStatus.invalidDetails) && webhookStatus.invalidDetails.length > 0 && (
                    <div className="overflow-x-auto rounded-xl border">
                      <table className="w-full text-left text-[11px]">
                        <thead className="bg-muted text-muted-foreground uppercase text-[10px]">
                          <tr>
                            <th className="p-2">#</th>
                            <th className="p-2">Reason Code</th>
                            <th className="p-2">Explanation</th>
                            <th className="p-2">Received Keys</th>
                            <th className="p-2">Sample</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y">
                          {webhookStatus.invalidDetails.map((row: any, i: number) => (
                            <tr key={i} className="align-top">
                              <td className="p-2 font-mono">{row.index}</td>
                              <td className="p-2 font-mono font-bold text-rose-700 whitespace-nowrap">{row.reasonCode}</td>
                              <td className="p-2">{row.reason}</td>
                              <td className="p-2 font-mono text-[10px] text-muted-foreground">
                                {Array.isArray(row.receivedKeys) ? row.receivedKeys.join(', ') : '—'}
                              </td>
                              <td className="p-2 font-mono text-[10px] max-w-[260px] truncate">{row.sample}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  <div className="text-[11px] text-muted-foreground">
                    Received at: <span className="font-mono">{webhookStatus.receivedAt || '—'}</span>
                    {webhookStatus.via ? <> · Auth via <span className="font-mono">{webhookStatus.via}</span></> : null}
                    {Array.isArray(webhookStatus.recordKeys) && webhookStatus.recordKeys.length > 0 ? (
                      <> · Keys: <span className="font-mono">{webhookStatus.recordKeys.join(', ')}</span></>
                    ) : null}
                  </div>
                </>
              )}
            </CardContent>
          </Card>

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
