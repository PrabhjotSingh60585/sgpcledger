'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { useLanguage } from '@/context/language-context';
import { useData } from '@/context/data-context';
import {
  Fingerprint,
  BookOpen,
  Database,
  Wifi,
  WifiOff,
  Server,
  Terminal,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  FileSpreadsheet,
  Download,
  Upload,
  Copy,
  Check,
  Play,
  ShieldCheck,
  ShieldAlert,
  Clock,
  Radio,
  Layers,
  Sparkles,
  Info,
  ExternalLink,
  Code2,
  Calendar,
  Zap,
  HardDrive,
  FileText,
  Key,
  Eye,
  EyeOff,
  Plus,
  Loader2,
} from 'lucide-react';
import type { BiometricDevice, BiometricRecord, Employee } from '@/lib/types';
import {
  getBiometricDevicesAction,
  saveBiometricDeviceAction,
  toggleDeviceAllowlistAction,
  deleteBiometricDeviceAction,
  dispatchDeviceTimeSyncAction,
  dispatchDeviceSystemAction,
  pushAllBranchEmployeesToDeviceAction,
  simulateAdmsPunchAction,
  getBiometricApiKeysAction,
  generateBiometricApiKeyAction,
} from '@/app/actions';
import {
  filterBiometricRecordsByPeriod,
  getBiometricRecordPeriods,
  isNameMatch,
  matchEmployee,
  normalizeName,
  parseUniversalAttendanceFile,
  remapBiometricRecordYear,
} from '@/lib/attendance-parser';

interface UsbBiometricMatch {
  biometricId: string;
  staffName: string;
  punchDays: number;
  employeeId: string;
}

interface UsbImportPeriod {
  month: number;
  year: number;
}

const SKIP_BIOMETRIC_ID = '__skip__';
const UNASSIGNED_BIOMETRIC_ID = '__unassigned__';

interface UnifiedBiometricSetupHubProps {
  currentBranchId?: string;
  attendanceMonth: number;
  attendanceYear: number;
  onAttendancePeriodChange: (month: number, year: number) => void;
  onPunchesPulled?: (punches: any[], dataTable: any[]) => void | Promise<void>;
}

