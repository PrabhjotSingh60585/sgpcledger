'use client';

import * as React from 'react';
import {
  AudioLines, BadgeCheck, Clapperboard, FileImage, Film, FolderOpen, ImagePlus,
  Layers3, Plus, Search, Sparkles, Upload, Video, WandSparkles, X, CheckCircle2,
  HardDrive, Palette, Mic2, BookOpenText, Trash2, Copy, Play, CloudUpload, AlertTriangle,
} from 'lucide-react';
import { VideoEditorWorkspace } from '@/components/content-editor/video-editor-workspace';
import { useData } from '@/context/data-context';
import {
  deleteMediaBlob,
  deleteMediaBlobsByKeys,
  getLocalStorageEstimate,
  getMediaBlob,
  getProjectStorageKey,
  listMediaBlobs,
  saveMediaBlob,
  type StoredMediaSummary,
} from '@/lib/video-editor-idb';

type Project = { id: string; name: string; category: string; status: string; updatedAt: string };
const PROJECTS_KEY = 'sgpc_content_editor_projects_v1';
const BRAND_KEY = 'sgpc_content_editor_brand_v1';

const plannedTools = [
  { title: 'AI Video Studio', description: 'Text-to-video, image animation, scene generation and smart montage (requires provider billing).', icon: WandSparkles, group: 'ROADMAP · AI' },
  { title: 'AI Image Studio', description: 'Generate and enhance school creatives, illustrations and banners (requires provider billing).', icon: ImagePlus, group: 'ROADMAP · AI' },
  { title: 'Advanced Audio Studio', description: 'Noise reduction, background music ducking and automatic subtitle timing.', icon: AudioLines, group: 'ROADMAP · AUDIO' },
  { title: 'Script & Storyboard', description: 'Create scripts, shot lists, scene plans and production storyboards.', icon: BookOpenText, group: 'ROADMAP · PLANNING' },
  { title: 'Graphics & Posters', description: 'Design admission creatives, event posters, thumbnails and social graphics.', icon: Palette, group: 'ROADMAP · DESIGN' },
  { title: 'Keyframe Animation', description: 'Position, scale, opacity keyframes and logo motion presets.', icon: Layers3, group: 'ROADMAP · MOTION' },
];

function readLocal<T,>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function bytesLabel(bytes: number) {
  if (bytes < 1024) return String(bytes) + ' B';
  if (bytes < 1048576) return (bytes / 1024).toFixed(1) + ' KB';
  if (bytes < 1073741824) return (bytes / 1048576).toFixed(1) + ' MB';
  return (bytes / 1073741824).toFixed(2) + ' GB';
}

function collectReferencedMediaKeys(excludeProjectId?: string): Set<string> {
  const keys = new Set<string>();
  const projects = readLocal<Project[]>(PROJECTS_KEY, []);
  for (const p of projects) {
    if (excludeProjectId && p.id === excludeProjectId) continue;
    const raw = readLocal<{ clips?: Array<{ mediaKey?: string }> }>(getProjectStorageKey(p.id), {});
    for (const c of raw.clips || []) {
      if (c.mediaKey) keys.add(c.mediaKey);
    }
  }
  return keys;
}

