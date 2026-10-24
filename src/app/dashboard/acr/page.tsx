'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { addDoc, collection, getDocs, orderBy, query, serverTimestamp, updateDoc, doc } from 'firebase/firestore';
import { useFirestore } from '@/firebase/provider';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import * as XLSX from 'xlsx';
import { Switch } from '@/components/ui/switch';
import { FileText, RefreshCw, Send, CheckCircle2, Languages, Save, Paperclip, ShieldCheck, Search, Download, Printer, History, BarChart3 } from 'lucide-react';

type Stage = 'branch' | 'principal' | 'assistant_director' | 'secretary' | 'approved';
type ACRRecord = { id: string; branchId?: string; employeeId?: string; employeeName?: string; schoolName?: string; year?: string; subject?: string; designation?: string; status?: Stage; form?: Record<string, any>; history?: any[]; submittedBy?: string; updatedAt?: any };
const criteria = [
  ['Attitude towards work and sense of responsibility', 'ਕੰਮ ਪ੍ਰਤੀ ਵਤੀਰਾ ਅਤੇ ਜ਼ਿੰਮੇਵਾਰੀ ਦੀ ਭਾਵਨਾ'],
  ['Ability to complete work within the prescribed time', 'ਨਿਰਧਾਰਤ ਸਮੇਂ ਅੰਦਰ ਕੰਮ ਪੂਰਾ ਕਰਨ ਦੀ ਸਮਰੱਥਾ'],
  ['Quality of work and efficiency', 'ਕੰਮ ਦੀ ਗੁਣਵੱਤਾ ਅਤੇ ਕਾਰਜਕੁਸ਼ਲਤਾ'],
  ['Self-discipline and contribution to institutional discipline', 'ਸਵੈ-ਅਨੁਸ਼ਾਸਨ ਅਤੇ ਸੰਸਥਾ ਵਿੱਚ ਅਨੁਸ਼ਾਸਨ ਬਣਾਈ ਰੱਖਣ ਵਿੱਚ ਯੋਗਦਾਨ'],
  ['Teamwork and interpersonal relations', 'ਟੀਮ ਵਜੋਂ ਕੰਮ ਕਰਨ ਅਤੇ ਆਪਸੀ ਸੰਬੰਧਾਂ ਦੀ ਸਮਰੱਥਾ'],
  ['Completing assigned work and submitting information on time', 'ਸੌਂਪੇ ਕੰਮ ਸਮੇਂ ਸਿਰ ਪੂਰੇ ਕਰਨਾ ਅਤੇ ਜਾਣਕਾਰੀ ਦੇਣਾ'],
  ['Attitude towards students, parents and co-workers', 'ਵਿਦਿਆਰਥੀਆਂ, ਮਾਪਿਆਂ ਅਤੇ ਸਹਿਕਰਮੀਆਂ ਪ੍ਰਤੀ ਵਤੀਰਾ'],
  ['Contribution to increasing student enrolment', 'ਵਿਦਿਆਰਥੀਆਂ ਦੀ ਗਿਣਤੀ ਵਧਾਉਣ ਵਿੱਚ ਯੋਗਦਾਨ'],
  ['Examination and evaluation duties', 'ਪ੍ਰੀਖਿਆ ਅਤੇ ਮੁਲਾਂਕਣ ਦੀਆਂ ਡਿਊਟੀਆਂ'],
  ['Availability for institutional work beyond school hours and during holidays', 'ਸਕੂਲ ਸਮੇਂ ਤੋਂ ਬਾਅਦ ਅਤੇ ਛੁੱਟੀਆਂ ਦੌਰਾਨ ਸੰਸਥਾਗਤ ਕੰਮ ਲਈ ਉਪਲਬਧਤਾ'],
  ['Maintenance of student, laboratory, accounts and stock records', 'ਵਿਦਿਆਰਥੀ, ਲੈਬ, ਖਾਤੇ ਅਤੇ ਸਟਾਕ ਰਿਕਾਰਡ ਦੀ ਸੰਭਾਲ'],
  ['Proper maintenance of attendance registers', 'ਹਾਜ਼ਰੀ ਰਜਿਸਟਰਾਂ ਦੀ ਸਹੀ ਸੰਭਾਲ'],
  ['Special efforts for students who need additional support', 'ਕਮਜ਼ੋਰ ਵਿਦਿਆਰਥੀਆਂ ਲਈ ਵਿਸ਼ੇਸ਼ ਯਤਨ'],
  ['Guidance to students and parents about future studies and careers', 'ਵਿਦਿਆਰਥੀਆਂ ਅਤੇ ਮਾਪਿਆਂ ਨੂੰ ਅਗਲੀ ਪੜ੍ਹਾਈ ਅਤੇ ਕਰੀਅਰ ਬਾਰੇ ਮਾਰਗਦਰਸ਼ਨ'],
  ['Encouraging students to use the library', 'ਵਿਦਿਆਰਥੀਆਂ ਨੂੰ ਲਾਇਬ੍ਰੇਰੀ ਵਰਤਣ ਲਈ ਉਤਸ਼ਾਹਿਤ ਕਰਨਾ'],
  ['Introducing or adopting a new teaching best practice', 'ਪੜ੍ਹਾਉਣ ਦੀ ਨਵੀਂ ਸਰਵੋਤਮ ਪ੍ਰਥਾ ਸ਼ੁਰੂ ਕਰਨਾ ਜਾਂ ਅਪਣਾਉਣਾ'],
  ['Keenness to learn and improve', 'ਸਿੱਖਣ ਅਤੇ ਸੁਧਾਰ ਕਰਨ ਦੀ ਲਗਨ'],
  ['Computer skills and use of IT-enabled teaching', 'ਕੰਪਿਊਟਰ ਹੁਨਰ ਅਤੇ ਤਕਨਾਲੋਜੀ-ਆਧਾਰਿਤ ਅਧਿਆਪਨ'],
  ['Working knowledge of English and ability to explain concepts', 'ਅੰਗਰੇਜ਼ੀ ਦੀ ਜਾਣਕਾਰੀ ਅਤੇ ਵਿਸ਼ਿਆਂ ਨੂੰ ਸਮਝਾਉਣ ਦੀ ਸਮਰੱਥਾ'],
  ['Conducting class tests and maintaining complete records', 'ਕਲਾਸ ਟੈਸਟ ਲੈਣਾ ਅਤੇ ਰਿਕਾਰਡ ਪੂਰਾ ਰੱਖਣਾ'],
];
const nonTeachingCriteria = [
  ['Quality and accuracy of assigned work', 'ਸੌਂਪੇ ਕੰਮ ਦੀ ਗੁਣਵੱਤਾ ਅਤੇ ਸਹੀਪਣ'],
  ['Completion of tasks within deadlines', 'ਨਿਰਧਾਰਤ ਸਮੇਂ ਅੰਦਰ ਕੰਮ ਪੂਰਾ ਕਰਨਾ'],
  ['Attendance, punctuality and regularity', 'ਹਾਜ਼ਰੀ, ਸਮੇਂ ਦੀ ਪਾਬੰਦੀ ਅਤੇ ਨਿਯਮਿਤਤਾ'],
  ['Knowledge of job procedures and school policies', 'ਕੰਮ ਦੀਆਂ ਪ੍ਰਕਿਰਿਆਵਾਂ ਅਤੇ ਸਕੂਲ ਨੀਤੀਆਂ ਦੀ ਜਾਣਕਾਰੀ'],
  ['Maintenance of records, registers and documentation', 'ਰਿਕਾਰਡ, ਰਜਿਸਟਰ ਅਤੇ ਦਸਤਾਵੇਜ਼ਾਂ ਦੀ ਸੰਭਾਲ'],
  ['Communication with students, parents and colleagues', 'ਵਿਦਿਆਰਥੀਆਂ, ਮਾਪਿਆਂ ਅਤੇ ਸਹਿਕਰਮੀਆਂ ਨਾਲ ਸੰਚਾਰ'],
  ['Professional conduct, integrity and confidentiality', 'ਪੇਸ਼ੇਵਰ ਵਿਹਾਰ, ਇਮਾਨਦਾਰੀ ਅਤੇ ਗੋਪਨੀਯਤਾ'],
  ['Teamwork and cooperation across departments', 'ਟੀਮ ਵਰਕ ਅਤੇ ਵਿਭਾਗਾਂ ਵਿਚਕਾਰ ਸਹਿਯੋਗ'],
  ['Care and maintenance of equipment, materials or facilities', 'ਸਾਮਾਨ, ਸਮੱਗਰੀ ਜਾਂ ਸਹੂਲਤਾਂ ਦੀ ਦੇਖਭਾਲ'],
  ['Digital skills and use of relevant systems', 'ਡਿਜ਼ੀਟਲ ਹੁਨਰ ਅਤੇ ਸੰਬੰਧਿਤ ਪ੍ਰਣਾਲੀਆਂ ਦੀ ਵਰਤੋਂ'],
  ['Initiative, problem-solving and adaptability', 'ਪਹਿਲਕਦਮੀ, ਸਮੱਸਿਆ ਹੱਲ ਅਤੇ ਅਨੁਕੂਲਤਾ'],
  ['Safety, cleanliness and student support where relevant', 'ਸੁਰੱਖਿਆ, ਸਫ਼ਾਈ ਅਤੇ ਲੋੜ ਅਨੁਸਾਰ ਵਿਦਿਆਰਥੀ ਸਹਾਇਤਾ'],
];
const blankForm = () => ({ employeeId: '', employeeName: '', schoolName: '', year: new Date().getFullYear().toString(), subject: '', designation: '', employmentType: 'Regular', staffCategory: 'teaching', academicNotes: '', specialAchievements: '', extraResponsibilities: '', remarks: '', scores: Array(20).fill(''), principalRemarks: '', assistantDirectorRemarks: '', secretaryRemarks: '', evidence: [] as { name: string; url: string; note: string }[] });

