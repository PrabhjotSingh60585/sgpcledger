'use client';

import React, { useState } from 'react';
import { useLanguage } from '@/context/language-context';
import { useData } from '@/context/data-context';
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Zap,
  Upload,
  Clock,
  AlertCircle,
  Play,
  RefreshCw,
} from 'lucide-react';
import { BatchModuleJob } from '@/lib/types';
import { getOrderedClassList } from '@/lib/class-order-helper';
import { useAuth } from '@/firebase/provider';

function parseChapterRoster(text: string) {
  const parseCsvRow = (line: string) => {
    const fields: string[] = [];
    let field = '';
    let insideQuotes = false;

    for (let index = 0; index < line.length; index += 1) {
      const character = line[index];
      if (character === '"' && line[index + 1] === '"' && insideQuotes) {
        field += '"';
        index += 1;
      } else if (character === '"') {
        insideQuotes = !insideQuotes;
      } else if (character === ',' && !insideQuotes) {
        fields.push(field.trim());
        field = '';
      } else {
        field += character;
      }
    }

    fields.push(field.trim());
    return fields;
  };

  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map(parseCsvRow)
    .filter((fields) => !/^chapter(?:\s*no)?\.?$/i.test(fields[0] || '') && !/^title$/i.test(fields[0] || ''))
    .map((fields, index) => {
      const hasChapterNumber = fields.length > 1 && /^\d+$/.test(fields[0]);
      const titleIndex = hasChapterNumber ? 1 : 0;
      const title = fields[titleIndex] || '';
      const hoursValue = Number(fields[titleIndex + 2]);
      return {
        chapterNumber: hasChapterNumber ? Number(fields[0]) : index + 1,
        title,
        punjabiTitle: fields[titleIndex + 1] || '',
        plannedHours: Number.isFinite(hoursValue) && hoursValue > 0 ? hoursValue : 10,
      };
    });
}

