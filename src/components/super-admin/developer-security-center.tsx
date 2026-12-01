'use client';

import { useCallback, useEffect, useState } from 'react';
import { getAuth } from 'firebase/auth';
import { ShieldCheck, Activity, History, Users, Database, GitBranch, AlertTriangle, RefreshCw, ExternalLink } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { DesktopReleaseManager } from './desktop-release-manager';

type LoginEvent = {
  id: string;
  email?: string;
  role?: string;
  branchId?: string | null;
  event?: string;
  ip?: string | null;
  userAgent?: string;
  createdAt?: string;
  location?: string | null;
};

const controls = [
  { title: 'Identity & Permissions', description: 'Review user roles, portal permissions and account status.', href: '/dashboard/user-management', icon: Users },
  { title: 'Device & IP Registry', description: 'Open the existing terminal registry. Verify whether each item is server-backed before taking action.', href: '/dashboard/super-admin?tab=ip_tracking', icon: ShieldCheck },
  { title: 'Audit Trail', description: 'Inspect available application audit events.', href: '/dashboard/super-admin?tab=activity_trail', icon: History },
  { title: 'Database Console', description: 'Review data structure and database operations carefully.', href: '/dashboard/super-admin?tab=database', icon: Database },
];

export function DeveloperSecurityCenter() {
  const [events, setEvents] = useState<LoginEvent[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const loadEvents = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const user = getAuth().currentUser;
      if (!user) throw new Error('Sign in again to view security events.');
      const token = await user.getIdToken();
      const response = await fetch('/api/security/login-event?limit=50', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Unable to load login history.');
      setEvents(Array.isArray(data.events) ? data.events : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load security events.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadEvents(); }, [loadEvents]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-black">Developer Security Command Centre</h2>
          <p className="mt-1 text-sm text-muted-foreground">A central place for authentication evidence, access governance and operational safeguards.</p>
        </div>
        <Button variant="outline" onClick={() => void loadEvents()} disabled={loading} className="gap-2">
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Refresh security events
        </Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {controls.map((item) => {
          const Icon = item.icon;
          return <Card key={item.title} className="rounded-2xl">
            <CardHeader className="pb-2"><CardTitle className="flex items-center gap-2 text-sm"><Icon className="h-4 w-4 text-primary" />{item.title}</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <p className="text-xs leading-5 text-muted-foreground">{item.description}</p>
              <a href={item.href} className="inline-flex items-center gap-1 text-xs font-bold text-primary">Open control <ExternalLink className="h-3 w-3" /></a>
            </CardContent>
          </Card>;
        })}
      </div>

      <Card className="rounded-2xl">
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <div><CardTitle className="flex items-center gap-2"><Activity className="h-5 w-5" /> Successful Login History</CardTitle><p className="mt-1 text-xs text-muted-foreground">Latest server-recorded successful logins. IP/location may be unavailable when the hosting platform does not provide a trusted client IP.</p></div>
          <Badge variant="outline">{events.length} events</Badge>
        </CardHeader>
        <CardContent>
          {error && <div role="alert" className="mb-3 rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</div>}
          {loading ? <p className="py-8 text-center text-sm text-muted-foreground">Loading audit history…</p> :
            events.length === 0 ? <div className="py-8 text-center text-sm text-muted-foreground">No accessible login events found. This is not proof that no logins occurred; logging may not have been enabled for older sessions.</div> :
            <div className="max-h-[480px] overflow-auto">
              <table className="w-full min-w-[720px] text-left text-xs">
                <thead className="sticky top-0 bg-muted/80"><tr>{['Time','Account','Role / Branch','IP','Event'].map((h) => <th key={h} className="p-3 font-bold">{h}</th>)}</tr></thead>
                <tbody>{events.map((event) => <tr key={event.id} className="border-t">
                  <td className="p-3 whitespace-nowrap">{event.createdAt ? new Date(event.createdAt).toLocaleString() : '—'}</td>
                  <td className="p-3">{event.email || '—'}</td>
                  <td className="p-3">{event.role || '—'}{event.branchId ? ` / ${event.branchId}` : ''}</td>
                  <td className="p-3 font-mono">{event.ip || 'Not provided'}</td>
                  <td className="p-3">{event.event || 'login_success'}</td>
                </tr>)}</tbody>
              </table>
            </div>}
        </CardContent>
      </Card>

      <div className="space-y-3">
        <h3 className="text-sm font-black">System-wide control roadmap</h3>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {[
            ['Server-side login throttling', 'Enforce account and trusted-IP limits on the server; record failed attempts without exposing account existence.'],
            ['Revocable sessions', 'Track server-issued sessions, expiry and device metadata; support immediate revoke-one and revoke-all.'],
            ['System health & error monitoring', 'Collect sanitized API errors, service availability, scheduled-job failures, payment verification failures and biometric sync health.'],
            ['Release & regression gates', 'Run build, typecheck, Firestore rules tests, accounting tests and portal smoke tests before production release.'],
            ['Financial anomaly detection', 'Flag duplicate receipts, unusual refunds, payment mismatches, edits to closed periods and approval bypass attempts.'],
            ['Branch isolation auditor', 'Test cross-branch reads/writes and prove Developer configuration access cannot bypass operational approval workflows.'],
            ['Backup & recovery centre', 'Track backup freshness, integrity verification, restore drills and recovery objectives.'],
            ['Configuration change history', 'Record actor, time, before/after summary and approval for permission, fee, workflow and security changes.'],
            ['Integration health & secrets', 'Check payment, email and biometric integrations without rendering secret values; warn about expired or missing configuration.'],
            ['Privacy & retention controls', 'Apply approved retention windows, restricted evidence export and access logs for sensitive investigations.']
          ].map(([title, description]) => (
            <div key={title} className="rounded-xl border p-4">
              <p className="text-xs font-bold">{title}</p>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">{description}</p>
            </div>
          ))}
        </div>
      </div>

      <DesktopReleaseManager />

      <Card className="rounded-2xl border-amber-500/30 bg-amber-500/5">
        <CardContent className="flex gap-3 p-4">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <div className="space-y-1 text-xs leading-5">
            <p className="font-bold">Security implementation status</p>
            <p>Login history only shows events actually written to the server. Device termination, IP geolocation, failed-login throttling, session revocation, and Firestore rule enforcement must be independently server-enforced; a dashboard display alone does not secure those operations.</p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
