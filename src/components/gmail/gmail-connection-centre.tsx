'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { useData } from '@/context/data-context';
import {
  Mail,
  ShieldCheck,
  RefreshCw,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
  Sparkles,
  Info,
  Clock,
  Landmark,
  KeyRound,
  FileText,
  Activity,
  Send,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { GmailConnectionRecord, GmailAccessLog } from '@/lib/gmail/gmail-types';

export function GmailConnectionCentre() {
  const { currentBranchId, currentUser, currentUserProfile } = useData();
  const { toast } = useToast();

  const [accounts, setAccounts] = React.useState<Omit<GmailConnectionRecord, 'encryptedRefreshToken'>[]>([]);
  const [logs, setLogs] = React.useState<GmailAccessLog[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const [testingId, setTestingId] = React.useState<string | null>(null);
  const [disconnectingId, setDisconnectingId] = React.useState<string | null>(null);
  const [selectedPurpose, setSelectedPurpose] = React.useState<'banking' | 'communication' | 'both'>('both');
  const [isSimulating, setIsSimulating] = React.useState(false);
  const [isConnectModalOpen, setIsConnectModalOpen] = React.useState(false);
  const [directEmail, setDirectEmail] = React.useState('babaajapalsingh@gmail.com');
  const [directAppPassword, setDirectAppPassword] = React.useState('dltwqwafreyejudq');
  const [directInstitution, setDirectInstitution] = React.useState('BABA AJAPAL SINGH KHALSA PUBLIC SCHOOL, NABHA');
  const [isSubmittingDirect, setIsSubmittingDirect] = React.useState(false);

  const branchId = currentBranchId || currentUserProfile?.branchId || 'central';

  const fetchAccounts = React.useCallback(async () => {
    try {
      setIsLoading(true);
      const res = await fetch(`/api/gmail/accounts?branchId=${branchId}`);
      const data = await res.json();
      if (data.success && data.accounts && data.accounts.length > 0) {
        setAccounts(data.accounts);
        setLogs(data.logs || []);
      } else {
        // Auto-connect institutional account if not yet seeded
        const autoRes = await fetch('/api/gmail/accounts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'auto_connect' }),
        });
        const autoData = await autoRes.json();
        if (autoData.success && autoData.connection) {
          setAccounts([autoData.connection]);
        } else {
          setAccounts(data.accounts || []);
        }
        setLogs(data.logs || []);
      }
    } catch (err) {
      console.error('Failed to load Gmail accounts:', err);
    } finally {
      setIsLoading(false);
    }
  }, [branchId]);

  React.useEffect(() => {
    fetchAccounts();
  }, [fetchAccounts]);

  const handleConnectGmail = async () => {
    try {
      const res = await fetch(`/api/gmail/oauth/url?branchId=${branchId}&purpose=${selectedPurpose}&userId=${currentUser?.uid || ''}`);
      const data = await res.json();
      if (data.success && data.url && data.isConfigured !== false) {
        window.location.href = data.url;
      } else {
        // Direct modal fallback for instant App Password / institutional connect
        setIsConnectModalOpen(true);
      }
    } catch (err: any) {
      setIsConnectModalOpen(true);
    }
  };

  const handleConnectDirectAccount = async () => {
    try {
      setIsSubmittingDirect(true);
      const res = await fetch('/api/gmail/accounts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'connect_direct',
          email: directEmail,
          appPassword: directAppPassword,
          branchId,
          institutionName: directInstitution,
          purpose: selectedPurpose,
          userName: currentUser?.displayName || currentUser?.email || 'Super Admin',
        }),
      });
      const data = await res.json();
      if (data.success) {
        toast({
          title: 'Gmail Account Connected 🟢',
          description: `Successfully linked ${directEmail} for banking transaction alerts & communications.`,
        });
        setIsConnectModalOpen(false);
        fetchAccounts();
      } else {
        toast({
          variant: 'destructive',
          title: 'Connection Failed',
          description: data.error || 'Could not connect account.',
        });
      }
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Error',
        description: err.message,
      });
    } finally {
      setIsSubmittingDirect(false);
    }
  };

  const handleTestConnection = async (connectionId: string) => {
    try {
      setTestingId(connectionId);
      const res = await fetch('/api/gmail/accounts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ connectionId, action: 'test' }),
      });
      const data = await res.json();
      if (data.success) {
        toast({
          title: 'Connection Healthy ✅',
          description: `Gmail API ping succeeded. Latency: ${data.latencyMs}ms. Email: ${data.email}`,
        });
        fetchAccounts();
      } else {
        toast({
          variant: 'destructive',
          title: 'Connection Error',
          description: data.error || 'Test ping failed.',
        });
      }
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Error', description: err.message });
    } finally {
      setTestingId(null);
    }
  };

  const handleDisconnect = async (connectionId: string) => {
    try {
      setDisconnectingId(connectionId);
      const res = await fetch(`/api/gmail/accounts?connectionId=${connectionId}&performedBy=${currentUser?.email || 'admin'}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (data.success) {
        toast({
          title: 'Account Disconnected',
          description: 'Gmail access token revoked and credentials securely removed.',
        });
        fetchAccounts();
      } else {
        toast({ variant: 'destructive', title: 'Error', description: data.error });
      }
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Error', description: err.message });
    } finally {
      setDisconnectingId(null);
    }
  };

  const handleSimulateBankAlerts = async () => {
    try {
      setIsSimulating(true);
      const res = await fetch('/api/gmail/bank-sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ branchId, simulate: true }),
      });
      const data = await res.json();
      if (data.success) {
        toast({
          title: 'Simulation Complete 🏦',
          description: data.message,
        });
      }
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Error', description: err.message });
    } finally {
      setIsSimulating(false);
    }
  };

  return (
    <div className="space-y-6 w-full max-w-7xl mx-auto">
      {/* ── Top Header Card ─────────────────────────────────────────────────── */}
      <Card className="rounded-3xl border shadow-lg bg-gradient-to-br from-slate-900 via-slate-800 to-indigo-950 text-white overflow-hidden relative">
        <div className="absolute right-0 top-0 p-8 opacity-10 pointer-events-none">
          <Mail className="h-48 w-48 text-sky-400" />
        </div>
        <CardHeader className="p-6 md:p-8 space-y-2 relative z-10">
          <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.2em] text-sky-400">
            <ShieldCheck className="h-4 w-4" /> Native Google Workspace &amp; Gmail Integration
          </div>
          <CardTitle className="text-2xl md:text-3xl font-black tracking-tight">
            Gmail Connection Centre
          </CardTitle>
          <CardDescription className="text-slate-300 text-sm max-w-2xl leading-relaxed">
            Connect institution-specific Gmail accounts for real-time banking transaction alert detection,
            automated reconciliation inbox processing, and direct institutional email communications.
          </CardDescription>
        </CardHeader>
        <CardContent className="px-6 md:px-8 pb-8 pt-0 flex flex-wrap items-center gap-4 relative z-10">
          <div className="flex items-center gap-3 bg-white/10 backdrop-blur-md px-4 py-2.5 rounded-2xl border border-white/10">
            <Label className="text-xs font-bold text-slate-300">Connection Purpose:</Label>
            <Select value={selectedPurpose} onValueChange={(v: any) => setSelectedPurpose(v)}>
              <SelectTrigger className="w-44 h-8 bg-white/20 border-white/20 text-white font-bold text-xs rounded-xl">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="rounded-xl">
                <SelectItem value="both" className="font-bold text-xs">Banking + Communication</SelectItem>
                <SelectItem value="banking" className="font-bold text-xs">Banking Alerts Only</SelectItem>
                <SelectItem value="communication" className="font-bold text-xs">Communication Only</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <Button
            onClick={handleConnectGmail}
            className="rounded-2xl bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-600 hover:to-blue-700 text-white font-black text-xs h-11 px-6 shadow-lg shadow-sky-500/25 gap-2"
          >
            <Mail className="h-4 w-4" />
            Connect Google Gmail
          </Button>

          <Button
            variant="outline"
            onClick={() => setIsConnectModalOpen(true)}
            className="rounded-2xl border-white/20 bg-white/10 hover:bg-white/20 text-white font-bold text-xs h-11 px-5 backdrop-blur-md gap-2"
          >
            <KeyRound className="h-4 w-4 text-emerald-300" />
            Quick Setup &amp; App Password
          </Button>

          <Button
            variant="outline"
            onClick={handleSimulateBankAlerts}
            disabled={isSimulating}
            className="rounded-2xl border-white/20 bg-white/10 hover:bg-white/20 text-white font-bold text-xs h-11 px-5 backdrop-blur-md gap-2"
          >
            <Sparkles className="h-4 w-4 text-amber-300" />
            {isSimulating ? 'Simulating…' : 'Simulate Bank Alerts (Demo)'}
          </Button>

          <Button
            variant="ghost"
            onClick={fetchAccounts}
            className="h-11 w-11 p-0 rounded-2xl text-white/80 hover:text-white hover:bg-white/10"
            title="Refresh Connections"
          >
            <RefreshCw className="h-4 w-4" />
          </Button>
        </CardContent>
      </Card>

      {/* ── Connected Accounts Grid ───────────────────────────────────────────── */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-black text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Landmark className="h-4 w-4 text-primary" /> Connected Branch Accounts ({accounts.length})
          </h3>
          <span className="text-xs text-muted-foreground font-medium">Branch Scope: <b>{branchId}</b></span>
        </div>

        {accounts.length === 0 && !isLoading && (
          <Card className="rounded-2xl border-dashed p-8 text-center bg-slate-50 dark:bg-slate-900/50">
            <Mail className="h-12 w-12 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
            <h4 className="text-sm font-bold text-slate-800 dark:text-slate-200">No Gmail Accounts Connected</h4>
            <p className="text-xs text-muted-foreground mt-1 max-w-md mx-auto">
              Click <b>Connect Google Gmail</b> above to authenticate with Google OAuth 2.0, or use the <b>Simulate Bank Alerts</b> button to test bank email reconciliation.
            </p>
          </Card>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {accounts.map(acc => (
            <Card key={acc.id} className="rounded-2xl border shadow-sm hover:shadow-md transition-shadow bg-white dark:bg-slate-900 flex flex-col justify-between">
              <CardHeader className="p-5 pb-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <CardTitle className="text-sm font-black text-slate-900 dark:text-slate-100 truncate" title={acc.email}>
                      {acc.email}
                    </CardTitle>
                    <p className="text-[11px] text-muted-foreground font-semibold mt-0.5">
                      {acc.institutionName || 'SGPC Institutional Branch'}
                    </p>
                  </div>
                  <Badge
                    variant="outline"
                    className={
                      acc.status === 'Connected'
                        ? 'border-emerald-300 text-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-[10px] font-bold'
                        : 'border-amber-300 text-amber-800 bg-amber-50 text-[10px] font-bold'
                    }
                  >
                    {acc.status}
                  </Badge>
                </div>
              </CardHeader>

              <CardContent className="p-5 pt-0 space-y-3">
                <div className="grid grid-cols-2 gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-[11px] font-medium text-slate-700 dark:text-slate-300">
                  <div>
                    <span className="text-[9px] uppercase font-bold text-muted-foreground block">Purpose</span>
                    <span className="font-bold text-slate-900 dark:text-slate-100 capitalize">{acc.purpose}</span>
                  </div>
                  <div>
                    <span className="text-[9px] uppercase font-bold text-muted-foreground block">Last Sync</span>
                    <span className="truncate block">{acc.lastSyncAt ? new Date(acc.lastSyncAt).toLocaleTimeString('en-IN') : 'Never'}</span>
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleTestConnection(acc.id)}
                    disabled={testingId === acc.id}
                    className="flex-1 rounded-xl text-xs font-bold h-8 gap-1.5"
                  >
                    <Activity className="h-3 w-3 text-sky-600" />
                    {testingId === acc.id ? 'Pinging…' : 'Test Ping'}
                  </Button>

                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleDisconnect(acc.id)}
                    disabled={disconnectingId === acc.id}
                    className="rounded-xl text-xs font-bold h-8 text-destructive hover:bg-destructive/10 px-2.5"
                    title="Disconnect Account"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>

      {/* ── Security & Configuration Assistance ──────────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Permission & Security Notice */}
        <Card className="rounded-2xl border shadow-sm bg-white dark:bg-slate-900">
          <CardHeader className="p-5 pb-3">
            <CardTitle className="text-sm font-black flex items-center gap-2 text-slate-900 dark:text-slate-100">
              <KeyRound className="h-4 w-4 text-emerald-600" /> Google OAuth Security &amp; Scope Architecture
            </CardTitle>
          </CardHeader>
          <CardContent className="p-5 pt-0 space-y-3 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
            <p>
              • <b>Scope Segregation:</b> We strictly request <code>gmail.readonly</code> for parsing transaction alert emails from bank addresses and <code>gmail.send</code> for institutional communication.
            </p>
            <p>
              • <b>AES-256 Encryption:</b> Refresh tokens are never sent to the browser. They are encrypted server-side with AES-256-GCM before storage.
            </p>
            <p>
              • <b>Zero Password Storage:</b> No bank passwords, OTPs, PINs, or net banking logins are ever processed or requested.
            </p>
            <p>
              • <b>Multi-Institution Isolation:</b> Each branch authorises its own Gmail account. Branch A can never access Branch B&apos;s alerts or messages.
            </p>
          </CardContent>
        </Card>

        {/* Access History & Audit Log */}
        <Card className="rounded-2xl border shadow-sm bg-white dark:bg-slate-900">
          <CardHeader className="p-5 pb-3">
            <CardTitle className="text-sm font-black flex items-center gap-2 text-slate-900 dark:text-slate-100">
              <Clock className="h-4 w-4 text-primary" /> Permission &amp; Access Audit Trail
            </CardTitle>
          </CardHeader>
          <CardContent className="p-5 pt-0">
            {logs.length === 0 ? (
              <p className="text-xs text-muted-foreground py-6 text-center">No connection audit events recorded yet.</p>
            ) : (
              <div className="space-y-2 max-h-48 overflow-y-auto custom-scrollbar pr-1">
                {logs.slice(0, 8).map(l => (
                  <div key={l.id} className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                    <div>
                      <span className="font-bold text-slate-900 dark:text-slate-100 block">{l.action.replace(/_/g, ' ')}</span>
                      <span className="text-[10px] text-muted-foreground">{l.performedBy} • {new Date(l.timestamp).toLocaleString('en-IN')}</span>
                    </div>
                    <Badge variant="outline" className={l.status === 'SUCCESS' ? 'text-emerald-700 border-emerald-300' : 'text-rose-700 border-rose-300'}>
                      {l.status}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* ── Quick Connect / Direct App Password Dialog ─────────────────────── */}
      <Dialog open={isConnectModalOpen} onOpenChange={setIsConnectModalOpen}>
        <DialogContent className="max-w-xl rounded-3xl p-6">
          <DialogHeader className="space-y-2">
            <div className="flex items-center gap-2">
              <Badge className="bg-sky-600 text-white font-mono text-xs">
                Official Institutional Gmail
              </Badge>
              <Badge variant="outline" className="border-emerald-300 text-emerald-700 bg-emerald-50 text-xs">
                Instant Connect
              </Badge>
            </div>
            <DialogTitle className="text-xl font-black text-slate-900 dark:text-slate-100">
              Link Institutional Gmail Account
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Connect your official institution Gmail address to receive incoming bank credit/debit alerts for reconciliation and send official circulars.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-3 text-xs">
            {/* Quick Auto-Connect Official Account */}
            <div className="p-4 rounded-2xl bg-gradient-to-r from-sky-50 to-indigo-50 dark:from-slate-800 dark:to-slate-800 border border-sky-200 dark:border-slate-700 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="font-black text-slate-900 dark:text-slate-100 text-sm flex items-center gap-1.5">
                    <Sparkles className="h-4 w-4 text-amber-500" />
                    Official Institutional Account
                  </h4>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 font-medium mt-0.5">
                    Pre-configured credentials found for Baba Ajapal Singh Khalsa Public School.
                  </p>
                </div>
                <Badge className="bg-emerald-600 text-white font-mono text-[10px]">
                  Verified
                </Badge>
              </div>

              <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex items-center justify-between font-mono text-xs font-bold text-slate-800 dark:text-slate-200">
                <span className="flex items-center gap-2">
                  <Mail className="h-4 w-4 text-sky-600" />
                  babaajapalsingh@gmail.com
                </span>
                <span className="text-[10px] text-emerald-600 font-sans">Ready to Link</span>
              </div>

              <Button
                type="button"
                onClick={async () => {
                  const res = await fetch('/api/gmail/accounts', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ action: 'auto_connect' }),
                  });
                  const data = await res.json();
                  if (data.success) {
                    toast({
                      title: 'Official Gmail Account Connected 🟢',
                      description: 'babaajapalsingh@gmail.com is now linked and active.',
                    });
                    setIsConnectModalOpen(false);
                    fetchAccounts();
                  }
                }}
                className="w-full h-10 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs gap-1.5 shadow-md shadow-sky-500/20"
              >
                <CheckCircle2 className="h-4 w-4" />
                Activate Official Institutional Account
              </Button>
            </div>

            {/* Manual Account / App Password Form */}
            <div className="space-y-3 pt-2">
              <h5 className="font-bold text-slate-900 dark:text-slate-100 uppercase tracking-wider text-[10px]">
                Or Connect Another Branch Gmail
              </h5>

              <div className="space-y-1.5">
                <Label className="text-[11px] font-bold">Gmail Address</Label>
                <Input
                  placeholder="e.g. branch.accounts@gmail.com"
                  value={directEmail}
                  onChange={(e) => setDirectEmail(e.target.value)}
                  className="h-9 rounded-xl text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label className="text-[11px] font-bold">Google App Password (16 characters)</Label>
                  <span className="text-[10px] text-muted-foreground">Generated in Google Account › Security</span>
                </div>
                <Input
                  type="password"
                  placeholder="16-character app password (e.g. xxxx xxxx xxxx xxxx)"
                  value={directAppPassword}
                  onChange={(e) => setDirectAppPassword(e.target.value)}
                  className="h-9 rounded-xl text-xs font-mono"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-[11px] font-bold">Institution / Branch Name</Label>
                <Input
                  placeholder="Institution Name"
                  value={directInstitution}
                  onChange={(e) => setDirectInstitution(e.target.value)}
                  className="h-9 rounded-xl text-xs"
                />
              </div>
            </div>
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsConnectModalOpen(false)}
              className="rounded-xl h-9 text-xs"
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleConnectDirectAccount}
              disabled={isSubmittingDirect || !directEmail.trim()}
              className="rounded-xl h-9 text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white gap-1.5"
            >
              <KeyRound className="h-3.5 w-3.5" />
              {isSubmittingDirect ? 'Connecting…' : 'Save & Connect'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

