'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Search, ShieldCheck, ArrowRightLeft, Loader2, Users } from 'lucide-react';
import { StudentAcademicActions } from '@/components/students/student-academic-actions';
import { useToast } from '@/hooks/use-toast';
import type { Student } from '@/lib/types';

const currentAcademicYear = () => {
  const yearNow = new Date().getFullYear();
  return new Date().getMonth() >= 3 ? `${yearNow}-${String(yearNow + 1).slice(-2)}` : `${yearNow - 1}-${String(yearNow).slice(-2)}`;
};

export function AcademicPromotionsCredentialsView() {
  const { students = [], classFees = [], updateStudentsBatch } = useData();
  const { toast } = useToast();
  const [selectedClassId, setSelectedClassId] = React.useState<string>('ALL');
  const [searchQuery, setSearchQuery] = React.useState<string>('');
  const [selectedStudentId, setSelectedStudentId] = React.useState<string>('');
  const [bulkClassId, setBulkClassId] = React.useState<string>('ALL');
  const [bulkTargetClassId, setBulkTargetClassId] = React.useState<string>('');
  const [bulkSection, setBulkSection] = React.useState<string>('');
  const [bulkAcademicYear, setBulkAcademicYear] = React.useState<string>(currentAcademicYear);
  const [bulkSearch, setBulkSearch] = React.useState<string>('');
  const [bulkSelectedIds, setBulkSelectedIds] = React.useState<string[]>([]);
  const [bulkBusy, setBulkBusy] = React.useState(false);

  const sortedClassFees = React.useMemo(() => {
    return [...classFees].sort((a, b) => {
      const srA = a.srNo ?? 9999;
      const srB = b.srNo ?? 9999;
      if (srA !== srB) return srA - srB;
      return (a.name || a.className || '').localeCompare(b.name || b.className || '', undefined, { numeric: true });
    });
  }, [classFees]);

  const filteredStudents = React.useMemo(() => {
    const list = students.filter(s => {
      const matchClass = selectedClassId === 'ALL' || s.classId === selectedClassId;
      const q = searchQuery.toLowerCase().trim();
      const matchSearch = !q ||
        (s.name || '').toLowerCase().includes(q) ||
        (s.admissionNo || '').toLowerCase().includes(q) ||
        (s.fatherName || '').toLowerCase().includes(q);
      return matchClass && matchSearch;
    });

    return list.sort((a, b) => {
      const itemA = classFees.find(c => c.id === a.classId);
      const itemB = classFees.find(c => c.id === b.classId);
      const srA = itemA?.srNo ?? 9999;
      const srB = itemB?.srNo ?? 9999;
      if (srA !== srB) return srA - srB;
      const classA = itemA?.name || a.className || '';
      const classB = itemB?.name || b.className || '';
      return classA.localeCompare(classB, undefined, { numeric: true })
        || String(a.section || 'A').localeCompare(String(b.section || 'A'), undefined, { numeric: true })
        || String(a.name || '').localeCompare(String(b.name || ''));
    });
  }, [students, selectedClassId, searchQuery, classFees]);

  // Set default selected student if not selected
  React.useEffect(() => {
    if (!selectedStudentId && filteredStudents.length > 0) {
      setSelectedStudentId(filteredStudents[0].id);
    } else if (selectedStudentId && !filteredStudents.some(s => s.id === selectedStudentId) && filteredStudents.length > 0) {
      setSelectedStudentId(filteredStudents[0].id);
    }
  }, [filteredStudents, selectedStudentId]);

  const activeStudent: Student | null = React.useMemo(() => {
    return students.find(s => s.id === selectedStudentId) || filteredStudents[0] || null;
  }, [students, selectedStudentId, filteredStudents]);

  const bulkCandidates = React.useMemo(() => {
    const q = bulkSearch.toLowerCase().trim();
    return students.filter(student => {
      if (bulkClassId !== 'ALL' && student.classId !== bulkClassId) return false;
      if (!q) return true;
      return [student.name, student.admissionNo, student.fatherName]
        .some(value => String(value || '').toLowerCase().includes(q));
    });
  }, [students, bulkClassId, bulkSearch]);

  const allBulkVisibleSelected = bulkCandidates.length > 0 && bulkCandidates.every(student => bulkSelectedIds.includes(student.id));

  const toggleBulkStudent = (studentId: string, checked: boolean) => {
    setBulkSelectedIds(current => checked ? [...new Set([...current, studentId])] : current.filter(id => id !== studentId));
  };

  const toggleAllBulkVisible = (checked: boolean) => {
    const visibleIds = bulkCandidates.map(student => student.id);
    setBulkSelectedIds(current => checked ? [...new Set([...current, ...visibleIds])] : current.filter(id => !visibleIds.includes(id)));
  };

  const promoteSelectedStudents = async () => {
    const targetClass = classFees.find(item => item.id === bulkTargetClassId);
    const selectedStudents = students.filter(student => bulkSelectedIds.includes(student.id));
    if (!targetClass) {
      toast({ variant: 'destructive', title: 'Promotion details required', description: 'Choose the class to promote selected students into.' });
      return;
    }
    if (!bulkAcademicYear.trim()) {
      toast({ variant: 'destructive', title: 'Promotion details required', description: 'Enter the academic year for the promotion.' });
      return;
    }
    if (!selectedStudents.length) {
      toast({ variant: 'destructive', title: 'No students selected', description: 'Select at least one student to promote.' });
      return;
    }
    const alreadyInClass = selectedStudents.filter(student => student.classId === targetClass.id);
    if (alreadyInClass.length === selectedStudents.length) {
      toast({ variant: 'destructive', title: 'Same class selected', description: 'Selected students are already in the target class. Choose a different class.' });
      return;
    }
    const promotionDate = new Date().toISOString();
    const academicYear = bulkAcademicYear.trim();
    setBulkBusy(true);
    try {
      await updateStudentsBatch(selectedStudents.map(student => {
        const currentClass = classFees.find(item => item.id === student.classId);
        return {
          id: student.id,
          data: {
            classId: targetClass.id,
            className: targetClass.name || targetClass.className || '',
            section: bulkSection.trim() || student.section || 'A',
            academicYear,
            promotionPreviousClassId: student.classId,
            promotionPreviousClassName: currentClass?.name || student.className || '',
            promotionPreviousAcademicYear: student.academicYear || '',
            promotionDate,
          } as Partial<Student>,
        };
      }));
      toast({
        title: 'Students promoted',
        description: `${selectedStudents.length} student(s) updated to ${targetClass.name || targetClass.className} · ${academicYear}.`,
      });
      setBulkSelectedIds([]);
    } catch (error: unknown) {
      toast({ variant: 'destructive', title: 'Bulk promotion failed', description: (error instanceof Error ? error.message : String(error)) || 'Could not update selected students.' });
    } finally {
      setBulkBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="rounded-3xl border border-sky-200 bg-gradient-to-r from-sky-900 via-indigo-950 to-slate-900 p-6 text-white shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-sky-500/30 text-sky-200 border border-sky-400/30">
                Academic Services
              </span>
              <span className="text-xs font-black text-amber-300 uppercase tracking-widest flex items-center gap-1">
                <ShieldCheck className="h-3.5 w-3.5" />
                Directorate Approved Workflow
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black uppercase tracking-tight text-white">
              Student Promotion &amp; Institutional Credentials
            </h2>
            <p className="text-xs text-sky-200 max-w-2xl leading-relaxed">
              Official academic year progression, batch promotions, and verified institutional certificates (Bonafide, Transfer, Character Certificates &amp; Student ID Cards).
            </p>
          </div>
        </div>
      </div>

      {/* Student Registry Selector Bar */}
      <Card className="rounded-2xl border-slate-200 shadow-xs">
        <CardContent className="p-4">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
            <div className="sm:col-span-4">
              <div className="relative">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <Input
                  placeholder="Search by student name, admission no, or father's name..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-9 h-10 text-xs rounded-xl"
                />
              </div>
            </div>

            <div className="sm:col-span-3">
              <Select value={selectedClassId} onValueChange={setSelectedClassId}>
                <SelectTrigger className="h-10 text-xs rounded-xl font-bold">
                  <SelectValue placeholder="All Academic Classes" />
                </SelectTrigger>
                <SelectContent className="rounded-xl shadow-xl">
                  <SelectItem value="ALL" className="font-bold">All Academic Classes</SelectItem>
                  {sortedClassFees.map(c => (
                    <SelectItem key={c.id} value={c.id}>{c.name || c.className}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="sm:col-span-5">
              <Select value={selectedStudentId} onValueChange={setSelectedStudentId}>
                <SelectTrigger className="h-10 text-xs rounded-xl font-bold border-sky-300 bg-sky-50/50">
                  <SelectValue placeholder="Choose Student to Promote / Issue Document" />
                </SelectTrigger>
                <SelectContent className="rounded-xl shadow-xl max-h-72">
                  {filteredStudents.slice(0, 100).map(s => (
                    <SelectItem key={s.id} value={s.id}>
                      <span className="font-bold">{s.name}</span> · <span className="font-mono text-[10px] text-slate-500">Adm: {s.admissionNo}</span> · <span className="text-[10px] text-slate-600">{s.className || 'Class'}</span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Bulk Promotion Desk */}
      <Card className="rounded-2xl border-slate-200 shadow-xs">
        <CardHeader className="border-b border-slate-100">
          <CardTitle className="flex items-center gap-2 text-base">
            <Users className="h-5 w-5 text-violet-700" /> Bulk Student Promotion
          </CardTitle>
          <CardDescription>
            Select many students, choose the target class, then promote them in one step. Past receipts and historical records are not changed.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 p-4 sm:p-6">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label>Promote to class *</Label>
              <Select value={bulkTargetClassId} onValueChange={setBulkTargetClassId}>
                <SelectTrigger className="h-10 text-xs rounded-xl"><SelectValue placeholder="Choose target class" /></SelectTrigger>
                <SelectContent className="rounded-xl shadow-xl">
                  {sortedClassFees.map(c => (
                    <SelectItem key={c.id} value={c.id}>{c.name || c.className}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Section (optional)</Label>
              <Input
                value={bulkSection}
                onChange={(e) => setBulkSection(e.target.value)}
                maxLength={8}
                placeholder="Keep each student's section"
                className="h-10 text-xs rounded-xl"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Academic year *</Label>
              <Input
                value={bulkAcademicYear}
                onChange={(e) => setBulkAcademicYear(e.target.value)}
                placeholder="2026-27"
                className="h-10 text-xs rounded-xl"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Select value={bulkClassId} onValueChange={(value) => { setBulkClassId(value); setBulkSelectedIds([]); }}>
              <SelectTrigger className="h-10 text-xs rounded-xl font-bold">
                <SelectValue placeholder="Filter students by current class" />
              </SelectTrigger>
              <SelectContent className="rounded-xl shadow-xl">
                <SelectItem value="ALL">All classes</SelectItem>
                {sortedClassFees.map(c => (
                  <SelectItem key={c.id} value={c.id}>{c.name || c.className}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                value={bulkSearch}
                onChange={(e) => setBulkSearch(e.target.value)}
                placeholder="Search students to promote..."
                className="pl-9 h-10 text-xs rounded-xl"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
            <label className="flex items-center gap-2 text-xs font-bold text-slate-700">
              <Checkbox
                checked={allBulkVisibleSelected}
                onCheckedChange={(checked) => toggleAllBulkVisible(checked === true)}
                disabled={!bulkCandidates.length}
              />
              Select all shown ({bulkCandidates.length})
            </label>
            <div className="flex items-center gap-2 text-xs text-slate-600">
              <Badge variant="outline" className="font-bold">{bulkSelectedIds.length} selected</Badge>
              {bulkSelectedIds.length > 0 && (
                <Button type="button" variant="ghost" size="sm" className="h-7 text-[11px] font-bold" onClick={() => setBulkSelectedIds([])}>
                  Clear
                </Button>
              )}
            </div>
          </div>

          <div className="max-h-72 overflow-y-auto rounded-xl border border-slate-200">
            {bulkCandidates.map(student => {
              const className = classFees.find(c => c.id === student.classId)?.name || student.className || '—';
              const checked = bulkSelectedIds.includes(student.id);
              return (
                <label
                  key={student.id}
                  className={`flex cursor-pointer items-center justify-between gap-3 border-b border-slate-100 px-3 py-2.5 text-xs last:border-b-0 ${checked ? 'bg-sky-50/70' : 'hover:bg-slate-50'}`}
                >
                  <span className="flex items-center gap-2.5">
                    <Checkbox checked={checked} onCheckedChange={(value) => toggleBulkStudent(student.id, value === true)} />
                    <span>
                      <span className="block font-bold text-slate-900">{student.name}</span>
                      <span className="font-mono text-[10px] text-slate-500">Adm: {student.admissionNo || '—'}</span>
                    </span>
                  </span>
                  <span className="text-[11px] font-semibold text-slate-600">
                    {className} · Sec {student.section || 'A'} · {student.academicYear || 'Year not set'}
                  </span>
                </label>
              );
            })}
            {!bulkCandidates.length && (
              <p className="p-6 text-center text-xs text-slate-500">No students match the selected class or search.</p>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-amber-700">Review the target class and academic year before saving. Existing receipts and historical records are not changed.</p>
            <Button
              type="button"
              onClick={() => void promoteSelectedStudents()}
              disabled={bulkBusy || !bulkTargetClassId || !bulkSelectedIds.length}
              className="h-10 rounded-xl bg-violet-600 hover:bg-violet-700 text-white font-black text-xs uppercase tracking-wider"
            >
              {bulkBusy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ArrowRightLeft className="mr-2 h-4 w-4" />}
              {bulkBusy ? 'Saving promotion…' : `Promote ${bulkSelectedIds.length || ''} student(s)`}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Selected Student Active Promotions & Credentials Desk */}
      {activeStudent ? (
        <StudentAcademicActions student={activeStudent} />
      ) : (
        <Card className="rounded-2xl border-dashed border-slate-300 p-8 text-center text-slate-500">
          <p className="text-sm font-bold">No registered student found for selected filter.</p>
          <p className="text-xs mt-1">Select a class or search for a student above.</p>
        </Card>
      )}
    </div>
  );
}

