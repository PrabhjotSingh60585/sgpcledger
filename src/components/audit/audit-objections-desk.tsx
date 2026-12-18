'use client';

import * as React from 'react';
import { arrayUnion, collection, doc, onSnapshot, updateDoc } from 'firebase/firestore';
import { useFirestore } from '@/firebase';
import { useData } from '@/context/data-context';
import { useToast } from '@/hooks/use-toast';
import { resolvePortalId } from '@/lib/portal-registry';
import { resolveBranchKeys, matchesBranchKeys } from '@/lib/branch-alias-resolver';
import { logExecutiveAction } from '@/lib/executive-audit';
import type { AuditObjection, AuditObjectionStatus } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  ShieldAlert,
  CheckCircle2,
  RotateCcw,
  MessageSquarePlus,
  Award,
  Search,
  Clock,
  ArrowUpRight,
  FileCheck2,
  Send,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { RaiseAuditObjectionButton } from './audit-objection-dialog';

const INR = (n: number) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(n || 0);

export function AuditObjectionsDesk({
  mode = 'auditor',
  scopeBranchId = 'ALL',
}: {
  mode?: 'auditor' | 'branch';
  scopeBranchId?: string;
}) {
  const db = useFirestore();
  const { toast } = useToast();
  const {
    currentUser,
    currentUserProfile,
    currentUserRole,
    currentBranchId,
    branches = [],
    allUsers = [],
  } = useData();

  const portalId = resolvePortalId(currentUserRole, currentUserProfile?.role);
  const canModerateObjections = portalId === 'auditor' || portalId === 'secretary_education';

  const [objections, setObjections] = React.useState<AuditObjection[]>([]);
  const [statusFilter, setStatusFilter] = React.useState<string>('ALL');
  const [severityFilter, setSeverityFilter] = React.useState<string>('ALL');
  const [searchQuery, setSearchQuery] = React.useState<string>('');
  const [activeObjection, setActiveObjection] = React.useState<AuditObjection | null>(null);
  const [responseText, setResponseText] = React.useState<string>('');
  const [evidenceRef, setEvidenceRef] = React.useState<string>('');
  const [resolutionRemarks, setResolutionRemarks] = React.useState<string>('');
  const [isUpdating, setIsUpdating] = React.useState(false);

  React.useEffect(() => {
    if (!db) return;
    const unsub = onSnapshot(
      collection(db, 'audit_objections'),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() } as AuditObjection));
        list.sort((a, b) => String(b.issuedAt || '').localeCompare(String(a.issuedAt || '')));
        setObjections(list);
      },
      (err) => console.warn('[AuditObjections] listener warning:', err)
    );
    return () => unsub();
  }, [db]);

  const branchKeys = React.useMemo(() => {
    if (mode === 'auditor' && (!scopeBranchId || scopeBranchId === 'ALL')) return null;
    const target = mode === 'branch' ? currentBranchId || currentUserProfile?.branchId : scopeBranchId;
    return resolveBranchKeys(target, { allUsers, branches, currentUserProfile, currentUser });
  }, [mode, scopeBranchId, currentBranchId, currentUserProfile, allUsers, branches, currentUser]);

  const filteredObjections = React.useMemo(() => {
    return objections.filter((obj) => {
      if (branchKeys && !matchesBranchKeys({ branchId: obj.branchId }, branchKeys)) return false;
      if (statusFilter !== 'ALL' && obj.status !== statusFilter) return false;
      if (severityFilter !== 'ALL' && obj.severity !== severityFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const hay = `${obj.referenceNo} ${obj.branchName} ${obj.module} ${obj.observation} ${obj.transactionRef || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [objections, branchKeys, statusFilter, severityFilter, searchQuery]);

  const handleSubmitBranchResponse = async () => {
    if (!db || !activeObjection || !responseText.trim()) return;
    setIsUpdating(true);
    try {
      const now = new Date().toISOString();
      const newResponse = {
        id: `resp_${Date.now()}`,
        respondedBy: currentUser?.uid || currentUserProfile?.uid || 'branch',
        responderName: currentUserProfile?.displayName || currentUserProfile?.name || currentUser?.email || 'Institutional Desk',
        responderRole: String(currentUserProfile?.role || currentUserRole || 'branch'),
        message: responseText.trim(),
        evidenceRef: evidenceRef.trim(),
        respondedAt: now,
      };
      await updateDoc(doc(db, 'audit_objections', activeObjection.id), {
        status: 'Branch Responded',
        responses: arrayUnion(newResponse),
        updatedAt: now,
      });
      toast({
        title: 'Branch Compliance Response Submitted',
        description: `Response recorded for objection ${activeObjection.referenceNo}. Awaiting Auditor review.`,
      });
      setResponseText('');
      setEvidenceRef('');
      setActiveObjection(null);
    } catch (err: unknown) {
      toast({ variant: 'destructive', title: 'Response Failed', description: (err instanceof Error ? err.message : String(err)) || 'Permission denied.' });
    } finally {
      setIsUpdating(false);
    }
  };

  const handleAuditorDecision = async (nextStatus: AuditObjectionStatus) => {
    if (!db || !activeObjection || !canModerateObjections) return;
    setIsUpdating(true);
    try {
      const now = new Date().toISOString();
      const updatePayload: any = {
        status: nextStatus,
        updatedAt: now,
      };
      if (nextStatus === 'Resolved') {
        if (!resolutionRemarks.trim()) {
          toast({ variant: 'destructive', title: 'Evidence & Remarks Required', description: 'Provide verified closing remarks before issuing a resolution certificate.' });
          setIsUpdating(false);
          return;
        }
        updatePayload.resolutionCertificate = {
          certificateNo: `CERT-${activeObjection.referenceNo}`,
          resolvedBy: currentUser?.uid || currentUserProfile?.uid || 'auditor',
          resolvedByName: currentUserProfile?.displayName || currentUserProfile?.name || 'Internal Auditor',
          resolvedAt: now,
          closingRemarks: resolutionRemarks.trim(),
        };
      } else if (nextStatus === 'Reopened') {
        if (activeObjection.resolutionCertificate) {
          updatePayload.resolutionCertificateHistory = arrayUnion({
            ...activeObjection.resolutionCertificate,
            reopenedAt: now,
            reopenedBy: currentUser?.uid || currentUserProfile?.uid || 'auditor',
          });
        }
        updatePayload.resolutionCertificate = null;
      }

      if (responseText.trim()) {
        updatePayload.responses = arrayUnion({
          id: `resp_${Date.now()}`,
          respondedBy: currentUser?.uid || currentUserProfile?.uid || 'auditor',
          responderName: currentUserProfile?.displayName || currentUserProfile?.name || 'Internal Auditor',
          responderRole: String(currentUserProfile?.role || currentUserRole || 'auditor'),
          message: responseText.trim(),
          respondedAt: now,
        });
      }

      await updateDoc(doc(db, 'audit_objections', activeObjection.id), updatePayload);
      if (currentUserProfile) {
        await logExecutiveAction({
          currentUser: currentUserProfile,
          branchId: activeObjection.branchId,
          branchName: activeObjection.branchName,
          actionType: nextStatus === 'Resolved' ? 'APPROVE' : 'EDIT',
          module: 'audit_objections',
          resourceId: activeObjection.referenceNo,
          resourceType: 'AuditObjection',
          previousValue: { status: activeObjection.status },
          updatedValue: { status: nextStatus },
          remarks: `${nextStatus} Audit Objection ${activeObjection.referenceNo}`,
        });
      }
      toast({
        title: nextStatus === 'Resolved' ? 'Objection Resolved & Certificate Issued' : `Objection Marked: ${nextStatus}`,
        description: `Case ${activeObjection.referenceNo} updated cleanly.`,
      });
      setResponseText('');
      setResolutionRemarks('');
      setActiveObjection(null);
    } catch (err: unknown) {
      toast({ variant: 'destructive', title: 'Update Failed', description: (err instanceof Error ? err.message : String(err)) || 'Permission denied.' });
    } finally {
      setIsUpdating(false);
    }
  };

  const openCount = filteredObjections.filter((o) => o.status !== 'Resolved').length;
  const overdueCount = filteredObjections.filter(
    (o) => o.status !== 'Resolved' && o.deadline && new Date(o.deadline).getTime() < Date.now()
  ).length;

  return (
    <Card className="rounded-3xl border border-slate-200 bg-white shadow-sm overflow-hidden">
      <CardHeader className="p-5 sm:p-6 bg-gradient-to-r from-rose-50/70 via-white to-amber-50/40 border-b border-slate-200">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-rose-600 text-white">
                <ShieldAlert className="h-4 w-4" />
              </span>
              <div>
                <CardTitle className="text-lg font-black text-slate-900">
                  {mode === 'branch' ? 'Internal Audit Objections & Compliance Notices' : 'Audit Objection Management Register'}
                </CardTitle>
                <CardDescription className="text-xs">
                  {mode === 'branch'
                    ? 'Respond to official Internal Auditor observations with evidence and corrective voucher references.'
                    : 'Track institutional irregularities, branch compliance responses, escalations, and final resolution certificates.'}
                </CardDescription>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline" className="border-rose-300 bg-rose-50 text-rose-800 font-bold text-xs">
              {openCount} Open
            </Badge>
            {overdueCount > 0 && (
              <Badge className="bg-red-600 text-white font-bold text-xs">{overdueCount} Overdue</Badge>
            )}
            {canModerateObjections && <RaiseAuditObjectionButton label="Raise New Objection" />}
          </div>
        </div>

        {/* Filters */}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-64">
            <Search className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search ref no, institution, observation..."
              className="h-9 pl-9 rounded-xl text-xs bg-white"
            />
          </div>

          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-44 h-9 rounded-xl text-xs font-bold bg-white">
              <SelectValue placeholder="All Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Statuses</SelectItem>
              <SelectItem value="Open">Open</SelectItem>
              <SelectItem value="Branch Responded">Branch Responded</SelectItem>
              <SelectItem value="Reopened">Reopened</SelectItem>
              <SelectItem value="Escalated to Secretary">Escalated to Secretary</SelectItem>
              <SelectItem value="Resolved">Resolved (Certified)</SelectItem>
            </SelectContent>
          </Select>

          <Select value={severityFilter} onValueChange={setSeverityFilter}>
            <SelectTrigger className="w-36 h-9 rounded-xl text-xs font-bold bg-white">
              <SelectValue placeholder="All Severity" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Severities</SelectItem>
              <SelectItem value="Critical">Critical</SelectItem>
              <SelectItem value="Major">Major</SelectItem>
              <SelectItem value="Minor">Minor</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </CardHeader>

      <CardContent className="p-0">
        {filteredObjections.length === 0 ? (
          <div className="p-10 text-center space-y-2 text-slate-500">
            <CheckCircle2 className="h-8 w-8 text-emerald-500 mx-auto" />
            <p className="text-sm font-bold text-slate-800">No Audit Objections Found</p>
            <p className="text-xs">No open or matching objections exist in this filter scope.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-600 font-black uppercase text-[10px] border-b">
                <tr>
                  <th className="p-3.5 pl-5">Ref No &amp; Date</th>
                  <th className="p-3.5">Institution &amp; Module</th>
                  <th className="p-3.5">Severity</th>
                  <th className="p-3.5">Audit Observation &amp; Ref</th>
                  <th className="p-3.5 text-right">Amount</th>
                  <th className="p-3.5">Deadline &amp; Status</th>
                  <th className="p-3.5 pr-5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredObjections.map((obj) => {
                  const isOverdue =
                    obj.status !== 'Resolved' && obj.deadline && new Date(obj.deadline).getTime() < Date.now();
                  return (
                    <tr key={obj.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="p-3.5 pl-5 font-mono">
                        <div className="font-black text-slate-900">{obj.referenceNo}</div>
                        <div className="text-[10px] text-slate-400">
                          {obj.issuedAt ? new Date(obj.issuedAt).toLocaleDateString('en-IN') : '—'}
                        </div>
                      </td>
                      <td className="p-3.5">
                        <div className="font-bold text-slate-900">{obj.branchName}</div>
                        <div className="text-[10px] text-indigo-700 font-semibold">{obj.module}</div>
                      </td>
                      <td className="p-3.5">
                        <Badge
                          className={cn(
                            'text-[9px] font-black uppercase',
                            obj.severity === 'Critical'
                              ? 'bg-rose-600 text-white'
                              : obj.severity === 'Major'
                              ? 'bg-amber-500 text-slate-950'
                              : 'bg-slate-700 text-white'
                          )}
                        >
                          {obj.severity}
                        </Badge>
                      </td>
                      <td className="p-3.5 max-w-md">
                        <p className="font-semibold text-slate-900 line-clamp-2">{obj.observation}</p>
                        {obj.transactionRef && (
                          <span className="text-[10px] font-mono text-slate-500">Tx Ref: {obj.transactionRef}</span>
                        )}
                      </td>
                      <td className="p-3.5 text-right font-mono font-bold tabular-nums text-slate-900">
                        {INR(obj.amount)}
                      </td>
                      <td className="p-3.5 space-y-1">
                        <Badge
                          variant="outline"
                          className={cn(
                            'text-[10px] font-bold',
                            obj.status === 'Resolved'
                              ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                              : obj.status === 'Branch Responded'
                              ? 'border-blue-300 bg-blue-50 text-blue-800'
                              : obj.status === 'Escalated to Secretary'
                              ? 'border-purple-300 bg-purple-50 text-purple-800'
                              : 'border-rose-300 bg-rose-50 text-rose-800'
                          )}
                        >
                          {obj.status}
                        </Badge>
                        <div className={cn('text-[10px] flex items-center gap-1', isOverdue ? 'text-rose-600 font-bold' : 'text-slate-400')}>
                          <Clock className="h-3 w-3" />
                          <span>Due {obj.deadline || 'N/A'}</span>
                        </div>
                      </td>
                      <td className="p-3.5 pr-5 text-right">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setActiveObjection(obj)}
                          className="h-8 rounded-xl text-xs font-bold gap-1"
                        >
                          <span>{mode === 'branch' ? 'Respond / View' : 'Inspect & Decide'}</span>
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>

      {/* Objection Detail, Response & Resolution Certificate Dialog */}
      <Dialog open={Boolean(activeObjection)} onOpenChange={(o) => !o && setActiveObjection(null)}>
        <DialogContent className="max-w-2xl rounded-3xl p-6 max-h-[90vh] overflow-y-auto">
          {activeObjection && (
            <>
              <DialogHeader>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge className="bg-slate-900 text-amber-300 font-mono text-[10px]">
                    {activeObjection.referenceNo}
                  </Badge>
                  <Badge variant="outline">{activeObjection.module}</Badge>
                  <Badge variant="outline">{activeObjection.status}</Badge>
                </div>
                <DialogTitle className="text-lg font-black pt-1">{activeObjection.branchName}</DialogTitle>
                <DialogDescription className="text-xs">
                  Issued by {activeObjection.issuedByName} · Amount {INR(activeObjection.amount)} · Deadline {activeObjection.deadline}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4 py-2 text-xs">
                <div className="rounded-2xl border bg-slate-50 p-4 space-y-2">
                  <p className="font-black text-slate-700 uppercase text-[10px]">Audit Observation</p>
                  <p className="text-slate-900 leading-relaxed">{activeObjection.observation}</p>
                  <p className="font-black text-slate-700 uppercase text-[10px] pt-2">Required Corrective Action</p>
                  <p className="text-slate-800">{activeObjection.requiredAction}</p>
                  {activeObjection.supportingRefs && (
                    <p className="text-[11px] font-mono text-slate-500 pt-1">
                      Supporting Refs: {activeObjection.supportingRefs}
                    </p>
                  )}
                </div>

                {/* Response History */}
                <div className="space-y-2">
                  <p className="font-black text-slate-700 uppercase text-[10px]">
                    Response History ({activeObjection.responses?.length || 0})
                  </p>
                  {(activeObjection.responses || []).length === 0 ? (
                    <p className="text-slate-400 italic">No responses recorded yet.</p>
                  ) : (
                    <div className="space-y-2">
                      {activeObjection.responses.map((resp) => (
                        <div key={resp.id} className="rounded-xl border p-3 bg-white">
                          <div className="flex justify-between items-center text-[11px] font-bold">
                            <span>{resp.responderName} ({resp.responderRole})</span>
                            <span className="text-slate-400 font-normal">
                              {new Date(resp.respondedAt).toLocaleString('en-IN')}
                            </span>
                          </div>
                          <p className="mt-1 text-slate-800">{resp.message}</p>
                          {resp.evidenceRef && (
                            <p className="mt-1 text-[10px] font-mono text-indigo-700">Evidence Ref: {resp.evidenceRef}</p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Final Resolution Certificate */}
                {activeObjection.resolutionCertificate && (
                  <div className="rounded-2xl border-2 border-emerald-300 bg-emerald-50/70 p-4 space-y-1">
                    <div className="flex items-center gap-2 text-emerald-800 font-black">
                      <Award className="h-4 w-4" />
                      <span>Resolution Certificate: {activeObjection.resolutionCertificate.certificateNo}</span>
                    </div>
                    <p className="text-emerald-900">{activeObjection.resolutionCertificate.closingRemarks}</p>
                    <p className="text-[10px] text-emerald-700">
                      Certified by {activeObjection.resolutionCertificate.resolvedByName} on{' '}
                      {new Date(activeObjection.resolutionCertificate.resolvedAt).toLocaleString('en-IN')}
                    </p>
                  </div>
                )}

                {/* Branch / Principal Response Form OR Auditor Decision Panel */}
                {activeObjection.status !== 'Resolved' && (
                  <div className="space-y-3 border-t pt-3">
                    <div className="space-y-1.5">
                      <Label className="text-xs font-bold flex items-center gap-1.5">
                        <MessageSquarePlus className="h-3.5 w-3.5" />
                        {canModerateObjections ? 'Add Auditor Note / Instructions' : 'Submit Institutional / Principal Compliance Response'}
                      </Label>
                      <Textarea
                        rows={2}
                        value={responseText}
                        onChange={(e) => setResponseText(e.target.value)}
                        placeholder={
                          canModerateObjections
                            ? 'Optional remark when resolving, reopening, or escalating...'
                            : 'Explain corrective voucher, adjustment entry, or compliance proof...'
                        }
                        className="rounded-xl text-xs"
                      />
                    </div>
                    {!canModerateObjections && (
                      <div className="space-y-1.5">
                        <Label className="text-xs font-bold">Supporting Voucher / Receipt / UTR Reference</Label>
                        <Input
                          value={evidenceRef}
                          onChange={(e) => setEvidenceRef(e.target.value)}
                          placeholder="e.g., Reversal JV-091 / Bank Deposit Slip Ref"
                          className="h-9 rounded-xl font-mono text-xs"
                        />
                      </div>
                    )}
                    {canModerateObjections && (
                      <div className="space-y-1.5">
                        <Label className="text-xs font-bold">Resolution Certificate Closing Remarks</Label>
                        <Input
                          value={resolutionRemarks}
                          onChange={(e) => setResolutionRemarks(e.target.value)}
                          placeholder="Verified documentary proof & accounting adjustment..."
                          className="h-9 rounded-xl text-xs"
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>

              <DialogFooter className="flex flex-wrap gap-2">
                {!canModerateObjections && activeObjection.status !== 'Resolved' && (
                  <Button
                    onClick={handleSubmitBranchResponse}
                    disabled={isUpdating || !responseText.trim()}
                    className="rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white gap-1.5"
                  >
                    <Send className="h-3.5 w-3.5" /> Submit Response to Auditor
                  </Button>
                )}

                {canModerateObjections && activeObjection.status !== 'Resolved' && (
                  <>
                    <Button
                      variant="outline"
                      onClick={() => handleAuditorDecision('Escalated to Secretary')}
                      disabled={isUpdating}
                      className="rounded-xl text-xs font-bold border-purple-300 text-purple-800 hover:bg-purple-50"
                    >
                      Escalate to Secretary Education
                    </Button>
                    <Button
                      onClick={() => handleAuditorDecision('Resolved')}
                      disabled={isUpdating}
                      className="rounded-xl text-xs font-black bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5"
                    >
                      <FileCheck2 className="h-3.5 w-3.5" /> Resolve &amp; Issue Certificate
                    </Button>
                  </>
                )}

                {canModerateObjections && activeObjection.status === 'Resolved' && (
                  <Button
                    variant="outline"
                    onClick={() => handleAuditorDecision('Reopened')}
                    disabled={isUpdating}
                    className="rounded-xl text-xs font-bold border-amber-300 text-amber-800 gap-1.5"
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> Reopen Case
                  </Button>
                )}
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </Card>
  );
}
