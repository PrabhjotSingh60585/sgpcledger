'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Activity,
  ArrowRightLeft,
  CheckCircle2,
  Clock,
  ExternalLink,
  History,
  Lock,
  Plug,
  RefreshCw,
  Send,
  ShieldCheck,
  AlertTriangle,
} from 'lucide-react';
import { UniversalPublishingHub } from '@/components/website-cms/publish-to-website-button';
import { AuditLogsPanel } from '@/components/website-cms/audit-logs-panel';

interface WebsitePublicationHubProps {
  schoolSlug: string;
  getAuthToken: () => Promise<string | null>;
  onOpenLegacy?: () => void;
}

const DATA_SHARING_MODULES = [
  { key: 'admissions', label: 'Admissions', destination: 'Admission announcements', sensitive: false, defaultOn: true },
  { key: 'students_public', label: 'Student Information (Approved Public)', destination: 'Public achievements & stats', sensitive: true, defaultOn: false },
  { key: 'academics', label: 'Academic Administration', destination: 'Timetables, syllabus & notices', sensitive: false, defaultOn: true },
  { key: 'events', label: 'Events', destination: 'Events & announcements', sensitive: false, defaultOn: true },
  { key: 'circulars', label: 'Circulars', destination: 'Public circulars', sensitive: false, defaultOn: true },
  { key: 'institution', label: 'Institutional Information', destination: 'School profile & disclosures', sensitive: false, defaultOn: true },
  { key: 'documents', label: 'Document Management', destination: 'Public documents', sensitive: false, defaultOn: true },
  { key: 'reports', label: 'Financial / Admin Reports (Approved)', destination: 'Explicitly approved public reports', sensitive: true, defaultOn: false },
];

const ROLE_MATRIX = [
  { role: 'Super Admin', send: true, configure: true, viewLogs: true, publishLive: 'BASKPS CMS Only' },
  { role: 'Branch Admin', send: true, configure: false, viewLogs: true, publishLive: 'BASKPS CMS Only' },
  { role: 'Authorised Publisher', send: true, configure: false, viewLogs: true, publishLive: 'BASKPS CMS Only' },
  { role: 'Read-Only Viewer', send: false, configure: false, viewLogs: true, publishLive: 'BASKPS CMS Only' },
];

const REQUEST_STATUSES = [
  { status: 'Draft', meaning: 'Not submitted' },
  { status: 'Submitted', meaning: 'Transferred to BASKPS CMS' },
  { status: 'Received', meaning: 'CMS acknowledged receipt' },
  { status: 'Under Review', meaning: 'CMS editor reviewing' },
  { status: 'Approved', meaning: 'CMS approved' },
  { status: 'Published', meaning: 'Live on BASKPS website' },
  { status: 'Rejected', meaning: 'CMS rejected' },
  { status: 'Failed', meaning: 'Transfer error (retry available)' },
];