export default function ACRPerformancePage() {
  const db = useFirestore();
  const router = useRouter();
  const { toast } = useToast();
  const { currentUser, currentUserProfile, currentBranchId, employees, branches } = useData();
  const [punjabi, setPunjabi] = React.useState(false);
  const [includeContractType2, setIncludeContractType2] = React.useState(false);
  const [form, setForm] = React.useState<any>(blankForm());
  const [records, setRecords] = React.useState<ACRRecord[]>([]);
  const [selectedId, setSelectedId] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [recordSearch, setRecordSearch] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState('all');
  const [staffSearch, setStaffSearch] = React.useState('');
  const [staffCategoryFilter, setStaffCategoryFilter] = React.useState('all');
  const role = String(currentUserProfile?.role || '').toLowerCase();
  const stage: Stage = role === 'principal' ? 'principal' : role === 'assistant_director' ? 'assistant_director' : role === 'executive' ? 'secretary' : 'branch';
  const isSecretary = stage === 'secretary';
  const isReviewer = stage === 'principal' || stage === 'assistant_director' || isSecretary;
  const labels = punjabi ? {
    title: 'ਅਧਿਆਪਕ ਏ.ਸੀ.ਆਰ. ਕਾਰਗੁਜ਼ਾਰੀ ਮੁਲਾਂਕਣ', description: 'ਸ਼ਾਖਾ ਤੋਂ ਪ੍ਰਿੰਸੀਪਲ, ਸਹਾਇਕ ਡਾਇਰੈਕਟਰ ਅਤੇ ਸਕੱਤਰ ਸਿੱਖਿਆ ਤੱਕ ਡਿਜ਼ੀਟਲ ਕਾਰਜ-ਪ੍ਰਵਾਹ',
    employee: 'ਕਰਮਚਾਰੀ ਦਾ ਨਾਮ', school: 'ਸੰਸਥਾ / ਸਕੂਲ ਦਾ ਨਾਮ', year: 'ਰਿਪੋਰਟ ਦਾ ਸਾਲ', subject: 'ਵਿਸ਼ਾ', designation: 'ਅਹੁਦਾ', save: 'ਡਰਾਫਟ ਸੰਭਾਲੋ', submit: 'ਅਗਲੇ ਪੱਧਰ ਨੂੰ ਭੇਜੋ', approve: 'ਅੰਤਿਮ ਮਨਜ਼ੂਰੀ ਦਿਓ', list: 'ਏ.ਸੀ.ਆਰ. ਰਿਕਾਰਡ', details: 'ਮੁੱਢਲੀ ਜਾਣਕਾਰੀ', academics: 'ਅਕਾਦਮਿਕ ਕਾਰਗੁਜ਼ਾਰੀ', responsibilities: 'ਅਧਿਆਪਨ ਤੋਂ ਇਲਾਵਾ ਜ਼ਿੰਮੇਵਾਰੀਆਂ', remarks: 'ਟਿੱਪਣੀਆਂ', score: 'ਅੰਕ (ਹਰੇਕ ਲਈ ਵੱਧ ਤੋਂ ਵੱਧ 5)', total: 'ਮਾਪਦੰਡਾਂ ਦੇ ਕੁੱਲ ਅੰਕ', load: 'ਰਿਫ੍ਰੈਸ਼', empty: 'ਕੋਈ ਏ.ਸੀ.ਆਰ. ਰਿਕਾਰਡ ਨਹੀਂ ਮਿਲਿਆ', view: 'ਖੋਲ੍ਹੋ', final: 'ਸਕੱਤਰ ਸਿੱਖਿਆ ਦੀ ਅੰਤਿਮ ਮਨਜ਼ੂਰੀ ਲਾਜ਼ਮੀ ਹੈ'
  } : {
    title: 'Staff ACR Performance Assessment', description: 'Separate teaching and non-teaching appraisal forms with workflow from Branch to Principal, Assistant Director and Secretary Education',
    employee: 'Employee name', school: 'Institution / school name', year: 'Report year', subject: 'Subject', designation: 'Designation', save: 'Save draft', submit: 'Submit to next stage', approve: 'Give final approval', list: 'ACR records', details: 'Employee details', academics: 'Academic performance', responsibilities: 'Responsibilities beyond teaching', remarks: 'Remarks', score: 'Score (maximum 5 each)', total: 'Criteria total', load: 'Refresh', empty: 'No ACR records found', view: 'Open', final: 'Final approval is reserved for Secretary Education'
  };
  const loadRecords = React.useCallback(async () => {
    if (!db || !currentUser) return;
    try {
      const snap = await getDocs(query(collection(db, 'acrRecords'), orderBy('updatedAt', 'desc')));
      setRecords(snap.docs.map(d => ({ id: d.id, ...d.data() } as ACRRecord)));
    } catch (e) {
      console.error('Unable to load ACR records', e);
      toast({ title: 'Could not load ACR records', description: 'Check Firestore rules for the acrRecords collection.', variant: 'destructive' });
    }
  }, [db, currentUser, toast]);
  React.useEffect(() => { void loadRecords(); }, [loadRecords]);
  const isNonTeaching = form.staffCategory === 'non_teaching';
  const activeCriteria = isNonTeaching ? nonTeachingCriteria : criteria;
  const maxScore = activeCriteria.length * 5;
  const total = (form.scores || []).slice(0, activeCriteria.length).reduce((sum: number, value: string) => sum + Math.max(0, Math.min(5, Number(value) || 0)), 0);
  const isContractType2 = (value: unknown) => /contract\s*type\s*2|type\s*2/i.test(String(value || '').trim());
  const selectedRecord = records.find(r => r.id === selectedId);
  const scoreForRecord = (record: ACRRecord) => (record.form?.scores || []).reduce((sum: number, value: string) => sum + Math.max(0, Math.min(5, Number(value) || 0)), 0);
  const maxScoreForRecord = (record: ACRRecord) => (record.form?.staffCategory === 'non_teaching' ? nonTeachingCriteria.length : criteria.length) * 5;
  const filteredRecords = records.filter(record => {
    const queryText = recordSearch.trim().toLowerCase();
    const matchesSearch = !queryText || [record.employeeName, record.schoolName, record.subject, record.designation, record.year].some(value => String(value || '').toLowerCase().includes(queryText));
    const matchesStatus = statusFilter === 'all' || (record.status || 'branch') === statusFilter;
    return matchesSearch && matchesStatus;
  });
  const staffPerformanceRows = React.useMemo(() => {
    const roster = (employees || []).slice();
    return roster.map((employee: any) => {
      const employeeRecords = records
        .filter(record => (record.employeeId && record.employeeId === employee.id) ||
          (!record.employeeId && String(record.employeeName || '').trim().toLowerCase() === String(employee.name || '').trim().toLowerCase()))
        .sort((a, b) => {
          const toTime = (value: any) => value?.toDate ? value.toDate().getTime() : value ? new Date(value).getTime() : 0;
          return toTime(b.updatedAt) - toTime(a.updatedAt);
        });
      const latest = employeeRecords[0];
      const branch = (branches || []).find((item: any) => item.id === employee.branchId || item.branchId === employee.branchId);
      const averagePercent = employeeRecords.length
        ? Math.round(employeeRecords.reduce((sum, record) => sum + (maxScoreForRecord(record) ? scoreForRecord(record) / maxScoreForRecord(record) * 100 : 0), 0) / employeeRecords.length)
        : null;
      const latestScores = (latest?.form?.scores || []).map((value: any) => value === '' || value == null ? '' : Number(value));
      return {
        employee,
        branchName: branch?.branchName || branch?.name || employee.branchCode || '',
        latest,
        recordCount: employeeRecords.length,
        averagePercent,
        latestScore: latest ? scoreForRecord(latest) : null,
        latestMax: latest ? maxScoreForRecord(latest) : null,
        latestScores,
        category: employee.staffCategory || employee.facultyType || latest?.form?.staffCategory || (/teacher|principal|lecturer|instructor|educator|faculty/i.test(String(employee.designation || '')) ? 'Teaching' : 'Non-teaching'),
      };
    }).sort((a, b) => String(a.employee.name || '').localeCompare(String(b.employee.name || '')));
  }, [employees, records, branches]);
  const filteredStaffPerformanceRows = staffPerformanceRows.filter(row => {
    const search = staffSearch.trim().toLowerCase();
    const matchesSearch = !search || [
      row.employee.name, row.employee.employeeId, row.employee.empCode, row.employee.designation,
      row.employee.contractType, row.branchName, row.employee.email, row.employee.officialEmail,
      row.employee.phoneNumber, row.employee.phone, row.employee.groupId
    ].some(value => String(value || '').toLowerCase().includes(search));
    const category = String(row.category || '').toLowerCase();
    const matchesCategory = staffCategoryFilter === 'all' ||
      (staffCategoryFilter === 'teaching' ? (/teach|faculty/i.test(category) && !/non.?teach/i.test(category)) : (!/teach|faculty/i.test(category) || /non.?teach/i.test(category)));
    return matchesSearch && matchesCategory;
  });
  const exportAllStaffPerformance = () => {
    const headers = [
      'Sr. No.', 'Staff ID', 'Employee Name', 'Designation', 'Department / Group ID', 'Staff Category',
      'Contract Type', 'Employment Nature', 'Staff Status', 'School / Branch', 'Branch Code',
      'Appointment Date', 'Joining Date', 'Official Email', 'Phone', 'Highest Qualification',
      'Subjects', 'Previous Experience', 'Allowed CL', 'Remaining CL', 'Allowed ML', 'Remaining ML',
      'ACR Records Count', 'Average Performance %', 'Latest ACR Year', 'Latest ACR Type',
      'Latest ACR Score', 'Latest ACR Maximum', 'Latest ACR Performance %', 'Latest ACR Status',
      'Latest ACR Subject', 'Latest ACR School', 'Annual Work / Academic Summary',
      'Special Achievements / Improvements', 'Additional Responsibilities', 'Employee Remarks',
      'Principal Remarks', 'Assistant Director Remarks', 'Secretary Education Remarks',
      'Supporting Evidence', 'Approval / Activity History',
      ...Array.from({ length: criteria.length }, (_, i) => 'Teaching Criterion ' + (i + 1) + ' Score'),
      ...Array.from({ length: nonTeachingCriteria.length }, (_, i) => 'Non-teaching Criterion ' + (i + 1) + ' Score'),
    ];
    const rows = staffPerformanceRows.map((row, index) => {
      const employee = row.employee;
      const latest = row.latest;
      const formData = latest?.form || {};
      const scorePercent = row.latestScore !== null && row.latestMax ? Math.round(row.latestScore / row.latestMax * 100) : '';
      const teachingScores = Array.from({ length: criteria.length }, (_, i) => (formData.staffCategory || latest?.staffCategory) === 'non_teaching' ? '' : (formData.scores?.[i] ?? ''));
      const nonTeachingScores = Array.from({ length: nonTeachingCriteria.length }, (_, i) => (formData.staffCategory || latest?.staffCategory) === 'non_teaching' ? (formData.scores?.[i] ?? '') : '');
      return [
        index + 1, employee.employeeId || employee.empCode || employee.biometricId || '', employee.name || '',
        employee.designation || '', employee.groupId || '', row.category || '', employee.contractType || '',
        employee.employmentNature || employee.appointmentType || '', employee.status || '', row.branchName,
        employee.branchCode || '', employee.appointmentDate || '', employee.joiningDate || '',
        employee.officialEmail || employee.email || '', employee.phoneNumber || employee.phone || employee.mobileNumber || '',
        employee.highestQualification || employee.qualificationDetails || '', (employee.subjects || []).join('; '),
        employee.previousExperience || '', employee.allowedCL ?? '', employee.remainingCL ?? '',
        employee.allowedML ?? '', employee.remainingML ?? '', row.recordCount, row.averagePercent ?? '',
        latest?.year || '', formData.staffCategory || latest?.staffCategory || '', row.latestScore ?? '',
        row.latestMax ?? '', scorePercent, latest?.status || 'No ACR', latest?.subject || '',
        latest?.schoolName || row.branchName, formData.academicNotes || '', formData.specialAchievements || '',
        formData.extraResponsibilities || '', formData.remarks || '', formData.principalRemarks || '',
        formData.assistantDirectorRemarks || '', formData.secretaryRemarks || '',
        (formData.evidence || []).map((item: any) => [item.name, item.url, item.note].filter(Boolean).join(' — ')).join(' | '),
        (latest?.history || []).map((item: any) => [item.action, item.name, item.stage, item.at].filter(Boolean).join(' / ')).join(' | '),
        ...teachingScores, ...nonTeachingScores,
      ];
    });
    const worksheet = XLSX.utils.aoa_to_sheet([headers, ...rows]);
    worksheet['!cols'] = headers.map((header, index) => ({
      wch: index < 4 ? 20 : index < 12 ? 18 : index < 22 ? 16 : index < 30 ? 18 : index < 42 ? 28 : 14
    }));
    worksheet['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: Math.max(rows.length, 1), c: headers.length - 1 } }) };
    worksheet['!freeze'] = { xSplit: 3, ySplit: 1, topLeftCell: 'D2', activePane: 'bottomRight', state: 'frozen' };
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Staff Performance Summary');
    XLSX.writeFile(workbook, 'SGPC_All_Staff_Performance_Summary.xlsx');
    toast({ title: 'Staff summary downloaded', description: rows.length + ' staff records exported to one Excel sheet.' });
  };
  const exportRecords = () => {
    const rows = [['Employee', 'Institution', 'Year', 'Subject', 'Designation', 'Score', 'Workflow status', 'Last updated']];
    filteredRecords.forEach(record => rows.push([
      record.employeeName || '', record.schoolName || '', record.year || '', record.subject || '',
      record.designation || '', `${scoreForRecord(record)}/${maxScoreForRecord(record)}`, record.status || 'branch',
      record.updatedAt?.toDate ? record.updatedAt.toDate().toISOString() : ''
    ]));
    const csv = rows.map(row => row.map(value => '"' + String(value).replace(/"/g, '""') + '"').join(',')).join('\r\n');
    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'sgpc-staff-performance-records.csv';
    anchor.click();
    URL.revokeObjectURL(url);
  };
  const editable = !selectedId || (selectedRecord?.status === stage && String(selectedRecord?.status || '') !== 'approved') || (isSecretary && selectedRecord?.status === 'secretary');
  const update = (key: string, value: any) => setForm((old: any) => ({ ...old, [key]: value }));
  const currentSchoolName = React.useMemo(() => {
    const branch = (branches || []).find(item =>
      item.id === currentBranchId ||
      item.branchId === currentBranchId ||
      item.id === currentUserProfile?.branchId ||
      item.branchId === currentUserProfile?.branchId
    );
    return String(
      branch?.branchName ||
      (currentUserProfile as any)?.branchName ||
      (currentUserProfile as any)?.schoolName ||
      (currentUserProfile as any)?.subheader ||
      currentUserProfile?.displayName ||
      ''
    ).trim();
  }, [branches, currentBranchId, currentUserProfile]);
  const selectEmployee = React.useCallback((employeeId: string) => {
    const employee = (employees || []).find(item => item.id === employeeId);
    if (!employee) return;
    const employeeBranch = (branches || []).find(branch => branch.id === employee.branchId || branch.branchId === employee.branchId);
    setForm((old: any) => ({
      ...old,
      employeeId: employee.id,
      employeeName: employee.name,
      schoolName: employeeBranch?.branchName || currentSchoolName || employee.branchCode || '',
      designation: employee.designation || '',
      employmentType: employee.contractType || 'Regular',
      staffCategory: /teacher|principal|lecturer|instructor|educator|faculty/i.test(String(employee.designation || '')) ? 'teaching' : 'non_teaching',
      scores: Array(/teacher|principal|lecturer|instructor|educator|faculty/i.test(String(employee.designation || '')) ? criteria.length : nonTeachingCriteria.length).fill(''),
    }));
  }, [employees, branches, currentSchoolName]);
  React.useEffect(() => {
    if (selectedId || form.employeeId || !employees?.length) return;
    const linkedEmployeeId = currentUserProfile?.linkedEmployeeDocId || currentUserProfile?.employeeId;
    const linkedEmployee = linkedEmployeeId ? employees.find(employee => employee.id === linkedEmployeeId) : undefined;
    if (linkedEmployee || employees.length === 1) selectEmployee(linkedEmployee?.id || employees[0].id);
  }, [currentUserProfile?.employeeId, currentUserProfile?.linkedEmployeeDocId, employees, form.employeeId, selectedId, selectEmployee]);
  const openRecord = (record: ACRRecord) => { setSelectedId(record.id); setForm({ ...blankForm(), ...(record.form || {}), employeeId: record.employeeId || record.form?.employeeId || '', employeeName: record.employeeName || record.form?.employeeName || '', schoolName: currentSchoolName || record.schoolName || record.form?.schoolName || '', year: record.year || record.form?.year || '', staffCategory: record.form?.staffCategory || 'teaching' }); };
  const save = async (submit: boolean, finalApprove = false, assistantApprove = false) => {
    if (!db || !currentUser || !currentUserProfile) return;
    if (!form.employeeName.trim() || !form.schoolName.trim() || !form.year.trim()) {
      toast({ title: punjabi ? 'ਲੋੜੀਂਦੀ ਜਾਣਕਾਰੀ ਭਰੋ' : 'Required fields missing', description: punjabi ? 'ਕਰਮਚਾਰੀ, ਸਕੂਲ ਅਤੇ ਸਾਲ ਭਰੋ।' : 'Enter employee, school and report year.', variant: 'destructive' }); return;
    }
    const existing = records.find(r => r.id === selectedId);
    if (existing && existing.status !== stage && !finalApprove) {
      toast({ title: 'Stage restricted', description: 'This ACR is not currently assigned to your workflow stage.', variant: 'destructive' }); return;
    }
    if (finalApprove && !isSecretary) {
      toast({ title: 'Not authorized', description: 'Only Secretary Education can give final approval.', variant: 'destructive' }); return;
    }
    setBusy(true);
    try {
      const nextStage: Stage = finalApprove ? 'approved' : assistantApprove ? 'secretary' : submit ? (stage === 'branch' ? 'principal' : stage === 'principal' ? 'assistant_director' : stage) : stage;
      const historyEntry = { action: finalApprove ? 'Final approval' : assistantApprove ? 'Assistant Director approved and forwarded to Secretary Education' : submit ? 'Submitted' : 'Draft saved', stage, by: currentUser.uid, name: currentUserProfile.displayName || currentUser.email || '', at: new Date().toISOString() };
      const payload = { employeeId: form.employeeId || '', employeeName: form.employeeName, schoolName: currentSchoolName || form.schoolName, year: form.year, subject: form.subject, designation: form.designation, branchId: currentBranchId || currentUserProfile.branchId || '', form: { ...form, schoolName: currentSchoolName || form.schoolName, scores: (form.scores || []).slice(0, activeCriteria.length) }, staffCategory: form.staffCategory || 'teaching', employmentType: form.employmentType || 'Regular', status: nextStage, currentStage: nextStage, updatedBy: currentUser.uid, updatedAt: serverTimestamp(), history: [...(existing?.history || []), historyEntry], ...(existing ? {} : { createdBy: currentUser.uid, createdAt: serverTimestamp() }) };
      if (selectedId) await updateDoc(doc(db, 'acrRecords', selectedId), payload);
      else { const created = await addDoc(collection(db, 'acrRecords'), payload); setSelectedId(created.id); }
      toast({ title: finalApprove ? (punjabi ? 'ਏ.ਸੀ.ਆਰ. ਮਨਜ਼ੂਰ ਹੋ ਗਈ' : 'ACR finally approved') : assistantApprove ? (punjabi ? 'ਸਕੱਤਰ ਸਿੱਖਿਆ ਨੂੰ ਭੇਜ ਦਿੱਤਾ' : 'Assistant Director approved and forwarded to Secretary Education') : submit ? (punjabi ? 'ਅਗਲੇ ਪੱਧਰ ਨੂੰ ਭੇਜ ਦਿੱਤਾ' : 'ACR forwarded') : (punjabi ? 'ਡਰਾਫਟ ਸੰਭਾਲਿਆ ਗਿਆ' : 'Draft saved') });
      await loadRecords();
      if (submit || finalApprove || assistantApprove) { setSelectedId(''); setForm(blankForm()); }
    } catch (e) {
      toast({ title: punjabi ? 'ਕਾਰਵਾਈ ਅਸਫਲ' : 'Action failed', description: e instanceof Error ? e.message : 'Check Firestore permissions for ACR workflow.', variant: 'destructive' });
    } finally { setBusy(false); }
  };
  if (!currentUser || !currentUserProfile) return <div className="p-8">Loading ACR access…</div>;
  return <main className="min-h-screen space-y-6 p-4 md:p-8">
    <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-center gap-3"><div className="rounded-2xl bg-violet-100 p-3 text-violet-700"><FileText className="h-7 w-7" /></div><div><h1 className="text-2xl font-black">{labels.title}</h1><p className="text-sm text-muted-foreground">{labels.description}</p></div></div>
      <div className="flex gap-2"><Button variant="outline" onClick={() => setPunjabi(v => !v)}><Languages className="mr-2 h-4 w-4" />{punjabi ? 'English' : 'ਪੰਜਾਬੀ'}</Button><Button variant="outline" onClick={() => void loadRecords()}><RefreshCw className="mr-2 h-4 w-4" />{labels.load}</Button></div>
    </header>
    <div className="flex flex-wrap gap-2 text-sm"><Badge variant="secondary">{stage === 'branch' ? (punjabi ? 'ਸ਼ਾਖਾ' : 'Branch') : stage === 'principal' ? (punjabi ? 'ਪ੍ਰਿੰਸੀਪਲ' : 'Principal') : stage === 'assistant_director' ? (punjabi ? 'ਸਹਾਇਕ ਡਾਇਰੈਕਟਰ' : 'Assistant Director') : (punjabi ? 'ਸਕੱਤਰ ਸਿੱਖਿਆ' : 'Secretary Education')}</Badge><Badge variant="outline">{labels.final}</Badge></div>
    <Card><CardHeader><CardTitle>{labels.details}</CardTitle><CardDescription>{punjabi ? 'ਅਧਿਕਾਰਤ ਏ.ਸੀ.ਆਰ. ਪ੍ਰੋਫਾਰਮਾ ਦੇ ਮੁੱਖ ਖੇਤਰ' : 'Core fields from the official ACR proforma'}</CardDescription></CardHeader><CardContent className="grid gap-4 md:grid-cols-2">
      <div className="space-y-2">
        <label className="flex items-center gap-2 text-sm"><Switch checked={includeContractType2} onCheckedChange={setIncludeContractType2} disabled={!editable} /><span>{punjabi ? 'ACR ਵਿੱਚ Contract Type 2 ਕਰਮਚਾਰੀ ਸ਼ਾਮਲ ਕਰੋ' : 'Include Contract Type 2 staff in ACR'}</span></label>
        <label className="space-y-1 text-sm block">{labels.employee}<Select value={form.employeeId || undefined} onValueChange={selectEmployee} disabled={!editable}><SelectTrigger><SelectValue placeholder="Select staff from dossier" /></SelectTrigger><SelectContent>{(employees || []).filter(employee => employee.status !== 'Inactive' && (includeContractType2 || !isContractType2(employee.contractType))).map(employee => <SelectItem key={employee.id} value={employee.id}>{employee.name}{employee.employeeId ? ` · ${employee.employeeId}` : ''}{employee.contractType ? ` · ${employee.contractType}` : ''}</SelectItem>)}</SelectContent></Select></label>
      </div>
      <label className="space-y-1 text-sm">{labels.school}<Input value={currentSchoolName || form.schoolName} readOnly disabled={!editable} onChange={e => update('schoolName', e.target.value)} /></label>
      <label className="space-y-1 text-sm">{labels.year}<Input value={form.year} disabled={!editable} onChange={e => update('year', e.target.value)} /></label>
      <label className="space-y-1 text-sm">{labels.subject}<Input value={form.subject} disabled={!editable} onChange={e => update('subject', e.target.value)} /></label>
      <label className="space-y-1 text-sm">{labels.designation}<Input value={form.designation} readOnly={Boolean(form.employeeId)} disabled={!editable} onChange={e => update('designation', e.target.value)} /></label>
      <label className="space-y-1 text-sm">{punjabi ? 'ਕਰਮਚਾਰੀ ਦੀ ਸ਼੍ਰੇਣੀ' : 'Staff appraisal type'}<Select value={form.staffCategory || 'teaching'} onValueChange={value => { update('staffCategory', value); update('scores', Array(value === 'non_teaching' ? nonTeachingCriteria.length : criteria.length).fill('')); }} disabled={!editable}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="teaching">{punjabi ? 'ਅਧਿਆਪਨ ਸਟਾਫ' : 'Teaching staff'}</SelectItem><SelectItem value="non_teaching">{punjabi ? 'ਗੈਰ-ਅਧਿਆਪਨ ਸਟਾਫ' : 'Non-teaching staff'}</SelectItem></SelectContent></Select></label>
      <label className="space-y-1 text-sm">{punjabi ? 'ਕੰਟਰੈਕਟ ਦੀ ਕਿਸਮ' : 'Contract type'}<Input value={form.employmentType} readOnly disabled={!editable} /></label>
    </CardContent></Card>
    <Card><CardHeader><CardTitle>{isNonTeaching ? (punjabi ? 'ਗੈਰ-ਅਧਿਆਪਨ ਕੰਮ ਦੀ ਕਾਰਗੁਜ਼ਾਰੀ' : 'Non-teaching work performance') : labels.academics}</CardTitle><CardDescription>{isNonTeaching ? (punjabi ? 'ਪ੍ਰਸ਼ਾਸਕੀ ਕੰਮ, ਰਿਕਾਰਡ, ਸਮੇਂ ਦੀ ਪਾਬੰਦੀ, ਸੇਵਾ ਅਤੇ ਸਹਿਯੋਗ' : 'Administrative duties, records, punctuality, service quality and teamwork') : (punjabi ? 'ਸਾਲਾਨਾ ਨਤੀਜੇ, ਪ੍ਰਾਪਤੀਆਂ ਅਤੇ ਅਕਾਦਮਿਕ ਯੋਗਦਾਨ' : 'Annual results, achievements and academic contribution')}</CardDescription></CardHeader><CardContent className="space-y-4">
      <label className="block space-y-1 text-sm">{isNonTeaching ? (punjabi ? 'ਸਾਲਾਨਾ ਕੰਮ ਅਤੇ ਮੁੱਖ ਜ਼ਿੰਮੇਵਾਰੀਆਂ' : 'Annual work summary and key responsibilities') : (punjabi ? 'ਸਾਲਾਨਾ ਨਤੀਜੇ ਅਤੇ ਪੜ੍ਹਾਏ ਵਿਸ਼ੇ' : 'Annual results and subjects taught')}<Textarea disabled={!editable} value={form.academicNotes} onChange={e => update('academicNotes', e.target.value)} rows={3} /></label>
      <label className="block space-y-1 text-sm">{isNonTeaching ? (punjabi ? 'ਕੰਮ ਵਿੱਚ ਸੁਧਾਰ ਅਤੇ ਵਿਸ਼ੇਸ਼ ਯੋਗਦਾਨ' : 'Process improvements and special contributions') : (punjabi ? 'ਵਿਸ਼ੇਸ਼ ਪ੍ਰਾਪਤੀਆਂ' : 'Special achievements in the subject')}<Textarea disabled={!editable} value={form.specialAchievements} onChange={e => update('specialAchievements', e.target.value)} rows={3} /></label>
      <label className="block space-y-1 text-sm">{isNonTeaching ? (punjabi ? 'ਵਾਧੂ ਡਿਊਟੀਆਂ ਅਤੇ ਵਿਭਾਗੀ ਸਹਿਯੋਗ' : 'Additional duties and departmental support') : labels.responsibilities}<Textarea disabled={!editable} value={form.extraResponsibilities} onChange={e => update('extraResponsibilities', e.target.value)} rows={3} /></label>
    </CardContent></Card>
    <Card><CardHeader><CardTitle><Paperclip className="mr-2 inline h-5 w-5" />{punjabi ? 'ਸਬੂਤੀ ਦਸਤਾਵੇਜ਼' : 'Supporting evidence documents'}</CardTitle><CardDescription>{punjabi ? 'ਨਤੀਜੇ, ਸਰਟੀਫਿਕੇਟ, ਹਾਜ਼ਰੀ, ਪ੍ਰਾਪਤੀਆਂ ਜਾਂ ਹੋਰ ਸਹਾਇਕ ਦਸਤਾਵੇਜ਼ਾਂ ਦੇ ਲਿੰਕ ਜੋੜੋ।' : 'Attach evidence by adding a document name and a secure file URL, such as result sheets, certificates, attendance records or achievement proofs.'}</CardDescription></CardHeader><CardContent className="space-y-3">
      {(form.evidence || []).map((item: any, index: number) => <div key={index} className="grid gap-2 rounded-lg border p-3 md:grid-cols-[1fr_1fr_1fr_auto]"><Input disabled={!editable} placeholder={punjabi ? 'ਦਸਤਾਵੇਜ਼ ਦਾ ਨਾਮ' : 'Document name'} value={item.name} onChange={e => { const evidence=[...(form.evidence||[])]; evidence[index]={...evidence[index],name:e.target.value}; update('evidence',evidence); }} /><Input disabled={!editable} placeholder={punjabi ? 'ਫਾਈਲ URL' : 'Secure file URL'} value={item.url} onChange={e => { const evidence=[...(form.evidence||[])]; evidence[index]={...evidence[index],url:e.target.value}; update('evidence',evidence); }} /><Input disabled={!editable} placeholder={punjabi ? 'ਵੇਰਵਾ' : 'Evidence note'} value={item.note} onChange={e => { const evidence=[...(form.evidence||[])]; evidence[index]={...evidence[index],note:e.target.value}; update('evidence',evidence); }} /><Button type="button" variant="outline" disabled={!editable} onClick={() => update('evidence',(form.evidence||[]).filter((_:any,i:number)=>i!==index))}>×</Button></div>)}<Button type="button" variant="outline" disabled={!editable} onClick={() => update('evidence',[...(form.evidence||[]),{name:'',url:'',note:''}])}><Paperclip className="mr-2 h-4 w-4" />{punjabi ? 'ਸਬੂਤੀ ਦਸਤਾਵੇਜ਼ ਜੋੜੋ' : 'Add evidence document'}</Button>
      {(form.evidence||[]).filter((item:any)=>item.url).map((item:any,index:number)=><p key={index} className="text-sm"><a className="text-primary underline" href={item.url} target="_blank" rel="noreferrer">{item.name || item.url}</a>{item.note ? ' — '+item.note : ''}</p>)}
    </CardContent></Card>
    <Card><CardHeader><CardTitle>{punjabi ? 'ਭਾਗ III — ਸੰਖਿਆਤਮਕ ਮੁਲਾਂਕਣ' : 'Part III — Numerical assessment'}</CardTitle><CardDescription>{labels.score} · {labels.total}: <strong>{total}/{maxScore}</strong>. The uploaded proforma also includes academic result and other contribution marks reviewed as part of the overall assessment.</CardDescription></CardHeader><CardContent className="space-y-4">
      {activeCriteria.map((criterion, index) => <div key={index} className="grid gap-2 border-b pb-3 md:grid-cols-[1fr_100px] md:items-center"><label className="text-sm">{index + 1}. {criterion[punjabi ? 1 : 0]}</label><Input type="number" min="0" max="5" step="1" disabled={!editable} value={form.scores[index]} onChange={e => { const scores = [...form.scores]; scores[index] = e.target.value; update('scores', scores); }} /></div>)}
      <label className="block space-y-1 text-sm">{labels.remarks}<Textarea disabled={!editable} value={form.remarks} onChange={e => update('remarks', e.target.value)} rows={3} /></label>
    </CardContent></Card>
    {isReviewer && <Card><CardHeader><CardTitle>{punjabi ? 'ਸਮੀਖਿਆ ਅਤੇ ਟਿੱਪਣੀਆਂ' : 'Review notes'}</CardTitle></CardHeader><CardContent className="space-y-3">
      {stage === 'principal' && <Textarea value={form.principalRemarks} onChange={e => update('principalRemarks', e.target.value)} placeholder={punjabi ? 'ਪ੍ਰਿੰਸੀਪਲ ਦੀਆਂ ਟਿੱਪਣੀਆਂ' : 'Principal review notes'} disabled={!editable} />}
      {stage === 'assistant_director' && <Textarea value={form.assistantDirectorRemarks} onChange={e => update('assistantDirectorRemarks', e.target.value)} placeholder={punjabi ? 'ਸਹਾਇਕ ਡਾਇਰੈਕਟਰ ਦੀਆਂ ਟਿੱਪਣੀਆਂ' : 'Assistant Director review notes'} disabled={!editable} />}
      {isSecretary && <Textarea value={form.secretaryRemarks} onChange={e => update('secretaryRemarks', e.target.value)} placeholder={punjabi ? 'ਸਕੱਤਰ ਸਿੱਖਿਆ ਦੀਆਂ ਟਿੱਪਣੀਆਂ' : 'Secretary Education final remarks'} disabled={!editable} />}
    </CardContent></Card>}
    <div className="flex flex-wrap gap-2"><Button disabled={busy || !editable} variant="outline" onClick={() => void save(false)}><Save className="mr-2 h-4 w-4" />{labels.save}</Button><Button disabled={busy || !editable} onClick={() => void save(true)}><Send className="mr-2 h-4 w-4" />{labels.submit}</Button>{stage === 'assistant_director' && <Button disabled={busy || !editable} className="bg-blue-600 hover:bg-blue-700" onClick={() => void save(false, false, true)}><ShieldCheck className="mr-2 h-4 w-4" />{punjabi ? 'ਮਨਜ਼ੂਰ ਕਰਕੇ ਸਕੱਤਰ ਨੂੰ ਭੇਜੋ' : 'Approve & forward to Secretary'}</Button>}{isSecretary && <Button disabled={busy || !editable} className="bg-emerald-600 hover:bg-emerald-700" onClick={() => void save(false, true)}><CheckCircle2 className="mr-2 h-4 w-4" />{labels.approve}</Button>}{selectedId && <Button variant="ghost" onClick={() => { setSelectedId(''); setForm(blankForm()); }}>New ACR</Button>}</div>
    <Card className="border-violet-200">
      <CardHeader className="gap-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2"><BarChart3 className="h-5 w-5 text-violet-600" />Overall Staff Performance Dashboard</CardTitle>
            <CardDescription>One consolidated view of every staff dossier, latest ACR result, previous ACR count, workflow status and staff profile details. Staff without an ACR are included too.</CardDescription>
          </div>
          <Button onClick={exportAllStaffPerformance} disabled={staffPerformanceRows.length === 0}>
            <Download className="mr-2 h-4 w-4" />Download All Staff Summary (.xlsx)
          </Button>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-xl border p-3"><p className="text-xs text-muted-foreground">Total staff in dossier</p><p className="mt-1 text-2xl font-black">{staffPerformanceRows.length}</p></div>
          <div className="rounded-xl border p-3"><p className="text-xs text-muted-foreground">Staff with ACR</p><p className="mt-1 text-2xl font-black">{staffPerformanceRows.filter(row => row.recordCount > 0).length}</p></div>
          <div className="rounded-xl border p-3"><p className="text-xs text-muted-foreground">No ACR record yet</p><p className="mt-1 text-2xl font-black">{staffPerformanceRows.filter(row => row.recordCount === 0).length}</p></div>
          <div className="rounded-xl border p-3"><p className="text-xs text-muted-foreground">Average latest score</p><p className="mt-1 text-2xl font-black">{(() => { const scored = staffPerformanceRows.filter(row => row.latestScore !== null && row.latestMax); return scored.length ? Math.round(scored.reduce((sum, row) => sum + (row.latestScore! / row.latestMax!) * 100, 0) / scored.length) + '%' : '—'; })()}</p></div>
        </div>
        <div className="grid gap-2 md:grid-cols-[1fr_220px]">
          <div className="relative"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input className="pl-9" value={staffSearch} onChange={e => setStaffSearch(e.target.value)} placeholder="Search staff name, ID, designation, contract or school..." /></div>
          <Select value={staffCategoryFilter} onValueChange={setStaffCategoryFilter}><SelectTrigger><SelectValue placeholder="Filter staff category" /></SelectTrigger><SelectContent><SelectItem value="all">All staff categories</SelectItem><SelectItem value="teaching">Teaching staff</SelectItem><SelectItem value="non_teaching">Non-teaching staff</SelectItem></SelectContent></Select>
        </div>
      </CardHeader>
      <CardContent>
        <div className="max-h-[520px] overflow-auto rounded-xl border">
          <table className="w-full min-w-[1050px] text-left text-sm">
            <thead className="sticky top-0 z-10 bg-muted">
              <tr>{['Staff ID / Name','Designation & Type','School / Branch','Contract','Latest ACR','Latest Score','All-time Avg.','Records','Status'].map(heading => <th key={heading} className="whitespace-nowrap px-3 py-3 font-semibold">{heading}</th>)}</tr>
            </thead>
            <tbody>
              {filteredStaffPerformanceRows.map(row => <tr key={row.employee.id} className="border-t hover:bg-muted/40">
                <td className="px-3 py-3"><div className="font-semibold">{row.employee.name || '—'}</div><div className="text-xs text-muted-foreground">{row.employee.employeeId || row.employee.empCode || row.employee.biometricId || 'No staff ID'}</div></td>
                <td className="px-3 py-3"><div>{row.employee.designation || '—'}</div><div className="text-xs text-muted-foreground">{row.category || '—'}</div></td>
                <td className="px-3 py-3">{row.branchName || '—'}</td>
                <td className="px-3 py-3">{row.employee.contractType || 'Regular'}</td>
                <td className="px-3 py-3">{row.latest?.year || '—'}</td>
                <td className="px-3 py-3">{row.latestScore !== null ? <span className="font-bold">{row.latestScore}/{row.latestMax} ({Math.round(row.latestScore / (row.latestMax || 1) * 100)}%)</span> : '—'}</td>
                <td className="px-3 py-3">{row.averagePercent === null ? '—' : row.averagePercent + '%'}</td>
                <td className="px-3 py-3">{row.recordCount}</td>
                <td className="px-3 py-3"><Badge variant={row.latest?.status === 'approved' ? 'default' : row.latest ? 'secondary' : 'outline'}>{row.latest?.status === 'approved' ? 'Approved' : row.latest ? 'In review' : 'No ACR'}</Badge></td>
              </tr>)}
              {filteredStaffPerformanceRows.length === 0 && <tr><td colSpan={9} className="px-3 py-8 text-center text-muted-foreground">No staff match this search.</td></tr>}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">The Excel download is a single worksheet with one row per staff member, profile details, latest ACR scores and comments, approval history, evidence references, and criterion-level marks. Sensitive government IDs and bank account details are intentionally excluded.</p>
      </CardContent>
    </Card>
    <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {[
        { label: 'Total ACR records', value: records.length, note: 'All reporting years' },
        { label: 'Awaiting review', value: records.filter(record => record.status !== 'approved').length, note: 'In workflow' },
        { label: 'Finally approved', value: records.filter(record => record.status === 'approved').length, note: 'Completed records' },
        { label: 'Average score', value: records.length ? Math.round(records.reduce((sum, record) => sum + (maxScoreForRecord(record) ? scoreForRecord(record) / maxScoreForRecord(record) * 100 : 0), 0) / records.length) + '% average' : '—', note: 'Based on entered criteria' },
      ].map(item => <Card key={item.label}><CardContent className="p-4"><div className="flex items-center justify-between gap-2"><p className="text-xs font-semibold text-muted-foreground">{item.label}</p><BarChart3 className="h-4 w-4 text-violet-500" /></div><p className="mt-2 text-2xl font-black">{item.value}</p><p className="text-xs text-muted-foreground">{item.note}</p></CardContent></Card>)}
    </section>
    <Card>
      <CardHeader className="gap-3">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div><CardTitle>{labels.list} & Staff Performance Register</CardTitle><CardDescription>Search, filter, review workflow status, export records and inspect approval history.</CardDescription></div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={exportRecords} disabled={filteredRecords.length === 0}><Download className="mr-2 h-4 w-4" />Export CSV</Button>
            <Button variant="outline" onClick={() => window.print()}><Printer className="mr-2 h-4 w-4" />Print register</Button>
          </div>
        </div>
        <div className="grid gap-2 md:grid-cols-[1fr_220px]">
          <div className="relative"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input className="pl-9" value={recordSearch} onChange={e => setRecordSearch(e.target.value)} placeholder="Search employee, institution, subject or year..." /></div>
          <Select value={statusFilter} onValueChange={setStatusFilter}><SelectTrigger><SelectValue placeholder="Filter workflow status" /></SelectTrigger><SelectContent>
            <SelectItem value="all">All workflow statuses</SelectItem>
            <SelectItem value="branch">Branch draft / review</SelectItem>
            <SelectItem value="principal">Awaiting Principal</SelectItem>
            <SelectItem value="assistant_director">Awaiting Assistant Director</SelectItem>
            <SelectItem value="secretary">Awaiting Secretary Education</SelectItem>
            <SelectItem value="approved">Finally approved</SelectItem>
          </SelectContent></Select>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {filteredRecords.length === 0 ? <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">{records.length ? 'No records match these filters.' : labels.empty}</p> : filteredRecords.map(record => {
          const recordScore = scoreForRecord(record);
          const recordMaxScore = maxScoreForRecord(record);
          const completedCriteria = (record.form?.scores || []).filter((value: string) => value !== '' && value !== null && value !== undefined).length;
          return <div key={record.id} className="rounded-xl border p-4">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2"><p className="font-bold">{record.employeeName || '—'}</p><Badge variant={record.status === 'approved' ? 'default' : 'secondary'}>{record.status === 'approved' ? 'Finally approved' : 'Awaiting ' + (record.status || 'branch').replace('_', ' ')}</Badge></div>
                <p className="text-sm text-muted-foreground">{record.schoolName || '—'} · {record.year || '—'} · {record.subject || 'No subject listed'}</p>
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground"><span>Score: <strong className="text-foreground">{recordScore}/{recordMaxScore}</strong></span><span>Criteria completed: {completedCriteria}/{(record.form?.staffCategory === 'non_teaching' ? nonTeachingCriteria : criteria).length}</span><span>Designation: {record.designation || '—'}</span></div>
              </div>
              <Button variant="outline" onClick={() => openRecord(record)}>{labels.view}</Button>
            </div>
            {!!record.history?.length && <details className="mt-3 border-t pt-3"><summary className="flex cursor-pointer list-none items-center gap-2 text-xs font-semibold text-muted-foreground"><History className="h-4 w-4" />Approval & activity history ({record.history.length})</summary><ol className="mt-3 space-y-2 pl-5">{record.history.slice().reverse().map((entry: any, index: number) => <li key={index} className="list-decimal text-xs"><span className="font-semibold">{entry.action || 'Record updated'}</span><span className="text-muted-foreground"> · {entry.name || 'User'} · {entry.stage || 'stage'} · {entry.at ? new Date(entry.at).toLocaleString() : 'Time unavailable'}</span></li>)}</ol></details>}
          </div>;
        })}
      </CardContent>
    </Card>
  </main>;
}
