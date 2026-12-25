'use client';

import * as React from 'react';
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  Clock,
  Download,
  FileSpreadsheet,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Trash2,
  XCircle,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/hooks/use-toast';
import { useData } from '@/context/data-context';
import { getBiometricDevicesAction } from '@/app/actions';
import type { BiometricDevice } from '@/lib/types';

export interface BiometricPullCommandMetrics {
  totalReceived?: number;
  matchedRange?: number;
  saved?: number;
  duplicates?: number;
  invalid?: number;
  affectedPeriods?: string[];
  durationMs?: number | null;
}

export interface BiometricPullCommandRow {
  id: string;
  transId: string;
  devId: string;
  cmdCode: string;
  cmdParam?: string;
  fromDate?: string | null;
  toDate?: string | null;
  employeeFilter?: string | null;
  status: 'pending' | 'running' | 'done' | 'error' | 'timeout';
  result?: string | null;
  resultSummary?: string | null;
  resultMetrics?: BiometricPullCommandMetrics | null;
  errorDetails?: string | null;
  attemptCount?: number;
  createdAt?: string;
  completedAt?: string;
}

export function splitDateRangeIntoMonthlyBatches(
  fromDate: string,
  toDate: string
): Array<{ fromDate: string; toDate: string }> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fromDate) || !/^\d{4}-\d{2}-\d{2}$/.test(toDate)) {
    return [];
  }
  if (fromDate > toDate) return [];
  const batches: Array<{ fromDate: string; toDate: string }> = [];
  let cursor = new Date(`${fromDate}T00:00:00Z`);
  const end = new Date(`${toDate}T00:00:00Z`);

  while (cursor <= end && batches.length < 24) {
    const y = cursor.getUTCFullYear();
    const m = cursor.getUTCMonth();
    const lastDayOfMonth = new Date(Date.UTC(y, m + 1, 0));
    const batchEnd = lastDayOfMonth < end ? lastDayOfMonth : end;
    batches.push({
      fromDate: cursor.toISOString().slice(0, 10),
      toDate: batchEnd.toISOString().slice(0, 10),
    });
    cursor = new Date(Date.UTC(y, m + 1, 1));
  }
  return batches;
}

function getIstTodayYmd(): string {
  return new Date(Date.now() + 330 * 60 * 1000).toISOString().slice(0, 10);
}

