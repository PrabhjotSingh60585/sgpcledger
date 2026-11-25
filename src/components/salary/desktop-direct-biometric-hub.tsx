'use client';

import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { useData } from '@/context/data-context';
import {
  Monitor,
  Network,
  Radio,
  Server,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Activity,
  HardDrive,
  CloudUpload,
  Wifi,
  WifiOff,
  Upload,
  Download,
  Copy,
  Check,
  Plus,
  Search,
  Filter,
  Trash2,
  ArrowUpDown,
  X,
  UserCheck,
} from 'lucide-react';
import type { BiometricDevice, BiometricRecord } from '@/lib/types';
import {
  getBiometricDevicesAction,
  saveBiometricDeviceAction,
  deleteBiometricDeviceAction,
} from '@/app/actions';
import {
  parseUniversalAttendanceFile,
  getBiometricRecordPeriods,
  filterBiometricRecordsByPeriod,
  matchEmployee,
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

interface LanInterfaceInfo {
  name: string;
  address: string;
  family: string;
}

interface NetworkInfoPayload {
  success: boolean;
  isCloudHosted: boolean;
  hostname?: string;
  serverPort: string;
  lanInterfaces: LanInterfaceInfo[];
  primaryLanIp: string;
  apiKey: string;
  hasApiKey: boolean;
  recommendedPushPath: string;
  recommendedPushUrl: string;
  localMachine?: { ip?: string; port?: number } | null;
}

interface ProbeState {
  connected: boolean;
  latencyMs?: number;
  message?: string;
  checkedAt: string;
}

interface RealPunchRow {
  id: string;
  biometricId: string;
  employeeId?: string;
  staffName?: string;
  logDate: string;
  logTime: string;
  direction: string;
  deviceNo: string;
  deviceName: string;
  source: string;
  receivedAt?: string;
}

const SKIP_BIOMETRIC_ID = '__skip__';
const UNASSIGNED_BIOMETRIC_ID = '__unassigned__';
const HEARTBEAT_ONLINE_WINDOW_MS = 15 * 60 * 1000;

interface DesktopDirectBiometricHubProps {
  currentBranchId: string;
  attendanceMonth: number;
  attendanceYear: number;
  onAttendancePeriodChange?: (month: number, year: number) => void;
  onPunchesPulled?: (punches: any[], dataTable: any[]) => void | Promise<void>;
}

function formatSourceLabel(src: string): string {
  const s = String(src || '').toLowerCase();
  if (s.includes('fkweb') || s.includes('cloud_fk') || s.includes('embedded_fk')) return 'LAN Push (FKWeb)';
  if (s.includes('tcp') || s.includes('direct_pull')) return 'Direct LAN TCP';
  if (s.includes('adms')) return 'ADMS Push';
  if (s.includes('offline_queue')) return 'Offline Queue';
  if (s.includes('excel') || s.includes('usb')) return 'USB / File Import';
  if (s.includes('qr')) return 'QR Kiosk';
  if (s.includes('mysql') || s.includes('sql')) return 'Local SQL';
  if (s.includes('api')) return 'API Push';
  return src || 'Hardware';
}

function isOutDirection(dir: string): boolean {
  const d = String(dir || '').toLowerCase();
  return d === 'out' || d === 'break-out' || d === 'overtime-out' || d === '1';
}

function getDeviceConnectionState(
  dev: BiometricDevice,
  probe?: ProbeState
): { connected: boolean; label: string; detail: string } {
  if (dev.allowlisted === false || dev.status === 'pending_authorization') {
    return {
      connected: false,
      label: 'Disconnected • Pending Auth',
      detail: 'Terminal awaiting branch authorization',
    };
  }
  if (probe) {
    return probe.connected
      ? {
          connected: true,
          label: probe.latencyMs !== undefined ? `Connected • ${probe.latencyMs}ms` : 'Connected',
          detail: probe.message || 'Live LAN TCP handshake verified',
        }
      : {
          connected: false,
          label: 'Disconnected',
          detail: probe.message || 'Terminal did not respond to TCP probe',
        };
  }
  if (dev.lastSeenAt) {
    const ageMs = Date.now() - new Date(dev.lastSeenAt).getTime();
    if (!Number.isNaN(ageMs) && ageMs <= HEARTBEAT_ONLINE_WINDOW_MS) {
      const mins = Math.max(0, Math.round(ageMs / 60000));
      return {
        connected: true,
        label: mins === 0 ? 'Connected • Live' : `Connected • ${mins}m ago`,
        detail: `Heartbeat received at ${new Date(dev.lastSeenAt).toLocaleTimeString()}`,
      };
    }
    return {
      connected: false,
      label: 'Disconnected',
      detail: `Last heartbeat ${new Date(dev.lastSeenAt).toLocaleString()}`,
    };
  }
  if (dev.status === 'offline') {
    return { connected: false, label: 'Disconnected', detail: 'Terminal marked offline' };
  }
  // Registered LAN IP not yet probed or push device never seen yet
  return {
    connected: false,
    label: dev.ipAddress && dev.ipAddress !== 'Cloud Push' ? 'Disconnected • Not Tested' : 'Disconnected • Awaiting Push',
    detail:
      dev.ipAddress && dev.ipAddress !== 'Cloud Push'
        ? 'Click Ping / Test to verify live LAN connectivity'
        : 'No heartbeat or punch received from this device yet',
  };
}

export function DesktopDirectBiometricHub({
  currentBranchId,
  attendanceMonth,
  attendanceYear,
  onAttendancePeriodChange,
  onPunchesPulled,
}: DesktopDirectBiometricHubProps) {
  const { toast } = useToast();
  const { employees = [], currentUser, saveBiometricData, updateEmployee } = useData();
  const getToken = useCallback(async () => (currentUser ? await currentUser.getIdToken() : ''), [currentUser]);

  // Sub-tabs: LAN Push, LAN TCP Pull, Offline USB, Offline Queue
  const [activeSubTab, setActiveSubTab] = useState<'embedded-fk' | 'lan-tcp' | 'offline-mode' | 'offline-queue'>('embedded-fk');

  // Auto-detected Host Network Info for Clear LAN Setup
  const [networkInfo, setNetworkInfo] = useState<NetworkInfoPayload | null>(null);
  const [selectedLanIp, setSelectedLanIp] = useState<string>('');
  const [copiedField, setCopiedField] = useState<string | null>(null);

  // Registered Branch Devices & Live Connection Status
  const [devices, setDevices] = useState<BiometricDevice[]>([]);
  const [isLoadingDevices, setIsLoadingDevices] = useState<boolean>(false);
  const [liveProbes, setLiveProbes] = useState<Record<string, ProbeState>>({});
  const [isProbingAll, setIsProbingAll] = useState<boolean>(false);
  const [probingDeviceId, setProbingDeviceId] = useState<string | null>(null);
  const [deviceFilter, setDeviceFilter] = useState<'all' | 'connected' | 'disconnected'>('all');

  // Add LAN Device Dialog
  const [addDeviceOpen, setAddDeviceOpen] = useState<boolean>(false);
  const [newDevName, setNewDevName] = useState<string>('');
  const [newDevSn, setNewDevSn] = useState<string>('');
  const [newDevIp, setNewDevIp] = useState<string>('192.168.18.198');
  const [newDevPort, setNewDevPort] = useState<string>('5005');
  const [newDevMode, setNewDevMode] = useState<'embedded_fk' | 'tcp_direct'>('embedded_fk');
  const [isSavingNewDevice, setIsSavingNewDevice] = useState<boolean>(false);

  // Direct LAN Socket Form State
  const [machineIp, setMachineIp] = useState<string>('192.168.18.198');
  const [machinePort, setMachinePort] = useState<string>('5005');
  const [tcpStatus, setTcpStatus] = useState<'idle' | 'testing' | 'connected' | 'error'>('idle');
  const [tcpMessage, setTcpMessage] = useState<string>('');
  const [latency, setLatency] = useState<number | null>(null);
  const [isPullingTcp, setIsPullingTcp] = useState<boolean>(false);

  // Offline Mode (File / USB) State
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [usbFile, setUsbFile] = useState<File | null>(null);
  const [isParsingUsb, setIsParsingUsb] = useState<boolean>(false);
  const [usbSummary, setUsbSummary] = useState<string | null>(null);
  const [availableUsbPeriods, setAvailableUsbPeriods] = useState<UsbImportPeriod[]>([]);
  const [parsedUsbRecords, setParsedUsbRecords] = useState<BiometricRecord[]>([]);
  const [usbMatches, setUsbMatches] = useState<UsbBiometricMatch[]>([]);
  const [usbMatchDialogOpen, setUsbMatchDialogOpen] = useState<boolean>(false);
  const [isSavingUsb, setIsSavingUsb] = useState<boolean>(false);

  // Offline Queue State
  const [queueStatus, setQueueStatus] = useState<{
    pendingCount: number;
    deliveredCount: number;
    lastSyncTime: string | null;
    lastError: string | null;
    pendingSamples?: any[];
  }>({
    pendingCount: 0,
    deliveredCount: 0,
    lastSyncTime: null,
    lastError: null,
    pendingSamples: [],
  });
  const [isSyncingQueue, setIsSyncingQueue] = useState<boolean>(false);

  // Real Punch Data & Filters State
  const [realPunches, setRealPunches] = useState<RealPunchRow[]>([]);
  const [isLoadingPunches, setIsLoadingPunches] = useState<boolean>(false);
  const [punchError, setPunchError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [filterMonthScope, setFilterMonthScope] = useState<'selected' | 'all'>('selected');
  const [filterDate, setFilterDate] = useState<string>('');
  const [filterDevice, setFilterDevice] = useState<string>('ALL');
  const [filterDirection, setFilterDirection] = useState<'ALL' | 'In' | 'Out'>('ALL');
  const [filterSource, setFilterSource] = useState<string>('ALL');
  const [filterMapping, setFilterMapping] = useState<'ALL' | 'matched' | 'unmapped'>('ALL');
  const [reverseOrder, setReverseOrder] = useState<boolean>(false);

  const selectedMonthKey = `${attendanceYear}-${String(attendanceMonth).padStart(2, '0')}`;

  // Fetch Network Info (LAN IPs, Port, Branch API Key)
  const fetchNetworkInfo = useCallback(async () => {
    if (!currentBranchId) return;
    try {
      const token = await getToken();
      const res = await fetch(`/api/biometric/network-info?branchId=${encodeURIComponent(currentBranchId)}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) return;
      const data: NetworkInfoPayload = await res.json();
      if (data.success) {
        setNetworkInfo(data);
        if (data.primaryLanIp) {
          setSelectedLanIp((prev) => prev || data.primaryLanIp);
        }
        if (data.localMachine?.ip) {
          setMachineIp((prev) => (prev === '192.168.18.198' ? data.localMachine!.ip! : prev));
          if (data.localMachine.port) {
            setMachinePort(String(data.localMachine.port));
          }
        }
      }
    } catch (_) {}
  }, [currentBranchId, getToken]);

  // Probe single IP:Port over LAN (Electron IPC first, fallback to local Node API)
  const probeDeviceIp = useCallback(
    async (ip: string, port = 5005, deviceId?: string): Promise<ProbeState> => {
      const cleanIp = ip.trim();
      const cleanPort = Number(port) || 5005;
      const checkedAt = new Date().toISOString();

      try {
        const electronAPI = (window as any).electronAPI;
        if (electronAPI && electronAPI.testBiometricTcp) {
          const res = await electronAPI.testBiometricTcp(cleanIp, cleanPort, 3500);
          return {
            connected: Boolean(res.success),
            latencyMs: res.latencyMs,
            message: res.message || res.error,
            checkedAt,
          };
        }

        const token = await getToken();
        const res = await fetch(`/api/biometric/network-info?branchId=${encodeURIComponent(currentBranchId)}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({ action: 'probe', ip: cleanIp, port: cleanPort, deviceId }),
        });
        const data = await res.json();
        return {
          connected: Boolean(data.connected || data.success),
          latencyMs: data.latencyMs,
          message: data.message || data.error,
          checkedAt,
        };
      } catch (err: any) {
        return {
          connected: false,
          message: err?.message || 'TCP probe failed',
          checkedAt,
        };
      }
    },
    [currentBranchId, getToken]
  );

  // Load Registered Devices for Branch
  const fetchDevices = useCallback(
    async (runAutoProbe = false) => {
      if (!currentBranchId) return;
      setIsLoadingDevices(true);
      try {
        const token = await getToken();
        if (!token) return;
        const res = await getBiometricDevicesAction(currentBranchId, token);
        if (res.success && Array.isArray(res.devices)) {
          setDevices(res.devices);
          if (runAutoProbe) {
            const lanDevices = res.devices.filter(
              (d) =>
                d.allowlisted !== false &&
                d.ipAddress &&
                /^(192\.168\.|10\.|127\.|172\.(1[6-9]|2\d|3[01])\.)/.test(d.ipAddress.trim())
            );
            if (lanDevices.length > 0) {
              const updates: Record<string, ProbeState> = {};
              await Promise.all(
                lanDevices.map(async (d) => {
                  const [ipPart, portPart] = String(d.ipAddress).split(':');
                  updates[d.id] = await probeDeviceIp(ipPart, Number(portPart) || 5005, d.id);
                })
              );
              setLiveProbes((prev) => ({ ...prev, ...updates }));
            }
          }
        }
      } catch (_) {
      } finally {
        setIsLoadingDevices(false);
      }
    },
    [currentBranchId, getToken, probeDeviceIp]
  );

  // Fetch Offline Queue Status via Electron IPC
  const fetchQueueStatus = useCallback(async () => {
    try {
      const electronAPI = (window as any).electronAPI;
      if (electronAPI && electronAPI.getBiometricQueueStatus) {
        const res = await electronAPI.getBiometricQueueStatus();
        if (res) {
          setQueueStatus(res);
          return res;
        }
      }
    } catch (_) {}
    return null;
  }, []);

  // Fetch Real Raw Punches (Firestore + Local JSON DB + Offline Pending Queue)
  const fetchRealPunches = useCallback(async () => {
    if (!currentBranchId) return;
    setIsLoadingPunches(true);
    setPunchError(null);
    try {
      const token = await getToken();
      const monthParam = filterMonthScope === 'selected' ? `&month=${encodeURIComponent(selectedMonthKey)}` : '';
      const res = await fetch(
        `/api/biometric/logs?raw=true&branchId=${encodeURIComponent(currentBranchId)}${monthParam}`,
        {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          cache: 'no-store',
        }
      );
      const data = await res.json();
      const rows: RealPunchRow[] = [];
      const seenIds = new Set<string>();

      if (res.ok && data.success && Array.isArray(data.data)) {
        for (const p of data.data) {
          const id = String(p.id || `${p.biometricId}_${p.logDate}_${p.logTime}`);
          if (seenIds.has(id)) continue;
          seenIds.add(id);
          rows.push({
            id,
            biometricId: String(p.biometricId || p.employeeCode || ''),
            employeeId: p.employeeId ? String(p.employeeId) : undefined,
            staffName: p.staffName || p.employeeName || undefined,
            logDate: String(p.logDate || ''),
            logTime: String(p.logTime || ''),
            direction: isOutDirection(p.direction) ? 'Out' : 'In',
            deviceNo: String(p.deviceId || p.deviceNo || 'TERMINAL'),
            deviceName: String(p.deviceName || p.deviceId || p.deviceNo || 'Biometric Terminal'),
            source: String(p.source || 'API_PUSH'),
            receivedAt: p.receivedAt,
          });
        }
      } else if (!res.ok) {
        setPunchError(data?.error || 'Could not load biometric logs.');
      }

      // Merge any pending offline Electron queue punches so offline swipes appear immediately
      const q = await fetchQueueStatus();
      if (q && Array.isArray(q.pendingSamples)) {
        for (const qp of q.pendingSamples) {
          const id = String(qp.id || `q_${qp.biometricId}_${qp.logDate}_${qp.logTime}`);
          if (seenIds.has(id)) continue;
          seenIds.add(id);
          rows.push({
            id,
            biometricId: String(qp.biometricId || ''),
            logDate: String(qp.logDate || ''),
            logTime: String(qp.logTime || ''),
            direction: isOutDirection(qp.direction) ? 'Out' : 'In',
            deviceNo: String(qp.deviceNo || 'LAN_TCP'),
            deviceName: String(qp.deviceName || 'Desktop Offline Queue'),
            source: qp.sourceConnectionType || 'offline_queue',
            receivedAt: qp.enqueuedAt,
          });
        }
      }

      rows.sort((a, b) => `${b.logDate} ${b.logTime}`.localeCompare(`${a.logDate} ${a.logTime}`));
      setRealPunches(rows);
    } catch (err: any) {
      setPunchError(err?.message || 'Error loading punch records');
    } finally {
      setIsLoadingPunches(false);
    }
  }, [currentBranchId, filterMonthScope, selectedMonthKey, getToken, fetchQueueStatus]);

  useEffect(() => {
    fetchNetworkInfo();
    fetchDevices(true);
    fetchRealPunches();

    const onUpdated = () => {
      fetchRealPunches();
      fetchDevices(false);
    };
    window.addEventListener('sgpc-attendance-updated', onUpdated);
    const timer = setInterval(() => {
      fetchQueueStatus();
    }, 15000);
    return () => {
      window.removeEventListener('sgpc-attendance-updated', onUpdated);
      clearInterval(timer);
    };
  }, [fetchNetworkInfo, fetchDevices, fetchRealPunches, fetchQueueStatus]);

  // Copy Helper
  const handleCopy = (value: string, key: string) => {
    if (!value) return;
    navigator.clipboard.writeText(value);
    setCopiedField(key);
    setTimeout(() => setCopiedField(null), 1800);
    toast({ title: 'Copied', description: value });
  };

  // Ping / Test All Branch Devices
  const handleProbeAllDevices = async () => {
    setIsProbingAll(true);
    try {
      await fetchDevices(true);
      toast({
        title: 'Device Status Updated',
        description: 'Refreshed live heartbeats and LAN TCP connectivity checks.',
      });
    } finally {
      setIsProbingAll(false);
    }
  };

  // Probe Single Registered Device
  const handleProbeSingleDevice = async (dev: BiometricDevice) => {
    if (!dev.ipAddress || dev.ipAddress === 'Cloud Push') {
      await fetchDevices(false);
      toast({
        title: 'Heartbeat Checked',
        description: dev.lastSeenAt
          ? `Last communication: ${new Date(dev.lastSeenAt).toLocaleString()}`
          : 'Waiting for machine push to /index.php',
      });
      return;
    }
    setProbingDeviceId(dev.id);
    try {
      const [ipPart, portPart] = String(dev.ipAddress).split(':');
      const result = await probeDeviceIp(ipPart, Number(portPart) || 5005, dev.id);
      setLiveProbes((prev) => ({ ...prev, [dev.id]: result }));
      toast({
        title: result.connected ? `Connected: ${dev.name}` : `Disconnected: ${dev.name}`,
        description: result.message || (result.connected ? 'Terminal is online.' : 'Terminal unreachable.'),
        variant: result.connected ? 'default' : 'destructive',
      });
      await fetchDevices(false);
    } finally {
      setProbingDeviceId(null);
    }
  };

  // Register / Add LAN Machine directly from Hub
  const handleAddLanDevice = async () => {
    const cleanSn = newDevSn.trim();
    const cleanIp = newDevIp.trim();
    const cleanPort = Number(newDevPort) || 5005;
    if (!cleanSn) {
      toast({ title: 'Serial / Device ID Required', description: 'Enter the Device ID or Serial Number from the machine.', variant: 'destructive' });
      return;
    }
    setIsSavingNewDevice(true);
    try {
      const token = await getToken();
      let probeResult: ProbeState | undefined;
      if (cleanIp && !networkInfo?.isCloudHosted) {
        probeResult = await probeDeviceIp(cleanIp, cleanPort, cleanSn);
        setLiveProbes((prev) => ({ ...prev, [cleanSn]: probeResult! }));
      }
      const res = await saveBiometricDeviceAction(
        {
          serialNumber: cleanSn,
          name: newDevName.trim() || `LAN Terminal (${cleanSn})`,
          branchId: currentBranchId,
          ipAddress: cleanIp ? `${cleanIp}:${cleanPort}` : 'LAN Push',
          connectionType: newDevMode,
          status: probeResult?.connected ? 'online' : 'offline',
          allowlisted: true,
        },
        token
      );
      if (!res.success) {
        toast({ title: 'Save Failed', description: res.error, variant: 'destructive' });
        return;
      }
      toast({
        title: 'LAN Terminal Saved',
        description: probeResult?.connected
          ? `${cleanSn} saved and verified Connected (${probeResult.latencyMs}ms).`
          : `${cleanSn} saved. Configure machine push or test LAN TCP connectivity.`,
      });
      setAddDeviceOpen(false);
      setNewDevName('');
      setNewDevSn('');
      await fetchDevices(false);
    } catch (err: any) {
      toast({ title: 'Error', description: err.message, variant: 'destructive' });
    } finally {
      setIsSavingNewDevice(false);
    }
  };

  const handleDeleteDevice = async (deviceId: string) => {
    try {
      const token = await getToken();
      const res = await deleteBiometricDeviceAction(deviceId, currentBranchId, token);
      if (res.success) {
        toast({ title: 'Device Removed', description: `Terminal ${deviceId} removed.` });
        await fetchDevices(false);
      } else {
        toast({ title: 'Remove Failed', description: res.error, variant: 'destructive' });
      }
    } catch (err: any) {
      toast({ title: 'Error', description: err.message, variant: 'destructive' });
    }
  };

  // Test Direct LAN TCP Socket (Form)
  const handleTestTcp = async (overrideIp?: string, overridePort?: number, deviceId?: string) => {
    const targetIp = (overrideIp || machineIp).trim();
    const targetPort = Number(overridePort || machinePort) || 5005;
    if (!targetIp) {
      toast({ title: 'Validation error', description: 'Machine IP is required', variant: 'destructive' });
      return;
    }

    setTcpStatus('testing');
    setTcpMessage(`Testing LAN TCP socket to ${targetIp}:${targetPort}...`);
    setLatency(null);

    const probe = await probeDeviceIp(targetIp, targetPort, deviceId);
    if (deviceId) {
      setLiveProbes((prev) => ({ ...prev, [deviceId]: probe }));
    }

    if (probe.connected) {
      setTcpStatus('connected');
      setLatency(probe.latencyMs ?? 15);
      setTcpMessage(probe.message || `Connected to ${targetIp}:${targetPort} in ${probe.latencyMs ?? 15}ms.`);
      toast({
        title: 'Biometric Machine Connected',
        description: `${targetIp}:${targetPort} responded in ${probe.latencyMs ?? 15}ms.`,
      });
      await fetchDevices(false);
    } else {
      setTcpStatus('error');
      setTcpMessage(probe.message || 'Connection failed.');
      toast({
        title: 'Device Disconnected',
        description: probe.message || `Could not reach ${targetIp}:${targetPort}.`,
        variant: 'destructive',
      });
    }
  };

  // Pull Punches Directly from Biometric Machine via TCP/IP (Desktop IPC + Local Server ZKLib)
  const handlePullTcpPunches = async (overrideIp?: string, overridePort?: number, deviceId?: string) => {
    const targetIp = (overrideIp || machineIp).trim();
    const targetPort = Number(overridePort || machinePort) || 5005;
    if (!targetIp) {
      toast({ title: 'Validation error', description: 'Machine IP is required', variant: 'destructive' });
      return;
    }

    setIsPullingTcp(true);
    setTcpStatus('testing');
    setTcpMessage(`Connecting to ${targetIp}:${targetPort} and pulling real punches...`);

    try {
      const electronAPI = (window as any).electronAPI;
      let pulledOk = false;
      let pulledRecords: any[] = [];
      let statusMsg = '';

      // 1. Try Desktop privileged IPC pull if available
      if (electronAPI && electronAPI.pullBiometricTcp) {
        const res = await electronAPI.pullBiometricTcp(targetIp, targetPort, 6000, currentBranchId);
        if (res.success) {
          pulledOk = true;
          pulledRecords = res.records || [];
          statusMsg = res.message;
          if (res.latencyMs) setLatency(res.latencyMs);
        }
      }

      // 2. Also invoke local Node API pull (ZKLib + Firestore ingestion) if no cloud host block
      if (!networkInfo?.isCloudHosted) {
        const token = await getToken();
        const apiRes = await fetch(`/api/biometric/network-info?branchId=${encodeURIComponent(currentBranchId)}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({
            action: 'pull',
            ip: targetIp,
            port: targetPort,
            deviceId,
          }),
        });
        const apiData = await apiRes.json();
        if (apiData.connected || apiData.success) {
          pulledOk = true;
          statusMsg = apiData.message || statusMsg;
          if (apiData.latencyMs) setLatency(apiData.latencyMs);
          if (deviceId) {
            setLiveProbes((prev) => ({
              ...prev,
              [deviceId]: {
                connected: true,
                latencyMs: apiData.latencyMs,
                message: statusMsg,
                checkedAt: new Date().toISOString(),
              },
            }));
          }
        } else if (!pulledOk) {
          statusMsg = apiData.error || 'Machine unreachable over LAN TCP';
        }
      }

      if (pulledOk) {
        setTcpStatus('connected');
        setTcpMessage(statusMsg || `Connected to ${targetIp}:${targetPort} and synchronized punches.`);
        toast({
          title: 'LAN Sync Complete',
          description: statusMsg || `Pulled live attendance logs from ${targetIp}:${targetPort}.`,
        });
        await fetchQueueStatus();
        await fetchRealPunches();
        await fetchDevices(false);
        if (onPunchesPulled) onPunchesPulled(pulledRecords, pulledRecords);
        window.dispatchEvent(new CustomEvent('sgpc-attendance-updated'));
      } else {
        setTcpStatus('error');
        setTcpMessage(statusMsg || `Could not pull punches from ${targetIp}:${targetPort}.`);
        toast({ title: 'LAN Pull Failed', description: statusMsg, variant: 'destructive' });
      }
    } catch (err: any) {
      setTcpStatus('error');
      setTcpMessage(err.message);
      toast({ title: 'TCP Pull Error', description: err.message, variant: 'destructive' });
    } finally {
      setIsPullingTcp(false);
    }
  };

  // Flush Queue to Cloud Now
  const handleFlushQueue = async () => {
    setIsSyncingQueue(true);
    try {
      const electronAPI = (window as any).electronAPI;
      if (electronAPI && electronAPI.flushBiometricQueue) {
        const cloudUrl = window.location.origin;
        const res = await electronAPI.flushBiometricQueue(cloudUrl, networkInfo?.apiKey || '', currentBranchId);
        if (res.success) {
          toast({
            title: 'Synchronization Complete',
            description: res.message || `Uploaded ${res.count} punches to cloud.`,
          });
          await fetchQueueStatus();
          await fetchRealPunches();
          if (onPunchesPulled) onPunchesPulled([], []);
        } else {
          toast({ title: 'Sync Warning', description: res.error || 'Could not sync queue.', variant: 'destructive' });
        }
      } else {
        toast({ title: 'Notice', description: 'Direct queue synchronization runs inside the desktop app.' });
      }
    } catch (err: any) {
      toast({ title: 'Error', description: err.message, variant: 'destructive' });
    } finally {
      setIsSyncingQueue(false);
    }
  };

  // Inline Staff Mapping for Unmapped Punches
  const handleInlineMapStaff = async (biometricId: string, employeeId: string) => {
    if (!employeeId || employeeId === UNASSIGNED_BIOMETRIC_ID) return;
    try {
      await updateEmployee(employeeId, { biometricId });
      toast({
        title: 'Staff Mapped',
        description: `Linked Biometric PIN ${biometricId} to staff record.`,
      });
      await fetchRealPunches();
      window.dispatchEvent(new CustomEvent('sgpc-attendance-updated'));
    } catch (err: any) {
      toast({ title: 'Mapping Failed', description: err.message, variant: 'destructive' });
    }
  };

  // ─── OFFLINE MODE (USB / FILE) HANDLERS ───────────────────────
  const handleUsbFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUsbFile(file);
    await importUsbFile(file, attendanceMonth, attendanceYear);
    e.target.value = '';
  };

  const importUsbFile = async (file: File, targetMonth: number, targetYear: number) => {
    setIsParsingUsb(true);
    setUsbSummary(null);
    try {
      const parseResult = await parseUniversalAttendanceFile(file, {
        employees,
        month: targetMonth,
        year: targetYear,
      });

      if (!parseResult.records || parseResult.records.length === 0) {
        toast({
          title: 'No Punches Found',
          description: 'Could not extract valid attendance records from this file.',
          variant: 'destructive',
        });
        setIsParsingUsb(false);
        return;
      }

      const allPeriods = getBiometricRecordPeriods(parseResult.records);
      setAvailableUsbPeriods(allPeriods);

      const targetRecords = filterBiometricRecordsByPeriod(parseResult.records, targetMonth, targetYear);
      if (targetRecords.length === 0) {
        setUsbSummary(
          `File contains ${parseResult.records.length} punches, but none for ${targetMonth}/${targetYear}. Select one of the discovered periods below.`
        );
        setIsParsingUsb(false);
        return;
      }

      setParsedUsbRecords(targetRecords);
      const groups = new Map<string, { count: number; name: string }>();
      for (const r of targetRecords) {
        const id = String(r.sourceBiometricId || r.employeeId || '').trim();
        if (!id) continue;
        const existing = groups.get(id) || { count: 0, name: r.name || '' };
        existing.count++;
        if (!existing.name && r.name) existing.name = r.name;
        groups.set(id, existing);
      }

      const matches: UsbBiometricMatch[] = [];
      groups.forEach((info, id) => {
        const matched = matchEmployee(id, info.name, employees);
        matches.push({
          biometricId: id,
          staffName: info.name,
          punchDays: info.count,
          employeeId: matched ? matched.id : '',
        });
      });

      setUsbMatches(matches);
      setUsbMatchDialogOpen(true);
      setUsbSummary(`Parsed ${targetRecords.length} punches across ${matches.length} unique terminals/staff members.`);
    } catch (err: any) {
      toast({ title: 'Import Failed', description: err.message, variant: 'destructive' });
    } finally {
      setIsParsingUsb(false);
    }
  };

  const handleSaveUsbMappings = async () => {
    setIsSavingUsb(true);
    try {
      for (const m of usbMatches) {
        if (m.employeeId && m.employeeId !== SKIP_BIOMETRIC_ID) {
          const emp = employees.find((e) => e.id === m.employeeId);
          if (emp && String(emp.biometricId).trim() !== m.biometricId) {
            await updateEmployee(emp.id, { biometricId: m.biometricId });
          }
        }
      }

      const skippedIds = new Set(
        usbMatches.filter((m) => m.employeeId === SKIP_BIOMETRIC_ID).map((m) => m.biometricId)
      );
      const recordsToSave = parsedUsbRecords.filter(
        (r) => !skippedIds.has(String(r.sourceBiometricId || r.employeeId || '').trim())
      );

      await saveBiometricData(recordsToSave);
      toast({
        title: 'Attendance Saved',
        description: `Successfully imported and synchronized ${recordsToSave.length} punches for ${attendanceMonth}/${attendanceYear}.`,
      });

      setUsbMatchDialogOpen(false);
      setUsbFile(null);
      await fetchRealPunches();
      if (onPunchesPulled) onPunchesPulled(recordsToSave, recordsToSave);
      window.dispatchEvent(new CustomEvent('sgpc-attendance-updated'));
    } catch (err: any) {
      toast({ title: 'Save Failed', description: err.message, variant: 'destructive' });
    } finally {
      setIsSavingUsb(false);
    }
  };

  // Computed Connected / Disconnected Devices Summary
  const enrichedDevices = useMemo(() => {
    return devices.map((dev) => ({
      device: dev,
      conn: getDeviceConnectionState(dev, liveProbes[dev.id]),
    }));
  }, [devices, liveProbes]);

  const connectedDeviceCount = useMemo(
    () => enrichedDevices.filter((item) => item.conn.connected).length,
    [enrichedDevices]
  );
  const disconnectedDeviceCount = enrichedDevices.length - connectedDeviceCount;

  const filteredDevices = useMemo(() => {
    if (deviceFilter === 'connected') return enrichedDevices.filter((i) => i.conn.connected);
    if (deviceFilter === 'disconnected') return enrichedDevices.filter((i) => !i.conn.connected);
    return enrichedDevices;
  }, [enrichedDevices, deviceFilter]);

  // Enrich Punches with Resolved Employee & Apply All Filters
  const employeeLookupByBio = useMemo(() => {
    const byId = new Map<string, any>();
    const byBio = new Map<string, any>();
    for (const emp of employees) {
      if (emp.id) byId.set(String(emp.id), emp);
      if (emp.biometricId) byBio.set(String(emp.biometricId).trim().toLowerCase(), emp);
      if ((emp as any).employeeId) byBio.set(String((emp as any).employeeId).trim().toLowerCase(), emp);
    }
    return { byId, byBio };
  }, [employees]);

  const enrichedPunches = useMemo(() => {
    return realPunches.map((p) => {
      const emp =
        (p.employeeId && employeeLookupByBio.byId.get(p.employeeId)) ||
        employeeLookupByBio.byBio.get(p.biometricId.trim().toLowerCase()) ||
        null;
      return {
        ...p,
        resolvedEmployee: emp,
        resolvedName: emp?.name || p.staffName || '',
        isMatched: Boolean(emp),
        sourceLabel: formatSourceLabel(p.source),
      };
    });
  }, [realPunches, employeeLookupByBio]);

  const uniquePunchDevices = useMemo(() => {
    const map = new Map<string, string>();
    for (const dev of devices) {
      map.set(dev.serialNumber, dev.name || dev.serialNumber);
    }
    for (const p of enrichedPunches) {
      if (p.deviceNo && !map.has(p.deviceNo)) {
        map.set(p.deviceNo, p.deviceName || p.deviceNo);
      }
    }
    return Array.from(map.entries()).map(([id, label]) => ({ id, label }));
  }, [devices, enrichedPunches]);

  const uniquePunchSources = useMemo(() => {
    const set = new Set<string>();
    for (const p of enrichedPunches) {
      set.add(p.sourceLabel);
    }
    return Array.from(set);
  }, [enrichedPunches]);

  const filteredPunches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = enrichedPunches.filter((p) => {
      if (filterDate && p.logDate !== filterDate) return false;
      if (filterDevice !== 'ALL' && p.deviceNo !== filterDevice && p.deviceName !== filterDevice) return false;
      if (filterDirection !== 'ALL' && p.direction !== filterDirection) return false;
      if (filterSource !== 'ALL' && p.sourceLabel !== filterSource) return false;
      if (filterMapping === 'matched' && !p.isMatched) return false;
      if (filterMapping === 'unmapped' && p.isMatched) return false;
      if (q) {
        const hay = `${p.resolvedName} ${p.biometricId} ${p.deviceNo} ${p.deviceName} ${p.sourceLabel}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    return reverseOrder ? [...list].reverse() : list;
  }, [
    enrichedPunches,
    filterDate,
    filterDevice,
    filterDirection,
    filterSource,
    filterMapping,
    searchQuery,
    reverseOrder,
  ]);

  const punchStats = useMemo(() => {
    const staffSet = new Set<string>();
    let inCount = 0;
    let outCount = 0;
    let unmappedCount = 0;
    for (const p of filteredPunches) {
      staffSet.add(p.biometricId);
      if (p.direction === 'Out') outCount++;
      else inCount++;
      if (!p.isMatched) unmappedCount++;
    }
    return {
      total: filteredPunches.length,
      uniqueStaff: staffSet.size,
      inCount,
      outCount,
      unmappedCount,
    };
  }, [filteredPunches]);

  const handleExportCsv = () => {
    if (filteredPunches.length === 0) return;
    const headers = ['Date', 'Time', 'Biometric PIN', 'Staff Name', 'Direction', 'Device ID', 'Device Name', 'Source'];
    const escape = (val: string) => `"${String(val || '').replace(/"/g, '""')}"`;
    const lines = [
      headers.join(','),
      ...filteredPunches.map((p) =>
        [
          p.logDate,
          p.logTime,
          p.biometricId,
          p.resolvedName || 'Unmapped',
          p.direction,
          p.deviceNo,
          p.deviceName,
          p.sourceLabel,
        ]
          .map(escape)
          .join(',')
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `biometric-punches-${currentBranchId}-${selectedMonthKey}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const resetFilters = () => {
    setSearchQuery('');
    setFilterDate('');
    setFilterDevice('ALL');
    setFilterDirection('ALL');
    setFilterSource('ALL');
    setFilterMapping('ALL');
  };

  const activeLanIp = selectedLanIp || networkInfo?.primaryLanIp || '127.0.0.1';
  const activePort = networkInfo?.serverPort || '34567';
  const activePushPath = networkInfo?.recommendedPushPath || '/index.php';
  const activeFullPushUrl = `http://${activeLanIp}:${activePort}${activePushPath}`;

  return (
    <div className="space-y-6">
      {/* ─── HEADER & MODE SELECTOR ───────────────────────────── */}
      <div className="bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 rounded-3xl p-6 md:p-8 text-white shadow-xl border border-slate-800 relative overflow-hidden">
        <div className="absolute top-0 right-0 w-96 h-96 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20" />
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 relative z-10">
          <div className="space-y-2">
            <div className="flex items-center gap-3">
              <span className="p-3 bg-emerald-600/30 text-emerald-300 rounded-2xl border border-emerald-400/40 shadow-inner">
                <Monitor className="h-7 w-7" />
              </span>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-xl md:text-2xl font-black tracking-tight text-white">
                    Direct Biometric Machine Connection &amp; LAN Hub
                  </h2>
                  <Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-400/40 text-[10px] uppercase font-bold tracking-wider">
                    {networkInfo?.isCloudHosted ? 'Cloud Hosted' : `LAN Host: ${activeLanIp}`}
                  </Badge>
                </div>
                <p className="text-xs md:text-sm text-slate-300 max-w-2xl leading-relaxed mt-1">
                  Connect RealTime / ZKTeco / BioMax terminals directly over your local Wi-Fi or Ethernet LAN — monitor Connected/Disconnected status and filter real hardware punch logs.
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              onClick={() => setAddDeviceOpen(true)}
              className="bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs h-10 px-4 rounded-xl shadow-lg gap-2"
            >
              <Plus className="h-4 w-4" />
              Add LAN Machine
            </Button>
            {queueStatus.pendingCount > 0 && (
              <Button
                onClick={handleFlushQueue}
                disabled={isSyncingQueue}
                className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs h-10 px-4 rounded-xl shadow-lg gap-2"
              >
                <CloudUpload className={`h-4 w-4 ${isSyncingQueue ? 'animate-spin' : ''}`} />
                {isSyncingQueue ? 'Syncing...' : `Sync Queue (${queueStatus.pendingCount})`}
              </Button>
            )}
          </div>
        </div>

        {/* ─── 3 CLEAR CONNECTION METHODS ────────────────────────── */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-6 pt-6 border-t border-slate-800">
          <button
            type="button"
            onClick={() => setActiveSubTab('embedded-fk')}
            className={`text-left p-4 rounded-2xl border transition-all ${
              activeSubTab === 'embedded-fk'
                ? 'bg-emerald-950/90 border-emerald-400 shadow-md ring-2 ring-emerald-400'
                : 'bg-slate-950/60 border-slate-800 hover:border-slate-700'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="p-2 rounded-xl bg-emerald-900/60 text-emerald-300">
                <Radio className="h-5 w-5" />
              </span>
              <Badge className="bg-emerald-900/80 text-emerald-200 border-emerald-500/40 text-[10px] font-bold uppercase">
                Option 1 • Recommended
              </Badge>
            </div>
            <div className="text-sm font-black text-white">Direct LAN Push (Machine → PC)</div>
            <div className="text-xs text-emerald-300 font-bold mt-1">
              Embedded Local FK Server • Push to {activeLanIp}:{activePort}/index.php
            </div>
            <div className="text-[11px] text-slate-400 mt-1">
              RealTime / FKWeb terminal sends every swipe instantly over Wi-Fi/LAN.
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('lan-tcp')}
            className={`text-left p-4 rounded-2xl border transition-all ${
              activeSubTab === 'lan-tcp'
                ? 'bg-indigo-950/90 border-indigo-400 shadow-md ring-2 ring-indigo-400'
                : 'bg-slate-950/60 border-slate-800 hover:border-slate-700'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="p-2 rounded-xl bg-indigo-900/60 text-indigo-300">
                <Network className="h-5 w-5" />
              </span>
              <Badge className="bg-indigo-900/80 text-indigo-200 border-indigo-500/40 text-[10px] font-bold uppercase">
                Option 2 • Direct IP:Port
              </Badge>
            </div>
            <div className="text-sm font-black text-white">Direct LAN TCP/IP Socket Pull (App → Machine)</div>
            <div className="text-xs text-indigo-300 font-bold mt-1">
              Connect via IP:5005 or IP:4370
            </div>
            <div className="text-[11px] text-slate-400 mt-1">
              Test socket connection &amp; pull stored punches directly from device IP.
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('offline-mode')}
            className={`text-left p-4 rounded-2xl border transition-all ${
              activeSubTab === 'offline-mode'
                ? 'bg-purple-950/90 border-purple-400 shadow-md ring-2 ring-purple-400'
                : 'bg-slate-950/60 border-slate-800 hover:border-slate-700'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="p-2 rounded-xl bg-purple-900/60 text-purple-300">
                <HardDrive className="h-5 w-5" />
              </span>
              <Badge className="bg-purple-900/80 text-purple-200 border-purple-500/40 text-[10px] font-bold uppercase">
                Option 3 • Offline USB
              </Badge>
            </div>
            <div className="text-sm font-black text-white">Offline USB &amp; File Importer</div>
            <div className="text-xs text-purple-300 font-bold mt-1">
              DAT · TXT · Excel · PDF Pen Drive Import
            </div>
            <div className="text-[11px] text-slate-400 mt-1">
              Zero-network manual import with automatic staff ID mapping.
            </div>
          </button>
        </div>

        {/* Queue Quick Toggle Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 mt-4 pt-3 border-t border-slate-800/60 text-xs">
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1.5 text-emerald-300 font-bold">
              <Wifi className="h-3.5 w-3.5" />
              {connectedDeviceCount} Connected
            </span>
            <span className="text-slate-600">|</span>
            <span className="flex items-center gap-1.5 text-rose-300 font-bold">
              <WifiOff className="h-3.5 w-3.5" />
              {disconnectedDeviceCount} Disconnected
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveSubTab('offline-queue')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all ${
                activeSubTab === 'offline-queue'
                  ? 'bg-amber-900/80 text-amber-200 border border-amber-500/60'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
              }`}
            >
              Offline Queue &amp; Cloud Sync ({queueStatus.pendingCount} pending)
            </button>
          </div>
        </div>

        {tcpMessage && (
          <div
            className={`mt-4 p-3 rounded-xl border flex items-center gap-2 text-xs ${
              tcpStatus === 'connected'
                ? 'bg-emerald-950/80 border-emerald-700 text-emerald-300'
                : tcpStatus === 'error'
                ? 'bg-red-950/80 border-red-700 text-red-300'
                : 'bg-slate-950/80 border-slate-700 text-slate-300'
            }`}
          >
            {tcpStatus === 'connected' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            ) : tcpStatus === 'error' ? (
              <AlertTriangle className="h-4 w-4 shrink-0 text-red-400" />
            ) : (
              <Activity className="h-4 w-4 shrink-0 text-indigo-400 animate-spin" />
            )}
            <span>{tcpMessage}</span>
          </div>
        )}
      </div>

      {/* ─── CONNECTED / DISCONNECTED DEVICES STATUS MONITOR ────── */}
      <Card className="rounded-3xl border-slate-200 shadow-sm overflow-hidden">
        <CardHeader className="bg-slate-50/80 border-b border-slate-200 pb-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle className="text-base font-black text-slate-900">
                  Biometric Devices Connection Status
                </CardTitle>
                <Badge className="bg-emerald-100 text-emerald-800 border-emerald-300 text-xs font-bold gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                  <Wifi className="h-3 w-3" />
                  {connectedDeviceCount} Connected
                </Badge>
                <Badge className="bg-rose-100 text-rose-800 border-rose-300 text-xs font-bold gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-rose-500" />
                  <WifiOff className="h-3 w-3" />
                  {disconnectedDeviceCount} Disconnected
                </Badge>
              </div>
              <CardDescription className="text-xs">
                Live status of registered LAN &amp; Push biometric machines for branch <b>{currentBranchId}</b>.
              </CardDescription>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Select value={deviceFilter} onValueChange={(v: any) => setDeviceFilter(v)}>
                <SelectTrigger className="h-8 w-40 text-xs font-bold bg-white">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Devices ({enrichedDevices.length})</SelectItem>
                  <SelectItem value="connected">Connected ({connectedDeviceCount})</SelectItem>
                  <SelectItem value="disconnected">Disconnected ({disconnectedDeviceCount})</SelectItem>
                </SelectContent>
              </Select>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isProbingAll || isLoadingDevices}
                onClick={handleProbeAllDevices}
                className="h-8 text-xs font-bold gap-1.5 bg-white"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isProbingAll || isLoadingDevices ? 'animate-spin' : ''}`} />
                Ping / Check All
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => setAddDeviceOpen(true)}
                className="h-8 text-xs font-bold gap-1.5 bg-slate-900 hover:bg-slate-800 text-white"
              >
                <Plus className="h-3.5 w-3.5" />
                Add LAN Machine
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-4">
          {filteredDevices.length === 0 ? (
            <div className="p-6 text-center rounded-2xl border border-dashed border-slate-300 bg-slate-50/50 space-y-2">
              <WifiOff className="h-7 w-7 text-slate-400 mx-auto" />
              <p className="text-sm font-bold text-slate-700">
                {devices.length === 0
                  ? 'No biometric machines registered for this branch yet.'
                  : 'No devices match the selected connection filter.'}
              </p>
              <p className="text-xs text-slate-500">
                Click <b>Add LAN Machine</b> to register your terminal&apos;s Serial Number or IP:Port so we can monitor Connected / Disconnected status.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
              {filteredDevices.map(({ device, conn }) => {
                const rawIpPort = String(device.ipAddress || '').trim();
                const hasLanIp = /^(192\.168\.|10\.|127\.|172\.(1[6-9]|2\d|3[01])\.)/.test(rawIpPort);
                const [ipOnly, portOnly] = rawIpPort.split(':');
                const isThisProbing = probingDeviceId === device.id;

                return (
                  <div
                    key={device.id}
                    className={`p-4 rounded-2xl border transition-all space-y-3 ${
                      conn.connected
                        ? 'bg-emerald-50/40 border-emerald-200'
                        : 'bg-rose-50/30 border-rose-200'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className={`h-2.5 w-2.5 rounded-full shrink-0 ${
                              conn.connected ? 'bg-emerald-500 animate-pulse' : 'bg-rose-500'
                            }`}
                          />
                          <span className="text-sm font-black text-slate-900 truncate">{device.name}</span>
                        </div>
                        <div className="text-[11px] font-mono text-slate-600 mt-0.5 truncate">
                          SN/ID: <b className="text-slate-800">{device.serialNumber}</b>
                          {rawIpPort ? ` · ${rawIpPort}` : ''}
                        </div>
                      </div>

                      <Badge
                        className={`shrink-0 text-[10px] font-bold gap-1 ${
                          conn.connected
                            ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                            : 'bg-rose-100 text-rose-800 border-rose-300'
                        }`}
                      >
                        {conn.connected ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
                        {conn.connected ? 'Connected' : 'Disconnected'}
                      </Badge>
                    </div>

                    <div className="text-[11px] text-slate-600 space-y-0.5 bg-white/80 rounded-xl p-2.5 border border-slate-200/70">
                      <div className="font-semibold text-slate-800">{conn.label}</div>
                      <div className="text-slate-500">{conn.detail}</div>
                      <div className="flex items-center justify-between pt-1 text-[10px] text-slate-500">
                        <span>Punches: <b className="text-slate-800">{device.totalPunchesReceived || 0}</b></span>
                        <span>
                          Last Punch:{' '}
                          <b className="text-slate-800">
                            {device.lastPunchAt ? new Date(device.lastPunchAt).toLocaleString() : 'None'}
                          </b>
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={isThisProbing}
                          onClick={() => handleProbeSingleDevice(device)}
                          className="h-7 text-[11px] font-bold bg-white px-2.5 gap-1"
                        >
                          <RefreshCw className={`h-3 w-3 ${isThisProbing ? 'animate-spin' : ''}`} />
                          Test
                        </Button>
                        {hasLanIp && (
                          <Button
                            type="button"
                            size="sm"
                            disabled={isPullingTcp}
                            onClick={() => handlePullTcpPunches(ipOnly, Number(portOnly) || 5005, device.id)}
                            className="h-7 text-[11px] font-bold bg-indigo-700 hover:bg-indigo-800 text-white px-2.5 gap-1"
                          >
                            <Download className="h-3 w-3" />
                            Pull
                          </Button>
                        )}
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => handleDeleteDevice(device.id)}
                        className="h-7 w-7 p-0 text-slate-400 hover:text-rose-600"
                        title="Remove Device"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* ─── OPTION 1: CRYSTAL-CLEAR DIRECT LAN PUSH SETUP ─────── */}
      {activeSubTab === 'embedded-fk' && (
        <Card className="rounded-3xl border-emerald-200 shadow-sm overflow-hidden">
          <CardHeader className="bg-gradient-to-r from-emerald-50/80 to-white border-b border-emerald-100 pb-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base text-slate-900 font-black">
                  Direct LAN Wi-Fi Push Setup (Machine → PC /index.php)
                </CardTitle>
                <CardDescription className="text-xs">
                  Enter these exact auto-detected values in your biometric machine&apos;s <b>Comm / Cloud Server / Web Server</b> menu.
                </CardDescription>
              </div>
              <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200 text-xs font-bold self-start md:self-auto">
                Receiver Listening on Port {activePort}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="p-6 space-y-5">
            {networkInfo?.isCloudHosted && (
              <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 flex items-start gap-2.5 text-xs text-amber-900">
                <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <b>You are viewing the Cloud Web Portal.</b> To push over local Wi-Fi/LAN without internet routing, open the <b>SGPC Ledger Desktop App</b> on your branch PC — it auto-detects your PC&apos;s <code className="font-mono font-bold">192.168.x.x</code> address. Or configure the machine to push directly to <code className="font-mono font-bold">{activeFullPushUrl}</code> over internet.
                </div>
              </div>
            )}

            {/* Detected PC LAN IPs */}
            {networkInfo && networkInfo.lanInterfaces.length > 0 && (
              <div className="space-y-2">
                <Label className="text-xs font-bold text-slate-700">
                  Detected Local LAN IPv4 Addresses on This Computer (Click to select):
                </Label>
                <div className="flex flex-wrap gap-2">
                  {networkInfo.lanInterfaces.map((iface) => {
                    const isSelected = activeLanIp === iface.address;
                    return (
                      <button
                        key={`${iface.name}_${iface.address}`}
                        type="button"
                        onClick={() => setSelectedLanIp(iface.address)}
                        className={`px-3 py-1.5 rounded-xl border text-xs font-mono font-bold flex items-center gap-2 transition-all ${
                          isSelected
                            ? 'bg-emerald-700 text-white border-emerald-700 shadow-sm'
                            : 'bg-slate-50 text-slate-800 border-slate-300 hover:bg-slate-100'
                        }`}
                      >
                        <Wifi className="h-3.5 w-3.5" />
                        <span>{iface.address}</span>
                        <span className={`text-[10px] font-sans ${isSelected ? 'text-emerald-100' : 'text-slate-500'}`}>
                          ({iface.name})
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 4 Exact Machine Screen Values */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-500 uppercase">1. Server IP</span>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => handleCopy(activeLanIp, 'ip')}
                    className="h-6 px-2 text-[11px] gap-1"
                  >
                    {copiedField === 'ip' ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                    Copy
                  </Button>
                </div>
                <div className="font-mono text-sm font-black text-slate-900 select-all">{activeLanIp}</div>
                <div className="text-[10px] text-slate-500">Enter in Terminal &rarr; Server IP</div>
              </div>

              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-500 uppercase">2. Server Port</span>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => handleCopy(activePort, 'port')}
                    className="h-6 px-2 text-[11px] gap-1"
                  >
                    {copiedField === 'port' ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                    Copy
                  </Button>
                </div>
                <div className="font-mono text-sm font-black text-slate-900 select-all">{activePort}</div>
                <div className="text-[10px] text-slate-500">HTTP Push Port on this PC</div>
              </div>

              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-500 uppercase">3. Request Path</span>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => handleCopy(activePushPath, 'path')}
                    className="h-6 px-2 text-[11px] gap-1"
                  >
                    {copiedField === 'path' ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                    Copy
                  </Button>
                </div>
                <div className="font-mono text-xs font-black text-emerald-700 truncate select-all" title={activePushPath}>
                  {activePushPath}
                </div>
                <div className="text-[10px] text-slate-500">
                  {networkInfo?.hasApiKey ? 'Includes Branch API Key' : 'Also supports /Default.aspx'}
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-500 uppercase">4. Device Serial / ID</span>
                </div>
                <div className="font-mono text-sm font-black text-slate-900">
                  {devices[0]?.serialNumber || 'Register Below ↑'}
                </div>
                <div className="text-[10px] text-slate-500">Must match a Registered Device ID above</div>
              </div>
            </div>

            {/* Full URL Bar + Quick Step-by-Step */}
            <div className="p-4 rounded-2xl bg-slate-900 text-white space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="text-xs font-black uppercase text-emerald-400">
                  Complete Machine Push URL (For Firmware Supporting Full URL Field)
                </div>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => handleCopy(activeFullPushUrl, 'fullurl')}
                  className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs h-7 px-3 gap-1.5 self-start sm:self-auto"
                >
                  {copiedField === 'fullurl' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  {copiedField === 'fullurl' ? 'Copied URL' : 'Copy Full URL'}
                </Button>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 font-mono text-xs text-emerald-300 break-all select-all">
                {activeFullPushUrl}
              </div>
              <ol className="grid grid-cols-1 md:grid-cols-3 gap-3 text-[11px] text-slate-300 pt-1">
                <li className="p-2.5 rounded-xl bg-slate-800/80 border border-slate-700/80">
                  <b className="text-white block mb-0.5">Step 1: Register Device ID</b>
                  Click <b>Add LAN Machine</b> above and enter the machine&apos;s exact Serial Number / Device ID so punches are authorized for branch <b>{currentBranchId}</b>.
                </li>
                <li className="p-2.5 rounded-xl bg-slate-800/80 border border-slate-700/80">
                  <b className="text-white block mb-0.5">Step 2: Set IP &amp; Port on Machine</b>
                  Connect machine &amp; PC to the same Wi-Fi/LAN. In machine <b>Comm &rarr; Web Server</b>, set IP <code className="text-emerald-300">{activeLanIp}</code>, Port <code className="text-emerald-300">{activePort}</code>, Path <code className="text-emerald-300">/index.php</code>.
                </li>
                <li className="p-2.5 rounded-xl bg-slate-800/80 border border-slate-700/80">
                  <b className="text-white block mb-0.5">Step 3: Live Sign &amp; Punches</b>
                  As soon as the machine sends its first heartbeat or punch, its card flips to <b className="text-emerald-400">Connected</b> and swipes appear in Real Punch Data below.
                </li>
              </ol>
            </div>
          </CardContent>
        </Card>
      )}

      {/* ─── OPTION 2: DIRECT LAN TCP/IP PULL ─────────────────── */}
      {activeSubTab === 'lan-tcp' && (
        <Card className="rounded-3xl border-indigo-200 shadow-sm overflow-hidden">
          <CardHeader className="bg-gradient-to-r from-indigo-50/80 to-white border-b border-indigo-100 pb-4">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-base text-slate-900 font-black">
                  Direct LAN TCP/IP Pull Setup (App &rarr; Machine IP:Port)
                </CardTitle>
                <CardDescription className="text-xs">
                  Probe any ZKTeco / RealTime / eSSL machine directly over LAN TCP socket and extract buffered punches without third-party software.
                </CardDescription>
              </div>
              <Badge
                className={
                  tcpStatus === 'connected'
                    ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                    : tcpStatus === 'error'
                    ? 'bg-rose-100 text-rose-800 border-rose-200'
                    : 'bg-slate-100 text-slate-800 border-slate-200'
                }
              >
                {tcpStatus === 'connected' ? `Connected (${latency}ms)` : tcpStatus === 'error' ? 'Disconnected' : 'Ready'}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="p-6 space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div className="space-y-2">
                <Label className="text-xs font-bold text-slate-700">Machine IP Address</Label>
                <Input
                  value={machineIp}
                  onChange={(e) => setMachineIp(e.target.value)}
                  placeholder="e.g. 192.168.18.198"
                  className="font-mono text-xs bg-slate-50 border-slate-300"
                />
                <p className="text-[11px] text-slate-500">From Machine Menu &rarr; Ethernet/Wi-Fi IP.</p>
              </div>

              <div className="space-y-2">
                <Label className="text-xs font-bold text-slate-700">TCP Port</Label>
                <Input
                  value={machinePort}
                  onChange={(e) => setMachinePort(e.target.value)}
                  placeholder="4370 or 5005"
                  className="font-mono text-xs bg-slate-50 border-slate-300"
                />
                <p className="text-[11px] text-slate-500">ZKTeco / eSSL: 4370 · RealTime: 5005.</p>
              </div>

              <div className="space-y-2 flex flex-col justify-end">
                <Button
                  onClick={() => handleTestTcp()}
                  disabled={tcpStatus === 'testing' || isPullingTcp}
                  variant="outline"
                  className="border-indigo-300 hover:bg-indigo-50 text-indigo-700 font-bold text-xs h-10 rounded-xl gap-2 shadow-sm"
                >
                  <RefreshCw className={`h-4 w-4 ${tcpStatus === 'testing' && !isPullingTcp ? 'animate-spin' : ''}`} />
                  {tcpStatus === 'testing' && !isPullingTcp ? 'Probing...' : 'Test LAN Socket'}
                </Button>
                <p className="text-[11px] text-slate-500">Verifies Connected / Disconnected sign.</p>
              </div>

              <div className="space-y-2 flex flex-col justify-end">
                <Button
                  onClick={() => handlePullTcpPunches()}
                  disabled={isPullingTcp}
                  className="bg-indigo-700 hover:bg-indigo-800 text-white font-black text-xs h-10 rounded-xl gap-2 shadow-md shadow-indigo-700/20"
                >
                  <Download className={`h-4 w-4 ${isPullingTcp ? 'animate-bounce' : ''}`} />
                  {isPullingTcp ? 'Pulling Punches...' : 'Pull Real Punches'}
                </Button>
                <p className="text-[11px] text-slate-500">Extracts logs directly into Real Punch Table.</p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* ─── OPTION 3: OFFLINE MODE (USB / DAT / EXCEL / PDF) ───── */}
      {activeSubTab === 'offline-mode' && (
        <Card className="rounded-3xl border-purple-200 shadow-sm overflow-hidden">
          <CardHeader className="bg-gradient-to-r from-purple-50/80 to-white border-b border-purple-100 pb-4">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-base text-slate-900 font-black">
                  Offline USB &amp; File Importer
                </CardTitle>
                <CardDescription className="text-xs">
                  Import exported attendance records from USB flash drives, ZKTeco attlog.dat, RealTime text files, Excel sheets, or PDF reports.
                </CardDescription>
              </div>
              <Badge className="bg-purple-100 text-purple-800 border-purple-200 text-xs font-bold">
                Offline File Importer
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="p-6 space-y-5">
            <div
              onClick={() => fileInputRef.current?.click()}
              className="border-2 border-dashed border-purple-300 hover:border-purple-500 bg-purple-50/30 hover:bg-purple-50/60 rounded-3xl p-10 text-center cursor-pointer transition-all space-y-3"
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".dat,.txt,.log,.tsv,.csv,.xlsx,.xls,.pdf"
                onChange={handleUsbFileChange}
                className="hidden"
              />
              <div className="h-14 w-14 bg-purple-100 text-purple-700 rounded-2xl flex items-center justify-center mx-auto shadow-sm">
                <Upload className="h-7 w-7" />
              </div>
              <div>
                <p className="text-sm font-black text-slate-900">
                  {usbFile ? usbFile.name : 'Click to select or drag & drop attendance report / biometric log file'}
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Supports ZKTeco <code className="text-purple-700 font-mono font-bold">attlog.dat</code>, RealTime <code className="text-purple-700 font-mono font-bold">.txt/.log</code>, Excel <code className="text-purple-700 font-mono font-bold">.xlsx</code>, CSV, or PDF reports
                </p>
              </div>
            </div>

            {availableUsbPeriods.length > 0 && (
              <div className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50 p-4">
                <p className="text-sm font-bold text-amber-950">File contains punches for other months:</p>
                <div className="flex flex-wrap gap-2">
                  {availableUsbPeriods.map((period) => (
                    <Button
                      key={`${period.year}-${period.month}`}
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={!usbFile || isParsingUsb}
                      onClick={() => {
                        if (!usbFile) return;
                        if (onAttendancePeriodChange) onAttendancePeriodChange(period.month, period.year);
                        void importUsbFile(usbFile, period.month, period.year);
                      }}
                      className="border-amber-300 bg-white font-bold text-amber-900 hover:bg-amber-100 text-xs"
                    >
                      Import {new Date(period.year, period.month - 1).toLocaleString('en', { month: 'long', year: 'numeric' })}
                    </Button>
                  ))}
                </div>
              </div>
            )}

            {usbSummary && (
              <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                <span className="text-xs font-bold text-emerald-800">{usbSummary}</span>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* ─── OPTION 4: OFFLINE QUEUE & CLOUD SYNC ───────────────── */}
      {activeSubTab === 'offline-queue' && (
        <Card className="rounded-3xl border-amber-200 shadow-sm overflow-hidden">
          <CardHeader className="bg-gradient-to-r from-amber-50/80 to-white border-b border-amber-100 pb-4">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-base text-slate-900 font-black">
                  Offline Attendance Queue &amp; Cloud Synchronization
                </CardTitle>
                <CardDescription className="text-xs">
                  Punches captured offline are stored locally and synchronized automatically when internet is available.
                </CardDescription>
              </div>
              <Badge className="bg-amber-100 text-amber-800 border-amber-200 text-xs font-bold">
                Local Queue
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="p-6 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200">
                <span className="text-amber-800 text-[11px] font-bold uppercase block">Pending Offline Punches</span>
                <span className="text-2xl font-black text-amber-950 font-mono">{queueStatus.pendingCount}</span>
              </div>
              <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200">
                <span className="text-emerald-800 text-[11px] font-bold uppercase block">Delivered to Cloud</span>
                <span className="text-2xl font-black text-emerald-950 font-mono">{queueStatus.deliveredCount}</span>
              </div>
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                <span className="text-slate-600 text-[11px] font-bold uppercase block">Last Sync</span>
                <span className="text-xs font-bold text-slate-900 font-mono block mt-2">
                  {queueStatus.lastSyncTime ? new Date(queueStatus.lastSyncTime).toLocaleTimeString() : 'Not yet synced'}
                </span>
              </div>
            </div>
            <div className="flex items-center justify-between p-4 rounded-2xl bg-slate-50 border border-slate-200">
              <div className="text-xs text-slate-700 font-semibold">
                Force upload pending local queue records to cloud Attendance Matrix.
              </div>
              <Button
                onClick={handleFlushQueue}
                disabled={isSyncingQueue || queueStatus.pendingCount === 0}
                className="bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs h-9 px-4 rounded-xl gap-2"
              >
                <CloudUpload className={`h-4 w-4 ${isSyncingQueue ? 'animate-spin' : ''}`} />
                {isSyncingQueue ? 'Uploading...' : 'Upload Now'}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* ─── REAL HARDWARE PUNCH DATA WITH FILTERS ────────────── */}
      <Card className="rounded-3xl border-slate-200 shadow-sm overflow-hidden">
        <CardHeader className="bg-slate-50/80 border-b border-slate-200 pb-4 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-emerald-700" />
                <CardTitle className="text-base font-black text-slate-900">
                  Real Biometric Punch Data Explorer
                </CardTitle>
                <Badge variant="secondary" className="text-[11px] font-bold">
                  {punchStats.total} Showing / {realPunches.length} Loaded
                </Badge>
              </div>
              <CardDescription className="text-xs mt-0.5">
                Live raw hardware swipes from Firestore, local terminal cache, and offline queue — filter by staff, date, device, direction, source, or mapping status.
              </CardDescription>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setReverseOrder((r) => !r)}
                className="h-8 text-xs font-bold gap-1 bg-white"
              >
                <ArrowUpDown className="h-3.5 w-3.5" />
                {reverseOrder ? 'Oldest First' : 'Newest First'}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleExportCsv}
                disabled={filteredPunches.length === 0}
                className="h-8 text-xs font-bold gap-1 bg-white"
              >
                <Download className="h-3.5 w-3.5" />
                CSV
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={fetchRealPunches}
                disabled={isLoadingPunches}
                className="h-8 text-xs font-bold gap-1 bg-emerald-700 hover:bg-emerald-800 text-white"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isLoadingPunches ? 'animate-spin' : ''}`} />
                Refresh Punches
              </Button>
            </div>
          </div>

          {/* Interactive Filters Bar */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 pt-1">
            {/* 1. Search Box */}
            <div className="relative sm:col-span-2 lg:col-span-2">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search Staff Name, Biometric PIN, or Device ID..."
                className="h-8 pl-8 pr-7 text-xs bg-white border-slate-300"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* 2. Month Scope */}
            <Select value={filterMonthScope} onValueChange={(v: any) => setFilterMonthScope(v)}>
              <SelectTrigger className="h-8 text-xs bg-white border-slate-300 font-medium">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="selected">Month: {selectedMonthKey}</SelectItem>
                <SelectItem value="all">All Months (Latest 10k)</SelectItem>
              </SelectContent>
            </Select>

            {/* 3. Specific Date */}
            <div className="flex items-center gap-1">
              <Input
                type="date"
                value={filterDate}
                onChange={(e) => setFilterDate(e.target.value)}
                className="h-8 text-xs bg-white border-slate-300"
              />
              {filterDate && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setFilterDate('')}
                  className="h-8 px-2 text-slate-500"
                  title="Clear Date"
                >
                  <X className="h-3.5 w-3.5" />
                </Button>
              )}
            </div>

            {/* 4. Device Filter */}
            <Select value={filterDevice} onValueChange={setFilterDevice}>
              <SelectTrigger className="h-8 text-xs bg-white border-slate-300 font-medium">
                <SelectValue placeholder="All Devices" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Devices ({uniquePunchDevices.length})</SelectItem>
                {uniquePunchDevices.map((d) => (
                  <SelectItem key={d.id} value={d.id} className="text-xs">
                    {d.label} ({d.id})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {/* 5. Direction Filter */}
            <Select value={filterDirection} onValueChange={(v: any) => setFilterDirection(v)}>
              <SelectTrigger className="h-8 text-xs bg-white border-slate-300 font-medium">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Direction: All (In / Out)</SelectItem>
                <SelectItem value="In">In Punches Only</SelectItem>
                <SelectItem value="Out">Out Punches Only</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <Filter className="h-3.5 w-3.5 text-slate-500" />
              <Select value={filterSource} onValueChange={setFilterSource}>
                <SelectTrigger className="h-7 w-44 text-[11px] bg-white border-slate-300 font-medium">
                  <SelectValue placeholder="All Sources" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">Source: All Channels</SelectItem>
                  {uniquePunchSources.map((src) => (
                    <SelectItem key={src} value={src} className="text-xs">
                      {src}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select value={filterMapping} onValueChange={(v: any) => setFilterMapping(v)}>
                <SelectTrigger className="h-7 w-44 text-[11px] bg-white border-slate-300 font-medium">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">Mapping: All Staff</SelectItem>
                  <SelectItem value="matched">Matched Staff Only</SelectItem>
                  <SelectItem value="unmapped">Unmapped Biometric IDs</SelectItem>
                </SelectContent>
              </Select>

              {(searchQuery || filterDate || filterDevice !== 'ALL' || filterDirection !== 'ALL' || filterSource !== 'ALL' || filterMapping !== 'ALL') && (
                <Button type="button" variant="ghost" size="sm" onClick={resetFilters} className="h-7 text-[11px] text-rose-600 px-2">
                  Reset Filters
                </Button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold text-slate-600">
              <span>Staff: <b className="text-slate-900">{punchStats.uniqueStaff}</b></span>
              <span className="text-emerald-700">In: <b>{punchStats.inCount}</b></span>
              <span className="text-amber-700">Out: <b>{punchStats.outCount}</b></span>
              {punchStats.unmappedCount > 0 && (
                <span className="text-rose-700">Unmapped IDs: <b>{punchStats.unmappedCount}</b></span>
              )}
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {punchError && (
            <div className="p-4 bg-rose-50 border-b border-rose-200 text-xs text-rose-800 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0" />
              <span>{punchError}</span>
            </div>
          )}

          {isLoadingPunches && realPunches.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500 flex flex-col items-center gap-2">
              <RefreshCw className="h-5 w-5 animate-spin text-indigo-600" />
              Loading real hardware punch logs...
            </div>
          ) : filteredPunches.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500 space-y-1">
              <p className="font-bold text-slate-700">
                {realPunches.length === 0
                  ? `No real punches recorded for ${filterMonthScope === 'selected' ? selectedMonthKey : 'this branch'} yet.`
                  : 'No punches match your active filters.'}
              </p>
              <p>
                Connect a terminal via Direct LAN Push, click <b>Pull Real Punches</b>, or adjust filters above.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto max-h-[520px] overflow-y-auto">
              <Table>
                <TableHeader className="sticky top-0 bg-slate-100 z-10">
                  <TableRow>
                    <TableHead className="text-xs font-bold">Date</TableHead>
                    <TableHead className="text-xs font-bold">Time</TableHead>
                    <TableHead className="text-xs font-bold">Biometric PIN</TableHead>
                    <TableHead className="text-xs font-bold">Staff Member</TableHead>
                    <TableHead className="text-xs font-bold">Direction</TableHead>
                    <TableHead className="text-xs font-bold">Device / Terminal</TableHead>
                    <TableHead className="text-xs font-bold">Source</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredPunches.slice(0, 500).map((p, idx) => (
                    <TableRow key={p.id || idx} className="hover:bg-slate-50">
                      <TableCell className="text-xs font-medium text-slate-800 whitespace-nowrap">{p.logDate}</TableCell>
                      <TableCell className="font-mono text-xs text-slate-800 whitespace-nowrap">{p.logTime}</TableCell>
                      <TableCell>
                        <Badge variant="outline" className="font-mono text-xs bg-slate-50 text-slate-900">
                          {p.biometricId}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs">
                        {p.resolvedEmployee ? (
                          <div className="flex items-center gap-1.5">
                            <UserCheck className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                            <span className="font-bold text-slate-900">{p.resolvedEmployee.name}</span>
                          </div>
                        ) : (
                          <div className="flex items-center gap-2">
                            {p.staffName && <span className="text-slate-600">{p.staffName}</span>}
                            <Select onValueChange={(empId) => handleInlineMapStaff(p.biometricId, empId)}>
                              <SelectTrigger className="h-7 w-44 text-[11px] border-amber-300 bg-amber-50 text-amber-900 font-semibold">
                                <SelectValue placeholder="Assign Staff..." />
                              </SelectTrigger>
                              <SelectContent>
                                {employees.map((e) => (
                                  <SelectItem key={e.id} value={e.id!} className="text-xs">
                                    {e.name} {e.biometricId ? `(PIN: ${e.biometricId})` : ''}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="text-xs">
                        <Badge
                          variant="outline"
                          className={
                            p.direction === 'Out'
                              ? 'border-amber-400 bg-amber-50 text-amber-800 font-bold'
                              : 'border-emerald-400 bg-emerald-50 text-emerald-800 font-bold'
                          }
                        >
                          {p.direction}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs text-slate-700">
                        <span className="font-medium">{p.deviceName}</span>
                        {p.deviceNo && p.deviceNo !== p.deviceName && (
                          <span className="text-[10px] font-mono text-slate-400 ml-1">({p.deviceNo})</span>
                        )}
                      </TableCell>
                      <TableCell className="text-xs">
                        <Badge variant="secondary" className="text-[10px] font-mono">
                          {p.sourceLabel}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* ─── ADD LAN DEVICE DIALOG ────────────────────────────── */}
      <Dialog open={addDeviceOpen} onOpenChange={setAddDeviceOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Register LAN Biometric Terminal</DialogTitle>
            <DialogDescription>
              Add a RealTime, ZKTeco, or BioMax machine so it is authorized for branch <b>{currentBranchId}</b> and monitored as Connected / Disconnected.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">Machine Name</Label>
              <Input
                value={newDevName}
                onChange={(e) => setNewDevName(e.target.value)}
                placeholder="e.g. Main Gate Attendance Machine"
                className="text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">Device Serial Number / ID *</Label>
              <Input
                value={newDevSn}
                onChange={(e) => setNewDevSn(e.target.value)}
                placeholder="e.g. RSS202512136058 or 1"
                className="font-mono text-xs"
              />
              <p className="text-[11px] text-slate-500">Must match Device ID / dev_id sent by machine.</p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-bold">Machine LAN IP (Optional for Push)</Label>
                <Input
                  value={newDevIp}
                  onChange={(e) => setNewDevIp(e.target.value)}
                  placeholder="192.168.18.198"
                  className="font-mono text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-bold">TCP Port</Label>
                <Input
                  value={newDevPort}
                  onChange={(e) => setNewDevPort(e.target.value)}
                  placeholder="5005 or 4370"
                  className="font-mono text-xs"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">Connection Mode</Label>
              <Select value={newDevMode} onValueChange={(v: any) => setNewDevMode(v)}>
                <SelectTrigger className="text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="embedded_fk">Direct LAN Push (RealTime /index.php)</SelectItem>
                  <SelectItem value="tcp_direct">Direct LAN TCP Pull (IP:Port)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAddDeviceOpen(false)} disabled={isSavingNewDevice}>
              Cancel
            </Button>
            <Button
              onClick={handleAddLanDevice}
              disabled={isSavingNewDevice}
              className="bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold"
            >
              {isSavingNewDevice ? 'Testing & Saving...' : 'Save & Check Connection'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─── USB / SPREADSHEET STAFF MATCHING DIALOG ─────────────── */}
      <Dialog open={usbMatchDialogOpen} onOpenChange={setUsbMatchDialogOpen}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Match Biometric Terminal IDs to Staff</DialogTitle>
            <DialogDescription>
              Review staff matches for each device ID found in the file. Confirming links each employee&apos;s Biometric ID and synchronizes punches directly to the Attendance Matrix.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2">
            {usbMatches.map((match) => (
              <div
                key={match.biometricId}
                className="grid gap-3 rounded-xl border border-slate-200 p-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] sm:items-center bg-slate-50/50"
              >
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900">
                    Terminal Biometric ID: <span className="font-mono text-indigo-700">{match.biometricId}</span>
                  </p>
                  <p className="truncate text-xs text-slate-600">Name in file: {match.staffName || 'N/A'}</p>
                  <p className="text-[11px] text-slate-500 font-semibold">{match.punchDays} punches</p>
                </div>
                <Select
                  value={match.employeeId || UNASSIGNED_BIOMETRIC_ID}
                  onValueChange={(employeeId) =>
                    setUsbMatches((current) =>
                      current.map((item) =>
                        item.biometricId === match.biometricId
                          ? { ...item, employeeId: employeeId === UNASSIGNED_BIOMETRIC_ID ? '' : employeeId }
                          : item
                      )
                    )
                  }
                >
                  <SelectTrigger className="text-xs bg-white">
                    <SelectValue placeholder="Select staff member" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={UNASSIGNED_BIOMETRIC_ID}>Select staff member</SelectItem>
                    <SelectItem value={SKIP_BIOMETRIC_ID}>Skip this device ID</SelectItem>
                    {employees.map((emp) => (
                      <SelectItem key={emp.id} value={emp.id} className="text-xs">
                        {emp.name} {emp.biometricId ? `• Bio ID: ${emp.biometricId}` : ''}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ))}
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" onClick={() => setUsbMatchDialogOpen(false)} disabled={isSavingUsb}>
              Cancel
            </Button>
            <Button
              onClick={handleSaveUsbMappings}
              disabled={isSavingUsb || usbMatches.length === 0}
              className="bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs"
            >
              {isSavingUsb ? 'Saving & Calculating Attendance...' : 'Confirm Matches & Sync Attendance'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export { DesktopDirectBiometricHub as DirectBiometricHub };
