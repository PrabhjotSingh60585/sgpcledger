'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { useData } from '@/context/data-context';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Separator } from '@/components/ui/separator';
import {
  Ticket,
  Lightbulb,
  Bug,
  MessageSquare,
  Send,
  Loader2,
  CheckCircle2,
  Clock,
  Mail,
  Phone,
  ShieldCheck,
  LifeBuoy,
  HelpCircle,
  Sparkles,
  AlertCircle,
  RefreshCw
} from 'lucide-react';
import { getStaffFeedbacks, saveStaffFeedback } from '@/lib/feedback-store';
import type { FeedbackCategory, FeedbackPriority, StaffFeedback } from '@/lib/types';

// Help Desk tickets are stored in the same queue the Developer Desk reads, so a
// ticket is never just "sent to the developer" — it lands there and is answered
// with an action + reply that comes back to the submitter.
const TICKET_CATEGORY_MAP: Record<SupportTicketItem['category'], FeedbackCategory> = {
  issue: 'Institutional Issue',
  feedback: 'Suggestion / Improvement',
  feature_idea: 'Developer Feedback / Suggestion',
  priority_ticket: 'Institutional Issue',
};

const TICKET_PRIORITY_MAP: Record<SupportTicketItem['urgency'], FeedbackPriority> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  critical: 'Urgent',
};

interface SupportTicketItem {
  id: string;
  category: 'issue' | 'feedback' | 'feature_idea' | 'priority_ticket';
  subject: string;
  description: string;
  urgency: 'low' | 'medium' | 'high' | 'critical';
  userName: string;
  userEmail: string;
  branchId: string;
  createdAt: string;
  status: 'Open' | 'In Progress' | 'Resolved';
}

