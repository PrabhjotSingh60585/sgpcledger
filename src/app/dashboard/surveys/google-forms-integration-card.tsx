'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Cloud, ExternalLink, Loader2, RefreshCw, ShieldCheck } from 'lucide-react';

export function GoogleFormsIntegrationCard() {
  const { currentUser, currentUserProfile, currentUserRole } = useData();
  const role = String(currentUserRole || currentUserProfile?.role || '').toLowerCase().replace(/[\s-]+/g, '_');
  const isAdmin = ['admin', 'superadmin', 'super_admin', 'head_office', 'secretary', 'secretary_education', 'assistant_director', 'executive'].includes(role)
    || String(currentUser?.email || currentUserProfile?.email || '').toLowerCase() === 'iadesgpc@gmail.com';
  const branchId = isAdmin ? 'central' : String(currentUserProfile?.branchId || currentUserProfile?.branchCode || '');
  const [status, setStatus] = React.useState<{ connected: boolean; email?: string | null; error?: string }>({ connected: false });
  const [loading, setLoading] = React.useState(true);
  const [connecting, setConnecting] = React.useState(false);

  const authHeaders = React.useCallback(async () => {
    if (!currentUser) throw new Error('Sign in is required.');
    return { Authorization: `Bearer ${await currentUser.getIdToken()}` };
  }, [currentUser]);

  const refresh = React.useCallback(async () => {
    if (!currentUser || !branchId) return;
    setLoading(true);
    try {
      const response = await fetch(`/api/forms/google/status?branchId=${encodeURIComponent(branchId)}`, {
        headers: await authHeaders(),
        cache: 'no-store',
      });
      const data = await response.json();
      setStatus({ connected: Boolean(data.connected), email: data.email || null, error: data.success ? undefined : data.error });
    } catch (error: any) {
      setStatus({ connected: false, error: error?.message || 'Unable to check Google Forms connection.' });
    } finally {
      setLoading(false);
    }
  }, [authHeaders, branchId, currentUser]);

  React.useEffect(() => {
    void refresh();
    const onFocus = () => { setConnecting(false); void refresh(); };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [refresh]);

  const connect = async () => {
    setConnecting(true);
    try {
      const response = await fetch('/api/gmail/oauth/url?branchId=central&purpose=forms', {
        headers: await authHeaders(),
        cache: 'no-store',
      });
      const data = await response.json();
      if (!response.ok || !data.success || !data.url || !data.isConfigured) {
        throw new Error(data.error || 'Google OAuth is not configured for this deployment.');
      }
      if (/Electron\//i.test(navigator.userAgent)) {
        window.open(data.url, '_blank', 'noopener,noreferrer');
        setConnecting(false);
      } else window.location.assign(data.url);
    } catch (error: any) {
      setStatus(previous => ({ ...previous, error: error?.message || 'Could not start Google authorization.' }));
      setConnecting(false);
    }
  };

  return (
    <Card className="border-indigo-200 dark:border-indigo-900 bg-gradient-to-r from-indigo-50/80 to-white dark:from-indigo-950/30 dark:to-slate-950">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-white dark:bg-slate-900 p-2.5 shadow-sm"><Cloud className="h-5 w-5 text-indigo-600" /></div>
            <div>
              <CardTitle className="text-base">Google Forms Integration</CardTitle>
              <CardDescription className="text-xs">Use the existing institutional Google OAuth account. Legacy survey records remain unchanged.</CardDescription>
            </div>
          </div>
          {loading ? <Badge variant="secondary">Checking connection</Badge> : status.connected ? <Badge className="bg-emerald-600 text-white">Connected</Badge> : <Badge variant="outline">Not authorized</Badge>}
        </div>
      </CardHeader>
      <CardContent className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-0">
        <div className="text-xs text-muted-foreground flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 shrink-0" />
          {status.connected ? `Connected account: ${status.email || 'Institutional Google account'}` : status.error || 'One-time authorization is required to create and synchronize Google Forms.'}
        </div>
        <div className="flex gap-2 shrink-0">
          <Button type="button" size="sm" variant="outline" onClick={() => void refresh()} disabled={loading || connecting}>
            <RefreshCw className="h-3.5 w-3.5 mr-1.5" /> Refresh
          </Button>
          {isAdmin && !status.connected && (
            <Button type="button" size="sm" onClick={connect} disabled={connecting}>
              {connecting ? <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" /> : <ExternalLink className="h-3.5 w-3.5 mr-1.5" />}
              Connect existing Google account
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
