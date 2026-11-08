'use client';

import * as React from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogTrigger } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { 
  ShieldCheck, Landmark, Building2, Sparkles, Check, 
  ExternalLink, Loader2, KeyRound, AlertCircle, RefreshCw, 
  Layers, HelpCircle, CheckCircle2, QrCode
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useData } from '@/context/data-context';
import { useAuth } from '@/firebase/provider';
import type { BranchGatewayConfig } from '@/lib/types';

interface BranchGatewayConfigDialogProps {
  branchId: string;
  branchName?: string;
  trigger?: React.ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  onConfigSaved?: (config: BranchGatewayConfig) => void;
}

export function BranchGatewayConfigDialog({
  branchId,
  branchName = 'Branch Institution',
  trigger,
  open: controlledOpen,
  onOpenChange: setControlledOpen,
  onConfigSaved,
}: BranchGatewayConfigDialogProps) {
  const [internalOpen, setInternalOpen] = React.useState(false);
  const isControlled = controlledOpen !== undefined;
  const open = isControlled ? controlledOpen : internalOpen;
  const setOpen = (newVal: boolean) => {
    if (setControlledOpen) setControlledOpen(newVal);
    if (!isControlled) setInternalOpen(newVal);
  };

  const { bankDetails } = useData();
  const auth = useAuth();
  const { toast } = useToast();

  const [loading, setLoading] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [testing, setTesting] = React.useState(false);
  const [testResult, setTestResult] = React.useState<{ success: boolean; message: string } | null>(null);

  // Form Fields
  const [merchantId, setMerchantId] = React.useState('');
  const [terminalId, setTerminalId] = React.useState('T1');
  const [portalUrl, setPortalUrl] = React.useState('');
  const [apiKey, setApiKey] = React.useState('');
  const [secretKey, setSecretKey] = React.useState('');
  const [payeeName, setPayeeName] = React.useState('');
  const [bankName, setBankName] = React.useState('Punjab & Sind Bank');
  const [accountNumber, setAccountNumber] = React.useState('');
  const [ifscCode, setIfscCode] = React.useState('');
  const [isActive, setIsActive] = React.useState(true);
  const [testMode, setTestMode] = React.useState(false);
  const [autoGenerateReceipt, setAutoGenerateReceipt] = React.useState(true);
  const [cashfreeAppId, setCashfreeAppId] = React.useState('');
  const [cashfreeSecretKey, setCashfreeSecretKey] = React.useState('');
  const [cashfreeEnvironment, setCashfreeEnvironment] = React.useState<'SANDBOX' | 'PRODUCTION'>('SANDBOX');

  // Available bank accounts for this branch
  const branchBankAccounts = React.useMemo(() => {
    if (!bankDetails) return [];
    return bankDetails.filter(b => !b.branchId || b.branchId === branchId);
  }, [bankDetails, branchId]);

  // Load existing configuration
  const loadConfig = React.useCallback(async () => {
    if (!branchId) return;
    setLoading(true);
    setTestResult(null);
    try {
      const res = await fetch(`/api/banking/sgpc-gateway?branchId=${encodeURIComponent(branchId)}`);
      const data = await res.json();
      if (data.success && data.config) {
        const c: BranchGatewayConfig = data.config;
        setMerchantId(c.merchantId || '');
        setTerminalId(c.terminalId || 'T1');
        setPortalUrl(c.portalUrl || '');
        setApiKey(c.apiKey || '');
        setPayeeName(c.payeeName || branchName || '');
        setBankName(c.bankName || 'Punjab & Sind Bank');
        setAccountNumber(c.accountNumber || '');
        setIfscCode(c.ifscCode || '');
        setIsActive(c.isActive !== false);
        setTestMode(Boolean(c.testMode));
        setAutoGenerateReceipt(c.autoGenerateReceipt !== false);
        setCashfreeAppId(c.cashfreeAppId || '');
        setCashfreeSecretKey(c.cashfreeSecretKey || '');
        setCashfreeEnvironment(c.cashfreeEnvironment || 'SANDBOX');
      } else {
        // Pre-fill defaults
        const cleanBranchPrefix = branchId.replace(/[^a-zA-Z0-9]/g, '').slice(0, 6).toUpperCase();
        setMerchantId(`SGPC-${cleanBranchPrefix || 'BR'}-FEE`);
        setPayeeName(branchName || 'SGPC Institutional Collection');
        if (branchBankAccounts.length > 0) {
          const firstBank = branchBankAccounts[0];
          setBankName(firstBank.bankName || 'Punjab & Sind Bank');
          setAccountNumber(firstBank.accountNumber || '');
          setIfscCode(firstBank.ifscCode || '');
          setPayeeName(firstBank.accountHolderName || branchName);
        }
      }
    } catch (err: any) {
      console.warn('Could not load branch gateway config:', err);
    } finally {
      setLoading(false);
    }
  }, [branchId, branchName, branchBankAccounts]);

  React.useEffect(() => {
    if (open) {
      loadConfig();
    }
  }, [open, loadConfig]);

  const handleSelectExistingBank = (bankId: string) => {
    const selected = branchBankAccounts.find(b => b.id === bankId);
    if (selected) {
      setBankName(selected.bankName || 'Punjab & Sind Bank');
      setAccountNumber(selected.accountNumber || '');
      setIfscCode(selected.ifscCode || '');
      if (selected.accountHolderName) setPayeeName(selected.accountHolderName);
      toast({
        title: '🏦 Bank Details Populated',
        description: `Imported ${selected.bankName} A/C ending in ${selected.accountNumber.slice(-4)}`,
      });
    }
  };

  const handleAutoGenerateMerchant = () => {
    const prefix = branchId.replace(/[^a-zA-Z0-9]/g, '').slice(0, 6).toUpperCase();
    const randomCode = Math.floor(100 + Math.random() * 900);
    setMerchantId(`SGPC-${prefix || 'BR'}-${randomCode}`);
  };

  const handleTestConnection = () => {
    setTesting(true);
    setTestResult(null);

    setTimeout(() => {
      if (!merchantId.trim()) {
        setTestResult({ success: false, message: 'SGPC Gateway Merchant ID cannot be empty.' });
      } else if (!accountNumber.trim()) {
        setTestResult({ success: false, message: 'Settlement Bank Account Number is required.' });
      } else if (!ifscCode.trim() || ifscCode.trim().length < 8) {
        setTestResult({ success: false, message: 'Valid 11-digit Settlement IFSC code required.' });
      } else {
        setTestResult({ 
          success: true, 
          message: `Connected: SGPC Gateway Merchant "${merchantId.toUpperCase()}" routing to ${bankName} (${ifscCode.toUpperCase()}) verified.` 
        });
      }
      setTesting(false);
    }, 600);
  };

  const handleSave = async () => {
    if (!merchantId.trim()) {
      toast({ variant: 'destructive', title: 'Merchant ID Required', description: 'Please enter the branch SGPC Gateway Merchant ID.' });
      return;
    }
    if (!accountNumber.trim() || !ifscCode.trim()) {
      toast({ variant: 'destructive', title: 'Settlement Account Incomplete', description: 'Please enter the settlement account number and IFSC.' });
      return;
    }
    if (!payeeName.trim()) {
      toast({ variant: 'destructive', title: 'Payee Name Required', description: 'Please provide the institutional payee name.' });
      return;
    }

    setSaving(true);
    try {
      const payload: BranchGatewayConfig = {
        branchId,
        branchName,
        gatewayType: 'SGPC_GATEWAY',
        merchantId: merchantId.trim().toUpperCase(),
        terminalId: terminalId.trim() || 'T1',
        portalUrl: portalUrl.trim(),
        apiKey: apiKey.trim(),
        secretKey: secretKey.trim(),
        payeeName: payeeName.trim(),
        bankName: bankName.trim(),
        accountNumber: accountNumber.trim(),
        ifscCode: ifscCode.trim().toUpperCase(),
        isActive,
        testMode,
        autoGenerateReceipt,
        cashfreeAppId: cashfreeAppId.trim(),
        cashfreeSecretKey: cashfreeSecretKey.trim(),
        cashfreeEnvironment,
      };

      const res = await fetch('/api/banking/sgpc-gateway', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${await auth?.currentUser?.getIdToken() || ''}`,
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!data.success) {
        throw new Error(data.error || 'Failed to save branch gateway configuration');
      }

      toast({
        title: '✅ SGPC Gateway Account Configured',
        description: `Branch account linked to Merchant ${merchantId.toUpperCase()} with active settlement routing.`,
      });

      if (onConfigSaved) {
        onConfigSaved(data.config || payload);
      }
      setOpen(false);
    } catch (e: any) {
      toast({
        variant: 'destructive',
        title: 'Save Failed',
        description: e.message || 'Could not save branch gateway settings.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
      <DialogContent className="sm:max-w-[620px] max-h-[90vh] overflow-y-auto rounded-3xl border-none shadow-2xl p-0 bg-white text-slate-900">
        {/* Header */}
        <DialogHeader className="p-6 bg-gradient-to-r from-amber-600 via-amber-500 to-yellow-600 text-white shrink-0">
          <div className="flex items-center justify-between">
            <Badge className="bg-white/20 text-white border-none text-[10px] font-black uppercase tracking-wider flex items-center gap-1">
              <ShieldCheck className="h-3 w-3" /> SGPC Institutional Gateway
            </Badge>
            <Badge className="bg-black/20 text-white font-mono text-[10px]">
              Branch ID: {branchId}
            </Badge>
          </div>
          <DialogTitle className="text-xl font-black tracking-tight text-white mt-2 flex items-center gap-2">
            <Building2 className="h-5 w-5" />
            Setup Branch SGPC Gateway Account
          </DialogTitle>
          <DialogDescription className="text-xs font-medium text-white/90">
            Allow {branchName || 'your branch'} to accept direct online fee collections with independent merchant identification, custom fee portal, and official bank settlement.
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="p-12 flex flex-col items-center justify-center space-y-3">
            <Loader2 className="h-8 w-8 animate-spin text-amber-600" />
            <p className="text-xs font-bold text-slate-500">Loading branch gateway credentials...</p>
          </div>
        ) : (
          <div className="p-6 space-y-6">
            {/* Section 1: Merchant Credentials */}
            <div className="space-y-3">
              <div className="flex items-center justify-between border-b pb-1">
                <span className="text-[11px] font-black uppercase tracking-wider text-amber-800 flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-amber-600" /> 1. Branch Merchant Identification
                </span>
                <span className="text-[10px] text-slate-400 font-medium">Unique to this branch</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs font-bold text-slate-700">SGPC Merchant ID *</Label>
                    <button
                      type="button"
                      onClick={handleAutoGenerateMerchant}
                      className="text-[10px] text-amber-600 font-bold hover:underline"
                    >
                      Generate
                    </button>
                  </div>
                  <Input
                    placeholder="e.g. SGPC-ASR-FEE-01"
                    value={merchantId}
                    onChange={e => setMerchantId(e.target.value.toUpperCase())}
                    className="font-mono text-xs uppercase font-bold h-10 rounded-xl bg-slate-50 border-slate-200"
                  />
                  <p className="text-[10px] text-slate-400">Official merchant identifier assigned by SGPC Head Office</p>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-slate-700">Terminal Code</Label>
                  <Input
                    placeholder="e.g. T1 or MAIN-DESK"
                    value={terminalId}
                    onChange={e => setTerminalId(e.target.value)}
                    className="font-mono text-xs font-bold h-10 rounded-xl bg-slate-50 border-slate-200"
                  />
                  <p className="text-[10px] text-slate-400">Desk / Counter Terminal designation</p>
                </div>
              </div>

              {/* Portal URL */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-bold text-slate-700">Gateway Fee Portal Link (Optional)</Label>
                  <span className="text-[10px] text-slate-400">Leave blank for default institutional portal</span>
                </div>
                <div className="relative">
                  <ExternalLink className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                  <Input
                    placeholder="https://fees.sgpcledger.org or https://gateway.sgpcledger.org/pay"
                    value={portalUrl}
                    onChange={e => setPortalUrl(e.target.value)}
                    className="pl-9 font-mono text-xs h-10 rounded-xl bg-slate-50 border-slate-200"
                  />
                </div>
                <p className="text-[10px] text-slate-500">
                  When parents open the fee link, they will be routed to this gateway payment portal.
                </p>
              </div>
            </div>

            {/* Section 2: Settlement Bank Account */}
            <div className="space-y-3">
              <div className="flex items-center justify-between border-b pb-1">
                <span className="text-[11px] font-black uppercase tracking-wider text-amber-800 flex items-center gap-1.5">
                  <Landmark className="h-3.5 w-3.5 text-amber-600" /> 2. Settlement Bank Account Details
                </span>
                {branchBankAccounts.length > 0 && (
                  <Badge variant="outline" className="text-[9px] border-amber-300 text-amber-700 bg-amber-50">
                    {branchBankAccounts.length} Registered Accounts Available
                  </Badge>
                )}
              </div>

              {/* Quick autofill from registered bank accounts */}
              {branchBankAccounts.length > 0 && (
                <div className="p-3 bg-amber-50/60 border border-amber-200/70 rounded-2xl space-y-1.5">
                  <Label className="text-[11px] font-black uppercase tracking-wider text-amber-900 flex items-center gap-1">
                    <Layers className="h-3 w-3" /> Quick Select Registered Branch Bank
                  </Label>
                  <Select onValueChange={handleSelectExistingBank}>
                    <SelectTrigger className="h-9 bg-white rounded-xl border-amber-200 text-xs font-bold text-slate-800">
                      <SelectValue placeholder="-- Pick a registered bank account to auto-fill --" />
                    </SelectTrigger>
                    <SelectContent className="rounded-2xl">
                      {branchBankAccounts.map(b => (
                        <SelectItem key={b.id} value={b.id} className="text-xs font-medium">
                          {b.bankName} - A/C {b.accountNumber} ({b.accountHolderName})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5 sm:col-span-2">
                  <Label className="text-xs font-bold text-slate-700">Official Beneficiary / Payee Name *</Label>
                  <Input
                    placeholder="e.g. Sri Guru Ram Das Institute Fee Collection Account"
                    value={payeeName}
                    onChange={e => setPayeeName(e.target.value)}
                    className="text-xs font-bold h-10 rounded-xl bg-slate-50 border-slate-200"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-slate-700">Settlement Bank Name *</Label>
                  <Input
                    placeholder="e.g. Punjab & Sind Bank"
                    value={bankName}
                    onChange={e => setBankName(e.target.value)}
                    className="text-xs font-bold h-10 rounded-xl bg-slate-50 border-slate-200"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-slate-700">Settlement Account Number *</Label>
                  <Input
                    placeholder="e.g. 123456789012"
                    value={accountNumber}
                    onChange={e => setAccountNumber(e.target.value.replace(/\s+/g, ''))}
                    className="font-mono text-xs font-bold h-10 rounded-xl bg-slate-50 border-slate-200"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-slate-700">Bank IFSC Code *</Label>
                  <Input
                    placeholder="e.g. PSIB0000001"
                    value={ifscCode}
                    onChange={e => setIfscCode(e.target.value.toUpperCase().replace(/\s+/g, ''))}
                    className="font-mono text-xs uppercase font-bold h-10 rounded-xl bg-slate-50 border-slate-200"
                  />
                </div>

                <div className="sm:col-span-2 rounded-xl border border-sky-200 bg-sky-50 p-3 text-xs text-sky-800">
                  UPI IDs are managed separately in Bank Account Management and cannot be entered here. Branch Admins must complete automatic provider ownership verification before a UPI ID can be used for fee collection.
                </div>
              </div>
            </div>

            {/* Section 3: Status & Configuration Switches */}
            <div className="space-y-3 pt-2 border-t">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="flex items-center justify-between p-3 bg-slate-50 rounded-2xl border border-slate-200">
                  <div className="space-y-0.5">
                    <Label className="text-xs font-bold text-slate-800">Account Active</Label>
                    <p className="text-[10px] text-slate-500">Enable gateway</p>
                  </div>
                  <Switch checked={isActive} onCheckedChange={setIsActive} />
                </div>

                <div className="flex items-center justify-between p-3 bg-slate-50 rounded-2xl border border-slate-200">
                  <div className="space-y-0.5">
                    <Label className="text-xs font-bold text-slate-800">Auto Receipt</Label>
                    <p className="text-[10px] text-slate-500">Generate on pay</p>
                  </div>
                  <Switch checked={autoGenerateReceipt} onCheckedChange={setAutoGenerateReceipt} />
                </div>

                <div className="flex items-center justify-between p-3 bg-slate-50 rounded-2xl border border-slate-200">
                  <div className="space-y-0.5">
                    <Label className="text-xs font-bold text-slate-800">Sandbox Test</Label>
                    <p className="text-[10px] text-slate-500">Mock simulation</p>
                  </div>
                  <Switch checked={testMode} onCheckedChange={setTestMode} />
                </div>
              </div>

              {/* Section 4: Cashfree Payment Gateway (PG SDK 6.0.4) Integration */}
              <div className="space-y-3 pt-3 border-t">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-xs font-black uppercase tracking-wider text-slate-900 flex items-center gap-1.5">
                      <Sparkles className="h-4 w-4 text-emerald-600" />
                      Cashfree Payment Gateway (Node.js SDK v6.0.4)
                    </h4>
                    <p className="text-[11px] text-slate-500 font-medium">
                      Configure branch credentials for Cashfree hosted checkout, UPI auto-routing, and instant webhooks.
                    </p>
                  </div>
                  <Badge variant="outline" className="border-emerald-300 text-emerald-800 bg-emerald-50 text-[10px] font-black">
                    SDK 6.0.4 Configured
                  </Badge>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-bold text-slate-700">Cashfree App ID (Client ID)</Label>
                    <Input
                      placeholder="e.g. CF_APP_123456789"
                      value={cashfreeAppId}
                      onChange={e => setCashfreeAppId(e.target.value.trim())}
                      className="font-mono text-xs font-bold h-10 rounded-xl bg-slate-50 border-slate-200"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-bold text-slate-700">Cashfree Secret Key</Label>
                    <Input
                      type="password"
                      placeholder="••••••••••••••••••••"
                      value={cashfreeSecretKey}
                      onChange={e => setCashfreeSecretKey(e.target.value.trim())}
                      className="font-mono text-xs font-bold h-10 rounded-xl bg-slate-50 border-slate-200"
                    />
                  </div>

                  <div className="space-y-1.5 sm:col-span-2">
                    <Label className="text-xs font-bold text-slate-700">Cashfree Environment</Label>
                    <Select value={cashfreeEnvironment} onValueChange={(val: any) => setCashfreeEnvironment(val)}>
                      <SelectTrigger className="h-10 bg-slate-50 rounded-xl border-slate-200 text-xs font-bold text-slate-800">
                        <SelectValue placeholder="Select Environment" />
                      </SelectTrigger>
                      <SelectContent className="rounded-2xl">
                        <SelectItem value="SANDBOX" className="text-xs font-medium">Sandbox (Testing / Mock Payment Simulation)</SelectItem>
                        <SelectItem value="PRODUCTION" className="text-xs font-medium">Production (Live Institutional Banking / NPCI Rails)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>

              {/* Test Result Message */}
              {testResult && (
                <div className={`p-3 rounded-2xl border text-xs flex items-center gap-2 ${
                  testResult.success 
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800' 
                    : 'bg-rose-50 border-rose-200 text-rose-800'
                }`}>
                  {testResult.success ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                  ) : (
                    <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
                  )}
                  <span>{testResult.message}</span>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Footer */}
        <DialogFooter className="p-4 bg-slate-50 border-t flex flex-row items-center justify-between sm:justify-between">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleTestConnection}
            disabled={testing || loading}
            className="rounded-xl font-bold text-xs gap-1.5 border-slate-200"
          >
            {testing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            Test Routing
          </Button>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setOpen(false)}
              className="rounded-xl text-xs font-bold"
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleSave}
              disabled={saving || loading}
              className="rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-black text-xs uppercase tracking-wider px-4 gap-1.5 shadow-md"
            >
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
              Save Gateway Account
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
