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
  QrCode,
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
  Smartphone,
  Eye,
  EyeOff,
  Plus,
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
  recordQrAttendanceAction,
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
  const canChooseBranch = ['superadmin', 'admin', 'executive'].includes(currentUserRole);
  const activeBranchId = canChooseBranch
    ? selectedBranchId || inheritedBranchId
    : inheritedBranchId;

  const getAuthHeaders = async (): Promise<Record<string, string>> => {
    if (!currentUser) throw new Error('Sign in again to manage biometric setup.');
    const token = await currentUser.getIdToken();
    return { Authorization: `Bearer ${token}` };
  };

  // Navigation / active section on the single setup page
  const [activeMethod, setActiveMethod] = useState<string>('adms');

  // Dates for universal & individual pulls
  const today = new Date();
  const [startDate, setStartDate] = useState<string>(
    `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-01`
  );
  const [endDate, setEndDate] = useState<string>(
    `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${new Date(
      today.getFullYear(),
      today.getMonth() + 1,
      0
    ).getDate().toString().padStart(2, '0')}`
  );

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
  const [isSavingFkServer, setIsSavingFkServer] = useState(false);

  // -------------------------------------------------------------
  // METHOD 6: Emergency QR Kiosk
  // -------------------------------------------------------------
  const [kioskPin, setKioskPin] = useState<string>('');
  const [kioskStatus, setKioskStatus] = useState<string | null>(null);

  // Initialize Host Domain & Fetch configs
  useEffect(() => {
    if (typeof window !== 'undefined') {
      setAdmsServerHost(window.location.hostname || 'sgpcledger.org');
    }
  }, []);

  // Fetch registered ADMS devices
  const loadDevices = async () => {
    if (!activeBranchId) return;
    setIsLoadingDevices(true);
    try {
      const token = await currentUser?.getIdToken();
      if (!token) throw new Error('Sign in again to manage biometric setup.');
      const res = await getBiometricDevicesAction(activeBranchId, token);
      if (res && res.success && res.devices) {
        setDevices(res.devices);
      } else {
        throw new Error(res?.error || 'Could not load registered terminals.');
      }
    } catch (err: any) {
      setSetupError(err?.message || 'Could not load registered terminals.');
    } finally {
      setIsLoadingDevices(false);
    }
  };

  // Fetch SQL & API Key configs
  const loadConfigs = async () => {
    if (!activeBranchId) return;
    // 1. API Key
    try {
      const token = await currentUser?.getIdToken();
      if (!token) throw new Error('Sign in again to manage biometric setup.');
      const keyRes = await getBiometricApiKeysAction(activeBranchId, token);
      if (!keyRes.success) throw new Error(keyRes.error || 'Could not load API key status.');
      setApiKeyConfigured(Boolean(keyRes.keys?.some((key: any) => key.status === 'active')));
      setApiKey('');
    } catch (err: any) {
      setSetupError(err?.message || 'Could not load API key status.');
    }

    // 2. SQL config from /api/biometric/sql-webhook
    try {
      const sqlRes = await fetch(`/api/biometric/sql-webhook?limit=1&branchId=${encodeURIComponent(activeBranchId)}`, {
        headers: await getAuthHeaders(),
      });
      if (!sqlRes.ok) throw new Error('Could not load this branch’s biometric settings.');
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
    } catch (err: any) {
      setSetupError(err?.message || 'Could not load this branch’s biometric settings.');
    }
  };

  useEffect(() => {
    if (!activeBranchId) return;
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

  // Download Python Sync Daemon Script
  const handleDownloadDaemonScript = () => {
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
API_KEY = ${JSON.stringify(apiKey || 'YOUR_BRANCH_API_KEY')}
MYSQL_HOST = ${JSON.stringify(sqlHost)}
MYSQL_PORT = ${sqlPort || 3306}
MYSQL_USER = ${JSON.stringify(sqlUser)}
MYSQL_PASSWORD = ${JSON.stringify(sqlPassword)}
MYSQL_DATABASE = ${JSON.stringify(sqlDatabase)}
MYSQL_TABLE = ${JSON.stringify(sqlTable)}
POLL_INTERVAL_SECONDS = 300  # Poll every 5 minutes

def query_local_punches():
    conn = None
    try:
        import pymysql
        conn = pymysql.connect(
            host=MYSQL_HOST,
            port=MYSQL_PORT,
            user=MYSQL_USER,
            password=MYSQL_PASSWORD,
            database=MYSQL_DATABASE,
            cursorclass=pymysql.cursors.DictCursor
        )
        with conn.cursor() as cursor:
            # Query the most recent records
            sql = f"SELECT * FROM \`{MYSQL_TABLE}\` ORDER BY id DESC LIMIT 200"
            cursor.execute(sql)
            rows = cursor.fetchall()
            punches = []
            for r in rows:
                punches.append({
                    "EmployeeCode": str(r.get(${JSON.stringify(colBiometricId)}, "")).strip(),
                    "EmployeeName": str(r.get(${JSON.stringify(colStaffName)}, "")).strip(),
                    "LogDate": str(r.get(${JSON.stringify(colLogDate)}, "")).strip(),
                    "LogTime": str(r.get(${JSON.stringify(colLogTime)}, "")).strip(),
                    "Direction": str(r.get(${JSON.stringify(colDirection)}, "In")).strip(),
                    "DeviceId": str(r.get(${JSON.stringify(colDeviceNo)}, "Local_SQL")).strip(),
                })
            return punches
    except Exception as e:
        print(f"[DAEMON] SQL read notice: {e}")
        return []
    finally:
        if conn:
            conn.close()

def push_punches(punches):
    if not punches:
        print("[DAEMON] No punches to push.")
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
    except Exception as err:
        print(f"[DAEMON] Push error: {err}")

def main():
    print(f"[*] SGPC Biometric Local Sync Daemon started for Branch: {BRANCH_ID}")
    print(f"[*] Pushing to {SERVER_URL} every {POLL_INTERVAL_SECONDS}s")
    while True:
        p = query_local_punches()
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
        if (result.fileType === 'machine_log') {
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
        const biometricIdConflict = employees.find((candidate) =>
          candidate.id !== employee.id &&
          String(candidate.biometricId || '').trim() === match.biometricId
        );
        if (biometricIdConflict) {
          throw new Error(`Device ID ${match.biometricId} is already assigned to ${biometricIdConflict.name}. Resolve that staff mapping first.`);
        }
      }

      await Promise.all(selectedMatches.flatMap((match) => {
        const employee = employees.find((candidate) => candidate.id === match.employeeId);
        return employee && String(employee.biometricId || '').trim() !== match.biometricId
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
  // METHOD 6 ACTIONS: Emergency QR Kiosk Punch
  // -------------------------------------------------------------
  const handleKioskPunch = async () => {
    if (!kioskPin.trim()) return;
    if (!apiKey) {
      setKioskStatus('Error: Generate or load a biometric API key before recording kiosk punches.');
      return;
    }
    setKioskStatus('Registering punch...');
    try {
      const matchedEmployee = employees.find((employee) =>
        [employee.id, employee.employeeId, employee.biometricId].some((value) => String(value || '').trim() === kioskPin.trim())
      );
      if (!matchedEmployee) throw new Error('No matching employee was found in this branch.');
      const data = await recordQrAttendanceAction({
        branchId: activeBranchId,
        employeeId: matchedEmployee.id,
        punchType: 'In',
      }, (await currentUser?.getIdToken()) || '');
      if (data?.success) {
        setKioskStatus(`Punch registered for staff #${kioskPin} at ${today.toLocaleTimeString()}`);
        setKioskPin('');
        toast({ title: 'Digital Punch Recorded', description: `Check-in recorded for ID ${kioskPin}` });
      } else {
        throw new Error(data?.error || 'Failed to record kiosk punch.');
      }
    } catch (e: any) {
      setKioskStatus(`Error: ${e.message}`);
    }
  };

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
          <CardContent className="flex items-start justify-between gap-3 p-4 text-sm text-rose-900">
            <span>{setupError}</span>
            <Button variant="outline" size="sm" onClick={() => { setSetupError(null); loadDevices(); loadConfigs(); }}>
              Retry
            </Button>
          </CardContent>
        </Card>
      )}
      {activeBranchId && (
        <Card className="border-cyan-100 bg-gradient-to-r from-cyan-50 to-white">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Biometric setup — 4 steps</CardTitle>
            <CardDescription>Use one setup path per terminal. Start with the cloud push method for hosted deployments.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ['1', 'Select branch', 'Confirm the branch scope above before making changes.'],
              ['2', 'Choose connection', 'Cloud terminals use ADMS; local networks use LAN; database exports use SQL or file import.'],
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
      <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 rounded-3xl p-6 md:p-8 text-white shadow-xl border border-slate-700/60 relative overflow-hidden">
        <div className="absolute top-0 right-0 w-96 h-96 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20" />
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 relative z-10">
          <div className="space-y-2">
            <div className="flex items-center gap-3">
              <span className="p-2.5 bg-cyan-500/20 text-cyan-400 rounded-2xl border border-cyan-500/30">
                <Fingerprint className="h-6 w-6" />
              </span>
              <div>
                <h1 className="text-xl md:text-2xl font-black tracking-tight flex items-center gap-2">
                  Unified Biometric Integration Hub
                  <Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-500/40 text-[10px] uppercase font-bold tracking-wider">
                    Fault-Tolerant Independent Engine
                  </Badge>
                </h1>
                <p className="text-xs md:text-sm text-slate-300 max-w-2xl">
                  Configure hardware terminals, cloud push machines, local database daemons, and offline logs on one page.
                  <span className="text-cyan-300 font-semibold ml-1">
                    Each method operates 100% independently—if one is missing or offline, the others continue working seamlessly.
                  </span>
                </p>
              </div>
            </div>
          </div>

          {/* Quick Date Range & Universal Pull */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 bg-slate-800/80 p-3 rounded-2xl border border-slate-700">
            <div className="flex items-center gap-2 text-xs">
              <Calendar className="h-4 w-4 text-slate-400 shrink-0" />
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="bg-slate-900 text-white border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-mono focus:outline-hidden focus:border-cyan-400"
              />
              <span className="text-slate-500 text-xs font-bold">to</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="bg-slate-900 text-white border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-mono focus:outline-hidden focus:border-cyan-400"
              />
            </div>
            <Button
              onClick={() => handleUniversalPull('all')}
              disabled={isPulling}
              className="bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-black text-xs tracking-wider uppercase h-9 px-4 rounded-xl shadow-lg shadow-cyan-500/20 gap-2 shrink-0 transition-all"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isPulling ? 'animate-spin' : ''}`} />
              {isPulling ? 'Pulling...' : 'Universal Smart Pull'}
            </Button>
          </div>
        </div>

        {/* ─── 6 INDEPENDENT METHOD STATUS CARDS ──────────────── */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-7 gap-3 mt-6 pt-6 border-t border-slate-700/60">
          {/* Method 1: ADMS */}
          <button
            type="button"
            onClick={() => setActiveMethod('adms')}
            className={`text-left p-3 rounded-2xl border transition-all ${
              activeMethod === 'adms'
                ? 'bg-slate-800 border-cyan-400 shadow-lg shadow-cyan-500/10 ring-1 ring-cyan-400'
                : 'bg-slate-900/60 border-slate-800 hover:border-slate-700 hover:bg-slate-800/40'
            }`}
          >
            <div className="flex items-center justify-between mb-1.5">
              <span className="p-1.5 rounded-lg bg-cyan-500/10 text-cyan-400">
                <Radio className="h-4 w-4" />
              </span>
              <Badge
                className={`text-[9px] px-1.5 py-0 font-bold uppercase tracking-wider ${
                  devices.length > 0
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                    : 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                }`}
              >
                {devices.length > 0 ? `${onlineAdmsCount}/${devices.length} Online` : 'Ready'}
              </Badge>
            </div>
            <div className="text-[11px] font-black uppercase text-slate-300">1. ADMS Cloud Push</div>
            <div className="text-[10px] text-slate-400 font-mono">Port 80/443 Wire</div>
          </button>

          {/* Method 2: Direct LAN Socket */}
          {directLanPullAvailable && <button
            type="button"
            onClick={() => setActiveMethod('lan')}
            className={`text-left p-3 rounded-2xl border transition-all ${
              activeMethod === 'lan'
                ? 'bg-slate-800 border-cyan-400 shadow-lg shadow-cyan-500/10 ring-1 ring-cyan-400'
                : 'bg-slate-900/60 border-slate-800 hover:border-slate-700 hover:bg-slate-800/40'
            }`}
          >
            <div className="flex items-center justify-between mb-1.5">
              <span className="p-1.5 rounded-lg bg-blue-500/10 text-blue-400">
                <Wifi className="h-4 w-4" />
              </span>
              <Badge
                className={`text-[9px] px-1.5 py-0 font-bold uppercase tracking-wider ${
                  lanStatus === 'online'
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                    : 'bg-slate-700 text-slate-300 border-slate-600'
                }`}
              >
                {lanStatus === 'online' ? 'Online' : 'Port 4370'}
              </Badge>
            </div>
            <div className="text-[11px] font-black uppercase text-slate-300">2. Direct LAN Socket</div>
            <div className="text-[10px] text-slate-400 font-mono">{lanIp}</div>
          </button>}

          {/* Method 3: Local SQL Database */}
          <button
            type="button"
            onClick={() => setActiveMethod('sql')}
            className={`text-left p-3 rounded-2xl border transition-all ${
              activeMethod === 'sql'
                ? 'bg-slate-800 border-cyan-400 shadow-lg shadow-cyan-500/10 ring-1 ring-cyan-400'
                : 'bg-slate-900/60 border-slate-800 hover:border-slate-700 hover:bg-slate-800/40'
            }`}
          >
            <div className="flex items-center justify-between mb-1.5">
              <span className="p-1.5 rounded-lg bg-purple-500/10 text-purple-400">
                <Database className="h-4 w-4" />
              </span>
              <Badge
                className={`text-[9px] px-1.5 py-0 font-bold uppercase tracking-wider ${
                  sqlStatus === 'connected'
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                    : 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                }`}
              >
                {sqlStatus === 'connected' ? 'Connected' : 'Standby / Opt'}
              </Badge>
            </div>
            <div className="text-[11px] font-black uppercase text-slate-300">3. SQL Database Sync</div>
            <div className="text-[10px] text-slate-400 font-mono">MySQL</div>
          </button>

          {/* Method 4: Offline File / USB */}
          <button
            type="button"
            onClick={() => setActiveMethod('usb')}
            className={`text-left p-3 rounded-2xl border transition-all ${
              activeMethod === 'usb'
                ? 'bg-slate-800 border-cyan-400 shadow-lg shadow-cyan-500/10 ring-1 ring-cyan-400'
                : 'bg-slate-900/60 border-slate-800 hover:border-slate-700 hover:bg-slate-800/40'
            }`}
          >
            <div className="flex items-center justify-between mb-1.5">
              <span className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-400">
                <HardDrive className="h-4 w-4" />
              </span>
              <Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-500/40 text-[9px] px-1.5 py-0 font-bold uppercase tracking-wider">
                100% Offline
              </Badge>
            </div>
            <div className="text-[11px] font-black uppercase text-slate-300">4. USB Pen-Drive</div>
            <div className="text-[10px] text-slate-400 font-mono">.dat, .txt, .xlsx</div>
          </button>

          {/* Method 5: Biometric API Server */}
          <button
            type="button"
            onClick={() => setActiveMethod('server')}
            className={`text-left p-3 rounded-2xl border transition-all ${
              activeMethod === 'server'
                ? 'bg-slate-800 border-cyan-400 shadow-lg shadow-cyan-500/10 ring-1 ring-cyan-400'
                : 'bg-slate-900/60 border-slate-800 hover:border-slate-700 hover:bg-slate-800/40'
            }`}
          >
            <div className="flex items-center justify-between mb-1.5">
              <span className="p-1.5 rounded-lg bg-amber-500/10 text-amber-400">
                <Key className="h-4 w-4" />
              </span>
              <Badge className="bg-cyan-500/20 text-cyan-300 border-cyan-500/40 text-[9px] px-1.5 py-0 font-bold uppercase tracking-wider">
                REST Active
              </Badge>
            </div>
            <div className="text-[11px] font-black uppercase text-slate-300">5. Server API</div>
            <div className="text-[10px] text-slate-400 font-mono">/api/biometric/sync</div>
          </button>

          {/* Method 6: Realtime FK Server */}
          <button
            type="button"
            onClick={() => setActiveMethod('fkserver')}
            className={`text-left p-3 rounded-2xl border transition-all ${
              activeMethod === 'fkserver'
                ? 'bg-slate-800 border-cyan-400 shadow-lg shadow-cyan-500/10 ring-1 ring-cyan-400'
                : 'bg-slate-900/60 border-slate-800 hover:border-slate-700 hover:bg-slate-800/40'
            }`}
          >
            <div className="flex items-center justify-between mb-1.5">
              <span className="p-1.5 rounded-lg bg-violet-500/10 text-violet-400">
                <Server className="h-4 w-4" />
              </span>
              <Badge className="text-[9px] px-1.5 py-0 font-bold uppercase tracking-wider bg-amber-500/20 text-amber-300 border-amber-500/40">
                {fkServerConfigured ? 'URLs Saved' : 'Setup'}
              </Badge>
            </div>
            <div className="text-[11px] font-black uppercase text-slate-300">6. Realtime FK Server</div>
            <div className="text-[10px] text-slate-400 font-mono">ASP.NET / IIS API</div>
          </button>

          {/* Method 7: Emergency QR Kiosk */}
          <button
            type="button"
            onClick={() => setActiveMethod('kiosk')}
            className={`text-left p-3 rounded-2xl border transition-all ${
              activeMethod === 'kiosk'
                ? 'bg-slate-800 border-cyan-400 shadow-lg shadow-cyan-500/10 ring-1 ring-cyan-400'
                : 'bg-slate-900/60 border-slate-800 hover:border-slate-700 hover:bg-slate-800/40'
            }`}
          >
            <div className="flex items-center justify-between mb-1.5">
              <span className="p-1.5 rounded-lg bg-pink-500/10 text-pink-400">
                <QrCode className="h-4 w-4" />
              </span>
              <Badge className="bg-pink-500/20 text-pink-300 border-pink-500/40 text-[9px] px-1.5 py-0 font-bold uppercase tracking-wider">
                Emergency Fallback
              </Badge>
            </div>
            <div className="text-[11px] font-black uppercase text-slate-300">7. QR Kiosk Terminal</div>
            <div className="text-[10px] text-slate-400 font-mono">Mobile / Tablet</div>
          </button>
        </div>

        {/* Summary Feedback Banner */}
        {lastPullSummary && (
          <div className="mt-4 p-3 rounded-xl bg-slate-800/90 border border-cyan-500/30 flex items-center gap-2 text-xs text-cyan-200">
            <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
            <span>{lastPullSummary}</span>
          </div>
        )}
      </div>

      {/* ─── UNIFIED METHOD PANELS ON ONE PAGE ────────────────── */}
      <Tabs value={activeMethod} onValueChange={setActiveMethod} className="w-full">
        {/* Method 1: ADMS Cloud Protocol */}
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
                      Method 1: ADMS Cloud Push Protocol (ZKTeco / eSSL / Realtime)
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

        {/* Method 2: Direct LAN Socket (Port 4370) */}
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
                      Method 2: Direct LAN Socket (TCP/IP Port 4370)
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
                  In that scenario, use <strong>Method 1 (ADMS Cloud Push)</strong> or run the <strong>Python Auto-Sync Daemon</strong> from Method 3 on a local computer.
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

        {/* Method 3: Local SQL Database Connector */}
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
                      Method 3: MySQL Database Connector
                    </CardTitle>
                  </div>
                  <CardDescription className="text-xs text-slate-500">
                    Pulls from databases reachable by this server. For a database on a local PC behind a hosted web app, use the Python sync daemon.
                    <span className="text-purple-700 font-semibold ml-1">
                      Independent &amp; Optional: Missing SQL will not block ADMS Cloud or USB imports.
                    </span>
                  </CardDescription>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    onClick={handleDownloadDaemonScript}
                    variant="outline"
                    className="h-9 rounded-xl text-xs font-bold gap-1.5 border-purple-200 text-purple-800 hover:bg-purple-50"
                  >
                    <Download className="h-3.5 w-3.5" /> Download Python Daemon
                  </Button>
                </div>
              </div>
            </CardHeader>

            <CardContent className="p-6 space-y-6">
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

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center gap-3 pt-2">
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

        {/* Method 4: Offline File / USB Pen-Drive Import */}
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
                      Method 4: Offline File &amp; USB Pen-Drive Import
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
                  accept=".dat,.txt,.log,.tsv,.csv,.xlsx,.xls"
                  onChange={handleUsbFileChange}
                  className="hidden"
                />
                <div className="h-14 w-14 bg-emerald-100 text-emerald-700 rounded-2xl flex items-center justify-center mx-auto shadow-sm">
                  <Upload className="h-7 w-7" />
                </div>
                <div>
                  <p className="text-sm font-black text-slate-900">
                    {usbFile ? usbFile.name : 'Click to select or drag & drop USB biometric log file'}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    Supports ZKTeco <code className="text-emerald-700 font-mono font-bold">attlog.dat</code>, Realtime <code className="text-emerald-700 font-mono font-bold">.txt/.log</code>, Excel <code className="text-emerald-700 font-mono font-bold">.xlsx</code>, CSV, or TSV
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
                        `curl -X POST "${typeof window !== 'undefined' ? window.location.origin : 'https://www.sgpcledger.org'}/api/biometric/sync" \\\n  -H "Content-Type: application/json" \\\n  -H "X-API-Key: ${apiKey || 'YOUR_KEY'}" \\\n  -d '{"branchId":"${activeBranchId}","punches":[{"EmployeeCode":"1001","LogDate":"${today.toISOString().split('T')[0]}","LogTime":"09:00:00","Direction":"In","DeviceId":"SYNC_DAEMON"}]}'`,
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
  -H "X-API-Key: ${apiKey || 'YOUR_KEY'}" \\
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

        {/* Method 6: Realtime FK Server integration */}
        <TabsContent value="fkserver" className="space-y-6 mt-0">
          <Card className="rounded-3xl border shadow-sm overflow-hidden">
            <CardHeader className="bg-violet-50/70 border-b border-violet-100 p-6">
              <div className="flex items-center gap-3">
                <span className="p-2.5 rounded-xl bg-violet-100 text-violet-800"><Server className="h-5 w-5" /></span>
                <div>
                  <CardTitle className="text-lg font-black text-slate-900">Realtime Biometrics · FK Server</CardTitle>
                  <CardDescription className="text-xs text-slate-600">Save the separate Realtime ASP.NET / IIS FK Server URLs. Attendance connection is not active.</CardDescription>
                </div>
                <Badge className="ml-auto" variant="outline">{fkServerConfigured ? 'URLs saved · not connected' : 'Not configured'}</Badge>
              </div>
            </CardHeader>
            <CardContent className="p-6 space-y-5">
              <div className="rounded-2xl border border-violet-200 bg-violet-50/60 p-4 space-y-2 text-xs text-violet-950">
                <div className="font-black flex items-center gap-2"><Info className="h-4 w-4" /> Separate server deployment required</div>
                <p>The FK_Server folder in the project is a legacy ASP.NET Web Forms application. It is not hosted by the SGPC Ledger Vercel deployment. Deploy it separately on Windows IIS and enter the reachable server and attendance API URLs below.</p>
                <p className="font-semibold">The exact attendance API route and response format must be confirmed from the Realtime vendor/API documentation. The project files do not currently identify a verified FK attendance endpoint, so this setup will not guess one or report a false connection.</p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>FK Server Base URL</Label>
                  <Input value={fkServerBaseUrl} onChange={(e) => setFkServerBaseUrl(e.target.value)} placeholder="https://biometric-server.example.com/FK_server" className="h-11 font-mono text-xs" />
                  <p className="text-[10px] text-slate-500">The externally reachable IIS application URL.</p>
                </div>
                <div className="space-y-2">
                  <Label>Attendance API Endpoint URL</Label>
                  <Input value={fkServerAttendanceApiUrl} onChange={(e) => setFkServerAttendanceApiUrl(e.target.value)} placeholder="https://.../api/attendance (vendor-confirmed URL)" className="h-11 font-mono text-xs" />
                  <p className="text-[10px] text-slate-500">Enter the exact API endpoint provided by Realtime; do not use the website home page.</p>
                </div>
              </div>
              <div className="flex items-center justify-between rounded-2xl border p-4 gap-4">
                <div>
                  <div className="text-sm font-bold text-slate-900">Attendance connection unavailable</div>
                  <p className="text-[11px] text-slate-500">The API route and response format are not verified, and this app does not fetch attendance from FK Server. URLs are saved for setup only; connection cannot be enabled.</p>
                </div>
                <Badge variant="outline">Not connected</Badge>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button onClick={handleSaveFkServerConfig} disabled={isSavingFkServer || !activeBranchId} className="h-10 rounded-xl font-bold">
                  {isSavingFkServer ? <RefreshCw className="h-4 w-4 mr-2 animate-spin" /> : <CheckCircle2 className="h-4 w-4 mr-2" />}
                  Save URLs (not connected)
                </Button>
                <Button type="button" variant="outline" onClick={() => { setFkServerBaseUrl(''); setFkServerAttendanceApiUrl(''); }} className="h-10 rounded-xl">
                  Clear Form
                </Button>
              </div>
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-[11px] text-amber-900">
                <b>Security:</b> Do not paste SQL passwords or vendor secrets into these URL fields. Credentials and API authentication will be added only after the vendor's supported authentication method is confirmed. Use HTTPS for internet-facing servers.
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Method 7: Emergency QR Kiosk Fallback */}
        <TabsContent value="kiosk" className="space-y-6 mt-0">
          <Card className="rounded-3xl border shadow-sm overflow-hidden">
            <CardHeader className="bg-slate-50/70 border-b border-slate-100 p-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="p-2 rounded-xl bg-pink-100 text-pink-800">
                      <QrCode className="h-5 w-5" />
                    </span>
                    <CardTitle className="text-lg font-black text-slate-900">
                      Method 7: Emergency QR Kiosk Fallback Terminal
                    </CardTitle>
                  </div>
                  <CardDescription className="text-xs text-slate-500">
                    Instant digital terminal for staff attendance if physical biometric hardware loses electricity or internet.
                  </CardDescription>
                </div>
                <Badge className="bg-pink-100 text-pink-800 border-pink-200 text-[10px] font-bold uppercase tracking-wider">
                  Digital Backup
                </Badge>
              </div>
            </CardHeader>

            <CardContent className="p-6 space-y-6">
              <div className="max-w-md mx-auto p-6 bg-slate-50 rounded-3xl border border-slate-200 text-center space-y-4">
                <div className="h-16 w-16 bg-pink-100 text-pink-700 rounded-2xl flex items-center justify-center mx-auto shadow-sm">
                  <Smartphone className="h-8 w-8" />
                </div>
                <div>
                  <h4 className="text-base font-black text-slate-900">Staff Self-Punch Station</h4>
                  <p className="text-xs text-slate-500 mt-1">
                    Enter employee Biometric ID or Employee Code to log an immediate punch timestamp.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Input
                    placeholder="Enter Staff ID (e.g. 1001)"
                    value={kioskPin}
                    onChange={(e) => setKioskPin(e.target.value)}
                    className="h-11 text-center font-mono font-black text-base bg-white"
                  />
                  <Button
                    onClick={handleKioskPunch}
                    disabled={!kioskPin.trim()}
                    className="h-11 px-5 font-bold text-xs bg-pink-700 hover:bg-pink-800 text-white rounded-xl"
                  >
                    Punch In
                  </Button>
                </div>
                {kioskStatus && (
                  <p className="text-xs font-bold text-slate-700 bg-white p-2.5 rounded-xl border border-slate-200">
                    {kioskStatus}
                  </p>
                )}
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
