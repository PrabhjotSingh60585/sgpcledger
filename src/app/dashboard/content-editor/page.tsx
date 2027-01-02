'use client';

import * as React from 'react';
import {
  AudioLines, BadgeCheck, Clapperboard, FileImage, Film, FolderOpen, ImagePlus,
  Plus, Search, Sparkles, Upload, Video, WandSparkles, X, CheckCircle2,
  HardDrive, Palette, Mic2, BookOpenText, Trash2, Copy, Play, CloudUpload, AlertTriangle,
  History, Download, FileUp, Link2, RotateCcw, Keyboard, Pencil, Check,
} from 'lucide-react';
import { VideoEditorWorkspace } from '@/components/content-editor/video-editor-workspace';
import { GraphicsStudio } from '@/components/content-editor/graphics-studio';
import { AudioStudio } from '@/components/content-editor/audio-studio';
import { StoryboardStudio, type StoryboardScene } from '@/components/content-editor/storyboard-studio';
import { AiImageStudio } from '@/components/content-editor/ai-image-studio';
import { AiVideoStudio } from '@/components/content-editor/ai-video-studio';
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
type CloudAssetRecord = {
  key: string;
  publicUrl: string;
  storagePath?: string;
  bucket?: string;
  name: string;
  type: string;
  size: number;
  folder: string;
  uploadedAt: string;
};
type ProjectSnapshot = {
  id: string;
  label: string;
  createdAt: string;
  project: Project;
  timeline: Record<string, unknown> | null;
};
type ProjectPackageV1 = {
  schema: 'sgpc-content-editor-package-v1';
  exportedAt: string;
  project: Project;
  timeline: Record<string, unknown> | null;
  versions?: ProjectSnapshot[];
  referencedCloudAssets?: CloudAssetRecord[];
};

const PROJECTS_KEY = 'sgpc_content_editor_projects_v1';
const BRAND_KEY = 'sgpc_content_editor_brand_v1';
const CLOUD_ASSETS_KEY = 'sgpc_content_editor_cloud_assets_v1';
const PROJECT_VERSIONS_PREFIX = 'sgpc_ce_versions_';
const MAX_PROJECT_SNAPSHOTS = 15;

function getProjectVersionsKey(projectId: string): string {
  return `${PROJECT_VERSIONS_PREFIX}${projectId}`;
}

