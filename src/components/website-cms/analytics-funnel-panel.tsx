'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { BarChart3, RefreshCw } from 'lucide-react';

interface FunnelStep {
  stage: string;
  label: string;
  count: number;
  sharePercent: number;
}

interface AnalyticsData {
  metrics: {
    totalEnquiries: number;
    confirmedAdmissions: number;
    conversionRate: number;
    activeCampaignsCount: number;
  };
  funnel: FunnelStep[];
  topSources: Array<{ source: string; count: number }>;
  topCampaigns: Array<{ campaign: string; count: number }>;
}

interface Props {
  schoolSlug?: string;
  getAuthToken: () => Promise<string | null>;
}

export function AnalyticsFunnelPanel({ schoolSlug = 'baba-ajapal-singh', getAuthToken }: Props) {
  const [data, setData] = React.useState<AnalyticsData | null>(null);
  const [loading, setLoading] = React.useState(false);

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const token = await getAuthToken();
      if (!token) return;
      const res = await fetch(
        `/api/website-cms/analytics?school=${encodeURIComponent(schoolSlug)}`,
        { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' }
      );
      const json = await res.json();
      if (res.ok && json?.success) {
        setData({
          metrics: json.metrics,
          funnel: Array.isArray(json.funnel) ? json.funnel : [],
          topSources: Array.isArray(json.topSources) ? json.topSources : [],
          topCampaigns: Array.isArray(json.topCampaigns) ? json.topCampaigns : [],
        });
      }
    } catch {
      // non-blocking
    } finally {
      setLoading(false);
    }
  }, [getAuthToken, schoolSlug]);

  React.useEffect(() => {
    void load();
  }, [load]);

  return (
    <Card className="rounded-2xl">
      <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
        <div>
          <CardTitle className="text-base flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[#0056a3]" />
            Admission Conversion Funnel &amp; Source Analytics
          </CardTitle>
          <CardDescription className="text-xs">
            Live funnel metrics calculated strictly from real enquiry CRM records and UTM attribution (no synthetic visitor data).
          </CardDescription>
        </div>
        <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}>
          <RefreshCw className={`w-3.5 h-3.5 mr-1 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </Button>
      </CardHeader>
      <CardContent className="space-y-4">
        {data && (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              <div className="rounded-xl border p-3">
                <div className="text-muted-foreground text-[11px]">Total Enquiries</div>
                <div className="text-xl font-black">{data.metrics.totalEnquiries}</div>
              </div>
              <div className="rounded-xl border p-3">
                <div className="text-muted-foreground text-[11px]">Confirmed</div>
                <div className="text-xl font-black text-emerald-700">{data.metrics.confirmedAdmissions}</div>
              </div>
              <div className="rounded-xl border p-3">
                <div className="text-muted-foreground text-[11px]">Conversion Rate</div>
                <div className="text-xl font-black text-[#0056a3]">{data.metrics.conversionRate}%</div>
              </div>
              <div className="rounded-xl border p-3">
                <div className="text-muted-foreground text-[11px]">Tracked Campaigns</div>
                <div className="text-xl font-black">{data.metrics.activeCampaignsCount}</div>
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-bold">Pipeline Funnel</div>
              {data.funnel.map((step) => (
                <div key={step.stage} className="space-y-1 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-medium">{step.label}</span>
                    <span className="text-muted-foreground font-mono">{step.count} ({step.sharePercent}%)</span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div className="h-full rounded-full bg-[#0056a3]" style={{ width: `${Math.max(step.sharePercent, step.count > 0 ? 4 : 0)}%` }} />
                  </div>
                </div>
              ))}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border p-3 space-y-2">
                <div className="text-xs font-bold">Top Traffic Sources</div>
                {data.topSources.length === 0 ? (
                  <p className="text-[11px] text-muted-foreground">No source data yet.</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {data.topSources.map((s) => (
                      <Badge key={s.source} variant="outline" className="text-[10px]">
                        {s.source}: {s.count}
                      </Badge>
                    ))}
                  </div>
                )}
              </div>
              <div className="rounded-xl border p-3 space-y-2">
                <div className="text-xs font-bold">Top UTM Campaigns</div>
                {data.topCampaigns.length === 0 ? (
                  <p className="text-[11px] text-muted-foreground">No UTM-attributed enquiries yet.</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {data.topCampaigns.map((c) => (
                      <Badge key={c.campaign} variant="outline" className="text-[10px] font-mono">
                        {c.campaign}: {c.count}
                      </Badge>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
