"use client";

import React, { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { AcademicPlannerHub } from "@/components/academics/academic-planner-hub";
import { ELearningChapterHub } from "@/components/academics/e-learning-hub";
import { Loader2, BookOpen, Sparkles } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

function AcademicLearningPageContent() {
  const searchParams = useSearchParams();
  const tab = searchParams.get("tab") || "planner";
  const learningTabs = ["chapters", "videos", "worksheets", "quizzes"];
  const isLearning = learningTabs.includes(tab);

  return (
    <div className="mx-auto w-full max-w-[1800px] space-y-5 p-4 pb-10 md:p-8">
      <div className="rounded-3xl bg-gradient-to-r from-slate-950 via-indigo-950 to-slate-900 p-6 text-white shadow-xl md:p-8">
        <div className="flex items-center gap-3 text-indigo-200">
          <BookOpen className="h-7 w-7" />
          <span className="text-xs font-black uppercase tracking-[0.2em]">Academic Learning Hub</span>
        </div>
        <h1 className="mt-2 text-2xl font-black tracking-tight md:text-4xl">Academic Planner & E-Learning</h1>
        <p className="mt-2 max-w-3xl text-sm text-slate-300">Plan syllabus coverage and lessons, then access chapter learning resources, videos, worksheets and quizzes from one place.</p>
      </div>
      <Tabs defaultValue={isLearning ? "learning" : "planner"} className="space-y-5">
        <TabsList className="h-auto flex flex-wrap gap-1 rounded-2xl border bg-background p-1.5">
          <TabsTrigger value="planner" className="gap-2 rounded-xl px-4 py-3"><BookOpen className="h-4 w-4" />Academic Planner</TabsTrigger>
          <TabsTrigger value="learning" className="gap-2 rounded-xl px-4 py-3"><Sparkles className="h-4 w-4" />E-Learning & Books</TabsTrigger>
        </TabsList>
        <TabsContent value="planner" className="mt-0"><AcademicPlannerHub /></TabsContent>
        <TabsContent value="learning" className="mt-0"><ELearningChapterHub /></TabsContent>
      </Tabs>
    </div>
  );
}

export default function AcademicLearningPage() {
  return (
    <Suspense fallback={<div className="flex h-96 w-full items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>}>
      <AcademicLearningPageContent />
    </Suspense>
  );
}
