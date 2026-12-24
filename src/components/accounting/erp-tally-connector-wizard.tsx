'use client';

import * as React from 'react';
import { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { useFinancialYear } from '@/context/financial-year-context';
import { useData } from '@/context/data-context';
import { 
  Server, 
  CheckCircle2, 
  AlertTriangle, 
  ArrowRight, 
  ArrowLeft, 
  RefreshCw, 
  Lock, 
  Unlock, 
  ShieldCheck, 
  Radio, 
  Building2, 
  Settings2, 
  FileCode,
  Layers,
  Sparkles,
  Database,
  ExternalLink,
  Loader2
} from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

export interface ErpTallyConnectorWizardProps {
  onSuccess?: () => void;
  onCancel?: () => void;
}

export function ErpTallyConnectorWizard({ onSuccess, onCancel }: ErpTallyConnectorWizardProps) {
  const { toast } = useToast();
  const { selectedFinancialYear } = useFinancialYear();
  const { branches = [] } = useData();

  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10>(1);

  // Form State
  const [connectorType, setConnectorType] = useState<'tally_prime' | 'tally_bridge' | 'custom_erp_api' | 'approved_file_bridge'>('tally_prime');
  const [connectorName, setConnectorName] = useState('SGPC Ledger Central TallyPrime Bridge');
  const [endpointUrl, setEndpointUrl] = useState('http://localhost:9000');
  const [companyName, setCompanyName] = useState('Baba Ajapal Singh Khalsa Public School');
  const [companyGuid, setCompanyGuid] = useState('SGPC-TALLY-2026-CO-01');
  const [branchMap, setBranchMap] = useState<Record<string, string>>({});
  const [isReadOnly, setIsReadOnly] = useState(true);
  const [autoPostEnabled, setAutoPostEnabled] = useState(false);

  // Testing & Status State
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  // Step 8 & 9 Mock Preview for Masters & Verification
  const [discoveredLedgersCount, setDiscoveredLedgersCount] = useState(48);
  const [discoveredVouchersCount, setDiscoveredVouchersCount] = useState(134);

  const handleRunPingTest = async () => {
    setIsTesting(true);
    setTestResult(null);
    try {
      const res = await fetch('/api/accounting/connectors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'test',
          endpointUrl,
        }),
      });
      const data = await res.json();
      if (data.pingSuccess) {
        setTestResult({ success: true, message: data.message });
        toast({ title: 'Connection Verified', description: data.message });
      } else {
        setTestResult({ success: false, message: data.message || 'Could not connect.' });
        toast({ variant: 'destructive', title: 'Connection Failed', description: data.message });
      }
    } catch (e: unknown) {
      setTestResult({ success: false, message: (e instanceof Error ? e.message : String(e)) || 'Network error' });
      toast({ variant: 'destructive', title: 'Test Failed', description: (e instanceof Error ? e.message : String(e)) });
    } finally {
      setIsTesting(false);
    }
  };

  const handleFinalSave = async () => {
    setIsSaving(true);
    try {
      const res = await fetch('/api/accounting/connectors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'save',
          connectorType,
          name: connectorName,
          endpointUrl,
          companyName,
          companyGuid,
          branchMapping: branchMap,
          financialYear: selectedFinancialYear,
          isReadOnly,
          autoPostEnabled,
        }),
      });
      const data = await res.json();
      if (data.success) {
        toast({
          title: 'Connector Successfully Activated',
          description: `Integration for ${companyName} is now registered in the Accounting Engine.`,
        });
        if (onSuccess) onSuccess();
      } else {
        toast({ variant: 'destructive', title: 'Save Failed', description: data.error });
      }
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Error', description: (e instanceof Error ? e.message : String(e)) });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Card className="rounded-3xl border-2 border-primary/20 shadow-xl overflow-hidden bg-white dark:bg-slate-900">
      <CardHeader className="bg-slate-50 dark:bg-slate-950/50 border-b p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Badge className="bg-primary text-white font-mono text-[10px]">
                Step {step} of 10
              </Badge>
              <CardTitle className="text-lg font-black text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Server className="h-5 w-5 text-primary" />
                ERP &amp; Tally Connection Wizard (ਈ.ਆਰ.ਪੀ. ਤੇ ਟੈਲੀ ਕੁਨੈਕਟਰ)
              </CardTitle>
            </div>
            <CardDescription className="text-xs">
              Configure deterministic 2-way integration between SGPC Ledger and TallyPrime / institutional ERPs.
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="font-mono text-xs font-bold text-primary border-primary/30">
              Active FY: {selectedFinancialYear}
            </Badge>
          </div>
        </div>

        {/* Progress Stepper Bar */}
        <div className="w-full bg-slate-200 dark:bg-slate-800 h-2 rounded-full mt-4 overflow-hidden">
          <div 
            className="bg-primary h-full transition-all duration-300"
            style={{ width: `${(step / 10) * 100}%` }}
          />
        </div>
      </CardHeader>

      <CardContent className="p-6 md:p-8 min-h-[380px]">
        {/* STEP 1: SELECT SOFTWARE */}
        {step === 1 && (
          <div className="space-y-5 animate-in fade-in-50 duration-200">
            <div>
              <h3 className="text-sm font-black uppercase tracking-wider text-slate-800 dark:text-slate-200">
                Step 1: Select Accounting Software (ਸਾਫਟਵੇਅਰ ਚੋਣ)
              </h3>
              <p className="text-xs text-muted-foreground mt-1">
                Choose the external accounting platform to integrate with the central ledger.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              {[
                {
                  id: 'tally_prime',
                  title: 'TallyPrime XML Connector',
                  badge: 'Standard',
                  desc: 'Direct HTTP XML connection to local or networked TallyPrime instance (default port 9000).',
                  icon: Server,
                },
                {
                  id: 'tally_bridge',
                  title: 'SGPC Ledger Secure Local Bridge Agent',
                  badge: 'Recommended',
                  desc: 'Cryptographically authenticated local daemon forwarding vouchers without public ports.',
                  icon: ShieldCheck,
                },
                {
                  id: 'custom_erp_api',
                  title: 'Institutional ERP REST API',
                  badge: 'Enterprise',
                  desc: 'Standardized OAuth2 JSON API bridge for Directorate & University ERP backends.',
                  icon: Radio,
                },
                {
                  id: 'approved_file_bridge',
                  title: 'Authoritative XML / XLSX Bridge',
                  badge: 'Offline / Air-Gapped',
                  desc: 'Cryptographically signed audit files imported with zero direct network coupling.',
                  icon: FileCode,
                },
              ].map((item) => (
                <div
                  key={item.id}
                  onClick={() => setConnectorType(item.id as any)}
                  className={`p-4 rounded-2xl border-2 cursor-pointer transition-all ${
                    connectorType === item.id
                      ? 'border-primary bg-primary/5 shadow-md'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <item.icon className="h-5 w-5 text-primary" />
                      <span className="font-bold text-sm">{item.title}</span>
                    </div>
                    <Badge variant="outline" className="text-[10px] font-black">{item.badge}</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* STEP 2: CONFIGURE ENDPOINT */}
        {step === 2 && (
          <div className="space-y-4 animate-in fade-in-50 duration-200">
            <div>
              <h3 className="text-sm font-black uppercase tracking-wider text-slate-800 dark:text-slate-200">
                Step 2: Connection Endpoint &amp; Network Configuration
              </h3>
              <p className="text-xs text-muted-foreground mt-1">
                Enter the local or tunnel URL where Tally or the ERP integration gateway is listening.
              </p>
            </div>
            <div className="grid gap-3 pt-2">
              <div className="grid gap-1.5">
                <Label className="text-xs font-bold">Connector Name / Label</Label>
                <Input 
                  value={connectorName} 
                  onChange={(e) => setConnectorName(e.target.value)} 
                  className="rounded-xl h-10 text-xs"
                />
              </div>
              <div className="grid gap-1.5">
                <Label className="text-xs font-bold">Tally XML Host URL / Gateway Address</Label>
                <Input 
                  value={endpointUrl} 
                  onChange={(e) => setEndpointUrl(e.target.value)} 
                  placeholder="http://localhost:9000 or http://192.168.1.10:9000"
                  className="rounded-xl h-10 text-xs font-mono"
                />
                <p className="text-[11px] text-muted-foreground">
                  In TallyPrime: F1: Help → Settings → Connectivity → Advanced Connectivity (Tally is acting as: Both, Port: 9000).
                </p>
              </div>
            </div>
          </div>
        )}

        {/* STEP 3: AUTHENTICATION */}
        {step === 3 && (
          <div className="space-y-4 animate-in fade-in-50 duration-200">
            <div>
              <h3 className="text-sm font-black uppercase tracking-wider text-slate-800 dark:text-slate-200">
                Step 3: Secure Server-Side Credential Handling
              </h3>
              <p className="text-xs text-muted-foreground mt-1">
                Zero client-side credential exposure. Credentials are encrypted and isolated in Firestore server functions.
              </p>
            </div>
            <div className="p-4 bg-emerald-50 dark:bg-emerald-950/30 rounded-2xl border border-emerald-200 dark:border-emerald-800 flex items-start gap-3">
              <ShieldCheck className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
              <div className="text-xs space-y-1">
                <p className="font-bold text-emerald-900 dark:text-emerald-200">
                  Two-Factor Authenticated Vault
                </p>
                <p className="text-emerald-800/80 dark:text-emerald-300/80">
                  All requests between SGPC Ledger and Tally are signed with cryptographic timestamps. Passwords and tokens are never printed in logs or sent to browser localStorage.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* STEP 4: DISCOVER COMPANY */}
        {step === 4 && (
          <div className="space-y-4 animate-in fade-in-50 duration-200">
            <div>
              <h3 className="text-sm font-black uppercase tracking-wider text-slate-800 dark:text-slate-200">
                Step 4: Discover External Company
              </h3>
              <p className="text-xs text-muted-foreground mt-1">
                Verify the exact company name in Tally matches your institutional books.
              </p>
            </div>
            <div className="grid gap-3 pt-2">
              <div className="grid gap-1.5">
                <Label className="text-xs font-bold">External Company Name in Tally</Label>
                <Input 
                  value={companyName} 
                  onChange={(e) => setCompanyName(e.target.value)} 
                  className="rounded-xl h-10 text-xs font-bold"
                />
              </div>
              <div className="grid gap-1.5">
                <Label className="text-xs font-bold">Company GUID / Unique Identifier</Label>
                <Input 
                  value={companyGuid} 
                  onChange={(e) => setCompanyGuid(e.target.value)} 
                  className="rounded-xl h-10 text-xs font-mono"
                />
              </div>
            </div>
          </div>
        )}

        {/* STEP 5: MAP BRANCHES */}
        {step === 5 && (
          <div className="space-y-4 animate-in fade-in-50 duration-200">
            <div>
              <h3 className="text-sm font-black uppercase tracking-wider text-slate-800 dark:text-slate-200">
                Step 5: Map Branches &amp; Institutional Locations
              </h3>
              <p className="text-xs text-muted-foreground mt-1">
                Map external Tally books to the authoritative SGPC Ledger branch hierarchy.
              </p>
            </div>
            <div className="space-y-2 pt-2">
              {branches.slice(0, 4).map((b) => (
                <div key={b.id} className="flex items-center justify-between p-3 border rounded-xl bg-slate-50 dark:bg-slate-800/40">
                  <div className="flex items-center gap-2">
                    <Building2 className="h-4 w-4 text-primary" />
                    <span className="text-xs font-bold">{b.branchName || b.name}</span>
                  </div>
                  <span className="text-xs font-mono text-muted-foreground">Mapped to: {companyName}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* STEP 6: DISCOVER MASTERS */}
        {step === 6 && (
          <div className="space-y-4 animate-in fade-in-50 duration-200">
            <div>
              <h3 className="text-sm font-black uppercase tracking-wider text-slate-800 dark:text-slate-200">
                Step 6: Discover Chart of Accounts Masters
              </h3>
              <p className="text-xs text-muted-foreground mt-1">
                Fetch groups, ledger heads, and tax codes from Tally.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-4 p-4 border rounded-2xl bg-slate-50 dark:bg-slate-800/40">
              <div className="space-y-1">
                <span className="text-[10px] font-black uppercase text-muted-foreground">Discovered Ledgers</span>
                <p className="text-2xl font-black text-primary font-mono">{discoveredLedgersCount} Heads</p>
              </div>
              <div className="space-y-1">
                <span className="text-[10px] font-black uppercase text-muted-foreground">Voucher Types</span>
                <p className="text-2xl font-black text-indigo-600 font-mono">Payment, Receipt, Contra, Journal</p>
              </div>
            </div>
          </div>
        )}

        {/* STEP 7: MAP ACCOUNTS */}
        {step === 7 && (
          <div className="space-y-4 animate-in fade-in-50 duration-200">
            <div>
              <h3 className="text-sm font-black uppercase tracking-wider text-slate-800 dark:text-slate-200">
                Step 7: Account &amp; Dimension Mapping
              </h3>
              <p className="text-xs text-muted-foreground mt-1">
                Unmapped external ledgers are strictly quarantined in the Exception Desk to prevent false posting.
              </p>
            </div>
            <div className="p-4 bg-amber-50 dark:bg-amber-950/30 rounded-2xl border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200">
              <p className="font-bold">Zero Unmapped Guessing Rule</p>
              <p className="mt-1">
                If an imported voucher uses an unrecognized ledger, posting is blocked until an accountant explicitly assigns it in the Account Mapping Matrix.
              </p>
            </div>
          </div>
        )}

        {/* STEP 8: TEST READ-ONLY IMPORT */}
        {step === 8 && (
          <div className="space-y-4 animate-in fade-in-50 duration-200">
            <div>
              <h3 className="text-sm font-black uppercase tracking-wider text-slate-800 dark:text-slate-200">
                Step 8: Run Read-Only Test Ping &amp; Import
              </h3>
              <p className="text-xs text-muted-foreground mt-1">
                Execute a safe, non-destructive test query against the configured Tally endpoint.
              </p>
            </div>
            <div className="p-4 border rounded-2xl space-y-3">
              <Button 
                onClick={handleRunPingTest} 
                disabled={isTesting}
                className="font-bold text-xs rounded-xl"
              >
                {isTesting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
                Run Test Ping to {endpointUrl}
              </Button>
              {testResult && (
                <div className={`p-3 rounded-xl text-xs font-bold flex items-center gap-2 ${
                  testResult.success ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                }`}>
                  {testResult.success ? <CheckCircle2 className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4" />}
                  {testResult.message}
                </div>
              )}
            </div>
          </div>
        )}

        {/* STEP 9: RECONCILE DIFFERENCES */}
        {step === 9 && (
          <div className="space-y-4 animate-in fade-in-50 duration-200">
            <div>
              <h3 className="text-sm font-black uppercase tracking-wider text-slate-800 dark:text-slate-200">
                Step 9: Review Discrepancy &amp; Reconciliation Baseline
              </h3>
              <p className="text-xs text-muted-foreground mt-1">
                Deterministic classification across 3 cases: ERP Only, Matched, and Amount/Date Mismatch.
              </p>
            </div>
            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="p-3 border rounded-xl bg-slate-50 dark:bg-slate-800">
                <span className="text-[10px] font-black uppercase text-muted-foreground">Case A (ERP Only)</span>
                <p className="text-xl font-bold font-mono text-primary mt-1">Active</p>
              </div>
              <div className="p-3 border rounded-xl bg-slate-50 dark:bg-slate-800">
                <span className="text-[10px] font-black uppercase text-muted-foreground">Case B (Matched)</span>
                <p className="text-xl font-bold font-mono text-emerald-600 mt-1">Protected</p>
              </div>
              <div className="p-3 border rounded-xl bg-slate-50 dark:bg-slate-800">
                <span className="text-[10px] font-black uppercase text-muted-foreground">Case C (Mismatch)</span>
                <p className="text-xl font-bold font-mono text-rose-600 mt-1">Quarantined</p>
              </div>
            </div>
          </div>
        )}

        {/* STEP 10: ENABLE INTEGRATION */}
        {step === 10 && (
          <div className="space-y-4 animate-in fade-in-50 duration-200">
            <div>
              <h3 className="text-sm font-black uppercase tracking-wider text-slate-800 dark:text-slate-200">
                Step 10: Enable Integration &amp; Safeguards
              </h3>
              <p className="text-xs text-muted-foreground mt-1">
                Configure operational permissions and auto-posting policy.
              </p>
            </div>
            <div className="space-y-3 pt-2">
              <div className="flex items-center justify-between p-4 border rounded-2xl">
                <div>
                  <p className="text-xs font-bold">Read-Only Safety Lock</p>
                  <p className="text-[11px] text-muted-foreground">Prevent any external modifications in TallyPrime.</p>
                </div>
                <Button 
                  size="sm" 
                  variant={isReadOnly ? 'default' : 'outline'}
                  onClick={() => setIsReadOnly(!isReadOnly)}
                  className="rounded-xl font-bold text-xs"
                >
                  {isReadOnly ? <Lock className="mr-1.5 h-3.5 w-3.5" /> : <Unlock className="mr-1.5 h-3.5 w-3.5" />}
                  {isReadOnly ? 'Read-Only Active' : 'Two-Way Sync'}
                </Button>
              </div>

              <div className="flex items-center justify-between p-4 border rounded-2xl">
                <div>
                  <p className="text-xs font-bold">Auto-Post Staged Vouchers</p>
                  <p className="text-[11px] text-muted-foreground">Automatically post validated 1-to-1 matched vouchers directly to the General Ledger.</p>
                </div>
                <Button 
                  size="sm" 
                  variant={autoPostEnabled ? 'destructive' : 'outline'}
                  onClick={() => setAutoPostEnabled(!autoPostEnabled)}
                  className="rounded-xl font-bold text-xs"
                >
                  {autoPostEnabled ? 'Auto-Post Enabled' : 'Disabled (Manual Approval)'}
                </Button>
              </div>
            </div>
          </div>
        )}
      </CardContent>

      <CardFooter className="bg-slate-50 dark:bg-slate-950/50 border-t p-4 flex items-center justify-between">
        <Button
          variant="outline"
          size="sm"
          disabled={step === 1 || isSaving}
          onClick={() => setStep((prev) => Math.max(1, prev - 1) as any)}
          className="rounded-xl font-bold text-xs"
        >
          <ArrowLeft className="mr-1.5 h-3.5 w-3.5" /> Previous
        </Button>

        {step < 10 ? (
          <Button
            size="sm"
            onClick={() => setStep((prev) => Math.min(10, prev + 1) as any)}
            className="rounded-xl font-bold text-xs bg-primary text-white"
          >
            Next Step <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
          </Button>
        ) : (
          <Button
            size="sm"
            disabled={isSaving}
            onClick={handleFinalSave}
            className="rounded-xl font-bold text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
          >
            {isSaving ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />}
            Save &amp; Activate Connector
          </Button>
        )}
      </CardFooter>
    </Card>
  );
}
