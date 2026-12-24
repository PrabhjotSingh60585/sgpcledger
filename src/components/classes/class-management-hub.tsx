'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { 
  GraduationCap, 
  Users, 
  UserCheck, 
  Search, 
  Building2, 
  Download, 
  Filter, 
  CheckCircle2, 
  Layers,
  ArrowRight,
  Sparkles,
  BookOpen,
  ArrowUp,
  ArrowDown,
  Trash2,
  Edit,
  ArrowUpDown,
  Hash
} from 'lucide-react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useToast } from '@/hooks/use-toast';
import Link from 'next/link';
import * as XLSX from 'xlsx';
import { AddClassDialog } from '@/components/fees/add-class-dialog';
import { EditClassDialog } from '@/components/fees/edit-class-dialog';
import { compareClassOrder, getCanonicalClassRank } from '@/lib/fee-analytics';
import type { ClassFee } from '@/lib/types';

export function ClassManagementHub() {
  const { classFees, feeStructures, students, allUsers, employees, currentUserRole, updateClassFee, deleteClassFee } = useData();
  const { toast } = useToast();
  const [searchQuery, setSearchQuery] = React.useState('');
  const [selectedStaffFilter, setSelectedStaffFilter] = React.useState<string>('all');
  const [classToDelete, setClassToDelete] = React.useState<ClassFee | null>(null);
  const [isDeleting, setIsDeleting] = React.useState(false);
  const [isReordering, setIsReordering] = React.useState(false);

  const isAdmin = currentUserRole === 'admin' || (currentUserRole as string) === 'superadmin';

  // Statistics
  const stats = React.useMemo(() => {
    const totalClasses = classFees?.length || 0;
    const totalStudents = students?.length || 0;
    const uniqueSections = new Set((classFees || []).map(c => `${c.className || c.name}-${c.section}`)).size;
    const classesWithInCharge = (classFees || []).filter(c => c.inChargeStaffIds && c.inChargeStaffIds.length > 0).length;

    return {
      totalClasses,
      totalStudents,
      uniqueSections,
      classesWithInCharge,
      coveragePercent: totalClasses > 0 ? Math.round((classesWithInCharge / totalClasses) * 100) : 0,
    };
  }, [classFees, students]);

  // Filtered classes
  const filteredClasses = React.useMemo(() => {
    let list = [...(classFees || [])];

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter(c => 
        (c.className || c.name || '').toLowerCase().includes(q) ||
        (c.section || '').toLowerCase().includes(q)
      );
    }

    if (selectedStaffFilter !== 'all') {
      if (selectedStaffFilter === 'assigned') {
        list = list.filter(c => c.inChargeStaffIds && c.inChargeStaffIds.length > 0);
      } else if (selectedStaffFilter === 'unassigned') {
        list = list.filter(c => !c.inChargeStaffIds || c.inChargeStaffIds.length === 0);
      }
    }

    // Sort by valid positive sequence if assigned, otherwise naturally by canonical academic rank:
    // Nursery -> Prep 1 -> Prep 2 -> 1st -> 2nd ... -> 12th, followed by section (A, B, C)
    return list.sort((a, b) => {
      const aSr = a.srNo && a.srNo > 0 ? a.srNo : null;
      const bSr = b.srNo && b.srNo > 0 ? b.srNo : null;
      if (aSr !== null && bSr !== null && aSr !== bSr) {
        return aSr - bSr;
      }
      return compareClassOrder(a, b);
    });
  }, [classFees, searchQuery, selectedStaffFilter]);

  const handleDeleteClass = async () => {
    if (!classToDelete) return;
    setIsDeleting(true);
    try {
      await deleteClassFee(classToDelete.id);
      toast({
        title: "Class Deleted 🗑️",
        description: `Class ${classToDelete.className || classToDelete.name} Sec ${classToDelete.section} has been removed.`,
      });
      setClassToDelete(null);
    } catch (e: unknown) {
      toast({
        variant: "destructive",
        title: "Delete Failed",
        description: (e instanceof Error ? e.message : String(e)) || "Failed to delete class.",
      });
    } finally {
      setIsDeleting(false);
    }
  };

  const handleMoveSequence = async (index: number, direction: 'up' | 'down') => {
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= filteredClasses.length) return;

    setIsReordering(true);
    try {
      // Re-index all classes in the current view to ensure continuous 1, 2, 3... sequence
      const updatedList = [...filteredClasses];
      const [movedItem] = updatedList.splice(index, 1);
      updatedList.splice(targetIndex, 0, movedItem);

      // Batch persist the clean 1-based sequence
      await Promise.all(
        updatedList.map((item, newIdx) =>
          updateClassFee(item.id, { srNo: newIdx + 1 })
        )
      );

      toast({
        title: "Class Sequence Adjusted",
        description: `Moved ${movedItem.className || movedItem.name} ${direction}.`,
      });
    } catch (e: unknown) {
      toast({
        variant: "destructive",
        title: "Reorder Failed",
        description: (e instanceof Error ? e.message : String(e)) || "Could not save class sequence.",
      });
    } finally {
      setIsReordering(false);
    }
  };

  const handleNormalizeAllSequences = async () => {
    if (!filteredClasses.length) return;
    setIsReordering(true);
    try {
      await Promise.all(
        filteredClasses.map((item, idx) =>
          updateClassFee(item.id, { srNo: idx + 1 })
        )
      );
      toast({
        title: "Class Sequence Cleaned 🟢",
        description: "All classes re-numbered strictly from #1 in academic order (Nursery → Prep → 1st → 12th).",
      });
    } catch (e: unknown) {
      toast({
        variant: "destructive",
        title: "Auto-Sequence Failed",
        description: (e instanceof Error ? e.message : String(e)) || "Could not update sequence numbers.",
      });
    } finally {
      setIsReordering(false);
    }
  };

  const handleExportClasses = () => {
    if (!filteredClasses.length) return;
    const exportData = filteredClasses.map((cf, idx) => {
      const structure = feeStructures?.find(fs => fs.id === cf.feeStructureId);
      const inChargeId = cf.inChargeStaffIds?.[0];
      const inChargeStaff = inChargeId ? (
        (allUsers || []).find(u => u.uid === inChargeId) ||
        (employees || []).find(e => e.id === inChargeId || e.userId === inChargeId)
      ) : null;
      const inChargeName = inChargeStaff ? ((inChargeStaff as any).displayName || inChargeStaff.name || (inChargeStaff as any).email) : 'None';
      const studentCount = (students || []).filter(s => s.classId === cf.id).length;

      return {
        'Class Name': cf.className || cf.name,
        'Section': cf.section,
        'Enrolled Students': studentCount,
        'Capacity': cf.numberOfStudents || 0,
        'Class In-Charge': inChargeName,
        'Assigned Fee Structure': structure?.name || 'None Assigned',
      };
    });

    const ws = XLSX.utils.json_to_sheet(exportData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Classes & Sections');
    XLSX.writeFile(wb, `Class_Sections_Roster_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  return (
    <div className="space-y-8 max-w-[1600px] mx-auto text-slate-900 pb-16 animate-in fade-in duration-500">
      {/* Top Banner Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white p-8 rounded-3xl shadow-xl relative overflow-hidden">
        <div className="absolute top-0 right-0 w-96 h-96 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="space-y-2 relative z-10">
          <div className="flex items-center gap-2 text-indigo-400 font-black uppercase tracking-[0.2em] text-[11px]">
            <GraduationCap className="h-4 w-4" />
            SGPC Ledger Academic Hierarchy & Class Bureau
          </div>
          <h1 className="text-3xl md:text-4xl font-black tracking-tight text-white">
            Class & Section Management
          </h1>
          <p className="text-slate-300 text-sm max-w-2xl font-medium">
            Manage academic grades, sections, faculty in-charge assignments, student capacities, and linked financial billing structures.
          </p>
        </div>
        <div className="flex items-center gap-3 relative z-10 flex-wrap">
          <AddClassDialog />
          <Link href="/dashboard/student-management">
            <Button variant="outline" className="h-11 rounded-2xl bg-white/10 hover:bg-white/20 border-white/20 text-white font-bold text-xs uppercase tracking-wider gap-2">
              <Users className="h-4 w-4 text-sky-400" /> Student Directory
            </Button>
          </Link>
          <Link href="/dashboard/timetable">
            <Button variant="outline" className="h-11 rounded-2xl bg-white/10 hover:bg-white/20 border-white/20 text-white font-bold text-xs uppercase tracking-wider gap-2">
              <Sparkles className="h-4 w-4 text-cyan-400" /> Timetable
            </Button>
          </Link>
          <Link href="/dashboard/academic-planner">
            <Button variant="outline" className="h-11 rounded-2xl bg-white/10 hover:bg-white/20 border-white/20 text-white font-bold text-xs uppercase tracking-wider gap-2">
              <BookOpen className="h-4 w-4 text-emerald-400" /> Syllabus
            </Button>
          </Link>
          <Link href="/dashboard/fee-management">
            <Button variant="outline" className="h-11 rounded-2xl bg-white/10 hover:bg-white/20 border-white/20 text-white font-bold text-xs uppercase tracking-wider gap-2">
              <Layers className="h-4 w-4 text-orange-400" /> Fee Management
            </Button>
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <Card className="rounded-3xl border-slate-200/80 bg-white shadow-sm p-6 hover:shadow-md transition-all">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Total Classes</span>
            <div className="h-9 w-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-sm shadow-indigo-200">
              <GraduationCap className="h-4 w-4" />
            </div>
          </div>
          <div className="text-3xl font-black tracking-tight text-slate-900 mt-3">
            {stats.totalClasses} <span className="text-xs font-bold text-slate-400">Classes</span>
          </div>
          <div className="text-xs text-slate-500 font-medium mt-1">
            Across {stats.uniqueSections} distinctive sections
          </div>
        </Card>

        <Card className="rounded-3xl border-slate-200/80 bg-white shadow-sm p-6 hover:shadow-md transition-all">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Enrolled Students</span>
            <div className="h-9 w-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-sm shadow-blue-200">
              <Users className="h-4 w-4" />
            </div>
          </div>
          <div className="text-3xl font-black tracking-tight text-slate-900 mt-3">
            {stats.totalStudents} <span className="text-xs font-bold text-slate-400">Students</span>
          </div>
          <div className="text-xs text-slate-500 font-medium mt-1">
            Active in current academic year
          </div>
        </Card>

        <Card className="rounded-3xl border-slate-200/80 bg-white shadow-sm p-6 hover:shadow-md transition-all">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">In-Charge Assigned</span>
            <div className="h-9 w-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-sm shadow-emerald-200">
              <UserCheck className="h-4 w-4" />
            </div>
          </div>
          <div className="text-3xl font-black tracking-tight text-slate-900 mt-3">
            {stats.classesWithInCharge} / {stats.totalClasses}
          </div>
          <div className="text-xs text-emerald-600 font-bold mt-1">
            {stats.coveragePercent}% Faculty Coverage
          </div>
        </Card>

        <Card className="rounded-3xl border-slate-200/80 bg-white shadow-sm p-6 hover:shadow-md transition-all">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Academic & Fees Links</span>
            <div className="h-9 w-9 rounded-xl bg-amber-500 text-white flex items-center justify-center shadow-sm shadow-amber-200">
              <BookOpen className="h-4 w-4" />
            </div>
          </div>
          <div className="text-3xl font-black tracking-tight text-slate-900 mt-3">
            {feeStructures?.length || 0} <span className="text-xs font-bold text-slate-400">Fee Logic</span>
          </div>
          <div className="text-xs text-slate-500 font-medium mt-1">
            Linked to attendance, exams & fee ledger
          </div>
        </Card>
      </div>

      {/* Filter and Table Card */}
      <Card className="rounded-3xl border-slate-200/80 bg-white shadow-sm overflow-hidden">
        <CardHeader className="bg-slate-50/80 border-b border-slate-100 py-5 px-6">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div className="relative w-full md:w-80">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <Input
                placeholder="Search class or section..."
                className="pl-10 h-11 rounded-xl bg-white border-slate-200 text-xs font-medium text-slate-900 focus:border-indigo-500"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
              />
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Select value={selectedStaffFilter} onValueChange={setSelectedStaffFilter}>
                <SelectTrigger className="h-11 rounded-xl bg-white border-slate-200 text-xs font-bold text-slate-700 min-w-[170px]">
                  <SelectValue placeholder="In-Charge Status" />
                </SelectTrigger>
                <SelectContent className="rounded-xl">
                  <SelectItem value="all">All Classes</SelectItem>
                  <SelectItem value="assigned">Assigned In-Charge</SelectItem>
                  <SelectItem value="unassigned">Unassigned In-Charge</SelectItem>
                </SelectContent>
              </Select>

              <Button
                variant="outline"
                size="sm"
                onClick={handleNormalizeAllSequences}
                disabled={filteredClasses.length === 0 || isReordering}
                className="h-11 rounded-xl font-bold text-xs uppercase gap-2 border-indigo-200 text-indigo-700 bg-indigo-50/50 hover:bg-indigo-100/70 px-3.5 shadow-2xs"
                title="Auto-renumber all classes cleanly from #1 onwards"
              >
                <ArrowUpDown className="h-3.5 w-3.5 text-indigo-600" /> Auto-Fix Sequence
              </Button>

              <Button
                variant="outline"
                size="sm"
                onClick={handleExportClasses}
                disabled={filteredClasses.length === 0}
                className="h-11 rounded-xl font-bold text-xs uppercase gap-2 border-slate-200 text-slate-700 hover:bg-slate-100 px-4"
              >
                <Download className="h-3.5 w-3.5 text-indigo-600" /> Export Excel
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          <Table>
            <TableHeader className="bg-slate-50/50 border-b border-slate-100">
              <TableRow className="border-none">
                <TableHead className="pl-6 py-4 text-[10px] font-black uppercase text-slate-500 w-24">Sequence</TableHead>
                <TableHead className="py-4 text-[10px] font-black uppercase text-slate-500">Class Name</TableHead>
                <TableHead className="text-[10px] font-black uppercase text-slate-500">Section</TableHead>
                <TableHead className="text-[10px] font-black uppercase text-slate-500">Enrolled Students</TableHead>
                <TableHead className="text-[10px] font-black uppercase text-slate-500">Class In-Charge (Faculty)</TableHead>
                <TableHead className="text-[10px] font-black uppercase text-slate-500">Fee Structure / Logic</TableHead>
                <TableHead className="text-right pr-6 text-[10px] font-black uppercase text-slate-500">Actions & Reorder</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredClasses.length > 0 ? (
                filteredClasses.map((cf, idx) => {
                  const structure = feeStructures?.find(fs => fs.id === cf.feeStructureId);
                  const inChargeId = cf.inChargeStaffIds?.[0];
                  const inChargeStaff = inChargeId ? (
                    (allUsers || []).find(u => u.uid === inChargeId) ||
                    (employees || []).find(e => e.id === inChargeId || e.userId === inChargeId)
                  ) : null;
                  const inChargeName = inChargeStaff ? (
                    (inChargeStaff as any).displayName || inChargeStaff.name || (inChargeStaff as any).email
                  ) : null;
                  const classStudentCount = (students || []).filter(s => s.classId === cf.id).length;

                  return (
                    <TableRow key={cf.id} className="group hover:bg-slate-50/50 transition-colors">
                      <TableCell className="pl-6">
                        <div className="flex items-center gap-1.5">
                          <Badge variant="outline" className="h-7 min-w-8 justify-center rounded-lg bg-slate-50 border-slate-200 text-slate-800 font-black text-xs font-mono">
                            #{cf.srNo && cf.srNo > 0 ? cf.srNo : (idx + 1)}
                          </Badge>
                          <div className="flex flex-col gap-0.5">
                            <button
                              type="button"
                              disabled={idx === 0 || isReordering}
                              onClick={() => handleMoveSequence(idx, 'up')}
                              className="h-4 w-4 rounded hover:bg-slate-200 disabled:opacity-20 flex items-center justify-center text-slate-600 transition-colors"
                              title="Move Class Up"
                            >
                              <ArrowUp className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === filteredClasses.length - 1 || isReordering}
                              onClick={() => handleMoveSequence(idx, 'down')}
                              className="h-4 w-4 rounded hover:bg-slate-200 disabled:opacity-20 flex items-center justify-center text-slate-600 transition-colors"
                              title="Move Class Down"
                            >
                              <ArrowDown className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="font-bold text-sm text-slate-900">
                        <div className="flex items-center gap-2.5">
                          <div className="h-8 w-8 rounded-lg bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600 font-black text-xs">
                            {cf.name?.slice(0, 2).toUpperCase() || 'CL'}
                          </div>
                          <div>
                            <span className="font-black text-slate-900">{cf.className || cf.name}</span>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="font-black text-xs text-slate-700 bg-slate-100 border-slate-200">
                          Section {cf.section}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <span className="font-black text-xs text-slate-900">{classStudentCount}</span>
                          <span className="text-[10px] text-slate-400">/ {cf.numberOfStudents || '∞'} capacity</span>
                        </div>
                      </TableCell>
                      <TableCell>
                        {inChargeName ? (
                          <Badge className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20 font-bold text-xs gap-1.5 px-2.5 py-1">
                            <UserCheck className="h-3 w-3 text-emerald-600" />
                            <span>{inChargeName}</span>
                          </Badge>
                        ) : (
                          <span className="text-xs text-slate-400 italic">No In-Charge Assigned</span>
                        )}
                      </TableCell>
                      <TableCell>
                        {structure ? (
                          <span className="text-xs font-bold text-orange-600 bg-orange-50 border border-orange-200 px-2.5 py-1 rounded-lg">
                            {structure.name}
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400 italic">None Assigned</span>
                        )}
                      </TableCell>
                      <TableCell className="text-right pr-6">
                        <div className="flex items-center justify-end gap-1.5">
                          <EditClassDialog 
                            classItem={cf} 
                            trigger={
                              <Button variant="outline" size="sm" className="h-8 px-2.5 rounded-xl font-bold text-xs gap-1.5 border-indigo-200 text-indigo-700 hover:bg-indigo-50 shadow-2xs">
                                <Edit className="h-3.5 w-3.5 text-indigo-600" />
                                <span>Edit</span>
                              </Button>
                            }
                          />
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setClassToDelete(cf)}
                            className="h-8 px-2.5 rounded-xl font-bold text-xs gap-1 border-rose-200 text-rose-600 hover:bg-rose-50 shadow-2xs"
                            title="Delete Class"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Delete</span>
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })
              ) : (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-16">
                    <GraduationCap className="h-10 w-10 mx-auto text-slate-300 mb-3" />
                    <p className="text-sm font-bold text-slate-600">No Classes Found</p>
                    <p className="text-xs text-slate-400 mt-1">Add a new class or clear search filters.</p>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Delete Class Confirmation Dialog */}
      <AlertDialog open={!!classToDelete} onOpenChange={(open) => { if (!open) setClassToDelete(null); }}>
        <AlertDialogContent className="rounded-3xl p-6 bg-white text-slate-900 border-none shadow-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-lg font-black text-rose-600 flex items-center gap-2">
              <Trash2 className="h-5 w-5" />
              <span>Delete Class & Section?</span>
            </AlertDialogTitle>
            <AlertDialogDescription className="text-xs text-slate-600 font-medium">
              Are you sure you want to permanently delete <strong className="text-slate-900">{classToDelete?.className || classToDelete?.name} - Section {classToDelete?.section}</strong>?
              Students assigned to this class will need to be re-assigned.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex justify-end gap-2 pt-4">
            <AlertDialogCancel disabled={isDeleting} className="rounded-xl font-bold">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction 
              onClick={handleDeleteClass} 
              disabled={isDeleting}
              className="rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold"
            >
              {isDeleting ? 'Deleting...' : 'Confirm Delete'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
