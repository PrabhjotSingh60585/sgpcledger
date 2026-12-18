'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useToast } from '@/hooks/use-toast';
import { Search, Plus, Trash2, Edit, BookOpen, UserCheck, Layers, Filter } from 'lucide-react';
import type { TeacherSubjectMapping, Employee, AcademicSubject } from '@/lib/types';

interface TeacherSubjectMappingViewProps {
  mappings: TeacherSubjectMapping[];
  employees: Employee[];
  subjects: AcademicSubject[];
  officialClasses: string[];
  selectedBranchId: string;
  onSaveMapping: (mapping: TeacherSubjectMapping) => Promise<void>;
  onDeleteMapping: (id: string) => Promise<void>;
  isReadOnly?: boolean;
}

export function TeacherSubjectMappingView({
  mappings,
  employees,
  subjects,
  officialClasses,
  selectedBranchId,
  onSaveMapping,
  onDeleteMapping,
  isReadOnly = false,
}: TeacherSubjectMappingViewProps) {
  const { toast } = useToast();
  const [searchTerm, setSearchTerm] = React.useState('');
  const [filterSubject, setFilterSubject] = React.useState('all');
  const [filterClass, setFilterClass] = React.useState('all');
  const [filterTeacherId, setFilterTeacherId] = React.useState('all');

  const [isDialogOpen, setIsDialogOpen] = React.useState(false);
  const [editingMapping, setEditingMapping] = React.useState<TeacherSubjectMapping | null>(null);

  // Dialog form state
  const [formTeacherId, setFormTeacherId] = React.useState('');
  const [formPrimarySubjects, setFormPrimarySubjects] = React.useState<string[]>([]);
  const [formSecondarySubjects, setFormSecondarySubjects] = React.useState<string[]>([]);
  const [formClasses, setFormClasses] = React.useState<string[]>([]);
  const [formMaxDay, setFormMaxDay] = React.useState<number>(6);
  const [formMaxWeek, setFormMaxWeek] = React.useState<number>(30);
  const [formNotes, setFormNotes] = React.useState('');
  const [isSaving, setIsSaving] = React.useState(false);

  // Teaching staff from existing HR employees. Explicit non-teaching records are
  // excluded, but records with no faculty type fall back to their designation or
  // assigned subjects so real teachers never disappear from the picker.
  const teachingStaff = React.useMemo(() => {
    const looksLikeTeacher = (e: Employee) => {
      const type = String(e.facultyType || '').trim().toLowerCase();
      if (type === 'teaching') return true;
      if (type) return false;
      if ((e.subjects || []).length > 0) return true;
      return /teacher|faculty|lecturer|professor|instructor|principal|head ?mistress/i.test(
        String(e.designation || '')
      );
    };

    return (employees || [])
      .filter(looksLikeTeacher)
      .sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  }, [employees]);

  const openNewMapping = () => {
    setEditingMapping(null);
    setFormTeacherId(teachingStaff[0]?.id || '');
    setFormPrimarySubjects([]);
    setFormSecondarySubjects([]);
    setFormClasses([]);
    setFormMaxDay(6);
    setFormMaxWeek(30);
    setFormNotes('');
    setIsDialogOpen(true);
  };

  const openEditMapping = (mapping: TeacherSubjectMapping) => {
    setEditingMapping(mapping);
    setFormTeacherId(mapping.teacherId);
    setFormPrimarySubjects(mapping.primarySubjects || []);
    setFormSecondarySubjects(mapping.secondarySubjects || []);
    setFormClasses(mapping.classes || []);
    setFormMaxDay(mapping.maxPeriodsPerDay || 6);
    setFormMaxWeek(mapping.maxPeriodsPerWeek || 30);
    setFormNotes(mapping.notes || '');
    setIsDialogOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTeacherId) {
      toast({ title: 'Select Teacher', description: 'Please choose an official HR teaching staff member.', variant: 'destructive' });
      return;
    }
    if (formPrimarySubjects.length === 0) {
      toast({ title: 'Primary Subject Required', description: 'Assign at least one primary subject.', variant: 'destructive' });
      return;
    }

    const teacher = teachingStaff.find(t => t.id === formTeacherId);
    const teacherName = teacher?.name || 'Assigned Faculty';

    setIsSaving(true);
    try {
      const payload: TeacherSubjectMapping = {
        id: editingMapping?.id || `tsm_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        teacherId: formTeacherId,
        teacherName,
        branchId: selectedBranchId !== 'ALL' ? selectedBranchId : (teacher?.branchId || 'main_branch'),
        primarySubjects: formPrimarySubjects,
        secondarySubjects: formSecondarySubjects,
        classes: formClasses,
        maxPeriodsPerDay: Number(formMaxDay) || 6,
        maxPeriodsPerWeek: Number(formMaxWeek) || 30,
        notes: formNotes,
        updatedAt: new Date().toISOString(),
      };

      await onSaveMapping(payload);
      setIsDialogOpen(false);
      toast({
        title: 'Mapping Saved Successfully',
        description: `${teacherName} mapped to ${formPrimarySubjects.join(', ')}.`,
      });
    } catch (err: unknown) {
      toast({ title: 'Error Saving Mapping', description: (err instanceof Error ? err.message : String(err)), variant: 'destructive' });
    } finally {
      setIsSaving(false);
    }
  };

  const togglePrimarySubject = (subjectName: string) => {
    setFormPrimarySubjects(prev =>
      prev.includes(subjectName) ? prev.filter(s => s !== subjectName) : [...prev, subjectName]
    );
    // remove from secondary if added to primary
    setFormSecondarySubjects(prev => prev.filter(s => s !== subjectName));
  };

  const toggleSecondarySubject = (subjectName: string) => {
    if (formPrimarySubjects.includes(subjectName)) return;
    setFormSecondarySubjects(prev =>
      prev.includes(subjectName) ? prev.filter(s => s !== subjectName) : [...prev, subjectName]
    );
  };

  const toggleClass = (cls: string) => {
    setFormClasses(prev => (prev.includes(cls) ? prev.filter(c => c !== cls) : [...prev, cls]));
  };

  const filteredMappings = React.useMemo(() => {
    return mappings.filter(m => {
      if (filterTeacherId !== 'all' && m.teacherId !== filterTeacherId) return false;

      const q = searchTerm.toLowerCase();
      const matchSearch =
        !q ||
        m.teacherName.toLowerCase().includes(q) ||
        m.primarySubjects.some(s => s.toLowerCase().includes(q)) ||
        (m.secondarySubjects || []).some(s => s.toLowerCase().includes(q)) ||
        m.classes.some(c => c.toLowerCase().includes(q));

      const matchSubject =
        filterSubject === 'all' ||
        m.primarySubjects.includes(filterSubject) ||
        (m.secondarySubjects || []).includes(filterSubject);

      const matchClass = filterClass === 'all' || m.classes.includes(filterClass);

      return matchSearch && matchSubject && matchClass;
    });
  }, [mappings, searchTerm, filterSubject, filterClass, filterTeacherId]);

  return (
    <div className="space-y-6">
      {/* Header and Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-5 rounded-3xl border bg-card shadow-xs">
        <div>
          <h3 className="text-xl font-black tracking-tight text-slate-900 flex items-center gap-2">
            <BookOpen className="h-5 w-5 text-indigo-600" />
            Teacher–Subject Mapping Matrix
          </h3>
          <p className="text-xs text-muted-foreground font-semibold mt-1">
            Map official HR teaching staff to primary & secondary curriculum subjects, grade levels, and weekly workload quotas.
          </p>
        </div>
        {!isReadOnly && (
          <Button
            onClick={openNewMapping}
            className="rounded-2xl font-black text-xs gap-1.5 shadow-md bg-indigo-600 hover:bg-indigo-700 text-white"
          >
            <Plus className="h-4 w-4" /> Add Teacher Mapping
          </Button>
        )}
      </div>

      {/* Filter Toolbar */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3 p-4 rounded-2xl border bg-slate-50 dark:bg-slate-900/50">
        <div>
          <select
            value={filterTeacherId}
            onChange={e => setFilterTeacherId(e.target.value)}
            className="w-full h-10 rounded-xl border border-input bg-white px-3 text-xs font-bold text-slate-900"
            aria-label="Select teaching staff"
          >
            <option value="all">All Teaching Staff ({teachingStaff.length})</option>
            {teachingStaff.map(t => (
              <option key={t.id} value={t.id}>
                {t.name}{t.designation ? ` — ${t.designation}` : ''}
              </option>
            ))}
          </select>
        </div>
        <div className="relative">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            placeholder="Search teacher, subject or grade..."
            className="pl-9 h-10 rounded-xl bg-white text-xs font-bold"
          />
        </div>
        <div>
          <select
            value={filterSubject}
            onChange={e => setFilterSubject(e.target.value)}
            className="w-full h-10 rounded-xl border border-input bg-white px-3 text-xs font-bold text-slate-900"
          >
            <option value="all">All Subjects ({subjects.length})</option>
            {subjects.map(s => (
              <option key={s.id} value={s.name}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <select
            value={filterClass}
            onChange={e => setFilterClass(e.target.value)}
            className="w-full h-10 rounded-xl border border-input bg-white px-3 text-xs font-bold text-slate-900"
          >
            <option value="all">All Grade Levels ({officialClasses.length})</option>
            {officialClasses.map(c => (
              <option key={c} value={c}>
                Class: {c}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Mappings Table */}
      <Card className="rounded-2xl border overflow-hidden shadow-xs">
        <Table>
          <TableHeader className="bg-slate-100 dark:bg-slate-800">
            <TableRow>
              <TableHead className="font-black text-xs">Faculty / Teacher</TableHead>
              <TableHead className="font-black text-xs">Primary Subjects</TableHead>
              <TableHead className="font-black text-xs">Secondary Qualifications</TableHead>
              <TableHead className="font-black text-xs">Allocated Classes</TableHead>
              <TableHead className="font-black text-xs text-center">Workload Caps</TableHead>
              {!isReadOnly && <TableHead className="font-black text-xs text-right">Actions</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredMappings.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="text-center py-10 text-muted-foreground text-xs font-bold">
                  No teacher-subject mappings found. Click &quot;Add Teacher Mapping&quot; to map staff.
                </TableCell>
              </TableRow>
            ) : (
              filteredMappings.map(m => (
                <TableRow key={m.id} className="hover:bg-slate-50/50">
                  <TableCell className="font-bold text-xs text-slate-900">
                    <div className="flex items-center gap-2">
                      <UserCheck className="h-4 w-4 text-emerald-600 shrink-0" />
                      <span>{m.teacherName}</span>
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      {m.primarySubjects.map(s => (
                        <Badge key={s} className="bg-indigo-600 text-white font-bold text-[10px]">
                          {s}
                        </Badge>
                      ))}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      {(m.secondarySubjects || []).length > 0 ? (
                        m.secondarySubjects!.map(s => (
                          <Badge key={s} variant="outline" className="border-indigo-300 text-indigo-700 bg-indigo-50/50 text-[10px]">
                            {s}
                          </Badge>
                        ))
                      ) : (
                        <span className="text-slate-400 text-xs italic">—</span>
                      )}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      {m.classes.length > 0 ? (
                        m.classes.map(c => (
                          <Badge key={c} variant="secondary" className="font-mono text-[9px] bg-slate-200">
                            {c}
                          </Badge>
                        ))
                      ) : (
                        <span className="text-slate-400 text-xs italic">All Classes</span>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="text-center text-xs font-black">
                    <span className="text-slate-700">{m.maxPeriodsPerDay || 6} / day</span>
                    <span className="text-muted-foreground font-normal mx-1">·</span>
                    <span className="text-indigo-600">{m.maxPeriodsPerWeek || 30} / week</span>
                  </TableCell>
                  {!isReadOnly && (
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => openEditMapping(m)}
                          className="h-8 w-8 p-0 text-slate-600 hover:text-indigo-600"
                        >
                          <Edit className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => onDeleteMapping(m.id)}
                          className="h-8 w-8 p-0 text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </TableCell>
                  )}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </Card>

      {/* Add / Edit Mapping Modal */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl p-6">
          <DialogHeader>
            <DialogTitle className="text-lg font-black flex items-center gap-2">
              <BookOpen className="h-5 w-5 text-indigo-600" />
              {editingMapping ? 'Edit Teacher–Subject Mapping' : 'Map Teaching Staff to Subjects'}
            </DialogTitle>
            <DialogDescription className="text-xs font-medium text-muted-foreground">
              Directly linked to institutional HR staff registry and official curriculum subjects.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSave} className="space-y-5 pt-2">
            <div className="space-y-1.5">
              <Label className="text-xs font-black uppercase text-slate-600">Teacher (From HR Registry)</Label>
              <select
                value={formTeacherId}
                onChange={e => setFormTeacherId(e.target.value)}
                disabled={Boolean(editingMapping)}
                className="w-full h-11 rounded-xl border border-input bg-white px-3 font-bold text-sm text-slate-900"
              >
                <option value="">
                  {teachingStaff.length === 0 ? '— No teaching staff in the HR registry —' : '— Select teaching staff —'}
                </option>
                {teachingStaff.map(t => (
                  <option key={t.id} value={t.id}>
                    {t.name} {t.designation ? `(${t.designation})` : ''}
                  </option>
                ))}
              </select>
              {teachingStaff.length === 0 && (
                <p className="text-[11px] font-semibold text-amber-700">
                  Add staff in Staff Management with faculty type “Teaching” to make them selectable here.
                </p>
              )}
            </div>

            {/* Primary Subjects Selection */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-black uppercase text-indigo-700">Primary Subjects (Primary Competence)</Label>
                <span className="text-[10px] text-muted-foreground">Click to toggle</span>
              </div>
              <div className="flex flex-wrap gap-1.5 p-3 rounded-xl border bg-slate-50">
                {subjects.map(s => {
                  const isSelected = formPrimarySubjects.includes(s.name);
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => togglePrimarySubject(s.name)}
                      className={`text-xs font-bold px-3 py-1.5 rounded-lg border transition-all ${
                        isSelected
                          ? 'bg-indigo-600 border-indigo-700 text-white shadow-xs'
                          : 'bg-white border-slate-200 text-slate-700 hover:border-indigo-300'
                      }`}
                    >
                      {s.name}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Secondary Subjects Selection */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-black uppercase text-slate-600">Secondary / Proxy Subjects (Optional)</Label>
                <span className="text-[10px] text-muted-foreground">Used for smart substitution suggestions</span>
              </div>
              <div className="flex flex-wrap gap-1.5 p-3 rounded-xl border bg-slate-50">
                {subjects.map(s => {
                  const isPrimary = formPrimarySubjects.includes(s.name);
                  const isSelected = formSecondarySubjects.includes(s.name);
                  if (isPrimary) return null;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => toggleSecondarySubject(s.name)}
                      className={`text-xs font-bold px-3 py-1.5 rounded-lg border transition-all ${
                        isSelected
                          ? 'bg-emerald-600 border-emerald-700 text-white shadow-xs'
                          : 'bg-white border-slate-200 text-slate-700 hover:border-emerald-300'
                      }`}
                    >
                      {s.name}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Classes / Grade Levels */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-black uppercase text-slate-600">Target Grade Levels / Classes</Label>
                <span className="text-[10px] text-muted-foreground">Leave unselected to allow all classes</span>
              </div>
              <div className="flex flex-wrap gap-1.5 p-3 rounded-xl border bg-slate-50">
                {officialClasses.map(c => {
                  const isSelected = formClasses.includes(c);
                  return (
                    <button
                      key={c}
                      type="button"
                      onClick={() => toggleClass(c)}
                      className={`text-xs font-bold px-2.5 py-1 rounded-lg border transition-all ${
                        isSelected
                          ? 'bg-slate-900 border-slate-900 text-white shadow-xs'
                          : 'bg-white border-slate-200 text-slate-700 hover:border-slate-400'
                      }`}
                    >
                      {c}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Workload Limits */}
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs font-black uppercase text-slate-600">Max Periods / Day</Label>
                <Input
                  type="number"
                  min={1}
                  max={10}
                  value={formMaxDay}
                  onChange={e => setFormMaxDay(Number(e.target.value))}
                  className="h-10 rounded-xl font-bold text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-black uppercase text-slate-600">Max Periods / Week</Label>
                <Input
                  type="number"
                  min={1}
                  max={45}
                  value={formMaxWeek}
                  onChange={e => setFormMaxWeek(Number(e.target.value))}
                  className="h-10 rounded-xl font-bold text-sm"
                />
              </div>
            </div>

            <DialogFooter className="gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setIsDialogOpen(false)} className="rounded-xl font-bold">
                Cancel
              </Button>
              <Button type="submit" disabled={isSaving} className="rounded-xl font-black bg-indigo-600 hover:bg-indigo-700 text-white">
                {isSaving ? 'Saving...' : 'Save Mapping'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

