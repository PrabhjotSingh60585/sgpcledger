'use client';
import * as React from 'react';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

type Branch = { branchId: string; assessments: number; passRate: number; averagePercentage: number };
type Gap = { studentId: string; studentName: string; branchId: string; classId: string; assessments: number; failedAssessments: number; averagePercentage: number };
type Report = { branches: Branch[]; gaps: Gap[]; publishedResultCount: number; masteryRecordCount: number; truncated: boolean; note: string };

export function AcademicPerformanceDashboard({ branchId }: { branchId: string }) {
  const { currentUser } = useData();
  const [report, setReport] = React.useState<Report | null>(null);
  const [error, setError] = React.useState('');
  const [loading, setLoading] = React.useState(false);
  const refresh = React.useCallback(async () => {
    if (!currentUser) return;
    setLoading(true); setError('');
    try {
      const token = await currentUser.getIdToken();
      const scope = branchId && branchId !== 'ALL' ? '?branchId=' + encodeURIComponent(branchId) : '';
      const response = await fetch('/api/academics/performance' + scope, { headers: { Authorization: 'Bearer ' + token }, cache: 'no-store' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Unable to load academic performance.');
      setReport(data as Report);
    } catch (e: unknown) { setError((e instanceof Error ? e.message : String(e)) || 'Unable to load academic performance.'); }
    finally { setLoading(false); }
  }, [currentUser, branchId]);
  React.useEffect(() => { void refresh(); }, [refresh]);
  return <div className="space-y-4">
    <div className="flex items-center justify-between gap-3"><div><h2 className="text-xl font-bold">Academic Performance & Learning Gaps</h2><p className="text-sm text-muted-foreground">Published examinations only; branch-scoped, read-only indicators.</p></div><Button variant="outline" disabled={loading} onClick={() => void refresh()}>{loading ? 'Loading…' : 'Refresh'}</Button></div>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    {report && <>
      {report.truncated && <p role="alert" className="text-sm text-amber-700">Partial data: more than 500 records exist in at least one source. Figures below are not institution-wide totals.</p>}
      <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
        <Card><CardHeader><CardDescription>Published result rows analyzed</CardDescription><CardTitle>{report.publishedResultCount}</CardTitle></CardHeader></Card>
        <Card><CardHeader><CardDescription>Students needing review</CardDescription><CardTitle>{report.gaps.length}</CardTitle></CardHeader></Card>
        <Card><CardHeader><CardDescription>Concept mastery records sampled</CardDescription><CardTitle>{report.masteryRecordCount}</CardTitle></CardHeader></Card>
      </div>
      {report.publishedResultCount === 0 && <Card><CardContent className="py-6 text-sm text-muted-foreground">
        No published examination results are available for this scope yet. Publish results from the Examination Centre Results workspace, then refresh this tab.
      </CardContent></Card>}
      <Card><CardHeader><CardTitle>Branch performance</CardTitle></CardHeader><CardContent><div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="text-left"><th className="p-2">Branch</th><th className="p-2">Assessments</th><th className="p-2">Pass rate</th><th className="p-2">Average</th></tr></thead><tbody>{report.branches.map(b => <tr className="border-t" key={b.branchId}><td className="p-2">{b.branchId}</td><td className="p-2">{b.assessments}</td><td className="p-2">{b.passRate}%</td><td className="p-2">{b.averagePercentage}%</td></tr>)}</tbody></table></div></CardContent></Card>
      <Card><CardHeader><CardTitle>Learning-gap review queue</CardTitle><CardDescription>Below 50% average or at least one failed published assessment. Teacher review is required before interventions.</CardDescription></CardHeader><CardContent><div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="text-left"><th className="p-2">Student</th><th className="p-2">Branch / Class</th><th className="p-2">Average</th><th className="p-2">Failed</th></tr></thead><tbody>{report.gaps.map(g => <tr className="border-t" key={g.branchId + ':' + g.studentId}><td className="p-2">{g.studentName || g.studentId}</td><td className="p-2">{g.branchId} / {g.classId}</td><td className="p-2">{g.averagePercentage}%</td><td className="p-2"><Badge variant="outline">{g.failedAssessments} / {g.assessments}</Badge></td></tr>)}</tbody></table></div></CardContent></Card>
      <p className="text-xs text-muted-foreground">{report.note}</p>
    </>}
  </div>;
}
