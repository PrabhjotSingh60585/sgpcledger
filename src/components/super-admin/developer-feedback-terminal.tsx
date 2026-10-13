'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  Sparkles,
  Terminal,
  MessageSquare,
  CheckCircle2,
  Clock,
  AlertCircle,
  FileText,
  Search,
  ExternalLink,
  Send,
  User,
  Building2,
  GraduationCap,
  Filter,
  RefreshCw,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useData } from '@/context/data-context';
import type { StaffFeedback } from '@/lib/types';
import { getStaffFeedbacks, saveStaffFeedback } from '@/lib/feedback-store';

export function DeveloperFeedbackTerminal() {
  const { toast } = useToast();
  const { currentUser, currentUserProfile } = useData();

  const [feedbacks, setFeedbacks] = React.useState<StaffFeedback[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const [searchQuery, setSearchQuery] = React.useState('');
  const [roleFilter, setRoleFilter] = React.useState<string>('all');
  const [statusFilter, setStatusFilter] = React.useState<string>('all');
  const [selectedItem, setSelectedItem] = React.useState<StaffFeedback | null>(null);
  const [adminResponseText, setAdminResponseText] = React.useState('');
  const [isUpdatingStatus, setIsUpdatingStatus] = React.useState(false);

  const loadFeedbacks = React.useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await getStaffFeedbacks();
      setFeedbacks(data);
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  React.useEffect(() => {
    loadFeedbacks();
  }, [loadFeedbacks]);

  // Filter feedbacks
  const filteredFeedbacks = React.useMemo(() => {
    return feedbacks.filter((item) => {
      // Role filter
      if (roleFilter !== 'all') {
        const itemRole = (item.submitterRole || '').toLowerCase();
        if (roleFilter === 'branch_admin' && !itemRole.includes('branch') && !itemRole.includes('admin')) return false;
        if (roleFilter === 'staff' && !itemRole.includes('staff')) return false;
        if (roleFilter === 'student' && !itemRole.includes('student')) return false;
      }

      // Status filter
      if (statusFilter !== 'all' && item.status !== statusFilter) {
        return false;
      }

      // Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesSubject = item.subject?.toLowerCase().includes(q);
        const matchesDesc = item.description?.toLowerCase().includes(q);
        const matchesAuthor = item.staffName?.toLowerCase().includes(q);
        const matchesBranch = item.branchName?.toLowerCase().includes(q);
        const matchesCategory = item.category?.toLowerCase().includes(q);
        if (!matchesSubject && !matchesDesc && !matchesAuthor && !matchesBranch && !matchesCategory) {
          return false;
        }
      }

      return true;
    });
  }, [feedbacks, roleFilter, statusFilter, searchQuery]);

  // Developer specific feedback count
  const devSuggestionsCount = React.useMemo(() => {
    return feedbacks.filter(
      (f) => f.category === 'Developer Feedback / Suggestion' || f.category === 'Suggestion / Improvement'
    ).length;
  }, [feedbacks]);

  const handleUpdateFeedback = async (newStatus: StaffFeedback['status']) => {
    if (!selectedItem) return;

    setIsUpdatingStatus(true);
    try {
      const updated: StaffFeedback = {
        ...selectedItem,
        status: newStatus,
        adminResponse: adminResponseText.trim() ? adminResponseText.trim() : selectedItem.adminResponse,
        respondedBy: currentUser?.displayName || currentUserProfile?.displayName || 'Super Admin Developer Desk',
        respondedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      await saveStaffFeedback(updated);
      toast({
        title: 'Status Updated',
        description: `Feedback has been set to ${newStatus}.`,
      });

      setSelectedItem(null);
      setAdminResponseText('');
      loadFeedbacks();
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Update Failed', description: err.message });
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="p-6 md:p-8 rounded-[2rem] bg-gradient-to-br from-indigo-950 via-slate-900 to-slate-950 text-white border border-indigo-500/20 shadow-xl relative overflow-hidden">
        <div className="absolute right-0 top-0 translate-x-10 -translate-y-10 opacity-10 pointer-events-none">
          <Terminal className="h-64 w-64 text-indigo-400" />
        </div>

        <div className="relative z-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/20 border border-indigo-500/30 text-[10px] font-black uppercase tracking-wider text-indigo-300">
              <Sparkles className="h-3.5 w-3.5 text-indigo-400" />
              <span>Developer Central Command &amp; Ideas Terminal</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-black uppercase tracking-tight text-white">
              Developer Desk, Suggestions &amp; Grievances
            </h2>
            <p className="text-slate-300 text-xs sm:text-sm font-medium max-w-2xl leading-relaxed">
              Consolidated intake pipeline for suggestions, UI enhancements, platform issues, and institutional feedback submitted across Branch Admins, Staff personnel, and Students.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              size="sm"
              onClick={loadFeedbacks}
              disabled={isLoading}
              className="h-10 rounded-xl text-xs font-bold border-indigo-400/30 text-white hover:bg-indigo-900/40 gap-1.5"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              <span>Refresh Desk</span>
            </Button>
          </div>
        </div>

        {/* Quick Stats Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-6 pt-6 border-t border-indigo-500/20">
          <div className="p-3.5 rounded-xl bg-white/5 border border-white/10">
            <span className="text-[10px] font-black uppercase tracking-wider text-indigo-300 block">Total Submissions</span>
            <span className="text-2xl font-black font-mono">{feedbacks.length}</span>
          </div>
          <div className="p-3.5 rounded-xl bg-white/5 border border-white/10">
            <span className="text-[10px] font-black uppercase tracking-wider text-emerald-300 block">Dev &amp; Improvement Ideas</span>
            <span className="text-2xl font-black font-mono text-emerald-400">{devSuggestionsCount}</span>
          </div>
          <div className="p-3.5 rounded-xl bg-white/5 border border-white/10">
            <span className="text-[10px] font-black uppercase tracking-wider text-amber-300 block">Pending Reviews</span>
            <span className="text-2xl font-black font-mono text-amber-400">
              {feedbacks.filter((f) => f.status === 'Pending').length}
            </span>
          </div>
          <div className="p-3.5 rounded-xl bg-white/5 border border-white/10">
            <span className="text-[10px] font-black uppercase tracking-wider text-sky-300 block">Resolved / Deployed</span>
            <span className="text-2xl font-black font-mono text-sky-400">
              {feedbacks.filter((f) => f.status === 'Resolved').length}
            </span>
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-center gap-3 bg-card p-4 rounded-2xl border shadow-sm">
        <div className="relative flex-1 w-full">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search suggestions by topic, employee, branch or keywords..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9 rounded-xl h-10 text-xs font-bold"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <Select value={roleFilter} onValueChange={setRoleFilter}>
            <SelectTrigger className="w-[160px] rounded-xl h-10 text-xs font-bold">
              <SelectValue placeholder="Submitted By" />
            </SelectTrigger>
            <SelectContent className="rounded-2xl">
              <SelectItem value="all">All Submitters</SelectItem>
              <SelectItem value="branch_admin">Branch Admins</SelectItem>
              <SelectItem value="staff">Staff Personnel</SelectItem>
              <SelectItem value="student">Students</SelectItem>
            </SelectContent>
          </Select>

          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-[140px] rounded-xl h-10 text-xs font-bold">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent className="rounded-2xl">
              <SelectItem value="all">All Statuses</SelectItem>
              <SelectItem value="Pending">Pending</SelectItem>
              <SelectItem value="In Review">In Review</SelectItem>
              <SelectItem value="Resolved">Resolved</SelectItem>
              <SelectItem value="Closed">Closed</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Feedbacks Table */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-card overflow-hidden shadow-sm">
        <Table>
          <TableHeader className="bg-slate-50 dark:bg-slate-900/60">
            <TableRow>
              <TableHead className="text-[11px] font-black uppercase">Submitter &amp; Origin</TableHead>
              <TableHead className="text-[11px] font-black uppercase">Category &amp; Priority</TableHead>
              <TableHead className="text-[11px] font-black uppercase">Subject / Suggestion</TableHead>
              <TableHead className="text-[11px] font-black uppercase">Evidence / Document</TableHead>
              <TableHead className="text-[11px] font-black uppercase">Status</TableHead>
              <TableHead className="text-[11px] font-black uppercase text-right">Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredFeedbacks.length > 0 ? (
              filteredFeedbacks.map((item) => {
                const isDevIdea = item.category === 'Developer Feedback / Suggestion';
                return (
                  <TableRow key={item.id} className="text-xs font-medium hover:bg-slate-50/80 dark:hover:bg-slate-900/40">
                    <TableCell className="font-bold">
                      <div className="flex items-center gap-1.5">
                        <span>{item.staffName || 'Anonymous User'}</span>
                        <Badge
                          variant="outline"
                          className={`text-[9px] font-bold ${
                            item.submitterRole?.includes('admin')
                              ? 'border-indigo-400 text-indigo-600 dark:text-indigo-400'
                              : item.submitterRole?.includes('student')
                              ? 'border-orange-400 text-orange-600 dark:text-orange-400'
                              : 'border-slate-300 text-slate-600'
                          }`}
                        >
                          {item.submitterRole || 'Staff'}
                        </Badge>
                      </div>
                      <span className="text-[10px] text-muted-foreground block">
                        {item.branchName || 'Institution Branch'} • {new Date(item.createdAt).toLocaleDateString('en-IN')}
                      </span>
                    </TableCell>

                    <TableCell>
                      <div className="space-y-1">
                        <Badge
                          className={`text-[9px] font-black uppercase ${
                            isDevIdea
                              ? 'bg-indigo-600 text-white'
                              : item.category === 'Grievance / Complaint'
                              ? 'bg-rose-500 text-white'
                              : 'bg-slate-200 text-slate-800 dark:bg-slate-800 dark:text-slate-200'
                          }`}
                        >
                          {item.category}
                        </Badge>
                        <span className="block text-[10px] font-bold text-muted-foreground">
                          Priority: {item.priority}
                        </span>
                      </div>
                    </TableCell>

                    <TableCell className="max-w-md">
                      <h5 className="font-bold text-slate-900 dark:text-slate-100">{item.subject}</h5>
                      <p className="text-[11px] text-muted-foreground line-clamp-2 mt-0.5">{item.description}</p>
                      {item.adminResponse && (
                        <div className="mt-1.5 p-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-[10px] font-semibold text-emerald-800 dark:text-emerald-300">
                          Dev Note: {item.adminResponse}
                        </div>
                      )}
                    </TableCell>

                    <TableCell>
                      {item.attachmentUrl ? (
                        <a
                          href={item.attachmentUrl}
                          download={item.attachmentName || 'document'}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 text-[10px] font-bold transition-colors"
                        >
                          <FileText className="h-3 w-3 text-indigo-600" />
                          <span className="truncate max-w-[100px]">{item.attachmentName || 'Evidence'}</span>
                          <ExternalLink className="h-2.5 w-2.5" />
                        </a>
                      ) : (
                        <span className="text-[10px] text-muted-foreground">None</span>
                      )}
                    </TableCell>

                    <TableCell>
                      <Badge
                        className={`text-[9px] font-black uppercase ${
                          item.status === 'Resolved'
                            ? 'bg-emerald-600 text-white'
                            : item.status === 'In Review'
                            ? 'bg-blue-600 text-white'
                            : 'bg-amber-500 text-white'
                        }`}
                      >
                        {item.status}
                      </Badge>
                    </TableCell>

                    <TableCell className="text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        className="rounded-xl text-[11px] font-bold h-8 px-3"
                        onClick={() => {
                          setSelectedItem(item);
                          setAdminResponseText(item.adminResponse || '');
                        }}
                      >
                        Manage
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })
            ) : (
              <TableRow>
                <TableCell colSpan={6} className="text-center py-12 text-muted-foreground text-xs">
                  No suggestions or grievances found matching the current criteria.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      {/* Review & Respond Dialog */}
      <Dialog open={!!selectedItem} onOpenChange={(open) => !open && setSelectedItem(null)}>
        <DialogContent className="max-w-xl rounded-3xl p-6">
          <DialogHeader className="space-y-1">
            <div className="flex items-center gap-2">
              <Badge className="bg-primary text-white text-[9px] font-black uppercase">
                {selectedItem?.category}
              </Badge>
              <span className="text-xs text-muted-foreground font-bold">
                From: {selectedItem?.staffName} ({selectedItem?.submitterRole || 'Staff'})
              </span>
            </div>
            <DialogTitle className="text-xl font-black">{selectedItem?.subject}</DialogTitle>
            <DialogDescription className="text-xs">
              Branch: {selectedItem?.branchName || 'Institution'} • Submitted {selectedItem?.createdAt ? new Date(selectedItem.createdAt).toLocaleString('en-IN') : ''}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 pt-2">
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border text-xs text-slate-800 dark:text-slate-200 leading-relaxed font-medium">
              {selectedItem?.description}
            </div>

            {selectedItem?.attachmentUrl && (
              <div className="p-3 rounded-xl bg-indigo-50/50 dark:bg-indigo-950/20 border border-indigo-200/50 flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-bold text-indigo-700 dark:text-indigo-300">
                  <FileText className="h-4 w-4" />
                  <span>Attached File: {selectedItem.attachmentName || 'Evidence Document'}</span>
                </div>
                <a
                  href={selectedItem.attachmentUrl}
                  download={selectedItem.attachmentName || 'document'}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-black text-primary hover:underline"
                >
                  <span>Download</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-[11px] font-black uppercase tracking-wider text-muted-foreground">
                Developer Note / Admin Resolution Response:
              </label>
              <Textarea
                placeholder="Enter technical reply, resolution note or update for submitter..."
                value={adminResponseText}
                onChange={(e) => setAdminResponseText(e.target.value)}
                className="rounded-2xl text-xs min-h-[90px]"
              />
            </div>
          </div>

          <DialogFooter className="gap-2 sm:gap-0 pt-3">
            <Button
              type="button"
              variant="outline"
              onClick={() => setSelectedItem(null)}
              className="rounded-xl text-xs font-bold"
            >
              Close
            </Button>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={isUpdatingStatus}
                onClick={() => handleUpdateFeedback('In Review')}
                className="rounded-xl text-xs font-bold border-blue-300 text-blue-700 hover:bg-blue-50"
              >
                Mark In Review
              </Button>
              <Button
                type="button"
                disabled={isUpdatingStatus}
                onClick={() => handleUpdateFeedback('Resolved')}
                className="rounded-xl text-xs font-black uppercase bg-emerald-600 hover:bg-emerald-500 text-white"
              >
                Resolve &amp; Close
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
