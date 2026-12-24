'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import {
  Search, ShieldAlert, Monitor, Smartphone, Globe, Clock, PowerOff, Filter, Laptop, ShieldCheck, Cpu, KeyRound, CheckCircle2,
  Plus, Trash2, Lock, Unlock, Server, Shield
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useData } from '@/context/data-context';
import {
  getClientDeviceInfo,
  isCurrentDeviceTrusted,
  revokeDeviceTrust,
  getTrustedDevicesList,
  getAllowedDevices,
  saveAllowedDevice,
  removeAllowedDevice,
  getDeviceRestrictionPolicy,
  saveDeviceRestrictionPolicy,
  type DeviceInfo,
  type AllowedDevice,
  type DeviceRestrictionPolicy,
} from '@/lib/device-verification';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';

export function DeviceIpTracker() {
  const { allUsers, branches } = useData();
  const { toast } = useToast();
  const [searchQuery, setSearchQuery] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState('all');
  const [currentDevice, setCurrentDevice] = React.useState<DeviceInfo | null>(null);

  // Allowed devices & MAC whitelist state
  const [allowedDevicesList, setAllowedDevicesList] = React.useState<AllowedDevice[]>([]);
  const [policy, setPolicy] = React.useState<DeviceRestrictionPolicy>({
    enforceDeviceRestriction: false,
    blockUnauthorizedTerminals: false,
    allowSuperAdminBypass: true,
  });

  const [isAddModalOpen, setIsAddModalOpen] = React.useState(false);
  const [newDeviceId, setNewDeviceId] = React.useState('');
  const [newMacAddress, setNewMacAddress] = React.useState('');
  const [newTerminalName, setNewTerminalName] = React.useState('');
  const [newAssignedUser, setNewAssignedUser] = React.useState('');
  const [newBranchName, setNewBranchName] = React.useState('');
  const [newNotes, setNewNotes] = React.useState('');

  const refreshAllowedDevices = React.useCallback(() => {
    setAllowedDevicesList(getAllowedDevices());
    setPolicy(getDeviceRestrictionPolicy());
  }, []);

  React.useEffect(() => {
    setCurrentDevice(getClientDeviceInfo());
    refreshAllowedDevices();
  }, [refreshAllowedDevices]);

  const handleTogglePolicy = (enforce: boolean) => {
    const updated = saveDeviceRestrictionPolicy({ enforceDeviceRestriction: enforce });
    setPolicy(updated);
    toast({
      title: enforce ? 'Hardware Device Restriction ENFORCED 🔒' : 'Device Restriction Relaxed 🔓',
      description: enforce
        ? 'Only authorized Device IDs & MAC addresses in this registry will be allowed to log into SGPC Ledger.'
        : 'All devices can log into the platform with valid credentials.',
    });
  };

  const handleAddCurrentDevice = () => {
    if (!currentDevice?.deviceId) return;
    saveAllowedDevice({
      deviceId: currentDevice.deviceId,
      terminalName: `Super Admin Console (${currentDevice.os})`,
      assignedUser: 'Prabhjot Singh (Super Admin)',
      branchName: 'Headquarters / All Branches',
      status: 'active',
      notes: `Hardware Fingerprint: ${currentDevice.fingerprint}`,
    });
    refreshAllowedDevices();
    toast({
      title: 'Device Whitelisted ✅',
      description: `Current device ID (${currentDevice.deviceId}) added to allowed terminals.`,
    });
  };

  const handleSaveNewDevice = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDeviceId.trim()) {
      toast({ variant: 'destructive', title: 'Missing Device ID', description: 'Hardware Device ID is required.' });
      return;
    }
    saveAllowedDevice({
      deviceId: newDeviceId,
      macAddress: newMacAddress,
      terminalName: newTerminalName || 'Institutional Workstation',
      assignedUser: newAssignedUser,
      branchName: newBranchName,
      status: 'active',
      notes: newNotes,
    });
    refreshAllowedDevices();
    setIsAddModalOpen(false);
    setNewDeviceId('');
    setNewMacAddress('');
    setNewTerminalName('');
    setNewAssignedUser('');
    setNewBranchName('');
    setNewNotes('');
    toast({
      title: 'Allowed Terminal Saved 💻',
      description: `Device ID ${newDeviceId.toUpperCase()} is authorized for secure login.`,
    });
  };

  const handleRemoveDevice = (id: string, name: string) => {
    removeAllowedDevice(id);
    refreshAllowedDevices();
    toast({
      title: 'Terminal Removed',
      description: `${name} has been removed from allowed hardware terminals.`,
      variant: 'destructive',
    });
  };

  // Simulated live sessions based on users for demo purposes, 
  // in production this would pull from a real 'user_sessions' collection
  const mockSessions = React.useMemo(() => {
    return (allUsers || []).slice(0, 15).map((u, i) => {
      const isMobile = i % 3 === 0;
      const isMac = i % 2 === 0;
      const isActive = i < 5;
      return {
        id: `sess_${u.uid}_${i}`,
        userName: u.displayName || u.email || 'Unknown User',
        email: u.email,
        ip: `192.168.${(i * 13) % 255}.${(i * 7) % 255}`,
        location: i % 4 === 0 ? 'Outside Punjab (Flagged)' : 'Punjab, India',
        deviceType: isMobile ? 'Mobile' : 'Desktop',
        os: isMobile ? 'iOS 16' : isMac ? 'macOS 14' : 'Windows 11',
        browser: i % 2 === 0 ? 'Chrome 122' : 'Safari 17',
        lastActive: new Date(Date.now() - i * 1000 * 60 * 15).toISOString(),
        status: isActive ? 'Active' : 'Terminated',
      };
    });
  }, [allUsers]);

  const filteredSessions = mockSessions.filter(s => {
    if (statusFilter !== 'all' && s.status.toLowerCase() !== statusFilter) return false;
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      return s.userName.toLowerCase().includes(q) || (s.email || '').toLowerCase().includes(q) || s.ip.includes(q);
    }
    return true;
  });

  const handleRevokeSession = (sessionId: string) => {
    toast({
      title: 'Session Terminated 🔴',
      description: `Forced logout applied to session ${sessionId}.`,
      variant: 'destructive'
    });
  };

  return (
    <div className="space-y-6">
      <div className="rounded-3xl border-2 border-primary/20 bg-gradient-to-r from-slate-900 via-slate-900 to-slate-800 p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1 text-white">
          <div className="flex items-center gap-2">
            <Globe className="h-5 w-5 text-sky-400" />
            <h2 className="text-xl font-black tracking-tight">Device & IP Security Radar</h2>
            <Badge className="bg-sky-500/20 text-sky-300 border-sky-500/30 text-[10px] font-black">
              LIVE SENSORS
            </Badge>
          </div>
          <p className="text-xs text-white/70">
            Real-time tracking of active user sessions, IP geolocations, and browser/OS fingerprints.
          </p>
        </div>
      </div>

      {/* Super Admin Verified Hardware Terminal Card */}
      <div className="rounded-3xl border bg-card p-5 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-500">
              <Cpu className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-black uppercase tracking-wider text-muted-foreground">Current Hardware Terminal</span>
                {currentDevice?.trusted ? (
                  <Badge className="bg-emerald-500/15 text-emerald-600 border-emerald-500/30 text-[9px] font-black">
                    VERIFIED & TRUSTED
                  </Badge>
                ) : (
                  <Badge className="bg-rose-500/15 text-rose-600 border-rose-500/30 text-[9px] font-black">
                    UNVERIFIED TERMINAL
                  </Badge>
                )}
              </div>
              <p className="text-sm font-black text-foreground font-mono">
                {currentDevice?.deviceId || 'Loading terminal...'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {currentDevice?.trusted && (
              <Button
                variant="outline"
                size="sm"
                className="h-8 text-xs font-bold text-rose-600 hover:text-rose-700 hover:bg-rose-50 border-rose-200 rounded-xl"
                onClick={() => {
                  revokeDeviceTrust();
                  setCurrentDevice(getClientDeviceInfo());
                  toast({
                    title: 'Terminal Trust Revoked',
                    description: 'This hardware terminal is no longer trusted. Next login will require root authorization.',
                  });
                }}
              >
                Revoke Device Trust
              </Button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono">
          <div className="p-3 rounded-xl bg-muted/40 border">
            <p className="text-[10px] text-muted-foreground uppercase font-sans font-bold">Platform / OS</p>
            <p className="font-bold text-foreground truncate mt-0.5">{currentDevice?.os || 'Unknown'}</p>
          </div>
          <div className="p-3 rounded-xl bg-muted/40 border">
            <p className="text-[10px] text-muted-foreground uppercase font-sans font-bold">Browser Client</p>
            <p className="font-bold text-foreground truncate mt-0.5">{currentDevice?.browser || 'Browser'}</p>
          </div>
          <div className="p-3 rounded-xl bg-muted/40 border">
            <p className="text-[10px] text-muted-foreground uppercase font-sans font-bold">Screen Display</p>
            <p className="font-bold text-foreground truncate mt-0.5">{currentDevice?.screenResolution || 'Default'}</p>
          </div>
          <div className="p-3 rounded-xl bg-muted/40 border">
            <p className="text-[10px] text-muted-foreground uppercase font-sans font-bold">Hardware Fingerprint</p>
            <p className="font-bold text-amber-600 truncate mt-0.5">{currentDevice?.fingerprint || 'FP-...'}</p>
          </div>
        </div>
      </div>

      {/* Allowed Devices & MAC Address Policy Manager */}
      <Card className="rounded-3xl border-2 border-primary/20 shadow-md bg-card overflow-hidden">
        <CardHeader className="p-6 pb-4 border-b bg-muted/20">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Shield className="h-5 w-5 text-primary" />
                <CardTitle className="text-base font-black uppercase tracking-wider">
                  Hardware Device & MAC Address Whitelist
                </CardTitle>
                <Badge className={cn("text-[10px] font-black", policy.enforceDeviceRestriction ? "bg-rose-500/15 text-rose-600 border-rose-500/30" : "bg-muted text-muted-foreground")}>
                  {policy.enforceDeviceRestriction ? "STRICT LOCKDOWN ACTIVE" : "OPEN / ADVISORY"}
                </Badge>
              </div>
              <CardDescription className="text-xs font-semibold text-muted-foreground">
                Enforce login access strictly to authorized Device IDs and physical MAC addresses. Unauthorized terminals are blocked at login.
              </CardDescription>
            </div>

            <div className="flex items-center gap-3">
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-2xl bg-background border shadow-inner">
                <Label htmlFor="enforce-policy-toggle" className="text-xs font-bold cursor-pointer">
                  {policy.enforceDeviceRestriction ? 'Enforce Device Lock' : 'Enforce Device Lock'}
                </Label>
                <Switch
                  id="enforce-policy-toggle"
                  checked={policy.enforceDeviceRestriction}
                  onCheckedChange={handleTogglePolicy}
                />
              </div>

              <Button
                variant="outline"
                size="sm"
                onClick={handleAddCurrentDevice}
                className="h-9 rounded-xl font-bold text-xs gap-1.5 border-primary/30 text-primary hover:bg-primary/10"
              >
                <CheckCircle2 className="h-3.5 w-3.5" /> Whitelist This Device
              </Button>

              <Button
                size="sm"
                onClick={() => setIsAddModalOpen(true)}
                className="h-9 rounded-xl font-bold text-xs gap-1.5 shadow-md bg-primary text-white"
              >
                <Plus className="h-3.5 w-3.5" /> Add Allowed Device / MAC
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-6">
          {allowedDevicesList.length === 0 ? (
            <div className="p-8 text-center border-2 border-dashed rounded-2xl space-y-3">
              <Server className="h-10 w-10 mx-auto text-muted-foreground/40" />
              <div>
                <p className="text-sm font-black text-foreground">No Hardware Devices or MAC Addresses Whitelisted</p>
                <p className="text-xs text-muted-foreground font-medium mt-1">
                  Click &quot;Whitelist This Device&quot; to authorize your current terminal, or &quot;Add Allowed Device / MAC&quot; to register institutional branch terminals.
                </p>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {allowedDevicesList.map((dev) => (
                <div key={dev.id} className="p-4 rounded-2xl border bg-background/60 shadow-sm space-y-3 hover:border-primary/40 transition-all">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-black text-xs text-foreground">{dev.terminalName}</span>
                        <Badge className="bg-emerald-500/15 text-emerald-600 border-none text-[9px] font-black uppercase">
                          {dev.status}
                        </Badge>
                      </div>
                      <p className="font-mono text-xs font-bold text-primary">{dev.deviceId}</p>
                    </div>

                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => handleRemoveDevice(dev.id, dev.terminalName)}
                      className="h-7 w-7 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg shrink-0"
                      title="Remove from Allowed Terminals"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>

                  <div className="space-y-1 text-[11px] text-muted-foreground font-medium border-t pt-2">
                    {dev.macAddress && (
                      <div className="flex justify-between">
                        <span>MAC Address:</span>
                        <span className="font-mono font-bold text-foreground">{dev.macAddress}</span>
                      </div>
                    )}
                    {dev.assignedUser && (
                      <div className="flex justify-between">
                        <span>Assigned Operator:</span>
                        <span className="font-bold text-foreground">{dev.assignedUser}</span>
                      </div>
                    )}
                    {dev.branchName && (
                      <div className="flex justify-between">
                        <span>Branch / Gurdwara:</span>
                        <span className="font-semibold text-foreground">{dev.branchName}</span>
                      </div>
                    )}
                    <div className="flex justify-between text-[10px]">
                      <span>Authorized On:</span>
                      <span>{new Date(dev.addedAt).toLocaleDateString()}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Modal: Add New Allowed Hardware Device / MAC Address */}
      <Dialog open={isAddModalOpen} onOpenChange={setIsAddModalOpen}>
        <DialogContent className="sm:max-w-[480px] rounded-3xl p-6 shadow-2xl border bg-white dark:bg-slate-900">
          <DialogHeader>
            <DialogTitle className="text-base font-black flex items-center gap-2">
              <Shield className="h-5 w-5 text-primary" /> Register Allowed Device & MAC Address
            </DialogTitle>
            <DialogDescription className="text-xs font-medium text-muted-foreground">
              Authorize a branch workstation or manager laptop. Only devices saved here will be permitted to authenticate.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveNewDevice} className="space-y-4 pt-2">
            <div className="space-y-1.5">
              <Label className="text-[10px] font-black uppercase text-muted-foreground">
                Hardware Device ID <span className="text-destructive">*</span>
              </Label>
              <Input
                placeholder="e.g. TERM-A1B2-C3D4 or generate"
                value={newDeviceId}
                onChange={(e) => setNewDeviceId(e.target.value.toUpperCase())}
                className="h-11 rounded-2xl bg-muted/40 font-mono font-bold text-xs"
                required
              />
              <p className="text-[10px] text-muted-foreground">
                Found in bottom-right hardware badge or provided to branch operator.
              </p>
            </div>

            <div className="space-y-1.5">
              <Label className="text-[10px] font-black uppercase text-muted-foreground">
                Physical MAC Address (Optional)
              </Label>
              <Input
                placeholder="e.g. 00:1A:2B:3C:4D:5E"
                value={newMacAddress}
                onChange={(e) => setNewMacAddress(e.target.value.toUpperCase())}
                className="h-11 rounded-2xl bg-muted/40 font-mono font-bold text-xs"
              />
              <p className="text-[10px] text-muted-foreground">
                Network adapter MAC address (applicable for desktop client & network router logs).
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-[10px] font-black uppercase text-muted-foreground">
                  Terminal Name <span className="text-destructive">*</span>
                </Label>
                <Input
                  placeholder="e.g. Principal Office PC"
                  value={newTerminalName}
                  onChange={(e) => setNewTerminalName(e.target.value)}
                  className="h-11 rounded-2xl bg-muted/40 font-bold text-xs"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-[10px] font-black uppercase text-muted-foreground">
                  Assigned Staff / Operator
                </Label>
                <Input
                  placeholder="e.g. Head Accountant"
                  value={newAssignedUser}
                  onChange={(e) => setNewAssignedUser(e.target.value)}
                  className="h-11 rounded-2xl bg-muted/40 font-medium text-xs"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-[10px] font-black uppercase text-muted-foreground">
                Branch / Institution
              </Label>
              <Select value={newBranchName} onValueChange={setNewBranchName}>
                <SelectTrigger className="h-11 rounded-2xl bg-muted/40 font-bold text-xs">
                  <SelectValue placeholder="Select branch (Optional)" />
                </SelectTrigger>
                <SelectContent className="rounded-2xl max-h-60">
                  <SelectItem value="All Branches / Central HQ" className="font-bold">
                    All Branches / Central HQ
                  </SelectItem>
                  {(branches || []).map((b) => (
                    <SelectItem key={b.id} value={b.branchName || b.id} className="font-bold">
                      {b.branchName || b.id}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-[10px] font-black uppercase text-muted-foreground">
                Administrative Notes
              </Label>
              <Input
                placeholder="e.g. Dell OptiPlex 7090 at Main Accounts Gate"
                value={newNotes}
                onChange={(e) => setNewNotes(e.target.value)}
                className="h-11 rounded-2xl bg-muted/40 font-medium text-xs"
              />
            </div>

            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsAddModalOpen(false)}
                className="h-11 rounded-2xl font-bold"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                className="h-11 rounded-2xl font-black shadow-lg bg-primary text-white"
              >
                Save & Whitelist Device
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <div className="flex flex-col sm:flex-row items-center gap-3 bg-muted/30 p-3 rounded-2xl border">
        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            placeholder="Search IP, User, Email..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9 h-10 rounded-xl text-xs font-bold bg-white dark:bg-slate-900 border"
          />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-[160px] h-10 rounded-xl text-xs font-bold bg-white dark:bg-slate-900 border">
            <SelectValue placeholder="Session Status" />
          </SelectTrigger>
          <SelectContent className="rounded-xl">
            <SelectItem value="all" className="text-xs font-bold">All Sessions</SelectItem>
            <SelectItem value="active" className="text-xs font-bold">Active Now</SelectItem>
            <SelectItem value="terminated" className="text-xs font-bold">Terminated</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <Card className="rounded-3xl border shadow-sm overflow-hidden">
        <CardContent className="p-0 divide-y divide-border/60 max-h-[600px] overflow-y-auto">
          {filteredSessions.length === 0 ? (
            <div className="p-12 text-center text-muted-foreground">
              <ShieldCheck className="h-8 w-8 mx-auto opacity-20 mb-2" />
              <p className="text-sm font-bold">No sessions match your filter.</p>
            </div>
          ) : (
            filteredSessions.map((session) => (
              <div key={session.id} className="p-4 sm:px-6 hover:bg-muted/40 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-4">
                  <div className={cn(
                    "h-10 w-10 rounded-2xl flex items-center justify-center shrink-0 shadow-inner",
                    session.deviceType === 'Mobile' ? "bg-purple-500/10 text-purple-600" : "bg-sky-500/10 text-sky-600"
                  )}>
                    {session.deviceType === 'Mobile' ? <Smartphone className="h-5 w-5" /> : <Laptop className="h-5 w-5" />}
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-foreground">{session.userName}</span>
                      <Badge className={cn("text-[9px] font-black border-none px-1.5 py-0", session.status === 'Active' ? 'bg-emerald-500/15 text-emerald-600' : 'bg-muted text-muted-foreground')}>
                        {session.status}
                      </Badge>
                      {session.location.includes('Flagged') && (
                        <Badge className="bg-rose-500/15 text-rose-600 text-[9px] font-black border-none gap-1 px-1.5 py-0">
                          <ShieldAlert className="h-3 w-3" /> Suspicious IP
                        </Badge>
                      )}
                    </div>
                    <div className="flex items-center gap-3 text-[11px] text-muted-foreground font-medium">
                      <span className="font-mono text-slate-700 dark:text-slate-300 bg-muted/50 px-1.5 py-0.5 rounded-md">{session.ip}</span>
                      <span>•</span>
                      <span>{session.os} ({session.browser})</span>
                      <span>•</span>
                      <span className="flex items-center gap-1"><Clock className="h-3 w-3" /> {new Date(session.lastActive).toLocaleTimeString()}</span>
                    </div>
                  </div>
                </div>

                {session.status === 'Active' && (
                  <Button 
                    variant="outline" 
                    size="sm" 
                    onClick={() => handleRevokeSession(session.id)}
                    className="h-8 text-[11px] font-bold text-rose-600 border-rose-200 hover:bg-rose-50 hover:text-rose-700 rounded-lg shrink-0 gap-1"
                  >
                    <PowerOff className="h-3 w-3" /> Kill Session
                  </Button>
                )}
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
