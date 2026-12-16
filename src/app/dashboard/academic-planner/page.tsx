"use client";

import React, { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { AcademicPlannerHub } from "@/components/academics/academic-planner-hub";
import { ELearningChapterHub } from "@/components/academics/e-learning-hub";
import { LiveZoomClassroomHub } from "@/components/academics/live-zoom-classroom-hub";
import { AcademicPortalGuard } from "@/components/academics/academic-portal-guard";
import { Loader2, BookOpen, Sparkles, Video } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

function AcademicLearningPageContent() {
  const searchParams = useSearchParams();
  const tab = searchParams.get("tab") || "planner";
  const learningTabs = ["chapters", "videos", "worksheets", "quizzes"];
  const isLearning = learningTabs.includes(tab);
  const isZoom = tab === "zoom" || tab === "live";
  const defaultTab = isZoom ? "zoom" : isLearning ? "learning" : "planner";

  return (
    <AcademicPortalGuard>
    <div className="mx-auto w-full max-w-[1800px] space-y-5 p-4 pb-10 md:p-8">
      <div className="rounded-3xl bg-gradient-to-r from-white via-indigo-50 to-slate-100 p-6 text-slate-900 shadow-xl md:p-8">
        <div className="flex items-center gap-3 text-indigo-700">
          <BookOpen className="h-7 w-7" />
          <span className="text-xs font-black uppercase tracking-[0.2em]">Academic Learning Hub</span>
        </div>
        <h1 className="mt-2 text-2xl font-black tracking-tight md:text-4xl">Academic Planner, E-Learning &amp; Live Classes</h1>
        <p className="mt-2 max-w-3xl text-sm text-slate-600">Plan syllabus coverage, access chapter curriculum resources, and host live interactive classes (Google Meet &amp; Zoom) with students.</p>
      </div>
      <Tabs defaultValue={defaultTab} className="space-y-5">
        <TabsList className="h-auto flex flex-wrap gap-1 rounded-2xl border bg-background p-1.5">
          <TabsTrigger value="planner" className="gap-2 rounded-xl px-4 py-3"><BookOpen className="h-4 w-4" />Academic Planner</TabsTrigger>
          <TabsTrigger value="learning" className="gap-2 rounded-xl px-4 py-3"><Sparkles className="h-4 w-4" />E-Learning &amp; Books</TabsTrigger>
          <TabsTrigger value="zoom" className="gap-2 rounded-xl px-4 py-3 text-sky-600 dark:text-sky-400 font-bold"><Video className="h-4 w-4" />Live Classes (Meet / Zoom)</TabsTrigger>
        </TabsList>
        <TabsContent value="planner" className="mt-0"><AcademicPlannerHub /></TabsContent>
        <TabsContent value="learning" className="mt-0"><ELearningChapterHub /></TabsContent>
        <TabsContent value="zoom" className="mt-0"><LiveZoomClassroomHub /></TabsContent>
      </Tabs>
    </div>
    </AcademicPortalGuard>
  );
}

export default function AcademicLearningPage() {
  return (
    <Suspense fallback={<div className="flex h-96 w-full items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>}>
      <AcademicLearningPageContent />
    </Suspense>
  );
}