function shiftDateYmd(ymd: string, deltaDays: number): string {
  const dt = new Date(`${ymd}T00:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return dt.toISOString().slice(0, 10);
}

function getMonthBounds(year: number, month1To12: number): { from: string; to: string } {
  const start = new Date(Date.UTC(year, month1To12 - 1, 1));
  const end = new Date(Date.UTC(year, month1To12, 0));
  return { from: start.toISOString().slice(0, 10), to: end.toISOString().slice(0, 10) };
}

function statusBadgeVariant(status: BiometricPullCommandRow['status']) {
  if (status === 'done') return 'secondary';
  if (status === 'error' || status === 'timeout') return 'destructive';
  return 'outline';
}

interface BiometricDataPullCentreProps {
  currentBranchId: string;
  onPullCompleted?: () => void | Promise<void>;
}

export function BiometricDataPullCentre({
  currentBranchId,
  onPullCompleted,
}: BiometricDataPullCentreProps) {
  const { currentUser } = useData();
  const { toast } = useToast();

  const today = React.useMemo(() => getIstTodayYmd(), []);
  const [devices, setDevices] = React.useState<BiometricDevice[]>([]);
  const [selectedDevId, setSelectedDevId] = React.useState('');
  const [fromDate, setFromDate] = React.useState(() => `${today.slice(0, 7)}-01`);
  const [toDate, setToDate] = React.useState(today);
  const [customMonth, setCustomMonth] = React.useState(() => Number(today.slice(5, 7)));
  const [customYear, setCustomYear] = React.useState(() => Number(today.slice(0, 4)));
  const [employeeFilter, setEmployeeFilter] = React.useState('');

  const [commands, setCommands] = React.useState<BiometricPullCommandRow[]>([]);
  const [pollDiagnostics, setPollDiagnostics] = React.useState<{
    lastPoll?: {
      devId?: string;
      requestCode?: string;
      status?: string;
      httpCode?: number;
      reason?: string | null;
      clientIp?: string;
      at?: string;
    } | null;
    registeredDevices?: Array<{
      id: string;
      deviceId: string;
      serialNumber: string;
      name: string;
      status: string;
      lastSeenAt?: string | null;
      lastPollAt?: string | null;
      lastPollStatus?: string | null;
      lastPollError?: string | null;
    }>;
    pollEndpoint?: string;
  } | null>(null);
  const [isClearingStale, setIsClearingStale] = React.useState(false);
  const [isLoadingDevices, setIsLoadingDevices] = React.useState(false);
  const [isLoadingCommands, setIsLoadingCommands] = React.useState(false);
  const [isQueuing, setIsQueuing] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState('');
  const [autoPullEnabled, setAutoPullEnabled] = React.useState(false);
  const [autoPullMinutes, setAutoPullMinutes] = React.useState<15 | 30 | 60>(30);

  const getToken = React.useCallback(
    async (forceRefresh = false) =>
      currentUser ? await currentUser.getIdToken(forceRefresh) : '',
    [currentUser]
  );

  const loadDevices = React.useCallback(async () => {
    if (!currentBranchId) return;
    setIsLoadingDevices(true);
    try {
      let token = await getToken(false);
      let res = await getBiometricDevicesAction(currentBranchId, token);
      if (!res.success && /auth|token|session|expired/i.test(res.error || '') && currentUser) {
        token = await getToken(true);
        res = await getBiometricDevicesAction(currentBranchId, token);
      }
      if (res.success && Array.isArray(res.devices)) {
        setDevices(res.devices);
        if (res.devices.length > 0) {
          const firstDev = String(
            (res.devices[0] as any).serialNumber || (res.devices[0] as any).deviceId || res.devices[0].id || ''
          ).trim();
          setSelectedDevId((prev) => prev || firstDev);
        }
      } else if (!res.success && res.error) {
        setErrorMessage(res.error);
      }
    } catch {
      setErrorMessage('Could not load registered biometric devices.');
    } finally {
      setIsLoadingDevices(false);
    }
  }, [currentBranchId, currentUser, getToken]);

  const loadCommands = React.useCallback(
    async (devFilter?: string) => {
      if (!currentBranchId || !currentUser) return;
      setIsLoadingCommands(true);
      setErrorMessage('');
      try {
        const activeFilter = (devFilter ?? selectedDevId).trim();
        const url = `/api/biometric/commands?branchId=${encodeURIComponent(currentBranchId)}${
          activeFilter ? `&devId=${encodeURIComponent(activeFilter)}` : ''
        }`;
        let token = await getToken(false);
        let res = await fetch(url, {
          headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
          cache: 'no-store',
        });
        if (res.status === 401) {
          token = await getToken(true);
          res = await fetch(url, {
            headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
            cache: 'no-store',
          });
        }
        const data = await res.json();
        if (!res.ok || !data?.success) throw new Error(data?.error || `HTTP ${res.status}`);
        setCommands(Array.isArray(data.commands) ? data.commands : []);
        if (data.pollDiagnostics) setPollDiagnostics(data.pollDiagnostics);
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Failed to load command status.');
      } finally {
        setIsLoadingCommands(false);
      }
    },
    [currentBranchId, currentUser, getToken, selectedDevId]
  );

  React.useEffect(() => {
    void loadDevices();
  }, [loadDevices]);

  React.useEffect(() => {
    const timer = setTimeout(() => {
      void loadCommands();
    }, 250);
    return () => clearTimeout(timer);
  }, [loadCommands]);

  const handleDeleteCommand = async (id: string) => {
    if (!currentBranchId || !currentUser) return;
    try {
      const token = await getToken(false);
      const res = await fetch(
        `/api/biometric/commands?branchId=${encodeURIComponent(currentBranchId)}&id=${encodeURIComponent(id)}`,
        { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } }
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      toast({ title: 'Command Removed', description: 'Cleared command from queue.' });
      await loadCommands();
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Delete Failed',
        description: err instanceof Error ? err.message : 'Unable to delete command.',
      });
    }
  };

  const handleClearStale = async () => {
    if (!currentBranchId || !currentUser) return;
    setIsClearingStale(true);
    try {
      const token = await getToken(false);
      const res = await fetch(
        `/api/biometric/commands?branchId=${encodeURIComponent(currentBranchId)}&clearStale=1`,
        { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) throw new Error(data?.error || `HTTP ${res.status}`);
      toast({
        title: 'Queue Cleaned',
        description: `Removed ${Number(data.deleted || 0)} pending/timeout/error command(s).`,
      });
      await loadCommands();
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Cleanup Failed',
        description: err instanceof Error ? err.message : 'Unable to clean stuck commands.',
      });
    } finally {
      setIsClearingStale(false);
    }
  };

  const hasActiveCommands = React.useMemo(
    () => commands.some((c) => c.status === 'pending' || c.status === 'running'),
    [commands]
  );

  // Poll automatically only while at least one command is pending/running.
  React.useEffect(() => {
    if (!hasActiveCommands) return;
    const timer = setInterval(() => {
      void loadCommands();
    }, 8000);
    return () => clearInterval(timer);
  }, [hasActiveCommands, loadCommands]);

  // Automatic pull using the real selected registered device ID (today's logs).
  React.useEffect(() => {
    if (!autoPullEnabled || !currentBranchId || !currentUser || !selectedDevId.trim()) return;
    if (hasActiveCommands || isQueuing) return;
    const ms = autoPullMinutes * 60 * 1000;
    const timer = setInterval(() => {
      const istToday = getIstTodayYmd();
      void queuePull(istToday, istToday, employeeFilter);
    }, ms);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoPullEnabled, autoPullMinutes, currentBranchId, currentUser, selectedDevId, hasActiveCommands, isQueuing, employeeFilter]);

  const queuePull = async (
    rangeFrom: string,
    rangeTo: string,
    empId: string,
    opts: { retryOf?: string; attemptCount?: number } = {}
  ) => {
    if (!currentBranchId || !currentUser) {
      toast({ title: 'Select Branch', description: 'Sign in and select a branch first.', variant: 'destructive' });
      return;
    }
    if (!selectedDevId.trim()) {
      toast({ title: 'Select Device', description: 'Choose a registered biometric device serial number.', variant: 'destructive' });
      return;
    }
    const batches = splitDateRangeIntoMonthlyBatches(rangeFrom, rangeTo);
    if (batches.length === 0) {
      toast({ title: 'Invalid Date Range', description: 'Ensure From Date is on or before To Date (YYYY-MM-DD).', variant: 'destructive' });
      return;
    }

    setIsQueuing(true);
    setErrorMessage('');
    try {
      const token = await getToken();
      let queuedCount = 0;
      let dedupCount = 0;
      for (const batch of batches) {
        const res = await fetch('/api/biometric/commands', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            branchId: currentBranchId,
            devId: selectedDevId.trim(),
            cmdCode: 'GET_LOG_DATA',
            fromDate: batch.fromDate,
            toDate: batch.toDate,
            ...(empId.trim() ? { employeeId: empId.trim() } : {}),
            ...(opts.retryOf ? { retryOf: opts.retryOf, attemptCount: opts.attemptCount, force: true } : {}),
          }),
        });
        const data = await res.json();
        if (!res.ok || !data?.success) throw new Error(data?.error || `HTTP ${res.status}`);
        if (data.deduplicated) dedupCount += 1;
        else queuedCount += 1;
      }

      toast({
        title: queuedCount > 0 ? 'Retrieval Command Queued (Pending Device Poll)' : 'Already Pending',
        description:
          batches.length > 1
            ? `${queuedCount} monthly batch(es) queued${dedupCount > 0 ? `, ${dedupCount} already active` : ''}. Counts update once the device responds.`
            : dedupCount > 0
              ? 'An identical GET_LOG_DATA command is already pending/running for this device.'
              : `Queued GET_LOG_DATA (${rangeFrom} to ${rangeTo}). Waiting for device FKWeb polling.`,
      });
      await loadCommands();
      if (onPullCompleted) await onPullCompleted();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to queue GET_LOG_DATA command.';
      setErrorMessage(msg);
      toast({ title: 'Pull Failed', description: msg, variant: 'destructive' });
    } finally {
      setIsQueuing(false);
    }
  };

  const applyPreset = (preset: 'today' | 'yesterday' | 'current_month' | 'previous_month' | 'custom_month') => {
    const istToday = getIstTodayYmd();
    const curY = Number(istToday.slice(0, 4));
    const curM = Number(istToday.slice(5, 7));
    if (preset === 'today') {
      setFromDate(istToday);
      setToDate(istToday);
    } else if (preset === 'yesterday') {
      const yest = shiftDateYmd(istToday, -1);
      setFromDate(yest);
      setToDate(yest);
    } else if (preset === 'current_month') {
      const bounds = getMonthBounds(curY, curM);
      setFromDate(bounds.from);
      setToDate(bounds.to > istToday ? istToday : bounds.to);
    } else if (preset === 'previous_month') {
      const prevM = curM === 1 ? 12 : curM - 1;
      const prevY = curM === 1 ? curY - 1 : curY;
      const bounds = getMonthBounds(prevY, prevM);
      setFromDate(bounds.from);
      setToDate(bounds.to);
    } else {
      const bounds = getMonthBounds(customYear, customMonth);
      setFromDate(bounds.from);
      setToDate(bounds.to);
    }
  };

  const exportCommandsCsv = () => {
    const header = ['CreatedAt', 'Device', 'Command', 'FromDate', 'ToDate', 'Employee', 'Status', 'Received', 'Saved', 'Duplicates', 'Invalid', 'Summary'];
    const escape = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = commands.map((c) => [
      c.createdAt || '',
      c.devId,
      c.cmdCode,
      c.fromDate || '',
      c.toDate || '',
      c.employeeFilter || 'ALL',
      c.status,
      c.resultMetrics?.totalReceived ?? '',
      c.resultMetrics?.saved ?? '',
      c.resultMetrics?.duplicates ?? '',
      c.resultMetrics?.invalid ?? '',
      c.resultSummary || c.errorDetails || '',
    ].map(escape).join(','));
    const csv = [header.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `biometric-command-history-${currentBranchId || 'branch'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const totals = React.useMemo(() => {
    let hasAnyMetric = false;
    let received = 0;
    let saved = 0;
    let duplicates = 0;
    let invalid = 0;
    for (const c of commands) {
      if (c.cmdCode !== 'GET_LOG_DATA' || !c.resultMetrics) continue;
      hasAnyMetric = true;
      received += Number(c.resultMetrics.totalReceived || 0);
      saved += Number(c.resultMetrics.saved || 0);
      duplicates += Number(c.resultMetrics.duplicates || 0);
      invalid += Number(c.resultMetrics.invalid || 0);
    }
    return { hasAnyMetric, received, saved, duplicates, invalid };
  }, [commands]);

  const plannedBatches = splitDateRangeIntoMonthlyBatches(fromDate, toDate);

  return (
    <div className="space-y-4">
      <Card className="rounded-xl border bg-card shadow-sm">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <CalendarDays className="h-4 w-4 text-primary" />
                Biometric Data Pull Centre
              </CardTitle>
              <CardDescription className="text-xs mt-1">
                Queue date-wise, month-wise, historical, or employee-specific <code className="font-mono">GET_LOG_DATA</code> commands through the existing FKWeb command API. Success is reported only after the device returns logs and ingestion completes.
              </CardDescription>
            </div>
            <Badge variant="outline" className="gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
              Live Device Only · No Demo Data
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200/80 bg-emerald-50/40 px-3.5 py-2.5 text-xs">
            <div className="space-y-0.5">
              <p className="font-bold text-emerald-950">Automatic Pull by Real Device ID</p>
              <p className="text-[11px] text-emerald-900/75">
                {selectedDevId.trim()
                  ? `Automatically queues today's GET_LOG_DATA pull for device ${selectedDevId.trim()} when idle.`
                  : 'Register and select a real biometric device ID to enable automatic pulls.'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Select
                value={String(autoPullMinutes)}
                onValueChange={(v) => setAutoPullMinutes(Number(v) as 15 | 30 | 60)}
                disabled={!selectedDevId.trim()}
              >
                <SelectTrigger className="h-8 w-24 bg-white text-xs font-semibold">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="15">15 min</SelectItem>
                  <SelectItem value="30">30 min</SelectItem>
                  <SelectItem value="60">60 min</SelectItem>
                </SelectContent>
              </Select>
              <Switch
                id="bio-auto-pull-device"
                checked={autoPullEnabled && Boolean(selectedDevId.trim())}
                onCheckedChange={(checked) => setAutoPullEnabled(Boolean(checked && selectedDevId.trim()))}
                disabled={!selectedDevId.trim()}
              />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <Button type="button" size="sm" variant="outline" onClick={() => applyPreset('today')}>Today</Button>
            <Button type="button" size="sm" variant="outline" onClick={() => applyPreset('yesterday')}>Yesterday</Button>
            <Button type="button" size="sm" variant="outline" onClick={() => applyPreset('current_month')}>Current Month</Button>
            <Button type="button" size="sm" variant="outline" onClick={() => applyPreset('previous_month')}>Previous Month</Button>
            <div className="flex items-center gap-1.5 pl-2">
              <Select value={String(customMonth)} onValueChange={(v) => setCustomMonth(Number(v))}>
                <SelectTrigger className="h-8 w-28 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'].map((label, idx) => (
                    <SelectItem key={label} value={String(idx + 1)}>{label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input
                type="number"
                min={2020}
                max={2035}
                value={customYear}
                onChange={(e) => setCustomYear(Number(e.target.value) || customYear)}
                className="h-8 w-20 text-xs"
              />
              <Button type="button" size="sm" variant="secondary" onClick={() => applyPreset('custom_month')}>
                Apply Month
              </Button>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1">
              <Label className="text-xs">Registered Device (SN)</Label>
              {devices.length > 0 ? (
                <Select value={selectedDevId} onValueChange={setSelectedDevId}>
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue placeholder={isLoadingDevices ? 'Loading devices...' : 'Select device'} />
                  </SelectTrigger>
                  <SelectContent>
                    {devices.map((d) => {
                      const sn = String((d as any).serialNumber || (d as any).deviceId || d.id);
                      return (
                        <SelectItem key={d.id} value={sn}>
                          {(d as any).name || sn} ({sn})
                        </SelectItem>
                      );
                    })}
                  </SelectContent>
                </Select>
              ) : (
                <Input
                  value={selectedDevId}
                  onChange={(e) => setSelectedDevId(e.target.value)}
                  placeholder="Enter device serial number"
                  className="h-9 text-xs"
                />
              )}
            </div>
            <div className="space-y-1">
              <Label className="text-xs">From Date (IST)</Label>
              <Input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="h-9 text-xs" />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">To Date (IST)</Label>
              <Input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="h-9 text-xs" />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Employee / Biometric ID (Optional)</Label>
              <Input
                value={employeeFilter}
                onChange={(e) => setEmployeeFilter(e.target.value)}
                placeholder="All Employees"
                className="h-9 text-xs"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <p className="text-xs text-muted-foreground">
              {plannedBatches.length > 1
                ? `Large range will be queued in ${plannedBatches.length} safe monthly batches.`
                : plannedBatches.length === 1
                  ? `Range: ${fromDate} 00:00:00 to ${toDate} 23:59:59 IST.`
                  : 'Enter a valid From Date and To Date.'}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void loadCommands()}
                disabled={isLoadingCommands}
              >
                <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${isLoadingCommands ? 'animate-spin' : ''}`} />
                View Command Status
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={exportCommandsCsv}
                disabled={commands.length === 0}
              >
                <FileSpreadsheet className="mr-1.5 h-3.5 w-3.5" />
                Export CSV
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => void queuePull(fromDate, toDate, employeeFilter)}
                disabled={isQueuing || plannedBatches.length === 0 || !selectedDevId.trim()}
                title={!selectedDevId.trim() ? 'Enter or select a registered device serial number first' : 'Queue GET_LOG_DATA pull'}
              >
                <Download className="mr-1.5 h-3.5 w-3.5" />
                {isQueuing ? 'Queuing...' : 'Pull Attendance'}
              </Button>
            </div>
          </div>

          {!isLoadingDevices && devices.length === 0 && !selectedDevId.trim() && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
              No registered biometric device found for this branch yet. Enter your device serial number above (or register it in <strong>API Biometric (Cloud Push)</strong>) to enable <strong>Pull Attendance</strong>.
            </div>
          )}

          {errorMessage && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
              {errorMessage}
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="rounded-xl shadow-sm">
          <CardHeader className="pb-1">
            <CardDescription className="text-xs">Records Received</CardDescription>
            <CardTitle className="text-2xl tabular-nums">{totals.hasAnyMetric ? totals.received : '—'}</CardTitle>
          </CardHeader>
        </Card>
        <Card className="rounded-xl shadow-sm">
          <CardHeader className="pb-1">
            <CardDescription className="text-xs">New Records Saved</CardDescription>
            <CardTitle className="text-2xl tabular-nums text-emerald-700">{totals.hasAnyMetric ? totals.saved : '—'}</CardTitle>
          </CardHeader>
        </Card>
        <Card className="rounded-xl shadow-sm">
          <CardHeader className="pb-1">
            <CardDescription className="text-xs">Duplicates Ignored</CardDescription>
            <CardTitle className="text-2xl tabular-nums">{totals.hasAnyMetric ? totals.duplicates : '—'}</CardTitle>
          </CardHeader>
        </Card>
        <Card className="rounded-xl shadow-sm">
          <CardHeader className="pb-1">
            <CardDescription className="text-xs">Invalid / Skipped</CardDescription>
            <CardTitle className="text-2xl tabular-nums text-amber-700">{totals.hasAnyMetric ? totals.invalid : '—'}</CardTitle>
          </CardHeader>
        </Card>
      </div>

      {/* Live FKWeb Poll Health Banner */}
      {(() => {
        const lastPoll = pollDiagnostics?.lastPoll;
        const isPollError = lastPoll?.status === 'auth_failed' || lastPoll?.status === 'unregistered_device';
        const hasPoll = Boolean(lastPoll?.at);
        const ageSec = hasPoll ? Math.max(0, Math.round((Date.now() - Date.parse(lastPoll!.at!)) / 1000)) : null;
        const tone = isPollError
          ? 'border-rose-300 bg-rose-50 text-rose-950'
          : hasPoll && ageSec !== null && ageSec < 300
            ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
            : 'border-slate-200 bg-slate-50 text-slate-800';
        return (
          <div className={`rounded-xl border px-4 py-3 text-xs ${tone}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-bold">
                {isPollError
                  ? `Last Device Poll Rejected (HTTP ${lastPoll?.httpCode ?? 403})`
                  : hasPoll
                    ? `Last Device Poll: ${lastPoll?.devId || 'unknown'} (${ageSec !== null && ageSec < 120 ? `${ageSec}s ago` : new Date(lastPoll!.at!).toLocaleString()})`
                    : 'No FKWeb Poll Received Yet for This Branch'}
              </div>
              <code className="rounded bg-white/70 px-2 py-0.5 font-mono text-[10px]">
                {pollDiagnostics?.pollEndpoint || '/api/biometric/realtime-fkweb'}?request_code=receive_cmd
              </code>
            </div>
            <p className="mt-1 text-[11px] opacity-90">
              {lastPoll?.reason ||
                'Physical terminals must point to this URL with their registered dev_id and branch API key (?apiKey=KEY or X-API-Key).'}
            </p>
          </div>
        );
      })()}

      <Card className="rounded-xl shadow-sm">
        <CardHeader className="pb-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="text-sm">Command History &amp; Device Response Status</CardTitle>
              <CardDescription className="text-xs">
                Finalized or locked payroll periods are never altered by biometric pulls.
                {hasActiveCommands ? ' Auto-refreshing every 8s while commands are pending/running.' : ''}
              </CardDescription>
            </div>
            {commands.some((c) => c.status === 'pending' || c.status === 'timeout' || c.status === 'error') && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isClearingStale}
                onClick={() => void handleClearStale()}
                className="h-7 gap-1 px-2.5 text-xs text-rose-700 border-rose-200 hover:bg-rose-50"
              >
                <Trash2 className="h-3 w-3" />
                {isClearingStale ? 'Clearing…' : 'Clear Stuck / Failed'}
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          {commands.length === 0 ? (
            <p className="rounded-lg border border-dashed bg-muted/30 px-4 py-8 text-center text-sm text-muted-foreground">
              No biometric retrieval commands queued yet for this branch.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/50 text-xs">
                    <TableHead>Device</TableHead>
                    <TableHead>Date Range</TableHead>
                    <TableHead>Employee</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Recv / New / Dup / Inv</TableHead>
                    <TableHead>Result / Error</TableHead>
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {commands.map((c) => {
                    const m = c.resultMetrics;
                    const canRetry = c.cmdCode === 'GET_LOG_DATA' && (c.status === 'error' || c.status === 'timeout');
                    return (
                      <TableRow key={c.id} className="text-xs">
                        <TableCell className="font-mono font-medium">{c.devId}</TableCell>
                        <TableCell className="whitespace-nowrap">
                          {c.fromDate && c.toDate ? `${c.fromDate} → ${c.toDate}` : c.cmdCode}
                        </TableCell>
                        <TableCell>{c.employeeFilter || 'All'}</TableCell>
                        <TableCell>
                          <Badge variant={statusBadgeVariant(c.status)} className="gap-1 capitalize">
                            {c.status === 'done' && <CheckCircle2 className="h-3 w-3" />}
                            {c.status === 'error' && <XCircle className="h-3 w-3" />}
                            {c.status === 'timeout' && <AlertTriangle className="h-3 w-3" />}
                            {(c.status === 'pending' || c.status === 'running') && <Clock className="h-3 w-3" />}
                            {c.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right font-mono tabular-nums whitespace-nowrap">
                          {m ? `${m.totalReceived ?? 0} / ${m.saved ?? 0} / ${m.duplicates ?? 0} / ${m.invalid ?? 0}` : '—'}
                        </TableCell>
                        <TableCell className="max-w-[300px] truncate" title={c.resultSummary || c.errorDetails || ''}>
                          {c.resultSummary || c.errorDetails || 'Waiting for device poll…'}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1">
                            {canRetry && c.fromDate && c.toDate && (
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                className="h-7 gap-1 px-2 text-xs"
                                disabled={isQueuing}
                                onClick={() =>
                                  void queuePull(c.fromDate!, c.toDate!, c.employeeFilter || '', {
                                    retryOf: c.id,
                                    attemptCount: (c.attemptCount || 1) + 1,
                                  })
                                }
                              >
                                <RotateCcw className="h-3 w-3" /> Retry
                              </Button>
                            )}
                            {c.status !== 'done' && (
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                className="h-7 px-2 text-xs text-rose-600 hover:text-rose-700 hover:bg-rose-50"
                                onClick={() => void handleDeleteCommand(c.id)}
                                title="Cancel / remove this command"
                              >
                                <Trash2 className="h-3 w-3" />
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
