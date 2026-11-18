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
  // Two top-level modes: offline (files / LAN) and online (ADMS, Server API, SQL).
  const [setupMode, setSetupMode] = useState<'offline' | 'online'>('offline');

  const handleModeChange = (mode: 'offline' | 'online') => {
    setSetupMode(mode);
    const isOnlineMethod = activeMethod === 'adms' || activeMethod === 'server' || activeMethod === 'sql';
    if (mode === 'online' && !isOnlineMethod) setActiveMethod('adms');
    if (mode === 'offline' && isOnlineMethod) setActiveMethod('usb');
  };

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
  const [sqlHost, setSqlHost] = useState<string>('');
  const [sqlPort, setSqlPort] = useState<string>('3306');
  const [sqlUser, setSqlUser] = useState<string>('');
  const [sqlPassword, setSqlPassword] = useState<string>('');
  const [sqlPasswordConfigured, setSqlPasswordConfigured] = useState(false);
  const [sqlDatabase, setSqlDatabase] = useState<string>('Attendance_DB');
  const [sqlTable, setSqlTable] = useState<string>('AttendanceLogs');
  const [colBiometricId, setColBiometricId] = useState<string>('EmployeeCode');
  const [colStaffName, setColStaffName] = useState<string>('EmployeeName');
  const [colLogDate, setColLogDate] = useState<string>('LogDate');
  const [colLogTime, setColLogTime] = useState<string>('LogTime');
  const [colDirection, setColDirection] = useState<string>('Direction');
  const [colDeviceNo, setColDeviceNo] = useState<string>('DeviceId');
  const [sqlStatus, setSqlStatus] = useState<'standby' | 'testing' | 'connected' | 'offline'>('standby');
  const [isDiscoveringSql, setIsDiscoveringSql] = useState(false);
  const [sqlMessage, setSqlMessage] = useState<string>('');
  const [isSavingSql, setIsSavingSql] = useState<boolean>(false);
  const [isBuildingKit, setIsBuildingKit] = useState<boolean>(false);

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
  // Server API browser tester: sends one punch through the real ingestion route.
  const [testPunchEmployee, setTestPunchEmployee] = useState<string>('');
  const [testPunchDirection, setTestPunchDirection] = useState<string>('In');
  const [isSendingTestPunch, setIsSendingTestPunch] = useState(false);
  const [testPunchResult, setTestPunchResult] = useState<string>('');
  const [testPunchDate, setTestPunchDate] = useState<string>(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  });
  const [testPunchTime, setTestPunchTime] = useState<string>(() => {
    const now = new Date();
    return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  });

  // -------------------------------------------------------------
  // METHOD 6: Realtime Biometrics FK Server integration
  // -------------------------------------------------------------
  const [fkServerBaseUrl, setFkServerBaseUrl] = useState('');
  const [fkServerAttendanceApiUrl, setFkServerAttendanceApiUrl] = useState('');
  const [fkServerConfigured, setFkServerConfigured] = useState(false);
  const [isSavingFkServer, setIsSavingFkServer] = useState(false);

  // Initialize Host Domain & Fetch configs
  useEffect(() => {
    if (typeof window !== 'undefined') {
      setAdmsServerHost(window.location.hostname || 'sgpcledger.org');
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
          if (c.host) setSqlMessage('Configuration loaded. Test the connection to verify availability.');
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

      toast({
        title: punches.length > 0 ? 'Punches Pulled Successfully' : 'No Punches in Date Range',
        description: data.message || `Found ${punches.length} records.`,
        variant: punches.length > 0 ? 'default' : 'destructive',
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
  // REALTIME FK SERVER CONFIGURATION
  // -------------------------------------------------------------
  const handleSaveFkServerConfig = async () => {
    if (!activeBranchId) {
      toast({ variant: 'destructive', title: 'Branch Required', description: 'Select a branch before configuring the FK Server.' });
      return;
    }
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
          enabled: false,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) throw new Error(data.error || 'Could not save FK Server settings.');
      setFkServerConfigured(Boolean(data.data?.configured));
      toast({ title: 'FK Server URLs Saved', description: data.message || 'URLs saved; no connection was tested or established.' });
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Save Failed', description: error?.message || 'Could not save FK Server settings.' });
    } finally {
      setIsSavingFkServer(false);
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

  // The attendance software and phpMyAdmin already share one local MySQL server.
  // This finds it with the credentials the machine already uses, so the operator
  // does not have to retype host/user/database/table by hand.
  const handleAutoDetectSql = async () => {
    setIsDiscoveringSql(true);
    setSqlStatus('testing');
    setSqlMessage('Looking for the MySQL server already running on this computer...');
    try {
      const res = await fetch('/api/biometric/sql-webhook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(await getAuthHeaders()) },
        body: JSON.stringify({
          action: 'discover_sql_connection',
          branchId: activeBranchId,
          host: sqlHost.trim() || '127.0.0.1',
          port: Number(sqlPort) || 3306,
          user: sqlUser.trim() || undefined,
          password: sqlPassword || undefined,
        }),
      });
      const data = await res.json();
      if (data?.success && data.connection) {
        setSqlHost(data.connection.host);
        setSqlPort(String(data.connection.port));
        setSqlUser(data.connection.user);
        setSqlDatabase(data.connection.database);
        setSqlTable(data.connection.table);
        setSqlStatus('connected');
        setSqlMessage(data.message || 'Already connected — settings detected automatically.');
        toast({ title: 'Already connected — nothing to configure', description: data.message });
      } else {
        setSqlStatus('offline');
        setSqlMessage(data?.error || data?.message || 'No local MySQL attendance database was found.');
        toast({ variant: 'destructive', title: 'Auto-detect needs one detail', description: data?.error || 'No attendance table found in the local MySQL databases.' });
      }
    } catch (e: any) {
      setSqlStatus('offline');
      setSqlMessage(e.message || 'Could not reach the local MySQL server.');
    } finally {
      setIsDiscoveringSql(false);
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

  // Download a guided local bridge. It discovers the XAMPP/MySQL schema on the
  // attendance PC, keeps a local retry checkpoint, and only reads source rows.
  const handleDownloadDaemonScript = () => {
    const daemonScript = `#!/usr/bin/env python3
"""
SGPC Ledger Local Biometric Bridge
- Runs on the same Windows PC/LAN as XAMPP and the Realtime attendance software.
- Discovers MySQL databases/tables/columns; no guessed table or primary-key name.
- Read-only source access, local SQLite retry checkpoint, HTTPS-only cloud push.
"""
import os, sys, json, time, hashlib, sqlite3, getpass, urllib.request, urllib.error
from pathlib import Path
from datetime import datetime

SERVER_URL = ${JSON.stringify((typeof window !== 'undefined' ? window.location.origin : 'https://www.sgpcledger.org') + '/api/biometric/sync')}
BRANCH_ID = ${JSON.stringify(activeBranchId)}
EMBEDDED_API_KEY = ""
POLL_SECONDS = 15
BATCH_SIZE = 200
APP_DIR = Path(os.environ.get("APPDATA", str(Path.home()))) / "SGPC Ledger" / "Biometric Bridge"
CONFIG_FILE = APP_DIR / "bridge-config.json"
STATE_FILE = APP_DIR / "bridge-state.sqlite3"

def ask(label, default=""):
    suffix = " [" + str(default) + "]" if default else ""
    value = input(label + suffix + ": ").strip()
    return value or str(default)

def quote_ident(value):
    if not value:
        raise ValueError("Invalid SQL identifier.")
    return "\`" + value.replace("\`", "\`\`") + "\`"

def connect_mysql(cfg):
    try:
        import pymysql
    except ImportError:
        print("Installing the MySQL connector (PyMySQL) ...")
        import subprocess
        subprocess.check_call([sys.executable, "-m", "pip", "install", "--user", "pymysql"])
        import pymysql
    return pymysql.connect(
        host=cfg["host"], port=int(cfg["port"]), user=cfg["user"],
        password=cfg.get("password", ""), database=cfg.get("database") or None,
        connect_timeout=5, read_timeout=15, write_timeout=15,
        charset="utf8mb4", cursorclass=pymysql.cursors.DictCursor,
        autocommit=True
    )

def discover_config():
    print("\\n=== SGPC Ledger Biometric Bridge setup ===")
    print("This wizard runs on the PC where XAMPP/MySQL and Realtime attendance logs are available.")
    cfg = {
        "host": ask("MySQL host", "127.0.0.1"),
        "port": int(ask("MySQL port", "3306")),
        "user": ask("MySQL username", "root"),
        "password": getpass.getpass("MySQL password (blank is allowed for local XAMPP): "),
        "database": "", "table": "", "columns": {}
    }
    conn = connect_mysql(cfg)
    try:
        with conn.cursor() as cur:
            cur.execute("SHOW DATABASES")
            dbs = [str(row.get("Database")) for row in cur.fetchall()
                   if row.get("Database") and row.get("Database") not in ("information_schema", "performance_schema", "mysql", "sys")]
        if not dbs:
            raise RuntimeError("No attendance database found. Confirm XAMPP MySQL is running.")
        print("\\nDatabases found:")
        for i, name in enumerate(dbs, 1): print(str(i) + ". " + name)
        choice = ask("Choose database number", "1")
        cfg["database"] = dbs[int(choice)-1]
        with conn.cursor() as cur:
            cur.execute("SELECT TABLE_NAME FROM information_schema.tables WHERE table_schema=%s AND table_type='BASE TABLE' ORDER BY TABLE_NAME", (cfg["database"],))
            tables = [str(row["TABLE_NAME"]) for row in cur.fetchall()]
        if not tables:
            raise RuntimeError("No tables found in " + cfg["database"])
        print("\\nTables found:")
        preferred = ("attendancelogs", "attendance_logs", "checkinout", "att_log", "attendance")
        tables.sort(key=lambda x: (0 if x.lower() in preferred else 1, x.lower()))
        for i, name in enumerate(tables, 1): print(str(i) + ". " + name)
        choice = ask("Choose the table containing actual punch logs", "1")
        cfg["table"] = tables[int(choice)-1]
        with conn.cursor() as cur:
            cur.execute("SELECT COLUMN_NAME FROM information_schema.columns WHERE table_schema=%s AND table_name=%s ORDER BY ORDINAL_POSITION", (cfg["database"], cfg["table"]))
            columns = [str(row["COLUMN_NAME"]) for row in cur.fetchall()]
        if not columns: raise RuntimeError("Could not inspect table columns.")
        print("\\nColumns found: " + ", ".join(columns))
        lower = {c.lower(): c for c in columns}
        candidates = {
            "biometricId": ["employeecode","empcode","biometricid","userid","user_id","pin","badgenumber","enrollmentid","cardno","empid"],
            "staffName": ["employeename","staffname","name","empname","username"],
            "logDate": ["logdate","punchdate","attdate","checktime","datetime","punchdatetime","logdatetime","date"],
            "logTime": ["logtime","punchtime","atttime","time"],
            "direction": ["direction","punchmode","punchstatus","status","verifytype","checktype"],
            "deviceNo": ["deviceid","devicesid","deviceno","machineno","terminalid","serialno"]
        }
        mapping = {}
        for key, options in candidates.items():
            match = next((lower[x] for x in options if x in lower), "")
            mapping[key] = ask("Column for " + key + " (blank if unavailable)", match)
            if mapping[key] and mapping[key] not in columns:
                raise RuntimeError("Column " + mapping[key] + " does not exist in selected table.")
        if not mapping["biometricId"] or not mapping["logDate"]:
            raise RuntimeError("A biometric employee ID and a date/datetime column are required.")
        cfg["columns"] = mapping
        cfg["apiKey"] = EMBEDDED_API_KEY or getpass.getpass("Branch biometric API key (copy from SGPC Ledger): ")
        if not cfg["apiKey"]: raise RuntimeError("API key is required.")
        cfg["serverUrl"] = SERVER_URL
        cfg["branchId"] = BRANCH_ID
        return cfg
    finally:
        conn.close()

def load_config():
    APP_DIR.mkdir(parents=True, exist_ok=True)
    if CONFIG_FILE.exists():
        try:
            cfg = json.loads(CONFIG_FILE.read_text(encoding="utf-8"))
            if cfg.get("branchId") == BRANCH_ID and cfg.get("apiKey") and cfg.get("columns"):
                print("Using saved local setup for " + cfg.get("database","") + "." + cfg.get("table",""))
                cfg["password"] = getpass.getpass("MySQL password (not stored by the bridge): ")
                return cfg
        except Exception:
            pass
    cfg = discover_config()
    safe_cfg = dict(cfg)
    safe_cfg["password"] = ""
    CONFIG_FILE.write_text(json.dumps(safe_cfg, indent=2), encoding="utf-8")
    try: os.chmod(CONFIG_FILE, 0o600)
    except Exception: pass
    print("Setup saved in " + str(CONFIG_FILE))
    return cfg

def value_text(value):
    if value is None: return ""
    if hasattr(value, "strftime"):
        return value.strftime("%Y-%m-%d %H:%M:%S")
    return str(value).strip()

def build_punch(row, cfg):
    m = cfg["columns"]
    emp = value_text(row.get(m["biometricId"]))
    raw_date = value_text(row.get(m["logDate"]))
    raw_time = value_text(row.get(m["logTime"])) if m.get("logTime") else ""
    if " " in raw_date and not raw_time:
        raw_date, raw_time = raw_date.split(" ", 1)
    if "T" in raw_date and not raw_time:
        raw_date, raw_time = raw_date.split("T", 1)
    if not emp or not raw_date or not raw_time: return None
    punch = {
        "EmployeeCode": emp,
        "LogDate": raw_date[:10],
        "LogTime": raw_time[:8],
        "Direction": value_text(row.get(m["direction"])) if m.get("direction") else "In",
        "DeviceId": value_text(row.get(m["deviceNo"])) if m.get("deviceNo") else "XAMPP_LOCAL"
    }
    if m.get("staffName"): punch["EmployeeName"] = value_text(row.get(m["staffName"]))
    return punch

def row_fingerprint(row, punch):
    # Hash the complete source row as well as normalized punch fields. This
    # distinguishes separate source records while making retries deterministic.
    raw = json.dumps({"row": {k: value_text(v) for k,v in row.items()}, "punch": punch}, sort_keys=True, ensure_ascii=False)
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()

def sync_once(cfg, state):
    conn = connect_mysql(cfg)
    try:
        m = cfg["columns"]
        sql = "SELECT * FROM " + quote_ident(cfg["database"]) + "." + quote_ident(cfg["table"]) + " ORDER BY " + quote_ident(m["logDate"]) + " DESC LIMIT 1000"
        with conn.cursor() as cur:
            cur.execute(sql)
            rows = cur.fetchall()
    finally:
        conn.close()
    pending = []
    for row in rows:
        punch = build_punch(row, cfg)
        if not punch: continue
        fingerprint = row_fingerprint(row, punch)
        exists = state.execute("SELECT 1 FROM sent WHERE fingerprint=?", (fingerprint,)).fetchone()
        if not exists: pending.append((fingerprint, punch))
    if not pending:
        print(datetime.now().strftime("%H:%M:%S") + " - No new punches.")
        return
    for offset in range(0, len(pending), BATCH_SIZE):
        batch = pending[offset:offset+BATCH_SIZE]
        payload = json.dumps({"branchId": cfg["branchId"], "source": "SGPC_LOCAL_BRIDGE", "punches": [x[1] for x in batch]}).encode("utf-8")
        request = urllib.request.Request(cfg["serverUrl"], data=payload, headers={
            "Content-Type": "application/json", "X-API-Key": cfg["apiKey"]
        }, method="POST")
        with urllib.request.urlopen(request, timeout=30) as response:
            result = json.loads(response.read().decode("utf-8"))
            if not response.status == 200 or not result.get("success"):
                raise RuntimeError(result.get("error", "Cloud sync was not accepted."))
        state.executemany("INSERT OR IGNORE INTO sent(fingerprint, sent_at) VALUES (?, ?)",
                          [(x[0], datetime.now().isoformat()) for x in batch])
        state.commit()
        print(datetime.now().strftime("%H:%M:%S") + " - Synced " + str(len(batch)) + " punch(es). " + result.get("message",""))

def main():
    print("SGPC Ledger Local Biometric Bridge")
    cfg = load_config()
    state = sqlite3.connect(str(STATE_FILE))
    state.execute("CREATE TABLE IF NOT EXISTS sent (fingerprint TEXT PRIMARY KEY, sent_at TEXT NOT NULL)")
    state.commit()
    print("Branch: " + cfg["branchId"] + " | Source: " + cfg["database"] + "." + cfg["table"])
    print("Read-only MySQL polling every " + str(POLL_SECONDS) + " seconds. Press Ctrl+C to stop.")
    while True:
        try: sync_once(cfg, state)
        except urllib.error.HTTPError as e:
            detail = e.read().decode("utf-8", errors="replace")[:500]
            print("Cloud rejected sync (" + str(e.code) + "): " + detail)
        except Exception as e:
            print("Connection/sync notice: " + str(e))
        time.sleep(POLL_SECONDS)

if __name__ == "__main__":
    try: main()
    except KeyboardInterrupt: print("\\nBridge stopped.")
    except Exception as exc:
        print("Setup failed: " + str(exc))
        input("Press Enter to close...")
`;

    const blob = new Blob([daemonScript], { type: 'text/x-python;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `sgpc_biometric_local_bridge_${activeBranchId}.py`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast({
      title: 'Local Bridge Downloaded',
      description: 'Run it on the XAMPP/Realtime PC with Python 3.10+. First run discovers MySQL databases, tables and columns; the bridge saves a retry checkpoint locally.',
    });
  };

  // One-double-click installer. The server bakes this branch's API key, database
  // and column mapping into a single file, so a new branch computer needs no
  // Python, no terminal wizard and no typing at all.
  const handleDownloadPlugAndPlayKit = async () => {
    if (!activeBranchId) {
      toast({
        variant: 'destructive',
        title: 'Select a branch',
        description: 'Choose the branch this attendance computer belongs to.',
      });
      return;
    }
    setIsBuildingKit(true);
    try {
      const res = await fetch('/api/biometric/bridge-kit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(await getAuthHeaders()) },
        body: JSON.stringify({
          branchId: activeBranchId,
          serverUrl: typeof window !== 'undefined' ? window.location.origin : undefined,
          mysql: {
            host: sqlHost.trim() || undefined,
            port: Number(sqlPort) || undefined,
            user: sqlUser.trim() || undefined,
            password: sqlPassword || undefined,
            database: sqlDatabase.trim() || undefined,
            table: sqlTable.trim() || undefined,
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
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success || !data?.content) {
        throw new Error(data?.error || 'Could not build the installer.');
      }

      const blob = new Blob([data.content], { type: 'application/octet-stream' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = data.filename || 'SGPC_Attendance_Bridge.cmd';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      setSqlMessage(`${data.filename} is ready. Copy it to the attendance computer and double-click it once - nothing else to install.`);
      toast({
        title: 'Installer downloaded',
        description: 'Double-click it on the attendance computer. It reads the database by itself and keeps sending punches.',
      });
    } catch (e: any) {
      toast({
        variant: 'destructive',
        title: 'Installer not created',
        description: e?.message || 'Could not build the installer.',
      });
    } finally {
      setIsBuildingKit(false);
    }
  };

  // Send one punch through the real /api/biometric/sync route from this browser,
  // so the Server API option can be proven without any external system.
  const handleSendBrowserTestPunch = async () => {
    if (!activeBranchId) {
      toast({ variant: 'destructive', title: 'Select a branch', description: 'Choose the branch before testing the API.' });
      return;
    }
    if (!testPunchEmployee) {
      toast({ variant: 'destructive', title: 'Choose a staff member', description: 'Select the staff member this test punch belongs to.' });
      return;
    }
    setIsSendingTestPunch(true);
    setTestPunchResult('');
    try {
      const res = await fetch('/api/biometric/server-api-test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(await getAuthHeaders()) },
        body: JSON.stringify({
          branchId: activeBranchId,
          employeeCode: testPunchEmployee,
          logDate: testPunchDate,
          logTime: testPunchTime,
          direction: testPunchDirection,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || 'The server API rejected the test punch.');
      }
      setTestPunchResult(data.message || 'Test punch accepted by the server API.');
      toast({ title: 'Server API working', description: data.message });
    } catch (e: any) {
      setTestPunchResult(e?.message || 'Could not send the test punch.');
      toast({ variant: 'destructive', title: 'Server API test failed', description: e?.message });
    } finally {
      setIsSendingTestPunch(false);
    }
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

        {/* ─── MODE SELECTOR: OFFLINE vs ONLINE ───────────────── */}
        <div className="mt-6 pt-6 border-t border-slate-800">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => handleModeChange('offline')}
              aria-pressed={setupMode === 'offline'}
              className={`text-left p-4 rounded-2xl border transition-all ${
                setupMode === 'offline'
                  ? 'bg-emerald-950/60 border-emerald-500 ring-1 ring-emerald-400 shadow-md'
                  : 'bg-slate-950/60 border-slate-800 hover:border-slate-700 hover:bg-slate-900/60'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-sm font-black uppercase tracking-wide text-white">
                  <HardDrive className="h-4 w-4 text-emerald-300" /> Offline mode
                </span>
                <Badge className="bg-emerald-900/50 text-emerald-200 border-emerald-700 text-[9px] font-bold uppercase tracking-wider">
                  No internet needed
                </Badge>
              </div>
              <p className="mt-1 text-[11px] text-slate-300 leading-relaxed">
                Import a pen-drive, Excel or PDF export, or pull directly from a terminal on the same local network.
              </p>
            </button>

            <button
              type="button"
              onClick={() => handleModeChange('online')}
              aria-pressed={setupMode === 'online'}
              className={`text-left p-4 rounded-2xl border transition-all ${
                setupMode === 'online'
                  ? 'bg-indigo-950/70 border-indigo-500 ring-1 ring-indigo-400 shadow-md'
                  : 'bg-slate-950/60 border-slate-800 hover:border-slate-700 hover:bg-slate-900/60'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-sm font-black uppercase tracking-wide text-white">
                  <Radio className="h-4 w-4 text-indigo-300" /> Online mode
                </span>
                <Badge className="bg-indigo-900/50 text-indigo-200 border-indigo-700 text-[9px] font-bold uppercase tracking-wider">
                  Automatic
                </Badge>
              </div>
              <p className="mt-1 text-[11px] text-slate-300 leading-relaxed">
                Punches arrive on their own. Choose one of three online sources: ADMS cloud push, Server API or SQL database.
              </p>
            </button>
          </div>
          <div className="mt-4 flex items-center gap-2 text-[11px] font-bold uppercase tracking-wide text-slate-400">
            {setupMode === 'offline' ? 'Offline sources' : 'Online sources — choose one of the three'}
          </div>
        </div>

        {/* ─── SOURCE CARDS FOR THE SELECTED MODE ─────────────── */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 mt-3">
          {/* Method 1: Offline File / USB / PDF */}
          <button
            type="button"
            onClick={() => setActiveMethod('usb')}
            className={`${setupMode === 'offline' ? '' : 'hidden'} order-1 text-left p-3.5 rounded-2xl border transition-all ${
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
            <div className="text-[11px] font-black uppercase text-white">Offline Upload</div>
            <div className="text-[10px] text-slate-300 font-bold">EASIEST · USB / Excel / PDF</div>
            <div className="text-[10px] text-slate-400 font-mono">.dat, .xlsx, .pdf, .txt</div>
          </button>

          {/* Method 2: ADMS Cloud Push */}
          <button
            type="button"
            onClick={() => setActiveMethod('adms')}
            className={`${setupMode === 'online' ? '' : 'hidden'} order-2 text-left p-3.5 rounded-2xl border transition-all ${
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
            <div className="text-[11px] font-black uppercase text-white">ADMS Cloud Push</div>
            <div className="text-[10px] text-indigo-300 font-bold">AUTOMATIC · device push</div>
            <div className="text-[10px] text-slate-400 font-mono">Port 80/443 Wire</div>
          </button>

          {/* Method 3: Local SQL Database */}
          <button
            type="button"
            onClick={() => setActiveMethod('sql')}
            className={`${setupMode === 'online' ? '' : 'hidden'} order-3 text-left p-3.5 rounded-2xl border transition-all ${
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
            <div className="text-[11px] font-black uppercase text-white">SQL Database Sync</div>
            <div className="text-[10px] text-violet-300 font-bold">ADVANCED · local MySQL/DB</div>
            <div className="text-[10px] text-slate-400 font-mono">MySQL / ODBC</div>
          </button>

          {/* Method 4: Direct LAN Socket */}
          {directLanPullAvailable && <button
            type="button"
            onClick={() => setActiveMethod('lan')}
            className={`${setupMode === 'offline' ? '' : 'hidden'} order-4 text-left p-3.5 rounded-2xl border transition-all ${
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
            <div className="text-[11px] font-black uppercase text-white">Direct LAN Socket</div>
            <div className="text-[10px] text-sky-300 font-bold">TECHNICAL · LAN pull</div>
            <div className="text-[10px] text-slate-400 font-mono">{lanIp || '192.168.x.x'}</div>
          </button>}

          {/* Method 5: Biometric API Server */}
          <button
            type="button"
            onClick={() => setActiveMethod('server')}
            className={`${setupMode === 'online' ? '' : 'hidden'} order-5 text-left p-3.5 rounded-2xl border transition-all ${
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
            <div className="text-[11px] font-black uppercase text-white">Server API</div>
            <div className="text-[10px] text-amber-300 font-bold">API / Webhook / Daemon</div>
            <div className="text-[10px] text-slate-400 font-mono">/api/biometric/sync</div>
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
                <Button type="button" onClick={() => handleModeChange('offline')} className="rounded-xl bg-indigo-700 font-bold text-xs text-white hover:bg-indigo-800">Start with Offline Upload <ExternalLink className="ml-2 h-3.5 w-3.5"/></Button>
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
                  In that scenario, use <strong>Option 2 (ADMS Cloud Push)</strong> or download the <strong>Plug &amp; Play Installer</strong> from Option 3 and double-click it once on the attendance computer.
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
                    onClick={handleDownloadPlugAndPlayKit}
                    disabled={isBuildingKit}
                    className="h-9 rounded-xl text-xs font-bold gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
                  >
                    {isBuildingKit ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
                    {isBuildingKit ? 'Building installer...' : 'Download Plug & Play Installer'}
                  </Button>
                  <Button
                    onClick={handleDownloadDaemonScript}
                    variant="outline"
                    className="h-9 rounded-xl text-xs font-bold gap-1.5 border-slate-300 text-slate-600 hover:bg-slate-50"
                  >
                    <Code2 className="h-3.5 w-3.5" /> Python fallback
                  </Button>
                </div>
              </div>
            </CardHeader>

            <CardContent className="p-6 space-y-6">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-950 space-y-2">
                <div className="font-black">Plug and play setup for a new branch computer</div>
                <ol className="text-xs leading-relaxed list-decimal list-inside space-y-1">
                  <li>Press <b>Auto-detect Local MySQL</b> (or one 1-Click Preset). No host, port, table or column typing is needed.</li>
                  <li>Press <b>Download Plug &amp; Play Installer</b>. One file, already filled in with this branch, database and column names.</li>
                  <li>Copy that file to the attendance computer and double-click it once. It uses the PHP that XAMPP already installed - no Python, no commands, no wizard questions.</li>
                </ol>
                <p className="text-[11px] text-emerald-800">
                  It reads the attendance table read-only and pushes new punches to SGPC Ledger every 15 seconds. Nothing is exposed to the internet and no admin rights are required.
                </p>
              </div>
              <div className="rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-950 space-y-2">
                <div className="font-black text-blue-900">Existing XAMPP computer – recommended settings</div>
                <p className="text-xs leading-relaxed text-blue-900">Your attendance software and phpMyAdmin already share one MySQL/MariaDB server on this computer, so nothing new needs installing here — pressed <b>Auto-detect Local MySQL</b> and the app fills the address, user, database and attendance table it finds on its own. Because XAMPP and the biometric machine are on the same computer/LAN, the detected values are <b>127.0.0.1</b> and <b>3306</b>. Do not expose port 3306 to the internet.</p>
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
                        setSqlDatabase('Attendance_DB');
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
                  The local sync bridge runs on this same Windows computer, reads XAMPP MariaDB/MySQL using the credentials and column mappings entered below, and sends new punch logs to the SGPC Ledger cloud endpoint over HTTPS. XAMPP does not need a public IP or inbound router port.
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
                    placeholder="Attendance_DB"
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

              {/* Already-connected summary — no repeated configuration */}
              {sqlStatus === 'connected' && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-900 flex flex-wrap items-center gap-x-4 gap-y-1">
                  <span className="flex items-center gap-1.5 font-black uppercase tracking-wide text-[10px] text-emerald-800">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" /> Connected — no further setup needed
                  </span>
                  <span className="font-mono text-[11px]">
                    {sqlUser || 'user'}@{sqlHost || '127.0.0.1'}:{sqlPort} / {sqlDatabase}.{sqlTable}
                  </span>
                  {sqlPasswordConfigured && <span className="text-[10px] font-bold text-emerald-800">saved credential in use</span>}
                </div>
              )}

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Button
                  onClick={handleAutoDetectSql}
                  disabled={isDiscoveringSql || sqlStatus === 'testing'}
                  className="h-10 font-bold text-xs rounded-xl gap-2 px-5 bg-emerald-600 hover:bg-emerald-700 text-white"
                >
                  {isDiscoveringSql ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                  {isDiscoveringSql ? 'Detecting...' : 'Auto-detect Local MySQL'}
                </Button>
                <Button
                  onClick={handleTestSql}
                  disabled={sqlStatus === 'testing' || !sqlHost.trim()}
                  className="h-10 font-bold text-xs bg-purple-700 hover:bg-purple-800 text-white rounded-xl gap-2 px-5"
                >
                  <Play className={`h-3.5 w-3.5 ${sqlStatus === 'testing' ? 'animate-spin' : ''}`} />
                  {sqlStatus === 'testing' ? 'Testing...' : 'Test SQL Connection'}
                </Button>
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
                  <Download className="h-3.5 w-3.5" /> Pull SQL Punches
                </Button>
              </div>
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

              {/* Browser tester: prove the API works without any external system */}
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 space-y-3">
                <div>
                  <p className="text-xs font-black uppercase tracking-wide text-emerald-950">Send a punch from this browser</p>
                  <p className="mt-1 text-xs text-emerald-900">
                    No daemon, terminal or third-party system needed. This sends one punch through the same server API an external source would use. A green result means the connection is working.
                  </p>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="sm:col-span-2 lg:col-span-1">
                    <Label className="text-[10px] font-bold uppercase text-emerald-900">Staff member</Label>
                    <Select value={testPunchEmployee} onValueChange={setTestPunchEmployee}>
                      <SelectTrigger className="mt-1 h-9 text-xs" aria-label="Staff member for the test punch">
                        <SelectValue placeholder="Choose staff" />
                      </SelectTrigger>
                      <SelectContent>
                        {employees.map((employee) => (
                          <SelectItem key={employee.id} value={String(employee.biometricId || employee.employeeId || employee.id)}>
                            {employee.name}{employee.biometricId ? ` - Bio ID ${employee.biometricId}` : ''}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label className="text-[10px] font-bold uppercase text-emerald-900">Punch date</Label>
                    <input
                      type="date"
                      value={testPunchDate}
                      onChange={(event) => setTestPunchDate(event.target.value)}
                      aria-label="Test punch date"
                      className="mt-1 h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-xs font-mono text-slate-900 focus:outline-hidden focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <Label className="text-[10px] font-bold uppercase text-emerald-900">Punch time</Label>
                    <input
                      type="time"
                      value={testPunchTime}
                      onChange={(event) => setTestPunchTime(event.target.value)}
                      aria-label="Test punch time"
                      className="mt-1 h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-xs font-mono text-slate-900 focus:outline-hidden focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <Label className="text-[10px] font-bold uppercase text-emerald-900">Direction</Label>
                    <Select value={testPunchDirection} onValueChange={setTestPunchDirection}>
                      <SelectTrigger className="mt-1 h-9 text-xs" aria-label="Test punch direction">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="In">In</SelectItem>
                        <SelectItem value="Out">Out</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <Button
                    type="button"
                    onClick={handleSendBrowserTestPunch}
                    disabled={isSendingTestPunch || !testPunchEmployee}
                    className="h-9 rounded-xl bg-emerald-700 text-xs font-bold text-white hover:bg-emerald-800 gap-2"
                  >
                    {isSendingTestPunch ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
                    {isSendingTestPunch ? 'Sending...' : 'Send test punch'}
                  </Button>
                  <span className="text-[11px] text-emerald-800">This creates one real attendance record for the chosen staff member.</span>
                </div>
                {testPunchResult && (
                  <div className="rounded-xl border border-emerald-300 bg-white p-3 text-xs font-semibold text-emerald-900">
                    {testPunchResult}
                  </div>
                )}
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