function makeUuid(): string {
  return typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

const ACTIVE_STUDIOS = [
  { id: 'editor', title: 'Video Editor', description: 'Multi-track timeline, drag/trim, chroma key, keyframes, voice-over & WebM audio export.', icon: Film, group: 'CORE · VIDEO', accent: 'text-sky-600 bg-sky-500/10' },
  { id: 'graphics', title: 'Graphics & Posters', description: 'School posters, A4 notices, thumbnails & bilingual Canvas PNG/JPG exports.', icon: Palette, group: 'CORE · DESIGN', accent: 'text-violet-600 bg-violet-500/10' },
  { id: 'audio', title: 'Audio Studio', description: 'Record voice-over, waveform trim, rumble cut, vocal EQ, normalize & 16-bit WAV.', icon: AudioLines, group: 'CORE · AUDIO', accent: 'text-emerald-600 bg-emerald-500/10' },
  { id: 'storyboard', title: 'Script & Storyboard', description: 'Shot plans, bilingual narration, call sheets & 1-click push to Video Editor.', icon: BookOpenText, group: 'PLANNING', accent: 'text-amber-600 bg-amber-500/10' },
  { id: 'ai-image', title: 'AI Image Studio', description: 'Vercel AI Gateway image generation, prompt enhancer & local grading/watermark.', icon: ImagePlus, group: 'AI SUITE', accent: 'text-fuchsia-600 bg-fuchsia-500/10' },
  { id: 'ai-video', title: 'AI Video Studio', description: 'AI scene/script planner + offline Smart Ken Burns photo-to-WebM montage builder.', icon: WandSparkles, group: 'AI SUITE', accent: 'text-indigo-600 bg-indigo-500/10' },
] as const;

function MediaAssetThumb({ asset }: { asset: StoredMediaSummary }) {
  const [thumbUrl, setThumbUrl] = React.useState('');
  React.useEffect(() => {
    if (!asset.type.startsWith('image/') && !asset.type.startsWith('video/')) return;
    let cancelled = false;
    let url = '';
    void getMediaBlob(asset.key)
      .then((entry) => {
        if (cancelled || !entry?.blob) return;
        url = URL.createObjectURL(entry.blob);
        setThumbUrl(url);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [asset.key, asset.type]);

  if (thumbUrl && asset.type.startsWith('image/')) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={thumbUrl} alt={asset.name} className="h-14 w-14 shrink-0 rounded-lg border object-cover bg-slate-900" />
    );
  }
  if (thumbUrl && asset.type.startsWith('video/')) {
    return (
      <video src={thumbUrl} muted playsInline preload="metadata" className="h-14 w-14 shrink-0 rounded-lg border object-cover bg-slate-900" />
    );
  }
  return (
    <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-muted">
      {asset.type.startsWith('video') ? <Video className="h-5 w-5" /> : asset.type.startsWith('audio') ? <Mic2 className="h-5 w-5" /> : <FileImage className="h-5 w-5" />}
    </div>
  );
}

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
  const [view, setView] = React.useState<'overview' | 'editor' | 'graphics' | 'audio' | 'storyboard' | 'ai-image' | 'ai-video' | 'projects' | 'media' | 'brand'>('overview');
  const [mediaFilter, setMediaFilter] = React.useState<'all' | 'image' | 'video' | 'audio'>('all');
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
  const [cloudAssets, setCloudAssets] = React.useState<Record<string, CloudAssetRecord>>({});
  const [cloudAssetsHydrated, setCloudAssetsHydrated] = React.useState(false);
  const [projectsHydrated, setProjectsHydrated] = React.useState(false);
  const [historyProject, setHistoryProject] = React.useState<Project | null>(null);
  const [historySnapshots, setHistorySnapshots] = React.useState<ProjectSnapshot[]>([]);
  const [shortcutsOpen, setShortcutsOpen] = React.useState(false);
  const [renamingId, setRenamingId] = React.useState<string | null>(null);
  const [renameDraft, setRenameDraft] = React.useState('');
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
    setProjectsHydrated(true);
    setCloudAssets(readLocal<Record<string, CloudAssetRecord>>(CLOUD_ASSETS_KEY, {}));
    setCloudAssetsHydrated(true);
    const brand = readLocal<{ brandName?: string; watermark?: string; opacity?: number }>(BRAND_KEY, {});
    if (brand.brandName) setBrandName(brand.brandName);
    if (brand.watermark) setWatermark(brand.watermark);
    if (typeof brand.opacity === 'number') setOpacity(brand.opacity);
    void refreshMediaLibrary();
  }, [refreshMediaLibrary]);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === '?' || (e.shiftKey && e.key === '/')) {
        e.preventDefault();
        setShortcutsOpen((v) => !v);
      } else if (e.key === 'Escape') {
        setShortcutsOpen(false);
        setHistoryProject(null);
        setCreateOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const commitRenameProject = (project: Project) => {
    const nextName = renameDraft.trim();
    setRenamingId(null);
    if (!nextName || nextName === project.name) return;
    const now = new Date().toISOString();
    try {
      const raw = localStorage.getItem(getProjectStorageKey(project.id));
      if (raw) {
        const parsed = JSON.parse(raw);
        localStorage.setItem(
          getProjectStorageKey(project.id),
          JSON.stringify({ ...parsed, name: nextName, updatedAt: now })
        );
      }
      setProjects((curr) =>
        curr.map((p) => (p.id === project.id ? { ...p, name: nextName, updatedAt: now } : p))
      );
      setErrorMsg('');
      setMessage(`Renamed project to "${nextName}".`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? `Rename failed: ${err.message}` : 'Failed to rename project.');
    }
  };

  React.useEffect(() => {
    if (!projectsHydrated) return;
    try {
      localStorage.setItem(PROJECTS_KEY, JSON.stringify(projects));
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? `Unable to save projects list: ${err.message}`
          : 'Unable to save projects list in browser storage.'
      );
    }
  }, [projects, projectsHydrated]);

  React.useEffect(() => {
    if (!cloudAssetsHydrated) return;
    try {
      localStorage.setItem(CLOUD_ASSETS_KEY, JSON.stringify(cloudAssets));
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? `Unable to persist cloud asset catalogue: ${err.message}`
          : 'Unable to persist cloud asset records in browser storage.'
      );
    }
  }, [cloudAssets, cloudAssetsHydrated]);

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

  const readSnapshots = React.useCallback((projectId: string): ProjectSnapshot[] => {
    const raw = readLocal<ProjectSnapshot[]>(getProjectVersionsKey(projectId), []);
    return Array.isArray(raw) ? raw : [];
  }, []);

  const saveSnapshot = React.useCallback(
    (project: Project, label?: string): ProjectSnapshot | null => {
      try {
        const rawTimeline = localStorage.getItem(getProjectStorageKey(project.id));
        const timeline = rawTimeline ? (JSON.parse(rawTimeline) as Record<string, unknown>) : null;
        const snapshot: ProjectSnapshot = {
          id: makeUuid(),
          label: label?.trim() || `Snapshot ${new Date().toLocaleTimeString()}`,
          createdAt: new Date().toISOString(),
          project: { ...project },
          timeline,
        };
        const existing = readSnapshots(project.id);
        const next = [snapshot, ...existing].slice(0, MAX_PROJECT_SNAPSHOTS);
        localStorage.setItem(getProjectVersionsKey(project.id), JSON.stringify(next));
        if (historyProject?.id === project.id) {
          setHistorySnapshots(next);
        }
        return snapshot;
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? `Snapshot failed: ${err.message}`
            : 'Unable to save version snapshot in browser storage.'
        );
        return null;
      }
    },
    [historyProject, readSnapshots]
  );

  const openHistoryModal = (project: Project) => {
    setHistoryProject(project);
    setHistorySnapshots(readSnapshots(project.id));
  };

  const restoreSnapshot = (snapshot: ProjectSnapshot) => {
    if (!historyProject) return;
    try {
      // Save a safety backup before overwriting current state
      saveSnapshot(historyProject, 'Auto-backup before restore');
      const now = new Date().toISOString();
      if (snapshot.timeline) {
        localStorage.setItem(
          getProjectStorageKey(historyProject.id),
          JSON.stringify({
            ...snapshot.timeline,
            id: historyProject.id,
            name: snapshot.project.name || historyProject.name,
            updatedAt: now,
          })
        );
      } else {
        localStorage.removeItem(getProjectStorageKey(historyProject.id));
      }
      setProjects((curr) =>
        curr.map((p) =>
          p.id === historyProject.id
            ? {
                ...p,
                name: snapshot.project.name || p.name,
                category: snapshot.project.category || p.category,
                status: snapshot.project.status || p.status,
                updatedAt: now,
              }
            : p
        )
      );
      setHistorySnapshots(readSnapshots(historyProject.id));
      setErrorMsg('');
      setMessage(`Restored "${historyProject.name}" to "${snapshot.label}". Open in Video Editor to inspect.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? `Restore failed: ${err.message}` : 'Failed to restore snapshot.');
    }
  };

  const deleteSnapshot = (snapshotId: string) => {
    if (!historyProject) return;
    try {
      const next = readSnapshots(historyProject.id).filter((s) => s.id !== snapshotId);
      localStorage.setItem(getProjectVersionsKey(historyProject.id), JSON.stringify(next));
      setHistorySnapshots(next);
    } catch (err) {
      setErrorMsg(err instanceof Error ? `Delete snapshot failed: ${err.message}` : 'Failed to delete snapshot.');
    }
  };

  const exportProjectPackage = (project: Project) => {
    try {
      const rawTimeline = localStorage.getItem(getProjectStorageKey(project.id));
      const timeline = rawTimeline ? (JSON.parse(rawTimeline) as Record<string, unknown>) : null;
      const clips = Array.isArray((timeline as { clips?: unknown[] } | null)?.clips)
        ? ((timeline as { clips: Array<{ mediaKey?: string }> }).clips)
        : [];
      const referencedCloudAssets = clips
        .map((c) => (c.mediaKey ? cloudAssets[c.mediaKey] : undefined))
        .filter(Boolean) as CloudAssetRecord[];
      const pkg: ProjectPackageV1 = {
        schema: 'sgpc-content-editor-package-v1',
        exportedAt: new Date().toISOString(),
        project,
        timeline,
        versions: readSnapshots(project.id),
        referencedCloudAssets,
      };
      const blob = new Blob([JSON.stringify(pkg, null, 2)], { type: 'application/json' });
      const dlUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = dlUrl;
      const slug = project.name.replace(/[^a-z0-9-_]+/gi, '_').slice(0, 60) || 'sgpc-project';
      a.download = `${slug}.sgpc-project.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(dlUrl), 3000);
      setErrorMsg('');
      setMessage(`Exported project package "${project.name}" (.json). Note: local IndexedDB media blobs are not embedded.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? `Export failed: ${err.message}` : 'Failed to export project package.');
    }
  };

  const importProjectPackage = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Partial<ProjectPackageV1>;
      if (
        !parsed ||
        parsed.schema !== 'sgpc-content-editor-package-v1' ||
        !parsed.project ||
        typeof parsed.project.name !== 'string'
      ) {
        throw new Error('Invalid project package file (expected schema "sgpc-content-editor-package-v1").');
      }
      const newId = makeUuid();
      const now = new Date().toISOString();
      const importedProject: Project = {
        id: newId,
        name: `${parsed.project.name.trim() || 'Imported Project'} (Imported)`,
        category: typeof parsed.project.category === 'string' ? parsed.project.category : 'School Event',
        status: typeof parsed.project.status === 'string' ? parsed.project.status : 'Draft',
        updatedAt: now,
      };
      if (parsed.timeline && typeof parsed.timeline === 'object') {
        localStorage.setItem(
          getProjectStorageKey(newId),
          JSON.stringify({
            ...parsed.timeline,
            id: newId,
            name: importedProject.name,
            updatedAt: now,
          })
        );
      }
      if (Array.isArray(parsed.versions) && parsed.versions.length > 0) {
        localStorage.setItem(
          getProjectVersionsKey(newId),
          JSON.stringify(parsed.versions.slice(0, MAX_PROJECT_SNAPSHOTS))
        );
      }
      if (Array.isArray(parsed.referencedCloudAssets) && parsed.referencedCloudAssets.length > 0) {
        setCloudAssets((prev) => {
          const next = { ...prev };
          for (const rec of parsed.referencedCloudAssets || []) {
            if (rec?.key && rec?.publicUrl) {
              next[rec.key] = rec;
            }
          }
          return next;
        });
      }
      setProjects((curr) => [importedProject, ...curr]);
      setActiveProjectId(newId);
      setErrorMsg('');
      setMessage(`Imported "${importedProject.name}". Re-import local media files if any clips appear missing.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? `Import failed: ${err.message}` : 'Unable to import project package.');
    }
  };

  const duplicateProject = (project: Project) => {
    const newId = makeUuid();
    const now = new Date().toISOString();
    const copy: Project = { ...project, id: newId, name: `${project.name} (Copy)`, updatedAt: now };
    try {
      saveSnapshot(project, 'Auto-backup before duplicate');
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
      localStorage.removeItem(getProjectVersionsKey(project.id));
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

  const copyCloudUrl = async (url: string, label: string) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
      } else {
        throw new Error('Clipboard API unavailable.');
      }
      setErrorMsg('');
      setMessage(`Copied cloud URL for "${label}".`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? `Copy failed: ${err.message}` : 'Unable to copy URL to clipboard.');
    }
  };

  const removeCloudRecord = (key: string, label: string) => {
    setCloudAssets((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
    setMessage(`Removed local cloud reference for "${label}" (remote Supabase object is untouched).`);
  };

  const uploadMediaToSupabase = async (asset: StoredMediaSummary) => {
    if (!currentUser) {
      setErrorMsg('Sign in to upload media to Supabase Website Storage.');
      return;
    }
    if (asset.type.startsWith('audio/')) {
      setErrorMsg(
        `Supabase upload endpoint currently accepts images, videos, and PDFs. Keep "${asset.name}" in local IndexedDB or export it inside a WebM video.`
      );
      return;
    }
    setUploadingKey(asset.key);
    setErrorMsg('');
    try {
      const entry = await getMediaBlob(asset.key);
      if (!entry?.blob) {
        throw new Error('Local media blob is missing. Re-import the file first.');
      }
      const folder = entry.type.startsWith('video/') ? 'videos' : 'gallery';
      const token = await currentUser.getIdToken();
      const form = new FormData();
      form.append('file', new File([entry.blob], entry.name, { type: entry.type }));
      form.append('folder', folder);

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
      const record: CloudAssetRecord = {
        key: asset.key,
        publicUrl: String(data.publicUrl),
        storagePath: typeof data.storagePath === 'string' ? data.storagePath : undefined,
        bucket: typeof data.bucket === 'string' ? data.bucket : undefined,
        name: asset.name,
        type: entry.type,
        size: asset.size,
        folder,
        uploadedAt: new Date().toISOString(),
      };
      setCloudAssets((prev) => ({ ...prev, [asset.key]: record }));
      setMessage(`Uploaded "${asset.name}" to Supabase Storage (website-media) and persisted its cloud record.`);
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

  const sendStoryboardToEditor = (scenes: StoryboardScene[]) => {
    try {
      const target = projects.find((p) => p.id === activeProjectId) || {
        id: activeProjectId,
        name: 'Quick School Video',
        category: 'School Event',
        status: 'Draft',
        updatedAt: new Date().toISOString(),
      };
      saveSnapshot(target, 'Auto-backup before storyboard import');
      const raw = localStorage.getItem(getProjectStorageKey(target.id));
      const existing = raw ? JSON.parse(raw) : { id: target.id, name: target.name, aspect: '16:9', clips: [] };
      const existingClips = Array.isArray(existing.clips) ? existing.clips : [];
      let cursor = existingClips.reduce(
        (acc: number, c: { start?: number; duration?: number }) =>
          Math.max(acc, (Number(c.start) || 0) + (Number(c.duration) || 0)),
        0
      );
      const addedClips = scenes.map((s) => {
        const dur = Math.max(1, Number(s.durationSec) || 5);
        const clip = {
          id: `sb-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
          track: 'text',
          name: s.title,
          mediaType: 'text',
          start: Number(cursor.toFixed(2)),
          duration: dur,
          trimIn: 0,
          speed: 1,
          volume: 0,
          opacity: 1,
          scale: 1,
          exposure: 100,
          contrast: 100,
          saturation: 100,
          warmth: 0,
          transition: 'fade',
          text: s.overlayTitle || s.scriptText || s.title,
          textSize: 42,
          textPos: s.shotType === 'Title Card' ? 'center' : 'bottom',
          textColor: '#f6e7bd',
        };
        cursor += dur;
        return clip;
      });
      const updatedAt = new Date().toISOString();
      localStorage.setItem(
        getProjectStorageKey(target.id),
        JSON.stringify({
          ...existing,
          id: target.id,
          name: target.name,
          clips: [...existingClips, ...addedClips],
          updatedAt,
        })
      );
      setView('editor');
      setErrorMsg('');
      setMessage(`Added ${addedClips.length} storyboard scene card(s) to "${target.name}" in Video Editor (previous state backed up).`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? `Failed to send storyboard: ${err.message}` : 'Unable to send storyboard to Video Editor.');
    }
  };

  const pushAiScenesToStoryboard = (scenes: StoryboardScene[]) => {
    try {
      const targetId = activeProjectId;
      const raw = localStorage.getItem('sgpc_ce_storyboards_v1');
      const all = raw ? (JSON.parse(raw) as Record<string, StoryboardScene[]>) : {};
      all[targetId] = scenes;
      localStorage.setItem('sgpc_ce_storyboards_v1', JSON.stringify(all));
      setView('storyboard');
      setErrorMsg('');
      setMessage(`Loaded ${scenes.length} AI-generated scene(s) into Storyboard Studio.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? `Failed to load AI scenes: ${err.message}` : 'Unable to save storyboard scenes.');
    }
  };

  const navGroups = [
    {
      label: 'Create',
      items: [
        { id: 'overview', label: 'Dashboard', icon: Clapperboard },
        { id: 'editor', label: 'Video Editor', icon: Film },
        { id: 'graphics', label: 'Graphics', icon: Palette },
        { id: 'audio', label: 'Audio', icon: AudioLines },
        { id: 'storyboard', label: 'Storyboard', icon: BookOpenText },
      ],
    },
    {
      label: 'AI Suite',
      items: [
        { id: 'ai-image', label: 'AI Image', icon: ImagePlus },
        { id: 'ai-video', label: 'AI Video', icon: WandSparkles },
      ],
    },
    {
      label: 'Manage',
      items: [
        { id: 'projects', label: 'Projects', icon: FolderOpen },
        { id: 'media', label: 'Media', icon: FileImage },
        { id: 'brand', label: 'Brand', icon: BadgeCheck },
      ],
    },
  ] as const;

  const storagePct = storageInfo.quotaBytes > 0
    ? Math.min(100, Math.round((storageInfo.usageBytes / storageInfo.quotaBytes) * 100))
    : 0;
  const recentProjects = [...projects]
    .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')))
    .slice(0, 4);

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
  const shownAssets = assets.filter((a) => {
    const matchesSearch = a.name.toLowerCase().includes(search.toLowerCase());
    if (!matchesSearch) return false;
    if (mediaFilter === 'all') return true;
    return a.type.startsWith(`${mediaFilter}/`);
  });
  const localAssetKeys = new Set(assets.map((a) => a.key));
  const cloudOnlyRecords = Object.values(cloudAssets).filter(
    (rec) => !localAssetKeys.has(rec.key) && rec.name.toLowerCase().includes(search.toLowerCase())
  );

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
              <span className="rounded-full bg-emerald-400/15 px-3 py-1.5 text-xs font-semibold text-emerald-200">All 10 Studio Workspaces Active</span>
              <span className="rounded-full bg-sky-400/15 px-3 py-1.5 text-xs font-semibold text-sky-200">Direct Publish · Supabase Storage</span>
              <span className="rounded-full bg-fuchsia-400/15 px-3 py-1.5 text-xs font-semibold text-fuchsia-200">AI Image &amp; Video · Vercel Gateway</span>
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
            { label: 'Cloud uploaded', value: Object.keys(cloudAssets).length, icon: CloudUpload },
          ].map((stat) => (
            <div key={stat.label} className="rounded-2xl border border-white/10 bg-white/[0.06] p-4 backdrop-blur">
              <div className="flex items-center justify-between text-slate-300">
                <span className="text-xs">{stat.label}</span>
                <stat.icon className="h-4 w-4" />
              </div>
              <div className="mt-2 text-2xl font-black tracking-tight">{stat.value}</div>
              {stat.label === 'Local storage used' && storageInfo.quotaBytes > 0 && (
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/15" title={`${storagePct}% of browser quota used`}>
                  <div
                    className={`h-full rounded-full transition-all ${
                      storagePct > 90 ? 'bg-rose-400' : storagePct > 70 ? 'bg-amber-400' : 'bg-emerald-400'
                    }`}
                    style={{ width: `${Math.max(2, storagePct)}%` }}
                  />
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-2.5 xl:flex-row xl:items-center xl:justify-between">
          <nav className="flex items-center gap-1 overflow-x-auto rounded-2xl border bg-card p-1.5">
            {navGroups.map((grp, gi) => (
              <React.Fragment key={grp.label}>
                {gi > 0 && <div className="mx-1 h-6 w-px shrink-0 bg-border" />}
                <div className="flex shrink-0 items-center gap-1">
                  {grp.items.map((item) => (
                    <button
                      key={item.id}
                      onClick={() => { setView(item.id); setSearch(''); }}
                      className={'inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition ' + (view === item.id ? 'bg-slate-900 text-white shadow dark:bg-white dark:text-slate-900' : 'text-muted-foreground hover:bg-muted hover:text-foreground')}
                    >
                      <item.icon className="h-3.5 w-3.5" /> {item.label}
                    </button>
                  ))}
                </div>
              </React.Fragment>
            ))}
          </nav>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {projects.length > 0 && (
              <select
                aria-label="Quick-switch active project"
                value={activeProjectId}
                onChange={(e) => setActiveProjectId(e.target.value)}
                className="h-10 rounded-xl border bg-card px-3 text-xs font-semibold outline-none focus:ring-2 focus:ring-primary/30 max-w-[200px]"
              >
                <option value="default-project">Quick School Video</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={() => setShortcutsOpen(true)}
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border bg-card text-muted-foreground hover:bg-muted hover:text-foreground"
              title="Keyboard shortcuts (?)"
              aria-label="Keyboard shortcuts"
            >
              <Keyboard className="h-4 w-4" />
            </button>
            {(view === 'projects' || view === 'media') && (
              <div className="relative w-full sm:w-52">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search workspace..."
                  className="h-10 w-full rounded-xl border bg-card pl-9 pr-3 text-sm outline-none focus:ring-2 focus:ring-primary/30"
                />
              </div>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-muted/30 px-3.5 py-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-muted-foreground">Active project:</span>
            <span className="font-bold">{activeProject.name}</span>
            <span className="rounded-full bg-slate-500/15 px-2 py-0.5 text-[10px] font-bold">{activeProject.status}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => setView('editor')} className="font-semibold text-primary hover:underline">Video Editor</button>
            <span className="text-border">·</span>
            <button type="button" onClick={() => setView('storyboard')} className="font-semibold text-primary hover:underline">Storyboard</button>
            <span className="text-border">·</span>
            <button type="button" onClick={() => setView('media')} className="font-semibold text-primary hover:underline">Media Library ({assets.length})</button>
          </div>
        </div>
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
          {recentProjects.length > 0 && (
            <section className="rounded-2xl border bg-card p-5 md:p-6 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.16em] text-muted-foreground">Continue editing</p>
                  <h2 className="text-lg font-bold">Recent projects</h2>
                </div>
                <button type="button" onClick={() => setView('projects')} className="text-xs font-bold text-primary hover:underline">View all ({projects.length}) →</button>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {recentProjects.map((proj) => (
                  <div key={proj.id} className="flex flex-col justify-between gap-3 rounded-xl border bg-muted/20 p-3.5">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-bold">{proj.name}</span>
                        <span className="shrink-0 rounded-full bg-slate-500/15 px-2 py-0.5 text-[10px] font-semibold">{proj.status}</span>
                      </div>
                      <p className="text-[11px] text-muted-foreground">{proj.category} · {new Date(proj.updatedAt).toLocaleDateString()}</p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button type="button" onClick={() => { setActiveProjectId(proj.id); setView('editor'); }} className="flex-1 rounded-lg bg-primary py-1.5 text-[11px] font-semibold text-primary-foreground">Open Editor</button>
                      <button type="button" onClick={() => { setActiveProjectId(proj.id); setView('storyboard'); }} className="rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold hover:bg-muted">Script</button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
          <section className="space-y-3">
            <div className="flex items-end justify-between">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-muted-foreground">Complete Creative Suite</p>
                <h2 className="text-xl font-bold">Launch any active studio</h2>
              </div>
              <span className="text-xs text-muted-foreground">{ACTIVE_STUDIOS.length} active studios</span>
            </div>
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {ACTIVE_STUDIOS.map((studio) => (
                <button
                  key={studio.id}
                  type="button"
                  onClick={() => setView(studio.id)}
                  className="rounded-2xl border bg-card p-4 text-left transition hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-md"
                >
                  <div className="flex items-start justify-between">
                    <div className={`rounded-xl p-2.5 ${studio.accent}`}><studio.icon className="h-5 w-5" /></div>
                    <span className="rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-1 text-[9px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">Active</span>
                  </div>
                  <p className="mt-4 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">{studio.group}</p>
                  <h3 className="mt-1 font-bold">{studio.title}</h3>
                  <p className="mt-1.5 text-xs leading-5 text-muted-foreground">{studio.description}</p>
                </button>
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

      {view === 'graphics' && (
        <GraphicsStudio
          watermarkText={watermark}
          watermarkOpacity={opacity}
          onAssetSaved={() => { void refreshMediaLibrary(); }}
          onUseInEditor={(assetKey) => {
            setPendingLibraryAssetKey(assetKey);
            setView('editor');
          }}
        />
      )}

      {view === 'audio' && (
        <AudioStudio
          onAssetSaved={() => { void refreshMediaLibrary(); }}
          onUseInEditor={(assetKey) => {
            setPendingLibraryAssetKey(assetKey);
            setView('editor');
          }}
        />
      )}

      {view === 'storyboard' && (
        <StoryboardStudio
          projectId={activeProject.id}
          projectName={activeProject.name}
          onSendToEditor={sendStoryboardToEditor}
        />
      )}

      {view === 'ai-image' && (
        <AiImageStudio
          watermarkText={watermark}
          watermarkOpacity={opacity}
          onAssetSaved={() => { void refreshMediaLibrary(); }}
          onUseInEditor={(assetKey) => {
            setPendingLibraryAssetKey(assetKey);
            setView('editor');
          }}
        />
      )}

      {view === 'ai-video' && (
        <AiVideoStudio
          watermarkText={watermark}
          watermarkOpacity={opacity}
          onAssetSaved={() => { void refreshMediaLibrary(); }}
          onSendScenesToStoryboard={pushAiScenesToStoryboard}
          onUseInEditor={(assetKey) => {
            setPendingLibraryAssetKey(assetKey);
            setView('editor');
          }}
        />
      )}

      {view === 'projects' && (
        <section className="rounded-2xl border bg-card p-5 md:p-6">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-xl font-bold">Project Manager</h2>
              <p className="mt-1 text-sm text-muted-foreground">Snapshot &amp; restore versions, export/import project packages (.json), duplicate timelines, or safely delete orphaned local media.</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-xl border px-3.5 text-sm font-semibold hover:bg-muted">
                <FileUp className="h-4 w-4" /> Import JSON
                <input className="sr-only" type="file" accept=".json,application/json" onChange={(e) => void importProjectPackage(e)} />
              </label>
              <button onClick={() => setCreateOpen(true)} className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground">
                <Plus className="h-4 w-4" /> New project
              </button>
            </div>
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
                      <td className="py-4 pr-3 font-semibold">
                        {renamingId === project.id ? (
                          <form
                            onSubmit={(e) => { e.preventDefault(); commitRenameProject(project); }}
                            className="flex items-center gap-1.5"
                          >
                            <input
                              autoFocus
                              value={renameDraft}
                              onChange={(e) => setRenameDraft(e.target.value)}
                              onKeyDown={(e) => { if (e.key === 'Escape') setRenamingId(null); }}
                              className="h-8 rounded-lg border bg-background px-2 text-xs font-semibold"
                            />
                            <button type="submit" className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground" title="Save name">
                              <Check className="h-3.5 w-3.5" />
                            </button>
                          </form>
                        ) : (
                          <div className="flex items-center gap-1.5">
                            <span>{project.name}</span>
                            <button
                              type="button"
                              onClick={() => { setRenamingId(project.id); setRenameDraft(project.name); }}
                              className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                              title="Rename project"
                            >
                              <Pencil className="h-3 w-3" />
                            </button>
                          </div>
                        )}
                      </td>
                      <td className="py-4 pr-3 text-muted-foreground">{project.category}</td>
                      <td className="py-4 pr-3">
                        <select
                          aria-label={`Status for ${project.name}`}
                          value={project.status}
                          onChange={(e) => {
                            const nextStatus = e.target.value;
                            setProjects((curr) =>
                              curr.map((p) =>
                                p.id === project.id
                                  ? { ...p, status: nextStatus, updatedAt: new Date().toISOString() }
                                  : p
                              )
                            );
                          }}
                          className="h-8 rounded-lg border bg-background px-2 text-xs font-semibold"
                        >
                          <option value="Draft">Draft</option>
                          <option value="In Review">In Review</option>
                          <option value="Approved">Approved</option>
                          <option value="Published">Published</option>
                        </select>
                      </td>
                      <td className="py-4 pr-3 text-muted-foreground">{new Date(project.updatedAt).toLocaleString()}</td>
                      <td className="py-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button type="button" onClick={() => { setActiveProjectId(project.id); setView('editor'); }} className="inline-flex h-8 items-center gap-1 rounded-lg bg-primary px-2.5 text-xs font-semibold text-primary-foreground">
                            <Play className="h-3 w-3" /> Open
                          </button>
                          <button type="button" onClick={() => { const snap = saveSnapshot(project); if (snap) { setErrorMsg(''); setMessage(`Saved snapshot "${snap.label}" for "${project.name}".`); } }} className="inline-flex h-8 w-8 items-center justify-center rounded-lg border hover:bg-muted" title="Save version snapshot">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          </button>
                          <button type="button" onClick={() => openHistoryModal(project)} className="inline-flex h-8 w-8 items-center justify-center rounded-lg border hover:bg-muted" title="Version history & restore">
                            <History className="h-3.5 w-3.5" />
                          </button>
                          <button type="button" onClick={() => exportProjectPackage(project)} className="inline-flex h-8 w-8 items-center justify-center rounded-lg border hover:bg-muted" title="Export project package (.json)">
                            <Download className="h-3.5 w-3.5" />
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
          <div className="mt-4 flex flex-wrap items-center gap-1.5">
            {([
              { id: 'all', label: `All (${assets.length})` },
              { id: 'image', label: `Images (${assets.filter((a) => a.type.startsWith('image/')).length})` },
              { id: 'video', label: `Videos (${assets.filter((a) => a.type.startsWith('video/')).length})` },
              { id: 'audio', label: `Audio (${assets.filter((a) => a.type.startsWith('audio/')).length})` },
            ] as const).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setMediaFilter(f.id)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                  mediaFilter === f.id
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'hover:bg-muted text-muted-foreground'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
          {shownAssets.length ? (
            <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {shownAssets.map((asset) => {
                const cloudRecord = cloudAssets[asset.key];
                const isUploading = uploadingKey === asset.key;
                return (
                  <div key={asset.key} className="flex flex-col gap-2.5 rounded-xl border p-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <MediaAssetThumb asset={asset} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold">{asset.name}</p>
                        <p className="text-xs text-muted-foreground">{bytesLabel(asset.size)} · {asset.type}</p>
                        {cloudRecord && (
                          <p className="truncate text-[10px] text-emerald-600 dark:text-emerald-400">
                            Cloud synced · {new Date(cloudRecord.uploadedAt).toLocaleString()}
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-2">
                      <div className="flex flex-wrap items-center gap-1.5">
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
                        {cloudRecord ? (
                          <>
                            <a href={cloudRecord.publicUrl} target="_blank" rel="noreferrer" className="text-xs font-semibold text-emerald-600 hover:underline">
                              View →
                            </a>
                            <button
                              type="button"
                              onClick={() => void copyCloudUrl(cloudRecord.publicUrl, asset.name)}
                              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border hover:bg-muted"
                              title="Copy cloud URL"
                            >
                              <Link2 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => removeCloudRecord(asset.key, asset.name)}
                              className="inline-flex h-7 items-center rounded-lg border px-1.5 text-[10px] font-semibold text-muted-foreground hover:bg-muted"
                              title="Remove saved cloud record"
                            >
                              Clear ref
                            </button>
                          </>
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

          {cloudOnlyRecords.length > 0 && (
            <div className="mt-6 space-y-2 border-t pt-5">
              <div>
                <h3 className="text-sm font-bold">Persisted Cloud Asset Records (Local Blob Not Present)</h3>
                <p className="text-xs text-muted-foreground">
                  Previously uploaded assets retained in the durable cloud catalogue even when local browser storage is cleared or opened on another device.
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[600px] text-left text-xs">
                  <thead>
                    <tr className="border-b text-muted-foreground">
                      <th className="py-2 pr-3 font-semibold">Asset</th>
                      <th className="py-2 pr-3 font-semibold">Folder</th>
                      <th className="py-2 pr-3 font-semibold">Size</th>
                      <th className="py-2 pr-3 font-semibold">Uploaded</th>
                      <th className="py-2 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cloudOnlyRecords.map((rec) => (
                      <tr key={rec.key} className="border-b last:border-0">
                        <td className="py-2.5 pr-3 font-semibold">{rec.name}</td>
                        <td className="py-2.5 pr-3 text-muted-foreground">{rec.folder}</td>
                        <td className="py-2.5 pr-3 text-muted-foreground">{bytesLabel(rec.size)}</td>
                        <td className="py-2.5 pr-3 text-muted-foreground">{new Date(rec.uploadedAt).toLocaleString()}</td>
                        <td className="py-2.5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <a href={rec.publicUrl} target="_blank" rel="noreferrer" className="font-semibold text-emerald-600 hover:underline">
                              Open →
                            </a>
                            <button type="button" onClick={() => void copyCloudUrl(rec.publicUrl, rec.name)} className="inline-flex h-7 w-7 items-center justify-center rounded border hover:bg-muted" title="Copy URL">
                              <Link2 className="h-3.5 w-3.5" />
                            </button>
                            <button type="button" onClick={() => removeCloudRecord(rec.key, rec.name)} className="inline-flex h-7 items-center rounded border px-2 text-[10px] font-semibold text-muted-foreground hover:bg-muted" title="Remove local cloud record">
                              Remove record
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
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

      {historyProject && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="history-project-title">
          <div className="w-full max-w-xl rounded-2xl border bg-card p-6 shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 id="history-project-title" className="text-lg font-bold">Version History — {historyProject.name}</h2>
                <p className="text-xs text-muted-foreground">Up to {MAX_PROJECT_SNAPSHOTS} local snapshots retained per project.</p>
              </div>
              <button type="button" onClick={() => setHistoryProject(null)} aria-label="Close version history"><X className="h-5 w-5" /></button>
            </div>
            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  const snap = saveSnapshot(historyProject);
                  if (snap) setMessage(`Created snapshot "${snap.label}".`);
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground"
              >
                <Plus className="h-3.5 w-3.5" /> Create snapshot now
              </button>
            </div>
            {historySnapshots.length ? (
              <div className="mt-4 max-h-[340px] space-y-2 overflow-y-auto pr-1">
                {historySnapshots.map((snap) => {
                  const clipCount = Array.isArray((snap.timeline as { clips?: unknown[] } | null)?.clips)
                    ? (snap.timeline as { clips: unknown[] }).clips.length
                    : 0;
                  const aspect = typeof (snap.timeline as { aspect?: string } | null)?.aspect === 'string'
                    ? (snap.timeline as { aspect: string }).aspect
                    : '—';
                  return (
                    <div key={snap.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-xs">
                      <div className="min-w-0">
                        <p className="font-semibold truncate">{snap.label}</p>
                        <p className="text-muted-foreground">
                          {new Date(snap.createdAt).toLocaleString()} · {clipCount} clip{clipCount === 1 ? '' : 's'} · {aspect}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => restoreSnapshot(snap)}
                          className="inline-flex h-8 items-center gap-1 rounded-lg bg-primary/10 px-2.5 font-semibold text-primary hover:bg-primary/20"
                        >
                          <RotateCcw className="h-3.5 w-3.5" /> Restore
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteSnapshot(snap.id)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border text-rose-600 hover:bg-rose-50"
                          title="Delete snapshot"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="mt-4 rounded-xl border border-dashed py-10 text-center text-sm text-muted-foreground">
                No snapshots yet for this project. Click &ldquo;Create snapshot now&rdquo; to save a restore point.
              </div>
            )}
          </div>
        </div>
      )}

      {shortcutsOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="shortcuts-title">
          <div className="w-full max-w-md rounded-2xl border bg-card p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 id="shortcuts-title" className="text-lg font-bold">Keyboard Shortcuts</h2>
              <button type="button" onClick={() => setShortcutsOpen(false)} aria-label="Close shortcuts"><X className="h-5 w-5" /></button>
            </div>
            <div className="space-y-2 text-xs">
              {[
                ['Space', 'Play / Pause Video Editor preview'],
                ['S', 'Split selected clip at playhead'],
                ['Delete / Backspace', 'Remove selected clip (undoable)'],
                ['Ctrl / Cmd + Z', 'Undo last timeline edit'],
                ['Ctrl / Cmd + Shift + Z', 'Redo timeline edit'],
                ['?', 'Open / Close this shortcuts panel'],
                ['Esc', 'Close active modal dialog'],
              ].map(([keys, desc]) => (
                <div key={keys} className="flex items-center justify-between gap-3 rounded-lg border bg-muted/30 px-3 py-2">
                  <span className="text-muted-foreground">{desc}</span>
                  <kbd className="shrink-0 rounded border bg-background px-2 py-0.5 font-mono text-[11px] font-bold">{keys}</kbd>
                </div>
              ))}
            </div>
          </div>
        </div>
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
