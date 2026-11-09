'use client';

import * as React from 'react';
import { useAuth } from '@/firebase/provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { CheckCircle2, Copy, Loader2, ShieldCheck, ExternalLink, Zap } from 'lucide-react';

export function CashfreeGatewaySetup({
  branchId,
  instituteName = 'SGPC Institution'
}: {
  branchId: string;
  instituteName?: string;
}) {
  const auth = useAuth();
  const { toast } = useToast();
  const [appId, setAppId] = React.useState('');
  const [secretKey, setSecretKey] = React.useState('');
  const [apiVersion, setApiVersion] = React.useState('2023-08-01');
  const [testMode, setTestMode] = React.useState(true);
  const [enabled, setEnabled] = React.useState(true);
  const [configured, setConfigured] = React.useState(false);
  const [isSaving, setIsSaving] = React.useState(false);

  React.useEffect(() => {
    if (!branchId) return;
    fetch(`/api/cashfree/config?branchId=${encodeURIComponent(branchId)}`, { cache: 'no-store' })
      .then(res => res.ok ? res.json() : null)
      .then(data => {
        if (!data?.success) return;
        setAppId(data.appId || '');
        setApiVersion(data.apiVersion || '2023-08-01');
        setTestMode(data.testMode !== false);
        setEnabled(data.enabled !== false);
        setConfigured(Boolean(data.configured));
      })
      .catch(() => {});
  }, [branchId]);

  const save = async () => {
    if (!branchId || !appId.trim()) {
      toast({
        title: 'App ID Required',
        description: 'Please enter the Cashfree App ID / Client ID from your Cashfree Merchant Dashboard.',
        variant: 'destructive',
      });
      return;
    }
    setIsSaving(true);
    try {
      const token = await auth?.currentUser?.getIdToken();
      if (!token) throw new Error('Please sign in before saving Cashfree gateway settings.');
      const res = await fetch('/api/cashfree/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          branchId,
          appId: appId.trim(),
          secretKey: secretKey.trim(),
          apiVersion: apiVersion.trim() || '2023-08-01',
          testMode,
          enabled,
          instituteName,
        }),
      });
      const result = await res.json();
      if (!res.ok || !result.success) throw new Error(result.error || 'Failed to save Cashfree settings.');
      setConfigured(true);
      setSecretKey('');
      toast({
        title: '✅ Cashfree Settings Saved',
        description: 'Cashfree credentials stored securely. Production/Sandbox keys are authenticated server-side.',
      });
    } catch (error: any) {
      toast({
        title: 'Save Failed',
        description: error.message || 'Could not save Cashfree credentials.',
        variant: 'destructive',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const webhookUrl = typeof window === 'undefined' ? '/api/cashfree/webhook' : `${window.location.origin}/api/cashfree/webhook`;

  return (
    <div className="space-y-5 rounded-2xl border border-sky-200 bg-gradient-to-br from-white to-sky-50/60 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
            <Zap className="h-5 w-5 text-sky-600" />
            Cashfree Payments Gateway
          </h3>
          <p className="mt-1 text-sm text-slate-600">
            Cashfree PG Payment Orders · Dynamic UPI QR, Net Banking, Cards & Auto-Settlements
          </p>
        </div>
        <Badge className={configured ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-900'}>
          {configured ? 'Credentials Saved' : 'Setup Required'}
        </Badge>
      </div>

      <ol className="grid gap-2 sm:grid-cols-2">
        {[
          'Obtain your App ID and Secret Key from Cashfree Merchant Dashboard (Payment Gateway section).',
          'Use Sandbox mode (TEST) for initial integration verification with mock UPI and cards.',
          'Configure the webhook URL in Cashfree Developers -> Webhooks for payment success notifications.',
          'Switch Sandbox mode OFF to enable live production fee collections directly to the institution bank.',
        ].map((step, index) => (
          <li key={step} className="flex gap-2 rounded-xl border border-sky-100 bg-white/80 p-3 text-xs leading-relaxed text-slate-700">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-sky-100 font-black text-sky-800">
              {index + 1}
            </span>
            {step}
          </li>
        ))}
      </ol>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="cashfree-app-id">Cashfree App ID (Client ID)</Label>
          <Input
            id="cashfree-app-id"
            autoComplete="off"
            value={appId}
            onChange={e => setAppId(e.target.value)}
            placeholder="e.g. 12345678abcdef..."
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="cashfree-secret-key">Cashfree Secret Key</Label>
          <Input
            id="cashfree-secret-key"
            type="password"
            autoComplete="new-password"
            value={secretKey}
            onChange={e => setSecretKey(e.target.value)}
            placeholder={configured ? 'Saved securely · leave blank to retain' : 'Enter Cashfree Secret Key'}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="cashfree-api-version">API Version</Label>
          <Input
            id="cashfree-api-version"
            value={apiVersion}
            onChange={e => setApiVersion(e.target.value)}
            placeholder="2023-08-01"
          />
        </div>
        <div className="flex items-end gap-5 pb-2">
          <label className="flex items-center gap-2 text-sm font-semibold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={testMode}
              onChange={e => setTestMode(e.target.checked)}
              className="h-4 w-4 accent-sky-600 rounded"
            />
            Sandbox Mode (Test)
          </label>
          <label className="flex items-center gap-2 text-sm font-semibold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={enabled}
              onChange={e => setEnabled(e.target.checked)}
              className="h-4 w-4 accent-sky-600 rounded"
            />
            Enabled
          </label>
        </div>
      </div>

      <div className="rounded-xl border border-sky-200 bg-white p-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-xs font-bold text-slate-800">Cashfree Webhook Callback URL</p>
            <code className="mt-1 block break-all text-xs text-sky-800">{webhookUrl}</code>
          </div>
          <Button
            type="button"
            size="icon"
            variant="outline"
            aria-label="Copy Cashfree webhook URL"
            onClick={() => {
              void navigator.clipboard.writeText(webhookUrl);
              toast({ title: 'Webhook URL copied' });
            }}
          >
            <Copy className="h-4 w-4" />
          </Button>
        </div>
        <p className="mt-2 text-xs leading-relaxed text-slate-600">
          Paste this endpoint in your Cashfree Merchant Dashboard under <strong>Developers → Webhooks → Add Webhook</strong>. Select events: <code>ORDER.PAID</code>, <code>PAYMENT.SUCCESS</code>.
        </p>
      </div>

      <div className="flex items-center justify-between gap-3 border-t border-sky-100 pt-4">
        <p className="flex items-center gap-2 text-xs text-slate-600">
          <ShieldCheck className="h-4 w-4 text-emerald-700" />
          Credentials stored encrypted in institutional key vault.
        </p>
        <Button
          type="button"
          onClick={() => void save()}
          disabled={isSaving}
          className="bg-sky-700 text-white hover:bg-sky-800 font-bold"
        >
          {isSaving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle2 className="mr-2 h-4 w-4" />}
          {isSaving ? 'Saving…' : 'Save Cashfree Settings'}
        </Button>
      </div>
      <a
        href="https://www.cashfree.com/docs/payments/"
        target="_blank"
        rel="noreferrer"
        className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 underline underline-offset-2"
      >
        Cashfree Payments Documentation <ExternalLink className="h-3 w-3" />
      </a>
    </div>
  );
}

