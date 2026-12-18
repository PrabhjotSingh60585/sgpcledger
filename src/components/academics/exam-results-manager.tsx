'use client';

import * as React from 'react';
import { collection, doc, onSnapshot, query, where, writeBatch, serverTimestamp } from 'firebase/firestore';
import { useFirestore } from '@/firebase/provider';
import { useData } from '@/context/data-context';
import * as XLSX from 'xlsx';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Download, Loader2, Save } from 'lucide-react';

type Exam = { id: string; examName: string; classId: string; className?: string; subject: string; examDate: string; maxMarks: number; passingMarks: number; branchId: string; academicYear?: string; term?: string; publicationStatus?: string; };
type Result = { id: string; examId: string; branchId: string; studentId: string; studentName: string; admissionNo: string; classId: string; examDate: string; subject: string; examName: string; marksObtained: number; maxMarks: number; passingMarks: number; result: 'Pass' | 'Fail'; remarks?: string; };

export function ExamResultsManager() {
  const db = useFirestore();
  const { students = [], classFees = [], currentUser, currentUserProfile, currentUserRole, selectedUserIdForAdmin } = useData();
  const isInstitutionAdmin = currentUserRole === 'admin' || currentUserRole === 'superadmin';
  const branchId = selectedUserIdForAdmin || currentUserProfile?.branchId || currentUserProfile?.uid || currentUser?.uid || '';
  const [exams, setExams] = React.useState<Exam[]>([]);
  const [results, setResults] = React.useState<Result[]>([]);
  const [selectedExamId, setSelectedExamId] = React.useState('');
  const [marks, setMarks] = React.useState<Record<string, string>>({});
  const [remarks, setRemarks] = React.useState<Record<string, string>>({});
  const [saving, setSaving] = React.useState(false);
  const [message, setMessage] = React.useState('');

  React.useEffect(() => {
    if (!db || !branchId) return;
    const examsQuery = isInstitutionAdmin && !selectedUserIdForAdmin
      ? collection(db, 'academic_exams')
      : query(collection(db, 'academic_exams'), where('branchId', '==', branchId));
    const resultsQuery = isInstitutionAdmin && !selectedUserIdForAdmin
      ? collection(db, 'academic_exam_results')
      : query(collection(db, 'academic_exam_results'), where('branchId', '==', branchId));
    const stopExams = onSnapshot(examsQuery, snapshot => {
      setExams(snapshot.docs.map(item => ({ id: item.id, ...item.data() } as Exam)).sort((a, b) => a.examDate.localeCompare(b.examDate)));
    }, error => setMessage(error.message));
    const stopResults = onSnapshot(resultsQuery, snapshot => {
      setResults(snapshot.docs.map(item => ({ id: item.id, ...item.data() } as Result)));
    }, error => setMessage(error.message));
    return () => { stopExams(); stopResults(); };
  }, [db, branchId, isInstitutionAdmin, selectedUserIdForAdmin]);

  const selectedExam = exams.find(exam => exam.id === selectedExamId) || null;
  const classStudents = React.useMemo(() => selectedExam
    ? students.filter((student: any) => student.classId === selectedExam.classId && String(student.branchId || '') === String(selectedExam.branchId || '') && (!selectedExam.academicYear || !student.academicYear || student.academicYear === selectedExam.academicYear)).slice().sort((a: any, b: any) => (a.name || '').localeCompare(b.name || ''))
    : [], [students, selectedExam]);

  React.useEffect(() => {
    const saved = results.filter(result => result.examId === selectedExamId);
    setMarks(Object.fromEntries(saved.map(result => [result.studentId, String(result.marksObtained)])));
    setRemarks(Object.fromEntries(saved.map(result => [result.studentId, result.remarks || ''])));
  }, [selectedExamId, results]);

  const isDraft = !selectedExam?.publicationStatus || selectedExam.publicationStatus === 'draft';
  const [publishing, setPublishing] = React.useState(false);
  const advancePublication = async () => {
    if (!selectedExam || !currentUser) return;
    const transitions: Record<string, string> = { draft: 'submit', submitted: 'verify', verified: 'approve', approved: 'publish', published: 'lock' };
    const action = transitions[selectedExam.publicationStatus || 'draft'];
    if (!action) return;
    setPublishing(true);
    try {
      const token = await currentUser.getIdToken();
      const response = await fetch('/api/academics/exam-publication', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ examId: selectedExam.id, branchId: selectedExam.branchId, action }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || 'Publication action denied.');
      setMessage(`Examination moved to ${payload.publicationStatus}.`);
    } catch (error: unknown) { setMessage((error instanceof Error ? error.message : String(error)) || 'Publication action failed.'); }
    finally { setPublishing(false); }
  };

  const save = async () => {
    if (!isDraft) { setMessage('Marks are locked after submission.'); return; }
    if (!db || !branchId || !selectedExam || !classStudents.length || (!isInstitutionAdmin && selectedExam.branchId !== branchId)) {
      setMessage('Select an exam with students before saving results.');
      return;
    }
    const entries = classStudents.map((student: any) => ({ student, score: Number(marks[student.id]) }));
    const invalid = entries.find(item => marks[item.student.id] === undefined || marks[item.student.id] === '' || !Number.isFinite(item.score) || item.score < 0 || item.score > selectedExam.maxMarks);
    if (invalid) {
      setMessage('Enter valid marks between 0 and ' + selectedExam.maxMarks + ' for every student.');
      return;
    }
    setSaving(true);
    setMessage('');
    try {
      const batch = writeBatch(db);
      entries.forEach(({ student, score }) => {
        const id = selectedExam.id + '_' + student.id;
        batch.set(doc(db, 'academic_exam_results', id), {
          id, branchId: selectedExam.branchId || branchId, examId: selectedExam.id, examName: selectedExam.examName,
          subject: selectedExam.subject, examDate: selectedExam.examDate,
          academicYear: selectedExam.academicYear || '', term: selectedExam.term || '',
          studentId: student.id, studentName: student.name || '', admissionNo: student.admissionNo || '',
          classId: selectedExam.classId,
          className: selectedExam.className || classFees.find((item: any) => item.id === selectedExam.classId)?.name || '',
          marksObtained: score, maxMarks: selectedExam.maxMarks, passingMarks: selectedExam.passingMarks,
          percentage: Math.round(score / selectedExam.maxMarks * 10000) / 100,
          result: score >= selectedExam.passingMarks ? 'Pass' : 'Fail',
          remarks: remarks[student.id] || '', updatedBy: currentUser?.uid || '', updatedAt: serverTimestamp(),
        }, { merge: true });
      });
      await batch.commit();
      setMessage('Saved results for ' + entries.length + ' students.');
    } catch (error: unknown) {
      setMessage((error instanceof Error ? error.message : String(error)) || 'Could not save results. Check Firestore permissions.');
    } finally { setSaving(false); }
  };

  const exportResults = () => {
    const rows = results.filter(result => result.examId === selectedExamId).map(result => ({
      'Exam Name': result.examName, Date: result.examDate, Subject: result.subject,
      'Academic Year': (selectedExam?.academicYear || ''), Term: (selectedExam?.term || ''),
      'Admission No': result.admissionNo, Student: result.studentName,
      Class: classFees.find((item: any) => item.id === result.classId)?.name || '',
      'Marks Obtained': result.marksObtained, 'Maximum Marks': result.maxMarks,
      'Passing Marks': result.passingMarks,
      Percentage: result.maxMarks ? Math.round(result.marksObtained / result.maxMarks * 10000) / 100 : 0,
      Result: result.result, Remarks: result.remarks || '',
    }));
    if (!rows.length) { setMessage('No saved results to export for this exam.'); return; }
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(rows), 'Exam Results');
    XLSX.writeFile(workbook, 'Exam_Results_' + (selectedExam?.examDate || 'report') + '.xlsx');
  };

  return (
    <Card className="rounded-2xl">
      <CardHeader>
        <CardTitle>Marks Entry & Result Register</CardTitle>
        <CardDescription>Enter student marks, automatically calculate pass/fail, and export a marksheet report.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {selectedExam && <div className="flex flex-wrap items-center gap-3 rounded-xl border p-3">
          <Badge variant="outline">Publication: {selectedExam.publicationStatus || 'draft'}</Badge>
          {isDraft ? <span className="text-xs text-muted-foreground">Save marks before submitting for verification.</span> : <span className="text-xs text-muted-foreground">Marks are read-only after submission.</span>}
          {selectedExam.publicationStatus !== 'locked' && <Button type="button" variant="outline" size="sm" disabled={publishing || saving} onClick={advancePublication}>{publishing ? 'Processing…' : 'Advance publication approval'}</Button>}
        </div>}
        <div className="max-w-xl space-y-1">
          <Label>Exam to enter marks for</Label>
          <Select value={selectedExamId} onValueChange={setSelectedExamId}>
            <SelectTrigger><SelectValue placeholder="Select a scheduled exam" /></SelectTrigger>
            <SelectContent>{exams.map(exam => <SelectItem key={exam.id} value={exam.id}>{exam.examName} · {exam.subject} · {exam.examDate}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        {selectedExam && <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="rounded-xl border p-3"><p className="text-xs text-muted-foreground">Maximum marks</p><p className="text-xl font-black">{selectedExam.maxMarks}</p></div>
            <div className="rounded-xl border p-3"><p className="text-xs text-muted-foreground">Passing marks</p><p className="text-xl font-black">{selectedExam.passingMarks}</p></div>
            <div className="rounded-xl border p-3"><p className="text-xs text-muted-foreground">Class students</p><p className="text-xl font-black">{classStudents.length}</p></div>
            <div className="rounded-xl border p-3"><p className="text-xs text-muted-foreground">Saved results</p><p className="text-xl font-black">{results.filter(result => result.examId === selectedExam.id).length}</p></div>
          </div>
          <div className="overflow-x-auto rounded-xl border">
            <table className="w-full text-sm">
              <thead className="bg-muted/60"><tr><th className="p-3 text-left">Admission No.</th><th className="p-3 text-left">Student</th><th className="p-3 text-right">Marks / {selectedExam.maxMarks}</th><th className="p-3 text-left">Remarks</th><th className="p-3 text-left">Result</th></tr></thead>
              <tbody>{classStudents.map((student: any) => {
                const score = Number(marks[student.id]);
                const entered = marks[student.id] !== undefined && marks[student.id] !== '';
                return <tr key={student.id} className="border-t">
                  <td className="p-3 font-mono text-xs">{student.admissionNo || '—'}</td>
                  <td className="p-3 font-semibold">{student.name}</td>
                  <td className="p-3 w-36"><Input type="number" min="0" max={selectedExam.maxMarks} step="0.5" value={marks[student.id] ?? ''} onChange={event => setMarks(previous => ({ ...previous, [student.id]: event.target.value }))} /></td>
                  <td className="p-3 min-w-48"><Input value={remarks[student.id] || ''} onChange={event => setRemarks(previous => ({ ...previous, [student.id]: event.target.value }))} placeholder="Optional remarks" /></td>
                  <td className="p-3">{entered && score >= 0 && score <= selectedExam.maxMarks ? <Badge variant={score >= selectedExam.passingMarks ? 'default' : 'destructive'}>{score >= selectedExam.passingMarks ? 'Pass' : 'Fail'}</Badge> : <Badge variant="outline">Not entered</Badge>}</td>
                </tr>;
              })}</tbody>
            </table>
            {!classStudents.length && <p className="p-5 text-center text-muted-foreground">No students are assigned to this exam’s class.</p>}
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline" onClick={exportResults}><Download className="mr-2 h-4 w-4" />Export Marksheet</Button>
            <Button onClick={save} disabled={saving || !classStudents.length}>{saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}Save marks & results</Button>
          </div>
        </>}
        {message && <p role="status" className="rounded-xl border bg-muted/30 p-3 text-sm">{message}</p>}
      </CardContent>
    </Card>
  );
}
