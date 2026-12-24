'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { useData } from '@/context/data-context';
import {
  Archive,
  FolderArchive,
  Tag,
  Search,
  Plus,
  Trash2,
  ExternalLink,
  Calendar,
  Building2,
  Mail,
  User,
  CheckCircle2,
  FileText,
  Filter,
  Sparkles,
} from 'lucide-react';
import { format } from 'date-fns';

export interface ArchivedEmailRecord {
  id: string;
  messageId: string;
  threadId?: string;
  subject: string;
  from: string;
  to: string;
  snippet: string;
  date: string;
  category: string;
  customTag?: string;
  notes?: string;
  attachmentsCount?: number;
  branchId?: string;
  archivedBy?: string;
  archivedAt: string;
}

const DEFAULT_ARCHIVE_CATEGORIES = [
  'Head Office Directives',
  'Audit & Accounts Inquiry',
  'Legal & Land Matters',
  'Dharam Parchar & Events',
  'Staff & HR Circulars',
  'Student & Admission Notices',
  'Purchasing & Store Quotes',
  'Confidential Secretariat',
  'General Administration',
];

interface ArchivedEmailsHubProps {
  onComposeClick?: () => void;
}

export function ArchivedEmailsHub({ onComposeClick }: ArchivedEmailsHubProps) {
  const { currentUser } = useData();
  const { toast } = useToast();

  const [archives, setArchives] = React.useState<ArchivedEmailRecord[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const [selectedCategory, setSelectedCategory] = React.useState<string>('ALL');
  const [searchQuery, setSearchQuery] = React.useState<string>('');
  const [newArchiveDialogOpen, setNewArchiveDialogOpen] = React.useState(false);
  const [selectedArchive, setSelectedArchive] = React.useState<ArchivedEmailRecord | null>(null);

  // New archive form state
  const [formSubject, setFormSubject] = React.useState('');
  const [formFrom, setFormFrom] = React.useState('');
  const [formTo, setFormTo] = React.useState('');
  const [formCategory, setFormCategory] = React.useState('Head Office Directives');
  const [formCustomCategory, setFormCustomCategory] = React.useState('');
  const [formNotes, setFormNotes] = React.useState('');
  const [formSnippet, setFormSnippet] = React.useState('');
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  // Fetch archives
  const fetchArchives = React.useCallback(async () => {
    setIsLoading(true);
    try {
      const token = currentUser ? await currentUser.getIdToken() : '';
      const res = await fetch('/api/gmail/archive', {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const data = await res.json();
      if (data.success && Array.isArray(data.archives)) {
        setArchives(data.archives);
      }
    } catch (err: unknown) {
      console.error('Failed to fetch archives', err);
    } finally {
      setIsLoading(false);
    }
  }, [currentUser]);

  React.useEffect(() => {
    fetchArchives();
  }, [fetchArchives]);

  // Extract unique categories dynamically from records + defaults
  const availableCategories = React.useMemo(() => {
    const set = new Set<string>(DEFAULT_ARCHIVE_CATEGORIES);
    archives.forEach((a) => {
      if (a.category) set.add(a.category);
      if (a.customTag) set.add(a.customTag);
    });
    return Array.from(set);
  }, [archives]);

  // Filter archives
  const filteredArchives = React.useMemo(() => {
    return archives.filter((item) => {
      if (selectedCategory !== 'ALL' && item.category !== selectedCategory && item.customTag !== selectedCategory) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchSubj = item.subject.toLowerCase().includes(q);
        const matchFrom = item.from.toLowerCase().includes(q);
        const matchNotes = (item.notes || '').toLowerCase().includes(q);
        const matchCat = item.category.toLowerCase().includes(q);
        return matchSubj || matchFrom || matchNotes || matchCat;
      }
      return true;
    });
  }, [archives, selectedCategory, searchQuery]);

  const handleCreateArchive = async () => {
    if (!formSubject.trim()) {
      toast({ title: 'Subject Required', description: 'Enter the subject of the email to archive.', variant: 'destructive' });
      return;
    }

    const finalCategory = formCustomCategory.trim() || formCategory;
    setIsSubmitting(true);
    try {
      const token = currentUser ? await currentUser.getIdToken() : '';
      const res = await fetch('/api/gmail/archive', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          messageId: `custom-arch-${Date.now()}`,
          subject: formSubject.trim(),
          from: formFrom.trim() || 'Internal / Official Correspondence',
          to: formTo.trim() || 'SGPC Ledger Archive',
          snippet: formSnippet.trim() || formSubject.trim(),
          category: finalCategory,
          customTag: finalCategory,
          notes: formNotes.trim(),
          date: new Date().toISOString(),
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Failed to archive email.');

      toast({
        title: 'Email Archived',
        description: `Successfully filed under category "${finalCategory}".`,
      });

      setNewArchiveDialogOpen(false);
      setFormSubject('');
      setFormFrom('');
      setFormTo('');
      setFormCustomCategory('');
      setFormNotes('');
      setFormSnippet('');
      fetchArchives();
    } catch (err: unknown) {
      toast({ title: 'Archive Error', description: (err instanceof Error ? err.message : String(err)), variant: 'destructive' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteArchive = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirm('Are you sure you want to remove this email from the archive?')) return;
    try {
      const token = currentUser ? await currentUser.getIdToken() : '';
      const res = await fetch(`/api/gmail/archive?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const data = await res.json();
      if (data.success) {
        setArchives((prev) => prev.filter((a) => a.id !== id));
        if (selectedArchive?.id === id) setSelectedArchive(null);
        toast({ title: 'Removed from Archive' });
      }
    } catch {
      toast({ title: 'Delete Failed', variant: 'destructive' });
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <Card className="border-slate-200 dark:border-slate-800 shadow-sm bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white rounded-3xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <Badge className="bg-amber-500/20 text-amber-300 border-amber-500/30 text-[10px] font-black uppercase tracking-wider">
                Custom Institutional Folders
              </Badge>
              <Badge variant="outline" className="border-white/20 text-slate-300 text-[10px]">
                {archives.length} Archived Emails
              </Badge>
            </div>
            <h2 className="text-xl sm:text-2xl font-black flex items-center gap-2 text-white">
              <FolderArchive className="h-6 w-6 text-amber-400" />
              Categorized Email Archives
            </h2>
            <p className="text-xs text-slate-300 max-w-2xl leading-relaxed">
              Archive incoming &amp; outgoing official emails into custom categorized folders with custom tags, audit
              notes, and purpose-driven segregation.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Button
              onClick={() => setNewArchiveDialogOpen(true)}
              className="bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs h-9 px-4 rounded-xl gap-2 shadow-md"
            >
              <Plus className="w-3.5 h-3.5" />
              Archive New Email
            </Button>
          </div>
        </div>
      </Card>

      {/* Categories Horizontal Selector */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none">
        <Button
          variant={selectedCategory === 'ALL' ? 'default' : 'outline'}
          size="sm"
          onClick={() => setSelectedCategory('ALL')}
          className="rounded-xl text-xs font-bold h-8 shrink-0"
        >
          All Categories ({archives.length})
        </Button>
        {availableCategories.map((cat) => {
          const count = archives.filter((a) => a.category === cat || a.customTag === cat).length;
          return (
            <Button
              key={cat}
              variant={selectedCategory === cat ? 'default' : 'outline'}
              size="sm"
              onClick={() => setSelectedCategory(cat)}
              className="rounded-xl text-xs font-bold h-8 shrink-0 gap-1.5"
            >
              <Tag className="w-3 h-3 text-slate-400" />
              {cat}
              {count > 0 && (
                <span className="ml-1 px-1.5 py-0.2 bg-slate-200 dark:bg-slate-700 rounded-full text-[10px]">
                  {count}
                </span>
              )}
            </Button>
          );
        })}
      </div>

      {/* Search & List */}
      <Card className="border-slate-200 dark:border-slate-800 shadow-sm">
        <CardHeader className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative w-full sm:w-96">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                placeholder="Search archived subject, sender, purpose, notes..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 h-9 text-xs rounded-xl"
              />
            </div>
            <span className="text-xs font-bold text-slate-400 shrink-0">
              Showing {filteredArchives.length} of {archives.length} files
            </span>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {filteredArchives.length === 0 ? (
            <div className="py-16 text-center space-y-3">
              <div className="p-3 bg-slate-100 dark:bg-slate-800 rounded-full w-12 h-12 mx-auto flex items-center justify-center text-slate-400">
                <FolderArchive className="w-6 h-6 text-slate-400" />
              </div>
              <h4 className="text-sm font-bold text-slate-800 dark:text-slate-200">
                No archived emails found in this category
              </h4>
              <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                File important directives, inquiries, and orders by clicking &quot;Archive New Email&quot; or directly from your Gmail inbox.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredArchives.map((item) => (
                <div
                  key={item.id}
                  onClick={() => setSelectedArchive(item)}
                  className="p-4 sm:p-5 hover:bg-slate-50/80 dark:hover:bg-slate-900/50 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer group"
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div className="p-2.5 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/50 rounded-xl text-amber-700 dark:text-amber-400 shrink-0 mt-0.5">
                      <Mail className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Badge className="bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 text-[10px] font-bold gap-1">
                          <Tag className="w-2.5 h-2.5" />
                          {item.category}
                        </Badge>
                        {item.customTag && item.customTag !== item.category && (
                          <Badge variant="outline" className="text-[10px] font-bold">
                            #{item.customTag}
                          </Badge>
                        )}
                        <span className="text-[10px] text-slate-400 flex items-center gap-1 font-mono">
                          <Calendar className="w-3 h-3" />
                          {item.date ? item.date.slice(0, 10) : ''}
                        </span>
                      </div>
                      <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate group-hover:text-primary transition-colors">
                        {item.subject}
                      </h4>
                      <p className="text-xs text-slate-500 line-clamp-1">
                        <strong>From:</strong> {item.from} · {item.snippet}
                      </p>
                      {item.notes && (
                        <div className="text-[11px] text-amber-800 dark:text-amber-300 bg-amber-50/80 dark:bg-amber-950/30 px-2 py-0.5 rounded-md inline-block">
                          <strong>Purpose / Note:</strong> {item.notes}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={(e) => handleDeleteArchive(item.id, e)}
                      className="h-8 w-8 p-0 text-slate-400 hover:text-rose-600 rounded-lg"
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Detail Dialog */}
      {selectedArchive && (
        <Dialog open={Boolean(selectedArchive)} onOpenChange={() => setSelectedArchive(null)}>
          <DialogContent className="max-w-2xl rounded-3xl p-6">
            <DialogHeader>
              <div className="flex items-center gap-2">
                <Badge className="bg-amber-600 text-white text-[10px] font-black uppercase">
                  {selectedArchive.category}
                </Badge>
                {selectedArchive.customTag && (
                  <Badge variant="outline" className="text-[10px]">
                    #{selectedArchive.customTag}
                  </Badge>
                )}
              </div>
              <DialogTitle className="text-base font-black pt-2">
                {selectedArchive.subject}
              </DialogTitle>
              <DialogDescription className="text-xs">
                Archived by {selectedArchive.archivedBy} on{' '}
                {selectedArchive.archivedAt ? selectedArchive.archivedAt.slice(0, 10) : '—'}
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-3 pt-2 text-xs">
              <div className="rounded-xl border bg-muted/30 p-3 space-y-1.5">
                <div><strong>Sender:</strong> {selectedArchive.from}</div>
                <div><strong>Recipient:</strong> {selectedArchive.to || 'SGPC Ledger Institutional Mail'}</div>
                <div><strong>Date:</strong> {selectedArchive.date}</div>
              </div>

              {selectedArchive.notes && (
                <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-3 text-amber-900 text-xs">
                  <div className="font-bold flex items-center gap-1.5 mb-1">
                    <Tag className="w-3.5 h-3.5" />
                    Archive Purpose &amp; Classification Notes:
                  </div>
                  <p>{selectedArchive.notes}</p>
                </div>
              )}

              <div className="rounded-xl border p-4 space-y-1">
                <div className="font-bold text-slate-700 dark:text-slate-300">Message Content / Snippet:</div>
                <p className="text-slate-600 dark:text-slate-400 whitespace-pre-line leading-relaxed">
                  {selectedArchive.snippet}
                </p>
              </div>
            </div>

            <DialogFooter className="gap-2">
              <Button variant="outline" onClick={() => setSelectedArchive(null)} className="rounded-xl text-xs font-bold">
                Close
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {/* New Archive Dialog */}
      <Dialog open={newArchiveDialogOpen} onOpenChange={setNewArchiveDialogOpen}>
        <DialogContent className="max-w-xl rounded-3xl p-6 sm:p-7">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg font-black">
              <FolderArchive className="h-5 w-5 text-amber-500" />
              Archive Email Under Custom Category
            </DialogTitle>
            <DialogDescription className="text-xs">
              Categorize official emails into purpose-specific institutional folders (e.g. Audit, HR, Land Cell, Directives).
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-1">
              <Label className="text-xs font-bold">
                Select Category / Purpose <span className="text-destructive">*</span>
              </Label>
              <Select value={formCategory} onValueChange={setFormCategory}>
                <SelectTrigger className="h-10 rounded-xl text-xs font-medium">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {DEFAULT_ARCHIVE_CATEGORIES.map((cat) => (
                    <SelectItem key={cat} value={cat} className="text-xs">
                      {cat}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-bold">
                Or Create Custom Purpose Name (e.g. &quot;Golden Temple Renovation 2026&quot;)
              </Label>
              <Input
                value={formCustomCategory}
                onChange={(e) => setFormCustomCategory(e.target.value)}
                placeholder="Enter custom folder name or specific purpose tag..."
                className="h-10 rounded-xl text-xs"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-bold">
                Email Subject <span className="text-destructive">*</span>
              </Label>
              <Input
                value={formSubject}
                onChange={(e) => setFormSubject(e.target.value)}
                placeholder="Official Email Subject"
                className="h-10 rounded-xl text-xs font-semibold"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-bold">Sender (From)</Label>
                <Input
                  value={formFrom}
                  onChange={(e) => setFormFrom(e.target.value)}
                  placeholder="sender@domain.com"
                  className="h-10 rounded-xl text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-bold">Recipient (To)</Label>
                <Input
                  value={formTo}
                  onChange={(e) => setFormTo(e.target.value)}
                  placeholder="recipient@sgpc.org"
                  className="h-10 rounded-xl text-xs"
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-bold">
                Archive Purpose &amp; Executive Notes
              </Label>
              <Textarea
                rows={3}
                value={formNotes}
                onChange={(e) => setFormNotes(e.target.value)}
                placeholder="Why is this email archived? (e.g. Required for annual financial audit or legal committee reference)"
                className="rounded-xl text-xs"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-bold">Message Summary / Key Points</Label>
              <Textarea
                rows={3}
                value={formSnippet}
                onChange={(e) => setFormSnippet(e.target.value)}
                placeholder="Paste key email content or summary..."
                className="rounded-xl text-xs"
              />
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              onClick={() => setNewArchiveDialogOpen(false)}
              disabled={isSubmitting}
              className="rounded-xl text-xs font-bold"
            >
              Cancel
            </Button>
            <Button
              onClick={handleCreateArchive}
              disabled={isSubmitting}
              className="rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs h-9 px-5 gap-1.5 shadow-md"
            >
              <FolderArchive className="w-3.5 h-3.5" />
              {isSubmitting ? 'Filing into Archive...' : 'Save into Archive'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
