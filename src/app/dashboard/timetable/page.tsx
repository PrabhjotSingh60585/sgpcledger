"use client";

import React, { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { TimetableHub } from "@/components/academics/timetable-hub";
import { DigitalDiaryHub } from "@/components/academics/digital-diary-hub";
import { AcademicPortalGuard } from "@/components/academics/academic-portal-guard";
import { Loader2, CalendarDays, BookOpen } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ModulePublishButton } from "@/components/website-cms/publish-to-website-button";

function TimetablePageContent() {
  const searchParams = useSearchParams();
  const tab = searchParams.get("tab") || "class";
  const isDiary = tab === "diary";

  return (
    <AcademicPortalGuard>
    <div className="mx-auto w-full max-w-[1800px] space-y-5 p-4 pb-10 md:p-8">
      <div className="rounded-3xl bg-gradient-to-r from-slate-950 via-indigo-950 to-slate-900 p-6 text-white shadow-xl md:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3 text-indigo-200">
            <CalendarDays className="h-7 w-7" />
            <span className="text-xs font-black uppercase tracking-[0.2em]">Academic Operations</span>
          </div>
          <h1 className="mt-2 text-2xl font-black tracking-tight md:text-4xl">Timetable & Digital Diary</h1>
          <p className="mt-2 max-w-3xl text-sm text-slate-300">Manage class schedules, teacher workload, substitutions, daily homework and class diary in one workspace.</p>
        </div>
        <div className="shrink-0">
          <ModulePublishButton module="timetable" label="Publish Timetable" />
        </div>
      </div>
      <Tabs defaultValue={isDiary ? "diary" : "timetable"} className="space-y-5">
        <TabsList className="h-auto flex flex-wrap gap-1 rounded-2xl border bg-background p-1.5">
          <TabsTrigger value="timetable" className="gap-2 rounded-xl px-4 py-3"><CalendarDays className="h-4 w-4" />Timetable & Scheduling</TabsTrigger>
          <TabsTrigger value="diary" className="gap-2 rounded-xl px-4 py-3"><BookOpen className="h-4 w-4" />Digital Diary & Homework</TabsTrigger>
        </TabsList>
        <TabsContent value="timetable" className="mt-0"><TimetableHub initialTab={tab === "diary" ? "class" : tab} /></TabsContent>
        <TabsContent value="diary" className="mt-0"><DigitalDiaryHub /></TabsContent>
      </Tabs>
    </div>
    </AcademicPortalGuard>
  );
}

export default function TimetablePage() {
  return (
    <Suspense fallback={<div className="flex h-96 w-full items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>}>
      <TimetablePageContent />
    </Suspense>
  );
}
