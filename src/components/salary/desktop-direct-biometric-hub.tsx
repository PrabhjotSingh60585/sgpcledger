'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { useData } from '@/context/data-context';
import {
  Monitor,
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
  Settings2,
  Clock,
  Terminal,
  Save,
  DoorOpen,
  Users,
} from 'lucide-react';
import type { BiometricDevice } from '@/lib/types';
import {
  getBiometricDevicesAction,
  saveBiometricDeviceAction,
  deleteBiometricDeviceAction,
} from '@/app/actions';
import { OfflineBiometricImporter } from './offline-biometric-importer';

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

interface SdkCommandRow {
  id: string;
  transId: string;
  devId: string;
  cmdCode: string;
  cmdParam?: string;
  status: 'pending' | 'running' | 'done' | 'error';
  result?: string | null;
  resultSummary?: string | null;
  createdAt?: string;
  completedAt?: string;
}

interface DesktopDirectBiometricHubProps {
  currentBranchId: string;
  attendanceMonth: number;
  attendanceYear: number;
  onAttendancePeriodChange?: (month: number, year: number) => void;
  onPunchesPulled?: (punches: any[], dataTable: any[]) => void | Promise<void>;
}

const UNASSIGNED_BIOMETRIC_ID = '__unassigned__';
const HEARTBEAT_ONLINE_WINDOW_MS = 15 * 60 * 1000;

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
  return {
    connected: false,
    label: dev.ipAddress && dev.ipAddress !== 'Cloud Push' ? 'Disconnected • Not Tested' : 'Disconnected • Awaiting Push',
    detail:
      dev.ipAddress && dev.ipAddress !== 'Cloud Push'
        ? 'Click Test to verify live LAN connectivity'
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
  const { employees = [], currentUser, updateEmployee } = useData();
  const getToken = useCallback(async () => (currentUser ? await currentUser.getIdToken() : ''), [currentUser]);

  // Consolidated desktop mode: 1) Online Biometric Pull Center, 2) Offline Method (USB & Queue)
  const [hubView, setHubView] = useState<'online-center' | 'offline-method'>('online-center');

  // Auto-detected Host Network Info & All Pull Center Settings (incl. SDK_Php_Mongo parameters)
  const [networkInfo, setNetworkInfo] = useState<NetworkInfoPayload | null>(null);
  const [selectedLanIp, setSelectedLanIp] = useState<string>('');
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const todayIso = new Date().toISOString().slice(0, 10);
  const monthStartIso = `${attendanceYear}-${String(attendanceMonth).padStart(2, '0')}-01`;

  // All Setting Parameters
  const [protocolMode, setProtocolMode] = useState<'hybrid' | 'fkweb_push' | 'lan_tcp'>('hybrid');
  const [machineIp, setMachineIp] = useState<string>('192.168.18.198');
  const [machinePort, setMachinePort] = useState<string>('5005');
  const [primaryDevId, setPrimaryDevId] = useState<string>('');
  const [pushPath, setPushPath] = useState<string>('/index.php');
  const [allowedIpsText, setAllowedIpsText] = useState<string>('127.0.0.1, 192.168., 10., *');
  const [enforceIpWhitelist, setEnforceIpWhitelist] = useState<boolean>(false);
  const [alternateIoMode, setAlternateIoMode] = useState<boolean>(true);
  const [timezoneName, setTimezoneName] = useState<string>('Asia/Kolkata');
  const [fkBinDataLib, setFkBinDataLib] = useState<string>('M50');
  const [logFromDate, setLogFromDate] = useState<string>(monthStartIso);
  const [logToDate, setLogToDate] = useState<string>(todayIso);
  const [mongoUri, setMongoUri] = useState<string>('mongodb://127.0.0.1:27017');
  const [mongoDb, setMongoDb] = useState<string>('biometric_db');
  const [isSavingConfig, setIsSavingConfig] = useState<boolean>(false);
  const [showAllSettings, setShowAllSettings] = useState<boolean>(true);

  // Live Auto-Refresh Controls
  const [autoRefreshEnabled, setAutoRefreshEnabled] = useState<boolean>(true);
  const [autoRefreshSec, setAutoRefreshSec] = useState<number>(5);
  const [autoPullTcpOnRefresh, setAutoPullTcpOnRefresh] = useState<boolean>(false);
  const [lastRefreshedAt, setLastRefreshedAt] = useState<string>('');
  const [isBackgroundRefreshing, setIsBackgroundRefreshing] = useState<boolean>(false);

  // Registered Devices & Probes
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

  // TCP Pull Status
  const [tcpStatus, setTcpStatus] = useState<'idle' | 'testing' | 'connected' | 'error'>('idle');
  const [tcpMessage, setTcpMessage] = useState<string>('');
  const [latency, setLatency] = useState<number | null>(null);
  const [isPullingTcp, setIsPullingTcp] = useState<boolean>(false);

  // SDK Command Queue (SDK_Php_Mongo command.php / admin.php)
  const [commands, setCommands] = useState<SdkCommandRow[]>([]);
  const [cmdUserId, setCmdUserId] = useState<string>('');
  const [isQueuingCmd, setIsQueuingCmd] = useState<boolean>(false);

  // Offline Queue State (for preserved Offline Method tab)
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

  // Fetch Network Info & Config Settings
  const fetchNetworkAndConfig = useCallback(async () => {
    if (!currentBranchId) return;
    try {
      const token = await getToken();
      const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};
      const [netRes, cfgRes] = await Promise.all([
        fetch(`/api/biometric/network-info?branchId=${encodeURIComponent(currentBranchId)}`, { headers }),
        fetch(`/api/biometric/config?branchId=${encodeURIComponent(currentBranchId)}`, { headers }),
      ]);

      if (netRes.ok) {
        const data: NetworkInfoPayload = await netRes.json();
        if (data.success) {
          setNetworkInfo(data);
          if (data.primaryLanIp) setSelectedLanIp((prev) => prev || data.primaryLanIp);
          if (data.localMachine?.ip) {
            setMachineIp((prev) => (prev === '192.168.18.198' ? data.localMachine!.ip! : prev));
            if (data.localMachine.port) setMachinePort(String(data.localMachine.port));
          }
        }
      }

      if (cfgRes.ok) {
        const cfgJson = await cfgRes.json();
        const cfg = cfgJson?.data;
        if (cfg) {
          if (cfg.ip) setMachineIp(String(cfg.ip));
          if (cfg.port) setMachinePort(String(cfg.port));
          if (Array.isArray(cfg.allowedIPs)) setAllowedIpsText(cfg.allowedIPs.join(', '));
          if (typeof cfg.enforceIpWhitelist === 'boolean') setEnforceIpWhitelist(cfg.enforceIpWhitelist);
          if (cfg.pullCenter) {
            const pc = cfg.pullCenter;
            if (pc.protocolMode) setProtocolMode(pc.protocolMode);
            if (pc.devId !== undefined) setPrimaryDevId(String(pc.devId || ''));
            if (pc.pushPath) setPushPath(String(pc.pushPath));
            if (typeof pc.alternateIoMode === 'boolean') setAlternateIoMode(pc.alternateIoMode);
            if (pc.timezone) setTimezoneName(String(pc.timezone));
            if (pc.fkBinDataLib) setFkBinDataLib(String(pc.fkBinDataLib));
            if (typeof pc.autoRefreshEnabled === 'boolean') setAutoRefreshEnabled(pc.autoRefreshEnabled);
            if (pc.autoRefreshIntervalSec) setAutoRefreshSec(Number(pc.autoRefreshIntervalSec) || 5);
            if (typeof pc.autoPullTcpOnRefresh === 'boolean') setAutoPullTcpOnRefresh(pc.autoPullTcpOnRefresh);
            if (pc.logFromDate) setLogFromDate(String(pc.logFromDate));
            if (pc.logToDate) setLogToDate(String(pc.logToDate));
            if (pc.mongoUri) setMongoUri(String(pc.mongoUri));
            if (pc.mongoDb) setMongoDb(String(pc.mongoDb));
          }
        }
      }
    } catch (_) { }
  }, [currentBranchId, getToken]);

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
      } catch (err: unknown) {
        return {
          connected: false,
          message: (err instanceof Error ? err.message : String(err)) || 'TCP probe failed',
          checkedAt,
        };
      }
    },
    [currentBranchId, getToken]
  );

  const fetchDevices = useCallback(
    async (runAutoProbe = false, silent = false) => {
      if (!currentBranchId) return;
      if (!silent) setIsLoadingDevices(true);
      try {
        const token = await getToken();
        if (!token) return;
        const res = await getBiometricDevicesAction(currentBranchId, token);
        if (res.success && Array.isArray(res.devices)) {
          const deviceList = res.devices;
          setDevices(deviceList);
          setPrimaryDevId((prev) => prev || deviceList[0]?.serialNumber || '');
          if (runAutoProbe) {
            const lanDevices = deviceList.filter(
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
        if (!silent) setIsLoadingDevices(false);
      }
    },
    [currentBranchId, getToken, probeDeviceIp]
  );

  const fetchCommands = useCallback(async () => {
    if (!currentBranchId) return;
    try {
      const token = await getToken();
      const res = await fetch(`/api/biometric/commands?branchId=${encodeURIComponent(currentBranchId)}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        cache: 'no-store',
      });
      if (!res.ok) return;
      const data = await res.json();
      if (data.success && Array.isArray(data.commands)) {
        setCommands(data.commands);
      }
    } catch (_) { }
  }, [currentBranchId, getToken]);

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
    } catch (_) { }
    return null;
  }, []);

  const fetchRealPunches = useCallback(
    async (silent = false) => {
      if (!currentBranchId) return;
      if (!silent) setIsLoadingPunches(true);
      if (!silent) setPunchError(null);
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
        } else if (!res.ok && !silent) {
          setPunchError(data?.error || 'Could not load biometric logs.');
        }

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
        setLastRefreshedAt(new Date().toLocaleTimeString());
      } catch (err: unknown) {
        if (!silent) setPunchError((err instanceof Error ? err.message : String(err)) || 'Error loading punch records');
      } finally {
        if (!silent) setIsLoadingPunches(false);
      }
    },
    [currentBranchId, filterMonthScope, selectedMonthKey, getToken, fetchQueueStatus]
  );

  // Pull punches directly via LAN TCP/IP Socket
  const handlePullTcpPunches = useCallback(
    async (overrideIp?: string, overridePort?: number, deviceId?: string, silent = false) => {
      const targetIp = (overrideIp || machineIp).trim();
      const targetPort = Number(overridePort || machinePort) || 5005;
      if (!targetIp) {
        if (!silent) toast({ title: 'Validation error', description: 'Machine IP is required', variant: 'destructive' });
        return;
      }

      if (!silent) {
        setIsPullingTcp(true);
        setTcpStatus('testing');
        setTcpMessage(`Connecting to ${targetIp}:${targetPort} and pulling real punches...`);
      }

      try {
        const electronAPI = (window as any).electronAPI;
        let pulledOk = false;
        let pulledRecords: any[] = [];
        let statusMsg = '';

        if (electronAPI && electronAPI.pullBiometricTcp) {
          const res = await electronAPI.pullBiometricTcp(targetIp, targetPort, 6000, currentBranchId);
          if (res.success) {
            pulledOk = true;
            pulledRecords = res.records || [];
            statusMsg = res.message;
            if (res.latencyMs) setLatency(res.latencyMs);
          }
        }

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
          if (!silent) {
            toast({
              title: 'LAN Sync Complete',
              description: statusMsg || `Pulled live attendance logs from ${targetIp}:${targetPort}.`,
            });
          }
          await fetchQueueStatus();
          await fetchRealPunches(silent);
          await fetchDevices(false, silent);
          if (onPunchesPulled) onPunchesPulled(pulledRecords, pulledRecords);
          window.dispatchEvent(new CustomEvent('sgpc-attendance-updated'));
        } else if (!silent) {
          setTcpStatus('error');
          setTcpMessage(statusMsg || `Could not pull punches from ${targetIp}:${targetPort}.`);
          toast({ title: 'LAN Pull Failed', description: statusMsg, variant: 'destructive' });
        }
      } catch (err: unknown) {
        if (!silent) {
          setTcpStatus('error');
          setTcpMessage((err instanceof Error ? err.message : String(err)));
          toast({ title: 'TCP Pull Error', description: (err instanceof Error ? err.message : String(err)), variant: 'destructive' });
        }
      } finally {
        if (!silent) setIsPullingTcp(false);
      }
    },
    [
      machineIp,
      machinePort,
      currentBranchId,
      networkInfo?.isCloudHosted,
      getToken,
      fetchQueueStatus,
      fetchRealPunches,
      fetchDevices,
      onPunchesPulled,
      toast,
    ]
  );

  // Initial load + Event Listeners
  useEffect(() => {
    fetchNetworkAndConfig();
    fetchDevices(true);
    fetchCommands();
    fetchRealPunches();

    const onUpdated = () => {
      void fetchRealPunches(true);
      void fetchDevices(false, true);
      void fetchCommands();
    };
    window.addEventListener('sgpc-attendance-updated', onUpdated);
    return () => {
      window.removeEventListener('sgpc-attendance-updated', onUpdated);
    };
  }, [fetchNetworkAndConfig, fetchDevices, fetchCommands, fetchRealPunches]);

  // Unified Live Auto-Refresh Interval
  useEffect(() => {
    if (!autoRefreshEnabled || hubView !== 'online-center' || !currentBranchId) return;
    const ms = Math.max(2000, Number(autoRefreshSec || 5) * 1000);
    const timer = setInterval(() => {
      setIsBackgroundRefreshing(true);
      void Promise.all([
        fetchRealPunches(true),
        fetchDevices(false, true),
        fetchCommands(),
        autoPullTcpOnRefresh && machineIp ? handlePullTcpPunches(machineIp, Number(machinePort) || 5005, undefined, true) : Promise.resolve(),
      ]).finally(() => {
        setIsBackgroundRefreshing(false);
      });
    }, ms);
    return () => clearInterval(timer);
  }, [
    autoRefreshEnabled,
    autoRefreshSec,
    autoPullTcpOnRefresh,
    hubView,
    currentBranchId,
    machineIp,
    machinePort,
    fetchRealPunches,
    fetchDevices,
    fetchCommands,
    handlePullTcpPunches,
  ]);

  const handleCopy = (value: string, key: string) => {
    if (!value) return;
    navigator.clipboard.writeText(value);
    setCopiedField(key);
    setTimeout(() => setCopiedField(null), 1800);
    toast({ title: 'Copied', description: value });
  };

  // Save All Setting Parameters
  const handleSaveAllParameters = async () => {
    if (!currentBranchId) return;
    setIsSavingConfig(true);
    try {
      const token = await getToken();
      const allowedIPs = allowedIpsText
        .split(',')
        .map((v) => v.trim())
        .filter(Boolean);

      const res = await fetch('/api/biometric/config', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          branchId: currentBranchId,
          ip: machineIp.trim(),
          port: Number(machinePort) || 5005,
          allowedIPs,
          enforceIpWhitelist,
          pullCenter: {
            protocolMode,
            devId: primaryDevId.trim(),
            serverPort: networkInfo?.serverPort || '34567',
            pushPath: pushPath.trim() || '/index.php',
            alternateIoMode,
            timezone: timezoneName.trim() || 'Asia/Kolkata',
            fkBinDataLib: fkBinDataLib.trim() || 'M50',
            autoRefreshEnabled,
            autoRefreshIntervalSec: Number(autoRefreshSec) || 5,
            autoPullTcpOnRefresh,
            logFromDate,
            logToDate,
            mongoUri: mongoUri.trim() || 'mongodb://127.0.0.1:27017',
            mongoDb: mongoDb.trim() || 'biometric_db',
          },
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error || 'Could not save pull center settings.');
      }
      toast({
        title: 'Pull Center Settings Saved',
        description: 'All network, SDK_Php_Mongo, auto-refresh, and IN/OUT parameters are synchronized.',
      });
    } catch (err: unknown) {
      toast({ title: 'Save Failed', description: (err instanceof Error ? err.message : String(err)), variant: 'destructive' });
    } finally {
      setIsSavingConfig(false);
    }
  };

  const handleQueueSdkCommand = async (cmdCode: string, targetDevId?: string) => {
    const devId = (targetDevId || primaryDevId || devices[0]?.serialNumber || '').trim();
    if (!devId) {
      toast({
        title: 'Device ID Required',
        description: 'Enter a Device Serial / dev_id in Settings or register a terminal first.',
        variant: 'destructive',
      });
      return;
    }
    setIsQueuingCmd(true);
    try {
      const token = await getToken();
      const res = await fetch('/api/biometric/commands', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          branchId: currentBranchId,
          devId,
          cmdCode,
          fromDate: logFromDate,
          toDate: logToDate,
          userId: cmdUserId.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data?.error || 'Failed to queue SDK command.');
      }
      toast({
        title: `Queued ${cmdCode}`,
        description: `Transaction #${data.command.transId} queued for ${devId}. Auto-refresh will update when device responds.`,
      });
      await fetchCommands();
    } catch (err: unknown) {
      toast({ title: 'Command Error', description: (err instanceof Error ? err.message : String(err)), variant: 'destructive' });
    } finally {
      setIsQueuingCmd(false);
    }
  };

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

  const handleProbeSingleDevice = async (dev: BiometricDevice) => {
    if (!dev.ipAddress || dev.ipAddress === 'Cloud Push' || dev.ipAddress === 'LAN Push') {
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
      setPrimaryDevId((prev) => prev || cleanSn);
      toast({
        title: 'LAN Terminal Saved',
        description: probeResult?.connected
          ? `${cleanSn} saved and verified Connected (${probeResult.latencyMs}ms).`
          : `${cleanSn} saved and authorized for branch ${currentBranchId}.`,
      });
      setAddDeviceOpen(false);
      setNewDevName('');
      setNewDevSn('');
      await fetchDevices(false);
    } catch (err: unknown) {
      toast({ title: 'Error', description: (err instanceof Error ? err.message : String(err)), variant: 'destructive' });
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
    } catch (err: unknown) {
      toast({ title: 'Error', description: (err instanceof Error ? err.message : String(err)), variant: 'destructive' });
    }
  };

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
    if (deviceId) setLiveProbes((prev) => ({ ...prev, [deviceId]: probe }));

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
      }
    } catch (err: unknown) {
      toast({ title: 'Error', description: (err instanceof Error ? err.message : String(err)), variant: 'destructive' });
    } finally {
      setIsSyncingQueue(false);
    }
  };

  const handleInlineMapStaff = async (biometricId: string, employeeId: string) => {
    if (!employeeId || employeeId === UNASSIGNED_BIOMETRIC_ID) return;
    try {
      await updateEmployee(employeeId, { biometricId });
      toast({ title: 'Staff Mapped', description: `Linked Biometric PIN ${biometricId} to staff record.` });
      await fetchRealPunches();
      window.dispatchEvent(new CustomEvent('sgpc-attendance-updated'));
    } catch (err: unknown) {
      toast({ title: 'Mapping Failed', description: (err instanceof Error ? err.message : String(err)), variant: 'destructive' });
    }
  };

  const enrichedDevices = useMemo(
    () => devices.map((dev) => ({ device: dev, conn: getDeviceConnectionState(dev, liveProbes[dev.id]) })),
    [devices, liveProbes]
  );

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
    for (const dev of devices) map.set(dev.serialNumber, dev.name || dev.serialNumber);
    for (const p of enrichedPunches) {
      if (p.deviceNo && !map.has(p.deviceNo)) map.set(p.deviceNo, p.deviceName || p.deviceNo);
    }
    return Array.from(map.entries()).map(([id, label]) => ({ id, label }));
  }, [devices, enrichedPunches]);

  const uniquePunchSources = useMemo(() => {
    const set = new Set<string>();
    for (const p of enrichedPunches) set.add(p.sourceLabel);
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
  }, [enrichedPunches, filterDate, filterDevice, filterDirection, filterSource, filterMapping, searchQuery, reverseOrder]);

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
    return { total: filteredPunches.length, uniqueStaff: staffSet.size, inCount, outCount, unmappedCount };
  }, [filteredPunches]);

  const handleExportCsv = () => {
    if (filteredPunches.length === 0) return;
    const headers = ['Date', 'Time', 'Biometric PIN', 'Staff Name', 'Direction', 'Device ID', 'Device Name', 'Source'];
    const escape = (val: string) => `"${String(val || '').replace(/"/g, '""')}"`;
    const lines = [
      headers.join(','),
      ...filteredPunches.map((p) =>
        [p.logDate, p.logTime, p.biometricId, p.resolvedName || 'Unmapped', p.direction, p.deviceNo, p.deviceName, p.sourceLabel]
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
  const activePushPath = pushPath || networkInfo?.recommendedPushPath || '/index.php';
  const pushQuery = networkInfo?.apiKey && !activePushPath.includes('apiKey=') ? `?apiKey=${networkInfo.apiKey}` : '';
  const activeFullPushUrl = `http://${activeLanIp}:${activePort}${activePushPath}${pushQuery}`;

  return (
    <div className="space-y-6">
      {/* ─── TOP HEADER: SINGLE ONLINE PULL CENTER + PRESERVED OFFLINE METHOD ─── */}
      <div className="bg-slate-900 text-white rounded-3xl p-6 shadow-xl border border-slate-800">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="p-3 bg-emerald-950/80 border border-emerald-700/60 rounded-2xl text-emerald-400 shrink-0">
              <Monitor className="h-7 w-7" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl font-black tracking-tight">Direct Biometric Machine Connection</h2>
                <Badge className="bg-emerald-900/90 text-emerald-300 border-emerald-500/40 font-bold text-[10px]">
                  Single Online Pull Center • Desktop
                </Badge>
              </div>
              <p className="text-xs text-slate-300 mt-1 max-w-2xl">
                Unified Online Biometric Pull Center with full RealTime SDK (`/index.php`), LAN TCP/IP Socket Pull, all SDK command parameters, and live auto-refresh—plus the preserved Offline USB Importer.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              type="button"
              onClick={() => setHubView('online-center')}
              className={`h-10 px-4 rounded-xl text-xs font-black gap-2 ${hubView === 'online-center'
                ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                }`}
            >
              <Radio className="h-4 w-4" />
              Online Biometric Pull Center
            </Button>
            <Button
              type="button"
              onClick={() => setHubView('offline-method')}
              className={`h-10 px-4 rounded-xl text-xs font-black gap-2 ${hubView === 'offline-method'
                ? 'bg-purple-500 text-white hover:bg-purple-400'
                : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                }`}
            >
              <HardDrive className="h-4 w-4" />
              Offline Method (USB &amp; Queue)
            </Button>
          </div>
        </div>

        {/* Live Auto-Refresh Bar */}
        <div className="mt-5 pt-4 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <Badge className={autoRefreshEnabled ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40 gap-1.5' : 'bg-slate-800 text-slate-400 border-slate-700 gap-1.5'}>
              <span className={`h-2 w-2 rounded-full ${autoRefreshEnabled ? 'bg-emerald-400 animate-pulse' : 'bg-slate-500'}`} />
              {autoRefreshEnabled ? `LIVE • Auto-Refresh ${autoRefreshSec}s` : 'Auto-Refresh Paused'}
            </Badge>
            <span className="flex items-center gap-1.5 text-emerald-300 font-bold">
              <Wifi className="h-3.5 w-3.5" /> {connectedDeviceCount} Connected
            </span>
            <span className="flex items-center gap-1.5 text-rose-300 font-bold">
              <WifiOff className="h-3.5 w-3.5" /> {disconnectedDeviceCount} Disconnected
            </span>
            {lastRefreshedAt && (
              <span className="text-[11px] text-slate-400 font-mono">
                Synced: {lastRefreshedAt} {isBackgroundRefreshing ? '↻' : ''}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 bg-slate-950/80 border border-slate-800 rounded-xl px-2.5 py-1">
              <Switch checked={autoRefreshEnabled} onCheckedChange={setAutoRefreshEnabled} aria-label="Toggle live auto-refresh" />
              <span className="text-[11px] font-bold text-slate-200">Auto-Refresh</span>
            </div>
            <Select value={String(autoRefreshSec)} onValueChange={(v) => setAutoRefreshSec(Number(v))}>
              <SelectTrigger className="h-8 w-24 text-[11px] font-bold bg-slate-950 border-slate-700 text-white">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="2">Every 2s</SelectItem>
                <SelectItem value="5">Every 5s</SelectItem>
                <SelectItem value="10">Every 10s</SelectItem>
                <SelectItem value="15">Every 15s</SelectItem>
                <SelectItem value="30">Every 30s</SelectItem>
                <SelectItem value="60">Every 60s</SelectItem>
              </SelectContent>
            </Select>
            <Button
              type="button"
              size="sm"
              onClick={() => {
                void fetchRealPunches(false);
                void fetchDevices(true, false);
                void fetchCommands();
              }}
              className="h-8 bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold gap-1.5 rounded-xl"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isBackgroundRefreshing ? 'animate-spin' : ''}`} />
              Refresh All
            </Button>
          </div>
        </div>
      </div>

      {/* ════════════════════════════════════════════════════════════════════════ */}
      {/* TAB 1: ONLY ONE ONLINE BIOMETRIC PULL CENTER                             */}
      {/* ════════════════════════════════════════════════════════════════════════ */}
      {hubView === 'online-center' && (
        <div className="space-y-6">
          {/* 1. Connected Machines Status Grid */}
          <Card className="rounded-3xl border-slate-200 shadow-sm overflow-hidden">
            <CardHeader className="bg-slate-50/80 border-b border-slate-200 pb-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div>
                  <CardTitle className="text-base font-black text-slate-900 flex items-center gap-2">
                    <Server className="h-4 w-4 text-slate-700" />
                    Registered Biometric Machines ({enrichedDevices.length})
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Live connectivity, heartbeat monitoring, Direct TCP Pull, and SDK command dispatch for branch <b>{currentBranchId}</b>.
                  </CardDescription>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Select value={deviceFilter} onValueChange={(v: any) => setDeviceFilter(v)}>
                    <SelectTrigger className="h-8 w-40 text-xs font-bold bg-white">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All ({enrichedDevices.length})</SelectItem>
                      <SelectItem value="connected">Connected ({connectedDeviceCount})</SelectItem>
                      <SelectItem value="disconnected">Disconnected ({disconnectedDeviceCount})</SelectItem>
                    </SelectContent>
                  </Select>
                  <Button type="button" variant="outline" size="sm" disabled={isProbingAll || isLoadingDevices} onClick={handleProbeAllDevices} className="h-8 text-xs font-bold gap-1.5 bg-white">
                    <RefreshCw className={`h-3.5 w-3.5 ${isProbingAll || isLoadingDevices ? 'animate-spin' : ''}`} />
                    Ping / Check All
                  </Button>
                  <Button type="button" size="sm" onClick={() => setAddDeviceOpen(true)} className="h-8 text-xs font-bold gap-1.5 bg-slate-900 hover:bg-slate-800 text-white">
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
                  <p className="text-sm font-bold text-slate-700">No biometric machines registered yet.</p>
                  <p className="text-xs text-slate-500">Click <b>Add LAN Machine</b> to authorize your terminal Serial Number or LAN IP:Port.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                  {filteredDevices.map(({ device, conn }) => {
                    const rawIpPort = String(device.ipAddress || '').trim();
                    const hasLanIp = /^(192\.168\.|10\.|127\.|172\.(1[6-9]|2\d|3[01])\.)/.test(rawIpPort);
                    const [ipOnly, portOnly] = rawIpPort.split(':');
                    return (
                      <div key={device.id} className={`p-4 rounded-2xl border space-y-3 ${conn.connected ? 'bg-emerald-50/40 border-emerald-200' : 'bg-rose-50/30 border-rose-200'}`}>
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className={`h-2.5 w-2.5 rounded-full shrink-0 ${conn.connected ? 'bg-emerald-500 animate-pulse' : 'bg-rose-500'}`} />
                              <span className="text-sm font-black text-slate-900 truncate">{device.name}</span>
                            </div>
                            <div className="text-[11px] font-mono text-slate-600 mt-0.5 truncate">
                              dev_id: <b>{device.serialNumber}</b> {rawIpPort ? `· ${rawIpPort}` : ''}
                            </div>
                          </div>
                          <Badge className={`shrink-0 text-[10px] font-bold ${conn.connected ? 'bg-emerald-100 text-emerald-800 border-emerald-300' : 'bg-rose-100 text-rose-800 border-rose-300'}`}>
                            {conn.connected ? 'Connected' : 'Disconnected'}
                          </Badge>
                        </div>
                        <div className="text-[11px] bg-white/80 rounded-xl p-2.5 border border-slate-200/70 space-y-0.5">
                          <div className="font-semibold text-slate-800">{conn.label}</div>
                          <div className="text-slate-500">{conn.detail}</div>
                          <div className="flex justify-between pt-1 text-[10px] text-slate-500">
                            <span>Punches: <b>{device.totalPunchesReceived || 0}</b></span>
                            <span>Last: <b>{device.lastPunchAt ? new Date(device.lastPunchAt).toLocaleString() : 'None'}</b></span>
                          </div>
                        </div>
                        <div className="flex items-center justify-between gap-1.5 flex-wrap">
                          <div className="flex items-center gap-1.5">
                            <Button type="button" size="sm" variant="outline" disabled={probingDeviceId === device.id} onClick={() => handleProbeSingleDevice(device)} className="h-7 text-[11px] font-bold bg-white px-2">
                              Test
                            </Button>
                            {hasLanIp && (
                              <Button type="button" size="sm" disabled={isPullingTcp} onClick={() => handlePullTcpPunches(ipOnly, Number(portOnly) || 5005, device.id)} className="h-7 text-[11px] font-bold bg-indigo-700 hover:bg-indigo-800 text-white px-2">
                                TCP Pull
                              </Button>
                            )}
                            <Button type="button" size="sm" variant="outline" disabled={isQueuingCmd} onClick={() => handleQueueSdkCommand('GET_LOG_DATA', device.serialNumber)} className="h-7 text-[11px] font-bold bg-white px-2">
                              SDK Logs
                            </Button>
                          </div>
                          <Button type="button" size="sm" variant="ghost" onClick={() => handleDeleteDevice(device.id)} className="h-7 w-7 p-0 text-slate-400 hover:text-rose-600" title="Remove">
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

          {/* 2. Unified All-Setting Parameters & Action Console */}
          <Card className="rounded-3xl border-emerald-200 shadow-sm overflow-hidden">
            <CardHeader className="bg-gradient-to-r from-emerald-50/90 via-indigo-50/40 to-white border-b border-emerald-100 pb-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <CardTitle className="text-base font-black text-slate-900 flex items-center gap-2">
                    <Settings2 className="h-4 w-4 text-emerald-700" />
                    Online Biometric Pull &amp; SDK Setting Parameters
                  </CardTitle>
                  <CardDescription className="text-xs">
                    All machine networking, RealTime `/index.php` SDK_Php_Mongo parameters, LAN TCP Pull, security allowlist, and auto-refresh settings in one place.
                  </CardDescription>
                </div>
                <Button type="button" variant="outline" size="sm" onClick={() => setShowAllSettings((s) => !s)} className="h-8 text-xs font-bold bg-white">
                  {showAllSettings ? 'Hide Parameters' : 'Show All Parameters'}
                </Button>
              </div>
            </CardHeader>
            <CardContent className="p-6 space-y-5">
              {/* Auto-detected LAN Server IPs & Full Push URL */}
              {networkInfo && networkInfo.lanInterfaces.length > 0 && (
                <div className="space-y-2">
                  <Label className="text-xs font-bold text-slate-700">PC Server IPv4 Address (For Terminal Comm / Web Server Menu):</Label>
                  <div className="flex flex-wrap gap-2">
                    {networkInfo.lanInterfaces.map((iface) => {
                      const active = activeLanIp === iface.address;
                      return (
                        <button
                          key={`${iface.name}_${iface.address}`}
                          type="button"
                          onClick={() => setSelectedLanIp(iface.address)}
                          className={`px-3 py-1.5 rounded-xl border text-xs font-mono font-bold flex items-center gap-2 ${active ? 'bg-emerald-700 text-white border-emerald-700' : 'bg-slate-50 text-slate-800 border-slate-300'
                            }`}
                        >
                          <Wifi className="h-3.5 w-3.5" />
                          <span>{iface.address}</span>
                          <span className={`text-[10px] font-sans ${active ? 'text-emerald-100' : 'text-slate-500'}`}>({iface.name})</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="p-3.5 rounded-2xl bg-slate-900 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-[10px] font-black uppercase text-emerald-400 block">Machine Web Server URL (`/index.php` · FKWeb / SDK_Php_Mongo Compatible)</span>
                  <code className="font-mono text-xs text-emerald-200 break-all">{activeFullPushUrl}</code>
                </div>
                <Button type="button" size="sm" onClick={() => handleCopy(activeFullPushUrl, 'fullurl')} className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs h-8 px-3 gap-1.5 shrink-0">
                  {copiedField === 'fullurl' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedField === 'fullurl' ? 'Copied' : 'Copy Push URL'}
                </Button>
              </div>

              {showAllSettings && (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-bold text-slate-700">Protocol Mode</Label>
                    <Select value={protocolMode} onValueChange={(v: any) => setProtocolMode(v)}>
                      <SelectTrigger className="text-xs bg-slate-50"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="hybrid">Hybrid (FKWeb Push + LAN TCP)</SelectItem>
                        <SelectItem value="fkweb_push">RealTime FKWeb /index.php Push SDK</SelectItem>
                        <SelectItem value="lan_tcp">Direct LAN TCP Socket Pull</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-bold text-slate-700">Primary Device ID (`dev_id`)</Label>
                    <Input value={primaryDevId} onChange={(e) => setPrimaryDevId(e.target.value)} placeholder="e.g. RSS202512136058" className="font-mono text-xs bg-slate-50" />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-bold text-slate-700">Machine LAN IP Address</Label>
                    <Input value={machineIp} onChange={(e) => setMachineIp(e.target.value)} placeholder="192.168.18.198" className="font-mono text-xs bg-slate-50" />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-bold text-slate-700">TCP Port (5005 / 4370)</Label>
                    <Input value={machinePort} onChange={(e) => setMachinePort(e.target.value)} placeholder="5005" className="font-mono text-xs bg-slate-50" />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-bold text-slate-700">SDK Pull From Date (`begin_time`)</Label>
                    <Input type="date" value={logFromDate} onChange={(e) => setLogFromDate(e.target.value)} className="text-xs bg-slate-50" />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-bold text-slate-700">SDK Pull To Date (`end_time`)</Label>
                    <Input type="date" value={logToDate} onChange={(e) => setLogToDate(e.target.value)} className="text-xs bg-slate-50" />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-bold text-slate-700">Push Endpoint Path</Label>
                    <Input value={pushPath} onChange={(e) => setPushPath(e.target.value)} placeholder="/index.php" className="font-mono text-xs bg-slate-50" />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-bold text-slate-700">Device Timezone (SET_TIME)</Label>
                    <Input value={timezoneName} onChange={(e) => setTimezoneName(e.target.value)} placeholder="Asia/Kolkata" className="font-mono text-xs bg-slate-50" />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-bold text-slate-700">Binary Lib (`fk_bin_data_lib`)</Label>
                    <Input value={fkBinDataLib} onChange={(e) => setFkBinDataLib(e.target.value)} placeholder="M50" className="font-mono text-xs bg-slate-50" />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-bold text-slate-700">Allowed IPs (CSV)</Label>
                    <Input value={allowedIpsText} onChange={(e) => setAllowedIpsText(e.target.value)} placeholder="127.0.0.1, 192.168., 10., *" className="font-mono text-xs bg-slate-50" />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-bold text-slate-700">Mongo Bridge URI (Optional SDK)</Label>
                    <Input value={mongoUri} onChange={(e) => setMongoUri(e.target.value)} placeholder="mongodb://127.0.0.1:27017" className="font-mono text-xs bg-slate-50" />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-bold text-slate-700">Mongo DB Name</Label>
                    <Input value={mongoDb} onChange={(e) => setMongoDb(e.target.value)} placeholder="biometric_db" className="font-mono text-xs bg-slate-50" />
                  </div>
                </div>
              )}

              {/* Switches + Action Buttons */}
              <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-slate-100">
                <div className="flex flex-wrap items-center gap-4 text-xs">
                  <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                    <Switch checked={alternateIoMode} onCheckedChange={setAlternateIoMode} />
                    Alternate Server IN/OUT (`lastIoMode`)
                  </label>
                  <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                    <Switch checked={enforceIpWhitelist} onCheckedChange={setEnforceIpWhitelist} />
                    Enforce IP Allowlist
                  </label>
                  <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                    <Switch checked={autoPullTcpOnRefresh} onCheckedChange={setAutoPullTcpOnRefresh} />
                    Auto-Pull TCP on Refresh
                  </label>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button type="button" variant="outline" onClick={handleSaveAllParameters} disabled={isSavingConfig} className="h-9 text-xs font-bold gap-1.5">
                    <Save className="h-3.5 w-3.5" />
                    {isSavingConfig ? 'Saving...' : 'Save Settings'}
                  </Button>
                  <Button type="button" variant="outline" onClick={() => handleTestTcp()} disabled={tcpStatus === 'testing' || isPullingTcp} className="h-9 text-xs font-bold gap-1.5 border-indigo-300 text-indigo-700">
                    <RefreshCw className={`h-3.5 w-3.5 ${tcpStatus === 'testing' && !isPullingTcp ? 'animate-spin' : ''}`} />
                    Test Socket {latency ? `(${latency}ms)` : ''}
                  </Button>
                  <Button type="button" onClick={() => handlePullTcpPunches()} disabled={isPullingTcp} className="h-9 text-xs font-black gap-1.5 bg-indigo-700 hover:bg-indigo-800 text-white">
                    <Download className={`h-3.5 w-3.5 ${isPullingTcp ? 'animate-bounce' : ''}`} />
                    {isPullingTcp ? 'Pulling...' : 'Pull Punches Now'}
                  </Button>
                </div>
              </div>

              {tcpMessage && (
                <div className={`p-3 rounded-xl border text-xs font-medium ${tcpStatus === 'error' ? 'bg-rose-50 border-rose-200 text-rose-800' : 'bg-emerald-50 border-emerald-200 text-emerald-900'}`}>
                  {tcpMessage}
                </div>
              )}

              {/* SDK Command Queue Bar (from SDK_Php_Mongo admin.php/command.php) */}
              <div className="pt-4 border-t border-slate-200 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Terminal className="h-4 w-4 text-slate-700" />
                    <span className="text-xs font-black uppercase tracking-wider text-slate-800">
                      Live SDK Command Queue (`receive_cmd` → `send_cmd_result`)
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button type="button" size="sm" variant="outline" disabled={isQueuingCmd} onClick={() => handleQueueSdkCommand('SET_TIME')} className="h-8 text-xs font-bold gap-1.5">
                      <Clock className="h-3.5 w-3.5" /> SET_TIME (IST)
                    </Button>
                    <Button type="button" size="sm" variant="outline" disabled={isQueuingCmd} onClick={() => handleQueueSdkCommand('GET_LOG_DATA')} className="h-8 text-xs font-bold gap-1.5">
                      <Download className="h-3.5 w-3.5" /> GET_LOG_DATA
                    </Button>
                    <Button type="button" size="sm" variant="outline" disabled={isQueuingCmd} onClick={() => handleQueueSdkCommand('GET_USER_ID_LIST')} className="h-8 text-xs font-bold gap-1.5">
                      <Users className="h-3.5 w-3.5" /> GET_USER_ID_LIST
                    </Button>
                    <div className="flex items-center gap-1">
                      <Input
                        value={cmdUserId}
                        onChange={(e) => setCmdUserId(e.target.value)}
                        placeholder="User PIN"
                        className="h-8 w-24 text-xs font-mono"
                      />
                      <Button type="button" size="sm" variant="outline" disabled={isQueuingCmd || !cmdUserId.trim()} onClick={() => handleQueueSdkCommand('GET_USER_INFO')} className="h-8 text-xs font-bold">
                        GET_USER_INFO
                      </Button>
                    </div>
                    <Button type="button" size="sm" variant="outline" disabled={isQueuingCmd} onClick={() => handleQueueSdkCommand('OPEN_DOOR')} className="h-8 text-xs font-bold gap-1.5">
                      <DoorOpen className="h-3.5 w-3.5" /> OPEN_DOOR
                    </Button>
                  </div>
                </div>

                {commands.length > 0 && (
                  <div className="overflow-x-auto max-h-48 border rounded-2xl">
                    <Table>
                      <TableHeader className="bg-slate-50">
                        <TableRow>
                          <TableHead className="text-[11px] font-bold">trans_id</TableHead>
                          <TableHead className="text-[11px] font-bold">dev_id</TableHead>
                          <TableHead className="text-[11px] font-bold">cmd_code</TableHead>
                          <TableHead className="text-[11px] font-bold">Status</TableHead>
                          <TableHead className="text-[11px] font-bold">Result Summary</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {commands.slice(0, 10).map((c) => (
                          <TableRow key={c.id}>
                            <TableCell className="font-mono text-xs">{c.transId}</TableCell>
                            <TableCell className="font-mono text-xs">{c.devId}</TableCell>
                            <TableCell className="font-mono text-xs font-bold">{c.cmdCode}</TableCell>
                            <TableCell>
                              <Badge
                                className={
                                  c.status === 'done'
                                    ? 'bg-emerald-100 text-emerald-800 border-emerald-300 text-[10px]'
                                    : c.status === 'running'
                                      ? 'bg-sky-100 text-sky-800 border-sky-300 text-[10px]'
                                      : c.status === 'error'
                                        ? 'bg-rose-100 text-rose-800 border-rose-300 text-[10px]'
                                        : 'bg-amber-100 text-amber-800 border-amber-300 text-[10px]'
                                }
                              >
                                {c.status}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-xs text-slate-600">{c.resultSummary || c.cmdParam || '-'}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {/* 3. Live Biometric Punch Data Explorer */}
          <Card className="rounded-3xl border-slate-200 shadow-sm overflow-hidden">
            <CardHeader className="bg-slate-50/80 border-b border-slate-200 pb-4 space-y-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <Activity className="h-4 w-4 text-emerald-700" />
                    <CardTitle className="text-base font-black text-slate-900">Real Biometric Punch Data Explorer</CardTitle>
                    <Badge variant="secondary" className="text-[11px] font-bold">
                      {punchStats.total} Showing / {realPunches.length} Loaded
                    </Badge>
                  </div>
                  <CardDescription className="text-xs mt-0.5">
                    Auto-refreshing hardware swipes from LAN Push (`/index.php`), TCP Pull, and offline queue.
                  </CardDescription>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={() => setReverseOrder((r) => !r)} className="h-8 text-xs font-bold gap-1 bg-white">
                    <ArrowUpDown className="h-3.5 w-3.5" />
                    {reverseOrder ? 'Oldest First' : 'Newest First'}
                  </Button>
                  <Button type="button" variant="outline" size="sm" onClick={handleExportCsv} disabled={filteredPunches.length === 0} className="h-8 text-xs font-bold gap-1 bg-white">
                    <Download className="h-3.5 w-3.5" /> CSV
                  </Button>
                  <Button type="button" size="sm" onClick={() => fetchRealPunches(false)} disabled={isLoadingPunches} className="h-8 text-xs font-bold gap-1 bg-emerald-700 hover:bg-emerald-800 text-white">
                    <RefreshCw className={`h-3.5 w-3.5 ${isLoadingPunches ? 'animate-spin' : ''}`} />
                    Refresh Punches
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 pt-1">
                <div className="relative sm:col-span-2 lg:col-span-2">
                  <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <Input value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Search Staff Name, Biometric PIN, or Device ID..." className="h-8 pl-8 pr-7 text-xs bg-white border-slate-300" />
                  {searchQuery && (
                    <button type="button" onClick={() => setSearchQuery('')} className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700">
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <Select value={filterMonthScope} onValueChange={(v: any) => setFilterMonthScope(v)}>
                  <SelectTrigger className="h-8 text-xs bg-white border-slate-300 font-medium"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="selected">Month: {selectedMonthKey}</SelectItem>
                    <SelectItem value="all">All Months (Latest 10k)</SelectItem>
                  </SelectContent>
                </Select>
                <Input type="date" value={filterDate} onChange={(e) => setFilterDate(e.target.value)} className="h-8 text-xs bg-white border-slate-300" />
                <Select value={filterDevice} onValueChange={setFilterDevice}>
                  <SelectTrigger className="h-8 text-xs bg-white border-slate-300 font-medium"><SelectValue placeholder="All Devices" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">All Devices ({uniquePunchDevices.length})</SelectItem>
                    {uniquePunchDevices.map((d) => (
                      <SelectItem key={d.id} value={d.id} className="text-xs">{d.label} ({d.id})</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select value={filterDirection} onValueChange={(v: any) => setFilterDirection(v)}>
                  <SelectTrigger className="h-8 text-xs bg-white border-slate-300 font-medium"><SelectValue /></SelectTrigger>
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
                    <SelectTrigger className="h-7 w-44 text-[11px] bg-white border-slate-300 font-medium"><SelectValue placeholder="All Sources" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">Source: All Channels</SelectItem>
                      {uniquePunchSources.map((src) => (
                        <SelectItem key={src} value={src} className="text-xs">{src}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Select value={filterMapping} onValueChange={(v: any) => setFilterMapping(v)}>
                    <SelectTrigger className="h-7 w-44 text-[11px] bg-white border-slate-300 font-medium"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">Mapping: All Staff</SelectItem>
                      <SelectItem value="matched">Matched Staff Only</SelectItem>
                      <SelectItem value="unmapped">Unmapped Biometric IDs</SelectItem>
                    </SelectContent>
                  </Select>
                  {(searchQuery || filterDate || filterDevice !== 'ALL' || filterDirection !== 'ALL' || filterSource !== 'ALL' || filterMapping !== 'ALL') && (
                    <Button type="button" variant="ghost" size="sm" onClick={resetFilters} className="h-7 text-[11px] text-rose-600 px-2">Reset</Button>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold text-slate-600">
                  <span>Staff: <b className="text-slate-900">{punchStats.uniqueStaff}</b></span>
                  <span className="text-emerald-700">In: <b>{punchStats.inCount}</b></span>
                  <span className="text-amber-700">Out: <b>{punchStats.outCount}</b></span>
                  {punchStats.unmappedCount > 0 && <span className="text-rose-700">Unmapped IDs: <b>{punchStats.unmappedCount}</b></span>}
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
                  <RefreshCw className="h-5 w-5 animate-spin text-indigo-600" /> Loading real hardware punch logs...
                </div>
              ) : filteredPunches.length === 0 ? (
                <div className="p-10 text-center text-xs text-slate-500 space-y-1">
                  <p className="font-bold text-slate-700">No real punches recorded for the active selection yet.</p>
                  <p>Connect a terminal via `/index.php` Push, click <b>Pull Punches Now</b>, or adjust filters above.</p>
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
                          <TableCell><Badge variant="outline" className="font-mono text-xs bg-slate-50 text-slate-900">{p.biometricId}</Badge></TableCell>
                          <TableCell className="text-xs">
                            {p.resolvedEmployee ? (
                              <div className="flex items-center gap-1.5">
                                <UserCheck className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                                <span className="font-bold text-slate-900">{p.resolvedEmployee.name}</span>
                              </div>
                            ) : (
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
                            )}
                          </TableCell>
                          <TableCell className="text-xs">
                            <Badge variant="outline" className={p.direction === 'Out' ? 'border-amber-400 bg-amber-50 text-amber-800 font-bold' : 'border-emerald-400 bg-emerald-50 text-emerald-800 font-bold'}>
                              {p.direction}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-xs text-slate-700">{p.deviceName}</TableCell>
                          <TableCell className="text-xs"><Badge variant="secondary" className="text-[10px] font-mono">{p.sourceLabel}</Badge></TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════════ */}
      {/* TAB 2: PRESERVED OFFLINE METHOD (USB IMPORTER + OFFLINE QUEUE)           */}
      {/* ════════════════════════════════════════════════════════════════════════ */}
      {hubView === 'offline-method' && (
        <div className="space-y-6">
          <OfflineBiometricImporter
            attendanceMonth={attendanceMonth}
            attendanceYear={attendanceYear}
            onAttendancePeriodChange={onAttendancePeriodChange}
            onImported={async (records) => {
              await fetchRealPunches();
              if (onPunchesPulled) await onPunchesPulled(records, records);
            }}
          />

          <Card className="rounded-3xl border-amber-200 shadow-sm overflow-hidden">
            <CardHeader className="bg-gradient-to-r from-amber-50/80 to-white border-b border-amber-100 pb-4">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-base text-slate-900 font-black">Offline Attendance Queue &amp; Cloud Synchronization</CardTitle>
                  <CardDescription className="text-xs">Punches captured offline are stored locally and synced when internet is available.</CardDescription>
                </div>
                <Badge className="bg-amber-100 text-amber-800 border-amber-200 text-xs font-bold">Offline Queue</Badge>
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
                <div className="text-xs text-slate-700 font-semibold">Upload pending local queue records to cloud Attendance Matrix.</div>
                <Button onClick={handleFlushQueue} disabled={isSyncingQueue || queueStatus.pendingCount === 0} className="bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs h-9 px-4 rounded-xl gap-2">
                  <CloudUpload className={`h-4 w-4 ${isSyncingQueue ? 'animate-spin' : ''}`} />
                  {isSyncingQueue ? 'Uploading...' : 'Upload Now'}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Register LAN Terminal Dialog */}
      <Dialog open={addDeviceOpen} onOpenChange={setAddDeviceOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Register LAN Biometric Terminal</DialogTitle>
            <DialogDescription>Authorize a RealTime / ZKTeco machine for branch <b>{currentBranchId}</b>.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">Machine Name</Label>
              <Input value={newDevName} onChange={(e) => setNewDevName(e.target.value)} placeholder="e.g. Main Gate Attendance Machine" className="text-xs" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">Device Serial Number / ID (`dev_id`) *</Label>
              <Input value={newDevSn} onChange={(e) => setNewDevSn(e.target.value)} placeholder="e.g. RSS202512136058" className="font-mono text-xs" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-bold">Machine LAN IP</Label>
                <Input value={newDevIp} onChange={(e) => setNewDevIp(e.target.value)} placeholder="192.168.18.198" className="font-mono text-xs" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-bold">TCP Port</Label>
                <Input value={newDevPort} onChange={(e) => setNewDevPort(e.target.value)} placeholder="5005 or 4370" className="font-mono text-xs" />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">Connection Mode</Label>
              <Select value={newDevMode} onValueChange={(v: any) => setNewDevMode(v)}>
                <SelectTrigger className="text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="embedded_fk">Direct LAN Push (RealTime /index.php)</SelectItem>
                  <SelectItem value="tcp_direct">Direct LAN TCP Pull (IP:Port)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAddDeviceOpen(false)} disabled={isSavingNewDevice}>Cancel</Button>
            <Button onClick={handleAddLanDevice} disabled={isSavingNewDevice} className="bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold">
              {isSavingNewDevice ? 'Testing & Saving...' : 'Save & Check Connection'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export { DesktopDirectBiometricHub as DirectBiometricHub };
