'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { useFirestore } from '@/firebase/provider';
import { collection, doc, onSnapshot, query, setDoc, updateDoc, where } from 'firebase/firestore';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { useNextgenCapabilities } from '@/hooks/use-nextgen-capabilities';
import { CapabilityOffCard } from '@/components/nextgen/capability-off-card';
import {
  assessKnowledgeArticle,
  canViewKnowledgeArticle,
  nextKnowledgeVersion,
  retrieveKnowledgeArticles,
  summariseKnowledge,
  validateKnowledgeArticle,
  type KnowledgeArticle,
} from '@/lib/nextgen/knowledge-centre';
import { BookOpen, Loader2, Plus, Search, ShieldAlert } from 'lucide-react';

function todayIso(): string {
  return new Date().toISOString();
}


const BUCKET_CLASS: Record<string, string> = {
  Draft: 'border-slate-300 bg-slate-50 text-slate-700',
  Published: 'border-emerald-300 bg-emerald-50 text-emerald-900',
  Archived: 'border-amber-300 bg-amber-50 text-amber-900',
};

export function KnowledgeClient() {
  const { currentBranchId, currentUser, currentUserProfile } = useData();
  const db = useFirestore();
  const { toast } = useToast();
  const { flags, loading: capabilityLoading, error: capabilityError } = useNextgenCapabilities();

  const [articles, setArticles] = React.useState<KnowledgeArticle[]>([]);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [createOpen, setCreateOpen] = React.useState(false);
  const [active, setActive] = React.useState<KnowledgeArticle | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [errors, setErrors] = React.useState<string[]>([]);

  const [title, setTitle] = React.useState('');
  const [category, setCategory] = React.useState('Policy');
  const [body, setBody] = React.useState('');
  const [audience, setAudience] = React.useState('');
  const [tags, setTags] = React.useState('');
  const [status, setStatus] = React.useState<'Draft' | 'Published'>('Draft');

  const [searchText, setSearchText] = React.useState('');

  React.useEffect(() => {
    if (!db || !currentBranchId) {
      setArticles([]);
      return;
    }
    const articlesQuery = query(collection(db, 'knowledge_articles'), where('branchId', '==', currentBranchId));
    const unsubscribe = onSnapshot(
      articlesQuery,
      (snapshot) => {
        const list = snapshot.docs.map((entry) => ({ id: entry.id, ...(entry.data() as Omit<KnowledgeArticle, 'id'>) }));
        setArticles(list);
        setLoadError(null);
      },
      (error) => setLoadError(error.message)
    );
    return () => unsubscribe();
  }, [db, currentBranchId]);

  const summary = React.useMemo(() => summariseKnowledge(articles), [articles]);
  const viewerRoles = React.useMemo(() => [currentUserProfile?.role || 'branch'], [currentUserProfile]);
  const citations = React.useMemo(
    () => (searchText.trim() ? retrieveKnowledgeArticles(articles, searchText, viewerRoles, 8) : []),
    [articles, searchText, viewerRoles]
  );

  const resetForm = () => {
    setTitle('');
    setCategory('Policy');
    setBody('');
    setAudience('');
    setTags('');
    setStatus('Draft');
    setErrors([]);
  };

  const parseList = (value: string): string[] =>
    value
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);

  const createArticle = async () => {
    const payload: KnowledgeArticle = {
      title: title.trim(),
      category: category.trim() || 'General',
      body: body.trim(),
      audience: parseList(audience),
      tags: parseList(tags),
      status,
      publishedAt: status === 'Published' ? todayIso() : undefined,
    };
    const check = validateKnowledgeArticle(payload);
    if (!check.valid) {
      setErrors(check.errors);
      return;
    }
    if (!db || !currentBranchId) {
      setErrors(['No branch is selected, so the article cannot be saved.']);
      return;
    }
    const versioned = nextKnowledgeVersion(null, payload);
    setSaving(true);
    try {
      const id = doc(collection(db, 'knowledge_articles')).id;
      await setDoc(doc(db, 'knowledge_articles', id), {
        ...payload,
        id,
        branchId: currentBranchId,
        version: versioned.version,
        versionHash: versioned.versionHash,
        versionHistory: versioned.versionHistory,
        createdAt: todayIso(),
        createdBy: currentUser?.uid || '',
        createdByName: currentUserProfile?.displayName || '',
      });
      toast({ title: 'Article saved', description: `${payload.title} is now in the library.` });
      setCreateOpen(false);
      resetForm();
    } catch (error) {
      setErrors([error instanceof Error ? error.message : 'The article could not be saved.']);
    } finally {
      setSaving(false);
    }
  };

  const publishArticle = async (article: KnowledgeArticle) => {
    if (!db || !article.id) return;
    const draft: KnowledgeArticle = { ...article, status: 'Published', publishedAt: todayIso() };
    const versioned = nextKnowledgeVersion(article, draft);
    try {
      await updateDoc(doc(db, 'knowledge_articles', article.id), {
        status: 'Published',
        publishedAt: draft.publishedAt,
        version: versioned.version,
        versionHash: versioned.versionHash,
        versionHistory: versioned.versionHistory,
        updatedAt: todayIso(),
      });
      setActive({ ...article, ...draft, ...versioned });
      toast({ title: 'Article published', description: `${article.title} is now visible to its audience.` });
    } catch (error) {
      toast({ variant: 'destructive', title: 'Publish failed', description: error instanceof Error ? error.message : 'Try again.' });
    }
  };

  const archiveArticle = async (article: KnowledgeArticle) => {
    if (!db || !article.id) return;
    if (!window.confirm(`Archive ${article.title}? It stays in the library.`)) return;
    try {
      await updateDoc(doc(db, 'knowledge_articles', article.id), {
        status: 'Archived',
        updatedAt: todayIso(),
      });
      setActive({ ...article, status: 'Archived' });
      toast({ title: 'Article archived', description: 'The record stays in the library.' });
    } catch (error) {
      toast({ variant: 'destructive', title: 'Archive failed', description: error instanceof Error ? error.message : 'Try again.' });
    }
  };

  if (capabilityLoading || flags.know !== true) {
    return (
      <CapabilityOffCard
        title="Knowledge Centre"
        capabilityId="know"
        loading={capabilityLoading}
        error={capabilityError}
      />
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-black uppercase tracking-tight text-slate-900 dark:text-white">
            <BookOpen className="h-6 w-6 text-teal-700" /> Knowledge Centre
          </h1>
          <p className="mt-1 text-xs font-medium text-muted-foreground">
            Versioned policy library with audience control. Cited retrieval traces every answer to a source. Nothing here posts money.
          </p>
        </div>
        <Button size="sm" onClick={() => { resetForm(); setCreateOpen(true); }}>
          <Plus className="mr-1.5 h-4 w-4" /> New article
        </Button>
      </div>

      {loadError && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
          Knowledge articles could not be loaded: {loadError}
        </div>
      )}

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div className="rounded-xl border bg-white p-3">
          <div className="text-[10px] font-bold uppercase text-slate-500">Published</div>
          <div className="text-lg font-black text-slate-900">{summary.published}</div>
        </div>
        <div className="rounded-xl border bg-white p-3">
          <div className="text-[10px] font-bold uppercase text-slate-500">Drafts</div>
          <div className="text-lg font-black text-slate-900">{summary.draft}</div>
        </div>
        <div className="rounded-xl border bg-white p-3">
          <div className="text-[10px] font-bold uppercase text-slate-500">Open to all</div>
          <div className="text-lg font-black text-slate-900">{summary.openToAll}</div>
        </div>
        <div className="rounded-xl border bg-white p-3">
          <div className="text-[10px] font-bold uppercase text-slate-500">Tagged</div>
          <div className="text-lg font-black text-slate-900">{summary.tagged}</div>
        </div>
      </div>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-bold">Cited retrieval</CardTitle>
          <CardDescription className="text-[11px]">Search published articles visible to you. Each result cites the article and version.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          <div className="flex items-center gap-2">
            <Search className="h-4 w-4 text-slate-500" />
            <Input value={searchText} onChange={(event) => setSearchText(event.target.value)} placeholder="Search policy, procedure, rule..." className="h-9 text-xs" />
          </div>
          {searchText.trim() && citations.length === 0 && (
            <p className="text-[11px] text-muted-foreground">No published article matches.</p>
          )}
          <div className="space-y-2">
            {citations.map((citation) => (
              <div key={`${citation.id}-${citation.version}`} className="rounded-lg border bg-white p-2 text-[11px]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-slate-800">{citation.title}</span>
                  <span className="text-[10px] text-slate-500">v{citation.version} · {citation.versionHash || 'no hash'}</span>
                </div>
                <p className="mt-1 text-slate-600">{citation.excerpt}</p>
                <div className="mt-1 text-[10px] text-slate-500">
                  {citation.category} · {citation.publishedAt ? new Date(citation.publishedAt).toLocaleDateString('en-IN') : 'unavailable'}
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-bold">All articles</CardTitle>
          <CardDescription className="text-[11px]">{articles.length} in this branch</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-2">
            {articles.length === 0 ? (
              <p className="py-6 text-center text-[11px] text-muted-foreground">No article in this branch. Add the first one.</p>
            ) : (
              articles.map((article) => {
                const assessment = assessKnowledgeArticle(article);
                const visible = canViewKnowledgeArticle(article, viewerRoles);
                return (
                  <button
                    key={article.id}
                    type="button"
                    className="flex w-full flex-wrap items-center justify-between gap-2 rounded-lg border bg-white p-2 text-left text-[11px] hover:bg-muted/40"
                    onClick={() => setActive(article)}
                  >
                    <span className="font-semibold text-slate-800">
                      {article.title} <span className="font-normal text-slate-500">· {article.category}</span>
                    </span>
                    <span className="flex items-center gap-2">
                      {!visible && <ShieldAlert className="h-3 w-3 text-amber-700" />}
                      <Badge variant="outline" className={`text-[9px] ${BUCKET_CLASS[assessment.bucket] || ''}`}>
                        {assessment.bucket}
                      </Badge>
                      <span className="text-slate-500">v{article.version || 1}</span>
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </CardContent>
      </Card>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold">New article</DialogTitle>
            <DialogDescription className="text-xs">
              The version hash covers the title, category, body, audience and tags. A later change raises the version and keeps the earlier hash.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="space-y-1">
                <Label className="text-xs font-bold">Title</Label>
                <Input value={title} onChange={(event) => setTitle(event.target.value)} className="h-9 text-xs" placeholder="Leave policy for staff" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-bold">Category</Label>
                <Input value={category} onChange={(event) => setCategory(event.target.value)} className="h-9 text-xs" />
              </div>
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-bold">Body</Label>
              <Textarea value={body} onChange={(event) => setBody(event.target.value)} rows={6} className="text-xs" />
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="space-y-1">
                <Label className="text-xs font-bold">Audience (comma separated, blank = all)</Label>
                <Input value={audience} onChange={(event) => setAudience(event.target.value)} className="h-9 text-xs" placeholder="admin, branch, staff" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-bold">Tags (comma separated)</Label>
                <Input value={tags} onChange={(event) => setTags(event.target.value)} className="h-9 text-xs" />
              </div>
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-bold">Status</Label>
              <select value={status} onChange={(event) => setStatus(event.target.value as 'Draft' | 'Published')} className="h-9 w-full rounded-md border bg-white px-2 text-xs">
                <option value="Draft">Draft</option>
                <option value="Published">Published</option>
              </select>
            </div>

            {errors.length > 0 && (
              <ul className="space-y-1 rounded-lg border border-rose-200 bg-rose-50 p-2 text-[11px] text-rose-800">
                {errors.map((error) => <li key={error}>{error}</li>)}
              </ul>
            )}
            <DialogFooter>
              <Button type="button" size="sm" variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
              <Button type="button" size="sm" disabled={saving} onClick={() => void createArticle()}>
                {saving && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />} Save article
              </Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={!!active} onOpenChange={(open) => !open && setActive(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          {active && (
            <>
              <DialogHeader>
                <DialogTitle className="text-sm font-bold">{active.title}</DialogTitle>
                <DialogDescription className="text-xs">
                  {active.category} · audience: {(active.audience || []).join(', ') || 'all'}
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <Badge variant="outline" className={`text-[9px] ${BUCKET_CLASS[assessKnowledgeArticle(active).bucket] || ''}`}>
                    {assessKnowledgeArticle(active).bucket}
                  </Badge>
                  <span>Version: <b>v{active.version || 1}</b></span>
                  <span>{active.versionHash || 'no hash'}</span>
                </div>
                <p className="whitespace-pre-wrap text-[11px] text-slate-700">{active.body}</p>
                {active.tags && active.tags.length > 0 && (
                  <p className="text-[10px] text-slate-500">Tags: {active.tags.join(', ')}</p>
                )}
                {active.versionHistory && active.versionHistory.length > 0 && (
                  <div className="space-y-1">
                    <div className="text-[11px] font-bold text-slate-700">Version history</div>
                    {active.versionHistory.map((entry) => (
                      <div key={`${entry.version}-${entry.hash}`} className="font-mono text-[10px] text-slate-500">
                        v{entry.version} {entry.hash} · {new Date(entry.changedAt).toLocaleDateString('en-IN')}
                      </div>
                    ))}
                  </div>
                )}
                <div className="flex flex-wrap gap-2 border-t pt-2">
                  {active.status !== 'Published' && (
                    <Button size="sm" variant="outline" onClick={() => void publishArticle(active)}>
                      Publish
                    </Button>
                  )}
                  {active.status !== 'Archived' && (
                    <Button size="sm" variant="outline" className="text-amber-700" onClick={() => void archiveArticle(active)}>
                      Archive
                    </Button>
                  )}
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
