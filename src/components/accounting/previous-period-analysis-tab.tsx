'use client';

import * as React from 'react';
import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { useAccountingRequest } from '@/hooks/use-accounting-request';
import { 
  History, 
  RefreshCw, 
  ArrowRight, 
  Search, 
  Scale, 
  GitCompare, 
  CheckCircle2, 
  AlertTriangle,
  FileText,
  Calendar,
  Sparkles
} from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

interface PreviousPeriodAnalysisTabProps {
  branchId: string;
}

export function PreviousPeriodAnalysisTab({ branchId }: PreviousPeriodAnalysisTabProps) {
  const { toast } = useToast();
  const authorizedFetch = useAccountingRequest();
  const [isLoading, setIsLoading] = useState(false);
  const [basePeriod, setBasePeriod] = useState('2026-10');
  const [compPeriod, setCompPeriod] = useState('2026-09');

  const [analysisData, setAnalysisData] = useState<any>(null);

  // Side-by-side transaction difference tool state
  const [eventIdA, setEventIdA] = useState('');
  const [eventIdB, setEventIdB] = useState('');
  const [isComparingEvents, setIsComparingEvents] = useState(false);
  const [comparisonResult, setComparisonResult] = useState<any>(null);

  const fetchPeriodAnalysis = async () => {
    setIsLoading(true);
    try {
      const baseFrom = `${basePeriod}-01`;
      const [baseYear, baseMonth] = basePeriod.split('-').map(Number);
      const baseLastDay = new Date(Date.UTC(baseYear, baseMonth, 0)).getUTCDate();
      const baseTo = `${basePeriod}-${String(baseLastDay).padStart(2, '0')}`;
      const compFrom = `${compPeriod}-01`;
      const [compYear, compMonth] = compPeriod.split('-').map(Number);
      const compLastDay = new Date(Date.UTC(compYear, compMonth, 0)).getUTCDate();
      const compTo = `${compPeriod}-${String(compLastDay).padStart(2, '0')}`;

      const url = `/api/accounting/period-analysis?branchId=${branchId || 'all'}&baseFrom=${baseFrom}&baseTo=${baseTo}&compFrom=${compFrom}&compTo=${compTo}`;
      const res = await authorizedFetch(url);
      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          setAnalysisData(data.analysis);
        }
      }
    } catch (err) {
      console.error('Failed to load period comparison', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchPeriodAnalysis();
  }, [basePeriod, compPeriod, branchId, authorizedFetch]);

  const handleCompareTransactions = async () => {
    if (!eventIdA.trim() || !eventIdB.trim()) {
      toast({
        title: 'Event IDs Required',
        description: 'Please enter two transaction event IDs to compare.',
        variant: 'destructive',
      });
      return;
    }

    setIsComparingEvents(true);
    try {
      const res = await authorizedFetch(`/api/accounting/period-analysis?eventIdA=${encodeURIComponent(eventIdA.trim())}&eventIdB=${encodeURIComponent(eventIdB.trim())}`);
      const data = await res.json();
      if (data.success) {
        setComparisonResult(data.comparison);
      } else {
        toast({
          title: 'Comparison Failed',
          description: data.error || 'Could not load both events.',
          variant: 'destructive',
        });
      }
    } catch (err: unknown) {
      toast({
        title: 'Network Error',
        description: (err instanceof Error ? err.message : String(err)),
        variant: 'destructive',
      });
    } finally {
      setIsComparingEvents(false);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      
      {/* Top Configuration Bar */}
      <Card className="rounded-3xl border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Badge className="bg-indigo-600 text-white font-mono text-[10px]">PREVIOUS-PERIOD AUDIT</Badge>
              <span className="text-xs text-slate-500 font-mono">Verifiable Aggregation</span>
            </div>
            <h2 className="text-lg font-black text-slate-900 mt-1">Multi-Period Accounting &amp; Rule Analysis</h2>
            <p className="text-xs text-slate-600">
              Deterministic comparison across fiscal months or years: mapping usage, auto-posting success, and rule evolution. Zero AI speculation.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 text-xs font-bold">
              <span className="text-slate-500">Base:</span>
              <Select value={basePeriod} onValueChange={setBasePeriod}>
                <SelectTrigger className="w-[130px] h-9 rounded-xl font-bold border-slate-200 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="2026-10">Oct 2026</SelectItem>
                  <SelectItem value="2026-09">Sep 2026</SelectItem>
                  <SelectItem value="2026-08">Aug 2026</SelectItem>
                  <SelectItem value="2026-07">Jul 2026</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center gap-2 text-xs font-bold">
              <span className="text-slate-500">Compare With:</span>
              <Select value={compPeriod} onValueChange={setCompPeriod}>
                <SelectTrigger className="w-[130px] h-9 rounded-xl font-bold border-slate-200 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="2026-09">Sep 2026</SelectItem>
                  <SelectItem value="2026-08">Aug 2026</SelectItem>
                  <SelectItem value="2026-07">Jul 2026</SelectItem>
                  <SelectItem value="2026-06">Jun 2026</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <Button
              variant="outline"
              size="sm"
              onClick={fetchPeriodAnalysis}
              className="h-9 rounded-xl font-bold text-xs gap-1.5 border-slate-200"
            >
              <RefreshCw className={`h-3 w-3 ${isLoading ? 'animate-spin' : ''}`} /> Run Comparison
            </Button>
          </div>
        </div>
      </Card>

      {/* Comparison Metrics Grid */}
      {analysisData && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Card className="rounded-2xl border-slate-200 bg-white p-5 shadow-xs space-y-3">
            <div className="flex items-center justify-between border-b pb-2">
              <span className="text-xs font-black uppercase text-slate-500">Event Volume</span>
              <Badge variant="outline" className="text-[10px] font-mono">Total Recorded</Badge>
            </div>
            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between font-bold">
                <span className="text-slate-600">Base Period ({analysisData.basePeriod.label}):</span>
                <span className="text-slate-900">{analysisData.basePeriod.total} events</span>
              </div>
              <div className="flex justify-between font-bold">
                <span className="text-slate-600">Comparison ({analysisData.comparisonPeriod.label}):</span>
                <span className="text-slate-900">{analysisData.comparisonPeriod.total} events</span>
              </div>
              <div className="pt-2 border-t flex justify-between font-black text-indigo-700">
                <span>Variance:</span>
                <span>{analysisData.variance.eventsChange >= 0 ? `+${analysisData.variance.eventsChange}` : analysisData.variance.eventsChange} events</span>
              </div>
            </div>
          </Card>

          <Card className="rounded-2xl border-slate-200 bg-white p-5 shadow-xs space-y-3">
            <div className="flex items-center justify-between border-b pb-2">
              <span className="text-xs font-black uppercase text-slate-500">Auto-Post Rate</span>
              <Badge variant="outline" className="text-[10px] font-mono">Engine Success</Badge>
            </div>
            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between font-bold">
                <span className="text-slate-600">Base Period:</span>
                <span className="text-emerald-700">{analysisData.basePeriod.autoPostedRate}%</span>
              </div>
              <div className="flex justify-between font-bold">
                <span className="text-slate-600">Comparison Period:</span>
                <span className="text-slate-700">{analysisData.comparisonPeriod.autoPostedRate}%</span>
              </div>
              <div className="pt-2 border-t flex justify-between font-black text-emerald-700">
                <span>Delta:</span>
                <span>{analysisData.variance.successRateDelta >= 0 ? `+${analysisData.variance.successRateDelta}%` : `${analysisData.variance.successRateDelta}%`}</span>
              </div>
            </div>
          </Card>

          <Card className="rounded-2xl border-slate-200 bg-white p-5 shadow-xs space-y-3">
            <div className="flex items-center justify-between border-b pb-2">
              <span className="text-xs font-black uppercase text-slate-500">Financial Volume</span>
              <Badge variant="outline" className="text-[10px] font-mono">Journal Value</Badge>
            </div>
            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between font-bold">
                <span className="text-slate-600">Base Period:</span>
                <span className="text-slate-900">₹{analysisData.basePeriod.totalVolume.toLocaleString('en-IN')}</span>
              </div>
              <div className="flex justify-between font-bold">
                <span className="text-slate-600">Comparison Period:</span>
                <span className="text-slate-900">₹{analysisData.comparisonPeriod.totalVolume.toLocaleString('en-IN')}</span>
              </div>
              <div className="pt-2 border-t flex justify-between font-black text-indigo-700">
                <span>Difference:</span>
                <span>₹{analysisData.variance.volumeChange.toLocaleString('en-IN')}</span>
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* Tool: "Why did this transaction post differently?" */}
      <Card className="rounded-3xl border-slate-200 bg-white shadow-sm overflow-hidden">
        <CardHeader className="bg-slate-50/70 border-b border-slate-100 p-5">
          <div className="flex items-center gap-2">
            <Badge className="bg-amber-600 text-white font-mono text-[10px]">TRANSACTION DIFF SENTINEL</Badge>
            <span className="text-xs text-slate-500 font-mono">Deterministic Comparative Trace</span>
          </div>
          <CardTitle className="text-lg font-black text-slate-900 mt-1">
            &quot;Why did this transaction post differently?&quot; Inspector
          </CardTitle>
          <CardDescription className="text-xs text-slate-600">
            Compare two historical source events side-by-side to understand rule version drift, mapping variations, or approval differences.
          </CardDescription>
        </CardHeader>

        <CardContent className="p-5 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="text-[10px] font-bold uppercase text-slate-500">Historical Event ID A (e.g. EVT-FEE-001)</label>
              <Input
                placeholder="Enter first event ID..."
                value={eventIdA}
                onChange={(e) => setEventIdA(e.target.value)}
                className="mt-1 h-9 rounded-xl font-mono text-xs"
              />
            </div>
            <div>
              <label className="text-[10px] font-bold uppercase text-slate-500">Historical Event ID B (e.g. EVT-FEE-002)</label>
              <Input
                placeholder="Enter second event ID..."
                value={eventIdB}
                onChange={(e) => setEventIdB(e.target.value)}
                className="mt-1 h-9 rounded-xl font-mono text-xs"
              />
            </div>
          </div>

          <Button
            onClick={handleCompareTransactions}
            disabled={isComparingEvents}
            className="h-9 px-4 rounded-xl font-bold text-xs bg-indigo-600 hover:bg-indigo-700 text-white gap-1.5"
          >
            <GitCompare className="h-3.5 w-3.5" />
            {isComparingEvents ? 'Analyzing Postings...' : 'Analyze Structural Differences'}
          </Button>

          {/* Comparison Output */}
          {comparisonResult && (
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3 mt-4 text-xs">
              <div className="flex items-center justify-between border-b pb-2">
                <span className="font-black text-slate-900">Analysis Verdict:</span>
                <Badge variant="outline" className="border-indigo-300 text-indigo-700 font-mono">
                  {comparisonResult.verdict}
                </Badge>
              </div>

              {comparisonResult.differences.length === 0 ? (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 font-bold">
                  Both transactions were processed with identical rules, identical account heads, and balanced debit/credit line structures.
                </div>
              ) : (
                <div className="space-y-2">
                  {comparisonResult.differences.map((diff: any, idx: number) => (
                    <div key={idx} className="p-3 rounded-xl bg-white border border-slate-200 space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-bold text-slate-900 uppercase text-[11px]">{diff.field}</span>
                        <span className="text-[10px] text-slate-500 font-medium">{diff.explanation}</span>
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-[11px] font-mono pt-1">
                        <div className="p-2 rounded-lg bg-slate-100 text-slate-700 truncate">
                          Event A: {JSON.stringify(diff.eventAValue)}
                        </div>
                        <div className="p-2 rounded-lg bg-amber-50 text-amber-900 truncate">
                          Event B: {JSON.stringify(diff.eventBValue)}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

    </div>
  );
}