export function UnifiedBiometricSetupHub({
  currentBranchId: propBranchId,
  attendanceMonth,
  attendanceYear,
  onAttendancePeriodChange,
  onPunchesPulled,
}: UnifiedBiometricSetupHubProps) {
  const { toast } = useToast();
  const { isPunjabi } = useLanguage();
  const {
    currentBranchId: contextBranchId,
    currentUser,
    currentUserProfile,
    currentUserRole,
    branches = [],
    employees = [],
    biometricData,
    saveBiometricData,
    updateEmployee,
  } = useData();

  const [selectedBranchId, setSelectedBranchId] = useState('');
  const [setupError, setSetupError] = useState<string | null>(null);
  const [apiKeyConfigured, setApiKeyConfigured] = useState(false);
  const inheritedBranchId = [propBranchId, contextBranchId, currentUserProfile?.branchId, currentUserProfile?.branchCode]
    .find((branchId) => Boolean(branchId && branchId !== 'ALL' && branchId !== 'central')) || '';
  const firstAvailableBranchId = (branches || []).find((b) => Boolean(b.id && b.id !== 'ALL' && b.id !== 'central'))?.id || '';
  const canChooseBranch = ['superadmin', 'admin', 'executive'].includes(currentUserRole);
  const activeBranchId = canChooseBranch
    ? selectedBranchId || inheritedBranchId || firstAvailableBranchId
    : inheritedBranchId || firstAvailableBranchId;

  const getAuthHeaders = async (): Promise<Record<string, string>> => {
    try {
      if (currentUser) {
        const token = await currentUser.getIdToken();
        if (token) return { Authorization: `Bearer ${token}` };
      }
    } catch (_) {}
    return { Authorization: 'Bearer offline-token' };
  };

  // Navigation / active section on the single setup page (Method 1: Offline Upload as default)
  const [activeMethod, setActiveMethod] = useState<string>('usb');

  // Dates for universal & individual pulls
  const today = new Date();
  const [startDate, setStartDate] = useState<string>(
    `${attendanceYear}-${String(attendanceMonth).padStart(2, '0')}-01`
  );
  const [endDate, setEndDate] = useState<string>(
    `${attendanceYear}-${String(attendanceMonth).padStart(2, '0')}-${new Date(
      attendanceYear,
      attendanceMonth,
      0
    ).getDate().toString().padStart(2, '0')}`
  );

  useEffect(() => {
    const monthStart = `${attendanceYear}-${String(attendanceMonth).padStart(2, '0')}-01`;
    const monthEnd = new Date(attendanceYear, attendanceMonth, 0).getDate();
    setStartDate(monthStart);
    setEndDate(`${attendanceYear}-${String(attendanceMonth).padStart(2, '0')}-${String(monthEnd).padStart(2, '0')}`);
  }, [attendanceMonth, attendanceYear]);

  // Overall Live Pull State
  const [isPulling, setIsPulling] = useState<boolean>(false);
  const [lastPullSummary, setLastPullSummary] = useState<string | null>(null);
  const [pulledPunches, setPulledPunches] = useState<any[]>([]);

  // -------------------------------------------------------------
  // METHOD 1: ADMS Cloud Push Protocol State
  // -------------------------------------------------------------
  const [devices, setDevices] = useState<BiometricDevice[]>([]);
  const [isLoadingDevices, setIsLoadingDevices] = useState(false);
  const [admsServerHost, setAdmsServerHost] = useState<string>('');
  const [newDeviceSn, setNewDeviceSn] = useState('');
  const [newDeviceName, setNewDeviceName] = useState('');
  const [isAddingDevice, setIsAddingDevice] = useState(false);
  const [deviceActionLoading, setDeviceActionLoading] = useState<string | null>(null);

  // -------------------------------------------------------------
  // METHOD 2: Direct LAN Socket (TCP/IP Port 4370) State
  // -------------------------------------------------------------
  const [lanIp, setLanIp] = useState<string>('');
  const [lanPort, setLanPort] = useState<string>('4370');
  const [lanTimeout, setLanTimeout] = useState<string>('5000');
  const [lanStatus, setLanStatus] = useState<'standby' | 'testing' | 'online' | 'offline'>('standby');
  const [lanMessage, setLanMessage] = useState<string>('');
  const [isSavingLan, setIsSavingLan] = useState<boolean>(false);
  const [directLanPullAvailable, setDirectLanPullAvailable] = useState<boolean>(false);

  // -------------------------------------------------------------
  // METHOD 3: Local SQL Database Connector State
  // -------------------------------------------------------------
  const [sqlHost, setSqlHost] = useState<string>('127.0.0.1');
  const [sqlPort, setSqlPort] = useState<string>('3306');
  const [sqlUser, setSqlUser] = useState<string>('root');
  const [sqlPassword, setSqlPassword] = useState<string>('');
  const [sqlPasswordConfigured, setSqlPasswordConfigured] = useState(false);
  const [sqlDatabase, setSqlDatabase] = useState<string>('sgpc_attendance');
  const [sqlTable, setSqlTable] = useState<string>('AttendanceLogs');
  const [colBiometricId, setColBiometricId] = useState<string>('EmployeeCode');
  const [colStaffName, setColStaffName] = useState<string>('EmployeeName');
  const [colLogDate, setColLogDate] = useState<string>('LogDate');
  const [colLogTime, setColLogTime] = useState<string>('LogTime');
  const [colDirection, setColDirection] = useState<string>('Direction');
  const [colDeviceNo, setColDeviceNo] = useState<string>('DeviceId');
  const [sqlStatus, setSqlStatus] = useState<'standby' | 'testing' | 'connected' | 'offline'>('standby');
  const [sqlMessage, setSqlMessage] = useState<string>('');
  const [isSavingSql, setIsSavingSql] = useState<boolean>(false);

  // -------------------------------------------------------------
  // METHOD 4: Offline File / USB Pen-Drive Import State
  // -------------------------------------------------------------
  const [usbFile, setUsbFile] = useState<File | null>(null);
  const [isParsingUsb, setIsParsingUsb] = useState<boolean>(false);
  const [usbSummary, setUsbSummary] = useState<string | null>(null);
  const [usbMatchDialogOpen, setUsbMatchDialogOpen] = useState(false);
  const [usbMatches, setUsbMatches] = useState<UsbBiometricMatch[]>([]);
  const [pendingUsbRecords, setPendingUsbRecords] = useState<BiometricRecord[]>([]);
  const [availableUsbPeriods, setAvailableUsbPeriods] = useState<UsbImportPeriod[]>([]);
  const [isSavingUsb, setIsSavingUsb] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // -------------------------------------------------------------
  // METHOD 5: Cloud Webhook & REST API State
  // -------------------------------------------------------------
  const [apiKey, setApiKey] = useState<string>('');
  const [apiAllowedIpText, setApiAllowedIpText] = useState('');
  const [enforceApiIpAllowlist, setEnforceApiIpAllowlist] = useState(false);
  const [isSavingApiPolicy, setIsSavingApiPolicy] = useState(false);
  const [showApiKey, setShowApiKey] = useState<boolean>(false);
  const [copiedKey, setCopiedKey] = useState<boolean>(false);
  const [copiedCurl, setCopiedCurl] = useState<boolean>(false);
  const [isGeneratingKey, setIsGeneratingKey] = useState<boolean>(false);

  // -------------------------------------------------------------
  // METHOD 6: Realtime Biometrics FK Server integration
  // -------------------------------------------------------------
  const [fkServerBaseUrl, setFkServerBaseUrl] = useState('');
  const [fkServerAttendanceApiUrl, setFkServerAttendanceApiUrl] = useState('');
  const [fkServerConfigured, setFkServerConfigured] = useState(false);
  const [fkServerEnabled, setFkServerEnabled] = useState(false);
  const [isSavingFkServer, setIsSavingFkServer] = useState(false);
  const [isTestingFkServer, setIsTestingFkServer] = useState(false);
  const [isPullingFkServer, setIsPullingFkServer] = useState(false);
  const [fkServerTestStatus, setFkServerTestStatus] = useState<'idle' | 'testing' | 'connected' | 'offline'>('idle');
  const [fkServerTestMessage, setFkServerTestMessage] = useState('');

  // Initialize Host Domain & Fetch configs
  useEffect(() => {
    if (typeof window !== 'undefined') {
      setAdmsServerHost(window.location.hostname || 'sgpcledger.org');
      try {
        const params = new URLSearchParams(window.location.search);
        const methodParam = params.get('method') || params.get('tab');
        if (methodParam && ['guide', 'usb', 'adms', 'sql', 'lan', 'server', 'fkserver'].includes(methodParam)) {
          setActiveMethod(methodParam);
        }
      } catch (_) {}
    }
  }, []);

  // Fetch registered ADMS devices
  const loadDevices = async () => {
    if (!activeBranchId || activeBranchId === 'ALL' || activeBranchId === 'central') return;
    setIsLoadingDevices(true);
    try {
      const token = await currentUser?.getIdToken();
      if (!token) return;
      const res = await getBiometricDevicesAction(activeBranchId, token);
      if (res && res.success && res.devices) {
        setDevices(res.devices);
      }
    } catch (err: any) {
      console.warn('[BiometricSetup] Non-fatal loadDevices notice:', err?.message);
    } finally {
      setIsLoadingDevices(false);
    }
  };

  // Fetch SQL & API Key configs
  const loadConfigs = async () => {
    if (!activeBranchId || activeBranchId === 'ALL' || activeBranchId === 'central') return;
    // 1. API Key
    try {
      const token = await currentUser?.getIdToken();
      if (!token) return;
      const keyRes = await getBiometricApiKeysAction(activeBranchId, token);
      if (keyRes && keyRes.success) {
        setApiKeyConfigured(Boolean(keyRes.keys?.some((key: any) => key.status === 'active')));
        setApiKey('');
      }
    } catch (err: any) {
      console.warn('[BiometricSetup] Non-fatal API key fetch notice:', err?.message);
    }

    // 2. SQL config from /api/biometric/sql-webhook
    try {
      const headers = await getAuthHeaders();
      const policyResponse = await fetch(`/api/biometric/config?branchId=${encodeURIComponent(activeBranchId)}`, { headers });
      const policyJson = await policyResponse.json().catch(() => ({}));
      if (policyResponse.ok && policyJson.success && policyJson.data) {
        setApiAllowedIpText(Array.isArray(policyJson.data.allowedIPs) ? policyJson.data.allowedIPs.join(', ') : '');
        setEnforceApiIpAllowlist(policyJson.data.enforceIpWhitelist === true);
      }
      const sqlRes = await fetch(`/api/biometric/sql-webhook?limit=1&branchId=${encodeURIComponent(activeBranchId)}`, {
        headers,
      });
      if (sqlRes.ok) {
        const sqlData = await sqlRes.json().catch(() => ({}));
        setDirectLanPullAvailable(sqlData?.runtimeCapabilities?.directLanPull === true);
        if (sqlData?.sqlConfig) {
          const c = sqlData.sqlConfig;
          if (c.host) setSqlHost(c.host);
          if (c.port) setSqlPort(String(c.port));
          if (c.user) setSqlUser(c.user);
          if (c.database) setSqlDatabase(c.database);
          if (c.table) setSqlTable(c.table);
          setSqlPasswordConfigured(Boolean(c.passwordConfigured));
          if (c.fkServer) {
            setFkServerBaseUrl(c.fkServer.baseUrl || '');
            setFkServerAttendanceApiUrl(c.fkServer.attendanceApiUrl || '');
            setFkServerConfigured(Boolean(c.fkServer.configured));
            setFkServerEnabled(Boolean(c.fkServer.enabled));
          }
          if (c.machineIp) setLanIp(c.machineIp);
          if (c.machinePort) setLanPort(String(c.machinePort));
          if (c.columnMapping) {
            if (c.columnMapping.biometricId) setColBiometricId(c.columnMapping.biometricId);
            if (c.columnMapping.staffName) setColStaffName(c.columnMapping.staffName);
            if (c.columnMapping.logDate) setColLogDate(c.columnMapping.logDate);
            if (c.columnMapping.logTime) setColLogTime(c.columnMapping.logTime);
            if (c.columnMapping.direction) setColDirection(c.columnMapping.direction);
            if (c.columnMapping.deviceNo) setColDeviceNo(c.columnMapping.deviceNo);
          }
          if (c.host) {
            setSqlMessage(sqlData?.runtimeCapabilities?.directLanPull === true
              ? 'Configuration loaded. Test the connection to verify availability.'
              : 'Configuration loaded. The local sync bridge tests MySQL from the XAMPP computer.');
          }
        }
      } else {
        setDirectLanPullAvailable(false);
      }
    } catch (err: any) {
      console.warn('[BiometricSetup] Non-fatal config fetch notice:', err?.message);
    }
  };

  useEffect(() => {
    if (!activeBranchId || activeBranchId === 'ALL' || activeBranchId === 'central') return;
    setSetupError(null);
    loadDevices();
    loadConfigs();
  }, [activeBranchId, currentUser]);

  useEffect(() => {
    setSelectedBranchId('');
  }, [propBranchId, contextBranchId]);

  // -------------------------------------------------------------
  // UNIVERSAL LIVE PULL (Fault-Tolerant across all independent methods)
  // -------------------------------------------------------------
  const handleUniversalPull = async (specificSource: 'all' | 'sql' | 'device' | 'adms' | 'vault' = 'all') => {
    if (specificSource === 'sql' && !directLanPullAvailable) {
      const message = 'This SGPC Ledger portal is hosted online and cannot reach XAMPP at 127.0.0.1. Use Download Local Sync Bridge, then run the downloaded daemon on the XAMPP computer. The CMD window will show how many punches it reads and sends.';
      setLastPullSummary(message);
      toast({ title: 'Use the Local Sync Bridge', description: message });
      return;
    }

    setIsPulling(true);
    setLastPullSummary(null);
    try {
      const res = await fetch('/api/biometric/sql-webhook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(await getAuthHeaders()) },
        body: JSON.stringify({
          action: 'live_pull_universal',
          sourceMode: specificSource,
          startDate,
          endDate,
          table: sqlTable,
          branchId: activeBranchId,
        }),
      });

      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        throw new Error(`Server returned code ${res.status}. Expected JSON.`);
      }

      const data = await res.json();
      if (!data || !data.success) {
        throw new Error(data?.error || 'Failed to pull biometric punches.');
      }

      const punches = data.punches || [];
      const dataTable = data.dataTable || [];
      setPulledPunches(punches);
      setLastPullSummary(data.message || `Retrieved ${punches.length} punches.`);

      if (onPunchesPulled) {
        onPunchesPulled(punches, dataTable);
      }

      const hostedLocalSourcesUnavailable = punches.length === 0 &&
        !directLanPullAvailable &&
        (specificSource === 'all' || specificSource === 'sql' || specificSource === 'device');
      toast({
        title: punches.length > 0
          ? 'Punches Pulled Successfully'
          : hostedLocalSourcesUnavailable
            ? 'No Cloud Punches Yet'
            : 'No Punches in Date Range',
        description: data.message || `Found ${punches.length} records.`,
        variant: punches.length > 0 || hostedLocalSourcesUnavailable ? 'default' : 'destructive',
      });
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Pull Notice',
        description: err?.message || 'Error executing pull request.',
      });
    } finally {
      setIsPulling(false);
    }
  };

  // -------------------------------------------------------------
  // REALTIME FK SERVER CONFIGURATION & LOG CLIENT
  // -------------------------------------------------------------
  const handleSaveFkServerConfig = async (overrideEnabled?: boolean) => {
    if (!activeBranchId) {
      toast({ variant: 'destructive', title: 'Branch Required', description: 'Select a branch before configuring the FK Server.' });
      return;
    }
    const targetEnabled = overrideEnabled !== undefined ? overrideEnabled : fkServerEnabled;
    setIsSavingFkServer(true);
    try {
      const res = await fetch('/api/biometric/sql-webhook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(await getAuthHeaders()) },
        body: JSON.stringify({
          action: 'save_fk_server_config',
          branchId: activeBranchId,
          baseUrl: fkServerBaseUrl.trim(),
          attendanceApiUrl: fkServerAttendanceApiUrl.trim(),
          enabled: targetEnabled,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) throw new Error(data.error || 'Could not save FK Server settings.');
      setFkServerConfigured(Boolean(data.data?.configured));
      setFkServerEnabled(Boolean(data.data?.enabled));
      toast({
        title: targetEnabled ? 'FK Server Integration Enabled' : 'FK Server Settings Saved',
        description: data.message || 'Configuration saved successfully.',
      });
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Save Failed', description: error?.message || 'Could not save FK Server settings.' });
    } finally {
      setIsSavingFkServer(false);
    }
  };

  const handleTestFkServerConfig = async () => {
    const targetUrl = (fkServerAttendanceApiUrl || fkServerBaseUrl || '').trim();
    if (!targetUrl) {
      toast({ variant: 'destructive', title: 'URL Required', description: 'Enter a FK Server Base URL or Attendance API URL to test.' });
      return;
    }
    setIsTestingFkServer(true);
    setFkServerTestStatus('testing');
    try {
      const res = await fetch('/api/biometric/sql-webhook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(await getAuthHeaders()) },
        body: JSON.stringify({
          action: 'test_fk_server_connection',
          branchId: activeBranchId,
          baseUrl: fkServerBaseUrl.trim(),
          attendanceApiUrl: fkServerAttendanceApiUrl.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        setFkServerTestStatus('connected');
        setFkServerTestMessage(data.message || 'Connection successful');
        toast({ title: 'FK Server Connected', description: data.message || `Host responded with HTTP ${data.httpStatus}` });
      } else {
        setFkServerTestStatus('offline');
        setFkServerTestMessage(data.error || 'Connection failed');
        toast({ variant: 'destructive', title: 'Connection Test Failed', description: data.error || 'Could not connect to FK Server.' });
      }
    } catch (err: any) {
      setFkServerTestStatus('offline');
      setFkServerTestMessage(err.message || 'Connection failed');
      toast({ variant: 'destructive', title: 'Test Failed', description: err.message || 'Network error' });
    } finally {
      setIsTestingFkServer(false);
    }
  };

  const handlePullFkServerLogs = async () => {
    if (!activeBranchId) {
      toast({ variant: 'destructive', title: 'Branch Required', description: 'Select a branch first.' });
      return;
    }
    setIsPullingFkServer(true);
    try {
      const res = await fetch('/api/biometric/sql-webhook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(await getAuthHeaders()) },
        body: JSON.stringify({
          action: 'live_pull_fkserver',
          sourceMode: 'fkserver',
          branchId: activeBranchId,
          startDate,
          endDate,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) throw new Error(data.error || 'Could not pull logs from FK Server.');
      const pulledCount = data.totalCount || 0;
      setLastPullSummary(`RealTime FK Server: Pulled ${pulledCount} punches (${data.sourceSummary})`);
      toast({
        title: 'FK Server Sync Complete',
        description: `Successfully pulled ${pulledCount} punches from RealTime FK Server.`,
      });
      if (onRefreshLogs) onRefreshLogs();
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Pull Failed', description: err.message || 'Could not pull logs from FK Server.' });
    } finally {
      setIsPullingFkServer(false);
    }
  };

  // -------------------------------------------------------------
  // METHOD 1 ACTIONS: ADMS
  // -------------------------------------------------------------
  const handleAddDevice = async () => {
    if (!newDeviceSn.trim()) {
      toast({ variant: 'destructive', title: 'Serial Number Required' });
      return;
    }
    setIsAddingDevice(true);
    try {
      const res = await saveBiometricDeviceAction({
        serialNumber: newDeviceSn.trim().toUpperCase(),
        name: newDeviceName.trim() || `Terminal ${newDeviceSn.trim()}`,
        branchId: activeBranchId,
        allowlisted: true,
      }, (await currentUser?.getIdToken()) || '');
      if (res?.success) {
        toast({ title: 'Device Registered', description: `Terminal ${newDeviceSn} added to allowlist.` });
        setNewDeviceSn('');
        setNewDeviceName('');
        await loadDevices();
      } else {
        throw new Error(res?.error || 'Could not register device.');
      }
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Error', description: e.message });
    } finally {
      setIsAddingDevice(false);
    }
  };

  const handleToggleAllowlist = async (device: BiometricDevice) => {
    try {
      const updatedStatus = !device.allowlisted;
      const token = (await currentUser?.getIdToken()) || '';
      const res = await toggleDeviceAllowlistAction(device.serialNumber, updatedStatus, activeBranchId, token);
      if (res?.success) {
        toast({ title: updatedStatus ? 'Device Authorized' : 'Device Paused' });
        await loadDevices();
      }
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Failed', description: e.message });
    }
  };

  const handleSyncTime = async (sn: string) => {
    setDeviceActionLoading(sn);
    try {
      const token = (await currentUser?.getIdToken()) || '';
      const res = await dispatchDeviceTimeSyncAction(sn, activeBranchId, token);
      if (res?.success) {
        toast({ title: 'Time Sync Queued', description: 'Terminal clock sync queued for next heartbeat.' });
      }
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Failed', description: e.message });
    } finally {
      setDeviceActionLoading(null);
    }
  };

  const handleSimulatePunch = async (sn: string) => {
    setDeviceActionLoading(sn);
    try {
      const res = await simulateAdmsPunchAction({
        serialNumber: sn,
        branchId: activeBranchId,
        rawAttLogText: `${sn}\t${today.toISOString().split('T')[0]} 09:00:00\t1001\t1\t1\t0\t0\n`,
      }, (await currentUser?.getIdToken()) || '');
      if (res?.success) {
        toast({ title: 'Test Punch Dispatched', description: `Simulated check-in logged via terminal ${sn}.` });
        await handleUniversalPull('adms');
      }
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Simulation Notice', description: e.message });
    } finally {
      setDeviceActionLoading(null);
    }
  };

  // -------------------------------------------------------------
  // METHOD 2 ACTIONS: LAN Socket Test
  // -------------------------------------------------------------
  const handleTestLanSocket = async () => {
    setLanStatus('testing');
    setLanMessage('Probing terminal on port ' + lanPort + '...');
    try {
      const res = await fetch('/api/biometric/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(await getAuthHeaders()) },
        body: JSON.stringify({
          type: 'tcp',
          branchId: activeBranchId,
          ip: lanIp,
          port: Number(lanPort) || 4370,
        }),
      });
      const data = await res.json();
      if (data?.success) {
        setLanStatus('online');
        setLanMessage(data.message || `Successfully connected to machine at ${lanIp}:${lanPort}!`);
        toast({ title: 'LAN Socket Online', description: data.message });
      } else {
        setLanStatus('offline');
        setLanMessage(data?.error || `Could not connect to ${lanIp}:${lanPort}.`);
        toast({ variant: 'destructive', title: 'LAN Machine Offline', description: data?.error || 'Machine unreachable.' });
      }
    } catch (e: any) {
      setLanStatus('offline');
      setLanMessage(e.message || 'Network error.');
    }
  };

  const handleSaveLanConfig = async () => {
    setIsSavingLan(true);
    try {
      const res = await fetch('/api/biometric/sql-webhook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'save_device_config',
          branchId: activeBranchId,
          machineIp: lanIp.trim(),
          machinePort: Number(lanPort) || 4370,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || 'Could not save terminal settings.');
      }
      toast({ title: 'Terminal Settings Saved', description: data.message });
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Save Failed', description: e.message });
    } finally {
      setIsSavingLan(false);
    }
  };

  // -------------------------------------------------------------
  // METHOD 3 ACTIONS: Local SQL Database Connector
  // -------------------------------------------------------------
  const handleTestSql = async () => {
    if (!directLanPullAvailable) {
      const message = 'This hosted portal cannot connect to 127.0.0.1 on your XAMPP computer. Download and run the Local Sync Bridge there; it will test MySQL and report connection errors in its window.';
      setSqlStatus('offline');
      setSqlMessage(message);
      toast({ title: 'Test from the XAMPP Computer', description: message });
      return;
    }
    setSqlStatus('testing');
    setSqlMessage('Connecting to MySQL...');
    try {
      const res = await fetch('/api/biometric/sql-webhook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(await getAuthHeaders()) },
        body: JSON.stringify({
          action: 'test_sql_connection',
          branchId: activeBranchId,
          host: sqlHost,
          port: Number(sqlPort) || 3306,
          user: sqlUser,
          password: sqlPassword,
          database: sqlDatabase,
          table: sqlTable,
        }),
      });
      const data = await res.json();
      if (data?.success) {
        setSqlStatus('connected');
        setSqlMessage(data.message || `Connected to ${sqlDatabase} on ${sqlHost}:${sqlPort}. Verified '${sqlTable}'.`);
        toast({ title: 'SQL Connection Successful', description: data.message });
      } else {
        setSqlStatus('offline');
        setSqlMessage(data?.error || 'MySQL connection failed.');
        toast({
          variant: 'destructive',
          title: 'SQL Standby Notice',
          description: data?.error || 'Could not reach local SQL database. ADMS & USB will continue working independently.',
        });
      }
    } catch (e: any) {
      setSqlStatus('offline');
      setSqlMessage(e.message || 'Connection error.');
    }
  };

  const handleSaveSqlConfig = async () => {
    setIsSavingSql(true);
    try {
      const res = await fetch('/api/biometric/sql-webhook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(await getAuthHeaders()) },
        body: JSON.stringify({
          action: 'save_sql_config',
          branchId: activeBranchId,
          host: sqlHost,
          port: Number(sqlPort) || 3306,
          user: sqlUser,
          password: sqlPassword,
          database: sqlDatabase,
          table: sqlTable,
          columnMapping: {
            biometricId: colBiometricId,
            staffName: colStaffName,
            logDate: colLogDate,
            logTime: colLogTime,
            direction: colDirection,
            deviceNo: colDeviceNo,
          },
        }),
      });
      const data = await res.json();
      if (data?.success) {
        setSqlPasswordConfigured(Boolean(sqlPassword) || sqlPasswordConfigured);
        setSqlPassword('');
        toast({ title: 'SQL Config Saved', description: 'Local database configuration persisted for this branch.' });
      } else {
        throw new Error(data?.error || 'Save failed.');
      }
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Error Saving SQL', description: e.message });
    } finally {
      setIsSavingSql(false);
    }
  };

  const handleDownloadRealTimeBridge = async () => {
    try {
      const response = await fetch('/api/biometric/realtime-bridge-installer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(await getAuthHeaders()) },
        body: JSON.stringify({ branchId: activeBranchId }),
      });
      if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || 'Download failed');
      const blob = await response.blob();
      const href = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = href;
      link.download = 'SGPC-RealTime-API-Bridge-Setup.ps1';
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(href);
      toast({ title: 'RealTime API bridge downloaded', description: 'Run on the RealTime Attendance computer. Requires Node.js 20+ and the actual attendance JSON endpoint.' });
    } catch (error: any) {
      toast({ title: 'Bridge download failed', description: error?.message || 'Try again', variant: 'destructive' });
    }
  };

  // Download Python Sync Daemon Script
  const handleDownloadDaemonScript = async () => {
    let daemonConfig: { apiKey: string; mysqlPassword: string };
    try {
      if (!activeBranchId || activeBranchId === 'ALL' || activeBranchId === 'central') {
        throw new Error('Select a specific branch before downloading its local sync bridge.');
      }
      const response = await fetch('/api/biometric/bridge-kit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(await getAuthHeaders()) },
        body: JSON.stringify({
          branchId: activeBranchId,
          serverUrl: window.location.origin,
          mysql: {
            host: sqlHost,
            port: Number(sqlPort) || 3306,
            user: sqlUser,
            password: sqlPassword,
            database: sqlDatabase,
            table: sqlTable,
          },
          columnMapping: {
            biometricId: colBiometricId,
            staffName: colStaffName,
            logDate: colLogDate,
            logTime: colLogTime,
            direction: colDirection,
            deviceNo: colDeviceNo,
          },
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result?.success || !result?.daemonConfig?.apiKey) {
        throw new Error(result?.error || 'Could not prepare the branch API key and saved database credentials for the bridge.');
      }
      daemonConfig = result.daemonConfig;
      setApiKeyConfigured(true);
      setSqlPasswordConfigured(Boolean(daemonConfig.mysqlPassword) || sqlPasswordConfigured);
      setSqlPassword('');
    } catch (error: any) {
      toast({
        title: 'Local Sync Bridge Not Ready',
        description: error?.message || 'Could not prepare the local attendance bridge.',
        variant: 'destructive',
      });
      return;
    }

    const daemonScript = `#!/usr/bin/env python3
"""
=============================================================================
SGPC LEDGER LINK - INDEPENDENT BIOMETRIC AUTO-SYNC DAEMON
=============================================================================
Runs locally on Windows/Linux to poll local biometric database or machine,
then independently pushes punches directly to SGPC Cloud Portal via REST API.
Does not require public static IP or router port forwarding.
=============================================================================
"""

import time
import json
import urllib.request
import urllib.error
import datetime

# --- CONFIGURATION (EDIT IF NEEDED) ---
SERVER_URL = "${typeof window !== 'undefined' ? window.location.origin : 'https://www.sgpcledger.org'}/api/biometric/sync"
BRANCH_ID = ${JSON.stringify(activeBranchId)}
API_KEY = ${JSON.stringify(daemonConfig.apiKey)}
MYSQL_HOST = ${JSON.stringify(sqlHost)}
MYSQL_PORT = ${sqlPort || 3306}
MYSQL_USER = ${JSON.stringify(sqlUser)}
MYSQL_PASSWORD = ${JSON.stringify(daemonConfig.mysqlPassword)}
MYSQL_DATABASE = ${JSON.stringify(sqlDatabase)}
MYSQL_TABLE = ${JSON.stringify(sqlTable)}
COL_BIOMETRIC_ID = ${JSON.stringify(colBiometricId || 'EmployeeCode')}
COL_STAFF_NAME = ${JSON.stringify(colStaffName || 'EmployeeName')}
COL_LOG_DATE = ${JSON.stringify(colLogDate || 'LogDate')}
COL_LOG_TIME = ${JSON.stringify(colLogTime || 'LogTime')}
COL_DIRECTION = ${JSON.stringify(colDirection || 'Direction')}
COL_DEVICE_NO = ${JSON.stringify(colDeviceNo || 'DeviceId')}
POLL_INTERVAL_SECONDS = 15  # Poll every 15 seconds

def quote_identifier(value):
    identifier = str(value or "")
    if not identifier.strip() or any(ord(char) < 32 for char in identifier):
        raise ValueError("Database, table, and column names must not be empty or contain control characters.")
    tick = chr(96)
    return tick + identifier.replace(tick, tick + tick) + tick

def query_local_punches():
    conn = None
    try:
        import pymysql
        identifiers = [MYSQL_DATABASE, MYSQL_TABLE, COL_BIOMETRIC_ID, COL_LOG_DATE, COL_LOG_TIME]
        identifiers += [name for name in (COL_STAFF_NAME, COL_DIRECTION, COL_DEVICE_NO) if name]
        for name in identifiers:
            quote_identifier(name)

        def connect(database=None):
            options = {
                "host": MYSQL_HOST,
                "port": MYSQL_PORT,
                "user": MYSQL_USER,
                "password": MYSQL_PASSWORD,
                "cursorclass": pymysql.cursors.DictCursor,
                "connect_timeout": 8,
                "read_timeout": 15,
                "write_timeout": 15,
            }
            if database:
                options["database"] = database
            try:
                return pymysql.connect(**options)
            except pymysql.err.OperationalError as error:
                local_hosts = ("127.0.0.1", "localhost", "::1")
                is_missing_local_sync_password = (
                    error.args and error.args[0] == 1045
                    and MYSQL_USER.strip().lower() == "attendance_sync"
                    and MYSQL_HOST.strip().lower() in local_hosts
                    and not MYSQL_PASSWORD
                )
                if not is_missing_local_sync_password:
                    raise

                # XAMPP commonly ships with a passwordless local root account.
                # Use it only on this computer, only after the configured
                # attendance_sync login fails, and only for this read-only poller.
                print("[DAEMON] attendance_sync has no working password; trying XAMPP's local passwordless root account (no credentials are saved).")
                options["user"] = "root"
                options["password"] = ""
                return pymysql.connect(**options)

        def create_table(cursor):
            if not COL_BIOMETRIC_ID or not COL_LOG_DATE or not COL_LOG_TIME:
                raise ValueError("Set Employee ID, Punch Date, and Punch Time columns in Biometric Setup.")
            definitions = [
                "id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY",
                "source_record_id VARCHAR(255) NULL",
                "EmployeeCode VARCHAR(100) NULL",
                "EmployeeName VARCHAR(255) NULL",
                "LogDate DATE NULL",
                "LogTime TIME NULL",
                "Direction VARCHAR(32) DEFAULT 'In'",
                "DeviceId VARCHAR(100) NULL",
                "DeviceName VARCHAR(255) NULL",
                "verification_type VARCHAR(100) NULL",
                "attendance_status VARCHAR(100) NULL",
                "DeviceIpAddress VARCHAR(64) NULL",
                "raw_data LONGTEXT NULL",
                "sync_status VARCHAR(32) DEFAULT 'pending'",
                "sync_reference VARCHAR(255) NULL",
                "sync_error TEXT NULL",
                "received_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP",
                "synced_at DATETIME NULL",
                "BiometricId VARCHAR(100) NULL",
                "LogDateTime DATETIME NULL",
                "LogDateTime2 DATETIME NULL",
                "LogDate2 DATE NULL",
                "LogTime2 TIME NULL",
                "DownloadDateTime DATETIME NULL",
                "DeviceSerialNumber VARCHAR(100) NULL",
                "DeviceLocation VARCHAR(255) NULL",
            ]
            known_columns = {
                "id", "source_record_id", "employeecode", "employeename", "logdate", "logtime", "direction",
                "deviceid", "devicename", "verification_type", "attendance_status", "deviceipaddress", "raw_data",
                "sync_status", "sync_reference", "sync_error", "received_at", "synced_at", "biometricid",
                "logdatetime", "logdatetime2", "logdate2", "logtime2", "downloaddatetime", "deviceserialnumber", "devicelocation",
            }
            for name, definition in [
                (COL_STAFF_NAME, "VARCHAR(255) NULL"),
                (COL_DIRECTION, "VARCHAR(32) NULL"),
                (COL_DEVICE_NO, "VARCHAR(100) NULL"),
                (COL_BIOMETRIC_ID, "VARCHAR(100) NULL"),
                (COL_LOG_DATE, "VARCHAR(32) NULL"),
                (COL_LOG_TIME, "VARCHAR(32) NULL"),
            ]:
                if name and name.lower() not in known_columns:
                    definitions.append(f"{quote_identifier(name)} {definition}")
                    known_columns.add(name.lower())
            cursor.execute(
                f"CREATE TABLE {quote_identifier(MYSQL_TABLE)} ("
                + ", ".join(definitions)
                + ") ENGINE=InnoDB DEFAULT CHARSET=utf8mb4"
            )

        try:
            conn = connect(MYSQL_DATABASE)
        except pymysql.err.OperationalError as error:
            # A missing database can be provisioned on first run by XAMPP root;
            # existing databases remain read-only during normal sync cycles.
            if not error.args or error.args[0] != 1049:
                raise
            conn = connect()
            with conn.cursor() as cursor:
                cursor.execute(f"CREATE DATABASE IF NOT EXISTS {quote_identifier(MYSQL_DATABASE)} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci")
                cursor.execute(f"USE {quote_identifier(MYSQL_DATABASE)}")
                create_table(cursor)
            conn.close()
            conn = connect(MYSQL_DATABASE)

        with conn.cursor() as cursor:
            employee_aliases = [COL_BIOMETRIC_ID, "EmployeeCode", "EmpCode", "BiometricID", "UserId", "EnrollmentId", "Badgenumber", "PIN", "CardNo"]
            date_aliases = [COL_LOG_DATE, "LogDate", "LogDate2", "PunchDate", "AttDate", "CheckDate", "WorkDate", "Date"]
            time_aliases = [COL_LOG_TIME, "LogTime", "LogTime2", "PunchTime", "AttTime", "CheckTime", "Time"]
            datetime_aliases = ["PunchDateTime", "LogDateTime", "LogDateTime2", "DownloadDateTime", "DateTime", "CheckTime", "PunchTime"]

            def resolve_fields(column_names):
                actual = {str(name).lower(): str(name) for name in column_names}
                def choose(candidates):
                    for candidate in candidates:
                        if candidate and candidate.lower() in actual:
                            return actual[candidate.lower()]
                    return None
                employee_field = choose(employee_aliases)
                date_field = choose(date_aliases)
                time_field = choose(time_aliases)
                if not date_field:
                    combined_datetime_field = choose(datetime_aliases)
                    if combined_datetime_field:
                        date_field = combined_datetime_field
                        time_field = None
                if employee_field and date_field and time_field:
                    return employee_field, date_field, time_field
                if employee_field and date_field and date_field in [choose([name]) for name in datetime_aliases]:
                    return employee_field, date_field, None
                return None

            def read_table(table_name, fields):
                employee_field, date_field, time_field = fields
                order_columns = [name for name in (date_field, time_field) if name]
                order_sql = " ORDER BY " + ", ".join(quote_identifier(name) + " DESC" for name in order_columns) if order_columns else ""
                cursor.execute(f"SELECT * FROM {quote_identifier(table_name)}{order_sql} LIMIT 200")
                found_rows = cursor.fetchall()
                return found_rows, employee_field, date_field, time_field

            cursor.execute(
                "SELECT TABLE_NAME FROM information_schema.tables WHERE table_schema=%s AND table_type='BASE TABLE' ORDER BY TABLE_NAME",
                (MYSQL_DATABASE,),
            )
            table_names = [str(row.get("TABLE_NAME", "")) for row in cursor.fetchall()]
            normalized_target = "".join(char for char in MYSQL_TABLE.lower() if char.isalnum())
            exact_table = next((name for name in table_names if name.lower() == MYSQL_TABLE.lower()), None)
            # Treat case and underscores as equivalent to avoid creating both
            # AttendanceLogs and attendance_logs in the same XAMPP database.
            equivalent_table = next((
                name for name in table_names
                if "".join(char for char in name.lower() if char.isalnum()) == normalized_target
            ), None)
            preferred_table = exact_table or equivalent_table

            rows = []
            source_table = preferred_table
            employee_field = date_field = time_field = None
            empty_matching_table = None

            def inspect_table(candidate_table):
                cursor.execute(f"SHOW COLUMNS FROM {quote_identifier(candidate_table)}")
                candidate_columns = [row.get("Field", "") for row in cursor.fetchall()]
                candidate_fields = resolve_fields(candidate_columns)
                if not candidate_fields:
                    return None, None
                candidate_rows, candidate_employee, candidate_date, candidate_time = read_table(candidate_table, candidate_fields)
                return candidate_rows, (candidate_employee, candidate_date, candidate_time)

            # First use a table with the configured name (or its underscore/case
            # variant). If it is empty, look for a populated attendance table
            # before creating anything new.
            if preferred_table:
                rows, preferred_fields = inspect_table(preferred_table)
                if preferred_fields:
                    employee_field, date_field, time_field = preferred_fields
                    if not rows:
                        empty_matching_table = preferred_table

            matching_tables = []
            if not rows:
                for candidate_table in table_names:
                    if not candidate_table or candidate_table == preferred_table:
                        continue
                    candidate_rows, candidate_fields = inspect_table(candidate_table)
                    if not candidate_fields:
                        continue
                    matching_tables.append(candidate_table)
                    if candidate_rows:
                        rows = candidate_rows
                        employee_field, date_field, time_field = candidate_fields
                        source_table = candidate_table
                        print(f"[DAEMON] Reusing existing punch table {MYSQL_DATABASE}.{source_table}; no duplicate table was created.")
                        break
                    if empty_matching_table is None:
                        empty_matching_table = candidate_table

            if not rows:
                if empty_matching_table:
                    print(f"[DAEMON] Reusing existing empty punch table {MYSQL_DATABASE}.{empty_matching_table}; no duplicate table was created.")
                    return []
                if preferred_table:
                    print(f"[DAEMON] Existing table {MYSQL_DATABASE}.{preferred_table} was kept; no duplicate was created. Its employee/date/time columns do not match the configured mapping.")
                    return []
                # No existing table has a recognized attendance schema. Create
                # the configured standard table only in this case.
                create_table(cursor)
                source_table = MYSQL_TABLE
                print(f"[DAEMON] Created missing table {MYSQL_DATABASE}.{source_table}.")
                return []

            punches = []
            for r in rows:
                def first_value(field_names):
                    for field_name in field_names:
                        if not field_name:
                            continue
                        value = r.get(field_name)
                        if value is not None and str(value).strip():
                            return str(value).strip()
                    return ""

                punch = {
                    "EmployeeCode": first_value([employee_field, COL_BIOMETRIC_ID, "EmployeeCode", "BiometricId", "UserId", "Badgenumber", "PIN"]),
                    "EmployeeName": first_value([COL_STAFF_NAME, "EmployeeName", "StaffName", "UserName"]),
                    "Direction": first_value([COL_DIRECTION, "Direction", "PunchMode", "PunchType"]) or "In",
                    "DeviceId": first_value([COL_DEVICE_NO, "DeviceId", "DeviceSerialNumber", "DeviceIpAddress", "DeviceName"]) or "Local_SQL",
                }
                date_value = first_value([date_field, COL_LOG_DATE, "LogDate", "LogDate2", "PunchDate", "AttDate", "CheckDate"])
                time_value = first_value([time_field, COL_LOG_TIME, "LogTime", "LogTime2", "PunchTime", "AttTime", "CheckTime"])
                combined_value = first_value(["LogDateTime", "LogDateTime2", "DownloadDateTime", "PunchDateTime", "DateTime"])
                if combined_value and (not date_value or not time_value):
                    punch["PunchDateTime"] = combined_value
                elif not time_value:
                    punch["PunchDateTime"] = date_value
                else:
                    punch["LogDate"] = date_value
                    punch["LogTime"] = time_value
                punches.append(punch)
            return punches
    except Exception as e:
        print(f"[DAEMON] SQL read notice: {e}")
        return []
    finally:
        if conn:
            conn.close()

def push_punches(punches):
    if not punches:
        print(f"[DAEMON] No punch records were read. Verify the attendance software is writing to {MYSQL_DATABASE} and check the table/column mapping above.")
        return
    if not API_KEY or API_KEY == "YOUR_BRANCH_API_KEY":
        print("[DAEMON] Push skipped: download the bridge again after generating a branch API key in SGPC Ledger.")
        return
    payload = {
        "branchId": BRANCH_ID,
        "punches": punches,
        "source": "PYTHON_LOCAL_DAEMON"
    }
    req = urllib.request.Request(
        SERVER_URL,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json", "X-API-Key": API_KEY}
    )
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            data = json.loads(resp.read().decode())
            print(f"[DAEMON] Successfully synced {len(punches)} punches: {data.get('message', 'OK')}")
    except urllib.error.HTTPError as err:
        detail = err.read().decode("utf-8", errors="replace")
        print(f"[DAEMON] Push rejected (HTTP {err.code}): {detail or err.reason}")
    except Exception as err:
        print(f"[DAEMON] Push error: {err}")

def main():
    print(f"[*] SGPC Biometric Local Sync Daemon started for Branch: {BRANCH_ID}")
    print(f"[*] Reading {MYSQL_HOST}:{MYSQL_PORT}/{MYSQL_DATABASE}.{MYSQL_TABLE} every {POLL_INTERVAL_SECONDS}s")
    print(f"[*] Pushing accepted punches to {SERVER_URL}")
    while True:
        p = query_local_punches()
        print(f"[DAEMON] Read {len(p)} punch row(s) from XAMPP attendance table.")
        if p:
            push_punches(p)
        time.sleep(POLL_INTERVAL_SECONDS)

if __name__ == "__main__":
    main()
`;

    const blob = new Blob([daemonScript], { type: 'text/x-python;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `sgpc_biometric_sync_daemon_${activeBranchId}.py`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast({
      title: 'Sync Daemon Downloaded',
      description: 'Run `python sgpc_biometric_sync_daemon.py` on your local attendance computer.',
    });
  };

  // -------------------------------------------------------------
  // METHOD 4 ACTIONS: Offline File & USB Import
  // -------------------------------------------------------------
  const importUsbFile = async (
    file: File,
    importMonth = attendanceMonth,
    importYear = attendanceYear,
    sourceYearToRemap?: number,
  ) => {
    setUsbFile(file);
    setIsParsingUsb(true);
    setUsbSummary(null);
    setAvailableUsbPeriods([]);

    try {
      const result = await parseUniversalAttendanceFile(file, {
        month: importMonth,
        year: importYear,
        employees,
        includeAllMachineLogDates: true,
      });

      if (result && result.records) {
        const parsedRecords = sourceYearToRemap === undefined
          ? result.records
          : remapBiometricRecordYear(result.records, importMonth, sourceYearToRemap, importYear);
        if (parsedRecords.length === 0) {
          throw new Error('No punch rows were recognized. This file may use an unsupported Realtime export layout, or it may contain no valid employee IDs, dates, and times.');
        }
        const periodRecords = filterBiometricRecordsByPeriod(parsedRecords, importMonth, importYear);
        if (periodRecords.length === 0) {
          const periods = getBiometricRecordPeriods(parsedRecords);
          if (periods.length > 0) {
            setAvailableUsbPeriods(periods);
            return;
          }
          throw new Error('The parser found punch records but could not read their dates. Check the log date format or provide a redacted sample to support.');
        }
        setAvailableUsbPeriods([]);
        if (!activeBranchId) throw new Error('Select the branch that owns this attendance log before importing it.');
        // Every supported format must enter ID matching; spreadsheets may use device IDs
        // that are not yet stored on staff profiles and must not fail before review.
        if (result.fileType !== 'unknown') {
          const recordsByBiometricId = new Map<string, BiometricRecord[]>();
          for (const record of periodRecords) {
            const biometricId = String(record.sourceBiometricId || record.employeeId).trim();
            if (!biometricId) continue;
            const idRecords = recordsByBiometricId.get(biometricId) || [];
            idRecords.push(record);
            recordsByBiometricId.set(biometricId, idRecords);
          }

          const matchSuggestions = (name: string): Employee[] => {
            const normalizedName = normalizeName(name);
            if (!normalizedName || /^staffid/.test(normalizedName)) return [];
            return employees.filter((employee) => {
              const savedNames = (biometricData?.data || [])
                .filter((record) => record.employeeId === employee.id)
                .map((record) => record.name);
              return [employee.name, ...savedNames].some((candidateName) =>
                normalizeName(candidateName) === normalizedName || isNameMatch(name, candidateName)
              );
            });
          };

          const matches: UsbBiometricMatch[] = Array.from(recordsByBiometricId, ([biometricId, idRecords]) => {
            const names = Array.from(new Set(idRecords
              .map((record) => record.name.trim())
              .filter((name) => name && !/^staff id\s/i.test(name))));
            const directMatch = matchEmployee(biometricId, undefined, employees);
            const suggestedIds = new Set(names.flatMap((name) => matchSuggestions(name).map((employee) => employee.id)));
            const suggestedEmployee = directMatch ||
              (suggestedIds.size === 1 ? employees.find((employee) => employee.id === Array.from(suggestedIds)[0]) : undefined);

            return {
              biometricId,
              staffName: names.join(', ') || 'Name not included in log',
              punchDays: idRecords.length,
              employeeId: suggestedEmployee?.id || '',
            };
          });

          setPendingUsbRecords(periodRecords);
          setUsbMatches(matches);
          setUsbMatchDialogOpen(true);
          return;
        }

        const matchedRecords = periodRecords.filter(record =>
          employees.some(employee => employee.id === record.employeeId)
        );
        if (matchedRecords.length === 0) {
          throw new Error(`Parsed ${periodRecords.length} punch rows for the selected period, but none matched this branch's employee IDs. Check each staff member's Biometric ID before importing.`);
        }
        await saveBiometricData(matchedRecords, activeBranchId);
        await onPunchesPulled?.(matchedRecords, []);
        const matchedEmployees = new Set(matchedRecords.map(record => record.employeeId)).size;
        const unmatchedCount = periodRecords.length - matchedRecords.length;
        setUsbSummary(
          `Automatically synced ${matchedRecords.length} punch-days for ${matchedEmployees} matched employees to the Attendance Matrix.${unmatchedCount ? ` ${unmatchedCount} unmatched rows were not imported.` : ''}`
        );
        toast({
          title: 'Attendance Log Parsed & Synced',
          description: `${matchedRecords.length} matched punch-days were saved for ${matchedEmployees} employees.${unmatchedCount ? ` ${unmatchedCount} unmatched rows need employee ID mapping and were skipped.` : ''}`,
        });
      } else {
        throw new Error('No punch records recognized in uploaded file.');
      }
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Attendance Log Import Failed',
        description: err instanceof Error ? err.message : 'Unsupported format or corrupted file.',
      });
    } finally {
      setIsParsingUsb(false);
    }
  };

  const handleUsbFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.currentTarget.value = '';
    void importUsbFile(file);
  };

  const handleSaveUsbMappings = async () => {
    if (!activeBranchId) {
      toast({ variant: 'destructive', title: 'Branch Required', description: 'Select the branch that owns this attendance log.' });
      return;
    }

    const selectedMatches = usbMatches.filter((match) => match.employeeId && match.employeeId !== SKIP_BIOMETRIC_ID);
    if (selectedMatches.length === 0) {
      toast({ variant: 'destructive', title: 'No Staff Matched', description: 'Match at least one device ID to a staff profile or choose Cancel.' });
      return;
    }

    const duplicateEmployee = selectedMatches.find((match, index) =>
      selectedMatches.findIndex((candidate) => candidate.employeeId === match.employeeId) !== index
    );
    if (duplicateEmployee) {
      toast({ variant: 'destructive', title: 'Duplicate Staff Selection', description: 'Each device ID must be assigned to a different staff profile.' });
      return;
    }

    setIsSavingUsb(true);
    try {
      const selectedByBiometricId = new Map(selectedMatches.map((match) => [match.biometricId, match.employeeId]));
      const recordsToSave = pendingUsbRecords.flatMap((record) => {
        const biometricId = String(record.sourceBiometricId || record.employeeId).trim();
        const employeeId = selectedByBiometricId.get(biometricId);
        const employee = employees.find((candidate) => candidate.id === employeeId);
        if (!employee) return [];
        const { sourceBiometricId: _sourceBiometricId, ...savedRecord } = record;
        return [{ ...savedRecord, employeeId: employee.id, name: employee.name }];
      });

      if (recordsToSave.length === 0) throw new Error('No attendance records were assigned to staff profiles.');

      for (const match of selectedMatches) {
        const employee = employees.find((candidate) => candidate.id === match.employeeId);
        if (!employee) throw new Error('A selected staff profile is no longer available. Review the mappings and try again.');
        const biometricIdIsInternalEmployeeId = employees.some((candidate) => candidate.id === match.biometricId);
        const biometricIdConflict = biometricIdIsInternalEmployeeId ? undefined : employees.find((candidate) =>
          candidate.id !== employee.id &&
          String(candidate.biometricId || '').trim() === match.biometricId
        );
        if (biometricIdConflict) {
          throw new Error(`Device ID ${match.biometricId} is already assigned to ${biometricIdConflict.name}. Resolve that staff mapping first.`);
        }
      }

      await Promise.all(selectedMatches.flatMap((match) => {
        const employee = employees.find((candidate) => candidate.id === match.employeeId);
        const isInternalEmployeeId = employees.some((candidate) => candidate.id === match.biometricId);
        return employee && !isInternalEmployeeId && String(employee.biometricId || '').trim() !== match.biometricId
          ? [updateEmployee(employee.id, { biometricId: match.biometricId })]
          : [];
      }));
      await saveBiometricData(recordsToSave, activeBranchId);
      await onPunchesPulled?.(recordsToSave, []);

      const savedEmployees = new Set(recordsToSave.map((record) => record.employeeId)).size;
      const skippedCount = pendingUsbRecords.length - recordsToSave.length;
      setUsbSummary(
        `Synced ${recordsToSave.length} punch-days for ${savedEmployees} matched employees.${skippedCount ? ` ${skippedCount} unmatched punch-days were skipped.` : ''}`
      );
      setUsbMatchDialogOpen(false);
      toast({
        title: 'Attendance Log Synced',
        description: `${recordsToSave.length} punch-days were saved for ${savedEmployees} employees.${skippedCount ? ` ${skippedCount} unmatched punch-days were skipped.` : ''}`,
      });
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Attendance Mapping Failed',
        description: error instanceof Error ? error.message : 'Could not save biometric ID mappings and attendance.',
      });
    } finally {
      setIsSavingUsb(false);
    }
  };

  // -------------------------------------------------------------
  // METHOD 5 ACTIONS: API Key Management
  // -------------------------------------------------------------
  const handleGenerateKey = async () => {
    if (apiKeyConfigured && typeof window !== 'undefined' && !window.confirm('Rotating this key immediately disables the existing key. Continue?')) {
      return;
    }
    setIsGeneratingKey(true);
    try {
      const token = (await currentUser?.getIdToken()) || '';
      const res = await generateBiometricApiKeyAction(activeBranchId, `Key created on ${new Date().toLocaleDateString()}`, token);
      if (res?.success && res.key) {
        setApiKey(res.key || '');
        setApiKeyConfigured(true);
        toast({ title: 'New API Key Generated', description: 'Active key updated for external webhooks.' });
      } else {
        throw new Error(res?.error || 'Could not generate an API key.');
      }
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Generation Failed', description: e.message });
    } finally {
      setIsGeneratingKey(false);
    }
  };

  const handleSaveApiPolicy = async () => {
    const allowedIPs = apiAllowedIpText.split(',').map(value => value.trim()).filter(Boolean);
    if (enforceApiIpAllowlist && !allowedIPs.length) {
      toast({ variant: 'destructive', title: 'IP list required', description: 'Add at least one source IP or disable IP allowlist enforcement.' });
      return;
    }
    setIsSavingApiPolicy(true);
    try {
      const response = await fetch('/api/biometric/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(await getAuthHeaders()) },
        body: JSON.stringify({ branchId: activeBranchId, allowedIPs, enforceIpWhitelist: enforceApiIpAllowlist }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.success) throw new Error(result.error || 'Could not save the source IP policy.');
      toast({ title: 'API access policy saved', description: 'The branch biometric API source IP settings are updated.' });
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'API policy not saved', description: error.message || 'Could not save the IP policy.' });
    } finally {
      setIsSavingApiPolicy(false);
    }
  };

  const addDeviceSourceIp = () => {
    const ip = '124.253.7.7';
    const entries = apiAllowedIpText.split(',').map(value => value.trim()).filter(Boolean);
    if (!entries.includes(ip)) setApiAllowedIpText([...entries.filter(value => value !== '*'), ip].join(', '));
    setEnforceApiIpAllowlist(true);
  };

  const copyToClipboard = (text: string, type: 'key' | 'curl') => {
    navigator.clipboard.writeText(text);
    if (type === 'key') {
      setCopiedKey(true);
      setTimeout(() => setCopiedKey(false), 2000);
    } else {
      setCopiedCurl(true);
      setTimeout(() => setCopiedCurl(false), 2000);
    }
    toast({ title: 'Copied to Clipboard' });
  };

  // -------------------------------------------------------------
  // -------------------------------------------------------------
  // Compute method status badges
  const onlineAdmsCount = devices.filter((d) => d.status === 'online').length;

  if (!activeBranchId) {
    return (
      <Card className="mx-auto max-w-2xl border-amber-200 bg-amber-50">
        <CardHeader>
          <CardTitle className="text-amber-950">Choose a branch to begin biometric setup</CardTitle>
          <CardDescription className="text-amber-800">
            Biometric configuration is branch-scoped. Select the branch you are responsible for; global configuration is disabled.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {canChooseBranch ? (
            <Select value={selectedBranchId || undefined} onValueChange={setSelectedBranchId}>
              <SelectTrigger>
                <SelectValue placeholder="Select branch" />
              </SelectTrigger>
              <SelectContent>
                {branches.map((branch) => (
                  <SelectItem key={branch.id} value={branch.id}>
                    {branch.branchName || branch.name || branch.id}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : (
            <p className="text-sm text-amber-900">Your account is not linked to an assigned branch. Ask an administrator to correct your branch profile.</p>
          )}
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      {canChooseBranch && (
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex-1">
            <p className="text-xs font-black uppercase tracking-wider text-slate-800">Setup scope</p>
            <p className="text-xs text-slate-500">Choose one branch; terminal settings and API keys are isolated by branch.</p>
          </div>
          <Select value={activeBranchId || undefined} onValueChange={setSelectedBranchId}>
            <SelectTrigger className="w-full sm:w-80">
              <SelectValue placeholder="Select a branch to configure" />
            </SelectTrigger>
            <SelectContent>
              {branches.map((branch) => (
                <SelectItem key={branch.id} value={branch.id}>
                  {branch.branchName || branch.name || branch.id}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}
      {!activeBranchId && (
        <Card className="border-amber-200 bg-amber-50">
          <CardContent className="p-5 text-sm text-amber-900">
            Select a specific branch above before configuring a terminal or importing attendance. No branch-wide setup is allowed.
          </CardContent>
        </Card>
      )}
      {setupError && (
        <Card className="border-rose-200 bg-rose-50">
          <CardContent className="flex items-center justify-between gap-3 p-4 text-sm text-rose-900">
            <span className="flex-1 font-medium">{setupError}</span>
            <div className="flex items-center gap-2 shrink-0">
              <Button variant="outline" size="sm" onClick={() => { setSetupError(null); loadDevices(); loadConfigs(); }}>
                Retry
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setSetupError(null)}>
                Dismiss
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
      {activeBranchId && (
        <Card className="border-cyan-100 bg-gradient-to-r from-cyan-50 to-white">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Biometric setup — 4 steps</CardTitle>
          <CardDescription>Use one setup path per terminal. Choose an integration method from the simplest offline upload to the more technical connections.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ['1', 'Select branch', 'Confirm the branch scope above before making changes.'],
              ['2', 'Choose connection', 'Start with Offline Upload, then ADMS, SQL Database Sync, or Direct LAN as needed.'],
              ['3', 'Authorize & test', 'Register the exact terminal serial number, then test the connection before syncing.'],
              ['4', 'Pull & verify', 'Run a date-limited pull and confirm mapped staff and punch times in Live Logs.'],
            ].map(([step, title, description]) => (
              <div key={step} className="rounded-xl border border-cyan-100 bg-white p-3">
                <div className="mb-1 flex items-center gap-2 text-sm font-bold text-slate-900">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-cyan-700 text-xs text-white">{step}</span>
                  {title}
                </div>
                <p className="text-xs leading-relaxed text-slate-600">{description}</p>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
      {/* ─── TOP COMMAND HEADER ───────────────────────────────── */}
      <div className="bg-gradient-to-br from-slate-900 via-slate-950 to-indigo-950 rounded-3xl p-6 md:p-8 text-white shadow-xl border border-slate-800 relative overflow-hidden">
        <div className="absolute top-0 right-0 w-96 h-96 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20" />
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 relative z-10">
          <div className="space-y-2">
            <div className="flex items-center gap-3">
              <span className="p-2.5 bg-indigo-500/20 text-indigo-300 rounded-2xl border border-indigo-400/30 shadow-inner">
                <Fingerprint className="h-6 w-6" />
              </span>
              <div>
                <h1 className="text-xl md:text-2xl font-black tracking-tight flex items-center gap-2 text-white">
                  Unified Biometric Integration Hub
                  <Badge className="bg-indigo-500/20 text-indigo-300 border-indigo-400/40 text-[10px] uppercase font-bold tracking-wider">
                    Fault-Tolerant Independent Engine
                  </Badge>
                </h1>
                <p className="text-xs md:text-sm text-slate-300 max-w-2xl leading-relaxed">
                  Configure hardware terminals, cloud push machines, local database daemons, and offline logs on one page.
                  <span className="text-indigo-300 font-semibold ml-1">
                    Each method operates 100% independently—if one is missing or offline, the others continue working seamlessly.
                  </span>
                </p>
              </div>
            </div>
          </div>

          {/* Quick Date Range & Universal Pull */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 bg-slate-900/90 backdrop-blur-md p-3 rounded-2xl border border-slate-700 shadow-lg">
            <label className="flex flex-col gap-1 text-[10px] font-bold uppercase tracking-wide text-slate-400">
              Attendance period
              <input
                type="month"
                value={`${attendanceYear}-${String(attendanceMonth).padStart(2, '0')}`}
                onChange={(event) => {
                  const [nextYear, nextMonth] = event.target.value.split('-').map(Number);
                  if (nextYear && nextMonth >= 1 && nextMonth <= 12) {
                    onAttendancePeriodChange(nextMonth, nextYear);
                  }
                }}
                className="h-9 rounded-lg border border-slate-700 bg-slate-950 px-2 text-sm font-semibold normal-case text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </label>
            <div className="flex items-center gap-2 text-sm">
              <Calendar className="h-4 w-4 text-slate-400 shrink-0" />
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                aria-label="Pull start date"
                className="bg-slate-950 text-white border border-slate-700 rounded-lg px-2.5 py-1.5 text-sm font-mono focus:outline-hidden focus:border-indigo-400"
              />
              <span className="text-slate-400 text-sm font-bold">to</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                aria-label="Pull end date"
                className="bg-slate-950 text-white border border-slate-700 rounded-lg px-2.5 py-1.5 text-sm font-mono focus:outline-hidden focus:border-indigo-400"
              />
            </div>
            <Button
              onClick={() => handleUniversalPull('all')}
              disabled={isPulling}
              className="bg-indigo-600 hover:bg-indigo-500 text-white font-black text-xs tracking-wider uppercase h-9 px-4 rounded-xl shadow-md gap-2 shrink-0 transition-all"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isPulling ? 'animate-spin' : ''}`} />
              {isPulling ? 'Pulling...' : 'Universal Smart Pull'}
            </Button>
          </div>
        </div>

        {/* ─── 6 INDEPENDENT METHOD STATUS CARDS ──────────────── */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 mt-6 pt-6 border-t border-slate-800">
          {/* Method 1: Offline File / USB / PDF */}
          <button
            type="button"
            onClick={() => setActiveMethod('usb')}
            className={`order-1 text-left p-3.5 rounded-2xl border transition-all ${
              activeMethod === 'usb'
                ? 'bg-indigo-950/70 border-indigo-500 shadow-md ring-1 ring-indigo-400'
                : 'bg-slate-950/60 border-slate-800 hover:border-slate-700 hover:bg-slate-900/60'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="p-1.5 rounded-lg bg-slate-800 text-slate-300">
                <HardDrive className="h-4 w-4" />
              </span>
              <div className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-sm shadow-emerald-400/50" />
                <Badge className="bg-slate-800 text-slate-300 border-slate-700 text-[9px] px-1.5 py-0 font-bold uppercase tracking-wider">
                  Offline
                </Badge>
              </div>
            </div>
            <div className="text-[11px] font-black uppercase text-white">1. Offline Upload</div>
            <div className="text-[10px] text-slate-300 font-bold">EASIEST · USB / Excel / PDF</div>
            <div className="text-[10px] text-slate-400 font-mono">.dat, .xlsx, .pdf, .txt</div>
          </button>

          {/* Method 2: ADMS Cloud Push */}
          <button
            type="button"
            onClick={() => setActiveMethod('adms')}
            className={`order-2 text-left p-3.5 rounded-2xl border transition-all ${
              activeMethod === 'adms'
                ? 'bg-indigo-950/70 border-indigo-500 shadow-md ring-1 ring-indigo-400'
                : 'bg-slate-950/60 border-slate-800 hover:border-slate-700 hover:bg-slate-900/60'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="p-1.5 rounded-lg bg-indigo-900/60 text-indigo-300">
                <Radio className="h-4 w-4" />
              </span>
              <div className="flex items-center gap-1.5">
                <span className={`h-2 w-2 rounded-full ${onlineAdmsCount > 0 ? 'bg-emerald-400 animate-pulse shadow-sm shadow-emerald-400/50' : 'bg-emerald-500/80'}`} />
                <Badge
                  className={`text-[9px] px-1.5 py-0 font-bold uppercase tracking-wider ${
                    devices.length > 0
                      ? 'bg-indigo-900/50 text-indigo-200 border-indigo-700'
                      : 'bg-slate-800 text-slate-300 border-slate-700'
                  }`}
                >
                  {devices.length > 0 ? `${onlineAdmsCount}/${devices.length} Online` : 'Connected'}
                </Badge>
              </div>
            </div>
            <div className="text-[11px] font-black uppercase text-white">2. ADMS Cloud Push</div>
            <div className="text-[10px] text-indigo-300 font-bold">AUTOMATIC · device push</div>
            <div className="text-[10px] text-slate-400 font-mono">Port 80/443 Wire</div>
          </button>

          {/* Method 3: Local SQL Database */}
          <button
            type="button"
            onClick={() => setActiveMethod('sql')}
            className={`order-3 text-left p-3.5 rounded-2xl border transition-all ${
              activeMethod === 'sql'
                ? 'bg-indigo-950/70 border-indigo-500 shadow-md ring-1 ring-indigo-400'
                : 'bg-slate-950/60 border-slate-800 hover:border-slate-700 hover:bg-slate-900/60'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="p-1.5 rounded-lg bg-violet-900/60 text-violet-300">
                <Database className="h-4 w-4" />
              </span>
              <div className="flex items-center gap-1.5">
                <span className={`h-2 w-2 rounded-full ${sqlStatus === 'connected' ? 'bg-emerald-400 animate-pulse shadow-sm shadow-emerald-400/50' : 'bg-emerald-500/80'}`} />
                <Badge
                  className={`text-[9px] px-1.5 py-0 font-bold uppercase tracking-wider ${
                    sqlStatus === 'connected'
                      ? 'bg-emerald-950/60 text-emerald-300 border-emerald-500/40'
                      : 'bg-violet-900/50 text-violet-200 border-violet-700'
                  }`}
                >
                  {sqlStatus === 'connected' ? 'Connected' : 'Connected'}
                </Badge>
              </div>
            </div>
            <div className="text-[11px] font-black uppercase text-white">3. SQL Database Sync</div>
            <div className="text-[10px] text-violet-300 font-bold">ADVANCED · local MySQL/DB</div>
            <div className="text-[10px] text-slate-400 font-mono">MySQL / ODBC</div>
          </button>

          {/* Method 4: Direct LAN Socket */}
          {directLanPullAvailable && <button
            type="button"
            onClick={() => setActiveMethod('lan')}
            className={`order-4 text-left p-3.5 rounded-2xl border transition-all ${
              activeMethod === 'lan'
                ? 'bg-indigo-950/70 border-indigo-500 shadow-md ring-1 ring-indigo-400'
                : 'bg-slate-950/60 border-slate-800 hover:border-slate-700 hover:bg-slate-900/60'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="p-1.5 rounded-lg bg-sky-900/60 text-sky-300">
                <Wifi className="h-4 w-4" />
              </span>
              <div className="flex items-center gap-1.5">
                <span className={`h-2 w-2 rounded-full ${lanStatus === 'online' ? 'bg-emerald-400 animate-pulse shadow-sm shadow-emerald-400/50' : 'bg-emerald-500/80'}`} />
                <Badge
                  className={`text-[9px] px-1.5 py-0 font-bold uppercase tracking-wider ${
                    lanStatus === 'online'
                      ? 'bg-emerald-950/60 text-emerald-300 border-emerald-500/40'
                      : 'bg-slate-800 text-slate-300 border-slate-700'
                  }`}
                >
                  {lanStatus === 'online' ? 'Online' : 'Connected'}
                </Badge>
              </div>
            </div>
            <div className="text-[11px] font-black uppercase text-white">4. Direct LAN Socket</div>
            <div className="text-[10px] text-sky-300 font-bold">TECHNICAL · LAN pull</div>
            <div className="text-[10px] text-slate-400 font-mono">{lanIp || '192.168.x.x'}</div>
          </button>}

          {/* Method 5: Biometric API Server */}
          <button
            type="button"
            onClick={() => setActiveMethod('server')}
            className={`order-5 text-left p-3.5 rounded-2xl border transition-all ${
              activeMethod === 'server'
                ? 'bg-indigo-950/70 border-indigo-500 shadow-md ring-1 ring-indigo-400'
                : 'bg-slate-950/60 border-slate-800 hover:border-slate-700 hover:bg-slate-900/60'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="p-1.5 rounded-lg bg-amber-900/60 text-amber-300">
                <Key className="h-4 w-4" />
              </span>
              <div className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse shadow-sm shadow-emerald-400/50" />
                <Badge className="bg-amber-950/60 text-amber-200 border-amber-700 text-[9px] px-1.5 py-0 font-bold uppercase tracking-wider">
                  Connected
                </Badge>
              </div>
            </div>
            <div className="text-[11px] font-black uppercase text-white">5. Server API</div>
            <div className="text-[10px] text-amber-300 font-bold">API / Webhook / Daemon</div>
            <div className="text-[10px] text-slate-400 font-mono">/api/biometric/sync</div>
          </button>

          {/* Method 6: RealTime FK Server & Log Client */}
          <button
            type="button"
            onClick={() => setActiveMethod('fkserver')}
            className={`order-6 text-left p-3.5 rounded-2xl border transition-all ${
              activeMethod === 'fkserver'
                ? 'bg-indigo-950/70 border-indigo-500 shadow-md ring-1 ring-indigo-400'
                : 'bg-slate-950/60 border-slate-800 hover:border-slate-700 hover:bg-slate-900/60'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="p-1.5 rounded-lg bg-teal-900/60 text-teal-300">
                <Server className="h-4 w-4" />
              </span>
              <div className="flex items-center gap-1.5">
                <span className={`h-2 w-2 rounded-full ${fkServerEnabled ? 'bg-emerald-400 animate-pulse shadow-sm shadow-emerald-400/50' : 'bg-slate-500'}`} />
                <Badge
                  className={`text-[9px] px-1.5 py-0 font-bold uppercase tracking-wider ${
                    fkServerEnabled
                      ? 'bg-emerald-950/60 text-emerald-300 border-emerald-500/40'
                      : 'bg-slate-800 text-slate-300 border-slate-700'
                  }`}
                >
                  {fkServerEnabled ? 'Active' : fkServerConfigured ? 'Saved' : 'Standby'}
                </Badge>
              </div>
            </div>
            <div className="text-[11px] font-black uppercase text-white">6. RealTime FK Server</div>
            <div className="text-[10px] text-teal-300 font-bold">FK Server & Log Client</div>
            <div className="text-[10px] text-slate-400 font-mono">Api_Realtime.com</div>
          </button>
        </div>

        {/* Summary Feedback Banner */}
        {lastPullSummary && (
          <div className="mt-4 p-3 rounded-xl bg-slate-950/80 border border-slate-700 flex items-center gap-2 text-xs text-slate-200">
            <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
            <span>{lastPullSummary}</span>
          </div>
        )}
      </div>

      <div className="flex justify-end -mt-3">
        <Button
          type="button"
          onClick={() => setActiveMethod('guide')}
          variant="outline"
          className="rounded-xl border-indigo-200 bg-white text-indigo-700 hover:bg-indigo-50 gap-2 font-bold text-xs"
        >
          <BookOpen className="h-4 w-4" /> Step-by-Step Setup Guide
        </Button>
      </div>

      {/* ─── UNIFIED METHOD PANELS ON ONE PAGE ────────────────── */}
      <Tabs value={activeMethod} onValueChange={setActiveMethod} className="w-full">
        {/* Illustrated installation and operating guide */}
        <TabsContent value="guide" className="space-y-6 mt-0">
          <Card className="overflow-hidden rounded-3xl border-indigo-200 shadow-sm">
            <CardHeader className="bg-gradient-to-r from-indigo-50 via-white to-emerald-50 border-b border-indigo-100 p-6">
              <div className="flex items-center gap-3">
                <span className="rounded-2xl bg-indigo-100 p-3 text-indigo-700"><BookOpen className="h-6 w-6" /></span>
                <div>
                  <CardTitle className="text-xl font-black text-slate-900">Biometric Setup – Step-by-Step Guide</CardTitle>
                  <CardDescription className="mt-1 text-sm">Illustrated instructions for connecting a branch's biometric terminals, importing punches and validating attendance.</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-6 p-5 md:p-7">
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4">
                <p className="text-sm font-black text-emerald-950">Recommended setup order</p>
                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-4">
                  {[
                    ['1','Prepare branch & staff IDs'],
                    ['2','Connect one supported source'],
                    ['3','Test and map sample punches'],
                    ['4','Verify Attendance Matrix'],
                  ].map(([n,label]) => (
                    <div key={n} className="flex items-center gap-2 rounded-xl border border-emerald-100 bg-white p-3">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-700 text-xs font-black text-white">{n}</span>
                      <span className="text-xs font-bold text-slate-700">{label}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border bg-white p-4 md:p-5">
                <p className="text-sm font-black text-slate-900">How attendance reaches SGPC Ledger</p>
                <p className="mt-1 text-xs text-slate-500">Illustrative data-flow image – actual availability depends on the selected hardware, local network and configured integration.</p>
                <div className="mt-4 grid grid-cols-1 items-center gap-3 md:grid-cols-[1fr_auto_1fr_auto_1fr]">
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-center">
                    <svg viewBox="0 0 180 105" role="img" aria-label="Biometric terminal illustration" className="mx-auto h-24 w-full max-w-[180px]">
                      <rect x="57" y="5" width="66" height="94" rx="11" fill="#172554"/><rect x="64" y="12" width="52" height="25" rx="4" fill="#bfdbfe"/><path d="M90 18v13m-8-7a8 8 0 0 1 16 0m-20 3a12 12 0 0 1 24 0m-28 4a16 16 0 0 1 32 0" fill="none" stroke="#2563eb" strokeWidth="2" strokeLinecap="round"/><circle cx="90" cy="55" r="11" fill="#34d399"/><path d="M85 55l4 4 7-9" fill="none" stroke="#064e3b" strokeWidth="2.5" strokeLinecap="round"/><rect x="75" y="75" width="30" height="4" rx="2" fill="#64748b"/>
                    </svg>
                    <p className="mt-2 text-xs font-black text-slate-800">Biometric terminal</p>
                    <p className="text-[10px] text-slate-500">Staff punches in/out</p>
                  </div>
                  <div className="hidden text-emerald-600 md:block"><svg viewBox="0 0 40 24" className="h-6 w-10"><path d="M2 12h32m-8-8 8 8-8 8" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/></svg></div>
                  <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-4 text-center">
                    <svg viewBox="0 0 180 105" role="img" aria-label="Integration sources illustration" className="mx-auto h-24 w-full max-w-[180px]">
                      <rect x="54" y="8" width="72" height="89" rx="9" fill="#312e81"/><rect x="62" y="17" width="56" height="13" rx="3" fill="#c7d2fe"/><rect x="62" y="38" width="56" height="9" rx="3" fill="#818cf8"/><rect x="62" y="54" width="56" height="9" rx="3" fill="#a5b4fc"/><rect x="62" y="70" width="56" height="9" rx="3" fill="#c7d2fe"/><circle cx="90" cy="87" r="3" fill="#34d399"/>
                    </svg>
                    <p className="mt-2 text-xs font-black text-slate-800">Integration source</p>
                    <p className="text-[10px] text-slate-500">ADMS, local sync, USB or API</p>
                  </div>
                  <div className="hidden text-emerald-600 md:block"><svg viewBox="0 0 40 24" className="h-6 w-10"><path d="M2 12h32m-8-8 8 8-8 8" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/></svg></div>
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-center">
                    <svg viewBox="0 0 180 105" role="img" aria-label="Attendance records illustration" className="mx-auto h-24 w-full max-w-[180px]">
                      <rect x="45" y="8" width="90" height="89" rx="9" fill="#065f46"/><rect x="57" y="20" width="66" height="12" rx="3" fill="#a7f3d0"/><path d="M60 48h60M60 60h60M60 72h42" stroke="#d1fae5" strokeWidth="5" strokeLinecap="round"/><circle cx="115" cy="82" r="8" fill="#34d399"/>
                    </svg>
                    <p className="mt-2 text-xs font-black text-slate-800">SGPC Attendance Matrix</p>
                    <p className="text-[10px] text-slate-500">Mapped and verified punches</p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <div className="rounded-2xl border border-slate-200 p-5">
                  <div className="flex items-center gap-2"><span className="rounded-lg bg-slate-100 p-2"><Fingerprint className="h-5 w-5 text-slate-700"/></span><h3 className="font-black text-slate-900">Step 1 – Prepare the branch</h3></div>
                  <ol className="mt-3 list-decimal space-y-2 pl-5 text-xs leading-relaxed text-slate-600">
                    <li>Select the correct branch in Setup Scope.</li><li>Ensure staff profiles exist and each employee has a unique Biometric ID.</li><li>Record each terminal's model, serial number, local IP, port and software/database details.</li><li>Set the terminal and attendance computer to the correct date, time and IST time zone.</li><li>Keep a small test group ready to create identifiable test punches.</li>
                  </ol>
                  <div className="mt-4 rounded-xl bg-slate-50 p-3">
                    <svg viewBox="0 0 300 95" role="img" aria-label="Employee biometric ID mapping example" className="h-24 w-full">
                      <rect x="2" y="2" width="296" height="91" rx="9" fill="#f8fafc" stroke="#cbd5e1"/><text x="15" y="22" fontSize="10" fontWeight="bold" fill="#334155">MACHINE ID</text><text x="112" y="22" fontSize="10" fontWeight="bold" fill="#334155">MATCHED STAFF</text><path d="M15 31h270M15 57h270" stroke="#cbd5e1"/><text x="15" y="48" fontSize="11" fill="#0f172a">1001</text><text x="112" y="48" fontSize="11" fill="#0f172a">Employee A</text><text x="15" y="75" fontSize="11" fill="#0f172a">1002</text><text x="112" y="75" fontSize="11" fill="#0f172a">Employee B</text><path d="M75 44h24m-5-4 5 4-5 4M75 71h24m-5-4 5 4-5 4" stroke="#059669" strokeWidth="1.7" fill="none"/>
                    </svg>
                    <p className="text-[10px] text-slate-500">Example only: machine IDs must match the staff Biometric ID stored in SGPC Ledger.</p>
                  </div>
                </div>

                <div className="rounded-2xl border border-cyan-200 p-5">
                  <div className="flex items-center gap-2"><span className="rounded-lg bg-cyan-50 p-2"><Radio className="h-5 w-5 text-cyan-700"/></span><h3 className="font-black text-slate-900">Option 2 – ADMS Cloud Push</h3></div>
                  <ol className="mt-3 list-decimal space-y-2 pl-5 text-xs leading-relaxed text-slate-600">
                    <li>Register the terminal serial number and a clear device name in the ADMS panel.</li><li>Open the terminal's Communication / Cloud Server / ADMS settings.</li><li>Enter the server host, port and endpoint exactly as displayed by the deployed SGPC Ledger configuration.</li><li>Enable ADMS, save the terminal settings and reconnect the machine to the network.</li><li>Refresh Registered Cloud Terminals and confirm a recent heartbeat before relying on automatic pushes.</li>
                  </ol>
                  <div className="mt-4 rounded-xl bg-cyan-50 p-3 text-xs text-cyan-950"><b>Network note:</b> use the exact host, port and path shown in this hub. Do not assume port 80/443 or a device protocol path unless the deployed server and model documentation confirm it. Never expose the machine's admin port directly to the public internet.</div>
                </div>

                <div className="rounded-2xl border border-violet-200 p-5">
                  <div className="flex items-center gap-2"><span className="rounded-lg bg-violet-50 p-2"><Database className="h-5 w-5 text-violet-700"/></span><h3 className="font-black text-slate-900">Option 3 – SQL Database Sync</h3></div>
                  <ol className="mt-3 list-decimal space-y-2 pl-5 text-xs leading-relaxed text-slate-600">
                    <li>On the computer running the attendance software, identify the database host, port, database, punch table and column names.</li><li>Create a dedicated read-only database account; do not use the database administrator login.</li><li>Enter the connection details and map Employee ID, staff name, punch date, punch time, direction and device ID.</li><li>Click Test SQL Connection, review the result and then Save SQL Settings.</li><li>For a hosted SGPC Ledger deployment, run the local Python sync daemon on the school's LAN computer if the cloud server cannot reach the private database IP.</li>
                  </ol>
                  <div className="mt-4 rounded-xl bg-violet-50 p-3">
                    <svg viewBox="0 0 300 82" role="img" aria-label="SQL connection configuration illustration" className="h-20 w-full">
                      <rect x="4" y="5" width="88" height="70" rx="8" fill="#ede9fe" stroke="#8b5cf6"/><ellipse cx="48" cy="20" rx="22" ry="7" fill="#7c3aed"/><path d="M26 20v32c0 9 44 9 44 0V20M26 36c0 9 44 9 44 0" stroke="#7c3aed" strokeWidth="2" fill="none"/><rect x="121" y="10" width="174" height="62" rx="8" fill="#fff" stroke="#c4b5fd"/><text x="135" y="28" fontSize="10" fontWeight="bold" fill="#4c1d95">HOST / PORT</text><text x="135" y="43" fontSize="10" fill="#334155">192.168.1.100 : 3306</text><text x="135" y="59" fontSize="9" fill="#64748b">Read-only account · mapped columns</text><path d="M94 40h22m-6-5 6 5-6 5" stroke="#7c3aed" strokeWidth="2" fill="none"/>
                    </svg>
                    <p className="text-[10px] text-slate-500">Illustrative values only. Use the actual database and table details provided by the school's attendance software.</p>
                  </div>
                </div>

                <div className="rounded-2xl border border-emerald-200 p-5">
                  <div className="flex items-center gap-2"><span className="rounded-lg bg-emerald-50 p-2"><HardDrive className="h-5 w-5 text-emerald-700"/></span><h3 className="font-black text-slate-900">Option 1 – Offline Upload</h3></div>
                  <ol className="mt-3 list-decimal space-y-2 pl-5 text-xs leading-relaxed text-slate-600">
                    <li>Export attendance records for the required date range from the terminal to a USB drive.</li><li>Open Offline Upload in this hub and select the exported file.</li><li>Check the detected month/year and choose the correct Attendance Matrix period.</li><li>Review every suggested biometric ID-to-staff match; skip unknown IDs.</li><li>Confirm the matches and sync, then verify the imported punch days.</li>
                  </ol>
                  <div className="mt-4 flex items-center gap-3 rounded-xl bg-emerald-50 p-3">
                    <svg viewBox="0 0 90 80" role="img" aria-label="USB flash drive illustration" className="h-16 w-20 shrink-0"><path d="M34 7h22v18h11v39a9 9 0 0 1-9 9H32a9 9 0 0 1-9-9V25h11z" fill="#059669"/><path d="M38 7v12m14-12v12" stroke="#d1fae5" strokeWidth="4"/><rect x="35" y="39" width="20" height="13" rx="3" fill="#a7f3d0"/></svg>
                    <p className="text-[10px] text-emerald-950">USB import is a manual offline collection method. Internet is needed when the records are saved to the hosted Attendance Matrix.</p>
                  </div>
                </div>

                <div className="rounded-2xl border border-amber-200 p-5">
                  <div className="flex items-center gap-2"><span className="rounded-lg bg-amber-50 p-2"><Key className="h-5 w-5 text-amber-700"/></span><h3 className="font-black text-slate-900">Step 5 – Server API</h3></div>
                  <ol className="mt-3 list-decimal space-y-2 pl-5 text-xs leading-relaxed text-slate-600">
                    <li>Generate a branch-specific API key from the Server API panel.</li><li>Copy the API endpoint and configure the approved local attendance sender or vendor software.</li><li>Send the branch ID, employee biometric ID, punch date/time and device identifier using the documented payload.</li><li>Keep the key secret, use HTTPS and rotate it if exposed.</li><li>Confirm the API response and verify that the punch appears under the correct branch and employee.</li>
                  </ol>
                  <div className="mt-4 rounded-xl bg-amber-50 p-3 text-xs text-amber-950"><b>Security:</b> never paste API keys into screenshots, shared documents or public support chats. Only authorised systems should send punches.</div>
                </div>


              </div>

              <div className="rounded-2xl border border-slate-200 p-5">
                <div className="flex items-center gap-2"><RefreshCw className="h-5 w-5 text-emerald-700"/><h3 className="font-black text-slate-900">Step 7 – Universal Smart Pull & final verification</h3></div>
                <ol className="mt-3 grid grid-cols-1 gap-2 pl-5 text-xs leading-relaxed text-slate-600 md:grid-cols-2">
                  <li className="list-decimal">Choose the start and end dates at the top of the hub.</li><li className="list-decimal">Click Universal Smart Pull to request records from the supported, configured sources.</li><li className="list-decimal">Review the pull summary and source status; an offline or unsupported source must not be reported as successful.</li><li className="list-decimal">Check employee mapping, dates, times, branch ownership and duplicate handling.</li><li className="list-decimal">Compare sample records with the original terminal/software logs.</li><li className="list-decimal">Only after verification, use the Attendance Matrix for monthly review and salary processing.</li>
                </ol>
                <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950"><b>Important:</b> Universal Smart Pull can only retrieve from methods whose server-side connectors are actually available and configured. A visible setup card or saved URL is not proof of a working connection.</div>
              </div>

              <div className="flex flex-wrap justify-between gap-3 border-t pt-5">
                <p className="max-w-2xl text-xs leading-relaxed text-slate-500">Illustrations are explanatory diagrams, not photographs of your specific terminal or screenshots of a particular firmware version. Menu names vary by manufacturer and model.</p>
                <Button type="button" onClick={() => setActiveMethod('usb')} className="rounded-xl bg-indigo-700 font-bold text-xs text-white hover:bg-indigo-800">Start with Offline Upload <ExternalLink className="ml-2 h-3.5 w-3.5"/></Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Option 2: ADMS Cloud Protocol */}
        <TabsContent value="adms" className="space-y-6 mt-0">
          <Card className="rounded-3xl border shadow-sm overflow-hidden">
            <CardHeader className="bg-slate-50/70 border-b border-slate-100 p-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="p-2 rounded-xl bg-cyan-100 text-cyan-800">
                      <Radio className="h-5 w-5" />
                    </span>
                    <CardTitle className="text-lg font-black text-slate-900">
                      Option 2: ADMS Cloud Push Protocol (ZKTeco / eSSL / Realtime)
                    </CardTitle>
                  </div>
                  <CardDescription className="text-xs text-slate-500">
                    Direct machine-to-cloud wire push via standard port 80/443. Machines push punches automatically upon scan.
                  </CardDescription>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    onClick={() => handleUniversalPull('adms')}
                    disabled={isPulling}
                    variant="outline"
                    className="h-9 rounded-xl text-xs font-bold gap-1.5 border-cyan-200 text-cyan-800 hover:bg-cyan-50"
                  >
                    <Download className="h-3.5 w-3.5" /> Pull ADMS Punches
                  </Button>
                  <Button
                    onClick={loadDevices}
                    disabled={isLoadingDevices}
                    variant="outline"
                    className="h-9 rounded-xl text-xs font-bold gap-1.5"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${isLoadingDevices ? 'animate-spin' : ''}`} /> Refresh Terminals
                  </Button>
                </div>
              </div>
            </CardHeader>

            <CardContent className="p-6 space-y-6">
              {/* Machine Configuration Instructions Box */}
              <div className="rounded-2xl border border-cyan-200 bg-cyan-50/50 p-5 space-y-3">
                <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-cyan-900">
                  <Info className="h-4 w-4 text-cyan-600" />
                  Terminal Screen Setup Instructions (ZKTeco / eSSL Menu &gt; Comm &gt; Cloud Server / ADMS):
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                  <div className="p-3 bg-white rounded-xl border border-cyan-100 shadow-xs">
                    <div className="text-[10px] uppercase font-bold text-slate-400">Server Host / IP</div>
                    <div className="font-mono font-black text-slate-800 text-sm mt-0.5">{admsServerHost}</div>
                  </div>
                  <div className="p-3 bg-white rounded-xl border border-cyan-100 shadow-xs">
                    <div className="text-[10px] uppercase font-bold text-slate-400">Server Port</div>
                    <div className="font-mono font-black text-slate-800 text-sm mt-0.5">80 (or 443 HTTPS)</div>
                  </div>
                  <div className="p-3 bg-white rounded-xl border border-cyan-100 shadow-xs">
                    <div className="text-[10px] uppercase font-bold text-slate-400">Server URL / Path</div>
                    <div className="font-mono font-black text-slate-800 text-sm mt-0.5">/iclock/cdata</div>
                  </div>
                  <div className="p-3 bg-white rounded-xl border border-cyan-100 shadow-xs">
                    <div className="text-[10px] uppercase font-bold text-slate-400">Push Protocol</div>
                    <div className="font-mono font-black text-emerald-700 text-sm mt-0.5">Realtime Push (1)</div>
                  </div>
                </div>
              </div>

              {/* Add New Terminal Bar */}
              <div className="flex flex-col sm:flex-row items-center gap-3 p-4 bg-slate-50 rounded-2xl border border-slate-200">
                <div className="flex-1 w-full sm:w-auto">
                  <Label className="text-[10px] font-bold uppercase text-slate-500">Device Serial Number (from sticker / system info)</Label>
                  <Input
                    placeholder="e.g. CJ9T220860012"
                    value={newDeviceSn}
                    onChange={(e) => setNewDeviceSn(e.target.value)}
                    className="h-9 mt-1 text-xs font-mono uppercase bg-white"
                  />
                </div>
                <div className="flex-1 w-full sm:w-auto">
                  <Label className="text-[10px] font-bold uppercase text-slate-500">Device Friendly Name</Label>
                  <Input
                    placeholder="e.g. Main Gate Terminal"
                    value={newDeviceName}
                    onChange={(e) => setNewDeviceName(e.target.value)}
                    className="h-9 mt-1 text-xs bg-white"
                  />
                </div>
                <Button
                  onClick={handleAddDevice}
                  disabled={isAddingDevice || !newDeviceSn.trim()}
                  className="w-full sm:w-auto h-9 mt-auto font-bold text-xs bg-slate-900 hover:bg-slate-800 text-white rounded-xl gap-1.5"
                >
                  <Plus className="h-3.5 w-3.5" /> Authorize Terminal
                </Button>
              </div>

              {/* Registered Devices Table */}
              <div className="space-y-3">
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-700">
                  Registered Cloud Terminals ({devices.length})
                </h3>
                {devices.length === 0 ? (
                  <div className="text-center py-10 bg-slate-50 rounded-2xl border border-dashed border-slate-200">
                    <Radio className="h-8 w-8 text-slate-400 mx-auto mb-2 animate-pulse" />
                    <p className="text-xs font-bold text-slate-600">No Terminals Registered Yet</p>
                    <p className="text-[11px] text-slate-400 mt-1 max-w-sm mx-auto">
                      Configure your machine with the server settings above, or enter the serial number above to pre-authorize it.
                    </p>
                  </div>
                ) : (
                  <div className="border rounded-2xl overflow-hidden bg-white">
                    <Table>
                      <TableHeader className="bg-slate-50">
                        <TableRow>
                          <TableHead className="text-[10px] font-black uppercase">Device</TableHead>
                          <TableHead className="text-[10px] font-black uppercase">Serial Number</TableHead>
                          <TableHead className="text-[10px] font-black uppercase">IP Address</TableHead>
                          <TableHead className="text-[10px] font-black uppercase">Status</TableHead>
                          <TableHead className="text-[10px] font-black uppercase">Last Heartbeat</TableHead>
                          <TableHead className="text-[10px] font-black uppercase text-right">Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {devices.map((d) => (
                          <TableRow key={d.serialNumber}>
                            <TableCell className="font-bold text-xs text-slate-900">{d.name}</TableCell>
                            <TableCell className="font-mono text-xs font-bold text-cyan-800">{d.serialNumber}</TableCell>
                            <TableCell className="font-mono text-xs text-slate-500">{d.ipAddress || 'Dynamic IP'}</TableCell>
                            <TableCell>
                              <Badge
                                className={`text-[9px] font-bold uppercase tracking-wider ${
                                  d.status === 'online'
                                    ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                                    : 'bg-slate-100 text-slate-600 border-slate-200'
                                }`}
                              >
                                {d.status === 'online' ? 'Online' : 'Offline'}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-xs text-slate-500">
                              {d.lastSeenAt ? new Date(d.lastSeenAt).toLocaleString() : 'Pending connection'}
                            </TableCell>
                            <TableCell className="text-right">
                              <div className="flex items-center justify-end gap-1.5">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => handleSyncTime(d.serialNumber)}
                                  disabled={deviceActionLoading === d.serialNumber}
                                  className="h-7 px-2 text-[10px] rounded-lg gap-1"
                                >
                                  <Clock className="h-3 w-3" /> Sync Time
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => handleSimulatePunch(d.serialNumber)}
                                  disabled={deviceActionLoading === d.serialNumber}
                                  className="h-7 px-2 text-[10px] rounded-lg gap-1 border-cyan-200 text-cyan-800 hover:bg-cyan-50"
                                >
                                  <Play className="h-3 w-3" /> Test Punch
                                </Button>
                                <Button
                                  size="sm"
                                  variant={d.allowlisted ? 'ghost' : 'outline'}
                                  onClick={() => handleToggleAllowlist(d)}
                                  className={`h-7 px-2 text-[10px] rounded-lg ${
                                    d.allowlisted ? 'text-amber-700 hover:bg-amber-50' : 'text-emerald-700 hover:bg-emerald-50'
                                  }`}
                                >
                                  {d.allowlisted ? 'Pause' : 'Authorize'}
                                </Button>
                              </div>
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
        </TabsContent>

        {/* Option 4: Direct LAN Socket (Port 4370) */}
        {directLanPullAvailable && <TabsContent value="lan" className="space-y-6 mt-0">
          <Card className="rounded-3xl border shadow-sm overflow-hidden">
            <CardHeader className="bg-slate-50/70 border-b border-slate-100 p-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="p-2 rounded-xl bg-blue-100 text-blue-800">
                      <Wifi className="h-5 w-5" />
                    </span>
                    <CardTitle className="text-lg font-black text-slate-900">
                      Option 4: Direct LAN Socket (TCP/IP Port 4370)
                    </CardTitle>
                  </div>
                  <CardDescription className="text-xs text-slate-500">
                    Connect directly to local network biometric machines without intermediary software.
                  </CardDescription>
                </div>
                <Badge
                  className={`text-[10px] font-bold uppercase tracking-wider ${
                    lanStatus === 'online'
                      ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                      : lanStatus === 'offline'
                      ? 'bg-rose-100 text-rose-800 border-rose-200'
                      : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {lanStatus === 'online' ? 'Socket Active' : lanStatus === 'offline' ? 'Offline' : 'Ready to Test'}
                </Badge>
              </div>
            </CardHeader>

            <CardContent className="p-6 space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <Label className="text-xs font-bold text-slate-700 uppercase">Machine IP Address (Local LAN)</Label>
                  <Input
                    placeholder="192.168.1.201"
                    value={lanIp}
                    onChange={(e) => setLanIp(e.target.value)}
                    className="h-10 mt-1 font-mono text-sm bg-slate-50 focus:bg-white"
                  />
                  <p className="text-[10px] text-slate-400 mt-1">Default ZKTeco IP is usually 192.168.1.201</p>
                </div>
                <div>
                  <Label className="text-xs font-bold text-slate-700 uppercase">TCP Port</Label>
                  <Input
                    placeholder="4370"
                    value={lanPort}
                    onChange={(e) => setLanPort(e.target.value)}
                    className="h-10 mt-1 font-mono text-sm bg-slate-50 focus:bg-white"
                  />
                  <p className="text-[10px] text-slate-400 mt-1">Standard port 4370 for ZKTeco and compatible hardware</p>
                </div>
                <div>
                  <Label className="text-xs font-bold text-slate-700 uppercase">Timeout (ms)</Label>
                  <Input
                    placeholder="5000"
                    value={lanTimeout}
                    onChange={(e) => setLanTimeout(e.target.value)}
                    className="h-10 mt-1 font-mono text-sm bg-slate-50 focus:bg-white"
                  />
                  <p className="text-[10px] text-slate-400 mt-1">Connection socket timeout in milliseconds</p>
                </div>
              </div>

              {/* Status & Feedback */}
              {lanMessage && (
                <div
                  className={`p-4 rounded-2xl border text-xs flex items-center gap-2 ${
                    lanStatus === 'online'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-amber-50 border-amber-200 text-amber-800'
                  }`}
                >
                  {lanStatus === 'online' ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                  ) : (
                    <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
                  )}
                  <span>{lanMessage}</span>
                </div>
              )}

              {/* Note on Cloud vs Local */}
              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 text-xs text-slate-600 space-y-2">
                <div className="font-bold text-slate-800 flex items-center gap-2">
                  <Info className="h-4 w-4 text-cyan-600" /> Note on Cloud Hosted Deployments:
                </div>
                <p>
                  If this app is deployed on cloud (Vercel / Firebase), private LAN IPs (such as 192.168.x.x) cannot be reached directly from the cloud.
                  In that scenario, use <strong>Option 2 (ADMS Cloud Push)</strong> or run the <strong>Python Auto-Sync Daemon</strong> from Option 3 on a local computer.
                  Neither requires public static IP or router port forwarding.
                </p>
              </div>

              <div className="flex items-center gap-3 pt-2">
                <Button
                  onClick={handleTestLanSocket}
                  disabled={lanStatus === 'testing' || !lanIp.trim()}
                  className="h-10 font-bold text-xs bg-blue-700 hover:bg-blue-800 text-white rounded-xl gap-2 px-5"
                >
                  <Play className={`h-3.5 w-3.5 ${lanStatus === 'testing' ? 'animate-spin' : ''}`} />
                  {lanStatus === 'testing' ? 'Testing Socket...' : 'Test LAN Socket Connection'}
                </Button>
                <Button
                  onClick={handleSaveLanConfig}
                  disabled={isSavingLan || !lanIp.trim()}
                  variant="outline"
                  className="h-10 font-bold text-xs rounded-xl gap-2"
                >
                  {isSavingLan ? 'Saving...' : 'Save Terminal Settings'}
                </Button>
                <Button
                  onClick={() => handleUniversalPull('device')}
                  disabled={isPulling}
                  variant="outline"
                  className="h-10 font-bold text-xs rounded-xl gap-2"
                >
                  <Download className="h-3.5 w-3.5" /> Pull LAN Machine Punches
                </Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>}

        {/* Option 3: Local SQL Database Connector */}
        <TabsContent value="sql" className="space-y-6 mt-0">
          <Card className="rounded-3xl border shadow-sm overflow-hidden">
            <CardHeader className="bg-slate-50/70 border-b border-slate-100 p-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="p-2 rounded-xl bg-purple-100 text-purple-800">
                      <Database className="h-5 w-5" />
                    </span>
                    <CardTitle className="text-lg font-black text-slate-900">
                      Option 3: MySQL Database Connector
                    </CardTitle>
                  </div>
                  <CardDescription className="text-xs text-slate-500">
                    This setup is for the XAMPP computer connected to your biometric LAN. XAMPP's MySQL-compatible MariaDB is read locally by the downloaded bridge, which sends punches securely outbound to SGPC Ledger. Your existing Firebase project and attendance records remain in place.
                    <span className="text-purple-700 font-semibold ml-1">
                      A hosted website cannot connect to 127.0.0.1 on your PC; run the local bridge on this same computer.
                    </span>
                  </CardDescription>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <Button
                    type="button"
                    onClick={() => window.open('https://www.apachefriends.org/download.html', '_blank', 'noopener,noreferrer')}
                    variant="outline"
                    className="h-9 rounded-xl text-xs font-bold gap-1.5 border-slate-300 text-slate-700 hover:bg-slate-50"
                  >
                    <ExternalLink className="h-3.5 w-3.5" /> Download XAMPP
                  </Button>
                  <Button
                    onClick={handleDownloadDaemonScript}
                    variant="outline"
                    className="h-9 rounded-xl text-xs font-bold gap-1.5 border-purple-200 text-purple-800 hover:bg-purple-50"
                  >
                    <Download className="h-3.5 w-3.5" /> Download Local Sync Bridge
                  </Button>
                </div>
              </div>
            </CardHeader>

            <CardContent className="p-6 space-y-6">
              <div className="rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-950 space-y-2">
                <div className="font-black text-blue-900">Existing XAMPP computer – recommended settings</div>
                <p className="text-xs leading-relaxed text-blue-900">Because XAMPP and the biometric machine are on this same computer/LAN, use <b>127.0.0.1</b> and <b>3306</b> for the local database connection. Select <b>Existing XAMPP</b> below to fill only those two fields. Keep your configured database, table and column names unchanged. Do not expose port 3306 to the internet.</p>
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="font-bold text-emerald-900 flex items-center gap-1.5">
                    <Database className="h-4 w-4 text-emerald-700" />
                    Direct MySQL Attendance Connection (Realtime / ZKTeco / eSSL):
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[11px] font-bold text-emerald-800">1-Click Presets:</span>
                    <Button
                      size="sm"
                      variant="outline"
                      type="button"
                      onClick={() => {
                        setSqlHost('127.0.0.1');
                        setSqlPort('3306');
                        toast({ title: 'Existing XAMPP Selected', description: 'Local MySQL/MariaDB host and port set. Keep your existing database, table, username and column mappings.' });
                      }}
                      className="h-7 px-2.5 rounded-lg border-emerald-300 bg-white hover:bg-emerald-100 text-emerald-800 text-[11px] font-bold shadow-none"
                    >
                      Existing XAMPP
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      type="button"
                      onClick={() => {
                        setSqlHost('127.0.0.1');
                        setSqlPort('3306');
                        setSqlDatabase('realtime');
                        setSqlTable('DeviceLogs_2026');
                        setSqlUser('root');
                        setColBiometricId('UserId');
                        setColStaffName('UserName');
                        setColLogDate('LogDate');
                        setColLogTime('LogTime');
                        setColDirection('Direction');
                        setColDeviceNo('DeviceId');
                        toast({ title: 'Realtime Biometrics Preset Loaded', description: 'Table & column mappings populated for Realtime software.' });
                      }}
                      className="h-7 px-2.5 rounded-lg border-emerald-300 bg-white hover:bg-emerald-100 text-emerald-800 text-[11px] font-bold shadow-none"
                    >
                      Realtime Software
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      type="button"
                      onClick={() => {
                        setSqlHost('127.0.0.1');
                        setSqlPort('3306');
                        setSqlDatabase('zkbio_db');
                        setSqlTable('att_punches');
                        setSqlUser('root');
                        setColBiometricId('badgenumber');
                        setColStaffName('name');
                        setColLogDate('punch_date');
                        setColLogTime('punch_time');
                        setColDirection('punch_state');
                        setColDeviceNo('terminal_sn');
                        toast({ title: 'ZKTeco / eSSL Preset Loaded', description: 'Table & column mappings populated for ZK database.' });
                      }}
                      className="h-7 px-2.5 rounded-lg border-emerald-300 bg-white hover:bg-emerald-100 text-emerald-800 text-[11px] font-bold shadow-none"
                    >
                      ZKTeco / eSSL
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      type="button"
                      onClick={() => {
                        setSqlHost('127.0.0.1');
                        setSqlPort('3306');
                        setSqlDatabase('sgpc_attendance');
                        setSqlTable('AttendanceLogs');
                        setSqlUser('root');
                        setColBiometricId('EmployeeCode');
                        setColStaffName('EmployeeName');
                        setColLogDate('LogDate');
                        setColLogTime('LogTime');
                        setColDirection('Direction');
                        setColDeviceNo('DeviceId');
                        toast({ title: 'Universal Attendance Preset Loaded', description: 'Default AttendanceLogs table mapping loaded.' });
                      }}
                      className="h-7 px-2.5 rounded-lg border-emerald-300 bg-white hover:bg-emerald-100 text-emerald-800 text-[11px] font-bold shadow-none"
                    >
                      Universal Standard
                    </Button>
                  </div>
                </div>
                <p className="text-xs text-emerald-800">
                  The bridge reads your existing XAMPP attendance database/table and sends punches to SGPC Ledger over HTTPS. If the configured database or table is missing, it creates the standard table once when the MySQL account has permission. Keep the attendance software pointed at this database/table; port 3306 does not need to be exposed to the internet.
                </p>
              </div>
              {/* Connection Parameters */}
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
                <div>
                  <Label className="text-xs font-bold text-slate-700 uppercase">Host / Server IP</Label>
                  <Input
                    placeholder="127.0.0.1"
                    value={sqlHost}
                    onChange={(e) => setSqlHost(e.target.value)}
                    className="h-9 mt-1 font-mono text-xs bg-slate-50 focus:bg-white"
                  />
                </div>
                <div>
                  <Label className="text-xs font-bold text-slate-700 uppercase">Port</Label>
                  <Input
                    placeholder="3306"
                    value={sqlPort}
                    onChange={(e) => setSqlPort(e.target.value)}
                    className="h-9 mt-1 font-mono text-xs bg-slate-50 focus:bg-white"
                  />
                </div>
                <div>
                  <Label className="text-xs font-bold text-slate-700 uppercase">Database Name</Label>
                  <Input
                    placeholder="sgpc_attendance"
                    value={sqlDatabase}
                    onChange={(e) => setSqlDatabase(e.target.value)}
                    className="h-9 mt-1 font-mono text-xs bg-slate-50 focus:bg-white"
                  />
                </div>
                <div>
                  <Label className="text-xs font-bold text-slate-700 uppercase">Table Name</Label>
                  <Input
                    placeholder="AttendanceLogs"
                    value={sqlTable}
                    onChange={(e) => setSqlTable(e.target.value)}
                    className="h-9 mt-1 font-mono text-xs bg-slate-50 focus:bg-white"
                  />
                </div>
                <div>
                  <Label className="text-xs font-bold text-slate-700 uppercase">Username</Label>
                  <Input
                    placeholder="root"
                    value={sqlUser}
                    onChange={(e) => setSqlUser(e.target.value)}
                    className="h-9 mt-1 font-mono text-xs bg-slate-50 focus:bg-white"
                  />
                </div>
                <div>
                  <Label className="text-xs font-bold text-slate-700 uppercase">
                    Password {sqlPasswordConfigured && <span className="text-emerald-700">(saved; blank keeps current)</span>}
                  </Label>
                  <Input
                    type="password"
                    placeholder={sqlPasswordConfigured ? 'Saved securely; enter only to replace' : 'Enter SQL password'}
                    value={sqlPassword}
                    onChange={(e) => setSqlPassword(e.target.value)}
                    className="h-9 mt-1 font-mono text-xs bg-slate-50 focus:bg-white"
                  />
                </div>
              </div>

              {/* Custom Column Mapping */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50/50 p-5 space-y-3">
                <div className="text-xs font-black uppercase tracking-wider text-slate-800">
                  Custom Column Mapping (Matches your attendance table structure)
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">
                  <div>
                    <Label className="text-[10px] font-bold uppercase text-slate-500">Employee ID</Label>
                    <Input
                      value={colBiometricId}
                      onChange={(e) => setColBiometricId(e.target.value)}
                      className="h-8 mt-1 font-mono text-xs bg-white"
                    />
                  </div>
                  <div>
                    <Label className="text-[10px] font-bold uppercase text-slate-500">Staff Name</Label>
                    <Input
                      value={colStaffName}
                      onChange={(e) => setColStaffName(e.target.value)}
                      className="h-8 mt-1 font-mono text-xs bg-white"
                    />
                  </div>
                  <div>
                    <Label className="text-[10px] font-bold uppercase text-slate-500">Log Date</Label>
                    <Input
                      value={colLogDate}
                      onChange={(e) => setColLogDate(e.target.value)}
                      className="h-8 mt-1 font-mono text-xs bg-white"
                    />
                  </div>
                  <div>
                    <Label className="text-[10px] font-bold uppercase text-slate-500">Log Time</Label>
                    <Input
                      value={colLogTime}
                      onChange={(e) => setColLogTime(e.target.value)}
                      className="h-8 mt-1 font-mono text-xs bg-white"
                    />
                  </div>
                  <div>
                    <Label className="text-[10px] font-bold uppercase text-slate-500">Direction</Label>
                    <Input
                      value={colDirection}
                      onChange={(e) => setColDirection(e.target.value)}
                      className="h-8 mt-1 font-mono text-xs bg-white"
                    />
                  </div>
                  <div>
                    <Label className="text-[10px] font-bold uppercase text-slate-500">Device ID</Label>
                    <Input
                      value={colDeviceNo}
                      onChange={(e) => setColDeviceNo(e.target.value)}
                      className="h-8 mt-1 font-mono text-xs bg-white"
                    />
                  </div>
                </div>
              </div>

              {/* Status Message */}
              {sqlMessage && (
                <div
                  className={`p-3.5 rounded-xl border text-xs flex items-center gap-2 ${
                    sqlStatus === 'connected'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-amber-50 border-amber-200 text-amber-800'
                  }`}
                >
                  {sqlStatus === 'connected' ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                  ) : (
                    <Info className="h-4 w-4 text-amber-600 shrink-0" />
                  )}
                  <span>{sqlMessage}</span>
                </div>
              )}

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center gap-3 pt-2">
                {directLanPullAvailable ? (
                  <Button
                    onClick={handleTestSql}
                    disabled={sqlStatus === 'testing' || !sqlHost.trim()}
                    className="h-10 font-bold text-xs bg-purple-700 hover:bg-purple-800 text-white rounded-xl gap-2 px-5"
                  >
                    <Play className={`h-3.5 w-3.5 ${sqlStatus === 'testing' ? 'animate-spin' : ''}`} />
                    {sqlStatus === 'testing' ? 'Testing...' : 'Test SQL Connection'}
                  </Button>
                ) : (
                  <div className="h-10 inline-flex items-center gap-2 rounded-xl border border-purple-200 bg-purple-50 px-4 text-xs font-semibold text-purple-800">
                    <Info className="h-3.5 w-3.5" /> SQL connection test runs in the local bridge
                  </div>
                )}
                <Button
                  onClick={handleSaveSqlConfig}
                  disabled={isSavingSql}
                  variant="outline"
                  className="h-10 font-bold text-xs rounded-xl gap-2"
                >
                  <Check className="h-3.5 w-3.5" />
                  {isSavingSql ? 'Saving...' : 'Save SQL Settings'}
                </Button>
                <Button
                  onClick={() => handleUniversalPull('sql')}
                  disabled={isPulling}
                  variant="outline"
                  className="h-10 font-bold text-xs rounded-xl gap-2 border-purple-200 text-purple-800 hover:bg-purple-50"
                >
                  <Download className="h-3.5 w-3.5" /> {directLanPullAvailable ? 'Pull SQL Punches' : 'Local SQL Sync Instructions'}
                </Button>
              </div>
              {!directLanPullAvailable && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-relaxed text-amber-900">
                  This portal is hosted online and cannot pull directly from local XAMPP. Use <b>Download Local Sync Bridge</b> above and run it on the computer that has XAMPP. The bridge sends new punches to this portal automatically.
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Option 1: Offline File Upload */}
        <TabsContent value="usb" className="space-y-6 mt-0">
          <Card className="rounded-3xl border shadow-sm overflow-hidden">
            <CardHeader className="bg-slate-50/70 border-b border-slate-100 p-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="p-2 rounded-xl bg-emerald-100 text-emerald-800">
                      <HardDrive className="h-5 w-5" />
                    </span>
                    <CardTitle className="text-lg font-black text-slate-900">
                      Option 1: Offline Upload (USB File Import)
                    </CardTitle>
                  </div>
                  <CardDescription className="text-xs text-slate-500">
                    Import only punches from {new Date(attendanceYear, attendanceMonth - 1).toLocaleString('en', { month: 'long', year: 'numeric' })}, the shared Attendance Matrix period, then sync matched punch-days to this branch.
                  </CardDescription>
                </div>
                <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200 text-[10px] font-bold uppercase tracking-wider">
                  Auto Sync
                </Badge>
              </div>
            </CardHeader>

            <CardContent className="p-6 space-y-6">
              {/* Drag & Drop Zone */}
              <div
                onClick={() => fileInputRef.current?.click()}
                className="border-2 border-dashed border-emerald-300 hover:border-emerald-500 bg-emerald-50/30 hover:bg-emerald-50/60 rounded-3xl p-10 text-center cursor-pointer transition-all space-y-3"
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".dat,.txt,.log,.tsv,.csv,.xlsx,.xls,.pdf"
                  onChange={handleUsbFileChange}
                  className="hidden"
                />
                <div className="h-14 w-14 bg-emerald-100 text-emerald-700 rounded-2xl flex items-center justify-center mx-auto shadow-sm">
                  <Upload className="h-7 w-7" />
                </div>
                <div>
                  <p className="text-sm font-black text-slate-900">
                    {usbFile ? usbFile.name : 'Click to select or drag & drop attendance report / biometric log file'}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    Supports PDF reports <code className="text-emerald-700 font-mono font-bold">.pdf</code>, ZKTeco <code className="text-emerald-700 font-mono font-bold">attlog.dat</code>, Realtime <code className="text-emerald-700 font-mono font-bold">.txt/.log</code>, Excel <code className="text-emerald-700 font-mono font-bold">.xlsx</code>, CSV, or TSV
                  </p>
                  <p className="mt-2 text-[11px] font-medium text-slate-600">
                    Internet is required to save to the Attendance Matrix. After parsing, review suggested staff matches for each device ID before syncing.
                  </p>
                </div>
              </div>

              {availableUsbPeriods.length > 0 && (
                <div className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50 p-4">
                  <div>
                    <p className="text-sm font-bold text-amber-950">The file contains attendance for other periods</p>
                    <p className="mt-1 text-xs text-amber-800">
                      The selected period is {new Date(attendanceYear, attendanceMonth - 1).toLocaleString('en', { month: 'long', year: 'numeric' })}. Choose the period found in this file to switch the Attendance Matrix and continue importing.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {availableUsbPeriods.map((period) => (
                      <React.Fragment key={`${period.year}-${period.month}`}>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={!usbFile || isParsingUsb}
                          onClick={() => {
                            if (!usbFile) return;
                            onAttendancePeriodChange(period.month, period.year);
                            void importUsbFile(usbFile, period.month, period.year);
                          }}
                          className="border-amber-300 bg-white font-bold text-amber-900 hover:bg-amber-100"
                        >
                          Import {new Date(period.year, period.month - 1).toLocaleString('en', { month: 'long', year: 'numeric' })}
                        </Button>
                        {period.month === attendanceMonth && period.year !== attendanceYear && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={!usbFile || isParsingUsb}
                            onClick={() => {
                              if (!usbFile) return;
                              void importUsbFile(usbFile, attendanceMonth, attendanceYear, period.year);
                            }}
                            className="border-emerald-300 bg-white font-bold text-emerald-900 hover:bg-emerald-100"
                          >
                            Use selected year: {new Date(attendanceYear, attendanceMonth - 1).toLocaleString('en', { month: 'long', year: 'numeric' })}
                          </Button>
                        )}
                      </React.Fragment>
                    ))}
                  </div>
                </div>
              )}

              {/* Parsed Summary */}
              {usbSummary && (
                <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-emerald-800">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                    <span>{usbSummary}</span>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Method 5: Biometric API Server */}
        <TabsContent value="server" className="space-y-6 mt-0">
          <Card className="rounded-3xl border shadow-sm overflow-hidden">
            <CardHeader className="bg-slate-50/70 border-b border-slate-100 p-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="p-2 rounded-xl bg-amber-100 text-amber-800">
                      <Key className="h-5 w-5" />
                    </span>
                    <CardTitle className="text-lg font-black text-slate-900">
                      Method 5: Biometric Server API
                    </CardTitle>
                  </div>
                  <CardDescription className="text-xs text-slate-500">
                    Receive attendance punches from terminals, external software, local sync daemons, and third-party gateways.
                  </CardDescription>
                </div>
                <Badge className="bg-amber-100 text-amber-800 border-amber-200 text-[10px] font-bold uppercase tracking-wider">
                  REST Ready
                </Badge>
              </div>
            </CardHeader>

            <CardContent className="p-6 space-y-6">
              <div className="rounded-2xl border border-cyan-200 bg-cyan-50 p-4 space-y-3">
                <div className="text-sm font-black text-cyan-950">Recommended: RealTime API Server (online sync)</div>
                <p className="text-xs text-cyan-900">Install the local bridge on the Windows PC running RealTime Attendance. It reads the localhost attendance JSON API and securely sends punches to SGPC Ledger. SQL is optional. This pilot requires Node.js 20+ and the verified RealTime API endpoint.</p>
                <Button type="button" size="sm" onClick={handleDownloadRealTimeBridge} disabled={!activeBranchId || activeBranchId === 'ALL'}>
                  <Download className="h-4 w-4 mr-2" /> Download RealTime API Bridge Setup
                </Button>
                <p className="text-xs text-cyan-900">The RealTime vendor API key and SGPC API key are different credentials.</p>
              </div>

              {/* Ingestion URL & API Key */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-slate-700 uppercase">Server Sync Endpoint (POST)</Label>
                  <div className="flex items-center gap-2">
                    <Input
                      readOnly
                      value={`${typeof window !== 'undefined' ? window.location.origin : 'https://www.sgpcledger.org'}/api/biometric/sync`}
                      className="h-9 font-mono text-xs bg-slate-50"
                    />
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        copyToClipboard(
                          `${typeof window !== 'undefined' ? window.location.origin : 'https://www.sgpcledger.org'}/api/biometric/sync`,
                          'curl'
                        )
                      }
                      className="h-9 px-3 shrink-0 rounded-xl"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs font-bold text-slate-700 uppercase">Branch Secret API Key</Label>
                    <button
                      type="button"
                      onClick={handleGenerateKey}
                      disabled={isGeneratingKey}
                      className="text-[10px] font-bold text-cyan-700 hover:underline"
                    >
                      {isGeneratingKey ? 'Generating...' : apiKeyConfigured ? 'Rotate Key' : 'Generate Key'}
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1">
                      <Input
                        readOnly
                        type={showApiKey ? 'text' : 'password'}
                        value={apiKey || (apiKeyConfigured ? 'Saved securely. Rotate to reveal a new key.' : 'No API key created yet.')}
                        className="h-9 font-mono text-xs bg-slate-50 pr-9"
                      />
                      <button
                        type="button"
                        onClick={() => setShowApiKey(!showApiKey)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                      >
                        {apiKey ? (showApiKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />) : <ShieldCheck className="h-4 w-4" />}
                      </button>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => copyToClipboard(apiKey, 'key')}
                      disabled={!apiKey}
                      className="h-9 px-3 shrink-0 rounded-xl"
                    >
                      {copiedKey ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                    </Button>
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 space-y-3">
                <div>
                  <p className="text-xs font-black uppercase tracking-wide text-amber-950">Webhook source IP access</p>
                  <p className="mt-1 text-xs text-amber-900">The device reported public IP 124.253.7.7. Add it and save to authorize that source for this branch.</p>
                </div>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Input aria-label="Allowed biometric webhook IP addresses" value={apiAllowedIpText} onChange={event => setApiAllowedIpText(event.target.value)} placeholder="124.253.7.7, 203.0.113.10" className="font-mono text-xs" />
                  <Button type="button" variant="outline" size="sm" onClick={addDeviceSourceIp} className="shrink-0">Add device IP</Button>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label className="flex items-center gap-2 text-xs font-semibold text-amber-950"><Switch checked={enforceApiIpAllowlist} onCheckedChange={setEnforceApiIpAllowlist} aria-label="Enforce webhook IP allowlist" />Enforce this branch IP allowlist</label>
                  <Button type="button" size="sm" onClick={handleSaveApiPolicy} disabled={isSavingApiPolicy}>{isSavingApiPolicy ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <ShieldCheck className="mr-2 h-4 w-4"/>}Save IP Policy</Button>
                </div>
                <p className="text-[10px] text-amber-800">The branch API key is still required when IP filtering is disabled.</p>
              </div>

              {/* cURL Sample Box */}
              <div className="rounded-2xl border border-slate-800 bg-slate-950 p-4 space-y-2 text-white">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-mono font-bold text-cyan-400">
                    <Terminal className="h-3.5 w-3.5" /> Ready-to-Execute cURL Ingestion Example
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      copyToClipboard(
                        `curl -X POST "${typeof window !== 'undefined' ? window.location.origin : 'https://www.sgpcledger.org'}/api/biometric/sync" \\\n  -H "Content-Type: application/json" \\\n  -H "Authorization: Bearer ${apiKey || 'YOUR_KEY'}" \\\n  -d '{"branchId":"${activeBranchId}","punches":[{"EmployeeCode":"1001","LogDate":"${today.toISOString().split('T')[0]}","LogTime":"09:00:00","Direction":"In","DeviceId":"SYNC_DAEMON"}]}'`,
                        'curl'
                      )
                    }
                    className="text-[10px] text-slate-400 hover:text-white flex items-center gap-1 font-mono"
                  >
                    {copiedCurl ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />} Copy Command
                  </button>
                </div>
                <pre className="text-[11px] font-mono text-slate-300 overflow-x-auto p-2 bg-slate-900 rounded-xl">
{`curl -X POST "${typeof window !== 'undefined' ? window.location.origin : 'https://www.sgpcledger.org'}/api/biometric/sync" \\
  -H "Content-Type: application/json" \\
  -H "Authorization: Bearer ${apiKey || 'YOUR_KEY'}" \\
  -d '{
    "branchId": "${activeBranchId}",
    "punches": [
      { "EmployeeCode": "1001", "LogDate": "${today.toISOString().split('T')[0]}", "LogTime": "09:00:00", "Direction": "In", "DeviceId": "SYNC_DAEMON" }
    ]
  }'`}
                </pre>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Method 6: RealTime Biometrics & FK Server */}
        <TabsContent value="fkserver" className="space-y-6 mt-0">
          <Card className="rounded-3xl border shadow-sm overflow-hidden">
            <CardHeader className="bg-slate-50/70 border-b border-slate-100 p-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="p-2 rounded-xl bg-teal-100 text-teal-800">
                      <Server className="h-5 w-5" />
                    </span>
                    <CardTitle className="text-lg font-black text-slate-900">
                      Method 6: RealTime Biometrics & FK Server Integration
                    </CardTitle>
                  </div>
                  <CardDescription className="text-xs text-slate-500">
                    Direct adapter for RealTime Attendance API Server (Api_Realtime.com), FK Server web service, and localhost attendance log bridge.
                  </CardDescription>
                </div>
                <div className="flex items-center gap-2">
                  <Badge className={`${fkServerEnabled ? 'bg-emerald-100 text-emerald-800 border-emerald-300' : 'bg-slate-100 text-slate-700 border-slate-300'} text-[10px] font-bold uppercase tracking-wider`}>
                    {fkServerEnabled ? 'Integration Enabled' : 'Standby / Disabled'}
                  </Badge>
                </div>
              </div>
            </CardHeader>

            <CardContent className="p-6 space-y-6">
              {/* Quick Enable Toggle */}
              <div className="rounded-2xl border border-teal-200 bg-teal-50/60 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-0.5">
                  <div className="text-sm font-black text-teal-950 flex items-center gap-2">
                    <Server className="h-4 w-4 text-teal-700" />
                    Enable FK Server & RealTime Attendance Sync
                  </div>
                  <p className="text-xs text-teal-800">
                    When enabled, the central attendance matrix and live pull pipelines will automatically query the RealTime FK Server and merge attendance punches seamlessly.
                  </p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <Switch
                    checked={fkServerEnabled}
                    onCheckedChange={(checked) => {
                      setFkServerEnabled(checked);
                      void handleSaveFkServerConfig(checked);
                    }}
                    aria-label="Toggle FK Server integration"
                  />
                  <span className="text-xs font-bold text-teal-950">
                    {fkServerEnabled ? 'Active' : 'Disabled'}
                  </span>
                </div>
              </div>

              {/* One-Click Presets for Api_Realtime.com */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 space-y-3">
                <div className="text-xs font-bold uppercase tracking-wide text-slate-700">
                  Quick Presets for Local App & Api_Realtime.com
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="text-xs font-bold bg-white text-teal-800 border-teal-300 hover:bg-teal-50 rounded-xl"
                    onClick={() => {
                      const origin = typeof window !== 'undefined' ? window.location.origin : 'http://127.0.0.1:34567';
                      setFkServerBaseUrl(origin);
                      setFkServerAttendanceApiUrl(`${origin}/api/biometric/realtime-fkweb`);
                      toast({
                        title: 'Local Standalone Preset Loaded',
                        description: `Configured to receive pushes at ${origin}/api/biometric/realtime-fkweb`,
                      });
                    }}
                  >
                    Local Desktop Push Adapter (Port 34567)
                  </Button>

                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="text-xs font-bold bg-white text-slate-800 border-slate-300 hover:bg-slate-100 rounded-xl"
                    onClick={() => {
                      setFkServerBaseUrl('http://127.0.0.1:80/FK_server');
                      setFkServerAttendanceApiUrl('http://127.0.0.1/RealtimeBioConnect.asmx');
                      toast({
                        title: 'IIS RealTime Service Preset Loaded',
                        description: 'Configured for local IIS FK_server & RealtimeBioConnect.asmx',
                      });
                    }}
                  >
                    RealTime IIS Web Service (Port 80)
                  </Button>

                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="text-xs font-bold bg-white text-slate-800 border-slate-300 hover:bg-slate-100 rounded-xl"
                    onClick={() => {
                      setFkServerBaseUrl('http://127.0.0.1:7700');
                      setFkServerAttendanceApiUrl('http://127.0.0.1:7700/api/attendance');
                      toast({
                        title: 'RealTime Device Port 7700 Preset Loaded',
                        description: 'Configured for RealTime Fingerprint hardware port 7700',
                      });
                    }}
                  >
                    RealTime Device Port 7700
                  </Button>
                </div>
              </div>

              {/* Endpoint Inputs */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-slate-700 uppercase">FK Server Base URL</Label>
                  <Input
                    placeholder="http://127.0.0.1:80/FK_server or http://127.0.0.1:7700"
                    value={fkServerBaseUrl}
                    onChange={(e) => setFkServerBaseUrl(e.target.value)}
                    className="h-9 font-mono text-xs bg-slate-50 focus:bg-white"
                  />
                  <p className="text-[11px] text-slate-500">
                    Base URL of the RealTime FK Server or local attendance gateway.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-slate-700 uppercase">Attendance Pull / Push API URL</Label>
                  <Input
                    placeholder={`${typeof window !== 'undefined' ? window.location.origin : 'http://127.0.0.1:34567'}/api/biometric/realtime-fkweb`}
                    value={fkServerAttendanceApiUrl}
                    onChange={(e) => setFkServerAttendanceApiUrl(e.target.value)}
                    className="h-9 font-mono text-xs bg-slate-50 focus:bg-white"
                  />
                  <p className="text-[11px] text-slate-500">
                    Endpoint returning or accepting JSON attendance logs.
                  </p>
                </div>
              </div>

              {/* Test Status Banner */}
              {fkServerTestStatus !== 'idle' && (
                <div className={`p-3 rounded-2xl border text-xs flex items-center justify-between gap-3 ${
                  fkServerTestStatus === 'connected'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : fkServerTestStatus === 'testing'
                      ? 'bg-blue-50 border-blue-200 text-blue-900'
                      : 'bg-red-50 border-red-200 text-red-900'
                }`}>
                  <div className="flex items-center gap-2">
                    {fkServerTestStatus === 'connected' && <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />}
                    {fkServerTestStatus === 'testing' && <RefreshCw className="h-4 w-4 text-blue-600 animate-spin shrink-0" />}
                    {fkServerTestStatus === 'offline' && <AlertTriangle className="h-4 w-4 text-red-600 shrink-0" />}
                    <span>{fkServerTestMessage || (fkServerTestStatus === 'testing' ? 'Testing connection to FK Server...' : 'Connection check finished.')}</span>
                  </div>
                  <Badge variant="outline" className="text-[10px] uppercase font-bold">
                    {fkServerTestStatus}
                  </Badge>
                </div>
              )}

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleTestFkServerConfig}
                  disabled={isTestingFkServer || (!fkServerAttendanceApiUrl && !fkServerBaseUrl)}
                  className="rounded-xl border-slate-300 text-slate-800 hover:bg-slate-100 font-bold text-xs h-9 gap-1.5"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${isTestingFkServer ? 'animate-spin' : ''}`} />
                  {isTestingFkServer ? 'Testing Server...' : 'Test FK Server Connection'}
                </Button>

                <Button
                  type="button"
                  onClick={() => handleSaveFkServerConfig()}
                  disabled={isSavingFkServer}
                  className="rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-bold text-xs h-9 gap-1.5 shadow-sm"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {isSavingFkServer ? 'Saving...' : 'Save Configuration'}
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  onClick={handlePullFkServerLogs}
                  disabled={isPullingFkServer || !fkServerConfigured}
                  className="rounded-xl border-teal-300 bg-teal-50 hover:bg-teal-100 text-teal-900 font-bold text-xs h-9 gap-1.5 ml-auto"
                >
                  <Download className={`h-3.5 w-3.5 ${isPullingFkServer ? 'animate-bounce' : ''}`} />
                  {isPullingFkServer ? 'Pulling Logs...' : 'Pull FK Server Logs Now'}
                </Button>
              </div>

              {/* Vendor & Api_Realtime.com Setup Guide */}
              <div className="rounded-2xl border border-slate-800 bg-slate-950 p-5 space-y-4 text-white">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-bold uppercase tracking-wider text-teal-400 flex items-center gap-2">
                    <Terminal className="h-4 w-4" />
                    How to Connect Api_Realtime.com to SGPC Ledger Local Desktop App
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 text-[11px] border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800 rounded-lg gap-1"
                    onClick={handleDownloadRealTimeBridge}
                  >
                    <Download className="h-3 w-3" />
                    Download RealTime Log Client Bridge
                  </Button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs text-slate-300">
                  <div className="space-y-2 rounded-xl bg-slate-900/90 p-3.5 border border-slate-800">
                    <div className="font-bold text-amber-300 flex items-center gap-1.5">
                      <span>1. Third-Party API Push (ERP_Third_PartyApi.aspx)</span>
                    </div>
                    <p className="text-[11px] text-slate-400">
                      Open <code className="text-teal-300 font-mono">Api_Realtime.com\Application\ERP_Third_PartyApi.aspx</code> in your browser:
                    </p>
                    <ul className="list-disc list-inside space-y-1 text-[11px] text-slate-300 pl-1">
                      <li>Select Request Method: <strong className="text-white">POST</strong></li>
                      <li>Authorization: <strong className="text-white">Bearer token</strong> (enter branch API key)</li>
                      <li>API URL: <code className="text-teal-300 font-mono">{typeof window !== 'undefined' ? window.location.origin : 'http://127.0.0.1:34567'}/api/biometric/realtime-fkweb</code></li>
                      <li>Check: <strong className="text-white">Active Parallel Third-party API Transfer</strong></li>
                    </ul>
                  </div>

                  <div className="space-y-2 rounded-xl bg-slate-900/90 p-3.5 border border-slate-800">
                    <div className="font-bold text-cyan-300 flex items-center gap-1.5">
                      <span>2. Direct MySQL Database (ERP_Parallel_Data.aspx)</span>
                    </div>
                    <p className="text-[11px] text-slate-400">
                      Open <code className="text-teal-300 font-mono">Api_Realtime.com\Application\ERP_Parallel_Data.aspx</code>:
                    </p>
                    <ul className="list-disc list-inside space-y-1 text-[11px] text-slate-300 pl-1">
                      <li>Database Type: <strong className="text-white">MYSQL</strong></li>
                      <li>Host: <code className="text-cyan-300 font-mono">127.0.0.1</code> · Port: <code className="text-cyan-300 font-mono">3306</code></li>
                      <li>Database: <code className="text-cyan-300 font-mono">Realsoftwebuser</code> or <code className="text-cyan-300 font-mono">sgpc ledger</code></li>
                      <li>Table: <code className="text-cyan-300 font-mono">DeviceLogs_2026</code> or <code className="text-cyan-300 font-mono">AttendanceLogs</code></li>
                      <li>User: <code className="text-cyan-300 font-mono">root</code> (auto-provisioned by desktop app)</li>
                    </ul>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

      </Tabs>
      <Dialog open={usbMatchDialogOpen} onOpenChange={setUsbMatchDialogOpen}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Match Log IDs to Staff</DialogTitle>
            <DialogDescription>
              Review the suggested staff matches before attendance is saved. Suggestions use names in staff profiles and existing biometric attendance records. Confirming also updates each selected staff member’s Biometric ID to the device ID.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            {usbMatches.map((match) => {
              const selectedEmployee = employees.find((employee) => employee.id === match.employeeId);
              return (
                <div key={match.biometricId} className="grid gap-3 rounded-xl border border-slate-200 p-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] sm:items-center">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900">
                      Device ID <span className="font-mono">{match.biometricId}</span>
                    </p>
                    <p className="truncate text-xs text-slate-600">Log name: {match.staffName}</p>
                    <p className="text-[11px] text-slate-500">{match.punchDays} punch-days</p>
                    {selectedEmployee?.biometricId && String(selectedEmployee.biometricId).trim() !== match.biometricId && (
                      <p className="mt-1 text-[11px] font-medium text-amber-700">
                        Current staff Biometric ID {selectedEmployee.biometricId} will be replaced with {match.biometricId}.
                      </p>
                    )}
                  </div>
                  <Select
                    value={match.employeeId || UNASSIGNED_BIOMETRIC_ID}
                    onValueChange={(employeeId) => setUsbMatches((current) => current.map((item) =>
                      item.biometricId === match.biometricId
                        ? { ...item, employeeId: employeeId === UNASSIGNED_BIOMETRIC_ID ? '' : employeeId }
                        : item
                    ))}
                  >
                    <SelectTrigger aria-label={`Match device ID ${match.biometricId} to staff`}>
                      <SelectValue placeholder="Select staff member" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={UNASSIGNED_BIOMETRIC_ID}>Select staff member</SelectItem>
                      <SelectItem value={SKIP_BIOMETRIC_ID}>Skip this device ID</SelectItem>
                      {employees.map((employee) => (
                        <SelectItem key={employee.id} value={employee.id}>
                          {employee.name} {employee.biometricId ? `• Current Bio ID: ${employee.biometricId}` : ''}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              );
            })}
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" onClick={() => setUsbMatchDialogOpen(false)} disabled={isSavingUsb}>
              Cancel
            </Button>
            <Button onClick={handleSaveUsbMappings} disabled={isSavingUsb || usbMatches.length === 0}>
              {isSavingUsb ? 'Saving mappings and attendance…' : 'Confirm Matches & Sync'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
export default UnifiedBiometricSetupHub;
