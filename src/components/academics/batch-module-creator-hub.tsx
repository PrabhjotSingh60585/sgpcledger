'use client';

import React, { useState } from 'react';
import { useLanguage } from '@/context/language-context';
import { useData } from '@/context/data-context';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Zap,
  Upload,
  FileSpreadsheet,
  CheckCircle2,
  Clock,
  AlertCircle,
  Play,
  RotateCcw,
  Sparkles,
  Bot,
  Filter,
} from 'lucide-react';
import { BatchModuleJob } from '@/lib/types';

const INITIAL_JOBS: BatchModuleJob[] = [
  {
    id: 'job-1',
    branchId: 'main',
    createdBy: 'Central Academic Board',
    createdAt: new Date(Date.now() - 3600000 * 24).toISOString(),
    status: 'completed',
    totalChapters: 24,
    completedChapters: 24,
    targetClasses: ['Class 10th', 'Class 9th'],
    targetSubjects: ['Punjabi Literature', 'Sikh History & Heritage'],
    failedChapters: [],
    options: {
      generateAiSummaries: true,
      generateWorksheets: true,
      generateQuizzes: true,
      generateFlashcards: true,
    },
    log: [
      'Initialized syllabus import for 24 chapters',
      'Created standard resource containers',
      'Synthesized AI concept summaries in English & Gurmukhi',
      'Assigned review tasks to Subject Experts (2 per subject)',
      'Completed batch successfully with zero duplicates',
    ],
  },
  {
    id: 'job-2',
    branchId: 'main',
    createdBy: 'S. Gurpreet Singh',
    createdAt: new Date().toISOString(),
    status: 'processing',
    totalChapters: 12,
    completedChapters: 8,
    targetClasses: ['Class 8th'],
    targetSubjects: ['General Science & Physics'],
    failedChapters: [],
    options: {
      generateAiSummaries: true,
      generateWorksheets: true,
      generateQuizzes: false,
      generateFlashcards: true,
    },
    log: [
      'Imported 12 chapter records from CSV',
      'Generated 8 module units and worksheets',
      'Processing Chapter 9: Light and Reflection...',
    ],
  },
];

