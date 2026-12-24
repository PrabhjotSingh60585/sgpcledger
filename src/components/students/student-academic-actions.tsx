'use client';
import * as React from 'react';
import { jsPDF } from 'jspdf';
import { ensureGurmukhiPdfFonts, getGurmukhiFontName } from '@/lib/pdf-gurmukhi-fonts';
import { GraduationCap, FileBadge, Download, ArrowRightLeft, Award, FileSpreadsheet } from 'lucide-react';
import { useData } from '@/context/data-context';
import { useFirestore } from '@/firebase/provider';
import { doc, getDoc } from 'firebase/firestore';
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
] as const;
type CertificateId = typeof CERTIFICATES[number]['id'];
const value = (v: unknown) => String(v ?? '').trim() || '________________';

export function StudentAcademicActions({ student }: { student: Student }) {
  const { classFees, updateStudent, currentUserProfile, currentBranchId, selectedUserIdForAdmin } = useData();
  const db = useFirestore();
  const branchId = selectedUserIdForAdmin || currentBranchId || currentUserProfile?.branchId || '';
  const [documentSettings, setDocumentSettings] = React.useState<any>({ accentColor: '#1e3a8a', fontSize: 12, borderStyle: 'double', showLogo: true, showAddress: true, headerText: 'OFFICIAL SCHOOL DOCUMENT', documentFooter: 'Managed by SGPC Ledger Institutional Directorate', principalTitle: 'Principal / Authorized Signatory', teacherTitle: 'Class Teacher', idCardWidthMm: 86, idCardHeightMm: 54 });
  const [schoolAddress, setSchoolAddress] = React.useState('');
  const [schoolPhone, setSchoolPhone] = React.useState('');
  const [schoolEmail, setSchoolEmail] = React.useState('');
  const [schoolLogoUrl, setSchoolLogoUrl] = React.useState('');
  const { toast } = useToast();
  const orderedClassFees = React.useMemo(() => {
    return [...(classFees || [])].sort((a, b) => (a.srNo ?? 9999) - (b.srNo ?? 9999) || (a.name || '').localeCompare(b.name || '', undefined, { numeric: true }));
  }, [classFees]);
  const currentClass = classFees?.find(item => item.id === student.classId);
  const [targetClassId, setTargetClassId] = React.useState(student.classId || '');
  const [targetSection, setTargetSection] = React.useState(student.section || 'A');
  const yearNow = new Date().getFullYear();
  const [academicYear, setAcademicYear] = React.useState(() => new Date().getMonth() >= 3 ? `${yearNow}-${String(yearNow + 1).slice(-2)}` : `${yearNow - 1}-${String(yearNow).slice(-2)}`);
  const [busy, setBusy] = React.useState(false);
  const [schoolName, setSchoolName] = React.useState(String(currentUserProfile?.branchName || currentUserProfile?.schoolName || 'SGPC Ledger School'));

  React.useEffect(() => { setTargetClassId(student.classId || ''); setTargetSection(student.section || 'A'); }, [student.id, student.classId, student.section]);

  React.useEffect(() => {
    let cancelled = false;
    async function loadDocumentSettings() {
      if (!db || !branchId) return;
      try {
        const snapshot = await getDoc(doc(db, 'system_settings', 'school_customization_' + branchId));
        if (cancelled || !snapshot.exists()) return;
        const settings = snapshot.data().settings || {};
        setDocumentSettings((previous: Record<string, unknown>) => ({ ...previous, ...(settings.documents || {}) }));
        setSchoolName(String(settings.schoolName || currentUserProfile?.branchName || currentUserProfile?.schoolName || 'SGPC Ledger School'));
        setSchoolAddress(String(settings.address || ''));
        setSchoolPhone(String(settings.phone || ''));
        setSchoolEmail(String(settings.email || ''));
        setSchoolLogoUrl(String(settings.logoUrl || ''));
      } catch (error) { console.error('Could not load school document customization', error); }
    }
    loadDocumentSettings();
    return () => { cancelled = true; };
  }, [db, branchId, currentUserProfile?.branchName, currentUserProfile?.schoolName]);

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
    } catch (error: unknown) { toast({ variant: 'destructive', title: 'Promotion failed', description: (error instanceof Error ? error.message : String(error)) || 'Could not update student.' }); }
    finally { setBusy(false); }
  };

  const download = async (kind: CertificateId) => {
    const idCard = kind === 'id-card';
    const cardWidth = Math.max(70, Math.min(120, Number(documentSettings.idCardWidthMm) || 86));
    const cardHeight = Math.max(45, Math.min(85, Number(documentSettings.idCardHeightMm) || 54));
    const pdf = new jsPDF({ orientation: idCard ? (cardWidth >= cardHeight ? 'landscape' : 'portrait') : 'portrait', unit: 'mm', format: idCard ? [cardWidth, cardHeight] : 'a4' });
    await ensureGurmukhiPdfFonts(pdf);
    const pdfFont = getGurmukhiFontName(pdf);
    const w = pdf.internal.pageSize.getWidth(), h = pdf.internal.pageSize.getHeight();
    const title: Record<CertificateId,string> = { bonafide:'BONAFIDE CERTIFICATE', transfer:'TRANSFER CERTIFICATE', character:'CHARACTER CERTIFICATE', 'id-card':'STUDENT ID CARD' };
    const cls = `${currentClass?.name || student.className || '—'}${student.section ? ' - ' + student.section : ''}`;
    const hex = String(documentSettings.accentColor || '#1e3a8a').replace('#', '');
    const rgb = hex.length === 6 ? [parseInt(hex.slice(0,2),16), parseInt(hex.slice(2,4),16), parseInt(hex.slice(4,6),16)] : [30,58,138];
    pdf.setDrawColor(rgb[0],rgb[1],rgb[2]); pdf.setLineWidth(idCard ? 0.8 : 1.2);
    if (documentSettings.borderStyle !== 'none') pdf.roundedRect(8,8,w-16,h-16,3,3);
    if (documentSettings.borderStyle === 'double' && !idCard) pdf.roundedRect(10,10,w-20,h-20,2,2);
    pdf.setTextColor(rgb[0],rgb[1],rgb[2]); pdf.setFont(pdfFont,'bold'); pdf.setFontSize(idCard ? 9 : 18);
    if (documentSettings.headerText) { pdf.setFontSize(idCard ? 5 : 8); pdf.text(String(documentSettings.headerText),w/2,idCard ? 11 : 15,{align:'center',maxWidth:w-24}); }
    pdf.setFontSize(idCard ? 9 : 18); pdf.text(schoolName || 'SGPC Ledger School',w/2,idCard ? 18 : 25,{align:'center',maxWidth:w-28});
    pdf.setFontSize(idCard ? 7 : 13); pdf.text(title[kind],w/2,idCard ? 24 : 43,{align:'center'});
    if (documentSettings.showLogo && schoolLogoUrl) { try { const response = await fetch(schoolLogoUrl, { mode: 'cors' }); if (response.ok) { const blob = await response.blob(); const reader = new FileReader(); const dataUrl: string = await new Promise((resolve, reject) => { reader.onload = () => resolve(String(reader.result)); reader.onerror = reject; reader.readAsDataURL(blob); }); pdf.addImage(dataUrl, 'PNG', 13, idCard ? 10 : 18, idCard ? 10 : 18, idCard ? 10 : 18); } } catch { /* External logo may block cross-origin embedding; other branding still prints. */ } }
    pdf.setTextColor(35,45,60); pdf.setFont(pdfFont,'normal');
    if (idCard) {
      pdf.setFontSize(8); pdf.text(`Name: ${value(student.name)}`,14,30,{maxWidth:w-25}); pdf.text(`Father: ${value(student.fatherName)}`,14,36,{maxWidth:w-25});
      pdf.text(`Class: ${cls}`,14,42,{maxWidth:w-25}); pdf.text(`Admission No: ${value(student.admissionNo)}`,14,48,{maxWidth:w-25});
      if (documentSettings.showAddress && schoolPhone) { pdf.setFontSize(5); pdf.text(schoolPhone, w-12, h-9, { align: 'right' }); }
    } else {
      if (documentSettings.showAddress) {
        pdf.setFontSize(9); const contact = [schoolAddress, schoolPhone, schoolEmail].filter(Boolean).join(' · '); if (contact) pdf.text(contact, w/2, 54, { align: 'center', maxWidth: w-40 });
      }
      pdf.setFontSize(Number(documentSettings.fontSize) || 12);
      const lines = [
        `This is to certify that ${value(student.name)}, child of ${value(student.fatherName)},`,
        `bearing admission number ${value(student.admissionNo)}, is / was associated with ${schoolName}.`,
        `Class: ${cls}     Academic Year: ${value(student.academicYear)}`,
      ];
      let y=67; lines.forEach(line => { pdf.text(line,22,y,{maxWidth:w-44}); y+=12; });
      if(kind==='bonafide') pdf.text('Issued on request for official use.',22,y+8,{maxWidth:w-44});
      if(kind==='transfer') { pdf.text('Date of leaving: __________    Reason: __________________',22,y+8,{maxWidth:w-44}); pdf.text('Last class attended: __________    Conduct: __________',22,y+22,{maxWidth:w-44}); pdf.text('Verify all school records before formal issuance.',22,y+36,{maxWidth:w-44}); }
      if(kind==='character') pdf.text('Conduct as per school record: ______________________________',22,y+8,{maxWidth:w-44});
      pdf.setFontSize(10); pdf.text(`Date issued: ${new Date().toLocaleDateString('en-IN')}`,22,h-35); pdf.text(String(documentSettings.teacherTitle || 'Class Teacher'),25,h-20); pdf.text(String(documentSettings.principalTitle || 'Principal / Authorized Signatory'),w-25,h-20,{align:'right'}); if (documentSettings.documentFooter) { pdf.setFontSize(8); pdf.text(String(documentSettings.documentFooter),w/2,h-12,{align:'center',maxWidth:w-30}); }
    }
    pdf.save(`${kind}-${String(student.admissionNo || student.id).replace(/[^a-zA-Z0-9_-]/g,'_')}.pdf`);
  };

  return <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
    <Card className="rounded-2xl border-slate-200 shadow-sm">
      <CardHeader><CardTitle className="flex items-center gap-2 text-base"><GraduationCap className="h-5 w-5 text-sky-700"/>Academic Year Promotion</CardTitle><CardDescription>Update this student’s class, section and academic year.</CardDescription></CardHeader>
      <CardContent className="space-y-4">
        <div className="rounded-xl bg-slate-50 p-3 text-sm"><p className="text-slate-500">Current class and session</p><p className="font-bold">{currentClass?.name || student.className || 'Class not set'} · Section {student.section || 'A'} · {student.academicYear || 'Academic year not set'}</p></div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="space-y-1.5"><Label>Promote to class</Label><Select value={targetClassId} onValueChange={setTargetClassId}><SelectTrigger><SelectValue placeholder="Choose class"/></SelectTrigger><SelectContent>{orderedClassFees.map(item=><SelectItem key={item.id} value={item.id}>{item.name}</SelectItem>)}</SelectContent></Select></div>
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
        <div className="rounded-xl bg-slate-50 p-3 text-sm"><p className="text-xs text-slate-500">School details are loaded from School Customization. Student name, father&apos;s name, class, section, admission number and academic year are filled from this profile.</p><p className="mt-1 font-semibold">{schoolName} · {student.name} · {currentClass?.name || student.className || 'Class not set'} {student.section ? '- ' + student.section : ''}</p></div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">{CERTIFICATES.map(cert=><div key={cert.id} className="flex items-center justify-between gap-2 rounded-xl border p-3"><div className="min-w-0"><p className="text-sm font-bold">{cert.title}</p><p className="text-xs text-slate-500">{cert.description}</p></div><Button size="sm" variant="outline" onClick={()=>download(cert.id)} className="shrink-0"><Download className="mr-1.5 h-3.5 w-3.5"/>PDF</Button></div>)}</div>
        <div className="flex flex-wrap gap-2 border-t pt-3">
          <Button type="button" variant="outline" size="sm" onClick={() => window.open('/dashboard/student-ranking?tab=sotm', '_blank', 'noopener,noreferrer')}><Award className="mr-2 h-4 w-4" />Student of the Month & Rankings</Button>
          <Button type="button" variant="outline" size="sm" onClick={() => window.open('/dashboard/school-customization', '_blank', 'noopener,noreferrer')}><FileSpreadsheet className="mr-2 h-4 w-4" />Reports Designer</Button>
        </div>
        <p className="text-xs text-amber-700">Transfer and character certificates are draft templates. Verify official details and obtain authorization before issuing.</p>
      </CardContent>
    </Card>
  </div>;
}
