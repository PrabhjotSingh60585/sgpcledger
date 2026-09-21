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
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { Settings, Loader2 } from 'lucide-react';

export function BiometricConfigDialog() {
  const [open, setOpen] = React.useState(false);
  const [ip, setIp] = React.useState('');
  const [port, setPort] = React.useState(4370);
  const [isLoading, setIsLoading] = React.useState(false);
  const [isTesting, setIsTesting] = React.useState(false);
  const [testResults, setTestResults] = React.useState<any>(null);
  const { toast } = useToast();

  React.useEffect(() => {
    if (open) {
      fetch('/api/biometric/config')
        .then(res => res.json())
        .then(json => {
          if (json.success && json.data) {
            setIp(json.data.ip || '');
            setPort(json.data.port || 4370);
          }
        })
        .catch(console.error);
    }
  }, [open]);

  const handleSave = async () => {
    setIsLoading(true);
    try {
      const res = await fetch('/api/biometric/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ip, port })
      });
      const json = await res.json();
      if (json.success) {
        toast({ title: "Configuration Saved", description: "Biometric machine IP updated successfully." });
        setOpen(false);
      } else {
        toast({ title: "Error", description: json.error, variant: "destructive" });
      }
    } catch (e: any) {
      toast({ title: "Error", description: e.message, variant: "destructive" });
    } finally {
      setIsLoading(false);
    }
  };

  const handleTestConnection = async () => {
    setIsTesting(true);
    setTestResults(null);
    try {
      const res = await fetch('/api/biometric/test');
      const json = await res.json();
      if (json.success) {
        setTestResults(json.data);
      } else {
        toast({ title: "Test Failed", description: json.error, variant: "destructive" });
      }
    } catch (e: any) {
      toast({ title: "Error", description: e.message, variant: "destructive" });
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
