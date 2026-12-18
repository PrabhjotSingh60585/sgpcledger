'use client';

import * as React from 'react';
import Link from 'next/link';
import { addDoc, collection, doc, onSnapshot, setDoc, updateDoc } from 'firebase/firestore';
import { useFirestore } from '@/firebase';
import { useData } from '@/context/data-context';
import { useToast } from '@/hooks/use-toast';
import { resolvePortalId } from '@/lib/portal-registry';
import {
  AUDIT_RULE_CATALOG,
  type AuditRuleException,
  type InstitutionDirectoryEntry,
  type TransactionTraceStep,
} from '@/lib/internal-audit-engine';
import type {
  AuditCalendarEntry,
  AuditComplianceNotice,
  AuditInspectionRecord,
  AuditObjectionSeverity,
  AuditRuleConfig,
} from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  CalendarDays,
  ClipboardCheck,
  ShieldAlert,
  SlidersHorizontal,
  ArrowUpRight,
  FileWarning,
  PlusCircle,
  CheckCircle2,
  GitCommitHorizontal,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { RaiseAuditObjectionButton } from './audit-objection-dialog';

const INR = (n: number) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(n || 0);

export function AuditInspectionCalendarComplianceDesk({
  institutions,
  scopeBranchId = 'ALL',
}: {
  institutions: InstitutionDirectoryEntry[];
  scopeBranchId?: string;
}) {
  const db = useFirestore();
  const { toast } = useToast();
  const { currentUser, currentUserProfile, currentUserRole } = useData();
  const portalId = resolvePortalId(currentUserRole, currentUserProfile?.role);
  const canAuthorAuditRecords = portalId === 'auditor' || portalId === 'secretary_education';

  const [inspections, setInspections] = React.useState<AuditInspectionRecord[]>([]);
  const [calendarEntries, setCalendarEntries] = React.useState<AuditCalendarEntry[]>([]);
  const [notices, setNotices] = React.useState<AuditComplianceNotice[]>([]);

  // Form states
  const [selectedBranchId, setSelectedBranchId] = React.useState<string>('');
  const [inspectionType, setInspectionType] = React.useState<AuditInspectionRecord['inspectionType']>('Physical');
  const [findings, setFindings] = React.useState('');
  const [recommendations, setRecommendations] = React.useState('');

  const [calCadence, setCalCadence] = React.useState<AuditCalendarEntry['cadence']>('Monthly');
  const [calTitle, setCalTitle] = React.useState('');
  const [calDueDate, setCalDueDate] = React.useState(() => new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10));

  const [compSubject, setCompSubject] = React.useState('');
  const [compRequirement, setCompRequirement] = React.useState('');
  const [compDueDate, setCompDueDate] = React.useState(() => new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10));

  React.useEffect(() => {
    if (!selectedBranchId && institutions.length > 0) {
      setSelectedBranchId(scopeBranchId !== 'ALL' ? scopeBranchId : institutions[0].branchId);
    } else if (scopeBranchId !== 'ALL') {
      setSelectedBranchId(scopeBranchId);
    }
  }, [institutions, scopeBranchId, selectedBranchId]);

  React.useEffect(() => {
    if (!db) return;
    const unsub1 = onSnapshot(collection(db, 'audit_inspections'), (snap) => {
      setInspections(snap.docs.map((d) => ({ id: d.id, ...d.data() } as AuditInspectionRecord)));
    });
    const unsub2 = onSnapshot(collection(db, 'audit_calendar'), (snap) => {
      setCalendarEntries(snap.docs.map((d) => ({ id: d.id, ...d.data() } as AuditCalendarEntry)));
    });
    const unsub3 = onSnapshot(collection(db, 'audit_compliance_notices'), (snap) => {
      setNotices(snap.docs.map((d) => ({ id: d.id, ...d.data() } as AuditComplianceNotice)));
    });
    return () => {
      unsub1();
      unsub2();
      unsub3();
    };
  }, [db]);

  const targetInstName =
    institutions.find((i) => i.branchId === selectedBranchId)?.branchName || selectedBranchId || 'Institution';

  const handleCreateInspection = async () => {
    if (!db || !canAuthorAuditRecords || !selectedBranchId || !findings.trim()) return;
    const now = new Date().toISOString();
    await addDoc(collection(db, 'audit_inspections'), {
      inspectionNo: `INSP-${Date.now().toString().slice(-6)}`,
      branchId: selectedBranchId,
      branchName: targetInstName,
      inspectionType,
      scheduledDate: now.slice(0, 10),
      completedDate: now.slice(0, 10),
      inspectorUid: currentUser?.uid || 'auditor',
      inspectorName: currentUserProfile?.displayName || currentUserProfile?.name || 'Internal Auditor',
      scopeModules: ['Financial Accounting', 'Fee Management', 'Salary Management', 'Banking'],
      findingsSummary: findings.trim(),
      recommendations: recommendations.trim() || 'Follow up within 14 days.',
      status: 'Report Issued',
      createdAt: now,
      updatedAt: now,
    });
    setFindings('');
    setRecommendations('');
    toast({ title: 'Inspection Report Logged', description: `Inspection findings saved for ${targetInstName}.` });
  };

  const handleScheduleCalendar = async () => {
    if (!db || !canAuthorAuditRecords || !selectedBranchId || !calTitle.trim()) return;
    const now = new Date().toISOString();
    await addDoc(collection(db, 'audit_calendar'), {
      branchId: selectedBranchId,
      branchName: targetInstName,
      cadence: calCadence,
      title: calTitle.trim(),
      periodLabel: calDueDate.slice(0, 7),
      dueDate: calDueDate,
      assignedAuditorName: currentUserProfile?.displayName || 'Internal Auditor',
      status: 'Scheduled',
      createdAt: now,
    });
    setCalTitle('');
    toast({ title: 'Audit Scheduled', description: `${calCadence} audit scheduled for ${targetInstName}.` });
  };

  const handleIssueComplianceNotice = async () => {
    if (!db || !canAuthorAuditRecords || !selectedBranchId || !compSubject.trim() || !compRequirement.trim()) return;
    const now = new Date().toISOString();
    await addDoc(collection(db, 'audit_compliance_notices'), {
      noticeNo: `COMP-${Date.now().toString().slice(-6)}`,
      branchId: selectedBranchId,
      branchName: targetInstName,
      subject: compSubject.trim(),
      statutoryRequirement: compRequirement.trim(),
      dueDate: compDueDate,
      issuedBy: currentUser?.uid || 'auditor',
      issuedByName: currentUserProfile?.displayName || 'Internal Auditor',
      status: 'Pending Submission',
      createdAt: now,
      updatedAt: now,
    });
    setCompSubject('');
    setCompRequirement('');
    toast({ title: 'Compliance Notice Issued', description: `Statutory notice sent to ${targetInstName}.` });
  };

  const scopedFilter = (branchId: string) =>
    scopeBranchId === 'ALL' ||
    branchId === scopeBranchId ||
    institutions.find((i) => i.branchId === scopeBranchId)?.aliases.has(branchId);

  return (
    <Card className="rounded-3xl border border-slate-200 bg-white shadow-sm overflow-hidden">
      <CardHeader className="p-5 sm:p-6 bg-slate-50/80 border-b border-slate-200">
        <CardTitle className="text-lg font-black text-slate-900 flex items-center gap-2">
          <ClipboardCheck className="h-5 w-5 text-indigo-600" />
          Inspection Desk, Audit Calendar &amp; Statutory Compliance Register
        </CardTitle>
        <CardDescription className="text-xs">
          Schedule periodic audits, record physical/digital inspection observations, and track mandatory documentation notices.
        </CardDescription>
      </CardHeader>

      <CardContent className="p-5 sm:p-6">
        <Tabs defaultValue="inspections" className="space-y-4">
          <TabsList className="grid w-full grid-cols-3 sm:max-w-lg rounded-xl">
            <TabsTrigger value="inspections" className="text-xs font-bold">Inspection Desk ({inspections.filter((i) => scopedFilter(i.branchId)).length})</TabsTrigger>
            <TabsTrigger value="calendar" className="text-xs font-bold">Audit Calendar ({calendarEntries.filter((c) => scopedFilter(c.branchId)).length})</TabsTrigger>
            <TabsTrigger value="compliance" className="text-xs font-bold">Compliance ({notices.filter((n) => scopedFilter(n.branchId)).length})</TabsTrigger>
          </TabsList>

          {/* Inspection Desk */}
          <TabsContent value="inspections" className="space-y-4">
            {canAuthorAuditRecords && (
              <div className="grid gap-3 rounded-2xl border bg-slate-50/70 p-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold">Institution</Label>
                  <Select value={selectedBranchId} onValueChange={setSelectedBranchId}>
                    <SelectTrigger className="h-9 rounded-xl bg-white text-xs font-semibold">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {institutions.map((i) => (
                        <SelectItem key={i.branchId} value={i.branchId} className="text-xs">{i.branchName}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold">Inspection Type</Label>
                  <Select value={inspectionType} onValueChange={(v: any) => setInspectionType(v)}>
                    <SelectTrigger className="h-9 rounded-xl bg-white text-xs font-semibold">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {['Physical', 'Digital', 'Special Audit', 'Annual Verification'].map((t) => (
                        <SelectItem key={t} value={t} className="text-xs">{t}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label className="text-xs font-bold">Inspection Findings &amp; Evidence Observed</Label>
                  <Textarea rows={2} value={findings} onChange={(e) => setFindings(e.target.value)} placeholder="Record physical cash verification, stock count, or voucher sampling findings..." className="rounded-xl bg-white text-xs" />
                </div>
                <div className="space-y-1.5 sm:col-span-2 flex flex-col sm:flex-row gap-2 sm:items-end">
                  <div className="flex-1 space-y-1.5">
                    <Label className="text-xs font-bold">Corrective Recommendations</Label>
                    <Input value={recommendations} onChange={(e) => setRecommendations(e.target.value)} placeholder="Recommended controls or reconciliation timeline..." className="h-9 rounded-xl bg-white text-xs" />
                  </div>
                  <Button onClick={handleCreateInspection} disabled={!findings.trim()} className="h-9 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white gap-1.5">
                    <PlusCircle className="h-3.5 w-3.5" /> Record Inspection
                  </Button>
                </div>
              </div>
            )}

            <div className="space-y-2">
              {inspections.filter((i) => scopedFilter(i.branchId)).length === 0 ? (
                <p className="text-xs text-slate-400 italic py-4 text-center">No inspection reports logged yet.</p>
              ) : (
                inspections
                  .filter((i) => scopedFilter(i.branchId))
                  .map((insp) => (
                    <div key={insp.id} className="rounded-xl border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <Badge className="bg-slate-900 text-white text-[10px] font-mono">{insp.inspectionNo}</Badge>
                          <Badge variant="outline" className="text-[10px]">{insp.inspectionType}</Badge>
                          <span className="text-xs font-bold text-slate-900">{insp.branchName}</span>
                        </div>
                        <p className="text-xs text-slate-700">{insp.findingsSummary}</p>
                        <p className="text-[11px] text-slate-500">Recommendations: {insp.recommendations}</p>
                      </div>
                      <Badge variant="outline" className="w-fit text-[10px] font-bold border-emerald-300 bg-emerald-50 text-emerald-800">{insp.status}</Badge>
                    </div>
                  ))
              )}
            </div>
          </TabsContent>

          {/* Audit Calendar */}
          <TabsContent value="calendar" className="space-y-4">
            {canAuthorAuditRecords && (
              <div className="grid gap-3 rounded-2xl border bg-slate-50/70 p-4 sm:grid-cols-4 items-end">
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold">Institution</Label>
                  <Select value={selectedBranchId} onValueChange={setSelectedBranchId}>
                    <SelectTrigger className="h-9 rounded-xl bg-white text-xs font-semibold">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {institutions.map((i) => (
                        <SelectItem key={i.branchId} value={i.branchId} className="text-xs">{i.branchName}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold">Cadence</Label>
                  <Select value={calCadence} onValueChange={(v: any) => setCalCadence(v)}>
                    <SelectTrigger className="h-9 rounded-xl bg-white text-xs font-semibold">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {['Monthly', 'Quarterly', 'Annual', 'Special'].map((c) => (
                        <SelectItem key={c} value={c} className="text-xs">{c}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold">Audit Title</Label>
                  <Input value={calTitle} onChange={(e) => setCalTitle(e.target.value)} placeholder="Q3 Fee & BRS Audit" className="h-9 rounded-xl bg-white text-xs" />
                </div>
                <div className="flex gap-2">
                  <Input type="date" value={calDueDate} onChange={(e) => setCalDueDate(e.target.value)} className="h-9 rounded-xl bg-white text-xs" />
                  <Button onClick={handleScheduleCalendar} disabled={!calTitle.trim()} className="h-9 rounded-xl text-xs font-bold bg-indigo-600 text-white shrink-0">
                    Schedule
                  </Button>
                </div>
              </div>
            )}

            <div className="space-y-2">
              {calendarEntries.filter((c) => scopedFilter(c.branchId)).length === 0 ? (
                <p className="text-xs text-slate-400 italic py-4 text-center">No scheduled audits on the calendar.</p>
              ) : (
                calendarEntries
                  .filter((c) => scopedFilter(c.branchId))
                  .map((cal) => (
                    <div key={cal.id} className="rounded-xl border p-3 flex items-center justify-between gap-3 text-xs">
                      <div className="flex items-center gap-3">
                        <CalendarDays className="h-4 w-4 text-indigo-600 shrink-0" />
                        <div>
                          <p className="font-bold text-slate-900">{cal.title} — {cal.branchName}</p>
                          <p className="text-[11px] text-slate-500">{cal.cadence} Audit · Due {cal.dueDate} · {cal.assignedAuditorName}</p>
                        </div>
                      </div>
                      {canAuthorAuditRecords && cal.status !== 'Completed' ? (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={async () => {
                            if (!db) return;
                            await updateDoc(doc(db, 'audit_calendar', cal.id), { status: 'Completed' });
                          }}
                          className="h-7 rounded-lg text-[11px] font-bold"
                        >
                          Mark Completed
                        </Button>
                      ) : (
                        <Badge variant="outline" className="text-[10px]">{cal.status}</Badge>
                      )}
                    </div>
                  ))
              )}
            </div>
          </TabsContent>

          {/* Statutory Compliance Notices */}
          <TabsContent value="compliance" className="space-y-4">
            {canAuthorAuditRecords && (
              <div className="grid gap-3 rounded-2xl border bg-slate-50/70 p-4 sm:grid-cols-3 items-end">
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold">Institution</Label>
                  <Select value={selectedBranchId} onValueChange={setSelectedBranchId}>
                    <SelectTrigger className="h-9 rounded-xl bg-white text-xs font-semibold">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {institutions.map((i) => (
                        <SelectItem key={i.branchId} value={i.branchId} className="text-xs">{i.branchName}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold">Notice Subject</Label>
                  <Input value={compSubject} onChange={(e) => setCompSubject(e.target.value)} placeholder="EPF Challan / TDS Filing Proof" className="h-9 rounded-xl bg-white text-xs" />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold">Due Date</Label>
                  <Input type="date" value={compDueDate} onChange={(e) => setCompDueDate(e.target.value)} className="h-9 rounded-xl bg-white text-xs" />
                </div>
                <div className="sm:col-span-2 space-y-1.5">
                  <Label className="text-xs font-bold">Statutory Requirement &amp; Documents Needed</Label>
                  <Input value={compRequirement} onChange={(e) => setCompRequirement(e.target.value)} placeholder="Submit verified EPF/ESI challans and bank statement receipts..." className="h-9 rounded-xl bg-white text-xs" />
                </div>
                <Button onClick={handleIssueComplianceNotice} disabled={!compSubject.trim() || !compRequirement.trim()} className="h-9 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white">
                  Issue Compliance Notice
                </Button>
              </div>
            )}

            <div className="space-y-2">
              {notices.filter((n) => scopedFilter(n.branchId)).length === 0 ? (
                <p className="text-xs text-slate-400 italic py-4 text-center">No statutory compliance notices issued yet.</p>
              ) : (
                notices
                  .filter((n) => scopedFilter(n.branchId))
                  .map((notice) => (
                    <div key={notice.id} className="rounded-xl border p-3.5 flex items-center justify-between gap-3 text-xs">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <Badge className="bg-amber-100 text-amber-900 font-mono text-[10px]">{notice.noticeNo}</Badge>
                          <span className="font-bold text-slate-900">{notice.subject}</span>
                          <span className="text-slate-500">· {notice.branchName}</span>
                        </div>
                        <p className="text-slate-600">{notice.statutoryRequirement}</p>
                        <p className="text-[10px] text-slate-400">Due {notice.dueDate}</p>
                      </div>
                      <Badge variant="outline" className={cn('text-[10px] font-bold', notice.status === 'Verified' ? 'border-emerald-300 text-emerald-700 bg-emerald-50' : 'border-amber-300 text-amber-800 bg-amber-50')}>
                        {notice.status}
                      </Badge>
                    </div>
                  ))
              )}
            </div>
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
}

export function AuditRulesEngineDesk({
  ruleExceptions,
  ruleConfigs,
}: {
  ruleExceptions: AuditRuleException[];
  ruleConfigs: AuditRuleConfig[];
}) {
  const db = useFirestore();
  const { toast } = useToast();
  const { currentUserProfile, currentUserRole } = useData();
  const portalId = resolvePortalId(currentUserRole, currentUserProfile?.role);
  const canConfigureRules = portalId === 'auditor' || portalId === 'secretary_education';

  const handleToggleRule = async (ruleKey: string, nextEnabled: boolean, defaultDef: (typeof AUDIT_RULE_CATALOG)[number]) => {
    if (!db || !canConfigureRules) return;
    try {
      await setDoc(
        doc(db, 'audit_rule_configs', ruleKey),
        {
          id: ruleKey,
          ruleKey,
          name: defaultDef.name,
          module: defaultDef.module,
          severity: defaultDef.defaultSeverity,
          thresholdAmount: defaultDef.thresholdAmount ?? null,
          daysThreshold: defaultDef.daysThreshold ?? null,
          enabled: nextEnabled,
          effectiveDate: new Date().toISOString().slice(0, 10),
          exceptionPolicy: defaultDef.policyDescription,
          updatedBy: currentUserProfile?.email || 'auditor',
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );
      toast({
        title: `Rule ${nextEnabled ? 'Enabled' : 'Paused'}`,
        description: `${defaultDef.name} updated cleanly.`,
      });
    } catch (err: unknown) {
      toast({ variant: 'destructive', title: 'Config Update Failed', description: (err instanceof Error ? err.message : String(err)) || 'Permission denied.' });
    }
  };

  return (
    <div className="space-y-6">
      {/* Live Deterministic Exception Output */}
      <Card className="rounded-3xl border border-rose-200 bg-white shadow-sm overflow-hidden">
        <CardHeader className="p-5 sm:p-6 bg-rose-50/50 border-b border-rose-100">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="text-lg font-black text-slate-900 flex items-center gap-2">
                <FileWarning className="h-5 w-5 text-rose-600" />
                Deterministic Audit Rule Execution Log ({ruleExceptions.length} Exceptions)
              </CardTitle>
              <CardDescription className="text-xs">
                Rule-based exceptions detected directly from live accounting, purchase, payroll, fee, and banking records (zero AI guesses).
              </CardDescription>
            </div>
            <Badge className="bg-slate-900 text-amber-300 font-bold text-xs">15 Active Policy Rules</Badge>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {ruleExceptions.length === 0 ? (
            <div className="p-10 text-center space-y-2 text-slate-500">
              <CheckCircle2 className="h-8 w-8 text-emerald-500 mx-auto" />
              <p className="text-sm font-bold text-slate-800">Zero Rule Exceptions Detected</p>
              <p className="text-xs">All scanned institutional transactions currently comply with configured thresholds and double-entry checks.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-600 font-black uppercase text-[10px] border-b">
                  <tr>
                    <th className="p-3 pl-5">Rule &amp; Severity</th>
                    <th className="p-3">Institution</th>
                    <th className="p-3">Detected Discrepancy</th>
                    <th className="p-3 text-right">Amount</th>
                    <th className="p-3 pr-5 text-right">Audit Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {ruleExceptions.map((ex) => (
                    <tr key={ex.id} className="hover:bg-rose-50/30">
                      <td className="p-3 pl-5">
                        <Badge className={cn('text-[9px] font-black uppercase mr-1.5', ex.severity === 'Critical' ? 'bg-rose-600 text-white' : ex.severity === 'Major' ? 'bg-amber-500 text-slate-950' : 'bg-slate-700 text-white')}>
                          {ex.severity}
                        </Badge>
                        <div className="font-bold text-slate-900 mt-1">{ex.ruleName}</div>
                        <div className="text-[10px] text-indigo-700">{ex.module}</div>
                      </td>
                      <td className="p-3 font-semibold text-slate-800">{ex.branchName}</td>
                      <td className="p-3 max-w-md">
                        <p className="font-semibold text-slate-900">{ex.summary}</p>
                        <p className="text-[11px] text-slate-500">{ex.policyNote}</p>
                      </td>
                      <td className="p-3 text-right font-mono font-bold tabular-nums">{INR(ex.amount)}</td>
                      <td className="p-3 pr-5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <RaiseAuditObjectionButton
                            label="Raise Objection"
                            preset={{
                              branchId: ex.branchId,
                              branchName: ex.branchName,
                              module: ex.module,
                              severity: ex.severity as AuditObjectionSeverity,
                              amount: ex.amount,
                              transactionId: ex.sourceId,
                              transactionRef: ex.sourceRef,
                              transactionType: ex.sourceType,
                              observation: ex.summary,
                              requiredAction: ex.policyNote,
                            }}
                          />
                          <Button asChild size="sm" variant="ghost" className="h-8 rounded-xl text-xs font-bold">
                            <Link href={ex.targetRoute}>
                              Open <ArrowUpRight className="h-3.5 w-3.5 ml-1" />
                            </Link>
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Configurable Rule Policies */}
      <Card className="rounded-3xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <CardHeader className="p-5 sm:p-6 bg-slate-50/70 border-b border-slate-200">
          <CardTitle className="text-base font-black text-slate-900 flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4 text-indigo-600" /> Rule Configuration Matrix (Section 9)
          </CardTitle>
          <CardDescription className="text-xs">
            Configure automatic audit rule severity, institutional thresholds (₹5,000 sanction boundary / ₹25,000 quotation rule), and enforcement status.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-4 sm:p-6 grid gap-3 md:grid-cols-2">
          {AUDIT_RULE_CATALOG.map((def) => {
            const override = ruleConfigs.find((c) => c.ruleKey === def.ruleKey);
            const isEnabled = override ? override.enabled : true;
            return (
              <div key={def.ruleKey} className="rounded-2xl border p-4 flex items-start justify-between gap-3 bg-slate-50/40">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant="outline" className="text-[9px] font-bold">{def.module}</Badge>
                    <Badge className={cn('text-[9px] font-black', def.defaultSeverity === 'Critical' ? 'bg-rose-600 text-white' : 'bg-amber-100 text-amber-900')}>
                      {override?.severity || def.defaultSeverity}
                    </Badge>
                    {def.thresholdAmount !== undefined && (
                      <Badge variant="outline" className="text-[9px] font-mono">₹{def.thresholdAmount.toLocaleString('en-IN')}+</Badge>
                    )}
                  </div>
                  <p className="font-bold text-xs text-slate-900">{def.name}</p>
                  <p className="text-[11px] text-slate-500">{def.policyDescription}</p>
                </div>
                <Switch
                  checked={isEnabled}
                  disabled={!canConfigureRules}
                  onCheckedChange={(checked) => handleToggleRule(def.ruleKey, checked, def)}
                />
              </div>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}

export function TransactionTraceabilityDialog({
  open,
  onOpenChange,
  title,
  steps,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  steps: TransactionTraceStep[];
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl rounded-3xl p-6">
        <DialogHeader>
          <DialogTitle className="text-lg font-black flex items-center gap-2">
            <GitCommitHorizontal className="h-5 w-5 text-indigo-600" /> End-to-End Audit Traceability Chain
          </DialogTitle>
          <DialogDescription className="text-xs">{title}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3 py-2">
          {steps.map((step) => (
            <div key={step.stepNumber} className="rounded-2xl border p-3.5 bg-slate-50/70 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-black text-slate-900">
                  Step {step.stepNumber} · {step.stage}
                </span>
                <Badge
                  className={cn(
                    'text-[9px] font-black uppercase',
                    step.status === 'Verified'
                      ? 'bg-emerald-600 text-white'
                      : step.status === 'Pending'
                      ? 'bg-amber-500 text-slate-950'
                      : step.status === 'Flagged'
                      ? 'bg-rose-600 text-white'
                      : 'bg-slate-600 text-white'
                  )}
                >
                  {step.status}
                </Badge>
              </div>
              <p className="text-xs font-semibold text-slate-800">{step.title}</p>
              <p className="text-[11px] text-slate-600">{step.detail}</p>
              <p className="text-[10px] font-mono text-indigo-700">Ref: {step.reference}</p>
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
