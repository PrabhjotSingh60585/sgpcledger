'use client';

import * as React from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpenText,
  CheckCircle2,
  Download,
  Film,
  Plus,
  Trash2,
  X,
} from 'lucide-react';

export type ShotType =
  | 'Wide'
  | 'Medium'
  | 'Close-Up'
  | 'B-Roll'
  | 'Title Card'
  | 'Interview'
  | 'Voice-Over';

export type SceneStatus = 'Planned' | 'Shot' | 'Ready' | 'In Edit';

export interface StoryboardScene {
  id: string;
  title: string;
  shotType: ShotType;
  durationSec: number;
  visualNotes: string;
  scriptText: string;
  overlayTitle: string;
  status: SceneStatus;
}

const STORYBOARDS_KEY = 'sgpc_ce_storyboards_v1';

const SHOT_TYPES: ShotType[] = [
  'Wide',
  'Medium',
  'Close-Up',
  'B-Roll',
  'Title Card',
  'Interview',
  'Voice-Over',
];

const STATUS_OPTIONS: SceneStatus[] = ['Planned', 'Shot', 'Ready', 'In Edit'];

const TEMPLATES: Array<{ label: string; scenes: Omit<StoryboardScene, 'id'>[] }> = [
  {
    label: 'Admissions Promo (28s)',
    scenes: [
      {
        title: 'Campus Opening Shot',
        shotType: 'Wide',
        durationSec: 5,
        visualNotes: 'Slow drone/gimbal push towards main school gate and building.',
        scriptText: 'Welcome to Baba Ajapal Singh Khalsa Public School, Nabha.',
        overlayTitle: 'Baba Ajapal Singh Khalsa Public School, Nabha',
        status: 'Planned',
      },
      {
        title: 'Sikh Heritage & Values',
        shotType: 'Title Card',
        durationSec: 4,
        visualNotes: 'Royal navy backdrop with subtle gold frame.',
        scriptText: 'First ICSE school of S.G.P.C., Sri Amritsar Sahib.',
        overlayTitle: 'ਅਖਰੀ ਲਿਖਣੁ ਬੋਲਣੁ ਬਾਣਿ',
        status: 'Planned',
      },
      {
        title: 'Classrooms & Labs',
        shotType: 'B-Roll',
        durationSec: 7,
        visualNotes: 'Approved classroom learning, science lab, and library footage.',
        scriptText: 'English and Punjabi medium education from Nursery to Class VIII.',
        overlayTitle: 'Nursery to Class VIII · Holistic Learning',
        status: 'Planned',
      },
      {
        title: 'Sports & Co-Curricular',
        shotType: 'Medium',
        durationSec: 6,
        visualNotes: 'Gurmat Sangeet, sports, art, and assembly clips.',
        scriptText: 'Building character, discipline, and confidence every day.',
        overlayTitle: 'Gurmat Sangeet · Sports · Arts',
        status: 'Planned',
      },
      {
        title: 'Admissions Call to Action',
        shotType: 'Title Card',
        durationSec: 6,
        visualNotes: 'Gold lower third with website and enquiry details.',
        scriptText: 'Admissions open for session 2027–28. Visit our campus today.',
        overlayTitle: 'Admissions Open 2027–28 · baskps.vercel.app',
        status: 'Planned',
      },
    ],
  },
  {
    label: 'Annual Function Recap (24s)',
    scenes: [
      {
        title: 'Stage Opening',
        shotType: 'Wide',
        durationSec: 5,
        visualNotes: 'Full stage establishing view before programme starts.',
        scriptText: 'Highlights from our Annual Function celebration.',
        overlayTitle: 'Annual Function Highlights',
        status: 'Planned',
      },
      {
        title: 'Shabad Kirtan Performance',
        shotType: 'Medium',
        durationSec: 7,
        visualNotes: 'Stage performance with clean ambient audio fade.',
        scriptText: 'Opening with devotional Shabad Kirtan by students.',
        overlayTitle: 'Shabad Kirtan · Chardi Kala',
        status: 'Planned',
      },
      {
        title: 'Awards & Appreciation',
        shotType: 'Close-Up',
        durationSec: 7,
        visualNotes: 'Only include approved photography with guardian consent.',
        scriptText: 'Celebrating academic, cultural, and sporting achievements.',
        overlayTitle: 'Celebrating Student Excellence',
        status: 'Planned',
      },
      {
        title: 'Closing Card',
        shotType: 'Title Card',
        durationSec: 5,
        visualNotes: 'School emblem and website URL.',
        scriptText: 'Thank you to parents, teachers, and students.',
        overlayTitle: 'Baba Ajapal Singh Khalsa Public School, Nabha',
        status: 'Planned',
      },
    ],
  },
  {
    label: 'Gurpurab Special (20s)',
    scenes: [
      {
        title: 'Heritage Greeting',
        shotType: 'Title Card',
        durationSec: 5,
        visualNotes: 'Heritage saffron & navy title card.',
        scriptText: 'Heartfelt Gurpurab greetings from the BASKPS family.',
        overlayTitle: 'Gurpurab Di Lakh Lakh Vadhai',
        status: 'Planned',
      },
      {
        title: 'Morning Assembly & Ardas',
        shotType: 'Wide',
        durationSec: 6,
        visualNotes: 'Respectful wide framing of school assembly.',
        scriptText: 'Students gathered in remembrance, gratitude, and seva.',
        overlayTitle: 'Seva · Simran · Vidya',
        status: 'Planned',
      },
      {
        title: 'Kirtan & Student Reflections',
        shotType: 'Voice-Over',
        durationSec: 5,
        visualNotes: 'Warm slow zoom over approved event photos.',
        scriptText: 'Carrying forward Sikh values in modern education.',
        overlayTitle: 'S.G.P.C., Sri Amritsar Sahib',
        status: 'Planned',
      },
      {
        title: 'Closing Blessing',
        shotType: 'Title Card',
        durationSec: 4,
        visualNotes: 'Clean fade to navy end card.',
        scriptText: 'Waheguru Ji Ka Khalsa, Waheguru Ji Ki Fateh.',
        overlayTitle: 'baskps.vercel.app',
        status: 'Planned',
      },
    ],
  },
];