export default function HelpDeskPage() {
  const { currentUser, currentUserProfile, currentBranchId } = useData();
  const { toast } = useToast();

  const [category, setCategory] = React.useState<'issue' | 'feedback' | 'feature_idea' | 'priority_ticket'>('issue');
  const [urgency, setUrgency] = React.useState<'low' | 'medium' | 'high' | 'critical'>('medium');
  const [subject, setSubject] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [moduleName, setModuleName] = React.useState('General System');
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  // Stored submitted tickets history in local storage for transparency
  const [ticketHistory, setTicketHistory] = React.useState<SupportTicketItem[]>([]);
  // Developer Desk answers, keyed by ticket reference
  const [replies, setReplies] = React.useState<Record<string, StaffFeedback>>({});
  const [isLoadingReplies, setIsLoadingReplies] = React.useState(false);

  const loadReplies = React.useCallback(async () => {
    setIsLoadingReplies(true);
    try {
      const all = await getStaffFeedbacks();
      const mine: Record<string, StaffFeedback> = {};
      all
        .filter((item) => item.source === 'help_desk' || item.ticketRef)
        .forEach((item) => {
          mine[item.ticketRef || item.id] = item;
        });
      setReplies(mine);
    } catch (err) {
      console.warn('[Help Desk] Could not load developer replies:', err);
    } finally {
      setIsLoadingReplies(false);
    }
  }, []);

  React.useEffect(() => {
    try {
      const stored = localStorage.getItem('sgpc_developer_support_tickets');
      if (stored) {
        setTicketHistory(JSON.parse(stored));
      }
    } catch (_) {}
    void loadReplies();
  }, [loadReplies]);

  const handleSubmitTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !description.trim()) {
      toast({
        title: 'Missing Details',
        description: 'Please provide both a subject and full description for the developer.',
        variant: 'destructive',
      });
      return;
    }

    setIsSubmitting(true);
    const newTicket: SupportTicketItem = {
      id: `TKT-${Date.now().toString().slice(-6)}`,
      category,
      subject: subject.trim(),
      description: `[Module: ${moduleName}] ${description.trim()}`,
      urgency,
      userName: currentUserProfile?.displayName || currentUser?.displayName || 'Institutional User',
      userEmail: currentUserProfile?.email || currentUser?.email || 'user@sgpcledger.org',
      branchId: currentBranchId || currentUserProfile?.branchId || 'SGPC Ledger Central',
      createdAt: new Date().toISOString(),
      status: 'Open',
    };

    try {
      const updated = [newTicket, ...ticketHistory];
      setTicketHistory(updated);
      localStorage.setItem('sgpc_developer_support_tickets', JSON.stringify(updated));

      // Register the ticket in the Developer Desk queue so it can be answered
      // with a real action, not only forwarded.
      try {
        await saveStaffFeedback({
          id: newTicket.id,
          staffUserId: currentUser?.uid || currentUserProfile?.uid || 'anonymous',
          staffName: newTicket.userName,
          staffEmail: newTicket.userEmail,
          branchId: newTicket.branchId,
          branchName: currentUserProfile?.branchName || 'Institution Branch',
          submitterRole: String(currentUserProfile?.role || 'staff'),
          category: TICKET_CATEGORY_MAP[category],
          priority: TICKET_PRIORITY_MAP[urgency],
          subject: newTicket.subject,
          description: newTicket.description,
          status: 'Pending',
          ticketRef: newTicket.id,
          source: 'help_desk',
          createdAt: newTicket.createdAt,
          updatedAt: newTicket.createdAt,
        });
        await loadReplies();
      } catch (queueError) {
        console.warn('[Help Desk] Could not queue ticket in the Developer Desk:', queueError);
      }

      toast({
        title: 'Ticket Queued in Developer Desk',
        description: `Ticket ${newTicket.id} is now in the developer queue. The resolution action and reply will appear against this ticket.`,
      });

      setSubject('');
      setDescription('');
    } catch (err: unknown) {
      toast({
        title: 'Submission Warning',
        description: (err instanceof Error ? err.message : String(err)) || 'Could not save ticket.',
        variant: 'destructive',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-10 animate-in fade-in duration-500 max-w-[1600px] mx-auto text-slate-900 pb-12">
      {/* Page Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6 pb-2 border-b border-slate-200/60 dark:border-white/10">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400 font-black uppercase tracking-[0.2em] text-[10px]">
            <LifeBuoy className="h-4 w-4" />
            Developer Support Hub & Technical Desk
          </div>
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight text-slate-900 dark:text-white">
            Help Desk & Developer Feedback
          </h1>
          <p className="text-muted-foreground font-medium text-sm sm:text-base max-w-3xl">
            Report bugs, raise institutional support tickets, submit architectural ideas, and get direct assistance from lead architect Prabhjot Singh.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Badge variant="outline" className="h-10 px-4 rounded-xl border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300 font-black text-xs uppercase tracking-wider flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-500" />
            Direct Developer Channel
          </Badge>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-10">
        {/* Left Column: Ticket Dispatch Desk */}
        <div className="xl:col-span-2 space-y-8">
          <Card className="rounded-[2.5rem] border-2 border-amber-500/20 shadow-xl overflow-hidden bg-white/80 dark:bg-slate-900/80 backdrop-blur-md">
            <CardHeader className="bg-gradient-to-r from-amber-500/10 via-amber-500/5 to-transparent p-8 border-b border-amber-500/10">
              <div className="flex items-center justify-between">
                <div className="space-y-1">
                  <CardTitle className="text-2xl font-black flex items-center gap-3 text-slate-900 dark:text-white">
                    <Ticket className="h-6 w-6 text-amber-600" />
                    Raise Developer Ticket / Feedback
                  </CardTitle>
                  <CardDescription className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Direct entry into developer maintenance queue
                  </CardDescription>
                </div>
                <div className="h-12 w-12 rounded-2xl bg-amber-500/10 flex items-center justify-center text-amber-600">
                  <Sparkles className="h-6 w-6" />
                </div>
              </div>
            </CardHeader>

            <CardContent className="p-8 space-y-6">
              <form onSubmit={handleSubmitTicket} className="space-y-6">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {/* Category Selection */}
                  <div className="space-y-2">
                    <Label className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
                      Request Type
                    </Label>
                    <Select value={category} onValueChange={(val: any) => setCategory(val)}>
                      <SelectTrigger className="h-12 rounded-2xl bg-muted/20 border-2 font-bold text-xs">
                        <SelectValue placeholder="Select Category" />
                      </SelectTrigger>
                      <SelectContent className="rounded-2xl">
                        <SelectItem value="issue" className="font-semibold text-xs">
                          <div className="flex items-center gap-2">
                            <Bug className="h-4 w-4 text-rose-500" />
                            <span>System Issue / Bug</span>
                          </div>
                        </SelectItem>
                        <SelectItem value="feedback" className="font-semibold text-xs">
                          <div className="flex items-center gap-2">
                            <MessageSquare className="h-4 w-4 text-blue-500" />
                            <span>Operational Feedback</span>
                          </div>
                        </SelectItem>
                        <SelectItem value="feature_idea" className="font-semibold text-xs">
                          <div className="flex items-center gap-2">
                            <Lightbulb className="h-4 w-4 text-amber-500" />
                            <span>New Idea / Feature Request</span>
                          </div>
                        </SelectItem>
                        <SelectItem value="priority_ticket" className="font-semibold text-xs">
                          <div className="flex items-center gap-2">
                            <Ticket className="h-4 w-4 text-purple-500" />
                            <span>Urgent Priority Support</span>
                          </div>
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Urgency */}
                  <div className="space-y-2">
                    <Label className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
                      Priority Level
                    </Label>
                    <Select value={urgency} onValueChange={(val: any) => setUrgency(val)}>
                      <SelectTrigger className="h-12 rounded-2xl bg-muted/20 border-2 font-bold text-xs">
                        <SelectValue placeholder="Select Urgency" />
                      </SelectTrigger>
                      <SelectContent className="rounded-2xl">
                        <SelectItem value="low" className="font-semibold text-xs text-slate-600">Low (Routine)</SelectItem>
                        <SelectItem value="medium" className="font-semibold text-xs text-blue-600">Medium (Standard)</SelectItem>
                        <SelectItem value="high" className="font-semibold text-xs text-amber-600">High (Action Needed)</SelectItem>
                        <SelectItem value="critical" className="font-semibold text-xs text-rose-600 font-bold">Critical (Workflow Blocker)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Module Name */}
                  <div className="space-y-2">
                    <Label className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
                      Affected Slide / Module
                    </Label>
                    <Input
                      value={moduleName}
                      onChange={(e) => setModuleName(e.target.value)}
                      placeholder="e.g. Accounting, Salary, BRS, Fees"
                      className="h-12 rounded-2xl bg-muted/20 border-2 font-bold text-xs"
                    />
                  </div>
                </div>

                {/* Subject */}
                <div className="space-y-2">
                  <Label className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
                    Subject / Title
                  </Label>
                  <Input
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="Briefly summarize the issue, suggestion or idea..."
                    className="h-12 rounded-2xl bg-muted/20 border-2 font-bold text-sm"
                    required
                  />
                </div>

                {/* Description */}
                <div className="space-y-2">
                  <Label className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
                    Detailed Explanation & Steps to Reproduce
                  </Label>
                  <Textarea
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Provide full details: what happened, what was expected, relevant account/voucher IDs or your suggestion..."
                    className="min-h-[160px] rounded-2xl bg-muted/20 border-2 p-4 font-medium text-sm resize-none focus-visible:ring-amber-500"
                    required
                  />
                </div>

                <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-2">
                  <div className="text-[11px] font-medium text-muted-foreground flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-amber-600" />
                    <span>Average response & resolution time: 2–6 hours</span>
                  </div>
                  <Button
                    type="submit"
                    disabled={isSubmitting || !subject.trim() || !description.trim()}
                    className="w-full sm:w-auto px-8 h-12 rounded-2xl bg-gradient-to-r from-amber-500 via-amber-600 to-amber-700 hover:from-amber-600 hover:to-amber-800 text-white font-black text-xs uppercase tracking-wider shadow-lg shadow-amber-500/20 active:scale-95 transition-all gap-2"
                  >
                    {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                    Dispatch Ticket to Developer
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          {/* Ticket Queue / History */}
          <Card className="rounded-[2.5rem] border-2 border-slate-200/60 dark:border-white/10 shadow-lg overflow-hidden bg-white/60 dark:bg-slate-900/60 backdrop-blur-md">
            <CardHeader className="p-6 pb-4 border-b border-slate-100 dark:border-white/5 flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-lg font-black tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
                  <Clock className="h-4 w-4 text-amber-600" />
                  Your Dispatched Tickets & Ideas ({ticketHistory.length})
                </CardTitle>
                <CardDescription className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                  History of reported technical issues and proposals
                </CardDescription>
              </div>
              <div className="flex items-center gap-1">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => void loadReplies()}
                  disabled={isLoadingReplies}
                  className="text-[10px] font-bold uppercase text-muted-foreground hover:text-emerald-600 gap-1.5"
                >
                  <RefreshCw className={`h-3 w-3 ${isLoadingReplies ? 'animate-spin' : ''}`} />
                  Developer Replies
                </Button>
                {ticketHistory.length > 0 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      localStorage.removeItem('sgpc_developer_support_tickets');
                      setTicketHistory([]);
                    }}
                    className="text-[10px] font-bold uppercase text-muted-foreground hover:text-rose-500"
                  >
                    Clear History
                  </Button>
                )}
              </div>
            </CardHeader>
            <CardContent className="p-6">
              {ticketHistory.length === 0 ? (
                <div className="py-12 text-center space-y-3">
                  <div className="h-12 w-12 rounded-2xl bg-muted/40 mx-auto flex items-center justify-center text-muted-foreground">
                    <CheckCircle2 className="h-6 w-6 text-emerald-500" />
                  </div>
                  <p className="text-sm font-bold text-slate-700 dark:text-slate-300">No Open Technical Issues</p>
                  <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                    Use the form above to log bug reports, custom calculation requirements, or feature suggestions.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {ticketHistory.map((t) => (
                    <div
                      key={t.id}
                      className="p-4 rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-white/10 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[10px] font-black text-amber-600 bg-amber-500/10 px-2 py-0.5 rounded-md">
                            {t.id}
                          </span>
                          <Badge variant="secondary" className="text-[9px] font-black uppercase">
                            {t.category.replace('_', ' ')}
                          </Badge>
                          <span className="text-[10px] font-bold text-muted-foreground">
                            {new Date(t.createdAt).toLocaleDateString()}
                          </span>
                        </div>
                        <h4 className="text-sm font-black text-slate-900 dark:text-white truncate">
                          {t.subject}
                        </h4>
                        <p className="text-xs text-muted-foreground line-clamp-2">
                          {t.description}
                        </p>

                        {(() => {
                          const reply = replies[t.id];
                          if (!reply) return null;
                          const replyStatus = reply.status;
                          return (
                            <div
                              className={`mt-2 rounded-xl border p-3 text-[11px] font-medium ${
                                replyStatus === 'Resolved'
                                  ? 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-950/30 dark:text-emerald-200'
                                  : replyStatus === 'Dismissed'
                                  ? 'border-slate-300 bg-slate-50 text-slate-700 dark:border-white/10 dark:bg-slate-800 dark:text-slate-200'
                                  : 'border-blue-300 bg-blue-50 text-blue-900 dark:border-blue-500/30 dark:bg-blue-950/30 dark:text-blue-200'
                              }`}
                            >
                              <div className="flex flex-wrap items-center gap-2 text-[9px] font-black uppercase tracking-wide">
                                <span>Developer Desk · {reply.resolutionAction || replyStatus}</span>
                                {reply.respondedBy && <span className="opacity-70">by {reply.respondedBy}</span>}
                                {reply.respondedAt && (
                                  <span className="opacity-70">{new Date(reply.respondedAt).toLocaleString('en-IN')}</span>
                                )}
                              </div>
                              {reply.adminResponse && (
                                <p className="mt-1 leading-relaxed">{reply.adminResponse}</p>
                              )}
                            </div>
                          );
                        })()}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <Badge
                          className={
                            t.urgency === 'critical'
                              ? 'bg-rose-500 text-white'
                              : t.urgency === 'high'
                              ? 'bg-amber-500 text-white'
                              : 'bg-blue-500/10 text-blue-700 border border-blue-500/30'
                          }
                        >
                          {t.urgency.toUpperCase()}
                        </Badge>
                        <Badge
                          className={
                            (replies[t.id]?.status || t.status) === 'Resolved'
                              ? 'bg-emerald-600 text-white'
                              : (replies[t.id]?.status || t.status) === 'Dismissed'
                              ? 'bg-slate-600 text-white'
                              : (replies[t.id]?.status || t.status) === 'In Review'
                              ? 'bg-blue-600 text-white'
                              : 'bg-amber-500 text-white'
                          }
                        >
                          {replies[t.id]?.status || t.status}
                        </Badge>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Developer Direct Profile & SLA */}
        <div className="space-y-6">
          <Card className="rounded-[2.5rem] border-2 border-primary/10 shadow-2xl overflow-hidden bg-white/70 dark:bg-slate-900/70 backdrop-blur-md">
            <CardHeader className="p-8 pb-4">
              <div className="flex items-center gap-5">
                <Avatar className="h-18 w-18 border-4 border-amber-500/40 shadow-xl">
                  <AvatarFallback className="bg-gradient-to-br from-amber-500 via-amber-600 to-amber-800 text-white font-black text-2xl">
                    PS
                  </AvatarFallback>
                </Avatar>
                <div>
                  <CardTitle className="text-2xl font-black tracking-tight text-slate-900 dark:text-white">
                    Prabhjot Singh
                  </CardTitle>
                  <p className="text-[10px] font-black uppercase tracking-[0.2em] text-amber-600 mt-1">
                    Lead System Architect & Developer
                  </p>
                </div>
              </div>
              <Separator className="mt-6" />
            </CardHeader>

            <CardContent className="p-8 pt-2 space-y-6">
              <div className="space-y-4 text-xs">
                <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex gap-3 items-start">
                  <ShieldCheck className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-black uppercase tracking-wider text-amber-900 dark:text-amber-200">
                      Dedicated Institution Support
                    </p>
                    <p className="text-muted-foreground mt-0.5 leading-relaxed font-medium">
                      All tickets are routed directly to the developer for speedy code patches and schema updates.
                    </p>
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-muted/30 border border-slate-200 dark:border-white/10 flex gap-3 items-start">
                  <CheckCircle2 className="h-5 w-5 text-emerald-500 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-black uppercase tracking-wider text-slate-900 dark:text-white">
                      Custom Accounting Rules
                    </p>
                    <p className="text-muted-foreground mt-0.5 leading-relaxed font-medium">
                      Request custom SGPC Ledger budget proforma heads, salary allowances, or BRS reconciliation rules.
                    </p>
                  </div>
                </div>
              </div>

              <div className="space-y-3 pt-2">
                <a
                  href="mailto:prabhjotsinghmusic@gmail.com?subject=SGPC Ledger%20Ledger%20Technical%20Inquiry"
                  className="flex items-center gap-3 p-3.5 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/10 hover:border-amber-500/50 transition-all font-bold text-xs"
                >
                  <Mail className="h-4 w-4 text-amber-600" />
                  <span className="truncate">prabhjotsinghmusic@gmail.com</span>
                </a>

                <a
                  href="tel:6239760585"
                  className="flex items-center gap-3 p-3.5 rounded-2xl bg-gradient-to-r from-amber-500/10 via-amber-500/20 to-transparent border border-amber-500/30 hover:border-amber-500 transition-all font-black text-xs text-amber-800 dark:text-amber-300"
                >
                  <Phone className="h-4 w-4 text-amber-600" />
                  <span>Call Direct: +91 62397-60585</span>
                </a>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
