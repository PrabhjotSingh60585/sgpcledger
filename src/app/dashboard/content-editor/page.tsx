'use client';

import * as React from 'react';
import {
  AudioLines, BadgeCheck, Clapperboard, FileImage, Film, FolderOpen, ImagePlus,
  Layers3, Plus, Search, Sparkles, Upload, Video, WandSparkles, X, CheckCircle2,
  HardDrive, Palette, Mic2, BookOpenText, Trash2, Copy, Play,
} from 'lucide-react';
import { VideoEditorWorkspace } from '@/components/content-editor/video-editor-workspace';

type Project = { id: string; name: string; category: string; status: string; updatedAt: string };
type Asset = { id: string; name: string; type: string; size: number };
const PROJECTS_KEY = 'sgpc_content_editor_projects_v1';
const ASSETS_KEY = 'sgpc_content_editor_assets_v1';
const BRAND_KEY = 'sgpc_content_editor_brand_v1';

const plannedTools = [
  { title: 'Professional Video Editor', description: 'Multi-track timeline, trimming, transitions, keyframes, colour grading and watermark overlays.', icon: Film, group: 'VIDEO PRODUCTION' },
  { title: 'AI Video Studio', description: 'Text-to-video, image animation, scene generation, smart montage and AI-assisted reels.', icon: WandSparkles, group: 'AI CREATION' },
  { title: 'AI Image Studio', description: 'Generate and enhance school creatives, illustrations, banners and cinematic imagery.', icon: ImagePlus, group: 'AI CREATION' },
  { title: 'Audio Studio', description: 'Voiceovers, multilingual narration, noise cleanup, mixing and subtitle synchronization.', icon: AudioLines, group: 'AUDIO & VOICE' },
  { title: 'Script & Storyboard', description: 'Create scripts, shot lists, scene plans, captions and production-ready storyboards.', icon: BookOpenText, group: 'PLANNING' },
  { title: 'Graphics & Posters', description: 'Design admission creatives, event posters, thumbnails, certificates and social graphics.', icon: Palette, group: 'DESIGN' },
  { title: 'Templates Library', description: 'Reusable school-branded intros, outros, event layouts and campaign templates.', icon: Layers3, group: 'DESIGN' },
  { title: 'Export & Publishing', description: 'Render presets, batch branding and approved publishing to the school website.', icon: Clapperboard, group: 'DELIVERY' },
];

function readLocal<T,>(key: string, fallback: T): T {
  try { const raw = window.localStorage.getItem(key); return raw ? JSON.parse(raw) as T : fallback; }
  catch { return fallback; }
}
function bytesLabel(bytes: number) {
  if (bytes < 1024) return String(bytes) + ' B';
  if (bytes < 1048576) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / 1048576).toFixed(1) + ' MB';
}

