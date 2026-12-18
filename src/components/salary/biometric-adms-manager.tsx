'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { useData } from '@/context/data-context';
import {
  Server,
  Cpu,
  Wifi,
  WifiOff,
  Clock,
  UserCheck,
  ShieldCheck,
  ShieldAlert,
  RefreshCw,
  Send,
  CheckCircle2,
  AlertTriangle,
  Terminal,
  Copy,
  Check,
  Play,
  QrCode,
  Power,
  Trash2,
  Plus,
  ArrowUpRight,
  Radio,
  Layers,
  Sparkles,
  Info,
  Calendar,
} from 'lucide-react';
import type { BiometricDevice, BiometricCommand, Employee } from '@/lib/types';
import {
  getBiometricDevicesAction,
  saveBiometricDeviceAction,
  toggleDeviceAllowlistAction,
  deleteBiometricDeviceAction,
  getBiometricCommandsAction,
  dispatchDeviceTimeSyncAction,
  dispatchDeviceSystemAction,
  pushAllBranchEmployeesToDeviceAction,
  simulateAdmsHandshakeAction,
  simulateAdmsPunchAction,
  recordQrAttendanceAction,
} from '@/app/actions';

interface BiometricAdmsManagerProps {
  branchId: string;
  employees: Employee[];
  onAttendanceUpdated?: () => void;
}

