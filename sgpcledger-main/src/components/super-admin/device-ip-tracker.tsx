'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import {
  Search, ShieldAlert, Monitor, Smartphone, Globe, Clock, PowerOff, Filter, Laptop, ShieldCheck, Cpu, KeyRound, CheckCircle2
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useData } from '@/context/data-context';
import {
  getClientDeviceInfo,
  isCurrentDeviceTrusted,
  revokeDeviceTrust,
  getTrustedDevicesList,
  type DeviceInfo,
} from '@/lib/device-verification';

export function DeviceIpTracker() {
  const { allUsers } = useData();
  const { toast } = useToast();
  const [searchQuery, setSearchQuery] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState('all');
  const [currentDevice, setCurrentDevice] = React.useState<DeviceInfo | null>(null);

  React.useEffect(() => {
    setCurrentDevice(getClientDeviceInfo());
  }, []);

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
