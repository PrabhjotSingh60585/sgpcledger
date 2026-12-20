'use client';

import React, { useState, useEffect } from 'react';
import { useFirestore } from '@/firebase';
import { collection, query, where, orderBy, limit, onSnapshot, getDocs } from 'firebase/firestore';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import {
  Cloud,
  Radio,
  Key,
  Copy,
  Check,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Plus,
  ShieldCheck,
  Server,
  Activity,
  Layers,
  ArrowRight,
  Fingerprint,
} from 'lucide-react';
import {
  getBiometricDevicesAction,
  saveBiometricDeviceAction,
  deleteBiometricDeviceAction,
  getBiometricApiKeysAction,
  generateBiometricApiKeyAction,
} from '@/app/actions';
import { useData } from '@/context/data-context';
import type { BiometricDevice } from '@/lib/types';

interface WebOnlineBiometricHubProps {
  currentBranchId: string;
  attendanceMonth: number;
  attendanceYear: number;
  onPunchesPulled?: () => void;
}

export function WebOnlineBiometricHub({
  currentBranchId,
  attendanceMonth,
  attendanceYear,
  onPunchesPulled,
}: WebOnlineBiometricHubProps) {
  const { toast } = useToast();
  const { currentUser } = useData();
  const db = useFirestore();
  const [feedError, setFeedError] = useState('');
  const getToken = async () => (currentUser ? await currentUser.getIdToken() : '');
  const [activeSubTab, setActiveSubTab] = useState<'cloud-api' | 'cloud-fk'>('cloud-api');

  // API Key State
  const [apiKey, setApiKey] = useState<string>('');
  const [isLoadingKey, setIsLoadingKey] = useState<boolean>(false);
  const [webhookStatus, setWebhookStatus] = useState<any>(null);
  const [copiedKey, setCopiedKey] = useState<boolean>(false);
  const [copiedWebhook, setCopiedWebhook] = useState<boolean>(false);
  const [copiedFkUrl, setCopiedFkUrl] = useState<boolean>(false);

  // Registered Cloud Devices
  const [devices, setDevices] = useState<BiometricDevice[]>([]);
  const [isLoadingDevices, setIsLoadingDevices] = useState<boolean>(false);
  const [isRegisterOpen, setIsRegisterOpen] = useState<boolean>(false);
  const [newDeviceSn, setNewDeviceSn] = useState<string>('');
  const [newDeviceName, setNewDeviceName] = useState<string>('');
  const [isSavingDevice, setIsSavingDevice] = useState<boolean>(false);

  // Cloud Sync & Diagnostics State
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [lastSyncResult, setLastSyncResult] = useState<string | null>(null);
  const [cloudPunches, setCloudPunches] = useState<any[]>([]);

  // Webhook and Host URLs
  const [origin, setOrigin] = useState<string>('');
  useEffect(() => {
    if (typeof window !== 'undefined') {
      setOrigin(window.location.origin);
    }
  }, []);

  const webhookUrl = origin ? `${origin}/api/biometric/sync` : '/api/biometric/sync';
  const fkServerUrl = origin ? `${origin}/Default.aspx` : '/Default.aspx';

  // 1. Load API Key
  const loadApiKey = async () => {
    if (!currentBranchId) return;
    setIsLoadingKey(true);
    try {
      const token = await getToken();
      const res = await getBiometricApiKeysAction(currentBranchId, token);
      setWebhookStatus(res.success ? (res as any).webhookStatus || null : null);
      const active = res.success && res.keys
        ? res.keys.find((k: any) => k.status === 'active')
        : null;
      if (active?.key) {
        setApiKey(active.key);
      } else {
        // Auto-generate only when the branch has no active key with a usable value.
        const genRes = await generateBiometricApiKeyAction(currentBranchId, 'Official Webhook Key', token);
        if (genRes.success && genRes.key) {
          setApiKey(genRes.key);
        }
      }
    } catch (err: unknown) {
      console.warn('Could not load biometric API key:', (err instanceof Error ? err.message : String(err)));
    } finally {
      setIsLoadingKey(false);
    }
  };

  // 2. Load Registered Devices
  const loadDevices = async () => {
    if (!currentBranchId) return;
    setIsLoadingDevices(true);
    try {
      const token = await getToken();
      const res = await getBiometricDevicesAction(currentBranchId, token);
      if (res.success && res.devices) {
        setDevices(res.devices);
      }
    } catch (err: unknown) {
      console.warn('Could not load devices:', (err instanceof Error ? err.message : String(err)));
    } finally {
      setIsLoadingDevices(false);
    }
  };

  // Branch-scoped realtime feed; no recurring Vercel API requests.
  const feedQuery = () => query(collection(db!, 'attendance_logs'),
    where('branchId', '==', currentBranchId), orderBy('punchTime', 'desc'), limit(15));
  const mapPunch = (d: any) => {
    const log = d.data();
    return { ...log, id: d.id, employeeCode: log.biometricId,
      logDate: log.punchTime?.substring(0, 10), logTime: log.punchTime?.substring(11, 19),
      direction: log.punchType };
  };
  const loadRecentPunches = async () => {
    if (!db || !currentBranchId || !currentUser) return;
    try { const snap = await getDocs(feedQuery()); setCloudPunches(snap.docs.map(mapPunch)); setFeedError(''); }
    catch { setFeedError('Unable to read attendance feed. Check permissions and indexes.'); }
  };
  useEffect(() => {
    loadApiKey();
    loadDevices();
  }, [currentBranchId]);
  useEffect(() => {
    setCloudPunches([]);
    setFeedError('');
    if (!db || !currentBranchId || !currentUser) return;
    return onSnapshot(feedQuery(), snap => {
      setCloudPunches(snap.docs.map(mapPunch));
      setFeedError('');
    }, () => setFeedError('Live feed unavailable. Check permissions and indexes.'));
  }, [db, currentBranchId, currentUser]);

  // Copy Helpers
  const copyToClipboard = (text: string, type: 'key' | 'webhook' | 'fk') => {
    navigator.clipboard.writeText(text);
    if (type === 'key') {
      setCopiedKey(true);
      setTimeout(() => setCopiedKey(false), 2000);
    } else if (type === 'webhook') {
      setCopiedWebhook(true);
      setTimeout(() => setCopiedWebhook(false), 2000);
    } else {
      setCopiedFkUrl(true);
      setTimeout(() => setCopiedFkUrl(false), 2000);
    }
    toast({ title: 'Copied to clipboard', description: text });
  };

  // Register Device Handler
  const handleRegisterDevice = async () => {
    if (!newDeviceSn.trim()) {
      toast({ title: 'Validation error', description: 'Serial number is required', variant: 'destructive' });
      return;
    }
    setIsSavingDevice(true);
    try {
      const token = await getToken();
      const res = await saveBiometricDeviceAction({
        serialNumber: newDeviceSn.trim(),
        name: newDeviceName.trim() || `RealTime Cloud Device (${newDeviceSn.slice(-4)})`,
        branchId: currentBranchId,
        ipAddress: 'Cloud Push',
        connectionType: 'cloud_api',
      }, token);
      if (res.success) {
        toast({ title: 'Device Registered', description: `Terminal ${newDeviceSn} registered for this branch.` });
        setIsRegisterOpen(false);
        setNewDeviceSn('');
        setNewDeviceName('');
        loadDevices();
      } else {
        toast({ title: 'Registration failed', description: res.error, variant: 'destructive' });
      }
    } catch (err: unknown) {
      toast({ title: 'Error', description: (err instanceof Error ? err.message : String(err)), variant: 'destructive' });
    } finally {
      setIsSavingDevice(false);
    }
  };

  // Cloud Diagnostics / Test Sync
  const handleTestCloudSync = async () => {
    setIsSyncing(true);
    setLastSyncResult(null);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      // With a saved branch key, test the webhook credentials exactly as RealTime Cloud will.
      // Without a key, fall back to the signed-in session so setup authorization is still checked.
      if (apiKey) {
        headers.Authorization = `Bearer ${apiKey}`;
      } else {
        const token = await getToken();
        if (token) headers.Authorization = `Bearer ${token}`;
      }
      const res = await fetch('/api/biometric/test', {
        method: 'POST',
        headers,
        body: JSON.stringify(apiKey ? { type: 'webhook', branchId: currentBranchId } : { branchId: currentBranchId }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        setLastSyncResult(
          apiKey
            ? `Webhook connection verified. API key is valid for branch ${currentBranchId} (${data.authenticatedVia || 'api_key'}).`
            : (data.message || 'Biometric setup authorization verified.')
        );
        toast({ title: 'Cloud Diagnostic Passed', description: 'Web biometric endpoints are fully operational.' });
      } else {
        const message = data.error || `Server returned HTTP ${res.status}`;
        setLastSyncResult(`Diagnostic warning: ${message}`);
        toast({ variant: 'destructive', title: 'Test Failed', description: message });
      }
      await loadRecentPunches();
      if (onPunchesPulled) onPunchesPulled();
    } catch (err: unknown) {
      const message = (err instanceof Error ? err.message : String(err)) || 'Connection failed';
      setLastSyncResult(`Diagnostic test failed: ${message}`);
      toast({ variant: 'destructive', title: 'Test Failed', description: message });
    } finally {
      setIsSyncing(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* ─── WEB ONLINE HEADER ───────────────────────────────── */}
      <div className="bg-gradient-to-br from-indigo-950 via-slate-900 to-indigo-900 rounded-3xl p-6 md:p-8 text-white shadow-xl border border-indigo-800/40 relative overflow-hidden">
        <div className="absolute top-0 right-0 w-96 h-96 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20" />
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 relative z-10">
          <div className="space-y-2">
            <div className="flex items-center gap-3">
              <span className="p-3 bg-indigo-600/30 text-indigo-300 rounded-2xl border border-indigo-400/40 shadow-inner">
                <Cloud className="h-7 w-7" />
              </span>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-xl md:text-2xl font-black tracking-tight text-white">
                    Online Biometric Connection
                  </h2>
                  <Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-400/40 text-[10px] uppercase font-bold tracking-wider">
                    Cloud Method Only
                  </Badge>
                </div>
                <p className="text-xs md:text-sm text-slate-300 max-w-2xl leading-relaxed mt-1">
                  Connect your RealTime biometric machine via cloud API webhook or direct HTTPS cloud push.
                  <span className="text-indigo-300 font-semibold ml-1">
                    Operates 100% in the cloud without requiring local background services or external database servers.
                  </span>
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Button
              onClick={handleTestCloudSync}
              disabled={isSyncing}
              className="bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs h-10 px-5 rounded-xl shadow-lg gap-2"
            >
              <RefreshCw className={`h-4 w-4 ${isSyncing ? 'animate-spin' : ''}`} />
              {isSyncing ? 'Testing...' : 'Test Cloud Connection'}
            </Button>
          </div>
        </div>

        {/* ─── 2 CLOUD OPTIONS ────────────────────────────── */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-6 pt-6 border-t border-slate-800">
          <button
            type="button"
            onClick={() => setActiveSubTab('cloud-api')}
            className={`text-left p-4 rounded-2xl border transition-all ${
              activeSubTab === 'cloud-api'
                ? 'bg-indigo-950/90 border-indigo-400 shadow-md ring-1 ring-indigo-400'
                : 'bg-slate-950/60 border-slate-800 hover:border-slate-700'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="p-2 rounded-xl bg-indigo-900/60 text-indigo-300">
                <Key className="h-5 w-5" />
              </span>
              <Badge className="bg-indigo-900/80 text-indigo-200 border-indigo-500/40 text-[10px] font-bold uppercase">
                Method A
              </Badge>
            </div>
            <div className="text-sm font-black uppercase text-white">Official RealTime Cloud API</div>
            <div className="text-xs text-indigo-300 font-bold mt-0.5">Webhook Push & Third-Party Cloud API</div>
            <div className="text-xs text-slate-400 font-mono mt-1">
              POST /api/biometric/sync · JSON Payload with API Key
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('cloud-fk')}
            className={`text-left p-4 rounded-2xl border transition-all ${
              activeSubTab === 'cloud-fk'
                ? 'bg-indigo-950/90 border-indigo-400 shadow-md ring-1 ring-indigo-400'
                : 'bg-slate-950/60 border-slate-800 hover:border-slate-700'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="p-2 rounded-xl bg-emerald-900/60 text-emerald-300">
                <Radio className="h-5 w-5" />
              </span>
              <Badge className="bg-emerald-900/80 text-emerald-200 border-emerald-500/40 text-[10px] font-bold uppercase">
                Method B
              </Badge>
            </div>
            <div className="text-sm font-black uppercase text-white">Online FK Server / Cloud Push</div>
            <div className="text-xs text-emerald-300 font-bold mt-0.5">Direct RealTime Terminal Hardware Push</div>
            <div className="text-xs text-slate-400 font-mono mt-1">
              POST /Default.aspx · BSCommBuffer & Header Streaming
            </div>
          </button>
        </div>

        {lastSyncResult && (
          <div className="mt-4 p-3 rounded-xl bg-slate-950/90 border border-slate-700 flex items-center gap-2 text-xs text-emerald-300">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            <span>{lastSyncResult}</span>
          </div>
        )}
      </div>

      {/* ─── METHOD A: OFFICIAL REALTIME CLOUD API ──────────── */}
      {activeSubTab === 'cloud-api' && (
        <div className="space-y-6">
          <Card className="rounded-3xl border-indigo-100 shadow-sm overflow-hidden">
            <CardHeader className="bg-gradient-to-r from-indigo-50/70 to-white border-b border-indigo-100 pb-4">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-base text-slate-900 font-black">
                    Official RealTime Cloud API Configuration
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Supply this Webhook URL and API Key in your RealTime Cloud software under <b>Parallel Data Export Setting (Third-Party API Integration)</b>.
                  </CardDescription>
                </div>
                <Badge className="bg-indigo-100 text-indigo-800 border-indigo-200 text-xs font-bold">
                  Branch Bound: {currentBranchId}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="p-6 space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Webhook Ingest URL */}
                <div className="space-y-2">
                  <Label className="text-xs font-bold text-slate-700">Cloud Webhook Ingest URL</Label>
                  <div className="flex items-center gap-2">
                    <Input
                      readOnly
                      value={webhookUrl}
                      className="font-mono text-xs bg-slate-50 border-slate-300 select-all"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => copyToClipboard(webhookUrl, 'webhook')}
                      className="shrink-0 gap-1.5"
                    >
                      {copiedWebhook ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                      {copiedWebhook ? 'Copied' : 'Copy'}
                    </Button>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Set this as the <b>API URL</b> in RealTime Web software.
                  </p>
                </div>

                {/* API Key */}
                <div className="space-y-2">
                  <Label className="text-xs font-bold text-slate-700">Branch Biometric API Key</Label>
                  <div className="flex items-center gap-2">
                    <Input
                      readOnly
                      value={apiKey || (isLoadingKey ? 'Loading key...' : 'No key generated')}
                      type="password"
                      className="font-mono text-xs bg-slate-50 border-slate-300 select-all"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => copyToClipboard(apiKey, 'key')}
                      disabled={!apiKey}
                      className="shrink-0 gap-1.5"
                    >
                      {copiedKey ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                      {copiedKey ? 'Copied' : 'Copy'}
                    </Button>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Send as header <code>x-api-key</code> or query param <code>?apiKey=...</code>.
                    This same key stays active until you regenerate it. Paste it in RealTime and do not regenerate unless you update RealTime too.
                  </p>
                </div>
              </div>

              {/* Last webhook push status (diagnostics) */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                    <Activity className="h-4 w-4 text-indigo-600" />
                    Last RealTime Webhook Push Received
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={loadApiKey}
                    className="text-xs h-7 text-indigo-700 gap-1"
                  >
                    <RefreshCw className="h-3 w-3" /> Refresh
                  </Button>
                </div>
                {!webhookStatus ? (
                  <p className="text-xs text-slate-500">
                    No webhook push has reached the server yet. Save the RealTime panel settings, then make one punch.
                  </p>
                ) : (
                  <div className="space-y-1 text-xs text-slate-700">
                    <div>
                      Time: <b>{webhookStatus.receivedAt ? new Date(webhookStatus.receivedAt).toLocaleString() : 'unknown'}</b>
                      {' · '}HTTP <b>{webhookStatus.httpStatus}</b>
                      {' · '}Result: <b className={webhookStatus.success ? 'text-emerald-700' : 'text-red-600'}>{webhookStatus.reason || (webhookStatus.success ? 'ok' : 'failed')}</b>
                    </div>
                    <div>
                      Saved: <b>{webhookStatus.saved ?? 0}</b> · Duplicates: <b>{webhookStatus.duplicates ?? 0}</b> · Invalid: <b>{webhookStatus.invalid ?? 0}</b> · Total sent: <b>{webhookStatus.total ?? 0}</b>
                    </div>
                    {Array.isArray(webhookStatus.recordKeys) && webhookStatus.recordKeys.length > 0 && (
                      <div className="font-mono text-[11px] text-slate-600 break-all">
                        Received fields: {webhookStatus.recordKeys.join(', ')}
                      </div>
                    )}
                    {webhookStatus.sample && (webhookStatus.invalid > 0 || webhookStatus.success === false || webhookStatus.reason === 'no_records') && (
                      <pre className="text-[11px] text-slate-700 bg-white border border-slate-200 rounded-lg p-2 overflow-x-auto whitespace-pre-wrap break-all">{String(webhookStatus.sample).slice(0, 800)}</pre>
                    )}
                  </div>
                )}
              </div>

              {/* RealTime Cloud Panel Settings */}
              <div className="p-4 rounded-2xl bg-indigo-50/60 border border-indigo-100 space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                  <ShieldCheck className="h-4 w-4 text-indigo-600" />
                  Fill the RealTime Cloud panel like this
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1 text-xs text-slate-700 font-mono">
                  <div>API Type: <b>Third Party Api</b></div>
                  <div>Request Method: <b>POST</b></div>
                  <div>Authorization Auth Type: <b>API Key</b></div>
                  <div>Key1: <b>x-api-key</b> · Add to: <b>Header</b></div>
                  <div>Value1: <b>Branch Biometric API Key</b></div>
                  <div>Content-Type: <b>application/json</b></div>
                  <div>Data Sending Format: <b>Body</b></div>
                  <div>API URL: <b>Cloud Webhook Ingest URL</b></div>
                </div>
                <p className="text-xs text-slate-600">
                  Tick <b>Active Parallel Third-party API Transfer</b> and save. Key2/Value2 stay empty.
                </p>
              </div>

              {/* Supported Payload Specifications */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                  <ShieldCheck className="h-4 w-4 text-emerald-600" />
                  Verified RealTime Payload Format
                </div>
                <p className="text-xs text-slate-600">
                  Accepts JSON array or <code>{`{ "data": [...] }`}</code>. RealTime Parallel Data Export sends:
                </p>
                <pre className="text-[11px] text-slate-700 bg-white border border-slate-200 rounded-lg p-2 overflow-x-auto">{`{
  "employee_code": "E1023",
  "log_datetime": "2025-09-19 08:45:00",
  "log_time": "08:45:00",
  "downloaded_at": "2025-09-19 08:46:00",
  "device_sn": "SN-009128"
}`}</pre>
                <p className="text-xs text-slate-600">
                  Also accepts <code>BiometricID</code> (or <code>EmployeeCode</code>), <code>LogDateTime</code>, <code>Direction</code>, and <code>DeviceId</code>. If direction is missing, the punch is saved as IN.
                </p>
              </div>

              {/* Registered Devices List */}
              <div className="space-y-3 pt-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-black uppercase text-slate-800">
                    Authorized Terminals for this Branch ({devices.length})
                  </h3>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setIsRegisterOpen(true)}
                    className="bg-indigo-700 hover:bg-indigo-800 text-white font-bold text-xs h-8 rounded-lg gap-1.5"
                  >
                    <Plus className="h-3.5 w-3.5" /> Register Terminal
                  </Button>
                </div>

                {isLoadingDevices ? (
                  <div className="p-6 text-center text-xs text-slate-500">Loading authorized terminals...</div>
                ) : devices.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500 border border-dashed rounded-2xl">
                    No terminals registered yet. Click &quot;Register Terminal&quot; to authorize a machine.
                  </div>
                ) : (
                  <div className="rounded-2xl border border-slate-200 overflow-hidden">
                    <Table>
                      <TableHeader className="bg-slate-50">
                        <TableRow>
                          <TableHead className="text-xs font-bold">Terminal Name</TableHead>
                          <TableHead className="text-xs font-bold">Serial Number / Device ID</TableHead>
                          <TableHead className="text-xs font-bold">Type</TableHead>
                          <TableHead className="text-xs font-bold">Status</TableHead>
                          <TableHead className="text-xs font-bold text-right">Action</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {devices.map((d) => (
                          <TableRow key={d.id}>
                            <TableCell className="font-semibold text-xs text-slate-900">{d.name}</TableCell>
                            <TableCell className="font-mono text-xs text-slate-700">{d.serialNumber}</TableCell>
                            <TableCell className="text-xs">
                              <Badge variant="outline" className="text-[10px]">
                                {d.connectionType === 'cloud' ? 'Cloud Webhook' : 'Online Machine'}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-xs">
                              <span className="flex items-center gap-1.5 text-emerald-700 font-semibold text-xs">
                                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                                Authorized
                              </span>
                            </TableCell>
                            <TableCell className="text-right">
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={async () => {
                                  if (confirm(`Remove terminal ${d.name}?`)) {
                                    const token = await getToken();
                                    await deleteBiometricDeviceAction(d.id, currentBranchId, token);
                                    loadDevices();
                                  }
                                }}
                                className="text-red-600 hover:text-red-700 text-xs h-7 px-2"
                              >
                                Remove
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* ─── METHOD B: ONLINE FK SERVER / CLOUD PUSH ───────── */}
      {activeSubTab === 'cloud-fk' && (
        <div className="space-y-6">
          <Card className="rounded-3xl border-emerald-100 shadow-sm overflow-hidden">
            <CardHeader className="bg-gradient-to-r from-emerald-50/70 to-white border-b border-emerald-100 pb-4">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-base text-slate-900 font-black">
                    Online FK Server (RealTime Direct Cloud Push)
                  </CardTitle>
                  <CardDescription className="text-xs">
                    RealTime biometric machines communicate natively with this cloud receiver using standard FK Web protocol.
                  </CardDescription>
                </div>
                <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200 text-xs font-bold">
                  Hardware Protocol: RealTime FK Web
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="p-6 space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-1">
                  <div className="text-[11px] font-bold text-slate-500 uppercase">Server Web Path</div>
                  <div className="font-mono text-sm font-black text-slate-900">/Default.aspx</div>
                  <div className="text-[10px] text-slate-500">Root path expected by RealTime firmware</div>
                </div>

                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-1">
                  <div className="text-[11px] font-bold text-slate-500 uppercase">Cloud Receiver URL</div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-indigo-900 truncate">{fkServerUrl}</span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => copyToClipboard(fkServerUrl, 'fk')}
                      className="h-6 w-6 p-0 text-slate-600 hover:text-slate-900"
                    >
                      {copiedFkUrl ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                    </Button>
                  </div>
                  <div className="text-[10px] text-slate-500">HTTPS Public Endpoint</div>
                </div>

                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-1">
                  <div className="text-[11px] font-bold text-slate-500 uppercase">Response Code Header</div>
                  <div className="font-mono text-sm font-black text-emerald-700">response_code: OK</div>
                  <div className="text-[10px] text-slate-500">Prevents device memory buffer overflow</div>
                </div>
              </div>

              {/* Hardware Menu Setup Instructions */}
              <div className="p-5 rounded-2xl bg-slate-900 text-white space-y-3">
                <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-emerald-400">
                  <Radio className="h-4 w-4" /> Machine Menu Setup (RealTime / Timewatch / BioMax)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                  <div className="p-3 rounded-xl bg-slate-800/80 border border-slate-700">
                    <span className="text-slate-400 text-[10px] uppercase font-bold block">1. Server IP</span>
                    <span className="font-mono text-white font-bold">{origin ? new URL(origin).hostname : 'YOUR_CLOUD_DOMAIN'}</span>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-800/80 border border-slate-700">
                    <span className="text-slate-400 text-[10px] uppercase font-bold block">2. Server Port</span>
                    <span className="font-mono text-white font-bold">443 (HTTPS) / 80</span>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-800/80 border border-slate-700">
                    <span className="text-slate-400 text-[10px] uppercase font-bold block">3. Server Path</span>
                    <span className="font-mono text-emerald-300 font-bold">/Default.aspx</span>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-800/80 border border-slate-700">
                    <span className="text-slate-400 text-[10px] uppercase font-bold block">4. Device ID</span>
                    <span className="font-mono text-white font-bold">1 to 9999</span>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* ─── RECENT CLOUD INGESTION FEED ────────────────────── */}
      <Card className="rounded-3xl border-slate-200 shadow-sm overflow-hidden">
        <CardHeader className="bg-slate-50/70 border-b border-slate-200 pb-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-indigo-700" />
              <CardTitle className="text-xs font-black uppercase text-slate-800">
                Live Cloud Ingestion Feed (Recent 15 Punches)
              </CardTitle>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={loadRecentPunches}
              className="text-xs h-7 text-indigo-700 gap-1"
            >
              <RefreshCw className="h-3 w-3" /> Refresh
            </Button>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {feedError && <p role="alert" className="p-3 text-xs text-red-600">{feedError}</p>}
          {cloudPunches.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">
              No cloud punches received yet for this branch. Punches sent from RealTime API or FK Server will appear here live.
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-xs">Employee / Biometric ID</TableHead>
                  <TableHead className="text-xs">Date</TableHead>
                  <TableHead className="text-xs">Time</TableHead>
                  <TableHead className="text-xs">Direction</TableHead>
                  <TableHead className="text-xs">Source</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {cloudPunches.map((p, idx) => (
                  <TableRow key={p.id || idx}>
                    <TableCell className="font-mono font-bold text-xs text-slate-900">
                      {p.biometricId || p.employeeCode}
                    </TableCell>
                    <TableCell className="text-xs text-slate-700">{p.logDate}</TableCell>
                    <TableCell className="font-mono text-xs text-slate-700">{p.logTime}</TableCell>
                    <TableCell className="text-xs">
                      <Badge
                        variant="outline"
                        className={p.direction === 'IN' ? 'border-emerald-500 text-emerald-700' : 'border-amber-500 text-amber-700'}
                      >
                        {p.direction}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs text-slate-500 font-mono">
                      {p.source || 'online_api'}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* ─── REGISTER DEVICE DIALOG ──────────────────────────── */}
      <Dialog open={isRegisterOpen} onOpenChange={setIsRegisterOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Register Cloud Biometric Terminal</DialogTitle>
            <DialogDescription>
              Authorize a RealTime machine to send punches to branch <b>{currentBranchId}</b>.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label className="text-xs font-bold">Terminal Serial Number / Hardware Device ID</Label>
              <Input
                placeholder="e.g. RT-T304F-001 or 1"
                value={newDeviceSn}
                onChange={(e) => setNewDeviceSn(e.target.value)}
                className="font-mono text-xs"
              />
            </div>
            <div className="space-y-2">
              <Label className="text-xs font-bold">Terminal Name</Label>
              <Input
                placeholder="e.g. Main Gate Terminal"
                value={newDeviceName}
                onChange={(e) => setNewDeviceName(e.target.value)}
                className="text-xs"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsRegisterOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleRegisterDevice}
              disabled={isSavingDevice}
              className="bg-indigo-700 hover:bg-indigo-800 text-white"
            >
              {isSavingDevice ? 'Registering...' : 'Register Device'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