export default function BiometricAdmsManager({
  branchId,
  employees,
  onAttendanceUpdated,
}: BiometricAdmsManagerProps) {
  const { toast } = useToast();
  const { currentUser } = useData();
  const getToken = async () => {
    if (!currentUser) throw new Error('Sign in again to manage biometric setup.');
    return currentUser.getIdToken();
  };

  const [devices, setDevices] = React.useState<BiometricDevice[]>([]);
  const [commands, setCommands] = React.useState<BiometricCommand[]>([]);
  const [isLoading, setIsLoading] = React.useState(false);
  const [isRefreshing, setIsRefreshing] = React.useState(false);

  // Dialog states
  const [newDeviceOpen, setNewDeviceOpen] = React.useState(false);
  const [playgroundOpen, setPlaygroundOpen] = React.useState(false);
  const [qrKioskOpen, setQrKioskOpen] = React.useState(false);

  // New device form
  const [newSn, setNewSn] = React.useState('');
  const [newName, setNewName] = React.useState('');
  const [newModel, setNewModel] = React.useState('ZKTeco 315F+');
  const [newIp, setNewIp] = React.useState('');

  // Playground simulation states
  const [simSn, setSimSn] = React.useState('RSS1800022061092');
  const [simPunchBody, setSimPunchBody] = React.useState(
    '101\t2026-10-28 09:15:30\t0\t1\t0\t0\n102\t2026-10-28 09:18:45\t0\t1\t0\t0\n101\t2026-10-28 17:30:12\t1\t1\t0\t0'
  );
  const [simHandshakeResult, setSimHandshakeResult] = React.useState<any>(null);
  const [simPunchResult, setSimPunchResult] = React.useState<any>(null);
  const [isSimulating, setIsSimulating] = React.useState(false);
  const [copiedCurl, setCopiedCurl] = React.useState<string | null>(null);

  // QR Kiosk states
  const [qrEmployeeId, setQrEmployeeId] = React.useState('');
  const [qrPunchType, setQrPunchType] = React.useState<'In' | 'Out'>('In');
  const [isRecordingQr, setIsRecordingQr] = React.useState(false);

  // Load devices and commands
  const loadData = React.useCallback(async () => {
    if (!branchId) return;
    setIsLoading(true);
    try {
      const [devRes, cmdRes] = await Promise.all([
        getBiometricDevicesAction(branchId, await getToken()),
        getBiometricCommandsAction(branchId, undefined, await getToken()),
      ]);
      if (devRes.success && devRes.devices) {
        setDevices(devRes.devices);
        if (devRes.devices.length > 0 && !simSn) {
          setSimSn(devRes.devices[0].serialNumber);
        }
      }
      if (cmdRes.success && cmdRes.commands) {
        setCommands(cmdRes.commands);
      }
    } catch (err: unknown) {
      console.warn('Load biometric data notice:', (err instanceof Error ? err.message : String(err)));
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [branchId, simSn, currentUser]);

  React.useEffect(() => {
    loadData();
  }, [loadData]);

  // Handle register new device
  const handleCreateDevice = async () => {
    if (!newSn.trim()) {
      toast({ variant: 'destructive', title: 'Serial Number Required', description: 'Enter the hardware serial number.' });
      return;
    }
    try {
      const res = await saveBiometricDeviceAction({
        serialNumber: newSn.trim(),
        name: newName.trim() || `ZKTeco ${newSn.trim()}`,
        branchId,
        model: newModel,
        ipAddress: newIp.trim(),
        status: 'online',
        allowlisted: true,
      }, await getToken());

      if (res.success) {
        toast({ title: 'Terminal Registered', description: `Device ${newSn.trim()} is now allowlisted for ADMS sync.` });
        setNewDeviceOpen(false);
        setNewSn('');
        setNewName('');
        setNewIp('');
        loadData();
      } else {
        throw new Error(res.error);
      }
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Registration Failed', description: (e instanceof Error ? e.message : String(e)) });
    }
  };

  // Toggle allowlist
  const handleToggleAllowlist = async (deviceId: string, current: boolean) => {
    try {
      const res = await toggleDeviceAllowlistAction(deviceId, !current, branchId, await getToken());
      if (res.success) {
        setDevices((prev) =>
          prev.map((d) => (d.id === deviceId ? { ...d, allowlisted: !current } : d))
        );
        toast({
          title: !current ? 'Terminal Allowlisted 🛡️' : 'Terminal Blocked ⛔',
          description: !current
            ? 'Device punches and command polling are now active.'
            : 'Device has been blocked from ingesting punches.',
        });
      }
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Error', description: (e instanceof Error ? e.message : String(e)) });
    }
  };

  // Trigger time sync
  const handleTimeSync = async (sn: string) => {
    try {
      const res = await dispatchDeviceTimeSyncAction(sn, branchId, await getToken());
      if (res.success) {
        toast({
          title: 'Time Sync Queued 🕒',
          description: `Dispatched SET TIME command to ${sn}. Device will adjust clock on next poll.`,
        });
        loadData();
      }
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Dispatch Failed', description: (e instanceof Error ? e.message : String(e)) });
    }
  };

  // Push all branch staff to device
  const handlePushAllStaff = async (sn: string) => {
    try {
      toast({ title: 'Queuing Staff Sync...', description: 'Generating DATA USER commands for staff...' });
      const res = await pushAllBranchEmployeesToDeviceAction(branchId, sn, await getToken());
      if (res.success) {
        toast({
          title: 'Two-Way Staff Sync Active 👥',
          description: `Queued ${res.queuedCount} employee records down to terminal ${sn}.`,
        });
        loadData();
      }
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Sync Failed', description: (e instanceof Error ? e.message : String(e)) });
    }
  };

  // Reboot device
  const handleRebootDevice = async (sn: string) => {
    try {
      const res = await dispatchDeviceSystemAction(sn, branchId, 'REBOOT', await getToken());
      if (res.success) {
        toast({ title: 'Reboot Queued 🔄', description: `Sent REBOOT command to terminal ${sn}.` });
        loadData();
      }
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Dispatch Failed', description: (e instanceof Error ? e.message : String(e)) });
    }
  };

  // Delete device
  const handleDeleteDevice = async (deviceId: string) => {
    if (!confirm('Are you sure you want to remove this device registration?')) return;
    try {
      const res = await deleteBiometricDeviceAction(deviceId, branchId, await getToken());
      if (res.success) {
        toast({ title: 'Device Removed', description: 'Device registration cleared.' });
        loadData();
      }
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Error', description: (e instanceof Error ? e.message : String(e)) });
    }
  };

  // Run Handshake Simulation
  const handleSimulateHandshake = async () => {
    setIsSimulating(true);
    try {
      const res = await simulateAdmsHandshakeAction(simSn, branchId, await getToken());
      setSimHandshakeResult(res);
      toast({ title: 'Handshake Successful 🟢', description: 'Terminal negotiated ADMS wire parameters.' });
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Handshake Error', description: (e instanceof Error ? e.message : String(e)) });
    } finally {
      setIsSimulating(false);
    }
  };

  // Run Punch Simulation
  const handleSimulatePunch = async () => {
    setIsSimulating(true);
    try {
      const res = await simulateAdmsPunchAction({
        serialNumber: simSn,
        branchId,
        rawAttLogText: simPunchBody,
      }, await getToken());
      setSimPunchResult(res);
      if (res.success) {
        toast({
          title: 'Simulated Ingest Successful 🟢',
          description: `Processed ${res.parsedPunches} punches (${res.saved} saved, ${res.duplicates} duplicates ignored).`,
        });
        loadData();
        onAttendanceUpdated?.();
      } else {
        throw new Error(res.error);
      }
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Simulation Error', description: (e instanceof Error ? e.message : String(e)) });
    } finally {
      setIsSimulating(false);
    }
  };

  // Copy cURL
  const copyCurl = (text: string, label: string) => {
    if (typeof navigator !== 'undefined') {
      navigator.clipboard.writeText(text);
      setCopiedCurl(label);
      setTimeout(() => setCopiedCurl(null), 2000);
      toast({ title: 'Copied to Clipboard', description: `${label} ready for terminal paste.` });
    }
  };

  // Handle QR Attendance
  const handleRecordQr = async () => {
    if (!qrEmployeeId) {
      toast({ variant: 'destructive', title: 'Select Employee', description: 'Choose a staff member.' });
      return;
    }
    setIsRecordingQr(true);
    try {
      const res = await recordQrAttendanceAction({
        branchId,
        employeeId: qrEmployeeId,
        punchType: qrPunchType,
        locationRemarks: 'QR Attendance Station',
      }, await getToken());
      if (res.success) {
        toast({
          title: `Attendance Recorded (${qrPunchType}) 🟢`,
          description: `Punch logged at ${res.punchTime}. Daily matrix updated.`,
        });
        setQrKioskOpen(false);
        onAttendanceUpdated?.();
      } else {
        throw new Error(res.error);
      }
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'QR Logging Error', description: (e instanceof Error ? e.message : String(e)) });
    } finally {
      setIsRecordingQr(false);
    }
  };

  const onlineCount = devices.filter((d) => d.status === 'online').length;

  return (
    <div className="space-y-6">
      {/* Top Banner / ADMS Overview Card */}
      <Card className="rounded-[2rem] border-slate-200/80 bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 text-white shadow-xl overflow-hidden relative">
        <div className="absolute right-0 top-0 w-96 h-96 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />
        <CardContent className="p-6 md:p-8 relative z-10 space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-500/30 text-emerald-300 text-[10px] font-black uppercase tracking-widest">
                <Radio className="h-3.5 w-3.5 animate-pulse text-emerald-400" />
                True ADMS • Zero Middleware
              </div>
              <h2 className="text-2xl md:text-3xl font-black tracking-tight text-white flex items-center gap-3">
                ZKTeco & eSSL Hardware Gateway
              </h2>
              <p className="text-sm text-slate-300 max-w-2xl font-medium">
                Punches flow directly from physical terminals via native{' '}
                <code className="text-emerald-300 bg-emerald-950/60 px-1.5 py-0.5 rounded text-xs font-mono">
                  /iclock/cdata
                </code>
                , while employees, shifts, and clock sync flow down via{' '}
                <code className="text-emerald-300 bg-emerald-950/60 px-1.5 py-0.5 rounded text-xs font-mono">
                  /iclock/getrequest
                </code>
                . No polling scrapers, no USB drives, no paid cloud bridges.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                onClick={() => setPlaygroundOpen(true)}
                className="h-10 px-4 rounded-xl font-black uppercase text-[10px] tracking-widest bg-emerald-600 hover:bg-emerald-500 text-white shadow-md gap-2"
              >
                <Terminal className="h-4 w-4" />
                API Playground
              </Button>

              <Button
                type="button"
                variant="outline"
                onClick={() => setQrKioskOpen(true)}
                className="h-10 px-4 rounded-xl font-bold uppercase text-[10px] tracking-wider border-slate-700 bg-slate-800/80 hover:bg-slate-700 text-slate-200 gap-2"
              >
                <QrCode className="h-4 w-4 text-amber-400" />
                QR Attendance Backup
              </Button>

              <Button
                type="button"
                onClick={() => setNewDeviceOpen(true)}
                className="h-10 px-4 rounded-xl font-black uppercase text-[10px] tracking-widest bg-white text-slate-900 hover:bg-slate-100 shadow-md gap-2"
              >
                <Plus className="h-4 w-4" />
                Register Terminal
              </Button>

              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => {
                  setIsRefreshing(true);
                  loadData();
                }}
                disabled={isRefreshing}
                className="h-10 w-10 text-slate-400 hover:text-white hover:bg-slate-800 rounded-xl"
                title="Refresh hardware status"
              >
                <RefreshCw className={`h-4 w-4 ${isRefreshing ? 'animate-spin' : ''}`} />
              </Button>
            </div>
          </div>

          {/* Metric Badges */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-slate-800/80">
            <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-4">
              <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                Connected Terminals
              </span>
              <div className="text-2xl font-black text-white mt-1 flex items-center gap-2">
                {onlineCount}
                <span className="text-xs font-bold text-slate-400">/ {devices.length}</span>
                {onlineCount > 0 && (
                  <span className="h-2 w-2 rounded-full bg-emerald-400 animate-ping" />
                )}
              </div>
            </div>

            <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-4">
              <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                Active Protocol
              </span>
              <div className="text-lg font-black text-emerald-400 mt-1 flex items-center gap-1.5">
                <Wifi className="h-4 w-4" />
                Native ADMS
              </div>
            </div>

            <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-4">
              <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                Timezone Standard
              </span>
              <div className="text-lg font-black text-white mt-1">IST (UTC+05:30)</div>
            </div>

            <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-4">
              <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                Command Queue
              </span>
              <div className="text-2xl font-black text-amber-400 mt-1">
                {commands.filter((c) => c.status === 'pending').length}
                <span className="text-xs font-bold text-slate-400 ml-1">pending</span>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Device Cards Grid */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="space-y-0.5">
            <h3 className="text-lg font-black uppercase tracking-wide text-slate-900 flex items-center gap-2">
              <Cpu className="h-5 w-5 text-indigo-600" />
              Terminal Inventory & Two-Way Sync
            </h3>
            <p className="text-xs text-slate-500 font-medium">
              Registered physical devices communicating over LAN or Cloud ADMS.
            </p>
          </div>
        </div>

        {devices.length === 0 && !isLoading && (
          <Card className="rounded-2xl border-dashed border-2 border-slate-200 p-8 text-center bg-slate-50">
            <div className="max-w-md mx-auto space-y-3">
              <div className="h-12 w-12 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto">
                <Cpu className="h-6 w-6" />
              </div>
              <h4 className="text-base font-bold text-slate-800">No Terminals Registered Yet</h4>
              <p className="text-xs text-slate-500">
                Point your ZKTeco 315F+ or eSSL device to this server&apos;s IP address and port 3000, or click
                below to pre-register a terminal by serial number.
              </p>
              <Button
                type="button"
                onClick={() => setNewDeviceOpen(true)}
                className="rounded-xl font-bold text-xs"
              >
                Register First Terminal
              </Button>
            </div>
          </Card>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {devices.map((device) => {
            const isOnline = device.status === 'online';
            return (
              <Card
                key={device.id}
                className="rounded-2xl border-slate-200/80 shadow-xs hover:shadow-md transition-all duration-200 overflow-hidden flex flex-col justify-between"
              >
                <div className="p-5 space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-black text-slate-900 text-base">{device.name}</span>
                        {isOnline ? (
                          <Badge className="bg-emerald-500/10 text-emerald-700 border-emerald-200 text-[9px] font-black uppercase px-2 py-0.5">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 mr-1.5 animate-pulse" />
                            Online
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="text-slate-500 text-[9px] font-bold">
                            Offline
                          </Badge>
                        )}
                      </div>
                      <div className="text-xs font-mono text-slate-500 font-semibold">
                        SN: {device.serialNumber}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <div className="text-right">
                        <span className="text-[9px] font-black uppercase tracking-widest text-slate-400 block">
                          Allowlist
                        </span>
                        <Switch
                          checked={device.allowlisted}
                          onCheckedChange={() => handleToggleAllowlist(device.id, device.allowlisted)}
                          className="data-[state=checked]:bg-emerald-600"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 rounded-xl p-3 border border-slate-100 font-medium">
                    <div>
                      <span className="text-slate-400 text-[10px] block uppercase font-bold">Model</span>
                      <span className="text-slate-700 font-semibold">{device.model || 'ZKTeco 315F+'}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 text-[10px] block uppercase font-bold">Terminal IP</span>
                      <span className="text-slate-700 font-mono">{device.ipAddress || 'LAN Broadcast'}</span>
                    </div>
                    <div className="col-span-2 pt-1 border-t border-slate-200/60 flex items-center justify-between">
                      <span className="text-slate-400 text-[10px] uppercase font-bold">Last Activity</span>
                      <span className="text-slate-600 font-mono text-[11px]">
                        {device.lastSeenAt ? new Date(device.lastSeenAt).toLocaleTimeString() : 'Never'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="px-5 py-3 bg-slate-50/80 border-t border-slate-100 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handleTimeSync(device.serialNumber)}
                      className="h-8 rounded-lg text-[10px] font-black uppercase tracking-wider border-slate-300 hover:bg-indigo-50 hover:text-indigo-700 hover:border-indigo-300 gap-1.5"
                      title="Sync terminal clock to IST"
                    >
                      <Clock className="h-3 w-3 text-indigo-600" />
                      Time Sync
                    </Button>

                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handlePushAllStaff(device.serialNumber)}
                      className="h-8 rounded-lg text-[10px] font-black uppercase tracking-wider border-slate-300 hover:bg-emerald-50 hover:text-emerald-700 hover:border-emerald-300 gap-1.5"
                      title="Push branch staff records down to device"
                    >
                      <UserCheck className="h-3 w-3 text-emerald-600" />
                      Push Staff
                    </Button>
                  </div>

                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => handleRebootDevice(device.serialNumber)}
                      className="h-8 w-8 text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded-lg"
                      title="Reboot Terminal"
                    >
                      <Power className="h-3.5 w-3.5" />
                    </Button>

                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => handleDeleteDevice(device.id)}
                      className="h-8 w-8 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg"
                      title="Remove device registration"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      </div>

      {/* Command Queue & Live Audit Table */}
      <Card className="rounded-2xl border-slate-200/80 shadow-xs overflow-hidden">
        <CardHeader className="bg-slate-50/70 border-b border-slate-100 p-5">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-base font-black uppercase tracking-wide text-slate-900 flex items-center gap-2">
                <Layers className="h-4 w-4 text-indigo-600" />
                Live ADMS Command Queue (/iclock/getrequest)
              </CardTitle>
              <CardDescription className="text-xs text-slate-500">
                Commands dispatched to terminals upon periodic polling (user sync, deletion, clock sync).
              </CardDescription>
            </div>
            <Badge variant="outline" className="text-xs font-mono font-bold">
              {commands.length} Commands Logged
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader className="bg-slate-50">
              <TableRow>
                <TableHead className="text-[10px] font-black uppercase text-slate-500">Command ID</TableHead>
                <TableHead className="text-[10px] font-black uppercase text-slate-500">Terminal SN</TableHead>
                <TableHead className="text-[10px] font-black uppercase text-slate-500">Type</TableHead>
                <TableHead className="text-[10px] font-black uppercase text-slate-500">Wire Payload</TableHead>
                <TableHead className="text-[10px] font-black uppercase text-slate-500">Status</TableHead>
                <TableHead className="text-[10px] font-black uppercase text-slate-500">Created</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {commands.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-8 text-xs text-slate-400">
                    No commands currently pending or dispatched. Terminals are in sync.
                  </TableCell>
                </TableRow>
              ) : (
                commands.slice(0, 10).map((cmd) => (
                  <TableRow key={cmd.id} className="text-xs font-mono">
                    <TableCell className="font-semibold text-slate-700">{cmd.id}</TableCell>
                    <TableCell className="text-slate-600">{cmd.serialNumber}</TableCell>
                    <TableCell>
                      <Badge variant="secondary" className="text-[9px] font-black">
                        {cmd.type}
                      </Badge>
                    </TableCell>
                    <TableCell className="max-w-xs truncate text-slate-600 font-mono text-[11px]">
                      {cmd.payload}
                    </TableCell>
                    <TableCell>
                      {cmd.status === 'acknowledged' ? (
                        <Badge className="bg-emerald-500/10 text-emerald-700 border-emerald-200 text-[9px] font-black">
                          <CheckCircle2 className="h-3 w-3 mr-1" /> Ack (0)
                        </Badge>
                      ) : cmd.status === 'dispatched' ? (
                        <Badge className="bg-blue-500/10 text-blue-700 border-blue-200 text-[9px] font-black">
                          Dispatched
                        </Badge>
                      ) : cmd.status === 'failed' ? (
                        <Badge className="bg-rose-500/10 text-rose-700 border-rose-200 text-[9px] font-black">
                          Failed ({cmd.returnCode})
                        </Badge>
                      ) : (
                        <Badge className="bg-amber-500/10 text-amber-700 border-amber-200 text-[9px] font-black animate-pulse">
                          Pending
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-slate-400 text-[11px]">
                      {new Date(cmd.createdAt).toLocaleTimeString()}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* API PLAYGROUND MODAL */}
      <Dialog open={playgroundOpen} onOpenChange={setPlaygroundOpen}>
        <DialogContent className="max-w-3xl max-h-[92vh] rounded-[2rem] p-0 border-none shadow-2xl overflow-hidden bg-white flex flex-col">
          <DialogHeader className="p-6 md:p-8 bg-slate-950 text-white pb-6 shrink-0">
            <div className="flex items-center gap-2 text-emerald-400 font-black uppercase tracking-widest text-[10px] mb-2">
              <Terminal className="h-4 w-4" /> Native ADMS Test Sandbox
            </div>
            <DialogTitle className="text-2xl font-black">ADMS Protocol API Playground</DialogTitle>
            <DialogDescription className="text-slate-300">
              Fire test handshakes and sample punches at the real gateway code, inspect wire formats, and copy
              cURL commands.
            </DialogDescription>
          </DialogHeader>

          <Tabs defaultValue="punch" className="flex-1 flex flex-col min-h-0 overflow-hidden">
            <div className="px-6 md:px-8 border-b border-slate-100 bg-slate-50/50 pt-2 shrink-0">
              <TabsList className="bg-transparent p-0 gap-4 h-auto">
                <TabsTrigger
                  value="punch"
                  className="rounded-none border-b-2 border-transparent data-[state=active]:border-emerald-600 data-[state=active]:bg-transparent px-2 pb-3 font-black uppercase text-[10px] tracking-widest"
                >
                  Punch Ingest (POST /iclock/cdata)
                </TabsTrigger>
                <TabsTrigger
                  value="handshake"
                  className="rounded-none border-b-2 border-transparent data-[state=active]:border-emerald-600 data-[state=active]:bg-transparent px-2 pb-3 font-black uppercase text-[10px] tracking-widest"
                >
                  Handshake (GET /iclock/cdata)
                </TabsTrigger>
              </TabsList>
            </div>

            <div className="p-6 md:p-8 flex-1 overflow-y-auto space-y-6">
              {/* Tab 1: Punch Ingestion */}
              <TabsContent value="punch" className="space-y-4 mt-0">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-black uppercase text-slate-500">Terminal Serial Number</Label>
                    <Input
                      value={simSn}
                      onChange={(e) => setSimSn(e.target.value)}
                      className="font-mono text-xs rounded-xl"
                      placeholder="e.g. RSS1800022061092"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-black uppercase text-slate-500">Target Table</Label>
                    <Input value="ATTLOG" disabled className="font-mono text-xs rounded-xl bg-slate-50" />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-black uppercase text-slate-500 flex items-center justify-between">
                    <span>Raw ATTLOG Payload (Tab or Space Delimited)</span>
                    <span className="text-[10px] text-slate-400 font-normal">PIN &bull; TIME &bull; STATUS &bull; VERIFY</span>
                  </Label>
                  <textarea
                    rows={4}
                    value={simPunchBody}
                    onChange={(e) => setSimPunchBody(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-900 text-emerald-400 p-3 font-mono text-xs leading-relaxed focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div className="flex items-center justify-between gap-3 pt-2">
                  <Button
                    type="button"
                    onClick={handleSimulatePunch}
                    disabled={isSimulating}
                    className="rounded-xl font-black uppercase text-[10px] tracking-widest bg-emerald-600 hover:bg-emerald-500 text-white gap-2"
                  >
                    <Play className="h-3.5 w-3.5" />
                    {isSimulating ? 'Processing...' : 'Fire Test Punch at Ingest Code'}
                  </Button>

                  <Button
                    type="button"
                    variant="outline"
                    onClick={() =>
                      copyCurl(
                        `curl -X POST "http://localhost:3000/iclock/cdata?SN=${simSn}&table=ATTLOG" -H "Content-Type: text/plain" -d $'${simPunchBody.replace(/\n/g, '\\n')}'`,
                        'Punch cURL'
                      )
                    }
                    className="rounded-xl text-xs font-bold gap-1.5 border-slate-300"
                  >
                    {copiedCurl === 'Punch cURL' ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                    Copy cURL
                  </Button>
                </div>

                {simPunchResult && (
                  <div className="rounded-xl bg-slate-900 p-4 font-mono text-xs space-y-2 border border-slate-800">
                    <div className="text-emerald-400 font-bold flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4" /> Gateway Response: HTTP 200 {simPunchResult.responseStatus}
                    </div>
                    <div className="text-slate-300 text-[11px]">
                      Parsed: {simPunchResult.parsedPunches} | Saved: {simPunchResult.saved} | Duplicates Ignored: {simPunchResult.duplicates}
                    </div>
                  </div>
                )}
              </TabsContent>

              {/* Tab 2: Handshake */}
              <TabsContent value="handshake" className="space-y-4 mt-0">
                <div className="space-y-1.5">
                  <Label className="text-xs font-black uppercase text-slate-500">Terminal Serial Number</Label>
                  <Input
                    value={simSn}
                    onChange={(e) => setSimSn(e.target.value)}
                    className="font-mono text-xs rounded-xl"
                  />
                </div>

                <div className="flex items-center justify-between gap-3 pt-2">
                  <Button
                    type="button"
                    onClick={handleSimulateHandshake}
                    disabled={isSimulating}
                    className="rounded-xl font-black uppercase text-[10px] tracking-widest bg-indigo-600 hover:bg-indigo-500 text-white gap-2"
                  >
                    <Play className="h-3.5 w-3.5" />
                    Simulate Device Handshake
                  </Button>

                  <Button
                    type="button"
                    variant="outline"
                    onClick={() =>
                      copyCurl(
                        `curl "http://localhost:3000/iclock/cdata?SN=${simSn}&options=all&Language=83&PushVersion=3.1.1"`,
                        'Handshake cURL'
                      )
                    }
                    className="rounded-xl text-xs font-bold gap-1.5 border-slate-300"
                  >
                    {copiedCurl === 'Handshake cURL' ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                    Copy cURL
                  </Button>
                </div>

                {simHandshakeResult && (
                  <div className="space-y-2">
                    <span className="text-[10px] font-black uppercase text-slate-400">Exact Gateway Wire Response:</span>
                    <pre className="rounded-xl bg-slate-900 text-emerald-400 p-4 font-mono text-xs leading-relaxed overflow-x-auto border border-slate-800">
                      {simHandshakeResult.responseBody}
                    </pre>
                  </div>
                )}
              </TabsContent>
            </div>
          </Tabs>
        </DialogContent>
      </Dialog>

      {/* REGISTER NEW TERMINAL DIALOG */}
      <Dialog open={newDeviceOpen} onOpenChange={setNewDeviceOpen}>
        <DialogContent className="max-w-md rounded-3xl p-6">
          <DialogHeader>
            <DialogTitle className="text-xl font-black">Register Hardware Terminal</DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Pre-authorizes a ZKTeco 315F+ or eSSL biometric clock to synchronize with this branch.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label className="text-xs font-black uppercase text-slate-500">Device Serial Number *</Label>
              <Input
                value={newSn}
                onChange={(e) => setNewSn(e.target.value)}
                placeholder="e.g. RSS1800022061092"
                className="font-mono text-xs rounded-xl uppercase"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-black uppercase text-slate-500">Friendly Terminal Name</Label>
              <Input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. Main Gate Terminal"
                className="text-xs rounded-xl"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-black uppercase text-slate-500">Model</Label>
                <Input
                  value={newModel}
                  onChange={(e) => setNewModel(e.target.value)}
                  className="text-xs rounded-xl"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-black uppercase text-slate-500">Optional LAN IP</Label>
                <Input
                  value={newIp}
                  onChange={(e) => setNewIp(e.target.value)}
                  placeholder="192.168.1.150"
                  className="font-mono text-xs rounded-xl"
                />
              </div>
            </div>
          </div>

          <DialogFooter className="gap-2 sm:gap-0 pt-2">
            <Button type="button" variant="outline" onClick={() => setNewDeviceOpen(false)} className="rounded-xl">
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleCreateDevice}
              className="rounded-xl font-bold bg-indigo-600 hover:bg-indigo-500 text-white"
            >
              Authorize & Save Terminal
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* QR ATTENDANCE BACKUP KIOSK DIALOG */}
      <Dialog open={qrKioskOpen} onOpenChange={setQrKioskOpen}>
        <DialogContent className="max-w-md rounded-3xl p-6">
          <DialogHeader>
            <div className="h-10 w-10 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center mb-2">
              <QrCode className="h-5 w-5" />
            </div>
            <DialogTitle className="text-xl font-black">QR Attendance Backup Kiosk</DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Log staff attendance when physical biometric devices are offline or undergoing power maintenance.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label className="text-xs font-black uppercase text-slate-500">Staff Member</Label>
              <select
                value={qrEmployeeId}
                onChange={(e) => setQrEmployeeId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-amber-500"
              >
                <option value="">-- Select Staff Member --</option>
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.name} (Code: {emp.biometricId || emp.employeeId || 'N/A'}) - {emp.designation || 'Staff'}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-black uppercase text-slate-500">Punch Direction</Label>
              <div className="grid grid-cols-2 gap-3">
                <Button
                  type="button"
                  variant={qrPunchType === 'In' ? 'default' : 'outline'}
                  onClick={() => setQrPunchType('In')}
                  className={`rounded-xl font-bold text-xs ${qrPunchType === 'In' ? 'bg-emerald-600 text-white' : ''}`}
                >
                  🟢 Check In (Morning)
                </Button>
                <Button
                  type="button"
                  variant={qrPunchType === 'Out' ? 'default' : 'outline'}
                  onClick={() => setQrPunchType('Out')}
                  className={`rounded-xl font-bold text-xs ${qrPunchType === 'Out' ? 'bg-amber-600 text-white' : ''}`}
                >
                  🔴 Check Out (Evening)
                </Button>
              </div>
            </div>
          </div>

          <DialogFooter className="gap-2 sm:gap-0 pt-2">
            <Button type="button" variant="outline" onClick={() => setQrKioskOpen(false)} className="rounded-xl">
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleRecordQr}
              disabled={isRecordingQr}
              className="rounded-xl font-bold bg-amber-600 hover:bg-amber-500 text-white"
            >
              {isRecordingQr ? 'Recording...' : 'Record Verified Punch'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
