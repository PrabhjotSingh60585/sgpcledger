'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { GraduationCap, Search, FileBadge, User, ShieldCheck } from 'lucide-react';
import { StudentAcademicActions } from '@/components/students/student-academic-actions';
import type { Student } from '@/lib/types';

export function AcademicPromotionsCredentialsView() {
  const { students = [], classFees = [] } = useData();
  const [selectedClassId, setSelectedClassId] = React.useState<string>('ALL');
  const [searchQuery, setSearchQuery] = React.useState<string>('');
  const [selectedStudentId, setSelectedStudentId] = React.useState<string>('');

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

