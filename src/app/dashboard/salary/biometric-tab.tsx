'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { Fingerprint, Loader2, Database, Network, RefreshCw, Server, Settings2 } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';

export default function BiometricTab() {
  const [ip, setIp] = React.useState('');
  const [port, setPort] = React.useState(4370);
  const [mysqlHost, setMysqlHost] = React.useState('');
  const [mysqlUser, setMysqlUser] = React.useState('');
  const [mysqlPassword, setMysqlPassword] = React.useState('');
  const [mysqlDatabase, setMysqlDatabase] = React.useState('');
  const [mysqlTable, setMysqlTable] = React.useState('AttendanceLogs');
  const [mysqlPort, setMysqlPort] = React.useState(3306);
  const [isLoading, setIsLoading] = React.useState(false);
  const [isTesting, setIsTesting] = React.useState(false);
  const [isSyncing, setIsSyncing] = React.useState(false);
  const [testResults, setTestResults] = React.useState<any>(null);
  const { toast } = useToast();

  React.useEffect(() => {
    fetch('/api/biometric/config')
      .then(res => res.json())
      .then(json => {
        if (json.success && json.data) {
          setIp(json.data.machine?.ip || '');
          setPort(json.data.machine?.port || 4370);
          setMysqlHost(json.data.mysql?.host || '');
          setMysqlUser(json.data.mysql?.user || '');
          setMysqlPassword(json.data.mysql?.password || '');
          setMysqlDatabase(json.data.mysql?.database || '');
          setMysqlTable(json.data.mysql?.table || 'AttendanceLogs');
          setMysqlPort(json.data.mysql?.port || 3306);
        }
      })
      .catch(console.error);
      
    // Auto-test on load if possible
    handleTestConnection(true);
  }, []);

  const handleSave = async () => {
    setIsLoading(true);
    try {
      const res = await fetch('/api/biometric/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ip, port, mysqlHost, mysqlUser, mysqlPassword, mysqlDatabase, mysqlPort, mysqlTable })
      });
      const json = await res.json();
      if (json.success) {
        toast({ title: "Configuration Saved", description: "Biometric settings updated successfully." });
        handleTestConnection(true); // Retest after save
      } else {
        toast({ title: "Error", description: json.error, variant: "destructive" });
      }
    } catch (e: any) {
      toast({ title: "Error", description: e.message, variant: "destructive" });
    } finally {
      setIsLoading(false);
    }
  };

  const handleTestConnection = async (silent = false) => {
    if (!silent) setIsTesting(true);
    try {
      const res = await fetch('/api/biometric/test');
      const json = await res.json();
      if (json.success) {
        setTestResults(json.data);
        if (!silent) toast({ title: "Test Complete", description: "Connection status refreshed." });
      } else if (!silent) {
        toast({ title: "Test Failed", description: json.error, variant: "destructive" });
      }
    } catch (e: any) {
      if (!silent) toast({ title: "Error", description: e.message, variant: "destructive" });
    } finally {
      setIsTesting(false);
    }
  };

  const handleForceSync = async () => {
    setIsSyncing(true);
    try {
        const res = await fetch('/api/biometric/logs');
        const json = await res.json();
        if (json.success) {
            toast({ title: "Sync Complete", description: `Successfully aggregated ${json.data.length} unique punch records into the local database.` });
        } else {
            toast({ title: "Sync Failed", description: json.error, variant: "destructive" });
        }
    } catch (e: any) {
        toast({ title: "Sync Error", description: e.message, variant: "destructive" });
    } finally {
        setIsSyncing(false);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Status Dashboard */}
        <Card className="border-none shadow-xl shadow-slate-200/50 dark:shadow-none bg-white dark:bg-slate-900 rounded-3xl overflow-hidden">
            <CardHeader className="bg-slate-50/50 dark:bg-slate-800/50 border-b pb-6">
                <CardTitle className="flex items-center gap-2 text-xl font-black">
                    <ActivityIcon isTesting={isTesting} /> Connection Status
                </CardTitle>
                <CardDescription>Real-time health check of your biometric integration pathways.</CardDescription>
            </CardHeader>
            <CardContent className="p-6 space-y-6">
                
                <div className="flex items-start gap-4 p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border">
                    <div className="p-3 bg-blue-100 text-blue-600 rounded-xl">
                        <Database className="h-6 w-6" />
                    </div>
                    <div className="flex-1">
                        <div className="flex items-center justify-between">
                            <h3 className="font-bold text-sm">MySQL Database (Parallel Export)</h3>
                            {testResults?.mysql?.status === 'Connected' ? (
                                <span className="flex items-center gap-1.5 text-xs font-black text-emerald-600 bg-emerald-100 px-2 py-1 rounded-md uppercase tracking-wider">
                                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-600 animate-pulse" /> Online
                                </span>
                            ) : (
                                <span className="flex items-center gap-1.5 text-xs font-black text-orange-600 bg-orange-100 px-2 py-1 rounded-md uppercase tracking-wider">
                                    <span className="h-1.5 w-1.5 rounded-full bg-orange-600" /> {testResults?.mysql?.status || 'Waiting...'}
                                </span>
                            )}
                        </div>
                        <p className="text-xs text-muted-foreground mt-1 font-medium">{testResults?.mysql?.details || 'Run test to check connection.'}</p>
                    </div>
                </div>

                <div className="flex items-start gap-4 p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border">
                    <div className="p-3 bg-purple-100 text-purple-600 rounded-xl">
                        <Network className="h-6 w-6" />
                    </div>
                    <div className="flex-1">
                        <div className="flex items-center justify-between">
                            <h3 className="font-bold text-sm">Direct Machine IP (ZKLib)</h3>
                            {testResults?.zklib?.status === 'Connected' ? (
                                <span className="flex items-center gap-1.5 text-xs font-black text-emerald-600 bg-emerald-100 px-2 py-1 rounded-md uppercase tracking-wider">
                                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-600 animate-pulse" /> Online
                                </span>
                            ) : (
                                <span className="flex items-center gap-1.5 text-xs font-black text-slate-500 bg-slate-100 px-2 py-1 rounded-md uppercase tracking-wider">
                                    <span className="h-1.5 w-1.5 rounded-full bg-slate-500" /> {testResults?.zklib?.status || 'Waiting...'}
                                </span>
                            )}
                        </div>
                        <p className="text-xs text-muted-foreground mt-1 font-medium">{testResults?.zklib?.details || 'Run test to check connection.'}</p>
                    </div>
                </div>

                <div className="flex items-start gap-4 p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border">
                    <div className="p-3 bg-emerald-100 text-emerald-600 rounded-xl">
                        <Server className="h-6 w-6" />
                    </div>
                    <div className="flex-1">
                        <div className="flex items-center justify-between">
                            <h3 className="font-bold text-sm">Local Webhook API</h3>
                            <span className="flex items-center gap-1.5 text-xs font-black text-emerald-600 bg-emerald-100 px-2 py-1 rounded-md uppercase tracking-wider">
                                <span className="h-1.5 w-1.5 rounded-full bg-emerald-600 animate-pulse" /> Active
                            </span>
                        </div>
                        <p className="text-xs text-muted-foreground mt-1 font-medium font-mono text-[10px] break-all">
                            http://localhost:3000/api/biometric/sync?apiKey=SGPC_LOCAL_BIO_SECRET_2025
                        </p>
                    </div>
                </div>

                <div className="pt-2 flex flex-col sm:flex-row gap-3">
                    <Button className="flex-1 rounded-xl font-bold" size="lg" onClick={() => handleTestConnection(false)} disabled={isTesting}>
                        {isTesting ? <Loader2 className="h-5 w-5 mr-2 animate-spin" /> : <RefreshCw className="h-5 w-5 mr-2" />}
                        Run Diagnostic Test
                    </Button>
                    <Button variant="outline" className="flex-1 rounded-xl font-bold border-primary text-primary" size="lg" onClick={handleForceSync} disabled={isSyncing}>
                        {isSyncing ? <Loader2 className="h-5 w-5 mr-2 animate-spin" /> : <Database className="h-5 w-5 mr-2" />}
                        Force Global Sync
                    </Button>
                </div>

            </CardContent>
        </Card>

        {/* Configuration Panel */}
        <div className="space-y-6">
            <Card className="border-none shadow-xl shadow-slate-200/50 dark:shadow-none bg-white dark:bg-slate-900 rounded-3xl overflow-hidden">
                <CardHeader className="bg-slate-50/50 dark:bg-slate-800/50 border-b pb-6">
                    <CardTitle className="flex items-center gap-2 text-xl font-black">
                        <Database className="h-5 w-5 text-primary" /> MySQL Database Configuration
                    </CardTitle>
                    <CardDescription>Configure the connection to your local XAMPP/Realtime MySQL database.</CardDescription>
                </CardHeader>
                <CardContent className="p-6 space-y-4">
                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <Label htmlFor="mysqlHost" className="font-bold text-xs text-slate-500 uppercase tracking-wider">Host (IP or Localhost)</Label>
                            <Input id="mysqlHost" value={mysqlHost} onChange={(e) => setMysqlHost(e.target.value)} placeholder="e.g. 127.0.0.1 or localhost" className="font-mono bg-slate-50" />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="mysqlPort" className="font-bold text-xs text-slate-500 uppercase tracking-wider">MySQL Port</Label>
                            <Input id="mysqlPort" type="number" value={mysqlPort} onChange={(e) => setMysqlPort(Number(e.target.value))} placeholder="3306" className="font-mono bg-slate-50" />
                        </div>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <Label htmlFor="mysqlDatabase" className="font-bold text-xs text-slate-500 uppercase tracking-wider">Database Name</Label>
                            <Input id="mysqlDatabase" value={mysqlDatabase} onChange={(e) => setMysqlDatabase(e.target.value)} placeholder="e.g. realtime_db" className="font-mono bg-slate-50" />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="mysqlTable" className="font-bold text-xs text-slate-500 uppercase tracking-wider">Attendance Table Name</Label>
                            <Input id="mysqlTable" value={mysqlTable} onChange={(e) => setMysqlTable(e.target.value)} placeholder="e.g. AttendanceLogs or DeviceLogs" className="font-mono bg-slate-50" />
                        </div>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <Label htmlFor="mysqlUser" className="font-bold text-xs text-slate-500 uppercase tracking-wider">Username</Label>
                            <Input id="mysqlUser" value={mysqlUser} onChange={(e) => setMysqlUser(e.target.value)} placeholder="e.g. root" className="font-mono bg-slate-50" />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="mysqlPassword" className="font-bold text-xs text-slate-500 uppercase tracking-wider">Password</Label>
                            <Input id="mysqlPassword" type="password" value={mysqlPassword} onChange={(e) => setMysqlPassword(e.target.value)} placeholder="Leave empty if none" className="font-mono bg-slate-50" />
                        </div>
                    </div>
                </CardContent>
            </Card>

            <Card className="border-none shadow-xl shadow-slate-200/50 dark:shadow-none bg-white dark:bg-slate-900 rounded-3xl overflow-hidden">
                <CardHeader className="bg-slate-50/50 dark:bg-slate-800/50 border-b pb-6">
                    <CardTitle className="flex items-center gap-2 text-xl font-black">
                        <Settings2 className="h-5 w-5 text-primary" /> Direct IP Configuration
                    </CardTitle>
                    <CardDescription>Configure the fallback direct network connection to the machine.</CardDescription>
                </CardHeader>
                <CardContent className="p-6 space-y-6">
                    <div className="space-y-4">
                        <div className="space-y-2">
                            <Label htmlFor="ip" className="font-bold text-xs text-slate-500 uppercase tracking-wider">Machine Local IP Address</Label>
                            <Input id="ip" value={ip} onChange={(e) => setIp(e.target.value)} placeholder="e.g. 192.168.1.201" className="font-mono bg-slate-50" />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="port" className="font-bold text-xs text-slate-500 uppercase tracking-wider">TCP Port (Default: 4370)</Label>
                            <Input id="port" type="number" value={port} onChange={(e) => setPort(Number(e.target.value))} placeholder="4370" className="font-mono bg-slate-50" />
                        </div>
                    </div>
                </CardContent>
            </Card>
            
            <Button className="w-full rounded-xl font-bold h-12 shadow-md hover:shadow-lg transition-all" size="lg" onClick={handleSave} disabled={isLoading}>
                {isLoading ? <Loader2 className="h-5 w-5 mr-2 animate-spin" /> : <Settings2 className="h-5 w-5 mr-2" />}
                Save All Configurations
            </Button>
        </div>
      </div>
    </div>
  );
}

function ActivityIcon({ isTesting }: { isTesting: boolean }) {
    if (isTesting) return <Loader2 className="h-5 w-5 text-primary animate-spin" />;
    return (
        <div className="relative h-5 w-5 flex items-center justify-center">
            <span className="absolute inline-flex h-full w-full rounded-full bg-primary/30 animate-ping" />
            <span className="relative inline-flex rounded-full h-3 w-3 bg-primary" />
        </div>
    );
}
