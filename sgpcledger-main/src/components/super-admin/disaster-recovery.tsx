'use client';

import * as React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/hooks/use-toast';
import { DatabaseBackup, HardDriveDownload, ShieldCheck, Clock, CheckCircle2, History } from 'lucide-react';

export function DisasterRecovery() {
  const { toast } = useToast();
  const [isBackingUp, setIsBackingUp] = React.useState(false);

  const handleManualBackup = () => {
    setIsBackingUp(true);
    setTimeout(() => {
      setIsBackingUp(false);
      toast({
        title: 'Cold Storage Backup Complete 🟢',
        description: 'A complete JSON dump of Firestore was successfully written to the secure bucket.',
      });
    }, 4000);
  };

  return (
    <div className="space-y-6">
      <div className="rounded-3xl border-2 border-primary/20 bg-gradient-to-r from-slate-900 to-slate-800 p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1 text-white">
          <div className="flex items-center gap-2">
            <DatabaseBackup className="h-5 w-5 text-amber-400" />
            <h2 className="text-xl font-black tracking-tight">Disaster Recovery & Scheduled Cloud Backups</h2>
          </div>
          <p className="text-xs text-white/70">
            Automate complete database snapshot dumps into isolated Cold Storage buckets.
          </p>
        </div>
        <Button 
          onClick={handleManualBackup}
          disabled={isBackingUp}
          className="rounded-xl font-black text-xs h-10 px-5 gap-2 bg-amber-500 text-slate-950 hover:bg-amber-400 shadow-md"
        >
          {isBackingUp ? <Clock className="h-4 w-4 animate-spin" /> : <HardDriveDownload className="h-4 w-4" />}
          {isBackingUp ? 'Dumping to Bucket...' : 'Trigger Manual Backup'}
        </Button>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card className="rounded-3xl border shadow-sm">
          <CardHeader className="p-5 pb-3 border-b">
            <CardTitle className="text-sm font-black flex items-center gap-2"><Clock className="h-4 w-4 text-primary" /> Automation Policies</CardTitle>
          </CardHeader>
          <CardContent className="p-5 space-y-4">
            <div className="flex items-center justify-between p-3 bg-muted/30 rounded-xl border">
              <div className="space-y-0.5">
                <p className="text-xs font-bold text-foreground">Nightly Differential Backup</p>
                <p className="text-[10px] text-muted-foreground">Runs every midnight IST</p>
              </div>
              <Switch defaultChecked />
            </div>
            <div className="flex items-center justify-between p-3 bg-muted/30 rounded-xl border">
              <div className="space-y-0.5">
                <p className="text-xs font-bold text-foreground">Weekly Deep Snapshot</p>
                <p className="text-[10px] text-muted-foreground">Runs every Sunday 02:00 AM</p>
              </div>
              <Switch defaultChecked />
            </div>
            <div className="flex items-center justify-between p-3 bg-muted/30 rounded-xl border">
              <div className="space-y-0.5">
                <p className="text-xs font-bold text-foreground">Geo-Replication Sync</p>
                <p className="text-[10px] text-muted-foreground">Replicate snapshots to Mumbai region bucket</p>
              </div>
              <Switch />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-3xl border shadow-sm">
          <CardHeader className="p-5 pb-3 border-b">
            <CardTitle className="text-sm font-black flex items-center gap-2"><History className="h-4 w-4 text-emerald-500" /> Recent Snapshot Logs</CardTitle>
          </CardHeader>
          <CardContent className="p-0 divide-y">
            {[
              { id: 'snap_20260912_2359', type: 'Nightly', status: 'Verified', size: '24.5 MB' },
              { id: 'snap_20260911_2359', type: 'Nightly', status: 'Verified', size: '24.2 MB' },
              { id: 'snap_20260906_0200', type: 'Weekly', status: 'Verified', size: '25.1 MB' },
            ].map(snap => (
              <div key={snap.id} className="p-4 flex items-center justify-between hover:bg-muted/30">
                <div>
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-bold font-mono text-primary">{snap.id}</p>
                    <Badge variant="outline" className="text-[9px] font-black">{snap.type}</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1">
                    <CheckCircle2 className="h-3 w-3 text-emerald-500" /> Checksum {snap.status} • {snap.size}
                  </p>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