export default function ContentEditorStudioPage() {
  const [view, setView] = React.useState<'overview' | 'editor' | 'projects' | 'media' | 'brand'>('overview');
  const [activeProjectId, setActiveProjectId] = React.useState<string>('default-project');
  const [projects, setProjects] = React.useState<Project[]>([]);
  const [assets, setAssets] = React.useState<Asset[]>([]);
  const [search, setSearch] = React.useState('');
  const [createOpen, setCreateOpen] = React.useState(false);
  const [name, setName] = React.useState('');
  const [category, setCategory] = React.useState('School Event');
  const [brandName, setBrandName] = React.useState('SGPC Ledger');
  const [watermark, setWatermark] = React.useState('Powered by SGPC Ledger');
  const [opacity, setOpacity] = React.useState(72);
  const [message, setMessage] = React.useState('');

  React.useEffect(() => {
    setProjects(readLocal<Project[]>(PROJECTS_KEY, []));
    setAssets(readLocal<Asset[]>(ASSETS_KEY, []));
    const brand = readLocal<{ brandName?: string; watermark?: string; opacity?: number }>(BRAND_KEY, {});
    if (brand.brandName) setBrandName(brand.brandName);
    if (brand.watermark) setWatermark(brand.watermark);
    if (typeof brand.opacity === 'number') setOpacity(brand.opacity);
  }, []);
  React.useEffect(() => { try { localStorage.setItem(PROJECTS_KEY, JSON.stringify(projects)); } catch {} }, [projects]);
  React.useEffect(() => { try { localStorage.setItem(ASSETS_KEY, JSON.stringify(assets)); } catch {} }, [assets]);

  const createProject = (event: React.FormEvent) => {
    event.preventDefault();
    if (!name.trim()) return;
    const project: Project = {
      id: typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
      name: name.trim(), category, status: 'Draft', updatedAt: new Date().toISOString(),
    };
    setProjects(current => [project, ...current]);
    setActiveProjectId(project.id);
    setName('');
    setCreateOpen(false);
    setView('editor');
    setMessage('Project created and opened in Video Editor Studio (Create → Edit → Export → Direct Publish).');
  };

  const addMedia = (event: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(event.target.files || []);
    const valid = selected.filter(file => /^(image|video|audio)\//.test(file.type));
    const rejected = selected.length - valid.length;
    const additions = valid.map(file => ({
      id: file.name + '-' + file.size + '-' + file.lastModified,
      name: file.name, type: file.type || 'unknown', size: file.size,
    }));
    setAssets(current => [...additions.filter(item => !current.some(old => old.id === item.id)), ...current]);
    setMessage(String(additions.length) + ' media item(s) listed locally. ' + (rejected ? String(rejected) + ' unsupported file(s) skipped. ' : '') + 'Original files are not uploaded to cloud storage yet.');
    event.target.value = '';
  };

  const saveBrand = () => {
    try {
      localStorage.setItem(BRAND_KEY, JSON.stringify({ brandName, watermark, opacity }));
      setMessage('Brand preferences saved in this browser workspace.');
    } catch { setMessage('Unable to save browser preferences.'); }
  };

  const nav = [
    { id: 'overview', label: 'Creative Dashboard', icon: Clapperboard },
    { id: 'editor', label: 'Video Editor', icon: Film },
    { id: 'projects', label: 'Project Manager', icon: FolderOpen },
    { id: 'media', label: 'Media Library', icon: FileImage },
    { id: 'brand', label: 'Brand Studio', icon: BadgeCheck },
  ] as const;
  const activeProject = projects.find(p => p.id === activeProjectId) || {
    id: activeProjectId,
    name: 'Quick School Video',
    category: 'School Event',
    status: 'Draft',
    updatedAt: new Date().toISOString(),
  };
  const shownProjects = projects.filter(p => (p.name + ' ' + p.category + ' ' + p.status).toLowerCase().includes(search.toLowerCase()));
  const shownAssets = assets.filter(a => a.name.toLowerCase().includes(search.toLowerCase()));

  return (
    <div className="mx-auto w-full max-w-[1600px] space-y-6 pb-12">
      <section className="relative overflow-hidden rounded-[28px] border border-slate-800 bg-[#101827] px-6 py-7 text-white shadow-xl md:px-9 md:py-9">
        <div className="pointer-events-none absolute -right-20 -top-28 h-80 w-80 rounded-full bg-fuchsia-500/20 blur-3xl" />
        <div className="pointer-events-none absolute bottom-[-100px] right-[25%] h-64 w-64 rounded-full bg-indigo-500/20 blur-3xl" />
        <div className="relative flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div className="max-w-3xl space-y-3">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.2em] text-violet-200"><Sparkles className="h-3.5 w-3.5" /> SGPC Ledger Creative Suite</div>
            <h1 className="text-3xl font-black tracking-tight md:text-5xl">Content Editor Studio</h1>
            <p className="max-w-2xl text-sm leading-6 text-slate-300 md:text-base">One workspace for school videos, photographs, branded media and creative production. The foundation is available now; advanced editing and AI production tools are being prepared.</p>
            <div className="flex flex-wrap gap-2 pt-1"><span className="rounded-full bg-emerald-400/15 px-3 py-1.5 text-xs font-semibold text-emerald-200">Video Editor Beta Live</span><span className="rounded-full bg-sky-400/15 px-3 py-1.5 text-xs font-semibold text-sky-200">Direct Publish (No Approval Required)</span><span className="rounded-full bg-amber-300/15 px-3 py-1.5 text-xs font-semibold text-amber-100">AI Tools &amp; 4K Render Workers Planned</span></div>
          </div>
          <button onClick={() => setCreateOpen(true)} className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-white px-5 text-sm font-bold text-slate-950 shadow-lg transition hover:-translate-y-0.5 hover:bg-violet-50"><Plus className="h-4 w-4" /> New project</button>
        </div>
        <div className="relative mt-8 grid grid-cols-2 gap-3 md:grid-cols-4">
          {[
            { label: 'Projects', value: projects.length, icon: FolderOpen },
            { label: 'Media items', value: assets.length, icon: FileImage },
            { label: 'Brand presets', value: '1', icon: BadgeCheck },
            { label: 'Creative tools planned', value: plannedTools.length, icon: WandSparkles },
          ].map(stat => <div key={stat.label} className="rounded-2xl border border-white/10 bg-white/[0.06] p-4 backdrop-blur"><div className="flex items-center justify-between text-slate-300"><span className="text-xs">{stat.label}</span><stat.icon className="h-4 w-4" /></div><div className="mt-2 text-2xl font-black tracking-tight">{stat.value}</div></div>)}
        </div>
      </section>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <nav className="flex flex-wrap gap-2 rounded-2xl border bg-card p-1.5">
          {nav.map(item => <button key={item.id} onClick={() => { setView(item.id); setSearch(''); }} className={'inline-flex items-center gap-2 rounded-xl px-3 py-2.5 text-xs font-semibold transition md:px-4 ' + (view === item.id ? 'bg-slate-900 text-white shadow dark:bg-white dark:text-slate-900' : 'text-muted-foreground hover:bg-muted hover:text-foreground')}><item.icon className="h-4 w-4" /> {item.label}</button>)}
        </nav>
        {(view === 'projects' || view === 'media') && <div className="relative w-full lg:max-w-xs"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search workspace..." className="h-11 w-full rounded-xl border bg-card pl-9 pr-3 text-sm outline-none focus:ring-2 focus:ring-primary/30" /></div>}
      </div>

      {message && <div role="status" className="flex items-start justify-between gap-3 rounded-xl border border-emerald-500/20 bg-emerald-500/5 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-300"><span className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 shrink-0" />{message}</span><button onClick={() => setMessage('')} aria-label="Dismiss notice"><X className="h-4 w-4" /></button></div>}

      {view === 'overview' && <>
        <section className="grid gap-4 xl:grid-cols-[1.35fr_1fr]">
          <div className="rounded-2xl border bg-card p-5 md:p-6"><div className="flex items-center justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-[0.16em] text-muted-foreground">Start creating</p><h2 className="mt-1 text-xl font-bold">Your creative workspace</h2></div><div className="rounded-xl bg-violet-500/10 p-3 text-violet-600"><Clapperboard className="h-6 w-6" /></div></div><div className="mt-5 grid gap-3 sm:grid-cols-2"><button onClick={() => setCreateOpen(true)} className="rounded-2xl border border-dashed p-5 text-left transition hover:border-violet-400 hover:bg-violet-500/5"><Plus className="h-6 w-6 text-violet-600" /><p className="mt-3 font-bold">Create a project</p><p className="mt-1 text-xs leading-5 text-muted-foreground">Start a school event, admission or learning-media project.</p></button><button onClick={() => setView('media')} className="rounded-2xl border border-dashed p-5 text-left transition hover:border-sky-400 hover:bg-sky-500/5"><Upload className="h-6 w-6 text-sky-600" /><p className="mt-3 font-bold">Open media library</p><p className="mt-1 text-xs leading-5 text-muted-foreground">Organize selected photographs, videos and audio assets.</p></button></div></div>
          <div className="rounded-2xl border bg-card p-5 md:p-6"><div className="flex items-center gap-2"><BadgeCheck className="h-5 w-5 text-emerald-600" /><h2 className="font-bold">Brand identity</h2></div><p className="mt-2 text-sm text-muted-foreground">Set the default creative credit and watermark text for future editing workflows.</p><div className="mt-5 rounded-xl border bg-muted/40 p-4"><div className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Preview</div><div className="mt-4 flex aspect-video items-end justify-end rounded-lg bg-gradient-to-br from-slate-800 via-indigo-950 to-slate-950 p-3"><span className="rounded bg-black/35 px-2 py-1 text-[10px] font-semibold text-white" style={{ opacity: opacity / 100 }}>{watermark}</span></div><div className="mt-2 text-xs text-muted-foreground">{brandName}</div></div><button onClick={() => setView('brand')} className="mt-4 text-sm font-bold text-primary hover:underline">Configure Brand Studio →</button></div>
        </section>
        <section className="space-y-3"><div className="flex items-end justify-between"><div><p className="text-xs font-bold uppercase tracking-[0.16em] text-muted-foreground">Production roadmap</p><h2 className="text-xl font-bold">Creative tools</h2></div><span className="text-xs text-muted-foreground">{plannedTools.length} planned tools</span></div><div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">{plannedTools.map(tool => <div key={tool.title} className="rounded-2xl border bg-card p-4 transition hover:-translate-y-0.5 hover:shadow-md"><div className="flex items-start justify-between"><div className="rounded-xl bg-muted p-2.5"><tool.icon className="h-5 w-5" /></div><span className="rounded-full border border-amber-500/25 bg-amber-500/10 px-2 py-1 text-[9px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">Coming soon</span></div><p className="mt-4 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">{tool.group}</p><h3 className="mt-1 font-bold">{tool.title}</h3><p className="mt-1.5 text-xs leading-5 text-muted-foreground">{tool.description}</p></div>)}</div></section>
      </>}

      {view === 'editor' && (
        <VideoEditorWorkspace
          projectId={activeProject.id}
          projectName={activeProject.name}
          watermarkText={watermark}
          watermarkOpacity={opacity}
          onProjectSaved={({ id, updatedAt }) => {
            setProjects(curr => curr.map(p => (p.id === id ? { ...p, updatedAt } : p)));
          }}
        />
      )}

      {view === 'projects' && <section className="rounded-2xl border bg-card p-5 md:p-6"><div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center"><div><h2 className="text-xl font-bold">Project Manager</h2><p className="mt-1 text-sm text-muted-foreground">Organize creative work by campaign, event or department. Open any project directly in the Video Editor.</p></div><button onClick={() => setCreateOpen(true)} className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground"><Plus className="h-4 w-4" /> New project</button></div>{shownProjects.length ? <div className="mt-5 overflow-x-auto"><table className="w-full min-w-[680px] text-left text-sm"><thead><tr className="border-b text-xs text-muted-foreground"><th className="py-3 pr-3 font-semibold">Project</th><th className="py-3 pr-3 font-semibold">Category</th><th className="py-3 pr-3 font-semibold">Status</th><th className="py-3 pr-3 font-semibold">Last updated</th><th className="py-3 font-semibold text-right">Actions</th></tr></thead><tbody>{shownProjects.map(project => <tr key={project.id} className="border-b last:border-0"><td className="py-4 pr-3 font-semibold">{project.name}</td><td className="py-4 pr-3 text-muted-foreground">{project.category}</td><td className="py-4 pr-3"><span className="rounded-full bg-slate-500/10 px-2.5 py-1 text-xs">{project.status}</span></td><td className="py-4 pr-3 text-muted-foreground">{new Date(project.updatedAt).toLocaleDateString()}</td><td className="py-4 text-right"><div className="inline-flex items-center gap-1.5"><button type="button" onClick={() => { setActiveProjectId(project.id); setView('editor'); }} className="inline-flex h-8 items-center gap-1 rounded-lg bg-primary px-2.5 text-xs font-semibold text-primary-foreground"><Play className="h-3 w-3" /> Open</button><button type="button" onClick={() => { const copy: Project = { ...project, id: String(Date.now()), name: `${project.name} (Copy)`, updatedAt: new Date().toISOString() }; setProjects(curr => [copy, ...curr]); }} className="inline-flex h-8 w-8 items-center justify-center rounded-lg border hover:bg-muted" title="Duplicate"><Copy className="h-3.5 w-3.5" /></button><button type="button" onClick={() => setProjects(curr => curr.filter(p => p.id !== project.id))} className="inline-flex h-8 w-8 items-center justify-center rounded-lg border text-rose-600 hover:bg-rose-50" title="Delete"><Trash2 className="h-3.5 w-3.5" /></button></div></td></tr>)}</tbody></table></div> : <div className="mt-5 rounded-xl border border-dashed py-14 text-center"><FolderOpen className="mx-auto h-8 w-8 text-muted-foreground/50" /><p className="mt-3 font-semibold">No projects yet</p><p className="mt-1 text-sm text-muted-foreground">Create your first creative project to open it in the Video Editor.</p></div>}<p className="mt-4 text-xs text-muted-foreground">Projects and imported video/image/audio files save persistently in local browser IndexedDB storage (offline, zero cloud cost, survives page refresh). Server-side 4K FFmpeg workers and shared cloud storage are planned for a future phase.</p></section>}

      {view === 'media' && <section className="rounded-2xl border bg-card p-5 md:p-6"><div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center"><div><h2 className="text-xl font-bold">Media Library</h2><p className="mt-1 text-sm text-muted-foreground">Review media selected for your creative projects.</p></div><label className="inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground"><Upload className="h-4 w-4" /> Select media<input className="sr-only" type="file" multiple accept="image/*,video/*,audio/*" onChange={addMedia} /></label></div>{shownAssets.length ? <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{shownAssets.map(asset => <div key={asset.id} className="flex min-w-0 items-center gap-3 rounded-xl border p-3"><div className="rounded-lg bg-muted p-3">{asset.type.startsWith('video') ? <Video className="h-5 w-5" /> : asset.type.startsWith('audio') ? <Mic2 className="h-5 w-5" /> : <FileImage className="h-5 w-5" />}</div><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{asset.name}</p><p className="text-xs text-muted-foreground">{bytesLabel(asset.size)} · {asset.type}</p></div></div>)}</div> : <div className="mt-5 rounded-xl border border-dashed py-14 text-center"><HardDrive className="mx-auto h-8 w-8 text-muted-foreground/50" /><p className="mt-3 font-semibold">Your media library is empty</p><p className="mt-1 text-sm text-muted-foreground">Select image, video or audio files to add their details to this workspace.</p></div>}<p className="mt-4 text-xs text-muted-foreground">Files are validated and listed locally; this foundation does not upload or retain original file bytes in cloud storage yet.</p></section>}

      {view === 'brand' && <section className="grid gap-4 xl:grid-cols-2"><div className="rounded-2xl border bg-card p-5 md:p-6"><h2 className="text-xl font-bold">Brand Studio</h2><p className="mt-1 text-sm text-muted-foreground">Configure the default SGPC Ledger creative identity.</p><div className="mt-5 space-y-4"><label className="block space-y-1.5"><span className="text-sm font-semibold">Brand name</span><input value={brandName} onChange={e => setBrandName(e.target.value)} className="h-11 w-full rounded-xl border bg-background px-3 text-sm" /></label><label className="block space-y-1.5"><span className="text-sm font-semibold">Default watermark text</span><input value={watermark} onChange={e => setWatermark(e.target.value)} className="h-11 w-full rounded-xl border bg-background px-3 text-sm" /></label><label className="block space-y-2"><span className="flex justify-between text-sm font-semibold"><span>Watermark opacity</span><span>{opacity}%</span></span><input type="range" min="10" max="100" value={opacity} onChange={e => setOpacity(Number(e.target.value))} className="w-full accent-primary" /></label><button onClick={saveBrand} className="h-10 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground">Save brand preferences</button></div></div><div className="rounded-2xl border bg-card p-5 md:p-6"><h3 className="font-bold">Watermark preview</h3><p className="mt-1 text-sm text-muted-foreground">Preview only. The watermark is not yet burned into media files.</p><div className="mt-5 flex aspect-video items-end justify-end overflow-hidden rounded-2xl border bg-gradient-to-br from-slate-700 via-indigo-950 to-black p-4"><span className="rounded-md bg-black/35 px-3 py-2 text-xs font-bold text-white" style={{ opacity: opacity / 100 }}>{watermark || brandName}</span></div><div className="mt-4 flex items-center gap-2 text-xs text-muted-foreground"><BadgeCheck className="h-4 w-4 text-emerald-600" /> Official preset foundation · editing integration coming soon</div></div></section>}

      {createOpen && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="create-project-title"><form onSubmit={createProject} className="w-full max-w-md rounded-2xl border bg-card p-6 shadow-2xl"><div className="flex items-center justify-between"><h2 id="create-project-title" className="text-lg font-bold">Create creative project</h2><button type="button" onClick={() => setCreateOpen(false)} aria-label="Close"><X className="h-5 w-5" /></button></div><label className="mt-5 block space-y-1.5"><span className="text-sm font-semibold">Project name</span><input autoFocus required maxLength={100} value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Annual Function 2027" className="h-11 w-full rounded-xl border bg-background px-3 text-sm" /></label><label className="mt-4 block space-y-1.5"><span className="text-sm font-semibold">Project category</span><select value={category} onChange={e => setCategory(e.target.value)} className="h-11 w-full rounded-xl border bg-background px-3 text-sm"><option>School Event</option><option>Admissions Campaign</option><option>Classroom Activity</option><option>Sports</option><option>Educational Video</option><option>Website Media</option><option>Social Media</option><option>Other</option></select></label><div className="mt-6 flex justify-end gap-2"><button type="button" onClick={() => setCreateOpen(false)} className="h-10 rounded-xl border px-4 text-sm font-semibold">Cancel</button><button type="submit" className="h-10 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground">Create draft</button></div></form></div>}
    </div>
  );
}
