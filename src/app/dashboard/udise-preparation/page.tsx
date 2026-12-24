'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Download, FileSpreadsheet, AlertTriangle, CheckCircle2, Users, ShieldCheck } from 'lucide-react';

type ExportRow = {
  admissionNo: string; name: string; dateOfBirth: string; gender: string;
  className: string; section: string; academicYear: string; fatherName: string;
  address: string; state: string; pincode: string; motherName: string; phoneNumber: string; motherTongue: string; aadharNumber: string;
  udiseStudentNationalCode: string;
  udiseNameAsPerAadhaar: string;
  guardianName: string;
  alternateMobile: string;
  udiseSocialCategory: string;
  udiseMinorityGroup: string;
  bplBeneficiary: string;
  aayBeneficiary: string;
  ewsDisadvantagedGroup: string;
  cwsn: string;
  cwsnImpairmentType: string;
  disabilityCertificate: string;
  disabilityPercentage: string;
  indianNational: string;
  outOfSchoolChild: string;
  mainstreamingYear: string;
  udiseBloodGroup: string;
  previousClassResult: string;
  previousClassName: string;
  previousClassMarksPercentage: string;
  previousYearAttendanceDays: string;
  rteAdmission: string;
  rteReimbursementAmount: string;
  scholarshipReceived: string;
  freeTextbook: string;
  freeUniform: string;
  freeTransport: string;
  freeBicycle: string;
  freeHostel: string;
  freeEscort: string;
  freeDevice: string;
  cwsnFacilities: string;
  screenedSpecificLearningDisability: string;
  specificLearningDisabilityType: string;
  screenedAutismSpectrumDisorder: string;
  vocationalSubject: string;
  udiseMediumOfInstruction: string;
  udiseAdmissionDateCurrentClass: string;
  udisePreviousSchoolName: string;
  udisePreviousSchoolCode: string;
};

