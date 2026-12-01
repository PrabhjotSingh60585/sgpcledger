'use client';

import * as React from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { BarChart3, Download, FileSpreadsheet, GraduationCap, Lightbulb } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { computeAcademicAnalytics5, type BankQuestion5 } from '@/lib/academics/examination-engine-5';
import { exportDateSheetPdf } from '@/lib/academics/exam-pdf-engine';

interface ExamAnalyticsWorkspaceProps {
  exams: any[];
  marks: any[];
  questions: BankQuestion5[];
}

export function ExamAnalyticsWorkspace({ exams, marks, questions }: ExamAnalyticsWorkspaceProps) {
  const analytics = React.useMemo(
    () => computeAcademicAnalytics5({ exams, marks, questions }),
    [exams, marks, questions]
  );

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <Card className="rounded-2xl">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Institutional Average</p>
            <p className="text-3xl font-black">{analytics.overallAveragePct}%</p>
            <p className="text-[11px] text-muted-foreground">Across {analytics.totalEvaluated} evaluated entries</p>
          </CardContent>
        </Card>
        <Card className="rounded-2xl">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Overall Pass Rate</p>
            <p className="text-3xl font-black">{analytics.passRatePct}%</p>
            <p className="text-[11px] text-muted-foreground">Based on recorded marks</p>
          </CardContent>
        </Card>
        <Card className="rounded-2xl">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Remedial Alerts</p>
            <p className="text-3xl font-black">{analytics.remedialRecommendations.length}</p>
            <p className="text-[11px] text-muted-foreground">Actionable academic interventions</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="rounded-2xl">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <BarChart3 className="h-4 w-4 text-primary" /> Class-wise Average &amp; Pass Rate (%)
            </CardTitle>
            <CardDescription>Real-time performance aggregated from saved marks registers.</CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            {analytics.byClass.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={analytics.byClass}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                  <XAxis dataKey="className" fontSize={11} />
                  <YAxis domain={[0, 100]} fontSize={11} />
                  <Tooltip />
                  <Bar dataKey="avgPct" name="Average %" fill="#102D50" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="passRatePct" name="Pass Rate %" fill="#D4A843" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
                Record student marks in Evaluation to view class-wise charts.
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="rounded-2xl">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <GraduationCap className="h-4 w-4 text-primary" /> Subject &amp; Chapter Question Bank Coverage
            </CardTitle>
            <CardDescription>Question bank distribution and subject-wise averages.</CardDescription>
          </CardHeader>
          <CardContent className="max-h-72 space-y-2 overflow-y-auto">
            {analytics.bySubject.map((s) => (
              <div key={s.subject} className="flex items-center justify-between rounded-xl border p-2.5 text-xs">
                <div>
                  <p className="font-bold">{s.subject}</p>
                  <p className="text-muted-foreground">{s.exams} examination(s)</p>
                </div>
                <div className="flex gap-2">
                  <Badge variant="outline">Avg: {s.avgPct}%</Badge>
                  <Badge>{s.passRatePct}% Pass</Badge>
                </div>
              </div>
            ))}
            {analytics.byChapterCoverage.map((ch) => (
              <div key={ch.chapter} className="flex items-center justify-between rounded-xl border bg-muted/30 p-2.5 text-xs">
                <span>
                  <b>{ch.chapter}</b> · {ch.questionCount} questions
                </span>
                <Badge variant="secondary">{ch.totalMarks} marks total</Badge>
              </div>
            ))}
            {!analytics.bySubject.length && !analytics.byChapterCoverage.length && (
              <p className="py-8 text-center text-xs text-muted-foreground">No subject or chapter data available yet.</p>
            )}
          </CardContent>
        </Card>
      </div>

      <Card className="rounded-2xl">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Lightbulb className="h-4 w-4 text-amber-500" /> Remedial Teaching Recommendations
          </CardTitle>
          <CardDescription>
            Automatically generated from below-pass subjects and low-scoring student cohorts.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {analytics.remedialRecommendations.map((rec, idx) => (
            <div key={idx} className="flex flex-col gap-1 rounded-xl border p-3 text-xs sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <Badge variant={rec.priority === 'High' ? 'destructive' : 'secondary'}>{rec.priority}</Badge>
                  <Badge variant="outline">{rec.scope}</Badge>
                  <span className="font-bold text-sm">{rec.target}</span>
                  <span className="text-muted-foreground">({rec.metric})</span>
                </div>
                <p className="mt-1 text-muted-foreground">{rec.recommendation}</p>
              </div>
            </div>
          ))}
          {!analytics.remedialRecommendations.length && (
            <p className="py-6 text-center text-xs text-muted-foreground">
              No remedial interventions triggered based on current marks.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

interface ExamReportsLibraryProps {
  exams: any[];
  marks: any[];
  timetableRows: any[];
  incidents: any[];
  conductLogs: any[];
  onExportActiveMarksCsv: () => void;
  activeExam: any;
}

function downloadCsv(filename: string, rows: Array<Array<string | number | null | undefined>>) {
  const csv = rows
    .map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','))
    .join('\r\n');
  const url = URL.createObjectURL(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function ExamReportsLibrary({
  exams,
  marks,
  timetableRows,
  incidents,
  conductLogs,
  onExportActiveMarksCsv,
  activeExam,
}: ExamReportsLibraryProps) {
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      <Card className="rounded-2xl">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <FileSpreadsheet className="h-4 w-4 text-primary" /> Active Exam Marks Register
          </CardTitle>
          <CardDescription>Export marks, attendance &amp; pass status for the selected exam.</CardDescription>
        </CardHeader>
        <CardContent>
          <Button className="w-full" disabled={!activeExam} onClick={onExportActiveMarksCsv}>
            <Download className="mr-2 h-4 w-4" /> Export Marks CSV
          </Button>
        </CardContent>
      </Card>

      <Card className="rounded-2xl">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Download className="h-4 w-4 text-primary" /> Official Date Sheet PDF
          </CardTitle>
          <CardDescription>Download A4 formatted examination timetable ({timetableRows.length} entries).</CardDescription>
        </CardHeader>
        <CardContent>
          <Button
            className="w-full"
            variant="outline"
            disabled={!timetableRows.length}
            onClick={() => void exportDateSheetPdf(timetableRows)}
          >
            <Download className="mr-2 h-4 w-4" /> Download Date Sheet PDF
          </Button>
        </CardContent>
      </Card>

      <Card className="rounded-2xl">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <FileSpreadsheet className="h-4 w-4 text-primary" /> Consolidated Branch Marks CSV
          </CardTitle>
          <CardDescription>All recorded examination marks across this branch ({marks.length} rows).</CardDescription>
        </CardHeader>
        <CardContent>
          <Button
            className="w-full"
            variant="outline"
            disabled={!marks.length}
            onClick={() =>
              downloadCsv('SGPC_Consolidated_Exam_Marks.csv', [
                ['Exam ID', 'Student', 'Class', 'Subject', 'Attendance', 'Marks', 'Status'],
                ...marks.map((m) => [
                  m.examId,
                  m.studentName,
                  m.className,
                  m.subject,
                  m.attendanceStatus,
                  m.marks ?? '',
                  m.status,
                ]),
              ])
            }
          >
            <Download className="mr-2 h-4 w-4" /> Export Consolidated CSV
          </Button>
        </CardContent>
      </Card>

      <Card className="rounded-2xl">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <FileSpreadsheet className="h-4 w-4 text-primary" /> Conduct &amp; Booklet Custody Log
          </CardTitle>
          <CardDescription>Room-wise attendance and answer booklet reconciliation ({conductLogs.length} logs).</CardDescription>
        </CardHeader>
        <CardContent>
          <Button
            className="w-full"
            variant="outline"
            disabled={!conductLogs.length}
            onClick={() =>
              downloadCsv('SGPC_Exam_Conduct_Booklets.csv', [
                ['Exam', 'Class', 'Room', 'Invigilator', 'Present', 'Absent', 'Issued', 'Collected', 'Remarks'],
                ...conductLogs.map((l) => [
                  l.examName,
                  l.className,
                  l.roomName,
                  l.invigilator,
                  l.presentCount,
                  l.absentCount,
                  l.issuedBooklets,
                  l.collectedBooklets,
                  l.remarks,
                ]),
              ])
            }
          >
            <Download className="mr-2 h-4 w-4" /> Export Conduct CSV
          </Button>
        </CardContent>
      </Card>

      <Card className="rounded-2xl">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <FileSpreadsheet className="h-4 w-4 text-primary" /> Examination Incident Audit
          </CardTitle>
          <CardDescription>Export all logged examination incidents ({incidents.length} records).</CardDescription>
        </CardHeader>
        <CardContent>
          <Button
            className="w-full"
            variant="outline"
            disabled={!incidents.length}
            onClick={() =>
              downloadCsv('SGPC_Exam_Incidents.csv', [
                ['Exam', 'Category', 'Severity', 'Student', 'Room', 'Description', 'Action Taken'],
                ...incidents.map((i) => [
                  i.examName,
                  i.category,
                  i.severity,
                  i.studentName,
                  i.roomName,
                  i.description,
                  i.actionTaken,
                ]),
              ])
            }
          >
            <Download className="mr-2 h-4 w-4" /> Export Incidents CSV
          </Button>
        </CardContent>
      </Card>

      <Card className="rounded-2xl">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <FileSpreadsheet className="h-4 w-4 text-primary" /> Examination Register Summary
          </CardTitle>
          <CardDescription>Master list of all scheduled/published exams ({exams.length} exams).</CardDescription>
        </CardHeader>
        <CardContent>
          <Button
            className="w-full"
            variant="outline"
            disabled={!exams.length}
            onClick={() =>
              downloadCsv('SGPC_Examination_Register.csv', [
                ['Name', 'Type', 'Session', 'Class', 'Subject', 'Date', 'Max Marks', 'Pass Marks', 'Status'],
                ...exams.map((e) => [
                  e.name,
                  e.type,
                  e.academicYear,
                  e.className,
                  e.subject,
                  e.examDate,
                  e.maxMarks,
                  e.passMarks,
                  e.status,
                ]),
              ])
            }
          >
            <Download className="mr-2 h-4 w-4" /> Export Register CSV
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