export function BatchModuleCreatorHub() {
  const { isPunjabi } = useLanguage();
  const { currentUserProfile, currentBranchId, classFees } = useData();
  const auth = useAuth();

  // Derived genuine classes respecting master srNo sequence
  const availableClasses = React.useMemo(() => {
    const list = getOrderedClassList(classFees);
    return list.length > 0 ? list : ['Class 10th', 'Class 9th', 'Class 8th', 'Class 7th'];
  }, [classFees]);

  const institutionalSubjects = React.useMemo(() => [
    'Mathematics',
    'Science (Physics)',
    'Science (Chemistry)',
    'English Literature',
    'Punjabi Literature & Grammer',
    'Divinity & Sikh History (Gurmat)',
    'Social Studies & Geography',
    'Computer Applications & Coding',
    'Physical Education & Gatka'
  ], []);

  const [jobs, setJobs] = useState<BatchModuleJob[]>([]);
  const [selectedClasses, setSelectedClasses] = useState<string[]>([availableClasses[0] || 'Class 10th']);
  const [selectedSubjects, setSelectedSubjects] = useState<string[]>([institutionalSubjects[0]]);
  const [rawCsvText, setRawCsvText] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isLoadingJobs, setIsLoadingJobs] = useState(true);
  const [error, setError] = useState('');

  React.useEffect(() => {
    let active = true;
    const loadJobs = async () => {
      setIsLoadingJobs(true);
      setError('');
      try {
        const user = auth.currentUser;
        if (!user) throw new Error('Sign in to view batch requests.');
        const token = await user.getIdToken();
        const branchId = currentBranchId && currentBranchId !== 'ALL'
          ? currentBranchId
          : currentUserProfile?.branchId || '';
        const params = new URLSearchParams({ module: 'batch_jobs' });
        if (branchId) params.set('branchId', branchId);
        const response = await fetch(`/api/academics/records?${params}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const result = await response.json();
        if (!response.ok || !result.success) {
          throw new Error(result.error || 'Could not load batch requests.');
        }
        if (active) {
          setJobs((result.records || []).sort((a: BatchModuleJob, b: BatchModuleJob) =>
            String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
          ));
        }
      } catch (loadError) {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Could not load batch requests.');
      } finally {
        if (active) setIsLoadingJobs(false);
      }
    };

    void loadJobs();
    return () => {
      active = false;
    };
  }, [auth, currentBranchId, currentUserProfile?.branchId]);

  // Sync selectedClasses with availableClasses
  React.useEffect(() => {
    if (availableClasses.length > 0 && selectedClasses.length === 0) {
      setSelectedClasses([availableClasses[0]]);
    }
  }, [availableClasses, selectedClasses]);

  const handleLaunchBatch = async () => {
    setIsSubmitting(true);
    setError('');
    try {
      const user = auth.currentUser;
      if (!user) throw new Error('Sign in again before creating academic chapters.');
      const token = await user.getIdToken();
      const roster = parseChapterRoster(rawCsvText);
      if (roster.length === 0 || roster.some((chapter) => !chapter.title.trim())) {
        throw new Error('Enter at least one chapter title using the format shown above.');
      }
      if (selectedClasses.length === 0 || selectedSubjects.length === 0) {
        throw new Error('Select at least one class and one subject.');
      }

      const totalChapters = roster.length * selectedClasses.length;
      if (totalChapters > 100) {
        throw new Error('A batch can create up to 100 chapter records at a time.');
      }

      const createdAt = new Date().toISOString();
      const branchId = currentBranchId && currentBranchId !== 'ALL'
        ? currentBranchId
        : currentUserProfile?.branchId || 'main_branch';
      const job: BatchModuleJob = {
        id: `job-${Date.now()}`,
        branchId,
        createdBy: currentUserProfile?.displayName || user.uid,
        createdAt,
        status: 'processing',
        totalChapters,
        completedChapters: 0,
        targetClasses: selectedClasses,
        targetSubjects: selectedSubjects,
        failedChapters: [],
        options: {
          generateAiSummaries: false,
          generateWorksheets: false,
          generateQuizzes: false,
          generateFlashcards: false,
        },
        log: [`Creating ${totalChapters} draft chapter records.`],
      };
      setJobs((current) => [job, ...current]);

      let completedChapters = 0;
      const failedChapters: BatchModuleJob['failedChapters'] = [];
      for (const className of selectedClasses) {
        for (const chapter of roster) {
          const chapterId = `ch-${Date.now()}-${completedChapters}-${Math.random().toString(36).slice(2, 8)}`;
          const recordData = {
            id: chapterId,
            subjectId: `sub-${selectedSubjects[0].toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
            subjectName: selectedSubjects[0],
            classId: `cls-${className}`,
            className,
            chapterNumber: chapter.chapterNumber,
            title: chapter.title,
            punjabiTitle: chapter.punjabiTitle || undefined,
            learningOutcomes: [],
            plannedHours: chapter.plannedHours,
            completedHours: 0,
            status: 'draft',
            version: 1,
            branchId,
            createdBy: user.uid,
            createdAt: new Date().toISOString(),
          };

          try {
            const response = await fetch('/api/academics/records', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
              body: JSON.stringify({
                module: 'chapters',
                action: 'save',
                recordId: chapterId,
                recordData,
              }),
            });
            const result = await response.json();
            if (!response.ok || !result.success) {
              throw new Error(result.error || 'Chapter could not be saved.');
            }
            completedChapters += 1;
            setJobs((current) => current.map((item) => item.id === job.id
              ? { ...item, completedChapters, log: [`Created "${chapter.title}" for ${className}.`] }
              : item
            ));
          } catch (saveError) {
            failedChapters.push({
              chapterTitle: `${className}: ${chapter.title}`,
              reason: saveError instanceof Error ? saveError.message : 'Chapter could not be saved.',
            });
          }
        }
      }

      const finishedJob: BatchModuleJob = {
        ...job,
        completedChapters,
        failedChapters,
        status: failedChapters.length > 0 ? 'failed' : 'completed',
        log: [
          `Created ${completedChapters} of ${totalChapters} draft chapter records.`,
          ...(failedChapters.length ? [`${failedChapters.length} chapter records failed. See details below.`] : []),
        ],
      };
      setJobs((current) => current.map((item) => item.id === job.id ? finishedJob : item));

      const historyResponse = await fetch('/api/academics/records', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          module: 'batch_jobs',
          action: 'save',
          recordId: finishedJob.id,
          recordData: finishedJob,
        }),
      });
      const historyResult = await historyResponse.json();
      if (!historyResponse.ok || !historyResult.success) {
        throw new Error(`Chapters were created, but batch history could not be saved: ${historyResult.error || 'Unknown error'}`);
      }
      if (failedChapters.length > 0) {
        setError(`${completedChapters} chapters were created; ${failedChapters.length} could not be saved. Review the failed items in the request history.`);
      }
      setRawCsvText('');
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Could not create chapter records.');
    } finally {
      setIsSubmitting(false);
    }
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
              {isPunjabi ? 'ਵੱਡੇ ਪੱਧਰ ਤੇ ਮੌਡਿਊਲ ਨਿਰਮਾਣ' : 'Bulk Academic Module Creator'}
              </h1>
              <p className="text-xs text-white/60 font-medium">
                {isPunjabi
                  ? 'CSV ਰਾਹੀਂ ਜਮਾਤਾਂ ਅਤੇ ਵਿਸ਼ਿਆਂ ਲਈ ਅਧਿਆਇ ਡਰਾਫਟ ਬਣਾਓ'
                  : 'Create draft chapter records in bulk from a syllabus roster'}
              </p>
            </div>
          </div>
        </div>

        <Badge className="bg-amber-500/20 text-amber-300 border border-amber-500/30 px-3 py-1.5 text-xs font-bold">
          Drafts saved to the Academic Planner
        </Badge>
      </div>

      {error && (
        <div role="alert" className="flex items-start gap-2 rounded-2xl border border-rose-400/30 bg-rose-500/10 px-4 py-3 text-sm font-medium text-rose-200">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: New Batch Configuration Form */}
        <Card className="rounded-3xl border-white/10 bg-slate-900/60 backdrop-blur-md p-6 space-y-4 lg:col-span-1">
          <CardHeader className="p-0">
            <CardTitle className="text-base font-bold text-white flex items-center gap-2">
              <Upload className="h-4 w-4 text-amber-400" />
              Configure New Batch Job
            </CardTitle>
            <CardDescription className="text-xs text-white/60">
              Select classes and a subject, then create draft syllabus chapters from the roster. Review and add learning content in the Academic Planner.
            </CardDescription>
          </CardHeader>

          <div className="space-y-3 text-xs">
            <div>
              <label className="text-white/70 font-semibold mb-1 block">Target Classes</label>
              <div className="flex flex-wrap gap-1.5">
                {availableClasses.map((cls) => {
                  const isSel = selectedClasses.includes(cls);
                  return (
                    <Badge
                      key={cls}
                      onClick={() => {
                        if (isSel) {
                          if (selectedClasses.length > 1) {
                            setSelectedClasses(selectedClasses.filter((c) => c !== cls));
                          }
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
                value={selectedSubjects[0] || institutionalSubjects[0]}
                className="w-full bg-slate-800/80 border border-white/10 rounded-xl text-white text-xs p-2.5 outline-none font-bold"
                onChange={(e) => setSelectedSubjects([e.target.value])}
              >
                {institutionalSubjects.map((sub) => (
                  <option key={sub} value={sub} className="bg-slate-900 text-white">
                    {sub}
                  </option>
                ))}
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

            <div className="rounded-xl border border-sky-300/15 bg-sky-300/5 p-3 text-[11px] leading-relaxed text-sky-100/80">
              Batch creation saves draft chapter records only. Add teacher-reviewed summaries, worksheets, quizzes, and flashcards after creating the draft chapters.
            </div>

            <Button
              disabled={isSubmitting || !rawCsvText.trim()}
              onClick={handleLaunchBatch}
              className="w-full rounded-2xl bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-400 hover:to-orange-500 text-slate-950 font-black text-xs shadow-lg shadow-amber-500/20 mt-2"
            >
              {isSubmitting ? <RefreshCw className="mr-1.5 h-4 w-4 animate-spin" /> : <Play className="mr-1.5 h-4 w-4" />}
              {isSubmitting ? 'Creating draft chapters...' : 'Create Draft Chapters'}
            </Button>
          </div>
        </Card>

        {/* Right Column: Active & Past Batch Jobs */}
        <div className="space-y-4 lg:col-span-2">
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <Clock className="h-4 w-4 text-amber-400" />
            Batch Requests & History
          </h3>

          <div className="space-y-3">
            {isLoadingJobs && (
              <div className="rounded-2xl border border-white/10 bg-slate-900/50 px-4 py-8 text-center text-sm text-white/60">
                Loading saved batch requests...
              </div>
            )}
            {!isLoadingJobs && jobs.length === 0 && (
              <div className="rounded-2xl border border-dashed border-white/15 bg-slate-900/40 px-4 py-8 text-center text-sm text-white/60">
                No batch requests found for this branch yet.
              </div>
            )}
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
                              : job.status === 'failed'
                              ? 'bg-rose-500/20 text-rose-300 border-rose-500/30'
                              : 'bg-amber-500/20 text-amber-300 border-amber-500/30'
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
                        job.status === 'completed' ? 'bg-emerald-400' : job.status === 'failed' ? 'bg-rose-400' : 'bg-amber-400'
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
                  {job.failedChapters?.length > 0 && (
                    <div className="rounded-2xl border border-rose-400/20 bg-rose-500/5 p-3 text-[11px] text-rose-200">
                      <p className="mb-1 font-bold">Items that could not be created</p>
                      {job.failedChapters.map((failed, idx) => (
                        <p key={`${failed.chapterTitle}-${idx}`}>{failed.chapterTitle}: {failed.reason}</p>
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
