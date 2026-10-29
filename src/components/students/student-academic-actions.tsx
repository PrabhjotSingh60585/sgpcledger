'use client';
import * as React from 'react';
import { jsPDF } from 'jspdf';
import { GraduationCap, FileBadge, Download, ArrowRightLeft } from 'lucide-react';
import { useData } from '@/context/data-context';
import type { Student } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';

const CERTIFICATES = [
  { id: 'bonafide', title: 'Bonafide Certificate', description: 'Confirms enrolment at this school.' },
  { id: 'transfer', title: 'Transfer Certificate', description: 'School leaving / transfer draft.' },
  { id: 'character', title: 'Character Certificate', description: 'Character and conduct draft.' },
  { id: 'id-card', title: 'Student ID Card', description: 'Printable student identity card.' },
  { id: 'student-month', title: 'Student of the Month', description: 'Recognition certificate.' },
] as const;
type CertificateId = typeof CERTIFICATES[number]['id'];
const value = (v: unknown) => String(v ?? '').trim() || '________________';

export function StudentAcademicActions({ student }: { student: Student }) {
  const { classFees, updateStudent, currentUserProfile } = useData();
  const { toast } = useToast();
  const currentClass = classFees?.find(item => item.id === student.classId);
  const [targetClassId, setTargetClassId] = React.useState(student.classId || '');
  const [targetSection, setTargetSection] = React.useState(student.section || 'A');
  const yearNow = new Date().getFullYear();
  const [academicYear, setAcademicYear] = React.useState(() => new Date().getMonth() >= 3 ? `${yearNow}-${String(yearNow + 1).slice(-2)}` : `${yearNow - 1}-${String(yearNow).slice(-2)}`);
  const [busy, setBusy] = React.useState(false);
  const [awardMonth, setAwardMonth] = React.useState(new Date().toLocaleString('en-IN', { month: 'long', year: 'numeric' }));
  const [schoolName, setSchoolName] = React.useState(String(currentUserProfile?.branchName || currentUserProfile?.schoolName || 'SGPC School'));

  React.useEffect(() => { setTargetClassId(student.classId || ''); setTargetSection(student.section || 'A'); }, [student.id, student.classId, student.section]);

  const promote = async () => {
    const next = classFees?.find(item => item.id === targetClassId);
    if (!next || !academicYear.trim()) { toast({ variant: 'destructive', title: 'Promotion details required', description: 'Choose a class and academic year.' }); return; }
    setBusy(true);
    try {
      await updateStudent(student.id, {
        classId: next.id, className: next.name, section: targetSection.trim() || 'A', academicYear: academicYear.trim(),
        promotionPreviousClassId: student.classId, promotionPreviousClassName: currentClass?.name || student.className || '',
        promotionPreviousAcademicYear: student.academicYear || '', promotionDate: new Date().toISOString(),
      } as Partial<Student>);
      toast({ title: 'Student promoted', description: `${student.name} updated to ${next.name} · ${targetSection || 'A'} · ${academicYear}.` });
    } catch (error: any) { toast({ variant: 'destructive', title: 'Promotion failed', description: error?.message || 'Could not update student.' }); }
    finally { setBusy(false); }
  };

  const download = (kind: CertificateId) => {
    const idCard = kind === 'id-card';
    const pdf = new jsPDF({ orientation: idCard ? 'landscape' : 'portrait', unit: 'mm', format: idCard ? [86, 54] : 'a4' });
    const w = pdf.internal.pageSize.getWidth(), h = pdf.internal.pageSize.getHeight();
    const title: Record<CertificateId,string> = { bonafide:'BONAFIDE CERTIFICATE', transfer:'TRANSFER CERTIFICATE', character:'CHARACTER CERTIFICATE', 'id-card':'STUDENT ID CARD', 'student-month':'STUDENT OF THE MONTH' };
    const cls = `${currentClass?.name || student.className || '—'}${student.section ? ' - ' + student.section : ''}`;
    pdf.setDrawColor(35,71,120); pdf.setLineWidth(idCard ? 0.8 : 1.2); pdf.roundedRect(8,8,w-16,h-16,3,3);
    pdf.setTextColor(28,59,99); pdf.setFont('helvetica','bold'); pdf.setFontSize(idCard ? 9 : 18);
    pdf.text(schoolName || 'SGPC School',w/2,idCard ? 16 : 25,{align:'center',maxWidth:w-28});
    pdf.setFontSize(idCard ? 7 : 13); pdf.text(title[kind],w/2,idCard ? 23 : 43,{align:'center'});
    pdf.setTextColor(35,45,60); pdf.setFont('helvetica','normal');
    if (idCard) {
      pdf.setFontSize(8); pdf.text(`Name: ${value(student.name)}`,14,31,{maxWidth:w-25}); pdf.text(`Father: ${value(student.fatherName)}`,14,37,{maxWidth:w-25});
      pdf.text(`Class: ${cls}`,14,43,{maxWidth:w-25}); pdf.text(`Admission No: ${value(student.admissionNo)}`,14,49,{maxWidth:w-25});
    } else {
      pdf.setFontSize(12);
      const lines = [
        `This is to certify that ${value(student.name)}, child of ${value(student.fatherName)},`,
        `bearing admission number ${value(student.admissionNo)}, is / was associated with ${schoolName}.`,
        `Class: ${cls}     Academic Year: ${value(student.academicYear)}`,
      ];
      let y=67; lines.forEach(line => { pdf.text(line,22,y,{maxWidth:w-44}); y+=12; });
      if(kind==='bonafide') pdf.text('Issued on request for official use.',22,y+8,{maxWidth:w-44});
      if(kind==='transfer') { pdf.text('Date of leaving: __________    Reason: __________________',22,y+8,{maxWidth:w-44}); pdf.text('Last class attended: __________    Conduct: __________',22,y+22,{maxWidth:w-44}); pdf.text('Verify all school records before formal issuance.',22,y+36,{maxWidth:w-44}); }
      if(kind==='character') pdf.text('Conduct as per school record: ______________________________',22,y+8,{maxWidth:w-44});
      if(kind==='student-month') { pdf.setFont('helvetica','bold'); pdf.text(`Award month: ${awardMonth}`,w/2,y+12,{align:'center'}); pdf.setFont('helvetica','normal'); pdf.text('In recognition of effort, contribution, and achievement.',22,y+27,{maxWidth:w-44}); }
      pdf.setFontSize(10); pdf.text(`Date issued: ${new Date().toLocaleDateString('en-IN')}`,22,h-35); pdf.text('Class Teacher',25,h-20); pdf.text('Principal / Authorized Signatory',w-25,h-20,{align:'right'});
    }
    pdf.save(`${kind}-${String(student.admissionNo || student.id).replace(/[^a-zA-Z0-9_-]/g,'_')}.pdf`);
  };

  return <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
    <Card className="rounded-2xl border-slate-200 shadow-sm">
      <CardHeader><CardTitle className="flex items-center gap-2 text-base"><GraduationCap className="h-5 w-5 text-sky-700"/>Academic Year Promotion</CardTitle><CardDescription>Update this student’s class, section and academic year.</CardDescription></CardHeader>
      <CardContent className="space-y-4">
        <div className="rounded-xl bg-slate-50 p-3 text-sm"><p className="text-slate-500">Current class and session</p><p className="font-bold">{currentClass?.name || student.className || 'Class not set'} · Section {student.section || 'A'} · {student.academicYear || 'Academic year not set'}</p></div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="space-y-1.5"><Label>Promote to class</Label><Select value={targetClassId} onValueChange={setTargetClassId}><SelectTrigger><SelectValue placeholder="Choose class"/></SelectTrigger><SelectContent>{(classFees || []).map(item=><SelectItem key={item.id} value={item.id}>{item.name}</SelectItem>)}</SelectContent></Select></div>
          <div className="space-y-1.5"><Label>Section</Label><Input value={targetSection} onChange={e=>setTargetSection(e.target.value)} maxLength={8} placeholder="A"/></div>
          <div className="space-y-1.5"><Label>Academic year</Label><Input value={academicYear} onChange={e=>setAcademicYear(e.target.value)} placeholder="2026-27"/></div>
        </div>
        <Button onClick={promote} disabled={busy || !targetClassId}><ArrowRightLeft className="mr-2 h-4 w-4"/>{busy?'Saving promotion…':'Save Promotion'}</Button>
        <p className="text-xs text-amber-700">Review the class and year before saving. Existing receipts and historical records are not changed.</p>
      </CardContent>
    </Card>
    <Card className="rounded-2xl border-slate-200 shadow-sm">
      <CardHeader><CardTitle className="flex items-center gap-2 text-base"><FileBadge className="h-5 w-5 text-indigo-700"/>Student Documents & Certificates</CardTitle><CardDescription>Download student-specific PDFs directly from this profile.</CardDescription></CardHeader>
      <CardContent className="space-y-3">
        <div className="space-y-1.5"><Label>School / branch name</Label><Input value={schoolName} onChange={e=>setSchoolName(e.target.value)}/></div>
        <div className="space-y-1.5"><Label>Student of the Month award month</Label><Input value={awardMonth} onChange={e=>setAwardMonth(e.target.value)} placeholder="October 2026"/></div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">{CERTIFICATES.map(cert=><div key={cert.id} className="flex items-center justify-between gap-2 rounded-xl border p-3"><div className="min-w-0"><p className="text-sm font-bold">{cert.title}</p><p className="text-xs text-slate-500">{cert.description}</p></div><Button size="sm" variant="outline" onClick={()=>download(cert.id)} className="shrink-0"><Download className="mr-1.5 h-3.5 w-3.5"/>PDF</Button></div>)}</div>
        <p className="text-xs text-amber-700">Transfer and character certificates are draft templates. Verify official details and obtain authorization before issuing.</p>
      </CardContent>
    </Card>
  </div>;
}
