'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Activity, AlertTriangle, CheckCircle2, RefreshCw, XCircle } from 'lucide-react';

interface QaCheckItem {
  id: string;
  category: 'Endpoint' | 'SEO' | 'Media' | 'Pages';
  label: string;
  status: 'pass' | 'warn' | 'fail';
  detail: string;
}

interface HealthResponse {
  checkedAt: string;
  summary: { total: number; passed: number; warnings: number; failed: number };
  checks: QaCheckItem[];
}

interface Props {
  schoolSlug?: string;
  getAuthToken: () => Promise<string | null>;
}

export function WebsiteQaPanel({ schoolSlug = 'baba-ajapal-singh', getAuthToken }: Props) {
  const [data, setData] = React.useState<HealthResponse | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState('');

  const runCheck = React.useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const token = await getAuthToken();
      if (!token) return;
      const res = await fetch(
        `/api/website-cms/health?school=${encodeURIComponent(schoolSlug)}`,
        { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' }
      );
      const json = await res.json();
      if (!res.ok || !json?.success) throw new Error(json?.error || `HTTP ${res.status}`);
      setData({
        checkedAt: json.checkedAt,
        summary: json.summary,
        checks: Array.isArray(json.checks) ? json.checks : [],
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to run QA health check.');
    } finally {
      setLoading(false);
    }
  }, [getAuthToken, schoolSlug]);

  React.useEffect(() => {
    void runCheck();
  }, [runCheck]);

  const iconFor = (status: QaCheckItem['status']) => {
    if (status === 'pass') return <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />;
    if (status === 'warn') return <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />;
    return <XCircle className="w-4 h-4 text-rose-600 shrink-0" />;
  };

  return (
    <Card className="rounded-2xl">
      <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
        <div>
          <CardTitle className="text-base flex items-center gap-2">
            <Activity className="w-4 h-4 text-[#0056a3]" />
            Website QA &amp; Health Check
          </CardTitle>
          <CardDescription className="text-xs">
            Live verification of public API endpoints, media alt text &amp; consent coverage, and published page SEO.
          </CardDescription>
        </div>
        <Button variant="outline" size="sm" onClick={() => void runCheck()} disabled={loading}>
          <RefreshCw className={`w-3.5 h-3.5 mr-1 ${loading ? 'animate-spin' : ''}`} /> Run Check
        </Button>
      </CardHeader>
      <CardContent className="space-y-3">
        {error && (
          <div className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-900">{error}</div>
        )}
        {data && (
          <>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <Badge className="bg-emerald-100 text-emerald-900 border border-emerald-300">{data.summary.passed} Passed</Badge>
              <Badge className="bg-amber-100 text-amber-900 border border-amber-300">{data.summary.warnings} Warnings</Badge>
              <Badge className="bg-rose-100 text-rose-900 border border-rose-300">{data.summary.failed} Failed</Badge>
              <span className="text-[11px] text-muted-foreground ml-auto">
                Last checked: {new Date(data.checkedAt).toLocaleString('en-IN')}
              </span>
            </div>
            <div className="space-y-2">
              {data.checks.map((c) => (
                <div key={c.id} className="flex items-start justify-between gap-2 rounded-xl border p-2.5 text-xs">
                  <div className="flex items-start gap-2 min-w-0">
                    {iconFor(c.status)}
                    <div className="min-w-0">
                      <div className="font-bold flex items-center gap-2">
                        <span>{c.label}</span>
                        <Badge variant="outline" className="text-[10px]">{c.category}</Badge>
                      </div>
                      <div className="text-[11px] text-muted-foreground break-all">{c.detail}</div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