export default function ContentEditorStudioPage() {
  const { currentUser } = useData();
  const [view, setView] = React.useState<'overview' | 'editor' | 'projects' | 'media' | 'brand'>('overview');
  const [activeProjectId, setActiveProjectId] = React.useState<string>('default-project');
  const [projects, setProjects] = React.useState<Project[]>([]);
  const [assets, setAssets] = React.useState<StoredMediaSummary[]>([]);
  const [storageInfo, setStorageInfo] = React.useState<{ usageBytes: number; quotaBytes: number }>({
    usageBytes: 0,
    quotaBytes: 0,
  });
  const [search, setSearch] = React.useState('');
  const [createOpen, setCreateOpen] = React.useState(false);
  const [name, setName] = React.useState('');
  const [category, setCategory] = React.useState('School Event');
  const [brandName, setBrandName] = React.useState('SGPC Ledger');
  const [watermark, setWatermark] = React.useState('Powered by SGPC Ledger');
  const [opacity, setOpacity] = React.useState(72);
  const [message, setMessage] = React.useState('');
  const [errorMsg, setErrorMsg] = React.useState('');
  const [uploadingKey, setUploadingKey] = React.useState<string | null>(null);
  const [cloudUrls, setCloudUrls] = React.useState<Record<string, string>>({});
  const [pendingLibraryAssetKey, setPendingLibraryAssetKey] = React.useState<string | null>(null);

  const refreshMediaLibrary = React.useCallback(async () => {
    try {
      const [list, est] = await Promise.all([listMediaBlobs(), getLocalStorageEstimate()]);
      setAssets(list);
      setStorageInfo(est);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to read IndexedDB media library.');
    }
  }, []);

  React.useEffect(() => {
    setProjects(readLocal<Project[]>(PROJECTS_KEY, []));
    const brand = readLocal<{ brandName?: string; watermark?: string; opacity?: number }>(BRAND_KEY, {});
    if (brand.brandName) setBrandName(brand.brandName);
    if (brand.watermark) setWatermark(brand.watermark);
    if (typeof brand.opacity === 'number') setOpacity(brand.opacity);
    void refreshMediaLibrary();
  }, [refreshMediaLibrary]);

  React.useEffect(() => {
    try {
      localStorage.setItem(PROJECTS_KEY, JSON.stringify(projects));
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? `Unable to save projects list: ${err.message}`
          : 'Unable to save projects list in browser storage.'
      );
    }
  }, [projects]);

  const createProject = (event: React.FormEvent) => {
    event.preventDefault();
    if (!name.trim()) return;
    const project: Project = {
      id: typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
      name: name.trim(),
      category,
      status: 'Draft',
      updatedAt: new Date().toISOString(),
    };
    setProjects((current) => [project, ...current]);
    setActiveProjectId(project.id);
    setName('');
    setCreateOpen(false);
    setView('editor');
    setErrorMsg('');
    setMessage('Project created and opened in Video Editor Studio.');
  };

  const duplicateProject = (project: Project) => {
    const newId = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : String(Date.now());
    const now = new Date().toISOString();
    const copy: Project = { ...project, id: newId, name: `${project.name} (Copy)`, updatedAt: now };
    try {
      const existingTimeline = localStorage.getItem(getProjectStorageKey(project.id));
      if (existingTimeline) {
        const parsed = JSON.parse(existingTimeline);
        localStorage.setItem(
          getProjectStorageKey(newId),
          JSON.stringify({ ...parsed, id: newId, name: copy.name, updatedAt: now })
        );
      }
      setProjects((curr) => [copy, ...curr]);
      setErrorMsg('');
      setMessage(`Duplicated "${project.name}" with its timeline.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? `Duplicate failed: ${err.message}` : 'Failed to duplicate project.');
    }
  };

  const deleteProjectSafely = async (project: Project) => {
    try {
      const raw = readLocal<{ clips?: Array<{ mediaKey?: string }> }>(getProjectStorageKey(project.id), {});
      const projectMediaKeys = (raw.clips || []).map((c) => c.mediaKey).filter(Boolean) as string[];
      const stillReferenced = collectReferencedMediaKeys(project.id);
      const orphanedKeys = projectMediaKeys.filter((k) => !stillReferenced.has(k));

      localStorage.removeItem(getProjectStorageKey(project.id));
      if (orphanedKeys.length > 0) {
        await deleteMediaBlobsByKeys(orphanedKeys);
      }

      setProjects((curr) => curr.filter((p) => p.id !== project.id));
      if (activeProjectId === project.id) {
        setActiveProjectId('default-project');
      }
      await refreshMediaLibrary();
      setErrorMsg('');
      setMessage(
        `Deleted "${project.name}"${orphanedKeys.length ? ` and cleaned up ${orphanedKeys.length} unused media file(s)` : ''}.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? `Delete failed: ${err.message}` : 'Failed to delete project safely.');
    }
  };

  const addMedia = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(event.target.files || []);
    const valid = selected.filter((file) => /^(image|video|audio)\//.test(file.type));
    const rejected = selected.length - valid.length;
    event.target.value = '';

    if (valid.length === 0) {
      setErrorMsg(rejected ? `${rejected} unsupported file(s) skipped. Select image, video, or audio files.` : '');
      return;
    }

    setErrorMsg('');
    let saved = 0;
    const failures: string[] = [];

    for (const file of valid) {
      const key = `lib-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}-${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
      try {
        await saveMediaBlob(key, file, file.name);
        saved += 1;
      } catch (err) {
        failures.push(`${file.name}: ${err instanceof Error ? err.message : 'failed'}`);
      }
    }

    await refreshMediaLibrary();
    if (saved > 0) {
      setMessage(
        `Saved ${saved} media file(s) to local IndexedDB storage.${rejected ? ` ${rejected} unsupported file(s) skipped.` : ''}`
      );
    }
    if (failures.length > 0) {
      setErrorMsg(`Failed to store ${failures.length} file(s): ${failures[0]}`);
    }
  };

  const removeMedia = async (asset: StoredMediaSummary) => {
    const refs = collectReferencedMediaKeys();
    if (refs.has(asset.key)) {
      setErrorMsg(`Cannot delete "${asset.name}" because it is still referenced by a project timeline.`);
      return;
    }
    try {
      await deleteMediaBlob(asset.key);
      await refreshMediaLibrary();
      setErrorMsg('');
      setMessage(`Deleted "${asset.name}" from local IndexedDB storage.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to delete media file.');
    }
  };

  const uploadMediaToSupabase = async (asset: StoredMediaSummary) => {
    if (!currentUser) {
      setErrorMsg('Sign in to upload media to Supabase Website Storage.');
      return;
    }
    setUploadingKey(asset.key);
    setErrorMsg('');
    try {
      const entry = await getMediaBlob(asset.key);
      if (!entry?.blob) {
        throw new Error('Local media blob is missing. Re-import the file first.');
      }
      const token = await currentUser.getIdToken();
      const form = new FormData();
      form.append('file', new File([entry.blob], entry.name, { type: entry.type }));
      form.append('folder', entry.type.startsWith('video/') ? 'videos' : 'gallery');

      let res = await fetch('/api/website-cms/media-upload', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: form,
      });
      if (res.status === 401) {
        const freshToken = await currentUser.getIdToken(true);
        res = await fetch('/api/website-cms/media-upload', {
          method: 'POST',
          headers: { Authorization: `Bearer ${freshToken}` },
          body: form,
        });
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success || !data?.publicUrl) {
        throw new Error(data?.error || `HTTP ${res.status}`);
      }
      setCloudUrls((prev) => ({ ...prev, [asset.key]: data.publicUrl }));
      setMessage(`Uploaded "${asset.name}" to Supabase Storage (website-media).`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? `Cloud upload failed: ${err.message}` : 'Cloud upload failed.'
      );
    } finally {
      setUploadingKey(null);
    }
  };

  const saveBrand = () => {
    try {
      localStorage.setItem(BRAND_KEY, JSON.stringify({ brandName, watermark, opacity }));
      setErrorMsg('');
      setMessage('Brand watermark saved — it will render automatically on Video Editor previews and exported WebM files.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save browser preferences.');
    }
  };

  const nav = [
    { id: 'overview', label: 'Creative Dashboard', icon: Clapperboard },
    { id: 'editor', label: 'Video Editor', icon: Film },
    { id: 'projects', label: 'Project Manager', icon: FolderOpen },
    { id: 'media', label: 'Media Library', icon: FileImage },
    { id: 'brand', label: 'Brand Studio', icon: BadgeCheck },
  ] as const;

  const activeProject = projects.find((p) => p.id === activeProjectId) || {
    id: activeProjectId,
    name: 'Quick School Video',
    category: 'School Event',
    status: 'Draft',
    updatedAt: new Date().toISOString(),
  };

  const shownProjects = projects.filter((p) =>
    (p.name + ' ' + p.category + ' ' + p.status).toLowerCase().includes(search.toLowerCase())
  );
  const shownAssets = assets.filter((a) => a.name.toLowerCase().includes(search.toLowerCase()));

  return (
    <div className="mx-auto w-full max-w-[1600px] space-y-6 pb-12">
      <section className="relative overflow-hidden rounded-[28px] border border-slate-800 bg-[#101827] px-6 py-7 text-white shadow-xl md:px-9 md:py-9">
        <div className="pointer-events-none absolute -right-20 -top-28 h-80 w-80 rounded-full bg-fuchsia-500/20 blur-3xl" />
        <div className="pointer-events-none absolute bottom-[-100px] right-[25%] h-64 w-64 rounded-full bg-indigo-500/20 blur-3xl" />
        <div className="relative flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div className="max-w-3xl space-y-3">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.2em] text-violet-200">
              <Sparkles className="h-3.5 w-3.5" /> SGPC Ledger Creative Suite
            </div>
            <h1 className="text-3xl font-black tracking-tight md:text-5xl">Content Editor Studio</h1>
            <p className="max-w-2xl text-sm leading-6 text-slate-300 md:text-base">
              Connected offline-first school media production suite with real IndexedDB persistence, genuine manual save, Canvas/WebM watermark rendering, and direct Supabase Website Storage upload.
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <span className="rounded-full bg-emerald-400/15 px-3 py-1.5 text-xs font-semibold text-emerald-200">Video Editor Active</span>
              <span className="rounded-full bg-sky-400/15 px-3 py-1.5 text-xs font-semibold text-sky-200">Direct Publish · Supabase Storage</span>
              <span className="rounded-full bg-amber-300/15 px-3 py-1.5 text-xs font-semibold text-amber-100">AI Tools on Roadmap</span>
            </div>
          </div>
          <button
            onClick={() => setCreateOpen(true)}
            className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-white px-5 text-sm font-bold text-slate-950 shadow-lg transition hover:-translate-y-0.5 hover:bg-violet-50"
          >
            <Plus className="h-4 w-4" /> New project
          </button>
        </div>
        <div className="relative mt-8 grid grid-cols-2 gap-3 md:grid-cols-4">
          {[
            { label: 'Projects', value: projects.length, icon: FolderOpen },
            { label: 'IndexedDB media', value: assets.length, icon: FileImage },
            {
              label: 'Local storage used',
              value: storageInfo.quotaBytes > 0
                ? `${bytesLabel(storageInfo.usageBytes)} / ${bytesLabel(storageInfo.quotaBytes)}`
                : bytesLabel(storageInfo.usageBytes),
              icon: HardDrive,
            },
            { label: 'Cloud uploaded', value: Object.keys(cloudUrls).length, icon: CloudUpload },
          ].map((stat) => (
            <div key={stat.label} className="rounded-2xl border border-white/10 bg-white/[0.06] p-4 backdrop-blur">
              <div className="flex items-center justify-between text-slate-300">
                <span className="text-xs">{stat.label}</span>
                <stat.icon className="h-4 w-4" />
              </div>
              <div className="mt-2 text-2xl font-black tracking-tight">{stat.value}</div>
            </div>
          ))}
        </div>
      </section>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <nav className="flex flex-wrap gap-2 rounded-2xl border bg-card p-1.5">
          {nav.map((item) => (
            <button
              key={item.id}
              onClick={() => { setView(item.id); setSearch(''); }}
              className={'inline-flex items-center gap-2 rounded-xl px-3 py-2.5 text-xs font-semibold transition md:px-4 ' + (view === item.id ? 'bg-slate-900 text-white shadow dark:bg-white dark:text-slate-900' : 'text-muted-foreground hover:bg-muted hover:text-foreground')}
            >
              <item.icon className="h-4 w-4" /> {item.label}
            </button>
          ))}
        </nav>
        {(view === 'projects' || view === 'media') && (
          <div className="relative w-full lg:max-w-xs">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search workspace..."
              className="h-11 w-full rounded-xl border bg-card pl-9 pr-3 text-sm outline-none focus:ring-2 focus:ring-primary/30"
            />
          </div>
        )}
      </div>

      {errorMsg && (
        <div role="alert" className="flex items-start justify-between gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">
          <span className="flex items-center gap-2"><AlertTriangle className="h-4 w-4 shrink-0" />{errorMsg}</span>
          <button onClick={() => setErrorMsg('')} aria-label="Dismiss error"><X className="h-4 w-4" /></button>
        </div>
      )}

      {message && (
        <div role="status" className="flex items-start justify-between gap-3 rounded-xl border border-emerald-500/20 bg-emerald-500/5 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-300">
          <span className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 shrink-0" />{message}</span>
          <button onClick={() => setMessage('')} aria-label="Dismiss notice"><X className="h-4 w-4" /></button>
        </div>
      )}

      {view === 'overview' && (
        <>
          <section className="grid gap-4 xl:grid-cols-[1.35fr_1fr]">
            <div className="rounded-2xl border bg-card p-5 md:p-6">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.16em] text-muted-foreground">Start creating</p>
                  <h2 className="mt-1 text-xl font-bold">Your creative workspace</h2>
                </div>
                <div className="rounded-xl bg-violet-500/10 p-3 text-violet-600"><Clapperboard className="h-6 w-6" /></div>
              </div>
              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                <button onClick={() => setCreateOpen(true)} className="rounded-2xl border border-dashed p-5 text-left transition hover:border-violet-400 hover:bg-violet-500/5">
                  <Plus className="h-6 w-6 text-violet-600" />
                  <p className="mt-3 font-bold">Create a project</p>
                  <p className="mt-1 text-xs leading-5 text-muted-foreground">Start a school event, admission or learning-media project.</p>
                </button>
                <button onClick={() => setView('media')} className="rounded-2xl border border-dashed p-5 text-left transition hover:border-sky-400 hover:bg-sky-500/5">
                  <Upload className="h-6 w-6 text-sky-600" />
                  <p className="mt-3 font-bold">Open media library</p>
                  <p className="mt-1 text-xs leading-5 text-muted-foreground">Store media in IndexedDB or upload directly to Supabase Storage.</p>
                </button>
              </div>
            </div>
            <div className="rounded-2xl border bg-card p-5 md:p-6">
              <div className="flex items-center gap-2"><BadgeCheck className="h-5 w-5 text-emerald-600" /><h2 className="font-bold">Brand identity</h2></div>
              <p className="mt-2 text-sm text-muted-foreground">Active watermark rendered directly onto Video Editor previews and exported WebM files.</p>
              <div className="mt-5 rounded-xl border bg-muted/40 p-4">
                <div className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Preview</div>
                <div className="mt-4 flex aspect-video items-end justify-end rounded-lg bg-gradient-to-br from-slate-800 via-indigo-950 to-slate-950 p-3">
                  <span className="rounded bg-black/35 px-2 py-1 text-[10px] font-semibold text-white" style={{ opacity: opacity / 100 }}>{watermark}</span>
                </div>
                <div className="mt-2 text-xs text-muted-foreground">{brandName}</div>
              </div>
              <button onClick={() => setView('brand')} className="mt-4 text-sm font-bold text-primary hover:underline">Configure Brand Studio →</button>
            </div>
          </section>
          <section className="space-y-3">
            <div className="flex items-end justify-between">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-muted-foreground">Future roadmap (not yet active)</p>
                <h2 className="text-xl font-bold">Planned creative tools</h2>
              </div>
              <span className="text-xs text-muted-foreground">{plannedTools.length} roadmap items</span>
            </div>
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {plannedTools.map((tool) => (
                <div key={tool.title} className="rounded-2xl border bg-card p-4">
                  <div className="flex items-start justify-between">
                    <div className="rounded-xl bg-muted p-2.5"><tool.icon className="h-5 w-5" /></div>
                    <span className="rounded-full border border-amber-500/25 bg-amber-500/10 px-2 py-1 text-[9px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">Planned</span>
                  </div>
                  <p className="mt-4 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">{tool.group}</p>
                  <h3 className="mt-1 font-bold">{tool.title}</h3>
                  <p className="mt-1.5 text-xs leading-5 text-muted-foreground">{tool.description}</p>
                </div>
              ))}
            </div>
          </section>
        </>
      )}

      {view === 'editor' && (
        <VideoEditorWorkspace
          projectId={activeProject.id}
          projectName={activeProject.name}
          watermarkText={watermark}
          watermarkOpacity={opacity}
          pendingLibraryAssetKey={pendingLibraryAssetKey}
          onPendingAssetConsumed={() => setPendingLibraryAssetKey(null)}
          onProjectSaved={({ id, updatedAt }) => {
            setProjects((curr) => curr.map((p) => (p.id === id ? { ...p, updatedAt } : p)));
          }}
        />
      )}

      {view === 'projects' && (
        <section className="rounded-2xl border bg-card p-5 md:p-6">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-xl font-bold">Project Manager</h2>
              <p className="mt-1 text-sm text-muted-foreground">Duplicate copies the full timeline; Delete safely removes orphaned local media blobs.</p>
            </div>
            <button onClick={() => setCreateOpen(true)} className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground">
              <Plus className="h-4 w-4" /> New project
            </button>
          </div>
          {shownProjects.length ? (
            <div className="mt-5 overflow-x-auto">
              <table className="w-full min-w-[680px] text-left text-sm">
                <thead>
                  <tr className="border-b text-xs text-muted-foreground">
                    <th className="py-3 pr-3 font-semibold">Project</th>
                    <th className="py-3 pr-3 font-semibold">Category</th>
                    <th className="py-3 pr-3 font-semibold">Status</th>
                    <th className="py-3 pr-3 font-semibold">Last updated</th>
                    <th className="py-3 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {shownProjects.map((project) => (
                    <tr key={project.id} className="border-b last:border-0">
                      <td className="py-4 pr-3 font-semibold">{project.name}</td>
                      <td className="py-4 pr-3 text-muted-foreground">{project.category}</td>
                      <td className="py-4 pr-3"><span className="rounded-full bg-slate-500/10 px-2.5 py-1 text-xs">{project.status}</span></td>
                      <td className="py-4 pr-3 text-muted-foreground">{new Date(project.updatedAt).toLocaleString()}</td>
                      <td className="py-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button type="button" onClick={() => { setActiveProjectId(project.id); setView('editor'); }} className="inline-flex h-8 items-center gap-1 rounded-lg bg-primary px-2.5 text-xs font-semibold text-primary-foreground">
                            <Play className="h-3 w-3" /> Open
                          </button>
                          <button type="button" onClick={() => duplicateProject(project)} className="inline-flex h-8 w-8 items-center justify-center rounded-lg border hover:bg-muted" title="Duplicate project & timeline">
                            <Copy className="h-3.5 w-3.5" />
                          </button>
                          <button type="button" onClick={() => void deleteProjectSafely(project)} className="inline-flex h-8 w-8 items-center justify-center rounded-lg border text-rose-600 hover:bg-rose-50" title="Delete project & orphaned media">
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="mt-5 rounded-xl border border-dashed py-14 text-center">
              <FolderOpen className="mx-auto h-8 w-8 text-muted-foreground/50" />
              <p className="mt-3 font-semibold">No projects yet</p>
              <p className="mt-1 text-sm text-muted-foreground">Create your first creative project to open it in the Video Editor.</p>
            </div>
          )}
        </section>
      )}

      {view === 'media' && (
        <section className="rounded-2xl border bg-card p-5 md:p-6">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-xl font-bold">Media Library (IndexedDB + Supabase Cloud)</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Real browser-persisted media blobs. Upload any item directly to Supabase Storage (<code>website-media</code>) for CMS publishing.
              </p>
            </div>
            <label className="inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground">
              <Upload className="h-4 w-4" /> Add media to library
              <input className="sr-only" type="file" multiple accept="image/*,video/*,audio/*" onChange={addMedia} />
            </label>
          </div>
          {shownAssets.length ? (
            <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {shownAssets.map((asset) => {
                const cloudUrl = cloudUrls[asset.key];
                const isUploading = uploadingKey === asset.key;
                return (
                  <div key={asset.key} className="flex flex-col gap-2.5 rounded-xl border p-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="rounded-lg bg-muted p-3">
                        {asset.type.startsWith('video') ? <Video className="h-5 w-5" /> : asset.type.startsWith('audio') ? <Mic2 className="h-5 w-5" /> : <FileImage className="h-5 w-5" />}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold">{asset.name}</p>
                        <p className="text-xs text-muted-foreground">{bytesLabel(asset.size)} · {asset.type}</p>
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2 border-t pt-2">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setPendingLibraryAssetKey(asset.key);
                            setView('editor');
                          }}
                          className="inline-flex h-7 items-center gap-1 rounded-lg bg-primary/10 px-2 text-xs font-semibold text-primary hover:bg-primary/20"
                          title="Add this asset directly to the active Video Editor timeline"
                        >
                          <Plus className="h-3 w-3" /> Use in Editor
                        </button>
                        {cloudUrl ? (
                          <a href={cloudUrl} target="_blank" rel="noreferrer" className="text-xs font-semibold text-emerald-600 hover:underline">
                            View →
                          </a>
                        ) : (
                          <button
                            type="button"
                            disabled={isUploading}
                            onClick={() => void uploadMediaToSupabase(asset)}
                            className="inline-flex h-7 items-center gap-1.5 rounded-lg border px-2 text-xs font-semibold hover:bg-muted disabled:opacity-50"
                          >
                            <CloudUpload className="h-3.5 w-3.5" /> {isUploading ? 'Uploading…' : 'Cloud'}
                          </button>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => void removeMedia(asset)}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-lg border text-rose-600 hover:bg-rose-50"
                        title="Delete from local IndexedDB"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="mt-5 rounded-xl border border-dashed py-14 text-center">
              <HardDrive className="mx-auto h-8 w-8 text-muted-foreground/50" />
              <p className="mt-3 font-semibold">Your IndexedDB media library is empty</p>
              <p className="mt-1 text-sm text-muted-foreground">Add images, videos, or audio files to persist them offline and upload to Supabase.</p>
            </div>
          )}
        </section>
      )}

      {view === 'brand' && (
        <section className="grid gap-4 xl:grid-cols-2">
          <div className="rounded-2xl border bg-card p-5 md:p-6">
            <h2 className="text-xl font-bold">Brand Studio</h2>
            <p className="mt-1 text-sm text-muted-foreground">Configure the default watermark burned into Video Editor previews and WebM exports.</p>
            <div className="mt-5 space-y-4">
              <label className="block space-y-1.5"><span className="text-sm font-semibold">Brand name</span><input value={brandName} onChange={(e) => setBrandName(e.target.value)} className="h-11 w-full rounded-xl border bg-background px-3 text-sm" /></label>
              <label className="block space-y-1.5"><span className="text-sm font-semibold">Default watermark text</span><input value={watermark} onChange={(e) => setWatermark(e.target.value)} className="h-11 w-full rounded-xl border bg-background px-3 text-sm" /></label>
              <label className="block space-y-2"><span className="flex justify-between text-sm font-semibold"><span>Watermark opacity</span><span>{opacity}%</span></span><input type="range" min="10" max="100" value={opacity} onChange={(e) => setOpacity(Number(e.target.value))} className="w-full accent-primary" /></label>
              <button onClick={saveBrand} className="h-10 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground">Save brand preferences</button>
            </div>
          </div>
          <div className="rounded-2xl border bg-card p-5 md:p-6">
            <h3 className="font-bold">Watermark preview</h3>
            <p className="mt-1 text-sm text-muted-foreground">Rendered live onto the Video Editor Canvas preview and exported WebM file.</p>
            <div className="mt-5 flex aspect-video items-end justify-end overflow-hidden rounded-2xl border bg-gradient-to-br from-slate-700 via-indigo-950 to-black p-4">
              <span className="rounded-md bg-black/35 px-3 py-2 text-xs font-bold text-white" style={{ opacity: opacity / 100 }}>{watermark || brandName}</span>
            </div>
            <div className="mt-4 flex items-center gap-2 text-xs text-muted-foreground">
              <BadgeCheck className="h-4 w-4 text-emerald-600" /> Active in Video Editor Canvas &amp; WebM Export
            </div>
          </div>
        </section>
      )}

      {createOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="create-project-title">
          <form onSubmit={createProject} className="w-full max-w-md rounded-2xl border bg-card p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 id="create-project-title" className="text-lg font-bold">Create creative project</h2>
              <button type="button" onClick={() => setCreateOpen(false)} aria-label="Close"><X className="h-5 w-5" /></button>
            </div>
            <label className="mt-5 block space-y-1.5">
              <span className="text-sm font-semibold">Project name</span>
              <input autoFocus required maxLength={100} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Annual Function 2027" className="h-11 w-full rounded-xl border bg-background px-3 text-sm" />
            </label>
            <label className="mt-4 block space-y-1.5">
              <span className="text-sm font-semibold">Project category</span>
              <select value={category} onChange={(e) => setCategory(e.target.value)} className="h-11 w-full rounded-xl border bg-background px-3 text-sm">
                <option>School Event</option><option>Admissions Campaign</option><option>Classroom Activity</option><option>Sports</option><option>Educational Video</option><option>Website Media</option><option>Social Media</option><option>Other</option>
              </select>
            </label>
            <div className="mt-6 flex justify-end gap-2">
              <button type="button" onClick={() => setCreateOpen(false)} className="h-10 rounded-xl border px-4 text-sm font-semibold">Cancel</button>
              <button type="submit" className="h-10 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground">Create draft</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
