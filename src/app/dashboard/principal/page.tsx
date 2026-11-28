'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { AdminInstitutionalReadDesk } from '@/components/dashboard/admin-institutional-read-desk';
import { AuditObjectionsDesk } from '@/components/audit/audit-objections-desk';
import { useToast } from '@/hooks/use-toast';
import { GraduationCap, RefreshCw, ShieldCheck, ShieldAlert, Clock, FileText, CheckCircle2, XCircle, CornerUpLeft, Wallet, Users, ShoppingCart, ReceiptText, ArrowUpRight, ClipboardList } from 'lucide-react';
import type { ApprovalRequest } from '@/lib/types';
import { resolvePortalId } from '@/lib/portal-registry';
import {
  filterPrincipalBranchRequests,
  countRequestsReviewedByPrincipal,
  validatePrincipalDecisionReason,
  getApprovalThresholdDescription,
} from '@/lib/principal-governance-service';

const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 });

export default function PrincipalPortalPage() {
  const router = useRouter();
  const { toast } = useToast();
  const { currentUser, currentUserProfile, approvalRequests = [], processApprovalAction } = useData();
  const [comments, setComments] = React.useState<Record<string, string>>({});
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [activeTab, setActiveTab] = React.useState('overview');

  const isPrincipal = resolvePortalId(currentUserProfile?.role) === 'principal';
  React.useEffect(() => {
    if (currentUserProfile && !isPrincipal) {
      toast({ title: 'Access restricted', description: 'The Principal Portal requires an assigned Principal role.', variant: 'destructive' });
      router.replace('/dashboard');
    }
  }, [currentUserProfile, isPrincipal, router, toast]);

  const allRequests = React.useMemo(
    () =>
      filterPrincipalBranchRequests(
        approvalRequests as ApprovalRequest[],
        currentUserProfile?.branchId
      )
        .slice()
        .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || ''))),
    [approvalRequests, currentUserProfile?.branchId]
  );

  const pending = React.useMemo(() => allRequests
    .filter((request) => request.status === 'Pending' && (request.approvalStage || 'principal') === 'principal'), [allRequests]);

  const awaitingOtherStages = React.useMemo(() => allRequests.filter((request) =>
    request.status === 'Pending' && (request.approvalStage || 'principal') !== 'principal'), [allRequests]);
  const completedReviewsCount = React.useMemo(
    () => countRequestsReviewedByPrincipal(allRequests, currentUser?.uid),
    [allRequests, currentUser?.uid]
  );
  const moduleCounts = React.useMemo(() => {
    const counts = new Map<string, number>();
    pending.forEach((request) => counts.set(request.module || 'Other', (counts.get(request.module || 'Other') || 0) + 1));
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [pending]);

  const act = async (request: ApprovalRequest, action: 'Approved' | 'Rejected' | 'Sent Back') => {
    const reasonCheck = validatePrincipalDecisionReason(action, comments[request.id] || '');
    if (!reasonCheck.valid) {
      toast({
        title: 'Reason required',
        description: reasonCheck.error,
        variant: 'destructive',
      });
      return;
    }
    setBusyId(request.id);
    try {
      await processApprovalAction(request.id, action, comments[request.id] || '');
      toast({ title: action === 'Approved' ? 'Forwarded to Auditor/Admin' : action === 'Rejected' ? 'Submission rejected' : 'Returned to previous stage',
        description: action === 'Approved' ? 'The submission is now awaiting Auditor/Admin verification.' : 'The approval history has been updated.' });
      setComments((previous) => ({ ...previous, [request.id]: '' }));
    } catch (error) {
      toast({ title: 'Action not completed', description: error instanceof Error ? error.message : 'You may not be authorized for this approval stage.', variant: 'destructive' });
    } finally {
      setBusyId(null);
    }
  };

  if (!currentUser || !currentUserProfile || !isPrincipal) {
    return <div className="p-8 text-sm text-muted-foreground">Verifying Principal Portal access…</div>;
  }

  return (
    <main className="min-h-screen space-y-6 p-4 md:p-8">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="rounded-2xl bg-violet-100 p-3 text-violet-700 dark:bg-violet-950 dark:text-violet-300"><GraduationCap className="h-7 w-7" /></div>
          <div>
            <h1 className="text-2xl font-black tracking-tight">Principal Portal</h1>
            <p className="text-sm text-muted-foreground">Review branch submissions before Auditor/Admin verification.</p>
          </div>
        </div>
        <Button variant="outline" onClick={() => router.refresh()}><RefreshCw className="mr-2 h-4 w-4" />Refresh</Button>
      </header>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="transition-shadow hover:shadow-md"><CardHeader className="pb-2"><CardDescription className="flex items-center gap-2"><Clock className="h-4 w-4" />Awaiting Principal</CardDescription><CardTitle className="text-3xl tabular-nums">{pending.length}</CardTitle></CardHeader><CardContent className="text-xs text-muted-foreground">Needs your review now</CardContent></Card>
        <Card className="transition-shadow hover:shadow-md"><CardHeader className="pb-2"><CardDescription className="flex items-center gap-2"><ShieldCheck className="h-4 w-4" />Other Approval Stages</CardDescription><CardTitle className="text-3xl tabular-nums">{awaitingOtherStages.length}</CardTitle></CardHeader><CardContent className="text-xs text-muted-foreground">Awaiting Auditor or Secretary stage</CardContent></Card>
        <Card className="transition-shadow hover:shadow-md"><CardHeader className="pb-2"><CardDescription className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4" />Reviewed By You</CardDescription><CardTitle className="text-3xl tabular-nums">{completedReviewsCount}</CardTitle></CardHeader><CardContent className="text-xs text-muted-foreground">Decisions recorded by Principal</CardContent></Card>
        <Card className="transition-shadow hover:shadow-md"><CardHeader className="pb-2"><CardDescription className="flex items-center gap-2"><ReceiptText className="h-4 w-4" />Bill Approval Rule</CardDescription><CardTitle className="text-2xl">₹5,000</CardTitle></CardHeader><CardContent className="text-xs text-muted-foreground">{getApprovalThresholdDescription()}</CardContent></Card>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-5">
        <TabsList className="grid h-auto w-full grid-cols-4 sm:max-w-3xl">
          <TabsTrigger value="overview"><ClipboardList className="mr-2 h-4 w-4" />Overview</TabsTrigger>
          <TabsTrigger value="approvals"><ShieldCheck className="mr-2 h-4 w-4" />Approval Inbox <span className="ml-1 rounded-full bg-primary/10 px-1.5 text-xs">{pending.length}</span></TabsTrigger>
          <TabsTrigger value="objections"><ShieldAlert className="mr-2 h-4 w-4 text-rose-600" />Audit Objections</TabsTrigger>
          <TabsTrigger value="records"><FileText className="mr-2 h-4 w-4" />Branch Records</TabsTrigger>
        </TabsList>
        <TabsContent value="overview" className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
            <Card>
              <CardHeader><CardTitle className="flex items-center gap-2"><ShieldCheck className="h-5 w-5 text-violet-600" />Principal Review Desk</CardTitle><CardDescription>One place to monitor submissions and open the right review queue.</CardDescription></CardHeader>
              <CardContent className="grid gap-3 sm:grid-cols-2">
                {[
                  { title: 'Bills & Expenses', detail: 'Open submissions awaiting your decision', icon: ReceiptText, action: () => setActiveTab('approvals') },
                  { title: 'Salary & Payroll', detail: 'Review branch payroll records', icon: Users, action: () => setActiveTab('records') },
                  { title: 'Advances', detail: 'Review advance records and recoveries', icon: Wallet, action: () => setActiveTab('records') },
                  { title: 'Purchases', detail: 'Review procurement records', icon: ShoppingCart, action: () => setActiveTab('records') },
                ].map(({ title, detail, icon: Icon, action }) => (
                  <button key={title} type="button" onClick={action} className="group flex items-center gap-3 rounded-xl border p-3 text-left transition-colors hover:border-violet-400/60 hover:bg-violet-500/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-500/10 text-violet-600"><Icon className="h-5 w-5" /></span>
                    <span className="min-w-0 flex-1"><span className="block font-semibold">{title}</span><span className="block text-xs text-muted-foreground">{detail}</span></span>
                    <ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                  </button>
                ))}
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle>Pending by Module</CardTitle><CardDescription>Work currently waiting for Principal review.</CardDescription></CardHeader>
              <CardContent className="space-y-3">
                {moduleCounts.length ? moduleCounts.slice(0, 6).map(([module, count]) => (
                  <div key={module} className="space-y-1.5"><div className="flex items-center justify-between gap-3 text-sm"><span className="truncate font-medium">{module}</span><span className="tabular-nums text-muted-foreground">{count}</span></div><div className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-violet-500 transition-[width] duration-300" style={{ width: `${Math.min(100, (count / Math.max(1, pending.length)) * 100)}%` }} /></div></div>
                )) : <div className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground"><CheckCircle2 className="mx-auto mb-2 h-6 w-6 text-emerald-600" />No items are waiting for your review.</div>}
                <Button variant="outline" className="w-full" onClick={() => setActiveTab('approvals')}>Open Approval Inbox <ArrowUpRight className="ml-2 h-4 w-4" /></Button>
              </CardContent>
            </Card>
          </div>
          <Card><CardHeader><CardTitle>Recent Submissions</CardTitle><CardDescription>Latest requests across your loaded institutional review data.</CardDescription></CardHeader><CardContent>
            {allRequests.length ? <div className="space-y-2">{allRequests.slice(0, 5).map((request) => <div key={request.id} className="flex flex-col gap-2 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between"><div className="min-w-0"><p className="truncate font-medium">{request.referenceTitle || request.module || 'Branch submission'}</p><p className="mt-0.5 text-xs text-muted-foreground">{request.module} · {request.referenceId || request.id}</p></div><div className="flex shrink-0 items-center gap-2"><Badge variant={request.status === 'Pending' ? 'secondary' : request.status === 'Rejected' ? 'destructive' : 'outline'}>{request.status}</Badge><span className="text-sm font-semibold tabular-nums">{money.format(Number(request.amount) || 0)}</span></div></div>)}</div> : <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">No submissions are available yet.</p>}
          </CardContent></Card>
        </TabsContent>
        <TabsContent value="approvals" className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><ShieldCheck className="h-5 w-5 text-violet-600" />Pending Branch Submissions</CardTitle>
          <CardDescription>Review and route eligible branch submissions. Bills above ₹5,000 require Secretary Education approval after Auditor/Admin; bills at or below ₹5,000 complete after Auditor/Admin. Decisions remain subject to server-side and Firestore authorization.</CardDescription>
        </CardHeader>
        <CardContent>
          {pending.length === 0 ? (
            <div className="rounded-xl border border-dashed p-10 text-center">
              <CheckCircle2 className="mx-auto mb-3 h-8 w-8 text-emerald-600" />
              <p className="font-semibold">No submissions awaiting Principal approval</p>
              <p className="mt-1 text-sm text-muted-foreground">New eligible branch submissions will appear here.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {pending.map((request) => (
                <article key={request.id} className="rounded-2xl border p-4 md:p-5">
                  <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2"><Badge variant="secondary">{request.module}</Badge><Badge className="bg-amber-100 text-amber-800 hover:bg-amber-100">Pending Principal</Badge></div>
                      <h3 className="font-bold">{request.referenceTitle || 'Branch submission'}</h3>
                      <p className="text-sm text-muted-foreground">Reference: {request.referenceId || request.id} · Submitted by {request.requestedByName || 'Branch user'}</p>
                      <p className="text-xs text-muted-foreground">Submitted: {request.createdAt ? new Date(request.createdAt).toLocaleString('en-IN') : 'Date unavailable'}</p>
                    </div>
                    <div className="shrink-0 text-left text-xl font-black md:text-right">{money.format(Number(request.amount) || 0)}</div>
                  </div>
                  <div className="mt-4 space-y-3">
                    <Textarea value={comments[request.id] || ''} onChange={(event) => setComments((previous) => ({ ...previous, [request.id]: event.target.value }))} placeholder="Review comments (optional)" rows={2} />
                    <div className="flex flex-wrap gap-2">
                      <Button disabled={busyId === request.id} onClick={() => act(request, 'Approved')}><CheckCircle2 className="mr-2 h-4 w-4" />Approve & Forward</Button>
                      <Button variant="outline" disabled={busyId === request.id} onClick={() => act(request, 'Sent Back')}><CornerUpLeft className="mr-2 h-4 w-4" />Return</Button>
                      <Button variant="destructive" disabled={busyId === request.id} onClick={() => act(request, 'Rejected')}><XCircle className="mr-2 h-4 w-4" />Reject</Button>
                      <span className="ml-auto self-center text-xs text-muted-foreground"><FileText className="mr-1 inline h-3.5 w-3.5" />{request.id}</span>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
        </TabsContent>
        <TabsContent value="objections">
          <AuditObjectionsDesk mode="branch" />
        </TabsContent>
        <TabsContent value="records">
          <AdminInstitutionalReadDesk scope="branch" />
        </TabsContent>
      </Tabs>
    </main>
  );
}
