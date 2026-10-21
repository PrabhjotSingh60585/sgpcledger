'use client';

import * as React from 'react';
import { GraduationCap, Users, CalendarCheck, ClipboardList, FileSpreadsheet } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { StudentManagementHub } from '@/components/students/student-management-hub';
import { ClassManagementHub } from '@/components/classes/class-management-hub';
import { StudentAttendanceExamReports } from './student-attendance-exam-reports';

export function AcademicManagementHub({ defaultTab = 'students' }: { defaultTab?: 'students' | 'classes' | 'attendance' }) {
  return (
    <div className="mx-auto w-full max-w-[1800px] space-y-5 pb-10">
      <div className="rounded-3xl bg-gradient-to-r from-slate-950 via-indigo-950 to-slate-900 p-6 md:p-8 text-white shadow-xl">
        <div className="flex items-center gap-3 text-indigo-200">
          <GraduationCap className="h-7 w-7" />
          <span className="text-xs font-black uppercase tracking-[0.2em]">SGPC Academic Operations</span>
        </div>
        <h1 className="mt-2 text-2xl md:text-4xl font-black tracking-tight">Student & Class Management</h1>
        <p className="mt-2 max-w-3xl text-sm text-slate-300">One academic workspace for student records, classes and sections, daily attendance, exam scheduling and downloadable reports.</p>
      </div>
      <Tabs defaultValue={defaultTab} className="space-y-5">
        <TabsList className="h-auto w-full flex flex-wrap justify-start gap-1 rounded-2xl border bg-background p-1.5">
          <TabsTrigger value="students" className="gap-2 rounded-xl px-4 py-3"><Users className="h-4 w-4" />Students</TabsTrigger>
          <TabsTrigger value="classes" className="gap-2 rounded-xl px-4 py-3"><GraduationCap className="h-4 w-4" />Classes & Sections</TabsTrigger>
          <TabsTrigger value="attendance" className="gap-2 rounded-xl px-4 py-3"><CalendarCheck className="h-4 w-4" />Attendance, Exams & Reports</TabsTrigger>
        </TabsList>
        <TabsContent value="students" className="mt-0"><StudentManagementHub /></TabsContent>
        <TabsContent value="classes" className="mt-0"><ClassManagementHub /></TabsContent>
        <TabsContent value="attendance" className="mt-0"><StudentAttendanceExamReports /></TabsContent>
      </Tabs>
    </div>
  );
}