export function BatchModuleCreatorHub() {
  const { isPunjabi } = useLanguage();
  const { currentUserProfile } = useData();

  const [jobs, setJobs] = useState<BatchModuleJob[]>(INITIAL_JOBS);
  const [selectedClasses, setSelectedClasses] = useState<string[]>(['Class 10th']);
  const [selectedSubjects, setSelectedSubjects] = useState<string[]>(['Punjabi Literature']);
  const [rawCsvText, setRawCsvText] = useState('');
  const [generateAiSummaries, setGenerateAiSummaries] = useState(true);
  const [generateWorksheets, setGenerateWorksheets] = useState(true);
  const [generateQuizzes, setGenerateQuizzes] = useState(true);
  const [generateFlashcards, setGenerateFlashcards] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleLaunchBatch = () => {
    setIsSubmitting(true);
    setTimeout(() => {
      const lines = rawCsvText
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);
      const count = lines.length > 0 ? lines.length : 6;

      const newJob: BatchModuleJob = {
        id: `job-${Date.now()}`,
        branchId: currentUserProfile?.branchId || 'main',
        createdBy: currentUserProfile?.displayName || 'Administrator',
        createdAt: new Date().toISOString(),
        status: 'processing',
        totalChapters: count,
        completedChapters: 0,
        targetClasses: selectedClasses,
        targetSubjects: selectedSubjects,
        failedChapters: [],
        options: {
          generateAiSummaries,
          generateWorksheets,
          generateQuizzes,
          generateFlashcards,
        },
        log: [
          `Batch initiated for ${count} chapters across ${selectedClasses.join(', ')}`,
          'Checking duplicate detection against existing syllabus...',
          'Queued for asynchronous background module synthesis...',
        ],
      };

      setJobs([newJob, ...jobs]);
      setRawCsvText('');
      setIsSubmitting(false);
    }, 1200);
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="p-6 rounded-3xl bg-gradient-to-r from-amber-950/50 via-orange-950/40 to-slate-900 border border-white/10 backdrop-blur-xl shadow-2xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <div className="p-2.5 rounded-2xl bg-amber-500/20 text-amber-400 border border-amber-500/30">
              <Zap className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-2xl font-black text-white tracking-tight">
                {isPunjabi ? 'ਵੱਡੇ ਪੱਧਰ ਤੇ ਮੌਡਿਊਲ ਨਿਰਮਾਣ' : 'One-Click Bulk Module Creation'}
              </h1>
              <p className="text-xs text-white/60 font-medium">
                {isPunjabi
                  ? 'ਐਕਸਲ ਜਾਂ CSV ਰਾਹੀਂ ਸਮੂਹਿਕ ਅਧਿਆਇ ਮੌਡਿਊਲ ਅਤੇ AI ਡਰਾਫਟ ਤਿਆਰ ਕਰੋ'
                  : 'Batch-import syllabus rosters, scaffold chapter resources, and auto-synthesize AI drafts'}
              </p>
            </div>
          </div>
        </div>

        <Badge className="bg-amber-500/20 text-amber-300 border border-amber-500/30 px-3 py-1.5 text-xs font-bold">
          Asynchronous Job Worker Active
        </Badge>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: New Batch Configuration Form */}
        <Card className="rounded-3xl border-white/10 bg-slate-900/60 backdrop-blur-md p-6 space-y-4 lg:col-span-1">
          <CardHeader className="p-0">
            <CardTitle className="text-base font-bold text-white flex items-center gap-2">
              <Upload className="h-4 w-4 text-amber-400" />
              Configure New Batch Job
            </CardTitle>
            <CardDescription className="text-xs text-white/60">
              Select classes, subjects, and paste chapter rosters to generate chapter environments in bulk.
            </CardDescription>
          </CardHeader>

          <div className="space-y-3 text-xs">
            <div>
              <label className="text-white/70 font-semibold mb-1 block">Target Classes</label>
              <div className="flex flex-wrap gap-1.5">
                {['Class 8th', 'Class 9th', 'Class 10th', 'Class +1', 'Class +2'].map((cls) => {
                  const isSel = selectedClasses.includes(cls);
                  return (
                    <Badge
                      key={cls}
                      onClick={() => {
                        if (isSel) {
                          setSelectedClasses(selectedClasses.filter((c) => c !== cls));
                        } else {
                          setSelectedClasses([...selectedClasses, cls]);
                        }
                      }}
                      className={`cursor-pointer transition-all ${
                        isSel
                          ? 'bg-amber-500 text-slate-950 font-black'
                          : 'bg-white/5 text-white/70 hover:bg-white/10'
                      }`}
                    >
                      {cls}
                    </Badge>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="text-white/70 font-semibold mb-1 block">Target Subject</label>
              <select
                className="w-full bg-slate-800/80 border border-white/10 rounded-xl text-white text-xs p-2.5 outline-none"
                onChange={(e) => setSelectedSubjects([e.target.value])}
              >
                <option value="Punjabi Literature">Punjabi Literature</option>
                <option value="Sikh History & Heritage">Sikh History & Heritage</option>
                <option value="General Science & Physics">General Science & Physics</option>
                <option value="Mathematics">Mathematics</option>
              </select>
            </div>

            <div>
              <label className="text-white/70 font-semibold mb-1 block">
                Chapter Roster (Paste CSV or Title List)
              </label>
              <textarea
                rows={4}
                value={rawCsvText}
                onChange={(e) => setRawCsvText(e.target.value)}
                placeholder="1, Gurmukhi Vyakaran, ਗੁਰਮੁਖੀ ਵਿਆਕਰਨ, 10&#10;2, Punjabi Lok Geet, ਪੰਜਾਬੀ ਲੋਕ ਗੀਤ, 8"
                className="w-full bg-slate-800/80 border border-white/10 rounded-xl text-white text-xs p-2.5 outline-none font-mono"
              />
              <span className="text-[10px] text-white/40">
                Format: ChapterNo, Title, GurmukhiTitle, PlannedHours
              </span>
            </div>

            <div className="pt-2 border-t border-white/5 space-y-2">
              <label className="text-white/70 font-semibold block">AI Scaffolding Options</label>
              <label className="flex items-center gap-2 cursor-pointer text-white/80">
                <input
                  type="checkbox"
                  checked={generateAiSummaries}
                  onChange={(e) => setGenerateAiSummaries(e.target.checked)}
                  className="rounded text-amber-500"
                />
                <span>Generate Bilingual Chapter Summaries</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer text-white/80">
                <input
                  type="checkbox"
                  checked={generateWorksheets}
                  onChange={(e) => setGenerateWorksheets(e.target.checked)}
                  className="rounded text-amber-500"
                />
                <span>Generate Printable Worksheets</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer text-white/80">
                <input
                  type="checkbox"
                  checked={generateQuizzes}
                  onChange={(e) => setGenerateQuizzes(e.target.checked)}
                  className="rounded text-amber-500"
                />
                <span>Generate Objective Question Banks</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer text-white/80">
                <input
                  type="checkbox"
                  checked={generateFlashcards}
                  onChange={(e) => setGenerateFlashcards(e.target.checked)}
                  className="rounded text-amber-500"
                />
                <span>Generate Quick Revision Flashcards</span>
              </label>
            </div>

            <Button
              disabled={isSubmitting}
              onClick={handleLaunchBatch}
              className="w-full rounded-2xl bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-400 hover:to-orange-500 text-slate-950 font-black text-xs shadow-lg shadow-amber-500/20 mt-2"
            >
              <Play className="h-4 w-4 mr-1.5" />
              {isSubmitting ? 'Starting Batch Job...' : 'Execute One-Click Generation'}
            </Button>
          </div>
        </Card>

        {/* Right Column: Active & Past Batch Jobs */}
        <div className="space-y-4 lg:col-span-2">
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <Clock className="h-4 w-4 text-amber-400" />
            Batch Generation Queue & History
          </h3>

          <div className="space-y-3">
            {jobs.map((job) => {
              const pct =
                job.totalChapters > 0
                  ? Math.round((job.completedChapters / job.totalChapters) * 100)
                  : 0;
              return (
                <Card
                  key={job.id}
                  className="rounded-3xl border-white/10 bg-slate-900/60 backdrop-blur-md p-5 space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-white">
                          Batch: {job.targetClasses.join(', ')} — {job.targetSubjects.join(', ')}
                        </span>
                        <Badge
                          className={`text-[10px] font-bold ${
                            job.status === 'completed'
                              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                              : 'bg-amber-500/20 text-amber-300 border-amber-500/30 animate-pulse'
                          }`}
                        >
                          {job.status.toUpperCase()}
                        </Badge>
                      </div>
                      <p className="text-xs text-white/50">
                        Initiated by {job.createdBy} • {new Date(job.createdAt).toLocaleDateString()}
                      </p>
                    </div>

                    <div className="text-right">
                      <span className="text-xs font-bold text-white">
                        {job.completedChapters} / {job.totalChapters} chapters ({pct}%)
                      </span>
                    </div>
                  </div>

                  <div className="w-full bg-white/10 h-2 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        job.status === 'completed' ? 'bg-emerald-400' : 'bg-amber-400'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>

                  {job.log && job.log.length > 0 && (
                    <div className="p-3 rounded-2xl bg-slate-950/60 border border-white/5 space-y-1 font-mono text-[11px] text-white/70">
                      {job.log.map((entry: string, idx: number) => (
                        <div key={idx} className="flex items-center gap-2">
                          <span className="text-amber-400">›</span>
                          <span>{entry}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
