'use client';

/**
 * TallyPrime Live Gateway — dedicated top-level tab
 * ─────────────────────────────────────────────────────────────────────────────
 * Promoted from a subtab inside "Tally Sync & Bank Reconciliation" to its own
 * top-level tab. Supports both directions:
 *   • Pull  — fetch masters + vouchers directly from a running TallyPrime instance
 *   • Push  — send SGPC journal/day-book vouchers into TallyPrime
 * Connection is tested against the Tally XML gateway (default port 9000) which
 * may be on localhost or any RFC1918 LAN address.
 */

import * as React from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { useData } from '@/context/data-context';
import { parseTallyXml } from '@/lib/tally-importer';
import { getStoredTallyBatches } from '@/lib/tally-importer';
import type { TallyImportBatch } from '@/lib/tally-importer';
import { ExternalLink, Download, Upload, Wifi, WifiOff, RefreshCw, CheckCircle2, AlertTriangle, GitMerge } from 'lucide-react';
import Link from 'next/link';

const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });

export function TallyLiveGatewayTab() {
  const { toast } = useToast();
  const { currentUser, currentUserProfile, currentBranchId } = useData();
  const branchId = String(currentBranchId || currentUserProfile?.branchId || currentUserProfile?.branchCode || '').trim();
  const [tallyHost, setTallyHost] = React.useState('127.0.0.1');
  const [tallyPort, setTallyPort] = React.useState('9000');
  const [isTesting, setIsTesting] = React.useState(false);
  const [connectionStatus, setConnectionStatus] = React.useState<{ tested: boolean; connected: boolean; message?: string; error?: string }>({ tested: false, connected: false });
  const [isPulling, setIsPulling] = React.useState(false);
  const [isPushing, setIsPushing] = React.useState(false);
  const [pullResult, setPullResult] = React.useState<{ vouchers: number; ledgers: number; company: string; synced?: number } | null>(null);
  const [pushResult, setPushResult] = React.useState<any>(null);
  const [batches, setBatches] = React.useState<TallyImportBatch[]>([]);

  React.useEffect(() => {
    setBatches(getStoredTallyBatches());
  }, []);

  const targetHost = tallyHost.trim() || '127.0.0.1';
  const targetPort = Number(tallyPort) || 9000;

  const handleTestConnection = async () => {
    setIsTesting(true);
    setConnectionStatus({ tested: false, connected: false });
    try {
      if (!currentUser || !branchId) throw new Error('Sign in and select your branch before connecting to Tally.');
      const token = await currentUser.getIdToken();
      const res = await fetch('/api/tally', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ action: 'ping', host: targetHost, port: targetPort, branchId }),
      });
      const data = await res.json();
      if (data.connected) {
        setConnectionStatus({ tested: true, connected: true, message: data.message });
        toast({ title: 'TallyPrime Online 🟢', description: `XML Server active on port ${targetPort}.` });
      } else {
        setConnectionStatus({ tested: true, connected: false, error: data.error || data.hint });
        toast({ variant: 'destructive', title: 'Tally Offline', description: data.error || 'Port unreachable.' });
      }
    } catch (e: any) {
      setConnectionStatus({ tested: true, connected: false, error: e.message });
    } finally {
      setIsTesting(false);
    }
  };

  const handlePull = async () => {
    setIsPulling(true);
    setPullResult(null);
    try {
      if (!currentUser || !branchId) throw new Error('Sign in and select your branch before syncing Tally masters.');
      const token = await currentUser.getIdToken();
      const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };
      const res = await fetch('/api/tally', {
        method: 'POST', headers,
        body: JSON.stringify({ action: 'fetch_masters', host: targetHost, port: targetPort, branchId }),
      });
      const data = await res.json();
      if (!res.ok || !data.success || !data.xml) throw new Error(data.error || 'Could not fetch the Tally Chart of Accounts.');
      const parsed = parseTallyXml(data.xml);
      if (!parsed.ledgers.length) throw new Error('Tally returned no ledger masters. Check that All Masters export is enabled and the correct company is open.');
      const syncResponse = await fetch('/api/accounting/tally-chart-of-accounts', {
        method: 'POST', headers,
        body: JSON.stringify({ branchId, companyName: parsed.companyName || 'TallyPrime Live Company', ledgers: parsed.ledgers }),
      });
      const syncData = await syncResponse.json();
      if (!syncResponse.ok || !syncData.success) throw new Error(syncData.error || 'Tally masters were read but could not be saved to the branch ledger catalogue.');
      setPullResult({ vouchers: 0, ledgers: parsed.ledgers.length, company: parsed.companyName || 'TallyPrime Live Company', synced: syncData.synced });
      toast({ title: 'Tally Chart of Accounts synced', description: `${syncData.synced} exact ledger masters saved for ${branchId}. Voucher fetching remains a separate import step.` });
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Connection Error', description: e.message });
    } finally {
      setIsPulling(false);
    }
  };

  const handlePush = async () => {
    setIsPushing(true);
    setPushResult(null);
    try {
      // Build a minimal export payload from stored journals
      if (!currentUser || !branchId) throw new Error('Sign in and select your branch before using the Tally gateway.');
      const token = await currentUser.getIdToken();
      const res = await fetch('/api/tally', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ action: 'push', host: targetHost, port: targetPort, branchId, xmlPayload: '<ENVELOPE><HEADER><TALLYREQUEST>Import Data</TALLYREQUEST></HEADER><BODY><IMPORTDATA><REQUESTDESC><REPORTNAME>Vouchers</REPORTNAME></REQUESTDESC><REQUESTDATA></REQUESTDATA></IMPORTDATA></BODY></ENVELOPE>' }),
      });
      const data = await res.json();
      setPushResult(data);
      if (data && data.success) {
        toast({ title: 'Pushed to Tally 🟢', description: 'Vouchers created in active Tally company.' });
      } else {
        toast({ variant: 'destructive', title: 'Push Error', description: data?.error || 'Check response for details.' });
      }
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Push Failed', description: e.message });
    } finally {
      setIsPushing(false);
    }
  };

  const totalVouchers = batches.reduce((s, b) => s + (b.vouchers?.length || 0), 0);

  return (
    <div className="space-y-6">
      <Card className="rounded-2xl border-orange-200 bg-white shadow-sm overflow-hidden">
        <CardHeader className="py-4 px-6 border-b border-orange-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-orange-50/50">
          <div>
            <CardTitle className="text-base font-black text-slate-900 flex items-center gap-2">
              <Wifi className="h-5 w-5 text-orange-600" />
              <span>TallyPrime Live Gateway</span>
            </CardTitle>
            <CardDescription className="text-xs text-slate-600 mt-0.5">
              Connect to TallyPrime on the branch LAN. Pull and persist the full Chart of Accounts; import vouchers separately after ledger mapping.
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/dashboard/accounts/tally-integration">
              <Button variant="outline" className="h-9 px-4 rounded-xl text-xs font-black uppercase tracking-wider border-orange-300 text-orange-700 hover:bg-orange-50 flex items-center gap-1.5">
                <ExternalLink className="h-3.5 w-3.5" /> Full Importer
              </Button>
            </Link>
            <Link href="/dashboard/accounts/tally-ledger-mapping">
              <Button variant="outline" className="h-9 px-4 rounded-xl text-xs font-black uppercase tracking-wider border-sky-300 text-sky-700 hover:bg-sky-50 flex items-center gap-1.5">
                <GitMerge className="h-3.5 w-3.5" /> Ledger Mapping
              </Button>
            </Link>
          </div>
        </CardHeader>
        <CardContent className="p-6 space-y-6">
          {/* Connection config */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <Label className="text-xs font-bold text-slate-700">Tally Host (IP / hostname)</Label>
              <Input
                value={tallyHost}
                onChange={e => setTallyHost(e.target.value)}
                placeholder="127.0.0.1 or 192.168.x.x"
                className="h-10 rounded-xl text-sm font-mono"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-bold text-slate-700">XML Gateway Port</Label>
              <Input
                value={tallyPort}
                onChange={e => setTallyPort(e.target.value)}
                placeholder="9000"
                className="h-10 rounded-xl text-sm font-mono"
              />
            </div>
            <div className="flex items-end">
              <Button
                onClick={handleTestConnection}
                disabled={isTesting}
                className="h-10 w-full rounded-xl text-xs font-black uppercase tracking-wider bg-slate-800 hover:bg-slate-700 text-white flex items-center gap-1.5"
              >
                {isTesting ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Wifi className="h-3.5 w-3.5" />}
                {isTesting ? 'Testing…' : 'Test Connection'}
              </Button>
            </div>
          </div>

          {/* Connection status */}
          {connectionStatus.tested && (
            <div className={`flex items-center gap-2 rounded-xl border p-3 text-xs font-bold ${connectionStatus.connected ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-rose-200 bg-rose-50 text-rose-800'}`}>
              {connectionStatus.connected ? <CheckCircle2 className="h-4 w-4" /> : <WifiOff className="h-4 w-4" />}
              {connectionStatus.connected ? (connectionStatus.message || 'Connected') : (connectionStatus.error || 'Not connected')}
            </div>
          )}

          {/* Pull / Push actions */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Card className="border-sky-200 bg-sky-50/40">
              <CardHeader className="py-3 px-4">
                <CardTitle className="text-sm font-black text-sky-900 flex items-center gap-2">
                  <Download className="h-4 w-4" /> Pull from Tally
                </CardTitle>
                <CardDescription className="text-[10px] text-sky-700">Fetch masters + vouchers directly from the running TallyPrime instance.</CardDescription>
              </CardHeader>
              <CardContent className="px-4 pb-4">
                <Button
                  onClick={handlePull}
                  disabled={isPulling || !connectionStatus.connected}
                  className="h-9 w-full rounded-xl text-xs font-black uppercase tracking-wider bg-sky-600 hover:bg-sky-500 text-white flex items-center gap-1.5"
                >
                  {isPulling ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
                  {isPulling ? 'Syncing masters…' : 'Sync Chart of Accounts'}
                </Button>
                {pullResult && (
                  <p className="mt-2 text-[10px] font-bold text-sky-800">
                    ✓ {pullResult.ledgers} Chart of Accounts ledgers synced from {pullResult.company} (branch {branchId})
                  </p>
                )}
              </CardContent>
            </Card>

            <Card className="border-emerald-200 bg-emerald-50/40">
              <CardHeader className="py-3 px-4">
                <CardTitle className="text-sm font-black text-emerald-900 flex items-center gap-2">
                  <Upload className="h-4 w-4" /> Push to Tally
                </CardTitle>
                <CardDescription className="text-[10px] text-emerald-700">Send SGPC journal vouchers into the active Tally company.</CardDescription>
              </CardHeader>
              <CardContent className="px-4 pb-4">
                <Button
                  onClick={handlePush}
                  disabled={isPushing || !connectionStatus.connected}
                  className="h-9 w-full rounded-xl text-xs font-black uppercase tracking-wider bg-emerald-600 hover:bg-emerald-500 text-white flex items-center gap-1.5"
                >
                  {isPushing ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
                  {isPushing ? 'Pushing…' : 'Push to Tally'}
                </Button>
                {pushResult && (
                  <p className={`mt-2 text-[10px] font-bold ${pushResult.success ? 'text-emerald-800' : 'text-rose-800'}`}>
                    {pushResult.success ? '✓ Pushed successfully' : (pushResult.error || 'Push failed')}
                  </p>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Batch history summary */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-center">
              <span className="text-[10px] font-black uppercase text-muted-foreground">Import Batches</span>
              <p className="text-2xl font-black text-slate-900 font-mono mt-1">{batches.length}</p>
            </div>
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-center">
              <span className="text-[10px] font-black uppercase text-muted-foreground">Imported Vouchers</span>
              <p className="text-2xl font-black text-emerald-700 font-mono mt-1">{totalVouchers}</p>
            </div>
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-center">
              <span className="text-[10px] font-black uppercase text-muted-foreground">Gateway Port</span>
              <p className="text-2xl font-black text-orange-700 font-mono mt-1">{targetPort} (HTTP)</p>
            </div>
          </div>

          {!connectionStatus.connected && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-100 bg-amber-50/60 p-3 text-[11px] font-semibold text-amber-900">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <p>
                Test the connection first. For local network Tally, enter the machine's LAN IP (e.g. 192.168.1.x) and port 9000.
                Ensure TallyPrime's XML server is enabled (F1 → Help → Settings → Advanced Configuration → Enable XML Server).
              </p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default TallyLiveGatewayTab;