export function WebsitePublicationHub({ schoolSlug, getAuthToken, onOpenLegacy }: WebsitePublicationHubProps) {
  const [conn, setConn] = React.useState<{
    configured: boolean;
    baseUrl: string;
    targets: string[];
    checkedAt: string | null;
    loading: boolean;
    error: string | null;
  }>({
    configured: false,
    baseUrl: 'https://baskps.vercel.app',
    targets: [],
    checkedAt: null,
    loading: true,
    error: null,
  });

  const [sharing, setSharing] = React.useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    DATA_SHARING_MODULES.forEach((m) => { init[m.key] = m.defaultOn; });
    return init;
  });

  const loadConnection = React.useCallback(async () => {
    setConn((prev) => ({ ...prev, loading: true, error: null }));
    try {
      const token = await getAuthToken().catch(() => null);
      const res = await fetch('/api/website-cms/push-to-baskps', {
        cache: 'no-store',
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setConn((prev) => ({
          ...prev,
          loading: false,
          error: data?.error || `HTTP ${res.status}`,
          checkedAt: new Date().toLocaleTimeString(),
        }));
        return;
      }
      setConn({
        configured: Boolean(data.configured),
        baseUrl: data.baseUrl || 'https://baskps.vercel.app',
        targets: Array.isArray(data.targets) ? data.targets : [],
        checkedAt: new Date().toLocaleTimeString(),
        loading: false,
        error: null,
      });
    } catch (err) {
      setConn((prev) => ({
        ...prev,
        loading: false,
        error: err instanceof Error ? err.message : 'Unable to reach connector endpoint.',
        checkedAt: new Date().toLocaleTimeString(),
      }));
    }
  }, [getAuthToken]);

  React.useEffect(() => {
    loadConnection();
  }, [loadConnection]);

  return (
    <div className="space-y-6 p-4 md:p-6">
      <div className="flex flex-col gap-3 border-b pb-4 md:flex-row md:items-center md:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight">Website Publication</h1>
            <Badge variant={conn.configured ? 'default' : 'secondary'}>
              {conn.loading ? 'Checking…' : conn.configured ? 'CMS Connected' : 'Setup Needed'}
            </Badge>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Secure data-transfer centre sending authorised SGPC Ledger records to <strong>BASKPS Website CMS</strong>. All website design, media, Meta AI, SEO, and final publication live inside BASKPS CMS.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={loadConnection} disabled={conn.loading}>
            <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${conn.loading ? 'animate-spin' : ''}`} />
            Refresh Status
          </Button>
          <Button size="sm" asChild>
            <a href={`${conn.baseUrl.replace(/\/+$/, '')}/admin`} target="_blank" rel="noopener noreferrer">
              Open BASKPS CMS
              <ExternalLink className="ml-1.5 h-3.5 w-3.5" />
            </a>
          </Button>
          {onOpenLegacy && (
            <Button variant="ghost" size="sm" onClick={onOpenLegacy}>
              Legacy Tools
            </Button>
          )}
        </div>
      </div>

      <Tabs defaultValue="overview" className="space-y-4">
        <TabsList className="flex h-auto flex-wrap justify-start gap-1">
          <TabsTrigger value="overview"><Activity className="mr-1.5 h-3.5 w-3.5" />Overview</TabsTrigger>
          <TabsTrigger value="send"><Send className="mr-1.5 h-3.5 w-3.5" />Send to Website</TabsTrigger>
          <TabsTrigger value="sharing"><Lock className="mr-1.5 h-3.5 w-3.5" />Data Sharing</TabsTrigger>
          <TabsTrigger value="requests"><Clock className="mr-1.5 h-3.5 w-3.5" />Publication Requests</TabsTrigger>
          <TabsTrigger value="history"><History className="mr-1.5 h-3.5 w-3.5" />Sync History</TabsTrigger>
          <TabsTrigger value="connection"><Plug className="mr-1.5 h-3.5 w-3.5" />CMS Connection</TabsTrigger>
          <TabsTrigger value="permissions"><ShieldCheck className="mr-1.5 h-3.5 w-3.5" />Access &amp; Permissions</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>BASKPS CMS Status</CardDescription>
                <CardTitle className="text-lg">
                  {conn.loading ? 'Checking…' : conn.configured ? 'Ready' : 'Token Missing'}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                Target: {conn.baseUrl}
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Supported Transfer Targets</CardDescription>
                <CardTitle className="text-lg">{conn.targets.length || 6}</CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                {conn.targets.join(', ') || 'content, notices, media, pages, school-content, settings'}
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Active Sharing Modules</CardDescription>
                <CardTitle className="text-lg">
                  {Object.values(sharing).filter(Boolean).length} / {DATA_SHARING_MODULES.length}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                Sensitive records locked off by default
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Last Heartbeat</CardDescription>
                <CardTitle className="text-lg">{conn.checkedAt || '—'}</CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                Editorial approval stays in BASKPS CMS
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <ArrowRightLeft className="h-4 w-4 text-primary" />
                Architecture Separation (Active)
              </CardTitle>
              <CardDescription>
                SGPC Ledger prepares, authorises, and transfers institutional records. BASKPS CMS owns website design, content editing, Meta/Facebook media, SEO, and final live publication.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3 text-sm md:grid-cols-3">
              <div className="rounded-lg border p-3">
                <div className="font-semibold">1. SGPC Ledger ERP</div>
                <p className="mt-1 text-xs text-muted-foreground">Admissions, fees, Pay Fees, student login, circulars, documents, institutional data.</p>
              </div>
              <div className="rounded-lg border p-3">
                <div className="font-semibold">2. Website Publication Connector</div>
                <p className="mt-1 text-xs text-muted-foreground">Server-to-server transfer with unique source IDs, idempotency, privacy locks, and audit trail.</p>
              </div>
              <div className="rounded-lg border p-3">
                <div className="font-semibold">3. BASKPS Independent CMS</div>
                <p className="mt-1 text-xs text-muted-foreground">Draft review, preview, Meta Graph API media, SEO, scheduling, and final publication.</p>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="send" className="space-y-4">
          <UniversalPublishingHub schoolSlug={schoolSlug} getAuthToken={getAuthToken} />
        </TabsContent>

        <TabsContent value="sharing" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Data Sharing &amp; Sensitive Field Protection</CardTitle>
              <CardDescription>
                Private financial, student, and parent records are never exposed to the public website by default.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {DATA_SHARING_MODULES.map((m) => (
                <div key={m.key} className="flex items-center justify-between gap-4 rounded-lg border p-3">
                  <div>
                    <div className="flex items-center gap-2 text-sm font-medium">
                      {m.label}
                      {m.sensitive && <Badge variant="destructive" className="text-[10px]">Sensitive — Locked</Badge>}
                    </div>
                    <p className="text-xs text-muted-foreground">Destination: {m.destination}</p>
                  </div>
                  <Switch
                    checked={Boolean(sharing[m.key])}
                    disabled={m.sensitive}
                    onCheckedChange={(v) => setSharing((prev) => ({ ...prev, [m.key]: v }))}
                    aria-label={`Toggle sharing for ${m.label}`}
                  />
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="requests" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Publication Request Lifecycle</CardTitle>
              <CardDescription>
                SGPC Ledger never directly publishes website content. Final approval and live publication always occur inside BASKPS CMS.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {REQUEST_STATUSES.map((s) => (
                <div key={s.status} className="rounded-lg border p-3">
                  <Badge variant="outline">{s.status}</Badge>
                  <p className="mt-1.5 text-xs text-muted-foreground">{s.meaning}</p>
                </div>
              ))}
            </CardContent>
          </Card>
          <UniversalPublishingHub schoolSlug={schoolSlug} getAuthToken={getAuthToken} />
        </TabsContent>

        <TabsContent value="history" className="space-y-4">
          <AuditLogsPanel schoolSlug={schoolSlug} getAuthToken={getAuthToken} />
        </TabsContent>

        <TabsContent value="connection" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">BASKPS CMS Connection Diagnostics</CardTitle>
              <CardDescription>Server-to-server authenticated bridge — tokens are never exposed to the browser.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              {conn.error && (
                <div className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  {conn.error}
                </div>
              )}
              <div className="grid gap-3 md:grid-cols-2">
                <div className="rounded-lg border p-3">
                  <div className="text-xs text-muted-foreground">CMS Endpoint</div>
                  <div className="mt-1 font-mono text-xs">{conn.baseUrl}</div>
                </div>
                <div className="rounded-lg border p-3">
                  <div className="text-xs text-muted-foreground">Shared Token (`WEBSITE_CMS_ADMIN_TOKEN`)</div>
                  <div className="mt-1 flex items-center gap-1.5 text-xs font-medium">
                    {conn.configured ? (
                      <><CheckCircle2 className="h-4 w-4 text-emerald-600" /> Configured on Vercel</>
                    ) : (
                      <><AlertTriangle className="h-4 w-4 text-amber-600" /> Set matching token in SGPC Ledger Vercel Env</>
                    )}
                  </div>
                </div>
              </div>
              <Button variant="outline" size="sm" onClick={loadConnection} disabled={conn.loading}>
                <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${conn.loading ? 'animate-spin' : ''}`} />
                Test Heartbeat
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="permissions" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Access &amp; Permissions Matrix</CardTitle>
              <CardDescription>Inherits existing SGPC Ledger authentication and role-based permissions.</CardDescription>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b text-xs uppercase text-muted-foreground">
                    <th className="py-2 pr-4">Role</th>
                    <th className="py-2 pr-4">Send Data</th>
                    <th className="py-2 pr-4">Configure Bridge</th>
                    <th className="py-2 pr-4">View Sync Logs</th>
                    <th className="py-2">Final Publish</th>
                  </tr>
                </thead>
                <tbody>
                  {ROLE_MATRIX.map((r) => (
                    <tr key={r.role} className="border-b last:border-0">
                      <td className="py-2.5 pr-4 font-medium">{r.role}</td>
                      <td className="py-2.5 pr-4">{r.send ? 'Yes' : 'No'}</td>
                      <td className="py-2.5 pr-4">{r.configure ? 'Yes' : 'No'}</td>
                      <td className="py-2.5 pr-4">{r.viewLogs ? 'Yes' : 'No'}</td>
                      <td className="py-2.5 text-xs text-muted-foreground">{r.publishLive}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
