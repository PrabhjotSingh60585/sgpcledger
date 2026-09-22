'use client';

import * as React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { MapPin, ShieldAlert, Wifi, GlobeLock, Plus } from 'lucide-react';

export function SecurityGeoFence() {
  return (
    <div className="space-y-6">
      <div className="rounded-3xl border-2 border-rose-500/20 bg-gradient-to-r from-rose-900/10 via-slate-900/5 to-rose-900/5 p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <GlobeLock className="h-5 w-5 text-rose-600" />
            <h2 className="text-xl font-black tracking-tight">Security IP Whitelisting & Geo-Fencing</h2>
          </div>
          <p className="text-xs text-muted-foreground">
            Restrict system access exclusively to approved physical branch network IP addresses.
          </p>
        </div>
        <div className="flex items-center gap-3 bg-white dark:bg-slate-950 p-2 rounded-2xl border shadow-sm">
          <div className="px-3">
            <p className="text-[10px] font-black uppercase text-muted-foreground">Global Lockdown</p>
            <p className="text-xs font-bold text-rose-600">Block All Non-Admins</p>
          </div>
          <Switch />
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card className="rounded-3xl border shadow-sm">
          <CardHeader className="p-5 pb-3 border-b flex flex-row items-center justify-between">
            <CardTitle className="text-sm font-black flex items-center gap-2"><Wifi className="h-4 w-4 text-primary" /> Whitelisted IP Addresses</CardTitle>
            <Button size="sm" variant="ghost" className="h-7 w-7 p-0 rounded-full bg-primary/10 text-primary hover:bg-primary/20"><Plus className="h-4 w-4" /></Button>
          </CardHeader>
          <CardContent className="p-0 divide-y">
            {[
              { ip: '182.73.54.12', name: 'Golden Temple HQ Network', type: 'Static Leased Line' },
              { ip: '117.200.41.9', name: 'Takht Sri Damdama Sahib Branch', type: 'ISP Static IP' },
            ].map(item => (
              <div key={item.ip} className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-sm font-bold">{item.name}</p>
                  <p className="text-xs text-muted-foreground">{item.type}</p>
                </div>
                <Badge variant="outline" className="font-mono text-[10px] font-black">{item.ip}</Badge>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card className="rounded-3xl border shadow-sm">
          <CardHeader className="p-5 pb-3 border-b flex flex-row items-center justify-between">
            <CardTitle className="text-sm font-black flex items-center gap-2"><MapPin className="h-4 w-4 text-amber-500" /> Geographic Blocklist</CardTitle>
          </CardHeader>
          <CardContent className="p-5 space-y-4">
            <div className="flex items-center justify-between p-3 bg-muted/30 rounded-xl border">
              <div className="space-y-0.5">
                <p className="text-xs font-bold text-foreground">Block Foreign Connections</p>
                <p className="text-[10px] text-muted-foreground">Instantly reject logins originating outside India</p>
              </div>
              <Switch defaultChecked />
            </div>
            <div className="flex items-center justify-between p-3 bg-muted/30 rounded-xl border">
              <div className="space-y-0.5">
                <p className="text-xs font-bold text-foreground">Strict Branch Radius</p>
                <p className="text-[10px] text-muted-foreground">Require mobile GPS location within 5km of branch</p>
              </div>
              <Switch />
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