function csvCell(value: unknown) {
  const text = String(value ?? '');
  // Neutralize formula-like free text before opening the file in spreadsheet software.
  const safe = /^[\s]*[=+@]/.test(text) ? "'" + text : text;
  return '"' + safe.replace(/"/g, '""') + '"';
}

function downloadCsv(filename: string, headers: string[], rows: ExportRow[]) {
  const content = '\uFEFF' + [headers, ...rows.map(row => headers.map(key => (row as any)[key] ?? ''))]
    .map(row => row.map(csvCell).join(',')).join('\r\n');
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url; link.download = filename; link.click();
  URL.revokeObjectURL(url);
}

export default function UdisePreparationPage() {
  const { students = [], currentBranchId, currentUserProfile, currentUserRole, selectedUserIdForAdmin } = useData();
  const branchId = selectedUserIdForAdmin || currentBranchId || currentUserProfile?.branchId || '';
  const [academicYear, setAcademicYear] = React.useState('2026-2027');
  const [showAllYears, setShowAllYears] = React.useState(false);

  const branchStudents = React.useMemo(() => students.filter((student: any) =>
    Boolean(branchId) && String(student.branchId || '') === String(branchId) &&
    String(student.status || 'Active').toLowerCase() !== 'deleted'
  ), [students, branchId]);

  const years = React.useMemo(() => Array.from(new Set(branchStudents.map((s: any) => String(s.academicYear || '').trim()).filter(Boolean))).sort(), [branchStudents]);
  const eligible = React.useMemo(() => branchStudents.filter((s: any) => showAllYears || String(s.academicYear || '') === academicYear), [branchStudents, academicYear, showAllYears]);

  const rows: ExportRow[] = eligible.map((s: any) => ({
    admissionNo: s.admissionNo || '', name: s.name || '', dateOfBirth: s.dateOfBirth || s.dob || '',
    gender: s.gender || '', className: s.className || s.currentClass || s.classId || '',
    section: s.section || '', academicYear: s.academicYear || '', fatherName: s.fatherName || '',
    address: s.address || '', state: s.state || '', pincode: s.pincode || '', motherName: s.motherName || '', phoneNumber: s.phoneNumber || s.fatherPhone || '', motherTongue: s.motherTongue || '', aadharNumber: s.aadharNumber || '',
    udiseStudentNationalCode: s.udiseStudentNationalCode || '',
    udiseNameAsPerAadhaar: s.udiseNameAsPerAadhaar || '',
    guardianName: s.guardianName || '',
    alternateMobile: s.alternateMobile || '',
    udiseSocialCategory: s.udiseSocialCategory || '',
    udiseMinorityGroup: s.udiseMinorityGroup || '',
    bplBeneficiary: s.bplBeneficiary || '',
    aayBeneficiary: s.aayBeneficiary || '',
    ewsDisadvantagedGroup: s.ewsDisadvantagedGroup || '',
    cwsn: s.cwsn || '',
    cwsnImpairmentType: s.cwsnImpairmentType || '',
    disabilityCertificate: s.disabilityCertificate || '',
    disabilityPercentage: s.disabilityPercentage || '',
    indianNational: s.indianNational || '',
    outOfSchoolChild: s.outOfSchoolChild || '',
    mainstreamingYear: s.mainstreamingYear || '',
    udiseBloodGroup: s.udiseBloodGroup || '',
    previousClassResult: s.previousClassResult || '',
    previousClassName: s.previousClassName || '',
    previousClassMarksPercentage: s.previousClassMarksPercentage || '',
    previousYearAttendanceDays: s.previousYearAttendanceDays || '',
    rteAdmission: s.rteAdmission || '',
    rteReimbursementAmount: s.rteReimbursementAmount || '',
    scholarshipReceived: s.scholarshipReceived || '',
    freeTextbook: s.freeTextbook || '',
    freeUniform: s.freeUniform || '',
    freeTransport: s.freeTransport || '',
    freeBicycle: s.freeBicycle || '',
    freeHostel: s.freeHostel || '',
    freeEscort: s.freeEscort || '',
    freeDevice: s.freeDevice || '',
    cwsnFacilities: s.cwsnFacilities || '',
    screenedSpecificLearningDisability: s.screenedSpecificLearningDisability || '',
    specificLearningDisabilityType: s.specificLearningDisabilityType || '',
    screenedAutismSpectrumDisorder: s.screenedAutismSpectrumDisorder || '',
    vocationalSubject: s.vocationalSubject || '',
    udiseMediumOfInstruction: s.udiseMediumOfInstruction || '',
    udiseAdmissionDateCurrentClass: s.udiseAdmissionDateCurrentClass || '',
    udisePreviousSchoolName: s.udisePreviousSchoolName || '',
    udisePreviousSchoolCode: s.udisePreviousSchoolCode || '',
  }));

  const required = ['admissionNo', 'name', 'dateOfBirth', 'gender', 'className', 'section', 'academicYear', 'fatherName', 'motherName', 'guardianName', 'udiseStudentNationalCode', 'aadharNumber', 'address', 'pincode', 'phoneNumber', 'motherTongue', 'udiseNameAsPerAadhaar', 'udiseSocialCategory', 'udiseMinorityGroup', 'bplBeneficiary', 'ewsDisadvantagedGroup', 'cwsn', 'indianNational', 'outOfSchoolChild', 'udiseBloodGroup'];
  const issues = rows.flatMap((row, index) => {
    const missing = required.filter(key => !String((row as any)[key] || '').trim());
    if (String(row.bplBeneficiary).toLowerCase() === 'yes' && !String(row.aayBeneficiary || '').trim()) missing.push('aayBeneficiary');
    if (String(row.cwsn).toLowerCase() === 'yes') {
      for (const key of ['cwsnImpairmentType', 'disabilityCertificate']) if (!String((row as any)[key] || '').trim()) missing.push(key);
      if (String(row.disabilityCertificate).toLowerCase() === 'yes' && !String(row.disabilityPercentage || '').trim()) missing.push('disabilityPercentage');
    }
    if (String(row.outOfSchoolChild).toLowerCase() === 'yes' && !String(row.mainstreamingYear || '').trim()) missing.push('mainstreamingYear');
    return missing.map(key => ({
      row: index + 1, admissionNo: row.admissionNo || '(no admission number)', name: row.name || '(unnamed student)', field: key,
    }));
  });
  const canExport = ['superadmin', 'admin', 'branch', 'principal', 'executive'].includes(String(currentUserRole || '').toLowerCase());
  const headers: (keyof ExportRow)[] = ['admissionNo','name','dateOfBirth','gender','className','section','academicYear','fatherName','motherName','guardianName','phoneNumber','motherTongue','aadharNumber','address','state','pincode','udiseStudentNationalCode','udiseNameAsPerAadhaar','alternateMobile','udiseSocialCategory','udiseMinorityGroup','bplBeneficiary','aayBeneficiary','ewsDisadvantagedGroup','cwsn','cwsnImpairmentType','disabilityCertificate','disabilityPercentage','indianNational','outOfSchoolChild','mainstreamingYear','udiseBloodGroup','previousClassResult','previousClassName','previousClassMarksPercentage','previousYearAttendanceDays','rteAdmission','rteReimbursementAmount','scholarshipReceived','freeTextbook','freeUniform','freeTransport','freeBicycle','freeHostel','freeEscort','freeDevice','cwsnFacilities','screenedSpecificLearningDisability','specificLearningDisabilityType','screenedAutismSpectrumDisorder','vocationalSubject','udiseMediumOfInstruction','udiseAdmissionDateCurrentClass','udisePreviousSchoolName','udisePreviousSchoolCode'];

  const handleExport = () => {
    if (!canExport || !branchId || rows.length === 0 || issues.length > 0) return;
    downloadCsv('SGPC_UDISE_Preparation_' + academicYear.replace(/[^0-9-]/g, '') + '.csv', headers, rows);
  };

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 p-4 md:p-8">
      <div className="rounded-3xl bg-gradient-to-r from-slate-950 via-indigo-950 to-blue-900 p-6 text-white md:p-8">
        <div className="flex items-center gap-3"><FileSpreadsheet className="h-7 w-7 text-sky-300" /><Badge variant="secondary">Academic Data</Badge></div>
        <h1 className="mt-3 text-2xl font-black md:text-4xl">UDISE+ Data Preparation Centre</h1>
        <p className="mt-2 max-w-3xl text-sm text-slate-200">Prepare and check existing student records before exporting. This tool reuses SGPC Ledger data; it does not submit information to the government portal.</p>
      </div>

      <Alert>
        <AlertTriangle className="h-4 w-4" />
        <AlertTitle>Export template verification required</AlertTitle>
        <AlertDescription>This first implementation exports a validated preparation CSV using the fields currently available in SGPC Ledger. Confirm the applicable official UDISE+ module, academic-year template, column names and codes before treating the file as portal-ready.</AlertDescription>
      </Alert>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card><CardHeader className="pb-2"><CardDescription>Branch student records</CardDescription><CardTitle className="text-3xl">{branchStudents.length}</CardTitle></CardHeader><CardContent className="text-xs text-muted-foreground">Existing records only; no duplicate profiles created.</CardContent></Card>
        <Card><CardHeader className="pb-2"><CardDescription>Records in export</CardDescription><CardTitle className="text-3xl">{rows.length}</CardTitle></CardHeader><CardContent className="text-xs text-muted-foreground">{showAllYears ? 'All available academic years' : 'Selected academic year'}</CardContent></Card>
        <Card><CardHeader className="pb-2"><CardDescription>Missing required fields</CardDescription><CardTitle className="text-3xl">{issues.length}</CardTitle></CardHeader><CardContent className="text-xs text-muted-foreground">Fix issues in the existing student profile before export.</CardContent></Card>
        <Card><CardHeader className="pb-2"><CardDescription>Export readiness</CardDescription><CardTitle className="text-xl">{rows.length && issues.length === 0 ? 'Data checks passed' : 'Review required'}</CardTitle></CardHeader><CardContent className="text-xs text-muted-foreground">This is not official UDISE+ certification.</CardContent></Card>
      </div>

      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><Users className="h-5 w-5" />Select reporting records</CardTitle><CardDescription>Student data is sourced from the existing branch student list.</CardDescription></CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <label className="flex flex-1 flex-col gap-2 text-sm font-medium">Academic year
              <select className="h-10 rounded-md border bg-background px-3" value={academicYear} onChange={e => {setAcademicYear(e.target.value); setShowAllYears(false);}}>
                {Array.from(new Set(['2026-2027', ...years])).map(year => <option key={year} value={year}>{year}</option>)}
              </select>
            </label>
            <Button variant={showAllYears ? 'default' : 'outline'} onClick={() => setShowAllYears(v => !v)}>{showAllYears ? 'Using all years' : 'Include all years'}</Button>
            <Button onClick={handleExport} disabled={!canExport || !branchId || rows.length === 0 || issues.length > 0}><Download className="mr-2 h-4 w-4" />Download preparation CSV</Button>
          </div>
          {!branchId && <Alert variant="destructive"><AlertDescription>No active branch could be resolved. Select or sign in to an authorised branch before preparing an export.</AlertDescription></Alert>}
          {!canExport && <Alert variant="destructive"><ShieldCheck className="h-4 w-4" /><AlertDescription>Your current role is not permitted to export this data.</AlertDescription></Alert>}
          {issues.length > 0 ? <Alert variant="destructive"><AlertTriangle className="h-4 w-4" /><AlertTitle>Complete required fields before export</AlertTitle><AlertDescription>{issues.slice(0, 12).map((issue, i) => <div key={i}>#{issue.row} {issue.name} ({issue.admissionNo}): missing {issue.field}</div>)}{issues.length > 12 && <div>And {issues.length - 12} more issue(s).</div>} Open Student Management to correct the source profile; this module will not silently overwrite it.</AlertDescription></Alert> : rows.length > 0 ? <Alert><CheckCircle2 className="h-4 w-4" /><AlertTitle>Basic data checks passed</AlertTitle><AlertDescription>Review the exported file and verify its columns against the official UDISE+ template before manual upload.</AlertDescription></Alert> : <p className="text-sm text-muted-foreground">No matching student records were found for this branch and academic year.</p>}
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead className="bg-muted"><tr>{['Admission No.','Student name','DOB','Gender','Class','Section','Academic year','Father/Guardian'].map(h => <th key={h} className="px-3 py-2 font-semibold">{h}</th>)}</tr></thead>
              <tbody>{rows.slice(0, 25).map((row, i) => <tr key={row.admissionNo || i} className="border-t"><td className="px-3 py-2">{row.admissionNo || '—'}</td><td className="px-3 py-2">{row.name || '—'}</td><td className="px-3 py-2">{row.dateOfBirth || '—'}</td><td className="px-3 py-2">{row.gender || '—'}</td><td className="px-3 py-2">{row.className || '—'}</td><td className="px-3 py-2">{row.section || '—'}</td><td className="px-3 py-2">{row.academicYear || '—'}</td><td className="px-3 py-2">{row.fatherName || '—'}</td></tr>)}</tbody>
            </table>
          </div>
          <p className="text-xs text-muted-foreground">Showing {Math.min(rows.length, 25)} of {rows.length} records. Exported files contain student personal information; store and share them securely.</p>
        </CardContent>
      </Card>
    </div>
  );
}
