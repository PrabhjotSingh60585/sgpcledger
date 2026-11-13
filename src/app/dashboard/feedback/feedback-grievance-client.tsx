'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { useToast } from '@/hooks/use-toast';
import { useFirestore } from '@/firebase';
import { collection, addDoc, query, where, orderBy, getDocs, updateDoc, doc } from 'firebase/firestore';
import { getStorage, ref as storageRef, uploadBytes, getDownloadURL } from 'firebase/storage';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from '@/components/ui/dialog';
import {
  MessageSquare,
  ShieldAlert,
  Send,
  Loader2,
  CheckCircle2,
  Clock,
  Sparkles,
  AlertTriangle,
  HelpCircle,
  Mail,
  UserCheck,
  Building2,
  Eye,
  PlusCircle,
  FileText,
  LifeBuoy,
  Lock,
  MessageCircle,
  CalendarDays,
  Inbox,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';
import Link from 'next/link';

export type GrievanceTicket = {
  id: string;
  ticketNo: string;
  type: 'Grievance' | 'Feedback' | 'Workplace Query' | 'Payroll Inquiry' | 'Suggestion';
  category: 'Salary & Allowances' | 'Leave & Attendance' | 'Workplace Environment' | 'Harassment & Safety' | 'Management & Transfer' | 'IT & Portal System' | 'General Suggestion';
  priority: 'Normal' | 'Urgent' | 'Critical';
  subject: string;
  description: string;
  isAnonymous: boolean;
  status: 'Open' | 'Under Review' | 'In Progress' | 'Resolved' | 'Closed';
  targetPortal?: string;
  forwardingHistory?: { fromPortal?: string; toPortal: string; forwardedBy?: string; note?: string; forwardedAt: string }[];
  staffUid: string;
  staffName: string;
  staffEmail: string;
  staffDesignation: string;
  staffEmployeeId?: string;
  branchId: string;
  branchName: string;
  adminRemarks?: string;
  resolutionSummary?: string;
  resolvedBy?: string;
  resolvedAt?: string;
  replyAttachments?: { name: string; url: string; contentType?: string }[];
  createdAt: string;
  updatedAt?: string;
};

export function FeedbackGrievanceClient() {
  const {
    currentUser,
    currentUserProfile,
    currentUserRole,
    employees,
    branches,
    allUsers,
  } = useData();

  const { toast } = useToast();
  const firestore = useFirestore();

  const userUid = currentUser?.uid || currentUserProfile?.uid || '';
  const userEmail = (currentUser?.email || currentUserProfile?.email || '').toLowerCase().trim();
  const effectiveRole = currentUserRole || currentUserProfile?.role || 'user';
  const isAdmin = effectiveRole === 'admin' || effectiveRole === 'superadmin';
  const isBranch = ['branch', 'branch_manager', 'branch_admin'].includes(String(effectiveRole).toLowerCase().replace(/[\s-]+/g, '_'));
  const normalizedRole = String(effectiveRole).toLowerCase().replace(/[\s-]+/g, '_');
  const canReviewTickets = isAdmin || isBranch || ['developer', 'executive', 'secretary_education', 'assistant_director', 'head_office', 'auditor'].includes(normalizedRole);
  const isStaff = !isAdmin && !isBranch;

  // Resolved employee profile for current staff
  const myEmployee = React.useMemo(() => {
    if (!employees || !currentUser) return null;
    const linkedEmployeeId = currentUserProfile?.linkedEmployeeDocId || currentUserProfile?.employeeId;
    return employees.find((e) => {
      if (linkedEmployeeId && e.id === linkedEmployeeId) return true;
      if (userUid && (e as any).userId === userUid) return true;
      if (currentUserProfile?.employeeId && (e as any).employeeId === currentUserProfile.employeeId) return true;
      const offEmail = (e.officialEmail || '').toLowerCase().trim();
      const perEmail = (e.personalEmail || '').toLowerCase().trim();
      const genEmail = (e.email || '').toLowerCase().trim();
      if (userEmail && (offEmail === userEmail || perEmail === userEmail || genEmail === userEmail)) return true;
      return false;
    }) || null;
  }, [employees, currentUser, currentUserProfile, userUid, userEmail]);

  const [activeTab, setActiveTab] = React.useState<string>(isBranch ? 'my-tickets' : 'new-ticket');
  React.useEffect(() => {
    if (isBranch && activeTab === 'new-ticket') setActiveTab('my-tickets');
  }, [isBranch, activeTab]);
  const [tickets, setTickets] = React.useState<GrievanceTicket[]>([]);
  const [isLoadingTickets, setIsLoadingTickets] = React.useState<boolean>(true);
  const [isSubmitting, setIsSubmitting] = React.useState<boolean>(false);
  const [searchQuery, setSearchQuery] = React.useState<string>('');
  const [statusFilter, setStatusFilter] = React.useState<string>('all');
  const [branchFilter, setBranchFilter] = React.useState<string>('all');

  // Real branch identifiers used by the grievance register (never user UIDs).
  const branchOptions = React.useMemo(() => {
    const seen = new Set<string>();
    return (branches || [])
      .map((branch: any) => ({
        id: String(branch.id || branch.code || ""),
        name: String(branch.name || branch.branchName || branch.code || branch.id || "Branch"),
      }))
      .filter((branch) => Boolean(branch.id) && !seen.has(branch.id) && Boolean(seen.add(branch.id)));
  }, [branches]);
  const [selectedTicket, setSelectedTicket] = React.useState<GrievanceTicket | null>(null);
  const [detailsTicket, setDetailsTicket] = React.useState<GrievanceTicket | null>(null);

  // Form states
  const [ticketType, setTicketType] = React.useState<'Grievance' | 'Feedback' | 'Workplace Query' | 'Payroll Inquiry' | 'Suggestion'>('Grievance');
  const [targetPortal, setTargetPortal] = React.useState<string>('institution');
  const [ticketCategory, setTicketCategory] = React.useState<GrievanceTicket['category']>('Salary & Allowances');
  const [priority, setPriority] = React.useState<'Normal' | 'Urgent' | 'Critical'>('Normal');
  const [subject, setSubject] = React.useState<string>('');
  const [description, setDescription] = React.useState<string>('');
  const [isAnonymous, setIsAnonymous] = React.useState<boolean>(false);

  // Admin resolution dialog state
  const [resolveDialogOpen, setResolveDialogOpen] = React.useState(false);
  const [resolutionStatus, setResolutionStatus] = React.useState<GrievanceTicket['status']>('Resolved');
  const [ticketAction, setTicketAction] = React.useState<'reply' | 'forward'>('reply');
  const [forwardTarget, setForwardTarget] = React.useState('head_office');
  const [resolutionRemarks, setResolutionRemarks] = React.useState<string>('');
  const [replyEvidence, setReplyEvidence] = React.useState<File[]>([]);
  const [isUpdatingStatus, setIsUpdatingStatus] = React.useState(false);

  // Load tickets through the authenticated API, scoped to submitter and receiving portal.
  const loadTickets = React.useCallback(async () => {
    if (!currentUser || !userUid) return;
    setIsLoadingTickets(true);
    try {
      const token = await currentUser.getIdToken();
      const response = await fetch('/api/feedback', { method: 'GET', headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
      const result = await response.json();
      if (!response.ok || !result?.success) throw new Error(result?.error || 'Unable to load routed tickets.');
      const list = (result.tickets || []) as GrievanceTicket[];
      list.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
      setTickets(list);
    } catch (err) {
      console.warn('Error loading grievance tickets:', err);
      toast({
        variant: 'destructive',
        title: 'Inbox unavailable',
        description: err instanceof Error && err.message
          ? err.message
          : 'Could not load tickets for this portal. Please retry.',
      });
    } finally { setIsLoadingTickets(false); }
  }, [currentUser, userUid, toast]);

  React.useEffect(() => {
    loadTickets();
  }, [loadTickets]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !description.trim()) {
      toast({ variant: 'destructive', title: 'Missing details', description: 'Please provide both subject and explanation.' });
      return;
    }

    if (!firestore) {
      toast({ variant: 'destructive', title: 'System Error', description: 'Database service is temporarily unavailable.' });
      return;
    }

    setIsSubmitting(true);
    try {
      const branchObj = branches?.find((b) => b.id === currentUserProfile?.branchId || b.id === currentUserProfile?.branchCode);
      const branchName = currentUserProfile?.branchName || (branchObj as any)?.name || (branchObj as any)?.branchName || 'Institutional Branch';
      const staffName = isAnonymous ? 'Confidential Staff Member' : (currentUserProfile?.displayName || currentUser?.displayName || myEmployee?.name || 'Staff Member');
      const staffEmailVal = isAnonymous ? 'confidential@sgpcledger.org' : (userEmail || 'staff@sgpcledger.org');
      const staffDesignation = myEmployee?.designation || currentUserProfile?.designation || 'Institutional Employee';
      const staffEmpId = myEmployee?.id || currentUserProfile?.employeeId || userUid;

      const ticketPayload = {
        type: ticketType,
        category: ticketCategory,
        priority,
        subject: subject.trim(),
        description: description.trim(),
        isAnonymous,
        staffName,
        staffEmail: staffEmailVal,
        staffDesignation: isAnonymous ? 'Protected Staff' : staffDesignation,
        staffEmployeeId: isAnonymous ? null : (staffEmpId || null),
        branchId: currentUserProfile?.branchId || currentUserProfile?.branchCode || 'HEAD_OFFICE',
        branchName,
        targetPortal,
      };

      let successTicketNo = '';

      // 1. Try server API with authorization token (bypasses Firestore client security limits)
      try {
        const idToken = await currentUser?.getIdToken();
        if (idToken) {
          const res = await fetch('/api/feedback', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${idToken}`,
            },
            body: JSON.stringify(ticketPayload),
          });
          const data = await res.json();
          if (res.ok && data?.success) {
            successTicketNo = data.ticketNo;
          }
        }
      } catch (apiErr) {
        console.warn('API feedback dispatch fallback to client Firestore:', apiErr);
      }

      // 2. Client-side fallback if server API route wasn't used or succeeded
      if (!successTicketNo) {
        const ticketNumber = `GRV-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
        const rawTicketPayload = {
          ...ticketPayload,
          ticketNo: ticketNumber,
          status: 'Open',
          targetPortal,
          targetRole: ({ institution: 'branch', auditor: 'auditor', secretary_education: 'secretary_education', assistant_director: 'assistant_director', head_office: 'head_office', developer: 'developer' } as Record<string, string>)[targetPortal] || 'branch',
          staffUid: userUid || 'staff-user',
          createdAt: new Date().toISOString(),
        };

        const newTicketPayload = Object.fromEntries(
          Object.entries(rawTicketPayload).filter(([_, v]) => v !== undefined)
        );

        await addDoc(collection(firestore, 'staff_grievances'), newTicketPayload);
        successTicketNo = ticketNumber;
      }

      const portalLabels: Record<string, string> = { institution: 'Institution / Branch', auditor: 'Auditor', secretary_education: 'Secretary Education', assistant_director: 'Assistant Director', head_office: 'Head Office', developer: 'Developer' };
      toast({
        title: 'Grievance / Feedback Registered',
        description: `Ticket ${successTicketNo} routed to ${portalLabels[targetPortal] || 'the selected portal'}.`,
      });

      // Reset form
      setSubject('');
      setDescription('');
      setIsAnonymous(false);
      setPriority('Normal');
      setActiveTab('my-tickets');

      // Reload
      loadTickets();
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Dispatch Failed', description: err?.message || 'Could not record ticket.' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUpdateStatus = async () => {
    if (!selectedTicket || !currentUser) return;
    if (ticketAction === 'reply' && !resolutionRemarks.trim()) {
      toast({ variant: 'destructive', title: 'Reply required', description: 'Enter feedback or a proposed solution before sending your reply.' });
      return;
    }
    if (ticketAction === 'reply' && replyEvidence.some((file) => file.size > 10 * 1024 * 1024)) {
      toast({ variant: 'destructive', title: 'File too large', description: 'Each evidence file must be 10 MB or smaller.' });
      return;
    }
    setIsUpdatingStatus(true);
    try {
      const uploadedAttachments: { name: string; url: string; contentType: string }[] = [];
      if (ticketAction === 'reply' && replyEvidence.length) {
        const storage = getStorage();
        for (const file of replyEvidence) {
          const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
          const fileRef = storageRef(storage, `feedback-evidence/${selectedTicket.id}/${Date.now()}-${safeName}`);
          await uploadBytes(fileRef, file, { contentType: file.type || 'application/octet-stream' });
          uploadedAttachments.push({ name: file.name, url: await getDownloadURL(fileRef), contentType: file.type || 'application/octet-stream' });
        }
      }
      const token = await currentUser.getIdToken();
      const response = await fetch('/api/feedback', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          ticketId: selectedTicket.id,
          action: ticketAction,
          status: resolutionStatus,
          reply: resolutionRemarks.trim(),
          targetPortal: forwardTarget,
          note: resolutionRemarks.trim(),
          attachments: uploadedAttachments,
        }),
      });
      const result = await response.json();
      if (!response.ok || !result?.success) throw new Error(result?.error || 'Could not save official reply.');
      toast({
        title: ticketAction === 'forward' ? 'Ticket Forwarded' : 'Official Reply Saved',
        description: ticketAction === 'forward'
          ? `Ticket ${selectedTicket.ticketNo} forwarded to the selected authority.`
          : `Reply and evidence saved for ticket ${selectedTicket.ticketNo}.`,
      });
      setResolveDialogOpen(false);
      setResolutionRemarks('');
      setReplyEvidence([]);
      setSelectedTicket(null);
      await loadTickets();
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Reply Failed', description: err?.message || 'Could not save reply or evidence. Check Storage permissions and retry.' });
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const filteredTickets = React.useMemo(() => {
    let list = [...tickets];
    if (statusFilter !== 'all') {
      list = list.filter((t) => t.status === statusFilter);
    }
    if (branchFilter !== 'all') {
      list = list.filter((t) => {
        const id = String(t.branchId || '').toLowerCase();
        if (branchFilter === 'unassigned') return !id || id === 'head_office';
        return id === branchFilter.toLowerCase();
      });
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(
        (t) =>
          t.ticketNo.toLowerCase().includes(q) ||
          t.subject.toLowerCase().includes(q) ||
          t.description.toLowerCase().includes(q) ||
          t.category.toLowerCase().includes(q) ||
          t.staffName.toLowerCase().includes(q)
      );
    }
    return list;
  }, [tickets, statusFilter, branchFilter, searchQuery]);

  return (
    <div className="space-y-8 animate-in fade-in duration-500 w-full max-w-none text-slate-900 dark:text-slate-100 pb-20">
      {/* 1. HERO BANNER */}
      <div className="p-6 md:p-8 rounded-[2.5rem] bg-gradient-to-br from-[#1e1026] via-[#2d113d] to-[#14081c] text-white shadow-2xl relative overflow-hidden border border-rose-500/20">
        <div className="absolute right-0 top-0 translate-x-12 -translate-y-12 opacity-10 pointer-events-none">
          <MessageSquare className="h-64 w-64 text-rose-400" />
        </div>

        <div className="relative z-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-rose-500/20 border border-rose-500/30 text-[10px] font-black uppercase tracking-wider text-rose-300">
              <span className="h-2 w-2 rounded-full bg-rose-400 animate-pulse" />
              <span>Staff Grievance & Administrative Feedback Channel</span>
            </div>
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black uppercase tracking-tight text-white">
              Feedback & Grievance Desk
            </h1>
            <p className="text-rose-100/80 text-xs sm:text-sm font-medium max-w-2xl leading-relaxed">
              {isBranch
                ? 'View feedback and grievance records for your authorized branch. Submission and record changes are restricted to authorized office roles.'
                : 'Safe, confidential channel for institutional staff to report workplace grievances, salary discrepancies, leave anomalies, or propose administrative improvements directly to the Directorate.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link href="/dashboard/leaves">
              <Button
                variant="outline"
                className="h-11 px-5 rounded-2xl font-black text-xs uppercase tracking-wider border-white/20 bg-white/10 hover:bg-white/20 text-white shadow-lg active:scale-95 transition-all"
              >
                <CalendarDays className="h-4 w-4 mr-2 text-sky-300" />
                Leaves & Balance
              </Button>
            </Link>
            {!isBranch && <Button
              onClick={() => setActiveTab('new-ticket')}
              className="h-11 px-5 rounded-2xl font-black text-xs uppercase tracking-wider bg-rose-500 hover:bg-rose-400 text-white shadow-lg active:scale-95 transition-all"
            >
              <PlusCircle className="h-4 w-4 mr-2" />
              Submit Grievance
            </Button>}
          </div>
        </div>
      </div>

      {/* 2. STATS AT A GLANCE */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="rounded-3xl border-slate-200 dark:border-slate-800 shadow-lg bg-white dark:bg-slate-900">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">My Total Tickets</p>
              <h3 className="text-2xl font-black mt-1 text-slate-900 dark:text-white">{tickets.length}</h3>
              <p className="text-[10px] font-bold text-muted-foreground mt-0.5">Recorded on institutional file</p>
            </div>
            <div className="h-12 w-12 rounded-2xl bg-rose-500/15 border border-rose-500/25 flex items-center justify-center text-rose-600 dark:text-rose-400 shrink-0">
              <MessageSquare className="h-6 w-6" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-3xl border-slate-200 dark:border-slate-800 shadow-lg bg-white dark:bg-slate-900">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">In Review / Active</p>
              <h3 className="text-2xl font-black mt-1 text-amber-600 dark:text-amber-400">
                {tickets.filter((t) => t.status === 'Open' || t.status === 'Under Review' || t.status === 'In Progress').length}
              </h3>
              <p className="text-[10px] font-bold text-amber-600 dark:text-amber-400 mt-0.5">Under Directorate review</p>
            </div>
            <div className="h-12 w-12 rounded-2xl bg-amber-500/15 border border-amber-500/25 flex items-center justify-center text-amber-600 dark:text-amber-400 shrink-0">
              <Clock className="h-6 w-6" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-3xl border-slate-200 dark:border-slate-800 shadow-lg bg-white dark:bg-slate-900">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Resolved Tickets</p>
              <h3 className="text-2xl font-black mt-1 text-emerald-600 dark:text-emerald-400">
                {tickets.filter((t) => t.status === 'Resolved' || t.status === 'Closed').length}
              </h3>
              <p className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">Actioned & closed</p>
            </div>
            <div className="h-12 w-12 rounded-2xl bg-emerald-500/15 border border-emerald-500/25 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
              <CheckCircle2 className="h-6 w-6" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-3xl border-slate-200 dark:border-slate-800 shadow-lg bg-white dark:bg-slate-900">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Confidentiality Guarantee</p>
              <h3 className="text-lg font-black mt-1 text-indigo-600 dark:text-indigo-400">Protected</h3>
              <p className="text-[10px] font-bold text-muted-foreground mt-0.5">Direct encrypted channel</p>
            </div>
            <div className="h-12 w-12 rounded-2xl bg-indigo-500/15 border border-indigo-500/25 flex items-center justify-center text-indigo-600 dark:text-indigo-400 shrink-0">
              <Lock className="h-6 w-6" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* 3. MAIN TABS INTERFACE */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-3">
          <TabsList className="bg-slate-100 dark:bg-slate-800/80 p-1 rounded-2xl h-auto gap-1">
            {!isBranch && <TabsTrigger
              value="new-ticket"
              className="rounded-xl font-black text-xs uppercase tracking-wider py-2.5 px-4 data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:shadow-sm flex items-center gap-1.5"
            >
              <PlusCircle className="h-3.5 w-3.5 text-rose-500" />
              <span>Raise Ticket</span>
            </TabsTrigger>}
            <TabsTrigger
              value="my-tickets"
              className="rounded-xl font-black text-xs uppercase tracking-wider py-2.5 px-4 data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:shadow-sm flex items-center gap-1.5"
            >
              <Inbox className="h-3.5 w-3.5 text-indigo-500" />
              <span>{isStaff ? 'My Submitted Tickets' : 'All Institutional Tickets'} ({tickets.length})</span>
            </TabsTrigger>
            <TabsTrigger
              value="guidelines"
              className="rounded-xl font-black text-xs uppercase tracking-wider py-2.5 px-4 data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:shadow-sm flex items-center gap-1.5"
            >
              <LifeBuoy className="h-3.5 w-3.5 text-amber-500" />
              <span>Charter & Redressal Protocol</span>
            </TabsTrigger>
          </TabsList>
        </div>

        {/* TAB 1: RAISE GRIEVANCE / FEEDBACK */}
        {!isBranch && <TabsContent value="new-ticket" className="space-y-6 mt-0">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            <div className="lg:col-span-2">
              <Card className="rounded-[2.5rem] border-slate-200 dark:border-slate-800 shadow-xl bg-white dark:bg-slate-900 overflow-hidden">
                <CardHeader className="p-6 md:p-8 pb-4 border-b border-slate-100 dark:border-slate-800">
                  <div className="flex items-center gap-2 text-rose-600 dark:text-rose-400 font-black text-xs uppercase tracking-wider">
                    <ShieldAlert className="h-4 w-4" />
                    <span>Official Staff Communication</span>
                  </div>
                  <CardTitle className="text-xl md:text-2xl font-black tracking-tight mt-1">
                    Submit Workplace Grievance or Constructive Feedback
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Select the appropriate institutional portal. Your ticket will be routed to that portal for review.
                  </CardDescription>
                </CardHeader>
                <CardContent className="p-6 md:p-8 space-y-6">
                  <form onSubmit={handleSubmit} className="space-y-6">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                      {/* Destination portal */}
                      <div className="space-y-2">
                        <Label className="text-xs font-black uppercase text-slate-700 dark:text-slate-300">Send To Portal</Label>
                        <Select value={targetPortal} onValueChange={setTargetPortal}>
                          <SelectTrigger className="h-11 rounded-xl bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 font-bold text-xs"><SelectValue placeholder="Choose receiving portal" /></SelectTrigger>
                          <SelectContent className="rounded-xl shadow-xl">
                            <SelectItem value="institution">Institution / Branch</SelectItem>
                            <SelectItem value="auditor">Auditor</SelectItem>
                            <SelectItem value="secretary_education">Secretary Education</SelectItem>
                            <SelectItem value="assistant_director">Assistant Director</SelectItem>
                            <SelectItem value="head_office">Head Office</SelectItem>
                            <SelectItem value="developer">Developer</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      {/* Type */}
                      <div className="space-y-2">
                        <Label className="text-xs font-black uppercase text-slate-700 dark:text-slate-300">
                          Communication Nature
                        </Label>
                        <Select value={ticketType} onValueChange={(val: any) => setTicketType(val)}>
                          <SelectTrigger className="h-11 rounded-xl bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 font-bold text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent className="rounded-xl shadow-xl">
                            <SelectItem value="Grievance" className="font-bold text-rose-600">Workplace Grievance</SelectItem>
                            <SelectItem value="Feedback" className="font-bold text-blue-600">Administrative Feedback</SelectItem>
                            <SelectItem value="Payroll Inquiry" className="font-bold text-emerald-600">Payroll / Salary Inquiry</SelectItem>
                            <SelectItem value="Workplace Query" className="font-bold text-amber-600">Leave / Attendance Query</SelectItem>
                            <SelectItem value="Suggestion" className="font-bold text-purple-600">Constructive Suggestion</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      {/* Category */}
                      <div className="space-y-2">
                        <Label className="text-xs font-black uppercase text-slate-700 dark:text-slate-300">
                          Domain Category
                        </Label>
                        <Select value={ticketCategory} onValueChange={(val: any) => setTicketCategory(val)}>
                          <SelectTrigger className="h-11 rounded-xl bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 font-bold text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent className="rounded-xl shadow-xl">
                            <SelectItem value="Salary & Allowances" className="font-bold">Salary & Allowances</SelectItem>
                            <SelectItem value="Leave & Attendance" className="font-bold">Leave & Attendance</SelectItem>
                            <SelectItem value="Workplace Environment" className="font-bold">Workplace Environment</SelectItem>
                            <SelectItem value="Harassment & Safety" className="font-bold text-rose-600">Harassment & Safety</SelectItem>
                            <SelectItem value="Management & Transfer" className="font-bold">Management & Branch Duties</SelectItem>
                            <SelectItem value="IT & Portal System" className="font-bold">IT & Portal System</SelectItem>
                            <SelectItem value="General Suggestion" className="font-bold">General Institutional Suggestion</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      {/* Priority */}
                      <div className="space-y-2">
                        <Label className="text-xs font-black uppercase text-slate-700 dark:text-slate-300">
                          Urgency Level
                        </Label>
                        <Select value={priority} onValueChange={(val: any) => setPriority(val)}>
                          <SelectTrigger className="h-11 rounded-xl bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 font-bold text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent className="rounded-xl shadow-xl">
                            <SelectItem value="Normal" className="font-bold text-slate-700">Normal (72hr SLA)</SelectItem>
                            <SelectItem value="Urgent" className="font-bold text-amber-600">Urgent (24hr SLA)</SelectItem>
                            <SelectItem value="Critical" className="font-bold text-rose-600">Critical Priority</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    {/* Subject */}
                    <div className="space-y-2">
                      <Label className="text-xs font-black uppercase text-slate-700 dark:text-slate-300">
                        Subject / Brief Title <span className="text-rose-500">*</span>
                      </Label>
                      <Input
                        value={subject}
                        onChange={(e) => setSubject(e.target.value)}
                        placeholder="e.g. Leave quota miscalculation for medical absence in November"
                        className="h-12 rounded-xl bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 font-bold text-sm"
                        required
                      />
                    </div>

                    {/* Detailed Description */}
                    <div className="space-y-2">
                      <Label className="text-xs font-black uppercase text-slate-700 dark:text-slate-300">
                        Detailed Statement & Evidence <span className="text-rose-500">*</span>
                      </Label>
                      <Textarea
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        placeholder="State all relevant facts, dates, employee ID numbers, duty orders, or specific requests clearly..."
                        className="min-h-[160px] rounded-2xl bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 font-medium text-sm p-4 resize-none"
                        required
                      />
                    </div>

                    {/* Confidential Anonymous Checkbox */}
                    <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-start gap-3">
                      <input
                        type="checkbox"
                        id="anonymous-check"
                        checked={isAnonymous}
                        onChange={(e) => setIsAnonymous(e.target.checked)}
                        className="mt-1 h-4 w-4 rounded text-rose-600 border-slate-300 focus:ring-rose-500"
                      />
                      <div className="space-y-0.5">
                        <label htmlFor="anonymous-check" className="text-xs font-black text-slate-900 dark:text-white cursor-pointer flex items-center gap-1.5">
                          <Lock className="h-3 w-3 text-rose-500" />
                          <span>Submit Confidentially (Mask Name & Employee Identity)</span>
                        </label>
                        <p className="text-[11px] text-muted-foreground leading-relaxed">
                          Your identity will be masked with &quot;Confidential Staff Member&quot; on the supervisory review console. Only committee conveners will process the resolution.
                        </p>
                      </div>
                    </div>

                    <div className="flex justify-end pt-2">
                      <Button
                        type="submit"
                        size="lg"
                        disabled={isSubmitting || !subject.trim() || !description.trim()}
                        className="h-12 px-8 rounded-2xl font-black text-sm uppercase tracking-wider bg-rose-600 hover:bg-rose-500 text-white shadow-xl active:scale-95 transition-all gap-2"
                      >
                        {isSubmitting ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin" />
                            Dispatching Ticket...
                          </>
                        ) : (
                          <>
                            <Send className="h-4 w-4" />
                            Dispatch Official Ticket
                          </>
                        )}
                      </Button>
                    </div>
                  </form>
                </CardContent>
              </Card>
            </div>

            {/* Sidebar Guidelines & Staff Info */}
            <div className="space-y-6">
              <Card className="rounded-[2.5rem] border-slate-200 dark:border-slate-800 shadow-xl bg-white dark:bg-slate-900 overflow-hidden">
                <CardHeader className="p-6 pb-4 border-b border-slate-100 dark:border-slate-800">
                  <CardTitle className="text-sm font-black uppercase tracking-tight flex items-center gap-2">
                    <UserCheck className="h-4 w-4 text-emerald-500" />
                    <span>Staff Personnel Identification</span>
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-6 space-y-3 text-xs">
                  <div className="flex justify-between items-center py-1.5 border-b border-slate-100 dark:border-slate-800">
                    <span className="text-muted-foreground">Staff Member:</span>
                    <span className="font-bold text-slate-900 dark:text-white">
                      {currentUserProfile?.displayName || currentUser?.displayName || myEmployee?.name || 'Staff Member'}
                    </span>
                  </div>
                  <div className="flex justify-between items-center py-1.5 border-b border-slate-100 dark:border-slate-800">
                    <span className="text-muted-foreground">Designation:</span>
                    <span className="font-bold text-slate-900 dark:text-white">
                      {myEmployee?.designation || currentUserProfile?.designation || 'Institutional Employee'}
                    </span>
                  </div>
                  <div className="flex justify-between items-center py-1.5 border-b border-slate-100 dark:border-slate-800">
                    <span className="text-muted-foreground">Branch Unit:</span>
                    <span className="font-bold text-slate-900 dark:text-white">
                      {currentUserProfile?.branchName || 'SGPC Institutional Unit'}
                    </span>
                  </div>
                  <div className="flex justify-between items-center py-1.5">
                    <span className="text-muted-foreground">Official Staff ID:</span>
                    <span className="font-mono font-bold text-amber-500">
                      {myEmployee?.id || currentUserProfile?.employeeId || '—'}
                    </span>
                  </div>
                </CardContent>
              </Card>

              <Card className="rounded-[2.5rem] border-rose-200/50 dark:border-rose-900/40 shadow-xl bg-gradient-to-br from-rose-50/50 via-white to-pink-50/30 dark:from-slate-900 dark:to-slate-950 overflow-hidden">
                <CardHeader className="p-6 pb-3">
                  <CardTitle className="text-sm font-black uppercase tracking-tight flex items-center gap-2 text-rose-700 dark:text-rose-300">
                    <ShieldAlert className="h-4 w-4" />
                    <span>Redressal Standards</span>
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-6 pt-0 space-y-3 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  <p>
                    • Every grievance is logged with an irreversible tracking index (GRV-YYYY-XXXX).
                  </p>
                  <p>
                    • Urgent and Harassment matters are immediately prioritized to senior Directorate auditors.
                  </p>
                  <p>
                    • Transparent feedback on systemic improvements is reviewed in monthly administrative sessions.
                  </p>
                </CardContent>
              </Card>
            </div>
          </div>
        </TabsContent>}

        {/* TAB 2: MY TICKETS / REGISTER */}
        <TabsContent value="my-tickets" className="space-y-6 mt-0">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3 flex-1">
              <div className="relative flex-1 min-w-[220px] max-w-sm">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  placeholder="Search tickets by ID, subject, category..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-9 h-9 rounded-xl font-bold text-xs bg-slate-50 dark:bg-slate-800 border-none"
                />
              </div>

              {canReviewTickets && (
                <Select value={branchFilter} onValueChange={setBranchFilter}>
                  <SelectTrigger className="h-9 w-52 rounded-xl bg-slate-50 dark:bg-slate-800 border-none font-bold text-xs">
                    <SelectValue placeholder="Branch" />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl shadow-xl">
                    <SelectItem value="all" className="font-bold">All Branches</SelectItem>
                    {branchOptions.map((branch) => (
                      <SelectItem key={branch.id} value={branch.id} className="font-bold">{branch.name}</SelectItem>
                    ))}
                    <SelectItem value="unassigned" className="font-bold text-slate-500">Unassigned / Head Office</SelectItem>
                  </SelectContent>
                </Select>
              )}
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="h-9 w-40 rounded-xl bg-slate-50 dark:bg-slate-800 border-none font-bold text-xs">
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent className="rounded-xl shadow-xl">
                  <SelectItem value="all" className="font-bold">All Statuses</SelectItem>
                  <SelectItem value="Open" className="font-bold text-amber-600">Open</SelectItem>
                  <SelectItem value="Under Review" className="font-bold text-blue-600">Under Review</SelectItem>
                  <SelectItem value="In Progress" className="font-bold text-purple-600">In Progress</SelectItem>
                  <SelectItem value="Resolved" className="font-bold text-emerald-600">Resolved</SelectItem>
                  <SelectItem value="Closed" className="font-bold text-slate-500">Closed</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <Button
              variant="outline"
              size="sm"
              onClick={loadTickets}
              disabled={isLoadingTickets}
              className="h-9 rounded-xl font-bold text-xs"
            >
              {isLoadingTickets ? <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" /> : <Inbox className="h-3.5 w-3.5 mr-1.5 text-primary" />}
              Refresh Registry
            </Button>
          </div>

          <Card className="rounded-[2.5rem] border-slate-200 dark:border-slate-800 shadow-xl bg-white dark:bg-slate-900 overflow-hidden">
            <CardHeader className="p-6 md:p-8 pb-4 border-b border-slate-100 dark:border-slate-800">
              <CardTitle className="text-lg font-black uppercase tracking-tight flex items-center gap-2">
                <Inbox className="h-5 w-5 text-rose-500" />
                <span>Recorded Grievances & Redressal Ledger</span>
              </CardTitle>
              <CardDescription className="text-xs">
                Historical list of submissions, committee status, and formal resolutions.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-6 md:p-8">
              {isLoadingTickets ? (
                <div className="p-12 text-center text-muted-foreground">
                  <Loader2 className="h-8 w-8 mx-auto mb-2 animate-spin text-rose-500 opacity-60" />
                  <p className="text-xs font-bold">Loading grievance register...</p>
                </div>
              ) : filteredTickets.length === 0 ? (
                <div className="p-12 text-center text-muted-foreground rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-dashed">
                  <MessageSquare className="h-10 w-10 mx-auto mb-3 opacity-30 text-rose-500" />
                  <p className="text-sm font-bold text-slate-700 dark:text-slate-300">No records found matching criteria.</p>
                  <p className="text-xs text-muted-foreground mt-1">
                    Use the &quot;Raise Ticket&quot; tab to register a new communication.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {filteredTickets.map((ticket) => (
                    <div
                      key={ticket.id}
                      className="p-5 md:p-6 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 hover:border-rose-500/30 transition-all space-y-3"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div className="space-y-1 max-w-2xl">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-black text-rose-600 dark:text-rose-400">
                              {ticket.ticketNo}
                            </span>
                            <Badge variant="outline" className="text-[10px] font-black uppercase">
                              {ticket.type}
                            </Badge>
                            <Badge variant="secondary" className="text-[10px] font-bold">
                              {ticket.category}
                            </Badge>
                            {ticket.priority === 'Critical' && (
                              <Badge className="bg-rose-500 text-white text-[9px] font-black uppercase">
                                Critical
                              </Badge>
                            )}
                            {ticket.isAnonymous && (
                              <Badge variant="outline" className="text-[9px] font-black border-amber-300 text-amber-700 bg-amber-50">
                                <Lock className="h-2.5 w-2.5 mr-1" /> Confidential
                              </Badge>
                            )}
                          </div>
                          <h4 className="text-base font-black text-slate-900 dark:text-white mt-1">
                            {ticket.subject}
                          </h4>
                          <p className="text-xs text-muted-foreground line-clamp-2 leading-relaxed">
                            {ticket.description}
                          </p>
                          <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-muted-foreground">
                            <span>Logged: {ticket.createdAt ? format(new Date(ticket.createdAt), 'dd MMM yyyy, hh:mm a') : '—'}</span>
                            <span>•</span>
                            <span>Branch: {ticket.branchName}</span>
                            {!ticket.isAnonymous && (
                              <>
                                <span>•</span>
                                <span>Staff: {ticket.staffName}</span>
                              </>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-col items-start sm:items-end gap-2 shrink-0">
                          <Badge
                            className={`text-[10px] font-black uppercase px-2.5 py-0.5 border-none ${
                              ticket.status === 'Resolved' || ticket.status === 'Closed'
                                ? 'bg-emerald-500 text-white'
                                : ticket.status === 'In Progress' || ticket.status === 'Under Review'
                                ? 'bg-blue-600 text-white'
                                : 'bg-amber-500 text-slate-950'
                            }`}
                          >
                            {ticket.status}
                          </Badge>

                          <Button size="sm" variant="outline" onClick={() => setDetailsTicket(ticket)} className="h-8 rounded-xl text-xs font-bold gap-1 mt-1">
                            <Eye className="h-3 w-3" /> View Details
                          </Button>

                          {/* Admin Resolution Trigger */}
                          {canReviewTickets && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setSelectedTicket(ticket);
                                setResolutionStatus(ticket.status);
                                setResolutionRemarks(ticket.adminRemarks || ticket.resolutionSummary || '');
                                setTicketAction('reply');
                                setForwardTarget(({ institution: 'head_office', auditor: 'head_office', head_office: 'secretary_education', secretary_education: 'developer', assistant_director: 'secretary_education', developer: 'developer' } as Record<string, string>)[ticket.targetPortal || 'institution'] || 'head_office');
                                setReplyEvidence([]);
                                setResolveDialogOpen(true);
                              }}
                              className="h-8 rounded-xl text-xs font-bold gap-1 mt-1 border-rose-200 dark:border-rose-900"
                            >
                              <ShieldCheck className="h-3 w-3 text-rose-500" />
                              Take Action
                            </Button>
                          )}
                        </div>
                      </div>

                      {/* Official response and supporting evidence */}
                      {(ticket.adminRemarks || ticket.resolutionSummary || ticket.replyAttachments?.length) && (
                        <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/40 text-xs space-y-2">
                          <div className="flex items-center gap-1.5 font-bold text-emerald-800 dark:text-emerald-300">
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                            <span>Official Feedback / Solution:</span>
                            {ticket.resolvedBy && <span className="font-normal opacity-80">(by {ticket.resolvedBy})</span>}
                          </div>
                          {(ticket.adminRemarks || ticket.resolutionSummary) && <p className="text-slate-700 dark:text-slate-300 leading-relaxed font-medium whitespace-pre-wrap">{ticket.adminRemarks || ticket.resolutionSummary}</p>}
                          {!!ticket.replyAttachments?.length && <div className="space-y-1"><p className="font-bold">Supporting documents / evidence</p>{ticket.replyAttachments.map((file, index) => <a key={index} href={file.url} target="_blank" rel="noreferrer" className="flex items-center gap-2 text-indigo-700 dark:text-indigo-300 underline"><FileText className="h-3.5 w-3.5" />{file.name}</a>)}</div>}
                        </div>
                      )}
                      {/* Legacy resolution summary banner if present */}
                      {false && (ticket.adminRemarks || ticket.resolutionSummary) && (
                        <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/40 text-xs space-y-1">
                          <div className="flex items-center gap-1.5 font-bold text-emerald-800 dark:text-emerald-300">
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                            <span>Directorate Resolution / Remarks:</span>
                            {ticket.resolvedBy && <span className="font-normal opacity-80">(by {ticket.resolvedBy})</span>}
                          </div>
                          <p className="text-slate-700 dark:text-slate-300 leading-relaxed font-medium">
                            {ticket.adminRemarks || ticket.resolutionSummary}
                          </p>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 3: GUIDELINES & PROTOCOL */}
        <TabsContent value="guidelines" className="space-y-6 mt-0">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <Card className="rounded-[2.5rem] border-slate-200 dark:border-slate-800 shadow-xl bg-white dark:bg-slate-900 p-8 space-y-4">
              <div className="h-12 w-12 rounded-2xl bg-rose-500/15 flex items-center justify-center text-rose-600">
                <LifeBuoy className="h-6 w-6" />
              </div>
              <h3 className="text-lg font-black uppercase tracking-tight">Staff Redressal Charter</h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                The Shiromani Gurdwara Parbandhak Committee guarantees that every employee, counter clerk, sevadar, teacher, and administrator has an uninhibited, non-retaliatory channel to report legitimate grievances or process difficulties.
              </p>
              <div className="space-y-2 pt-2 text-xs">
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 font-medium">
                  <strong>1. Zero Retaliation Policy:</strong> Submissions made in good faith shall under no circumstance impact annual increments, appraisals, or duties.
                </div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 font-medium">
                  <strong>2. Resolution Timeframes:</strong> Standard tickets are assessed within 72 hours; critical or safety items within 24 hours.
                </div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 font-medium">
                  <strong>3. Right to Escalate:</strong> If unsatisfied with branch outcomes, tickets are reviewable by the Chief System Architect and General Secretary.
                </div>
              </div>
            </Card>

            <Card className="rounded-[2.5rem] border-slate-200 dark:border-slate-800 shadow-xl bg-white dark:bg-slate-900 p-8 space-y-4">
              <div className="h-12 w-12 rounded-2xl bg-indigo-500/15 flex items-center justify-center text-indigo-600">
                <Mail className="h-6 w-6" />
              </div>
              <h3 className="text-lg font-black uppercase tracking-tight">Technical Escalation Desk</h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                For urgent portal bugs, database synchronization errors, or biometric machine anomalies, contact the technical authority directly.
              </p>
              <div className="p-5 rounded-2xl bg-indigo-50 dark:bg-indigo-950/20 border border-indigo-200 dark:border-indigo-900 space-y-2 text-xs">
                <p className="font-bold text-indigo-900 dark:text-indigo-200">Prabhjot Singh</p>
                <p className="text-muted-foreground">Chief System Architect & Technology Director</p>
                <p className="font-mono text-indigo-600 dark:text-indigo-400">prabhjotsinghmusic@gmail.com</p>
              </div>
            </Card>
          </div>
        </TabsContent>
      </Tabs>

      <Dialog open={Boolean(detailsTicket)} onOpenChange={(open) => { if (!open) setDetailsTicket(null); }}>
        <DialogContent className="sm:max-w-lg rounded-3xl p-6">
          <DialogHeader>
            <DialogTitle className="text-lg font-black">Grievance Details</DialogTitle>
            <DialogDescription className="text-xs">Read-only record view. Branch users can inspect records but cannot edit or resolve them.</DialogDescription>
          </DialogHeader>
          {detailsTicket && <div className="space-y-3 py-2 text-sm">
            <div className="flex flex-wrap gap-2"><Badge variant="outline">{detailsTicket.ticketNo}</Badge><Badge variant="secondary">{detailsTicket.status}</Badge><Badge variant="outline">{detailsTicket.priority}</Badge></div>
            <div><p className="text-xs text-muted-foreground">Subject</p><p className="font-semibold">{detailsTicket.subject}</p></div>
            <div><p className="text-xs text-muted-foreground">Description</p><p className="whitespace-pre-wrap break-words">{detailsTicket.description}</p></div>
            <div className="grid grid-cols-2 gap-3">
              <div><p className="text-xs text-muted-foreground">Type / Category</p><p>{detailsTicket.type} · {detailsTicket.category}</p></div>
              <div><p className="text-xs text-muted-foreground">Branch</p><p>{detailsTicket.branchName || '—'}</p></div>
              <div><p className="text-xs text-muted-foreground">Submitted</p><p>{detailsTicket.createdAt ? format(new Date(detailsTicket.createdAt), 'dd MMM yyyy, hh:mm a') : '—'}</p></div>
              {!detailsTicket.isAnonymous && <div><p className="text-xs text-muted-foreground">Submitted by</p><p>{detailsTicket.staffName || '—'}</p></div>}
            </div>
            {(detailsTicket.adminRemarks || detailsTicket.resolutionSummary) && <div className="rounded-xl border p-3 space-y-1"><p className="text-xs font-bold">Official Reply / Solution</p><p className="whitespace-pre-wrap">{detailsTicket.adminRemarks || detailsTicket.resolutionSummary}</p></div>}
            {!!detailsTicket.replyAttachments?.length && <div className="space-y-1"><p className="text-xs font-bold">Supporting documents</p>{detailsTicket.replyAttachments.map((file, index) => <a key={index} href={file.url} target="_blank" rel="noreferrer" className="flex items-center gap-2 text-indigo-600 underline"><FileText className="h-3.5 w-3.5" />{file.name}</a>)}</div>}
          </div>}
          <DialogFooter><Button variant="outline" onClick={() => setDetailsTicket(null)} className="rounded-xl">Close</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      {/* RESOLUTION DIALOG (FOR ADMINS / MANAGERS) */}
      <Dialog open={resolveDialogOpen} onOpenChange={setResolveDialogOpen}>
        <DialogContent className="sm:max-w-md rounded-3xl p-6">
          <DialogHeader>
            <DialogTitle className="text-lg font-black uppercase">
              Action Ticket {selectedTicket?.ticketNo}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Reply to the staff member, update the ticket status, or forward it to a higher authority.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="flex gap-2">
              <Button type="button" size="sm" variant={ticketAction === 'reply' ? 'default' : 'outline'} onClick={() => setTicketAction('reply')} className="rounded-xl">Reply / Update</Button>
              <Button type="button" size="sm" variant={ticketAction === 'forward' ? 'default' : 'outline'} onClick={() => setTicketAction('forward')} className="rounded-xl">Forward Higher</Button>
            </div>
            {ticketAction === 'forward' && <div className="space-y-2">
              <Label className="text-xs font-bold uppercase">Forward To</Label>
              <Select value={forwardTarget} onValueChange={setForwardTarget}>
                <SelectTrigger className="rounded-xl font-bold text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="head_office">Head Office</SelectItem>
                  <SelectItem value="secretary_education">Secretary Education</SelectItem>
                  <SelectItem value="assistant_director">Assistant Director</SelectItem>
                  <SelectItem value="developer">Developer / Central Authority</SelectItem>
                </SelectContent>
              </Select>
            </div>}
            {ticketAction === 'reply' && <div className="space-y-2">
            <div className="space-y-2">
              <Label className="text-xs font-bold uppercase">Update Status</Label>
              <Select value={resolutionStatus} onValueChange={(v: any) => setResolutionStatus(v)}>
                <SelectTrigger className="rounded-xl font-bold text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-xl shadow-xl">
                  <SelectItem value="Open" className="font-bold text-amber-600">Open</SelectItem>
                  <SelectItem value="Under Review" className="font-bold text-blue-600">Under Review</SelectItem>
                  <SelectItem value="In Progress" className="font-bold text-purple-600">In Progress</SelectItem>
                  <SelectItem value="Resolved" className="font-bold text-emerald-600">Resolved</SelectItem>
                  <SelectItem value="Closed" className="font-bold text-slate-500">Closed</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label className="text-xs font-bold uppercase">Official Reply / Feedback & Proposed Solution *</Label>
              <Textarea
                value={resolutionRemarks}
                onChange={(e) => setResolutionRemarks(e.target.value)}
                placeholder="Explain the feedback, action taken, proposed solution, or next steps..."
                className="rounded-xl font-medium text-xs min-h-[100px] resize-none"
              />
            </div>
            </div>}
            <div className="space-y-2">
              <Label htmlFor="feedback-reply-evidence" className="text-xs font-bold uppercase">Attach Documents / Evidence (optional)</Label>
              <Input
                id="feedback-reply-evidence"
                type="file"
                multiple
                accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.xls,.xlsx,.txt"
                onChange={(e) => setReplyEvidence(Array.from(e.target.files || []).slice(0, 5))}
                className="rounded-xl text-xs"
              />
              <p className="text-[11px] text-muted-foreground">Up to 5 files, 10 MB each. PDF, images, Word, Excel, or text files.</p>
              {replyEvidence.length > 0 && <ul className="space-y-1 text-xs">{replyEvidence.map((file, index) => <li key={index} className="flex items-center gap-2"><FileText className="h-3.5 w-3.5" />{file.name} <button type="button" className="text-rose-600 underline" onClick={() => setReplyEvidence((files) => files.filter((_, i) => i !== index))}>Remove</button></li>)}</ul>}
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button variant="outline" size="sm" onClick={() => setResolveDialogOpen(false)} className="rounded-xl font-bold">
              Cancel
            </Button>
            <Button
              size="sm"
              onClick={handleUpdateStatus}
              disabled={isUpdatingStatus}
              className="rounded-xl font-black bg-rose-600 hover:bg-rose-500 text-white"
            >
              {isUpdatingStatus ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : <CheckCircle2 className="h-4 w-4 mr-1" />}
              {ticketAction === 'forward' ? 'Forward Ticket' : 'Send Reply & Save'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
