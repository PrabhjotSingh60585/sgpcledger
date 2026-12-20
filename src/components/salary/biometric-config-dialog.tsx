'use client';

import * as React from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { Settings, Loader2 } from 'lucide-react';
import { useData } from '@/context/data-context';

export function BiometricConfigDialog() {
  const { currentUser, currentBranchId, currentUserProfile } = useData();
  const [open, setOpen] = React.useState(false);
  const [ip, setIp] = React.useState('');
  const [port, setPort] = React.useState(4370);
  const [allowedIPText, setAllowedIPText] = React.useState('');
  const [enforceIpWhitelist, setEnforceIpWhitelist] = React.useState(false);
  const [isLoading, setIsLoading] = React.useState(false);
  const [isTesting, setIsTesting] = React.useState(false);
  const [testResults, setTestResults] = React.useState<any>(null);
  const { toast } = useToast();
  const getRequestContext = async () => {
    if (!currentUser) throw new Error('Sign in again to manage biometric setup.');
    const branchId = currentBranchId || currentUserProfile?.branchId || '';
    if (!branchId) throw new Error('Select a branch before managing biometric setup.');
    // Force a fresh ID token so stale session claims do not fail setup authorization.
    const token = await currentUser.getIdToken(true);
    return {
      branchId,
      headers: { Authorization: `Bearer ${token}` },
    };
  };

  React.useEffect(() => {
    if (open) {
      void (async () => {
        try {
          const { branchId, headers } = await getRequestContext();
          const response = await fetch(`/api/biometric/config?branchId=${encodeURIComponent(branchId)}`, { headers });
          if (!response.ok) throw new Error('Could not load biometric configuration.');
          const json = await response.json();
          if (json.success && json.data) {
            setIp(json.data.ip || '');
            setPort(json.data.port || 4370);
            setAllowedIPText(Array.isArray(json.data.allowedIPs) ? json.data.allowedIPs.join(', ') : '');
            setEnforceIpWhitelist(json.data.enforceIpWhitelist === true);
          } else if (!json.success) {
            throw new Error(json.error || 'Could not load biometric configuration.');
          }
        } catch (error) {
          console.error('Failed to load biometric configuration:', error);
          toast({ title: 'Unable to load setup', description: error instanceof Error ? error.message : 'Biometric setup could not be loaded.', variant: 'destructive' });
        }
      })();
    }
  }, [open, currentUser, currentBranchId, currentUserProfile, toast]);

  const handleSave = async () => {
    setIsLoading(true);
    try {
      const { branchId, headers } = await getRequestContext();
      const res = await fetch('/api/biometric/config', {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          branchId,
          ip,
          port,
          allowedIPs: allowedIPText.split(',').map(value => value.trim()).filter(Boolean),
          enforceIpWhitelist,
        })
      });
      const json = await res.json();
      if (json.success) {
        toast({ title: "Configuration Saved", description: "Biometric machine IP updated successfully." });
        setOpen(false);
      } else {
        toast({ title: "Error", description: json.error, variant: "destructive" });
      }
    } catch (e: unknown) {
      toast({ title: "Error", description: (e instanceof Error ? e.message : String(e)), variant: "destructive" });
    } finally {
      setIsLoading(false);
    }
  };

  const handleTestConnection = async () => {
    setIsTesting(true);
    setTestResults(null);
    try {
      const { branchId, headers } = await getRequestContext();
      const res = await fetch(`/api/biometric/test?branchId=${encodeURIComponent(branchId)}`, { headers });
      const json = await res.json();
      if (json.success) {
        setTestResults(json.data);
      } else {
        toast({ title: "Test Failed", description: json.error, variant: "destructive" });
      }
    } catch (e: unknown) {
      toast({ title: "Error", description: (e instanceof Error ? e.message : String(e)), variant: "destructive" });
    } finally {
      setIsTesting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="h-7 md:h-8 rounded-lg md:rounded-xl font-black text-[8px] md:text-[9px] uppercase border-slate-200 text-slate-700 shadow-sm">
          <Settings className="h-3 md:h-3.5 w-3 md:w-3.5 mr-1.5" /> Biometric Setup
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>Biometric Machine Setup</DialogTitle>
          <DialogDescription>
            Enter the local IP address of your ZKTeco or Realtime biometric machine. 
            The machine must be connected to the same network (LAN/Wi-Fi) as this computer.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 py-4">
          <div className="grid grid-cols-4 items-center gap-4">
            <Label htmlFor="ip" className="text-right font-bold text-xs">
              IP Address
            </Label>
            <Input
              id="ip"
              value={ip}
              onChange={(e) => setIp(e.target.value)}
              placeholder="e.g. 192.168.1.100"
              className="col-span-3 font-mono"
            />
          </div>
          <div className="space-y-2 rounded-lg border p-3">
            <Label htmlFor="biometric-allowed-ips" className="text-xs font-bold">Webhook allowed public IPs</Label>
            <Input
              id="biometric-allowed-ips"
              value={allowedIPText}
              onChange={event => setAllowedIPText(event.target.value)}
              placeholder="124.253.7.7, 203.0.113.10"
              className="font-mono text-xs"
            />
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs text-muted-foreground">Use exact public IPs; separate multiple entries with commas.</span>
              <Switch checked={enforceIpWhitelist} onCheckedChange={setEnforceIpWhitelist} aria-label="Enforce biometric webhook IP allowlist" />
            </div>
          </div>
          <div className="grid grid-cols-4 items-center gap-4">
            <Label htmlFor="port" className="text-right font-bold text-xs">
              Port
            </Label>
            <Input
              id="port"
              type="number"
              value={port}
              onChange={(e) => setPort(Number(e.target.value))}
              placeholder="4370"
              className="col-span-3 font-mono"
            />
          </div>
        </div>
        
        {testResults && (
            <div className="bg-slate-50 dark:bg-slate-900 border rounded-xl p-3 text-xs space-y-2 mb-4 font-mono">
                <div>
                    <span className="font-bold">MySQL Database:</span>{' '}
                    <span className={testResults.mysql.status === 'Connected' ? 'text-green-600 font-bold' : 'text-orange-600 font-bold'}>{testResults.mysql.status}</span>
                    <p className="text-[10px] text-muted-foreground mt-0.5">{testResults.mysql.details}</p>
                </div>
                <div>
                    <span className="font-bold">Direct Machine IP:</span>{' '}
                    <span className={testResults.zklib.status === 'Connected' ? 'text-green-600 font-bold' : 'text-orange-600 font-bold'}>{testResults.zklib.status}</span>
                    <p className="text-[10px] text-muted-foreground mt-0.5">{testResults.zklib.details}</p>
                </div>
            </div>
        )}

        <DialogFooter className="flex justify-between items-center sm:justify-between">
          <Button variant="outline" onClick={handleTestConnection} disabled={isTesting}>
            {isTesting ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}
            Test Connections
          </Button>
          <Button onClick={handleSave} disabled={isLoading || !ip}>
            {isLoading ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}
            Save Configuration
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
