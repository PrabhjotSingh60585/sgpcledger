'use client';

import * as React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Cpu, Fingerprint, Activity, Signal, RefreshCw, Power } from 'lucide-react';
import { cn } from '@/lib/utils';

export function HardwareFleet() {
  const devices = [
    { id: 'GT-BIO-01', name: 'Main HQ Entrance Scanner', status: 'Online', lastSync: 'Just now', signal: 98, version: 'v2.1.4' },
    { id: 'GT-BIO-02', name: 'Secretariat Rear Gate', status: 'Online', lastSync: '2 mins ago', signal: 85, version: 'v2.1.4' },
    { id: 'TDS-BIO-01', name: 'Damdama Sahib Staff Entry', status: 'Offline', lastSync: '14 hours ago', signal: 0, version: 'v2.1.1' },
    { id: 'KS-BIO-01', name: 'Keshgarh Sahib Hall', status: 'Online', lastSync: '1 min ago', signal: 100, version: 'v2.1.4' },
  ];

  return (
    <div className="space-y-6">
      <div className="rounded-3xl border-2 border-primary/20 bg-gradient-to-r from-slate-900 via-slate-900 to-slate-800 p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1 text-white">
          <div className="flex items-center gap-2">
            <Cpu className="h-5 w-5 text-indigo-400" />
            <h2 className="text-xl font-black tracking-tight">Advanced Hardware Fleet Manager</h2>
          </div>
          <p className="text-xs text-white/70">
            Monitor, restart, and force-sync physical biometric fingerprint & facial scanners across all branches.
          </p>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <div className="rounded-2xl border bg-card p-4 shadow-sm flex flex-col items-center justify-center text-center space-y-1">
          <Fingerprint className="h-6 w-6 text-indigo-500 mb-1" />
          <span className="text-2xl font-black">24</span>
          <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Total Devices</span>
        </div>
        <div className="rounded-2xl border bg-emerald-500/10 p-4 shadow-sm flex flex-col items-center justify-center text-center space-y-1">
          <Activity className="h-6 w-6 text-emerald-500 mb-1" />
          <span className="text-2xl font-black text-emerald-700 dark:text-emerald-400">22</span>
          <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-500">Online & Syncing</span>
        </div>
        <div className="rounded-2xl border bg-rose-500/10 p-4 shadow-sm flex flex-col items-center justify-center text-center space-y-1">
          <Signal className="h-6 w-6 text-rose-500 mb-1" />
          <span className="text-2xl font-black text-rose-700 dark:text-rose-400">2</span>
          <span className="text-[10px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-500">Connection Lost</span>
        </div>
      </div>

      <Card className="rounded-3xl border shadow-sm overflow-hidden">
        <CardContent className="p-0 divide-y divide-border/60">
          {devices.map((device) => (
            <div key={device.id} className="p-4 sm:px-6 flex items-center justify-between hover:bg-muted/30">
              <div className="flex items-start gap-4">
                <div className={cn("h-10 w-10 rounded-xl flex items-center justify-center shrink-0", device.status === 'Online' ? 'bg-emerald-500/15 text-emerald-600' : 'bg-rose-500/15 text-rose-600')}>
                  <Fingerprint className="h-5 w-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <p className="font-bold text-sm">{device.name}</p>
                    <Badge variant="outline" className="text-[9px] font-mono">{device.id}</Badge>
                  </div>
                  <div className="flex items-center gap-3 text-[11px] text-muted-foreground mt-0.5">
                    <span className="flex items-center gap-1"><Signal className="h-3 w-3" /> {device.signal}% Signal</span>
                    <span>•</span>
                    <span className="flex items-center gap-1"><RefreshCw className="h-3 w-3" /> {device.lastSync}</span>
                    <span>•</span>
                    <span>Firmware {device.version}</span>
                  </div>
                </div>
              </div>
              
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" className="h-8 text-[10px] font-bold gap-1 rounded-lg">
                  <RefreshCw className="h-3 w-3" /> Force Sync
                </Button>
                <Button variant="ghost" size="sm" className="h-8 text-[10px] font-bold gap-1 text-rose-600 hover:text-rose-700 hover:bg-rose-50 rounded-lg">
                  <Power className="h-3 w-3" /> Reboot
                </Button>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
