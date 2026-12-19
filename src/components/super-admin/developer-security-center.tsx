'use client';

import { useCallback, useEffect, useState } from 'react';
import { getAuth } from 'firebase/auth';
import { ShieldCheck, Activity, History, Users, Database, GitBranch, AlertTriangle, RefreshCw, ExternalLink } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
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
  const [readMore, setReadMore] = useState<{ title: string; description: string; details: string[]; evidence: string[] } | null>(null);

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
        <h3 className="text-sm font-black">System-wide security controls</h3>
        <p className="text-xs text-muted-foreground">Open Read More on any control to see its purpose, expected enforcement, verification evidence and limitations. A roadmap item is not a passed security test until it has been implemented and independently verified.</p>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {[
            { title: 'Server-side login throttling', description: 'Enforce account and trusted-IP limits on the server; record failed attempts without exposing account existence.', details: ['Apply rate limits at the server/API boundary, not only in the browser.', 'Use progressive delays or temporary lockouts with safe recovery paths.', 'Return generic authentication errors so account existence is not disclosed.', 'Record sanitized failed-attempt events and alert on repeated or distributed attempts.'], evidence: ['Automated tests for repeated failures, cooldown expiry and parallel requests.', 'Server configuration and route references.', 'Sanitized security-event samples; never include passwords or tokens.'] },
            { title: 'Revocable sessions', description: 'Track server-issued sessions, expiry and device metadata; support immediate revoke-one and revoke-all.', details: ['Validate session state on protected server operations.', 'Enforce expiry and token revocation; do not trust client-only sign-out.', 'Provide controlled revoke-one-device and revoke-all workflows.', 'Keep device metadata minimal and protect it as personal data.'], evidence: ['Tests for expired, revoked and replayed sessions.', 'Server-side session records and revocation audit events.', 'Role-authorized revocation workflow tests.'] },
            { title: 'System health & error monitoring', description: 'Collect sanitized API errors, service availability, scheduled-job failures, payment verification failures and biometric sync health.', details: ['Capture service health and failed background jobs with timestamps.', 'Remove credentials, personal records and sensitive payloads from logs.', 'Correlate errors to a request or job identifier.', 'Alert on sustained outages and repeated security-relevant failures.'], evidence: ['Health-check results and monitoring configuration.', 'Redaction tests using representative sensitive payloads.', 'Alert delivery and failure-recovery test records.'] },
            { title: 'Release & regression gates', description: 'Run build, typecheck, Firestore rules tests, accounting tests and portal smoke tests before production release.', details: ['Run deterministic checks against the exact release commit.', 'Separate automated checks from manual, live-service and physical-device verification.', 'Block release for critical findings and required checks that have not run.', 'Retain historical results rather than replacing earlier failures.'], evidence: ['CI workflow run URL and commit SHA.', 'Test reports, dependency audit output and Firestore rules test results.', 'Explicit manual sign-off for checks that automation cannot establish.'] },
            { title: 'Financial anomaly detection', description: 'Flag duplicate receipts, unusual refunds, payment mismatches, edits to closed periods and approval bypass attempts.', details: ['Detect duplicate provider references and suspicious receipt patterns.', 'Compare payment confirmations with posted amounts and branch identity.', 'Flag edits or attempted postings against closed accounting periods.', 'Treat alerts as investigation signals, not automatic proof of fraud.'], evidence: ['Synthetic anomaly fixtures and expected alert outcomes.', 'Source transaction references and immutable audit-event IDs.', 'False-positive review and authorized resolution history.'] },
            { title: 'Branch isolation auditor', description: 'Test cross-branch reads/writes and prove Developer configuration access cannot bypass operational approval workflows.', details: ['Test direct API and database access, not just hidden UI controls.', 'Verify branch identity from trusted server-side claims and records.', 'Attempt cross-branch read, create, update, export and download operations.', 'Confirm Developer access to configuration does not grant transaction approval authority.'], evidence: ['Firestore rules emulator results and API authorization tests.', 'Two-branch synthetic test records with denied cross-branch operations.', 'Approval-boundary regression tests and audit events.'] },
            { title: 'Backup & recovery centre', description: 'Track backup freshness, integrity verification, restore drills and recovery objectives.', details: ['Show last successful backup and its source scope.', 'Verify integrity and completeness before treating a backup as usable.', 'Perform restore drills in an isolated environment.', 'Record recovery time and recovery point results against approved objectives.'], evidence: ['Backup job logs and integrity-check output.', 'Dated restore-drill report and restored-data reconciliation.', 'Approved recovery objectives and exceptions.'] },
            { title: 'Configuration change history', description: 'Record actor, time, before/after summary and approval for permission, fee, workflow and security changes.', details: ['Record the authenticated actor, target, timestamp and change reason.', 'Capture safe before/after summaries without storing secrets.', 'Require authorization and approval for sensitive policy changes.', 'Protect audit records from ordinary editing or deletion.'], evidence: ['Audit-event schema and sample change records.', 'Unauthorized-change denial tests.', 'Append-only or tamper-evidence controls and retention policy.'] },
            { title: 'Integration health & secrets', description: 'Check payment, email and biometric integrations without rendering secret values; warn about expired or missing configuration.', details: ['Check configuration presence and connectivity without displaying secret values.', 'Keep provider credentials server-side and restrict access to privileged roles.', 'Distinguish missing configuration, authentication failure, timeout and provider outage.', 'Never log raw API keys, access tokens, webhook secrets or private keys.'], evidence: ['Secret-redaction tests and repository secret scan results.', 'Provider health-check timestamps and sanitized response codes.', 'Environment configuration inventory with values masked.'] },
            { title: 'Privacy & retention controls', description: 'Apply approved retention windows, restricted evidence export and access logs for sensitive investigations.', details: ['Define retention by record category and legal/operational requirement.', 'Restrict sensitive evidence to authorized roles and approved purposes.', 'Log evidence viewing and export actions.', 'Use secure deletion or archival procedures where policy permits.'], evidence: ['Approved retention schedule and access matrix.', 'Export authorization tests and access-log samples.', 'Periodic retention review and deletion/archival job results.'] }
          ].map((item) => (
            <div key={item.title} className="rounded-xl border p-4">
              <p className="text-xs font-bold">{item.title}</p>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">{item.description}</p>
              <Button type="button" variant="link" size="sm" className="mt-2 h-auto px-0 text-xs" onClick={() => setReadMore(item)}>Read More</Button>
            </div>
          ))}
        </div>
      </div>

      <Dialog open={Boolean(readMore)} onOpenChange={(open) => { if (!open) setReadMore(null); }}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{readMore?.title}</DialogTitle>
            <DialogDescription>{readMore?.description}</DialogDescription>
          </DialogHeader>
          <div className="space-y-5 text-sm">
            <section className="space-y-2"><h4 className="font-bold">What this control should do</h4><ul className="list-disc space-y-1 pl-5 text-muted-foreground">{readMore?.details.map((line) => <li key={line}>{line}</li>)}</ul></section>
            <section className="space-y-2"><h4 className="font-bold">Verification evidence required</h4><ul className="list-disc space-y-1 pl-5 text-muted-foreground">{readMore?.evidence.map((line) => <li key={line}>{line}</li>)}</ul></section>
            <p className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-xs leading-5 text-muted-foreground">Documentation of a control does not mean it is implemented or passed. Mark it Passed only after the stated verification has run successfully and its evidence is recorded.</p>
          </div>
        </DialogContent>
      </Dialog>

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
