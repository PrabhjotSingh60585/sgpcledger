'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  MessageSquare,
  AlertTriangle,
  Mail,
  Send,
  PlusCircle,
  Clock,
  CheckCircle2,
  Inbox,
  User,
  ShieldAlert,
  FileText,
  Search,
  ExternalLink,
  ChevronRight,
  ClipboardList,
  Sparkles,
} from 'lucide-react';
import { v4 as uuidv4 } from 'uuid';
import Link from 'next/link';
import { format } from 'date-fns';
import type { StaffFeedback, StaffNotice, FeedbackCategory, FeedbackPriority, Employee } from '@/lib/types';
import { getStaffFeedbacks, saveStaffFeedback, getStaffNotices, markStaffNoticeRead } from '@/lib/feedback-store';

interface StaffFeedbackHubProps {
  currentEmployee?: Employee | null;
}

export function StaffFeedbackHub({ currentEmployee }: StaffFeedbackHubProps) {
  const { currentUser, currentUserProfile, currentUserRole, employees } = useData();
  const { toast } = useToast();

  const [feedbacks, setFeedbacks] = React.useState<StaffFeedback[]>([]);
  const [notices, setNotices] = React.useState<StaffNotice[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const isBranch = currentUserRole === 'branch' || (currentUserRole as string) === 'principal' || String(currentUserProfile?.role || '').toLowerCase() === 'branch';
  const [activeTab, setActiveTab] = React.useState(isBranch ? 'inbox' : 'submit');
  const [submitDialogOpen, setSubmitDialogOpen] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  // Form states for creating feedback / grievance
  const [category, setCategory] = React.useState<FeedbackCategory>('Institutional Issue');
  const [priority, setPriority] = React.useState<FeedbackPriority>('Medium');
  const [targetStaffId, setTargetStaffId] = React.useState<string>('none');
  const [subject, setSubject] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [isAnonymous, setIsAnonymous] = React.useState(false);
  const [attachmentName, setAttachmentName] = React.useState<string>('');
  const [attachmentUrl, setAttachmentUrl] = React.useState<string>('');

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      toast({
        variant: 'destructive',
        title: 'File Too Large',
        description: 'Evidence / document must be less than 5MB.',
      });
      return;
    }

    setAttachmentName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      setAttachmentUrl(reader.result as string);
      toast({
        title: 'Document Attached',
        description: `${file.name} attached successfully.`,
      });
    };
    reader.readAsDataURL(file);
  };

  const loadData = React.useCallback(async () => {
    setIsLoading(true);
    try {
      const [allFeedbacks, allNotices] = await Promise.all([
        getStaffFeedbacks(),
        getStaffNotices(),
      ]);
      setFeedbacks(allFeedbacks);
      setNotices(allNotices);
    } catch (e) {
      console.error(e);
    } finally {
      setIsLoading(false);
    }
  }, []);

  React.useEffect(() => {
    loadData();
  }, [loadData]);

  const resolvedBranchId = currentUserProfile?.branchId || currentEmployee?.branchId || 'main_branch';
  const resolvedStaffName = currentEmployee?.name || currentUserProfile?.displayName || currentUser?.displayName || 'Staff Member';
  const resolvedStaffId = currentEmployee?.id || currentUserProfile?.linkedEmployeeDocId || currentUserProfile?.employeeId || '';

  // Filter feedbacks submitted by me
  const mySubmissions = React.useMemo(() => {
    if (!currentUser) return [];
    return feedbacks.filter(
      (f) =>
        f.staffUserId === currentUser.uid ||
        (resolvedStaffId && f.staffEmployeeId === resolvedStaffId)
    );
  }, [feedbacks, currentUser, resolvedStaffId]);

  // Complaints / Grievances specifically involving or directed at this staff member (Inbox)
  const complaintsAboutMe = React.useMemo(() => {
    return feedbacks.filter((f) => {
      if (resolvedStaffId && f.targetStaffId === resolvedStaffId) return true;
      if (f.targetStaffName && resolvedStaffName && f.targetStaffName.toLowerCase().trim() === resolvedStaffName.toLowerCase().trim()) return true;
      return false;
    });
  }, [feedbacks, resolvedStaffId, resolvedStaffName]);

  // Letters & Notices targeted to this staff member or branch-wide
  const myNotices = React.useMemo(() => {
    return notices.filter((n) => {
      if (n.targetStaffId === 'all') return true;
      if (resolvedStaffId && n.targetStaffId === resolvedStaffId) return true;
      if (n.targetBranchId === 'all' || n.targetBranchId === resolvedBranchId) return true;
      return false;
    });
  }, [notices, resolvedStaffId, resolvedBranchId]);

  const handleSubmitFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !description.trim()) {
      toast({ variant: 'destructive', title: 'Required Fields Missing', description: 'Please enter subject and details.' });
      return;
    }

    setIsSubmitting(true);
    try {
      const targetEmp = employees?.find((emp) => emp.id === targetStaffId);

      const newFeedback: StaffFeedback = {
        id: uuidv4(),
        staffUserId: currentUser?.uid || 'anonymous',
        staffEmployeeId: isAnonymous ? undefined : resolvedStaffId,
        staffName: isAnonymous ? 'Anonymous Staff' : resolvedStaffName,
        staffDesignation: isAnonymous ? undefined : currentEmployee?.designation || currentUserProfile?.designation,
        staffEmail: isAnonymous ? undefined : currentUser?.email || undefined,
        staffPhone: isAnonymous ? undefined : currentEmployee?.phoneNumber || undefined,
        branchId: resolvedBranchId,
        branchName: currentUserProfile?.branchName || 'Institution Branch',
        submitterRole: currentUserRole || currentUserProfile?.role || 'staff',
        targetStaffId: targetStaffId !== 'none' ? targetStaffId : undefined,
        targetStaffName: targetEmp ? targetEmp.name : undefined,
        category,
        priority,
        subject,
        description,
        attachmentUrl: attachmentUrl || undefined,
        attachmentName: attachmentName || undefined,
        isAnonymous,
        status: 'Pending',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      await saveStaffFeedback(newFeedback);
      toast({
        title: category === 'Developer Feedback / Suggestion' ? 'Developer Suggestion Transmitted' : 'Feedback / Issue Submitted',
        description: category === 'Developer Feedback / Suggestion' 
          ? 'Your suggestions have been routed directly to Central Superadmin & Developer Desk.' 
          : 'Your report and attached evidence have been securely registered with branch management.',
      });

      setSubject('');
      setDescription('');
      setCategory('Institutional Issue');
      setPriority('Medium');
      setTargetStaffId('none');
      setIsAnonymous(false);
      setAttachmentName('');
      setAttachmentUrl('');
      setSubmitDialogOpen(false);
      loadData();
    } catch (err: unknown) {
      toast({ variant: 'destructive', title: 'Submission Failed', description: (err instanceof Error ? err.message : String(err)) });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAcknowledgeNotice = async (noticeId: string) => {
    await markStaffNoticeRead(noticeId);
    toast({ title: 'Letter / Notice Acknowledged', description: 'Marked as read.' });
    loadData();
  };

  return (
    <Card className="rounded-3xl border shadow-md bg-card overflow-hidden">
      <CardHeader className="border-b bg-muted/30 pb-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <CardTitle className="text-lg font-black uppercase tracking-tight flex items-center gap-2">
              <MessageSquare className="h-5 w-5 text-primary" />
              Staff Feedback, Complaint &amp; Notice Inbox
            </CardTitle>
            <CardDescription className="text-xs">
              Raise institutional issues, track confidential grievance feedback, view disciplinary / official letters, and answer branch surveys.
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Dialog open={submitDialogOpen} onOpenChange={setSubmitDialogOpen}>
              <DialogTrigger asChild>
                <Button className="rounded-2xl font-black text-xs uppercase tracking-wider h-10 px-4 bg-primary text-white shadow-md gap-1.5">
                  <PlusCircle className="h-4 w-4" />
                  <span>Submit Issue / Feedback</span>
                </Button>
              </DialogTrigger>
              <DialogContent className="sm:max-w-xl rounded-3xl p-6">
                <DialogHeader>
                  <DialogTitle className="text-xl font-black">Submit Institutional Feedback / Issue</DialogTitle>
                  <DialogDescription className="text-xs font-medium">
                    Report infrastructure issues, workplace concerns, or lodge a formal complaint about a particular staff member.
                  </DialogDescription>
                </DialogHeader>

                <form onSubmit={handleSubmitFeedback} className="space-y-4 pt-2">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label className="text-[11px] font-black uppercase">Category*</Label>
                      <Select value={category} onValueChange={(v) => setCategory(v as FeedbackCategory)}>
                        <SelectTrigger className="rounded-xl h-10 text-xs font-bold">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="rounded-2xl shadow-xl">
                          <SelectItem value="Institutional Issue" className="font-bold">Institutional / Facility Issue</SelectItem>
                          <SelectItem value="Grievance / Complaint" className="font-bold text-rose-600">Complaint About Staff Member</SelectItem>
                          <SelectItem value="Workplace Environment" className="font-bold">Workplace Environment</SelectItem>
                          <SelectItem value="Suggestion / Improvement" className="font-bold text-emerald-600">Suggestion / Improvement</SelectItem>
                          <SelectItem value="Developer Feedback / Suggestion" className="font-bold text-indigo-600">Help Developer / System Feedback</SelectItem>
                          <SelectItem value="Harassment / Safety" className="font-bold text-red-600">Harassment / Safety</SelectItem>
                          <SelectItem value="General Query" className="font-bold">General Query</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-[11px] font-black uppercase">Priority*</Label>
                      <Select value={priority} onValueChange={(v) => setPriority(v as FeedbackPriority)}>
                        <SelectTrigger className="rounded-xl h-10 text-xs font-bold">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="rounded-2xl shadow-xl">
                          <SelectItem value="Low">Low Priority</SelectItem>
                          <SelectItem value="Medium">Medium Priority</SelectItem>
                          <SelectItem value="High" className="text-amber-600 font-bold">High Priority</SelectItem>
                          <SelectItem value="Urgent" className="text-rose-600 font-bold">Urgent Action Required</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  {category === 'Developer Feedback / Suggestion' && (
                    <div className="p-3 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-900 dark:text-indigo-300 text-xs font-medium space-y-1">
                      <p className="font-bold flex items-center gap-1.5">
                        <Sparkles className="h-4 w-4 text-indigo-600" />
                        <span>Direct Channel to Central Developer Desk</span>
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        Your feedback, UI suggestions, or bug reports will be beamed straight to the Super Admin Terminal for the core dev team.
                      </p>
                    </div>
                  )}

                  {category === 'Grievance / Complaint' && (
                    <div className="space-y-1.5 p-3 rounded-2xl bg-rose-500/10 border border-rose-500/20">
                      <Label className="text-[11px] font-black uppercase text-rose-700 dark:text-rose-400">
                        Select Staff Member Concerned (Optional)
                      </Label>
                      <Select value={targetStaffId} onValueChange={setTargetStaffId}>
                        <SelectTrigger className="rounded-xl h-10 text-xs font-bold bg-white dark:bg-slate-900 border-rose-300">
                          <SelectValue placeholder="Select staff member..." />
                        </SelectTrigger>
                        <SelectContent className="rounded-2xl shadow-2xl max-h-56">
                          <SelectItem value="none">-- General / Not Directed at Specific Individual --</SelectItem>
                          {(employees || []).map((emp) => (
                            <SelectItem key={emp.id} value={emp.id} className="font-bold">
                              {emp.name} ({emp.designation || 'Staff'})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <p className="text-[10px] text-rose-700/80 dark:text-rose-400 font-medium">
                        This complaint will be routed securely to Branch Executive &amp; Management for audit.
                      </p>
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <Label className="text-[11px] font-black uppercase">Subject / Brief Headline*</Label>
                    <Input
                      placeholder="e.g. Lab projector not functioning / Issue regarding staff misconduct"
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      className="rounded-xl h-10 text-xs font-bold"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[11px] font-black uppercase">Detailed Description &amp; Specifics*</Label>
                    <Textarea
                      placeholder="Explain the circumstance, location, date, and any relevant details..."
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      className="rounded-2xl text-xs font-medium min-h-[110px]"
                    />
                  </div>

                  {/* Document / Evidence Attachment */}
                  <div className="space-y-1.5 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                    <Label className="text-[11px] font-black uppercase flex items-center justify-between">
                      <span>Attach Document / Evidence (Optional)</span>
                      <span className="text-[10px] text-muted-foreground font-normal">PDF, Image or Docs (Max 5MB)</span>
                    </Label>
                    <div className="flex items-center gap-3">
                      <Input
                        type="file"
                        onChange={handleFileUpload}
                        className="rounded-xl text-xs file:mr-3 file:py-1 file:px-3 file:rounded-lg file:border-0 file:text-[11px] file:font-bold file:bg-primary/10 file:text-primary cursor-pointer"
                      />
                    </div>
                    {attachmentName && (
                      <p className="text-[11px] font-bold text-emerald-600 flex items-center gap-1 mt-1">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Attached: {attachmentName}</span>
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <input
                      type="checkbox"
                      id="anonCheck"
                      checked={isAnonymous}
                      onChange={(e) => setIsAnonymous(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-primary focus:ring-primary"
                    />
                    <label htmlFor="anonCheck" className="text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer">
                      Submit Anonymously (Hide my identity from report)
                    </label>
                  </div>

                  <DialogFooter className="pt-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setSubmitDialogOpen(false)}
                      className="rounded-xl text-xs font-bold"
                    >
                      Cancel
                    </Button>
                    <Button
                      type="submit"
                      disabled={isSubmitting}
                      className="rounded-xl text-xs font-black uppercase bg-primary text-white"
                    >
                      {isSubmitting ? 'Submitting...' : 'Submit to Management'}
                    </Button>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>

            <Link href="/dashboard/surveys">
              <Button
                variant="outline"
                size="sm"
                className="h-10 rounded-2xl font-bold text-xs border-indigo-300 text-indigo-700 bg-indigo-50/60 hover:bg-indigo-100 shadow-sm gap-1.5"
              >
                <ClipboardList className="h-4 w-4 text-indigo-600" />
                <span>Branch Surveys &amp; Forms</span>
              </Button>
            </Link>
          </div>
        </div>
      </CardHeader>

      <CardContent className="p-6">
        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-5">
          <TabsList className="bg-slate-100 dark:bg-slate-800 p-1 rounded-2xl flex flex-wrap gap-1">
            {!isBranch && (
              <TabsTrigger value="submit" className="rounded-xl text-xs font-bold gap-1.5 px-3.5 py-1.5">
                <Send className="h-3.5 w-3.5" />
                <span>My Submissions ({mySubmissions.length})</span>
              </TabsTrigger>
            )}

            <TabsTrigger value="inbox" className="rounded-xl text-xs font-bold gap-1.5 px-3.5 py-1.5">
              <Inbox className="h-3.5 w-3.5 text-rose-500" />
              <span>Grievance &amp; Complaint Inbox ({complaintsAboutMe.length})</span>
            </TabsTrigger>

            <TabsTrigger value="notices" className="rounded-xl text-xs font-bold gap-1.5 px-3.5 py-1.5">
              <Mail className="h-3.5 w-3.5 text-blue-500" />
              <span>Official Notices &amp; Letters ({myNotices.length})</span>
            </TabsTrigger>
          </TabsList>

          {/* Subtab 1: My Submissions */}
          <TabsContent value="submit" className="m-0 space-y-4">
            {mySubmissions.length === 0 ? (
              <div className="text-center py-12 border-2 border-dashed rounded-3xl space-y-2">
                <MessageSquare className="h-10 w-10 text-muted-foreground/40 mx-auto" />
                <h4 className="text-sm font-black text-foreground">No Feedback Submitted Yet</h4>
                <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                  Use the &quot;Submit Issue / Feedback&quot; button above to lodge any facility issues, queries or staff grievances.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {mySubmissions.map((item) => (
                  <div key={item.id} className="p-4 rounded-2xl border bg-card flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className="text-[9px] font-black uppercase">
                          {item.category}
                        </Badge>
                        <Badge
                          className={`text-[9px] font-black uppercase ${
                            item.priority === 'Urgent'
                              ? 'bg-rose-500 text-white'
                              : item.priority === 'High'
                              ? 'bg-amber-500 text-white'
                              : 'bg-slate-200 text-slate-800'
                          }`}
                        >
                          {item.priority}
                        </Badge>
                        <span className="text-[10px] text-muted-foreground font-medium">
                          {format(new Date(item.createdAt), 'dd MMM yyyy, hh:mm a')}
                        </span>
                      </div>

                      <h5 className="text-sm font-black text-foreground">{item.subject}</h5>
                      <p className="text-xs text-muted-foreground line-clamp-2">{item.description}</p>

                      {item.attachmentUrl && (
                        <div className="pt-1">
                          <a
                            href={item.attachmentUrl}
                            download={item.attachmentName || 'evidence_document'}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-[10px] font-bold transition-colors"
                          >
                            <FileText className="h-3 w-3 text-primary" />
                            <span>Attached Document: {item.attachmentName || 'View Document'}</span>
                            <ExternalLink className="h-2.5 w-2.5 ml-0.5 text-muted-foreground" />
                          </a>
                        </div>
                      )}

                      {item.adminResponse && (
                        <div className="mt-2 p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                          <span className="font-black uppercase text-[10px] block">Branch Administration Response:</span>
                          {item.adminResponse}
                        </div>
                      )}
                    </div>

                    <div className="shrink-0 text-right">
                      <Badge
                        className={`text-[10px] font-black uppercase ${
                          item.status === 'Resolved'
                            ? 'bg-emerald-600 text-white'
                            : item.status === 'In Review'
                            ? 'bg-blue-600 text-white'
                            : 'bg-amber-500 text-white'
                        }`}
                      >
                        {item.status}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </TabsContent>

          {/* Subtab 2: Grievance & Complaint Inbox */}
          <TabsContent value="inbox" className="m-0 space-y-4">
            {complaintsAboutMe.length === 0 ? (
              <div className="text-center py-12 border-2 border-dashed rounded-3xl space-y-2 bg-emerald-500/5 border-emerald-500/20">
                <CheckCircle2 className="h-10 w-10 text-emerald-500 mx-auto" />
                <h4 className="text-sm font-black text-foreground">Clean Record — No Complaints Reported</h4>
                <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                  There are no institutional grievances or complaints registered against your personnel ID.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {complaintsAboutMe.map((item) => (
                  <div key={item.id} className="p-4 rounded-2xl border border-rose-200 bg-rose-50/50 dark:bg-rose-950/20 space-y-2">
                    <div className="flex items-center justify-between">
                      <Badge className="bg-rose-600 text-white text-[9px] font-black uppercase">
                        Grievance Notice #{item.id.slice(0, 6)}
                      </Badge>
                      <span className="text-[10px] text-muted-foreground font-mono">
                        {format(new Date(item.createdAt), 'dd MMM yyyy')}
                      </span>
                    </div>

                    <h5 className="text-sm font-black text-rose-950 dark:text-rose-200">{item.subject}</h5>
                    <p className="text-xs text-slate-700 dark:text-slate-300 font-medium">{item.description}</p>

                    <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border text-xs space-y-1">
                      <span className="text-[10px] font-black uppercase text-muted-foreground">Status / Resolution:</span>
                      <p className="font-bold text-slate-800 dark:text-slate-200">
                        {item.adminResponse || 'Under active review by Branch Executive. You may submit an explanation to your Principal / Branch Manager.'}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </TabsContent>

          {/* Subtab 3: Official Notices & Letters */}
          <TabsContent value="notices" className="m-0 space-y-4">
            {myNotices.length === 0 ? (
              <div className="text-center py-12 border-2 border-dashed rounded-3xl space-y-2">
                <Mail className="h-10 w-10 text-muted-foreground/40 mx-auto" />
                <h4 className="text-sm font-black text-foreground">No Letters or Notices Dispatched</h4>
                <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                  Any official letters, warning memos, or circulars dispatched to you will be delivered here.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {myNotices.map((notice) => (
                  <div key={notice.id} className="p-4 rounded-2xl border bg-card flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className="text-[9px] font-black uppercase border-blue-300 text-blue-700">
                          {notice.noticeType}
                        </Badge>
                        {notice.referenceNo && (
                          <span className="text-[10px] font-mono font-bold text-muted-foreground">
                            Ref: {notice.referenceNo}
                          </span>
                        )}
                        <span className="text-[10px] text-muted-foreground font-medium">
                          Issued on {notice.issueDate}
                        </span>
                      </div>

                      <h5 className="text-sm font-black text-foreground">{notice.title}</h5>
                      <p className="text-xs text-muted-foreground line-clamp-2">{notice.content}</p>
                    </div>

                    <div className="shrink-0 flex items-center gap-2">
                      {notice.isRead ? (
                        <Badge variant="secondary" className="text-[9px] font-bold text-emerald-700 bg-emerald-100">
                          Acknowledged
                        </Badge>
                      ) : (
                        <Button
                          size="sm"
                          onClick={() => handleAcknowledgeNotice(notice.id)}
                          className="rounded-xl h-8 text-[11px] font-bold bg-blue-600 hover:bg-blue-700 text-white"
                        >
                          Mark Acknowledged
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
}