function uid(prefix = 'scn') {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function readAllStoryboards(): Record<string, StoryboardScene[]> {
  try {
    const raw = window.localStorage.getItem(STORYBOARDS_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, StoryboardScene[]>) : {};
  } catch {
    return {};
  }
}

interface StoryboardStudioProps {
  projectId: string;
  projectName: string;
  onSendToEditor?: (scenes: StoryboardScene[]) => void;
}

export function StoryboardStudio({
  projectId,
  projectName,
  onSendToEditor,
}: StoryboardStudioProps) {
  const [scenes, setScenes] = React.useState<StoryboardScene[]>([]);
  const [hydrated, setHydrated] = React.useState(false);
  const [statusMsg, setStatusMsg] = React.useState('');

  React.useEffect(() => {
    const all = readAllStoryboards();
    setScenes(Array.isArray(all[projectId]) ? all[projectId] : []);
    setHydrated(true);
  }, [projectId]);

  React.useEffect(() => {
    if (!hydrated) return;
    try {
      const all = readAllStoryboards();
      all[projectId] = scenes;
      localStorage.setItem(STORYBOARDS_KEY, JSON.stringify(all));
    } catch (err) {
      setStatusMsg(
        err instanceof Error ? `Unable to save storyboard: ${err.message}` : 'Unable to save storyboard.'
      );
    }
  }, [hydrated, projectId, scenes]);

  const totalSec = scenes.reduce((acc, s) => acc + Math.max(0.5, Number(s.durationSec) || 0), 0);

  const addScene = () => {
    const next: StoryboardScene = {
      id: uid('scn'),
      title: `Scene ${scenes.length + 1}`,
      shotType: 'Medium',
      durationSec: 5,
      visualNotes: '',
      scriptText: '',
      overlayTitle: '',
      status: 'Planned',
    };
    setScenes((curr) => [...curr, next]);
  };

  const updateScene = <K extends keyof StoryboardScene>(
    id: string,
    key: K,
    value: StoryboardScene[K]
  ) => {
    setScenes((curr) => curr.map((s) => (s.id === id ? { ...s, [key]: value } : s)));
  };

  const removeScene = (id: string) => {
    setScenes((curr) => curr.filter((s) => s.id !== id));
  };

  const moveScene = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= scenes.length) return;
    setScenes((curr) => {
      const next = [...curr];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return next;
    });
  };

  const loadTemplate = (template: (typeof TEMPLATES)[number]) => {
    setScenes(template.scenes.map((s) => ({ ...s, id: uid('scn') })));
    setStatusMsg(`Loaded template "${template.label}" (${template.scenes.length} scenes).`);
  };

  const exportCallSheetTxt = () => {
    const lines = [
      `SGPC LEDGER — STORYBOARD & CALL SHEET`,
      `Project: ${projectName}`,
      `Total Scenes: ${scenes.length}  |  Estimated Runtime: ${totalSec.toFixed(1)}s`,
      `Generated: ${new Date().toLocaleString()}`,
      ``,
      ...scenes.flatMap((s, i) => [
        `----------------------------------------`,
        `SCENE ${i + 1}: ${s.title}  [${s.shotType} · ${s.durationSec}s · ${s.status}]`,
        s.overlayTitle ? `On-Screen Title: ${s.overlayTitle}` : '',
        s.visualNotes ? `Visual / Camera: ${s.visualNotes}` : '',
        s.scriptText ? `Script / VO: ${s.scriptText}` : '',
      ].filter(Boolean)),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const dlUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = dlUrl;
    a.download = `${projectName.replace(/[^a-z0-9-_]+/gi, '_') || 'storyboard'}_call_sheet.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(dlUrl), 3000);
    setStatusMsg('Exported call sheet (.txt).');
  };

  const exportJson = () => {
    const payload = {
      schema: 'sgpc-storyboard-v1',
      projectId,
      projectName,
      totalDurationSec: totalSec,
      exportedAt: new Date().toISOString(),
      scenes,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const dlUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = dlUrl;
    a.download = `${projectName.replace(/[^a-z0-9-_]+/gi, '_') || 'storyboard'}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(dlUrl), 3000);
    setStatusMsg('Exported storyboard (.json).');
  };

  return (
    <section className="rounded-2xl border bg-card p-5 md:p-6 space-y-5">
      <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
            <BookOpenText className="h-3 w-3" /> Script &amp; Storyboard Studio
          </div>
          <h2 className="mt-1 text-xl font-bold">Scene Planner &amp; Call Sheet — {projectName}</h2>
          <p className="text-sm text-muted-foreground">
            Plan shots, bilingual scripts, and on-screen titles per project ({scenes.length} scene{scenes.length === 1 ? '' : 's'} · {totalSec.toFixed(1)}s total). Push directly onto the Video Editor timeline.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={addScene} className="inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold hover:bg-muted">
            <Plus className="h-3.5 w-3.5" /> Add Scene
          </button>
          <button type="button" disabled={!scenes.length} onClick={exportCallSheetTxt} className="inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold hover:bg-muted disabled:opacity-40">
            <Download className="h-3.5 w-3.5" /> Call Sheet (.txt)
          </button>
          <button type="button" disabled={!scenes.length} onClick={exportJson} className="inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold hover:bg-muted disabled:opacity-40">
            <Download className="h-3.5 w-3.5" /> JSON
          </button>
          {onSendToEditor && (
            <button
              type="button"
              disabled={!scenes.length}
              onClick={() => onSendToEditor(scenes)}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground disabled:opacity-40"
            >
              <Film className="h-3.5 w-3.5" /> Send to Video Editor →
            </button>
          )}
        </div>
      </div>

      {statusMsg && (
        <div role="status" className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-4 py-2 text-xs text-emerald-800 dark:text-emerald-200">
          <span className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 shrink-0" />{statusMsg}</span>
          <button type="button" onClick={() => setStatusMsg('')} aria-label="Dismiss"><X className="h-3.5 w-3.5" /></button>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-bold text-muted-foreground">Templates:</span>
        {TEMPLATES.map((tpl) => (
          <button
            key={tpl.label}
            type="button"
            onClick={() => loadTemplate(tpl)}
            className="rounded-lg border px-2.5 py-1 text-xs font-semibold hover:border-primary hover:bg-muted"
          >
            {tpl.label}
          </button>
        ))}
      </div>

      {scenes.length ? (
        <div className="space-y-3">
          {scenes.map((scene, idx) => (
            <div key={scene.id} className="rounded-xl border bg-muted/15 p-4 space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[220px]">
                  <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-900 text-[11px] font-bold text-white dark:bg-white dark:text-slate-900">
                    {idx + 1}
                  </span>
                  <input
                    value={scene.title}
                    onChange={(e) => updateScene(scene.id, 'title', e.target.value)}
                    placeholder="Scene title"
                    className="h-8 flex-1 min-w-[160px] rounded-lg border bg-background px-2.5 font-semibold"
                  />
                  <select
                    value={scene.shotType}
                    onChange={(e) => updateScene(scene.id, 'shotType', e.target.value as ShotType)}
                    className="h-8 rounded-lg border bg-background px-2"
                  >
                    {SHOT_TYPES.map((st) => <option key={st} value={st}>{st}</option>)}
                  </select>
                  <label className="inline-flex items-center gap-1">
                    <span className="text-muted-foreground">Dur (s)</span>
                    <input
                      type="number"
                      min="1"
                      max="120"
                      step="0.5"
                      value={scene.durationSec}
                      onChange={(e) => updateScene(scene.id, 'durationSec', Math.max(0.5, Number(e.target.value) || 1))}
                      className="h-8 w-16 rounded-lg border bg-background px-2"
                    />
                  </label>
                  <select
                    value={scene.status}
                    onChange={(e) => updateScene(scene.id, 'status', e.target.value as SceneStatus)}
                    className="h-8 rounded-lg border bg-background px-2"
                  >
                    {STATUS_OPTIONS.map((st) => <option key={st} value={st}>{st}</option>)}
                  </select>
                </div>
                <div className="flex items-center gap-1">
                  <button type="button" disabled={idx === 0} onClick={() => moveScene(idx, -1)} className="inline-flex h-8 w-8 items-center justify-center rounded-lg border hover:bg-muted disabled:opacity-30" title="Move up"><ArrowUp className="h-3.5 w-3.5" /></button>
                  <button type="button" disabled={idx === scenes.length - 1} onClick={() => moveScene(idx, 1)} className="inline-flex h-8 w-8 items-center justify-center rounded-lg border hover:bg-muted disabled:opacity-30" title="Move down"><ArrowDown className="h-3.5 w-3.5" /></button>
                  <button type="button" onClick={() => removeScene(scene.id)} className="inline-flex h-8 w-8 items-center justify-center rounded-lg border text-rose-600 hover:bg-rose-50" title="Delete scene"><Trash2 className="h-3.5 w-3.5" /></button>
                </div>
              </div>

              <div className="grid gap-3 md:grid-cols-3">
                <label className="block space-y-1">
                  <span className="font-semibold text-muted-foreground">On-Screen Title (EN / ਪੰਜਾਬੀ)</span>
                  <input
                    value={scene.overlayTitle}
                    onChange={(e) => updateScene(scene.id, 'overlayTitle', e.target.value)}
                    placeholder="Lower third or title card text"
                    className="h-9 w-full rounded-lg border bg-background px-2.5"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="font-semibold text-muted-foreground">Visual / Camera Notes</span>
                  <input
                    value={scene.visualNotes}
                    onChange={(e) => updateScene(scene.id, 'visualNotes', e.target.value)}
                    placeholder="Framing, movement, props, lighting"
                    className="h-9 w-full rounded-lg border bg-background px-2.5"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="font-semibold text-muted-foreground">Spoken Script / Narration</span>
                  <input
                    value={scene.scriptText}
                    onChange={(e) => updateScene(scene.id, 'scriptText', e.target.value)}
                    placeholder="Voice-over or spoken line"
                    className="h-9 w-full rounded-lg border bg-background px-2.5"
                  />
                </label>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="rounded-xl border border-dashed py-14 text-center">
          <BookOpenText className="mx-auto h-8 w-8 text-muted-foreground/50" />
          <p className="mt-3 font-semibold">No storyboard scenes yet</p>
          <p className="mt-1 text-sm text-muted-foreground">Add a scene or load a school template above, then push straight to the Video Editor.</p>
        </div>
      )}
    </section>
  );
}
