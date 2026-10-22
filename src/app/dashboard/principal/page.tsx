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
import { useToast } from '@/hooks/use-toast';
import { GraduationCap, RefreshCw, ShieldCheck, Clock, FileText, CheckCircle2, XCircle, CornerUpLeft } from 'lucide-react';
import type { ApprovalRequest } from '@/lib/types';

const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 });

export default function PrincipalPortalPage() {
  const router = useRouter();
  const { toast } = useToast();
  const { currentUser, currentUserProfile, approvalRequests = [], processApprovalAction } = useData();
  const [comments, setComments] = React.useState<Record<string, string>>({});
  const [busyId, setBusyId] = React.useState<string | null>(null);

  const isPrincipal = currentUserProfile?.role === 'principal';
  React.useEffect(() => {
    if (currentUserProfile && !isPrincipal) {
      toast({ title: 'Access restricted', description: 'The Principal Portal requires an assigned Principal role.', variant: 'destructive' });
      router.replace('/dashboard');
    }
  }, [currentUserProfile, isPrincipal, router, toast]);

  const pending = React.useMemo(() => (approvalRequests as ApprovalRequest[])
    .filter((request) => request.status === 'Pending' && (request.approvalStage || 'principal') === 'principal')
    .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || ''))), [approvalRequests]);

  const act = async (request: ApprovalRequest, action: 'Approved' | 'Rejected' | 'Sent Back') => {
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

      <div className="grid gap-4 sm:grid-cols-3">
        <Card><CardHeader className="pb-2"><CardDescription>Awaiting Principal</CardDescription><CardTitle className="text-3xl">{pending.length}</CardTitle></CardHeader><CardContent className="text-xs text-muted-foreground"><Clock className="mr-1 inline h-3.5 w-3.5" />Pending first-stage review</CardContent></Card>
        <Card><CardHeader className="pb-2"><CardDescription>Approval Sequence</CardDescription><CardTitle className="text-base">Principal → Auditor/Admin</CardTitle></CardHeader><CardContent className="text-xs text-muted-foreground">Secretary Education gives the final approval.</CardContent></Card>
        <Card><CardHeader className="pb-2"><CardDescription>Bill Threshold</CardDescription><CardTitle className="text-2xl">₹5,000</CardTitle></CardHeader><CardContent className="text-xs text-muted-foreground">Bills below ₹5,000 bypass the approval chain.</CardContent></Card>
      </div>

      <Tabs defaultValue="approvals" className="space-y-5">
        <TabsList className="grid w-full max-w-md grid-cols-2">
          <TabsTrigger value="approvals"><ShieldCheck className="mr-2 h-4 w-4" />Branch Approvals</TabsTrigger>
          <TabsTrigger value="records"><FileText className="mr-2 h-4 w-4" />Branch Records</TabsTrigger>
        </TabsList>
        <TabsContent value="approvals" className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><ShieldCheck className="h-5 w-5 text-violet-600" />Pending Branch Submissions</CardTitle>
          <CardDescription>Review bills, salary, advances, purchase orders, budgets, and financial submissions. Decisions are validated by Firestore Security Rules.</CardDescription>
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
        <TabsContent value="records">
          <AdminInstitutionalReadDesk scope="branch" />
        </TabsContent>
      </Tabs>
    </main>
  );
}
