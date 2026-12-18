'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { useLanguage } from '@/context/language-context';
import { useData } from '@/context/data-context';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Fingerprint,
  Database,
  RefreshCw,
  Search,
  Copy,
  ExternalLink,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Server,
  Terminal,
  Code2,
  Calendar,
  Layers,
  Building2,
} from 'lucide-react';

export function BiometricSqlConsole() {
  const { toast } = useToast();
  const { isPunjabi } = useLanguage();
  const {
    safeNonAdminUsers = [],
    currentBranchId,
    currentUserProfile,
    isSuperAdmin,
    currentUserRole
  } = useData();

  const [selectedBranchId, setSelectedBranchId] = useState<string>('all');
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [showScript, setShowScript] = useState(false);

  // SQL Connection settings
  const [sqlHost, setSqlHost] = useState('127.0.0.1');
  const [sqlPort, setSqlPort] = useState('3306');
  const [sqlUser, setSqlUser] = useState('root');
  const [sqlPassword, setSqlPassword] = useState('');
  const [sqlDatabase, setSqlDatabase] = useState('Attendance_DB');
  const [sqlTable, setSqlTable] = useState('AttendanceLogs');
  const [apiKey, setApiKey] = useState('');
  const [machineIp, setMachineIp] = useState('192.168.1.201');
  const [machinePort, setMachinePort] = useState('4370');

  // Column Mapping states
  const [colBiometricId, setColBiometricId] = useState('EmployeeCode');
  const [colStaffName, setColStaffName] = useState('EmployeeName');
  const [colLogDate, setColLogDate] = useState('LogDate');
  const [colLogTime, setColLogTime] = useState('LogTime');
  const [colDirection, setColDirection] = useState('Direction');
  const [colDeviceNo, setColDeviceNo] = useState('DeviceId');
  const [colPunchPhoto, setColPunchPhoto] = useState('PunchPhoto');

  // Date Range states
  const today = new Date();
  const [startDate, setStartDate] = useState(
    `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-01`
  );
  const [endDate, setEndDate] = useState(
    `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate().toString().padStart(2, '0')}`
  );

  // Live Data Table State
  const [dataTable, setDataTable] = useState<any[]>([]);
  const [dataSource, setDataSource] = useState<string>('Loading...');
  const [sqlError, setSqlError] = useState<string | null>(null);
  const [webhookUrl, setWebhookUrl] = useState<string>('');
  const [sampleScript, setSampleScript] = useState<string>('');
  const [unmappedCount, setUnmappedCount] = useState<number>(0);

  // Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [filterDirection, setFilterDirection] = useState<'ALL' | 'IN' | 'OUT'>('ALL');

  const fetchLiveTable = async (overrideBranchId?: string) => {
    setIsLoading(true);
    try {
      const activeBranch = overrideBranchId !== undefined ? overrideBranchId : selectedBranchId;
      const branchParam = activeBranch && activeBranch !== 'all' ? `&branchId=${encodeURIComponent(activeBranch)}` : '';
      const url = `/api/biometric/sql-webhook?limit=500&startDate=${startDate}&endDate=${endDate}&table=${encodeURIComponent(sqlTable)}${branchParam}`;
      const res = await fetch(url);
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        console.warn('[Biometric SQL Console] Endpoint returned non-JSON response:', res.status);
        setDataSource('Standby / Offline');
        return;
      }
      const data = await res.json();
      if (data && data.success) {
        setDataTable(data.dataTable || []);
        setDataSource(data.dataSource || 'local_cache');
        setSqlError(data.sqlError || null);
        setWebhookUrl(data.webhookEndpoint || '');
        setSampleScript(data.sampleScript || '');
        setUnmappedCount(data.unmappedCount || 0);

        if (data.sqlConfig) {
          if (data.sqlConfig.host) setSqlHost(data.sqlConfig.host);
          if (data.sqlConfig.port) setSqlPort(String(data.sqlConfig.port));
          if (data.sqlConfig.user) setSqlUser(data.sqlConfig.user);
          if (data.sqlConfig.database) setSqlDatabase(data.sqlConfig.database);
          if (data.sqlConfig.table) setSqlTable(data.sqlConfig.table);
          if (data.sqlConfig.columnMapping) {
            if (data.sqlConfig.columnMapping.biometricId) setColBiometricId(data.sqlConfig.columnMapping.biometricId);
            if (data.sqlConfig.columnMapping.staffName) setColStaffName(data.sqlConfig.columnMapping.staffName);
            if (data.sqlConfig.columnMapping.logDate) setColLogDate(data.sqlConfig.columnMapping.logDate);
            if (data.sqlConfig.columnMapping.logTime) setColLogTime(data.sqlConfig.columnMapping.logTime);
            if (data.sqlConfig.columnMapping.direction) setColDirection(data.sqlConfig.columnMapping.direction);
            if (data.sqlConfig.columnMapping.deviceNo) setColDeviceNo(data.sqlConfig.columnMapping.deviceNo);
            if (data.sqlConfig.columnMapping.punchPhoto) setColPunchPhoto(data.sqlConfig.columnMapping.punchPhoto);
          }
        }
      }
    } catch (e: unknown) {
      console.warn('[Biometric SQL Console] Query notice:', (e instanceof Error ? e.message : String(e)));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchLiveTable();
  }, [selectedBranchId, startDate, endDate]);

  const handleSaveSqlConfig = async () => {
    setIsSaving(true);
    try {
      const res = await fetch('/api/biometric/sql-webhook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'save_sql_config',
          branchId: selectedBranchId !== 'all' ? selectedBranchId : (currentBranchId || ''),
          host: sqlHost,
          port: Number(sqlPort) || 3306,
          user: sqlUser,
          password: sqlPassword,
          database: sqlDatabase,
          table: sqlTable,
          apiKey,
          machineIp,
          machinePort: Number(machinePort) || 4370,
          columnMapping: {
            biometricId: colBiometricId,
            staffName: colStaffName,
            logDate: colLogDate,
            logTime: colLogTime,
            direction: colDirection,
            deviceNo: colDeviceNo,
            punchPhoto: colPunchPhoto,
          },
        }),
      });

      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        throw new Error(`Server returned status ${res.status}. Check endpoint or network.`);
      }

      const data = await res.json();
      if (data && data.success) {
        toast({
          title: isPunjabi ? 'SQL ਸੰਰਚਨਾ ਸੁਰੱਖਿਅਤ ਕੀਤੀ ਗਈ 🟢' : 'SQL Configuration Saved 🟢',
          description: isPunjabi
            ? 'ਬਾਇਓਮੈਟ੍ਰਿਕ SQL ਵੈੱਬਹੁੱਕ, ਕਾਲਮ ਮੈਪਿੰਗ ਅਤੇ ਮਸ਼ੀਨ ਪੈਰਾਮੀਟਰ ਅੱਪਡੇਟ ਹੋ ਗਏ ਹਨ।'
            : 'Biometric SQL parameters, table, and column mappings saved.',
        });
        fetchLiveTable();
      } else {
        toast({ title: 'Save Failed', description: data?.error || 'Failed to save configuration', variant: 'destructive' });
      }
    } catch (e: unknown) {
      toast({ title: 'Network Error', description: (e instanceof Error ? e.message : String(e)), variant: 'destructive' });
    } finally {
      setIsSaving(false);
    }
  };

  const handleTestSqlConnection = async () => {
    setIsTesting(true);
    try {
      const res = await fetch('/api/biometric/sql-webhook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'test_sql_connection',
          host: sqlHost,
          port: Number(sqlPort) || 3306,
          user: sqlUser,
          password: sqlPassword,
          database: sqlDatabase,
          table: sqlTable,
        }),
      });

      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        throw new Error(`Server returned status ${res.status}. Check endpoint or network.`);
      }

      const data = await res.json();
      if (data && data.success) {
        toast({
          title: isPunjabi ? 'SQL ਕੁਨੈਕਸ਼ਨ ਸਫਲ 🟢' : 'SQL Connection Verified 🟢',
          description: data.message,
        });
        fetchLiveTable();
      } else {
        toast({
          title: isPunjabi ? 'ਕੁਨੈਕਸ਼ਨ ਅਸਫਲ' : 'Connection Failed',
          description: data.error,
          variant: 'destructive',
        });
      }
    } catch (e: unknown) {
      toast({ title: 'Error', description: (e instanceof Error ? e.message : String(e)), variant: 'destructive' });
    } finally {
      setIsTesting(false);
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    toast({ title: 'Copied to Clipboard' });
  };

  // Filtered rows
  const filteredRows = useMemo(() => {
    return dataTable.filter((r) => {
      const matchesSearch =
        !searchTerm ||
        r.biometricId?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        r.employeeCode?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        r.staffName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        r.logDate?.includes(searchTerm);

      const matchesDir =
        filterDirection === 'ALL' ||
        (filterDirection === 'IN' && r.direction?.toUpperCase().includes('IN')) ||
        (filterDirection === 'OUT' && r.direction?.toUpperCase().includes('OUT'));

      return matchesSearch && matchesDir;
    });
  }, [dataTable, searchTerm, filterDirection]);

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="rounded-3xl bg-slate-900 border border-slate-800 p-6 text-white shadow-xl relative overflow-hidden">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-black uppercase tracking-widest text-cyan-400">
                {isPunjabi ? 'ਬਾਇਓਮੈਟ੍ਰਿਕ ਮਸ਼ੀਨ ਤੇ SQL ਵੈੱਬਹੁੱਕ' : 'Biometric SQL Webhook & Machine Gateway'}
              </span>
              <span className="text-white/20">•</span>
              <span className="text-[10px] font-mono text-amber-400">
                Source: {dataSource}
              </span>
            </div>
            <h2 className="text-2xl font-black tracking-tight text-white flex items-center gap-2.5">
              <Fingerprint className="h-6 w-6 text-cyan-400" />
              {isPunjabi ? 'ਬਾਇਓਮੈਟ੍ਰਿਕ ਮਸ਼ੀਨ SQL ਵੈੱਬਹੁੱਕ ਅਤੇ ਲਾਈਵ ਡਾਟਾ ਟੇਬਲ' : 'Biometric SQL Webhook & Live Attendance Data Table'}
            </h2>
            <p className="text-xs text-slate-400 leading-relaxed">
              {isPunjabi
                ? 'ਬਾਇਓਮੈਟ੍ਰਿਕ ਹਾਜ਼ਰੀ ਮਸ਼ੀਨ ਜਾਂ SQL ਡਾਟਾਬੇਸ ਨਾਲ ਸਿੱਧਾ ਕੁਨੈਕਸ਼ਨ। ਬਾਹਰੀ SQL ਸਰਵਰ ਤੋਂ ਲਾਈਵ ਹਾਜ਼ਰੀ ਰਿਕਾਰਡ ਖਿੱਚੋ ਜਾਂ ਵੈੱਬਹੁੱਕ ਰਾਹੀਂ ਪ੍ਰਾਪਤ ਕਰੋ।'
                : 'Direct SQL bridge and HTTP Webhook pipeline for ZKLib, Realtime Biometrics, and MySQL/MSSQL database tables. Automatically normalizes attendance punches into the central ledger.'}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => fetchLiveTable()}
              disabled={isLoading}
              className="text-xs border-slate-700 bg-slate-800/80 hover:bg-slate-700 text-slate-200 rounded-xl h-10 gap-1.5"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              {isPunjabi ? 'ਤਾਜ਼ਾ ਕਰੋ' : 'Fetch SQL Table'}
            </Button>
          </div>
        </div>

        {/* Branch Scope Selector Bar */}
        <div className="mt-4 p-3 rounded-2xl bg-slate-900/90 border border-slate-800 flex flex-wrap items-center justify-between gap-3 shadow-inner">
          <div className="flex items-center gap-2">
            <Building2 className="h-4 w-4 text-emerald-400" />
            <span className="text-xs font-bold text-slate-300">
              {isPunjabi ? 'ਸ਼ਾਖਾ ਚੁਣੋ (ਸਾਰੀਆਂ ਸ਼ਾਖਾਵਾਂ ਲਈ ਉਪਲਬਧ):' : 'Branch Scope (Biometric Console for All Branches):'}
            </span>
          </div>
          <div className="w-72">
            <Select value={selectedBranchId} onValueChange={(val) => setSelectedBranchId(val)}>
              <SelectTrigger className="h-8 text-xs font-bold bg-slate-950 border-slate-700 text-white rounded-xl">
                <SelectValue placeholder="All Branches" />
              </SelectTrigger>
              <SelectContent className="bg-slate-900 border-slate-700 text-white">
                <SelectItem value="all">🌐 All Branches (Global Master)</SelectItem>
                {safeNonAdminUsers.map((u) => (
                  <SelectItem key={u.uid} value={u.uid}>
                    🏢 {u.displayName || u.branchName || u.email}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Webhook Quick Box */}
        <div className="mt-4 p-3.5 rounded-2xl bg-slate-950/70 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <Terminal className="h-4 w-4 text-cyan-400 shrink-0" />
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider shrink-0">
              Webhook Push Endpoint:
            </span>
            <code className="text-[11px] font-mono text-cyan-300 truncate">
              {webhookUrl ? (selectedBranchId !== 'all' ? `${webhookUrl}?branchId=${selectedBranchId}` : webhookUrl) : `/api/biometric/sql-webhook${selectedBranchId !== 'all' ? `?branchId=${selectedBranchId}` : ''}`}
            </code>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => copyToClipboard(webhookUrl || `${window.location.origin}/api/biometric/sql-webhook`)}
              className="h-8 px-2.5 text-xs text-slate-300 hover:text-white"
            >
              <Copy className="h-3.5 w-3.5 mr-1" /> Copy URL
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowScript((p) => !p)}
              className="h-8 px-2.5 text-xs border-slate-700 text-cyan-400 hover:text-cyan-300"
            >
              <Code2 className="h-3.5 w-3.5 mr-1" /> {showScript ? 'Hide Script' : 'SQL Sync Script'}
            </Button>
          </div>
        </div>

        {showScript && sampleScript && (
          <div className="mt-3 p-4 rounded-2xl bg-slate-950 border border-slate-800">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-mono text-amber-400 font-bold">
                Windows PowerShell Biometric SQL Push Script (Run on Local Machine):
              </span>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => copyToClipboard(sampleScript)}
                className="h-7 text-xs text-slate-400 hover:text-white"
              >
                <Copy className="h-3 w-3 mr-1" /> Copy Script
              </Button>
            </div>
            <pre className="font-mono text-[10.5px] text-slate-300 p-3 bg-slate-900 rounded-xl overflow-x-auto max-h-[160px]">
              {sampleScript}
            </pre>
          </div>
        )}
      </div>

      {/* SQL Configuration & Live Table Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* SQL Server Config Panel (4 cols) */}
        <Card className="lg:col-span-4 rounded-3xl border shadow-sm">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-black uppercase tracking-wider flex items-center gap-2">
              <Database className="h-4 w-4 text-cyan-600" />
              {isPunjabi ? 'SQL ਡਾਟਾਬੇਸ ਕੰਫੀਗ੍ਰੇਸ਼ਨ' : 'SQL Database Connection'}
            </CardTitle>
            <CardDescription className="text-xs">
              Configure local MySQL or MSSQL attendance database parameters.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3.5">
            {/* Quick Database Presets */}
            <div className="flex flex-wrap gap-1.5 pb-1">
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-6 px-2 text-[10px] font-bold rounded-lg border-teal-300 text-teal-800 bg-teal-50 hover:bg-teal-100"
                onClick={() => {
                  setSqlHost('127.0.0.1');
                  setSqlPort('3306');
                  setSqlDatabase('Realsoftwebuser');
                  setSqlTable('DeviceLogs_2026');
                  setSqlUser('root');
                  setColBiometricId('UserId');
                  setColStaffName('UserName');
                  setColLogDate('LogDate');
                  setColLogTime('LogTime');
                  setColDirection('Direction');
                  setColDeviceNo('DeviceId');
                  toast({ title: 'RealTime Biometrics Preset Loaded', description: 'Realsoftwebuser & DeviceLogs_2026 table mapped.' });
                }}
              >
                RealTime (Realsoftwebuser)
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-6 px-2 text-[10px] font-bold rounded-lg border-slate-300 text-slate-800 hover:bg-slate-100"
                onClick={() => {
                  setSqlHost('127.0.0.1');
                  setSqlPort('3306');
                  setSqlDatabase('sgpc ledger');
                  setSqlTable('AttendanceLogs');
                  setSqlUser('root');
                  setColBiometricId('EmployeeCode');
                  setColStaffName('EmployeeName');
                  setColLogDate('LogDate');
                  setColLogTime('LogTime');
                  setColDirection('Direction');
                  setColDeviceNo('DeviceId');
                  toast({ title: 'Standard AttendanceLogs Preset Loaded', description: 'sgpc ledger AttendanceLogs table mapped.' });
                }}
              >
                Standard (AttendanceLogs)
              </Button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-[11px] font-bold">SQL Host</Label>
                <Input
                  value={sqlHost}
                  onChange={(e) => setSqlHost(e.target.value)}
                  className="h-9 text-xs font-mono rounded-xl bg-slate-50 dark:bg-slate-900"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px] font-bold">Port</Label>
                <Input
                  value={sqlPort}
                  onChange={(e) => setSqlPort(e.target.value)}
                  className="h-9 text-xs font-mono rounded-xl bg-slate-50 dark:bg-slate-900"
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-[11px] font-bold">Database Name</Label>
              <Input
                value={sqlDatabase}
                onChange={(e) => setSqlDatabase(e.target.value)}
                placeholder="e.g. Attendance_DB"
                className="h-9 text-xs font-mono rounded-xl bg-slate-50 dark:bg-slate-900"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-[11px] font-bold">Table Name</Label>
              <Input
                value={sqlTable}
                onChange={(e) => setSqlTable(e.target.value)}
                placeholder="e.g. AttendanceLogs"
                className="h-9 text-xs font-mono rounded-xl bg-slate-50 dark:bg-slate-900"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-[11px] font-bold">User</Label>
                <Input
                  value={sqlUser}
                  onChange={(e) => setSqlUser(e.target.value)}
                  className="h-9 text-xs font-mono rounded-xl bg-slate-50 dark:bg-slate-900"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px] font-bold">Password</Label>
                <Input
                  type="password"
                  value={sqlPassword}
                  onChange={(e) => setSqlPassword(e.target.value)}
                  placeholder="SQL password"
                  className="h-9 text-xs font-mono rounded-xl bg-slate-50 dark:bg-slate-900"
                />
              </div>
            </div>

            <div className="space-y-1 pt-1">
              <Label className="text-[11px] font-bold">Webhook API Key</Label>
              <Input
                type="password"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                className="h-9 text-xs font-mono rounded-xl bg-slate-50 dark:bg-slate-900"
              />
            </div>

            {/* Column Mapping Section */}
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
              <span className="text-[10px] font-black uppercase text-slate-500 block">Required Column Mapping</span>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="space-y-0.5">
                  <span className="text-[9px] text-muted-foreground block">Employee Code Col</span>
                  <Input value={colBiometricId} onChange={e=>setColBiometricId(e.target.value)} className="h-7 text-[11px] font-mono" />
                </div>
                <div className="space-y-0.5">
                  <span className="text-[9px] text-muted-foreground block">Staff Name Col</span>
                  <Input value={colStaffName} onChange={e=>setColStaffName(e.target.value)} className="h-7 text-[11px] font-mono" />
                </div>
                <div className="space-y-0.5">
                  <span className="text-[9px] text-muted-foreground block">Log Date Col</span>
                  <Input value={colLogDate} onChange={e=>setColLogDate(e.target.value)} className="h-7 text-[11px] font-mono" />
                </div>
                <div className="space-y-0.5">
                  <span className="text-[9px] text-muted-foreground block">Log Time Col</span>
                  <Input value={colLogTime} onChange={e=>setColLogTime(e.target.value)} className="h-7 text-[11px] font-mono" />
                </div>
                <div className="space-y-0.5">
                  <span className="text-[9px] text-muted-foreground block">Direction Col</span>
                  <Input value={colDirection} onChange={e=>setColDirection(e.target.value)} className="h-7 text-[11px] font-mono" />
                </div>
                <div className="space-y-0.5">
                  <span className="text-[9px] text-muted-foreground block">Device Col</span>
                  <Input value={colDeviceNo} onChange={e=>setColDeviceNo(e.target.value)} className="h-7 text-[11px] font-mono" />
                </div>
                <div className="space-y-0.5">
                  <span className="text-[9px] text-muted-foreground block">Attended Pic / Photo Col</span>
                  <Input value={colPunchPhoto} onChange={e=>setColPunchPhoto(e.target.value)} className="h-7 text-[11px] font-mono" placeholder="PunchPhoto" />
                </div>
              </div>
            </div>

            <div className="pt-2 flex flex-col gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={handleTestSqlConnection}
                disabled={isTesting}
                className="w-full h-9 rounded-xl text-xs font-bold gap-1.5"
              >
                <Server className="h-3.5 w-3.5" />
                {isTesting ? 'Testing Connection...' : 'Test SQL Connection'}
              </Button>

              <Button
                size="sm"
                onClick={handleSaveSqlConfig}
                disabled={isSaving}
                className="w-full h-9 rounded-xl text-xs font-bold bg-cyan-600 hover:bg-cyan-700 text-white gap-1.5"
              >
                <Database className="h-3.5 w-3.5" />
                {isSaving ? 'Saving...' : 'Save SQL Configuration'}
              </Button>

              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  if (typeof window !== 'undefined') {
                    window.location.href = '/admin/biometric-config?method=fkserver';
                  }
                }}
                className="w-full h-8 text-[11px] font-bold text-teal-700 hover:text-teal-800 hover:bg-teal-50 rounded-xl gap-1.5"
              >
                <Server className="h-3.5 w-3.5" />
                Configure RealTime FK Server & Log Client →
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Live Attendance Data Table (8 cols) */}
        <Card className="lg:col-span-8 rounded-3xl border shadow-sm">
          <CardHeader className="pb-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <CardTitle className="text-base font-black uppercase tracking-wider flex items-center gap-2">
                    <Layers className="h-4 w-4 text-primary" />
                    {isPunjabi ? 'ਲਾਈਵ ਬਾਇਓਮੈਟ੍ਰਿਕ ਡਾਟਾ ਟੇਬਲ' : 'Live Biometric Data Table'}
                  </CardTitle>
                  {unmappedCount > 0 && (
                    <Badge variant="outline" className="text-[10px] font-bold text-amber-700 border-amber-400 bg-amber-50">
                      {unmappedCount} Unmapped IDs
                    </Badge>
                  )}
                </div>
                <CardDescription className="text-xs">
                  {filteredRows.length} attendance punch records fetched from {dataSource}.
                </CardDescription>
              </div>

              {/* Date Pool & Table search & direction filter */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1">
                  <Input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="h-8 text-xs font-mono w-[120px] rounded-lg"
                  />
                  <span className="text-muted-foreground text-xs">-</span>
                  <Input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="h-8 text-xs font-mono w-[120px] rounded-lg"
                  />
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => fetchLiveTable()}
                    disabled={isLoading}
                    className="h-8 px-2 text-xs"
                  >
                    Filter
                  </Button>
                </div>

                <div className="relative">
                  <Search className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <Input
                    placeholder="Search ID, date..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="h-8 text-xs pl-8 w-[130px] rounded-lg"
                  />
                </div>

                <div className="flex items-center border rounded-lg p-0.5 text-xs bg-slate-50 dark:bg-slate-900">
                  <Button
                    variant={filterDirection === 'ALL' ? 'default' : 'ghost'}
                    size="sm"
                    className="h-6 px-2 text-[10px] rounded"
                    onClick={() => setFilterDirection('ALL')}
                  >
                    All
                  </Button>
                  <Button
                    variant={filterDirection === 'IN' ? 'default' : 'ghost'}
                    size="sm"
                    className="h-6 px-2 text-[10px] rounded text-emerald-600"
                    onClick={() => setFilterDirection('IN')}
                  >
                    IN
                  </Button>
                  <Button
                    variant={filterDirection === 'OUT' ? 'default' : 'ghost'}
                    size="sm"
                    className="h-6 px-2 text-[10px] rounded text-rose-600"
                    onClick={() => setFilterDirection('OUT')}
                  >
                    OUT
                  </Button>
                </div>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {sqlError && (
              <div className="mb-3 p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-300 text-xs flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>Notice: Direct MySQL pull failed ({sqlError}). Displaying cached biometric table.</span>
              </div>
            )}

            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
              <table className="w-full text-[11px] border-collapse">
                <thead>
                  <tr className="bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 border-b font-bold">
                    <th className="p-2 text-center w-10">#</th>
                    <th className="p-2 text-left">Biometric ID</th>
                    <th className="p-2 text-left">Staff Name / Code</th>
                    <th className="p-2 text-center">Date</th>
                    <th className="p-2 text-center">Time</th>
                    <th className="p-2 text-center">Direction</th>
                    <th className="p-2 text-center">Device</th>
                    <th className="p-2 text-center">Attended Pic</th>
                    <th className="p-2 text-center">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRows.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="p-6 text-center text-xs text-muted-foreground">
                        No biometric punch records found matching your filters.
                      </td>
                    </tr>
                  ) : (
                    filteredRows.slice(0, 100).map((row, idx) => (
                      <tr
                        key={row.id || idx}
                        className="border-b border-slate-100 dark:border-slate-800/60 hover:bg-slate-50 dark:hover:bg-slate-900/50 transition-colors"
                      >
                        <td className="p-2 text-center text-slate-400 font-mono text-[10px]">{idx + 1}</td>
                        <td className="p-2 font-mono font-bold text-slate-900 dark:text-slate-100">
                          {row.biometricId}
                        </td>
                        <td className="p-2 text-slate-700 dark:text-slate-300">
                          {row.staffName || row.employeeCode || row.biometricId}
                        </td>
                        <td className="p-2 text-center font-mono text-slate-600 dark:text-slate-400">
                          {row.logDate}
                        </td>
                        <td className="p-2 text-center font-mono font-semibold text-slate-900 dark:text-slate-200">
                          {row.logTime}
                        </td>
                        <td className="p-2 text-center">
                          <Badge
                            variant="outline"
                            className={`text-[9px] px-2 py-0 font-bold ${
                              row.direction === 'IN'
                                ? 'border-emerald-500 text-emerald-600 bg-emerald-50/50 dark:bg-emerald-950/30'
                                : 'border-rose-500 text-rose-600 bg-rose-50/50 dark:bg-rose-950/30'
                            }`}
                          >
                            {row.direction}
                          </Badge>
                        </td>
                        <td className="p-2 text-center font-mono text-[10px] text-slate-500">
                          #{row.deviceNo}
                        </td>
                        <td className="p-2 text-center">
                          {row.punchPhoto || row.photoUrl ? (
                            <img
                              src={row.punchPhoto || row.photoUrl}
                              alt="Attended"
                              className="w-7 h-7 rounded-full object-cover mx-auto border border-slate-300 dark:border-slate-700 shadow-xs"
                            />
                          ) : (
                            <div className="w-6 h-6 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center mx-auto text-[8px] font-bold">
                              N/A
                            </div>
                          )}
                        </td>
                        <td className="p-2 text-center">
                          <span className="text-[10px] font-bold text-emerald-600 flex items-center justify-center gap-1">
                            <CheckCircle2 className="h-3 w-3" /> {row.status || 'Synced'}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
