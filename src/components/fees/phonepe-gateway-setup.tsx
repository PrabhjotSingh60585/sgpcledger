'use client';

import * as React from 'react';
import { useAuth } from '@/firebase/provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { CheckCircle2, Copy, Loader2, ShieldCheck } from 'lucide-react';

export function PhonePeGatewaySetup({ branchId, instituteName = 'SGPC Institution' }: { branchId: string; instituteName?: string }) {
  const auth = useAuth();
  const { toast } = useToast();
  const [clientId, setClientId] = React.useState('');
  const [clientSecret, setClientSecret] = React.useState('');
  const [clientVersion, setClientVersion] = React.useState('1');
  const [webhookUsername, setWebhookUsername] = React.useState('');
  const [webhookPassword, setWebhookPassword] = React.useState('');
  const [hasWebhookCredentials, setHasWebhookCredentials] = React.useState(false);
  const [testMode, setTestMode] = React.useState(true);
  const [enabled, setEnabled] = React.useState(true);
  const [configured, setConfigured] = React.useState(false);
  const [isSaving, setIsSaving] = React.useState(false);

  React.useEffect(() => {
    if (!branchId) return;
    fetch(`/api/phonepe/config?branchId=${encodeURIComponent(branchId)}`, { cache: 'no-store' })
      .then(response => response.ok ? response.json() : null)
      .then(data => {
        if (!data?.success) return;
        setClientId(data.clientId || '');
        setClientVersion(String(data.clientVersion || 1));
        setTestMode(data.testMode !== false);
        setEnabled(data.enabled === true || !data.configured);
        setConfigured(Boolean(data.configured));
        setHasWebhookCredentials(Boolean(data.hasWebhookCredentials));
      }).catch(() => {});
  }, [branchId]);

  const save = async () => {
    if (!branchId || !clientId.trim()) {
      toast({ title: 'Client ID required', description: 'Enter the PhonePe Client ID from your merchant account.', variant: 'destructive' });
      return;
    }
    setIsSaving(true);
    try {
      const token = await auth?.currentUser?.getIdToken();
      if (!token) throw new Error('Sign in again before saving gateway settings.');
      const response = await fetch('/api/phonepe/config', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ branchId, clientId: clientId.trim(), clientSecret: clientSecret.trim(), clientVersion: Number(clientVersion), webhookUsername: webhookUsername.trim(), webhookPassword: webhookPassword.trim(), testMode, enabled, instituteName }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || 'PhonePe configuration could not be saved.');
      setConfigured(true);
      setClientSecret('');
      setWebhookPassword('');
      setHasWebhookCredentials(hasWebhookCredentials || Boolean(webhookUsername.trim() && webhookPassword.trim()));
      toast({ title: 'PhonePe settings saved', description: 'Credentials are stored server side. The secret is never sent back to the browser.' });
    } catch (error) {
      toast({ title: 'Could not save PhonePe settings', description: error instanceof Error ? error.message : 'Try again.', variant: 'destructive' });
    } finally { setIsSaving(false); }
  };

  const webhookUrl = typeof window === 'undefined' ? '/api/phonepe/webhook' : `${window.location.origin}/api/phonepe/webhook`;

  return <div className="space-y-5 rounded-2xl border border-violet-200 bg-gradient-to-br from-white to-violet-50/60 p-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h3 className="text-base font-black text-slate-900">PhonePe Payment Gateway</h3><p className="mt-1 text-sm text-slate-600">PhonePe Standard Checkout · server verified receipts</p></div>
      <Badge className={configured ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-900'}>{configured ? 'Credentials saved' : 'Setup required'}</Badge>
    </div>
    <ol className="grid gap-2 sm:grid-cols-2">{[
      'Get your Client ID, Client Secret, and client version from PhonePe Merchant Portal.',
      'Start with Sandbox mode and save the matching callback credentials.',
      'Add the webhook URL below in PhonePe and run sandbox success, failure, and pending payment checks.',
      'Switch to Production only after PhonePe UAT sign-off and production credential approval.',
    ].map((step, index) => <li key={step} className="flex gap-2 rounded-xl border border-violet-100 bg-white/80 p-3 text-xs leading-relaxed text-slate-700"><span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-violet-100 font-black text-violet-800">{index + 1}</span>{step}</li>)}</ol>
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="space-y-1.5"><Label htmlFor="phonepe-client-id">Client ID</Label><Input id="phonepe-client-id" autoComplete="off" value={clientId} onChange={event => setClientId(event.target.value)} placeholder="Enter PhonePe Client ID" /></div>
      <div className="space-y-1.5"><Label htmlFor="phonepe-client-secret">Client Secret</Label><Input id="phonepe-client-secret" type="password" autoComplete="new-password" value={clientSecret} onChange={event => setClientSecret(event.target.value)} placeholder={configured ? 'Saved securely · leave blank to keep' : 'Enter PhonePe Client Secret'} /></div>
      <div className="space-y-1.5"><Label htmlFor="phonepe-client-version">Client version</Label><Input id="phonepe-client-version" type="number" min="1" step="1" value={clientVersion} onChange={event => setClientVersion(event.target.value)} /></div>
      <div className="space-y-1.5"><Label htmlFor="phonepe-webhook-username">Callback username</Label><Input id="phonepe-webhook-username" autoComplete="off" value={webhookUsername} onChange={event => setWebhookUsername(event.target.value)} placeholder={hasWebhookCredentials ? 'Saved securely · leave blank to keep' : 'Set the same value in PhonePe Portal'} /></div>
      <div className="space-y-1.5"><Label htmlFor="phonepe-webhook-password">Callback password</Label><Input id="phonepe-webhook-password" type="password" autoComplete="new-password" value={webhookPassword} onChange={event => setWebhookPassword(event.target.value)} placeholder={hasWebhookCredentials ? 'Saved securely · leave blank to keep' : 'Set the same value in PhonePe Portal'} /></div>
      <div className="flex items-end gap-5 pb-2"><label className="flex items-center gap-2 text-sm font-semibold text-slate-700"><input type="checkbox" checked={testMode} onChange={event => setTestMode(event.target.checked)} className="h-4 w-4 accent-violet-700" /> Sandbox mode</label><label className="flex items-center gap-2 text-sm font-semibold text-slate-700"><input type="checkbox" checked={enabled} onChange={event => setEnabled(event.target.checked)} className="h-4 w-4 accent-violet-700" /> Enabled</label></div>
    </div>
    <div className="rounded-xl border border-violet-200 bg-white p-3">
      <div className="flex items-center justify-between gap-2"><div><p className="text-xs font-bold text-slate-800">Webhook callback URL</p><code className="mt-1 block break-all text-xs text-violet-800">{webhookUrl}</code></div><Button type="button" size="icon" variant="outline" aria-label="Copy PhonePe webhook URL" onClick={() => { void navigator.clipboard.writeText(webhookUrl); toast({ title: 'Webhook URL copied' }); }}><Copy className="h-4 w-4" /></Button></div>
      <p className="mt-2 text-xs leading-relaxed text-slate-600">Add this URL in PhonePe Merchant Portal and set its callback username/password to the matching values above. Both values remain server side and are never returned to this page.</p>
      <p className={`mt-2 text-xs font-bold ${hasWebhookCredentials ? 'text-emerald-700' : 'text-amber-800'}`}>{hasWebhookCredentials ? 'Callback authentication is configured.' : 'Enter both callback credentials above to enable authenticated webhook verification.'}</p>
    </div>
    <div className="flex items-center justify-between gap-3 border-t border-violet-100 pt-4"><p className="flex items-center gap-2 text-xs text-slate-600"><ShieldCheck className="h-4 w-4 text-emerald-700" /> Client Secret stays on the server.</p><Button type="button" onClick={() => void save()} disabled={isSaving} className="bg-violet-700 text-white hover:bg-violet-800">{isSaving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle2 className="mr-2 h-4 w-4" />}{isSaving ? 'Saving…' : 'Save PhonePe settings'}</Button></div>
    <a href="https://developer.phonepe.com/phonepe-payment-gateway/pg-v2-standard-checkout-integration" target="_blank" rel="noreferrer" className="text-xs font-semibold text-violet-800 underline underline-offset-2">PhonePe Standard Checkout integration guide</a>
  </div>;
}
