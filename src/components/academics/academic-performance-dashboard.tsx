'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  BarChart3,
  Trophy,
  Award,
  FileSpreadsheet,
  TrendingUp,
  Download,
  RefreshCw,
} from 'lucide-react';
import { StudentRankingHub } from './student-ranking-hub';

type Branch = { branchId: string; assessments: number; passRate: number; averagePercentage: number };
type Gap = {
  studentId: string;
  studentName: string;
  branchId: string;
  classId: string;
  assessments: number;
  failedAssessments: number;
  averagePercentage: number;
};
type Report = {
  branches: Branch[];
  gaps: Gap[];
  publishedResultCount: number;
  masteryRecordCount: number;
  truncated: boolean;
  note: string;
};

type PerformanceSubTab = 'overview' | 'student-performance' | 'ranking' | 'awards' | 'reports';

export function AcademicPerformanceDashboard({ branchId }: { branchId: string }) {
  const { currentUser } = useData();
  const [subTab, setSubTab] = React.useState<PerformanceSubTab>('overview');
  const [report, setReport] = React.useState<Report | null>(null);
  const [error, setError] = React.useState('');
  const [loading, setLoading] = React.useState(false);
  const [searchQuery, setSearchQuery] = React.useState('');
  const [classFilter, setClassFilter] = React.useState('ALL');

  const refresh = React.useCallback(async () => {
    if (!currentUser) return;
    setLoading(true);
    setError('');
    try {
      const token = await currentUser.getIdToken();
      const scope = branchId && branchId !== 'ALL' ? '?branchId=' + encodeURIComponent(branchId) : '';
      const response = await fetch('/api/academics/performance' + scope, {
        headers: { Authorization: 'Bearer ' + token },
        cache: 'no-store',
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Unable to load academic performance.');
      setReport(data as Report);
    } catch (e: unknown) {
      setError((e instanceof Error ? e.message : String(e)) || 'Unable to load academic performance.');
    } finally {
      setLoading(false);
    }
  }, [currentUser, branchId]);

  React.useEffect(() => {
    void refresh();
  }, [refresh]);

  const availableClasses = React.useMemo(() => {
    if (!report) return [];
    return Array.from(new Set(report.gaps.map((g) => g.classId).filter(Boolean))).sort();
  }, [report]);

  const filteredGaps = React.useMemo(() => {
    if (!report) return [];
    const q = searchQuery.trim().toLowerCase();
    return report.gaps.filter((g) => {
      if (classFilter !== 'ALL' && g.classId !== classFilter) return false;
      if (!q) return true;
      return (
        String(g.studentName || '').toLowerCase().includes(q) ||
        String(g.studentId || '').toLowerCase().includes(q) ||
        String(g.classId || '').toLowerCase().includes(q)
      );
    });
  }, [report, searchQuery, classFilter]);

  const handleExportCsv = () => {
    if (!report) return;
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = [
      ['Student Name', 'Student ID', 'Branch', 'Class', 'Assessments', 'Failed', 'Average %'],
      ...filteredGaps.map((g) => [
        g.studentName || g.studentId,
        g.studentId,
        g.branchId,
        g.classId,
        g.assessments,
        g.failedAssessments,
        g.averagePercentage,
      ]),
    ];
    const csv = rows.map((r) => r.map(esc).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `academic-performance-${branchId || 'all'}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold tracking-tight">Unified Performance Centre</h2>
          <p className="text-sm text-muted-foreground">
            Published examination performance, merit ranking, and extracurricular awards in one workspace.
          </p>
        </div>
        <Button variant="outline" size="sm" disabled={loading} onClick={() => void refresh()} className="gap-1.5 shrink-0">
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          {loading ? 'Loading…' : 'Refresh Data'}
        </Button>
      </div>

      <Tabs value={subTab} onValueChange={(v) => setSubTab(v as PerformanceSubTab)} className="space-y-4">
        <TabsList className="h-auto w-full flex flex-wrap justify-start gap-1 rounded-xl bg-slate-100 dark:bg-slate-900 p-1 border border-slate-200 dark:border-slate-800">
          <TabsTrigger value="overview" className="text-xs font-semibold gap-1.5 rounded-lg data-[state=active]:bg-white dark:data-[state=active]:bg-slate-800">
            <BarChart3 className="h-3.5 w-3.5" /> Performance Overview
          </TabsTrigger>
          <TabsTrigger value="student-performance" className="text-xs font-semibold gap-1.5 rounded-lg data-[state=active]:bg-white dark:data-[state=active]:bg-slate-800">
            <TrendingUp className="h-3.5 w-3.5" /> Student Performance
          </TabsTrigger>
          <TabsTrigger value="ranking" className="text-xs font-semibold gap-1.5 rounded-lg data-[state=active]:bg-white dark:data-[state=active]:bg-slate-800">
            <Trophy className="h-3.5 w-3.5" /> Student Ranking
          </TabsTrigger>
          <TabsTrigger value="awards" className="text-xs font-semibold gap-1.5 rounded-lg data-[state=active]:bg-white dark:data-[state=active]:bg-slate-800">
            <Award className="h-3.5 w-3.5" /> Awards &amp; Achievements
          </TabsTrigger>
          <TabsTrigger value="reports" className="text-xs font-semibold gap-1.5 rounded-lg data-[state=active]:bg-white dark:data-[state=active]:bg-slate-800">
            <FileSpreadsheet className="h-3.5 w-3.5" /> Performance Reports
          </TabsTrigger>
        </TabsList>

        {error && (
          <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
            {error}
          </p>
        )}

        {/* 1. Performance Overview */}
        <TabsContent value="overview" className="space-y-4 m-0">
          {report ? (
            <>
              {report.truncated && (
                <p role="alert" className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                  Partial data: more than 500 records exist in at least one source. Figures below are not institution-wide totals.
                </p>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <Card>
                  <CardHeader>
                    <CardDescription>Published result rows analyzed</CardDescription>
                    <CardTitle>{report.publishedResultCount}</CardTitle>
                  </CardHeader>
                </Card>
                <Card>
                  <CardHeader>
                    <CardDescription>Students needing review</CardDescription>
                    <CardTitle>{report.gaps.length}</CardTitle>
                  </CardHeader>
                </Card>
                <Card>
                  <CardHeader>
                    <CardDescription>Concept mastery records sampled</CardDescription>
                    <CardTitle>{report.masteryRecordCount}</CardTitle>
                  </CardHeader>
                </Card>
              </div>
              {report.publishedResultCount === 0 && (
                <Card>
                  <CardContent className="py-6 text-sm text-muted-foreground">
                    No published examination results are available for this scope yet. Publish results from the Examination Centre, then refresh this tab.
                  </CardContent>
                </Card>
              )}
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Branch Performance Summary</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="text-left border-b">
                          <th className="p-2">Branch</th>
                          <th className="p-2">Assessments</th>
                          <th className="p-2">Pass Rate</th>
                          <th className="p-2">Average</th>
                        </tr>
                      </thead>
                      <tbody>
                        {report.branches.length === 0 ? (
                          <tr>
                            <td colSpan={4} className="p-4 text-center text-xs text-muted-foreground">
                              No published branch performance records found.
                            </td>
                          </tr>
                        ) : (
                          report.branches.map((b) => (
                            <tr className="border-t" key={b.branchId}>
                              <td className="p-2 font-medium">{b.branchId}</td>
                              <td className="p-2">{b.assessments}</td>
                              <td className="p-2">{b.passRate}%</td>
                              <td className="p-2">{b.averagePercentage}%</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>
              <p className="text-xs text-muted-foreground">{report.note}</p>
            </>
          ) : (
            <Card>
              <CardContent className="py-8 text-center text-sm text-muted-foreground">
                {loading ? 'Loading published examination performance…' : 'No performance data loaded yet.'}
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {/* 2. Student Performance (Learning-Gap Queue with Class & Search Filters) */}
        <TabsContent value="student-performance" className="space-y-4 m-0">
          <Card>
            <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <CardTitle className="text-base">Student Performance &amp; Learning-Gap Queue</CardTitle>
                <CardDescription>
                  Below 50% average or at least one failed published assessment. Teacher review required before interventions.
                </CardDescription>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search student or class..."
                  className="h-8 w-48 text-xs"
                />
                {availableClasses.length > 0 && (
                  <select
                    value={classFilter}
                    onChange={(e) => setClassFilter(e.target.value)}
                    aria-label="Filter by class"
                    className="h-8 rounded-md border bg-background px-2 text-xs font-medium"
                  >
                    <option value="ALL">All Classes</option>
                    {availableClasses.map((cls) => (
                      <option key={cls} value={cls}>{cls}</option>
                    ))}
                  </select>
                )}
              </div>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left border-b">
                      <th className="p-2">Student</th>
                      <th className="p-2">Branch / Class</th>
                      <th className="p-2">Average</th>
                      <th className="p-2">Failed</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredGaps.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="p-6 text-center text-xs text-muted-foreground">
                          No students match the current learning-gap filters.
                        </td>
                      </tr>
                    ) : (
                      filteredGaps.map((g) => (
                        <tr className="border-t" key={g.branchId + ':' + g.studentId}>
                          <td className="p-2 font-medium">{g.studentName || g.studentId}</td>
                          <td className="p-2">{g.branchId} / {g.classId}</td>
                          <td className="p-2">{g.averagePercentage}%</td>
                          <td className="p-2">
                            <Badge variant="outline">{g.failedAssessments} / {g.assessments}</Badge>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* 3. Student Ranking (Reuses existing StudentRankingHub — no duplicate DB!) */}
        <TabsContent value="ranking" className="space-y-3 m-0">
          <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 px-3.5 py-2 text-xs text-indigo-950">
            Academic rankings are computed strictly from published evaluations &amp; examination records. Extracurricular awards never alter academic rank automatically.
          </div>
          <StudentRankingHub />
        </TabsContent>

        {/* 4. Awards & Achievements (Reuses StudentRankingHub's existing awards state/records) */}
        <TabsContent value="awards" className="space-y-3 m-0">
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2 text-xs text-amber-950">
            Awards &amp; Achievements are tracked separately from academic merit ranking and remain linked to individual student profiles.
          </div>
          <StudentRankingHub />
        </TabsContent>

        {/* 5. Performance Reports */}
        <TabsContent value="reports" className="space-y-4 m-0">
          <Card>
            <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <CardTitle className="text-base">Performance Reports &amp; Exports</CardTitle>
                <CardDescription>
                  Export live published-examination summaries and learning-gap lists directly as CSV.
                </CardDescription>
              </div>
              <Button size="sm" variant="outline" disabled={!report || filteredGaps.length === 0} onClick={handleExportCsv} className="gap-1.5">
                <Download className="h-3.5 w-3.5" /> Export CSV ({filteredGaps.length})
              </Button>
            </CardHeader>
            <CardContent className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="rounded-xl border p-3">
                <div className="text-muted-foreground font-semibold">Branch Records</div>
                <div className="text-lg font-bold mt-1">{report?.branches.length ?? 0}</div>
              </div>
              <div className="rounded-xl border p-3">
                <div className="text-muted-foreground font-semibold">Published Rows</div>
                <div className="text-lg font-bold mt-1">{report?.publishedResultCount ?? 0}</div>
              </div>
              <div className="rounded-xl border p-3">
                <div className="text-muted-foreground font-semibold">Filtered Review Rows</div>
                <div className="text-lg font-bold mt-1">{filteredGaps.length}</div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
