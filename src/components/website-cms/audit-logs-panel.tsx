'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { History, RefreshCw } from 'lucide-react';

interface AuditLogEntry {
  id: string;
  action: string;
  actorEmail: string;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  timestamp: string;
}

interface Props {
  schoolSlug?: string;
  getAuthToken: () => Promise<string | null>;
}

export function AuditLogsPanel({ schoolSlug = 'baba-ajapal-singh', getAuthToken }: Props) {
  const [logs, setLogs] = React.useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = React.useState(false);

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const token = await getAuthToken();
      if (!token) return;
      const res = await fetch(
        `/api/website-cms/audit-logs?school=${encodeURIComponent(schoolSlug)}`,
        { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' }
      );
      const data = await res.json();
      if (res.ok && data?.success) setLogs(Array.isArray(data.logs) ? data.logs : []);
    } catch {
      // non-blocking
    } finally {
      setLoading(false);
    }
  }, [getAuthToken, schoolSlug]);

  React.useEffect(() => { load(); }, [load]);

  return (
    <Card className="rounded-2xl">
      <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
        <div>
          <CardTitle className="text-base flex items-center gap-2">
            <History className="w-4 h-4 text-slate-600" />
            Immutable Website Governance Audit Log
          </CardTitle>
          <CardDescription className="text-xs">
            Append-only records of emergency kill-switches and privileged website governance actions.
          </CardDescription>
        </div>
        <Button variant="outline" size="sm" onClick={load} disabled={loading}>
          <RefreshCw className={`w-3.5 h-3.5 mr-1 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </Button>
      </CardHeader>
      <CardContent>
        {logs.length === 0 ? (
          <p className="text-xs text-muted-foreground">No governance audit events recorded yet.</p>
        ) : (
          <div className="space-y-2 max-h-72 overflow-y-auto">
            {logs.map((log) => (
              <div key={log.id} className="rounded-lg border p-2.5 text-xs flex flex-col gap-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge variant="outline" className="text-[10px] font-mono">{log.action}</Badge>
                  <span className="text-[10px] text-muted-foreground">
                    {log.timestamp ? new Date(log.timestamp).toLocaleString('en-IN') : ''}
                  </span>
                </div>
                <div className="text-[11px] text-muted-foreground">
                  Actor: <strong className="text-foreground">{log.actorEmail || 'Unknown'}</strong>
                </div>
                {(log.before || log.after) && (
                  <div className="text-[10px] font-mono text-slate-600 bg-muted/40 rounded p-1.5 break-all">
                    {log.before ? `Before: ${JSON.stringify(log.before)} ` : ''}
                    {log.after ? `→ After: ${JSON.stringify(log.after)}` : ''}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
