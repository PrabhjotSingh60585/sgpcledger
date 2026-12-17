'use client';

import * as React from 'react';
import { addDoc, collection } from 'firebase/firestore';
import { useFirestore } from '@/firebase';
import { useData } from '@/context/data-context';
import { useToast } from '@/hooks/use-toast';
import { resolvePortalId } from '@/lib/portal-registry';
import { resolveInstitutionDirectory } from '@/lib/internal-audit-engine';
import { logExecutiveAction } from '@/lib/executive-audit';
import type { AuditModuleCategory, AuditObjectionSeverity } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { ShieldAlert, AlertTriangle } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface RaiseAuditObjectionPreset {
  branchId?: string;
  branchName?: string;
  module?: AuditModuleCategory | string;
  severity?: AuditObjectionSeverity;
  amount?: number;
  transactionId?: string;
  transactionRef?: string;
  transactionType?: string;
  observation?: string;
  requiredAction?: string;
}

export function RaiseAuditObjectionDialog({
  open,
  onOpenChange,
  preset,
  onSuccess,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  preset?: RaiseAuditObjectionPreset;
  onSuccess?: (referenceNo: string) => void;
}) {
  const db = useFirestore();
  const { toast } = useToast();
  const { branches = [], allUsers = [], currentUser, currentUserProfile, currentBranchId, selectedUserIdForAdmin } = useData();

  const institutions = React.useMemo(() => resolveInstitutionDirectory(branches, allUsers), [branches, allUsers]);

  const [branchId, setBranchId] = React.useState<string>('');
  const [moduleName, setModuleName] = React.useState<string>('Financial Accounting');
  const [severity, setSeverity] = React.useState<AuditObjectionSeverity>('Major');
  const [amount, setAmount] = React.useState<string>('0');
  const [transactionRef, setTransactionRef] = React.useState<string>('');
  const [observation, setObservation] = React.useState<string>('');
  const [requiredAction, setRequiredAction] = React.useState<string>('');
  const [supportingRefs, setSupportingRefs] = React.useState<string>('');
  const [deadline, setDeadline] = React.useState<string>(() => {
    const dt = new Date(Date.now() + 7 * 86400000);
    return dt.toISOString().slice(0, 10);
  });
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    const defaultBranch =
      preset?.branchId ||
      selectedUserIdForAdmin ||
      currentBranchId ||
      institutions[0]?.branchId ||
      '';
    setBranchId(defaultBranch);
    setModuleName(preset?.module || 'Financial Accounting');
    setSeverity(preset?.severity || 'Major');
    setAmount(String(preset?.amount ?? 0));
    setTransactionRef(preset?.transactionRef || preset?.transactionId || '');
    setObservation(preset?.observation || '');
    setRequiredAction(
      preset?.requiredAction ||
        'Verify transaction evidence, upload supporting vouchers/bank statement extract, and submit formal branch compliance response.'
    );
    setSupportingRefs('');
  }, [open, preset, selectedUserIdForAdmin, currentBranchId, institutions]);

  const selectedInstitution = institutions.find(
    (inst) => inst.branchId === branchId || inst.aliases.has(branchId)
  );
  const resolvedBranchName =
    preset?.branchName || selectedInstitution?.branchName || branchId || 'Selected Institution';

  const handleSubmit = async () => {
    if (!db) {
      toast({ variant: 'destructive', title: 'Database unavailable', description: 'Firestore connection not initialized.' });
      return;
    }
    if (!branchId) {
      toast({ variant: 'destructive', title: 'Institution Required', description: 'Please select the responsible institution.' });
      return;
    }
    if (!observation.trim() || !requiredAction.trim()) {
      toast({ variant: 'destructive', title: 'Observation & Required Action Required', description: 'Please specify the audit observation and corrective action.' });
      return;
    }

    setSubmitting(true);
    try {
      const now = new Date();
      const referenceNo = `OBJ-${now.getFullYear()}-${String(Date.now()).slice(-6)}`;
      const payload = {
        referenceNo,
        branchId,
        branchName: resolvedBranchName,
        module: moduleName,
        transactionId: preset?.transactionId || '',
        transactionRef: transactionRef.trim() || referenceNo,
        transactionType: preset?.transactionType || moduleName,
        amount: Math.max(0, Number(amount) || 0),
        severity,
        observation: observation.trim(),
        requiredAction: requiredAction.trim(),
        deadline,
        supportingRefs: supportingRefs.trim(),
        status: 'Open',
        issuedBy: currentUser?.uid || currentUserProfile?.uid || 'auditor',
        issuedByName:
          currentUserProfile?.displayName ||
          currentUserProfile?.name ||
          currentUser?.email ||
          'Internal Auditor',
        issuedAt: now.toISOString(),
        responses: [],
        resolutionCertificate: null,
        updatedAt: now.toISOString(),
      };

      await addDoc(collection(db, 'audit_objections'), payload);

      // Record immutable executive audit trail
      if (currentUserProfile) {
        await logExecutiveAction({
          currentUser: currentUserProfile,
          branchId,
          branchName: resolvedBranchName,
          actionType: 'CREATE',
          module: 'audit_objections',
          resourceId: referenceNo,
          resourceType: 'AuditObjection',
          updatedValue: payload,
          remarks: `Raised ${severity} Audit Objection [${referenceNo}] on ${moduleName}`,
        });
      }

      toast({
        title: `Audit Objection Issued (${referenceNo})`,
        description: `Published to ${resolvedBranchName} Institutional & Principal portals.`,
      });
      onOpenChange(false);
      onSuccess?.(referenceNo);
    } catch (error: unknown) {
      toast({
        variant: 'destructive',
        title: 'Could Not Issue Objection',
        description: (error instanceof Error ? error.message : String(error)) || 'Permission or Firestore error occurred.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl rounded-3xl p-6 max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-lg font-black flex items-center gap-2 text-rose-700">
            <ShieldAlert className="h-5 w-5" /> Raise Official Audit Objection
          </DialogTitle>
          <DialogDescription className="text-xs">
            Issued objections are permanently logged with a unique reference number and routed immediately to the Institution and Principal portals for corrective action.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">Institution</Label>
              <Select value={branchId} onValueChange={setBranchId}>
                <SelectTrigger className="h-9 rounded-xl text-xs font-semibold">
                  <SelectValue placeholder="Select institution..." />
                </SelectTrigger>
                <SelectContent className="max-h-64">
                  {institutions.map((inst) => (
                    <SelectItem key={inst.branchId} value={inst.branchId} className="text-xs font-medium">
                      {inst.branchName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-bold">Financial Module</Label>
              <Select value={moduleName} onValueChange={setModuleName}>
                <SelectTrigger className="h-9 rounded-xl text-xs font-semibold">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {[
                    'Fee Management',
                    'Salary Management',
                    'Financial Accounting',
                    'Budget & Grants',
                    'Purchase & Bills',
                    'Banking & Cash Control',
                    'Advances & Recovery',
                    'Inventory & Assets',
                  ].map((m) => (
                    <SelectItem key={m} value={m} className="text-xs">
                      {m}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">Severity</Label>
              <div className="grid grid-cols-3 gap-1">
                {(['Minor', 'Major', 'Critical'] as const).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setSeverity(lvl)}
                    className={cn(
                      'h-9 rounded-xl border text-xs font-black transition-all',
                      severity === lvl
                        ? lvl === 'Critical'
                          ? 'bg-rose-600 text-white border-rose-600'
                          : lvl === 'Major'
                          ? 'bg-amber-500 text-slate-950 border-amber-500'
                          : 'bg-slate-800 text-white border-slate-800'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    )}
                  >
                    {lvl}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-bold">Financial Amount Involved (₹)</Label>
              <Input
                type="number"
                min="0"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="h-9 rounded-xl font-mono text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-bold">Response Deadline</Label>
              <Input
                type="date"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="h-9 rounded-xl text-xs"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">Transaction / Voucher Reference</Label>
              <Input
                value={transactionRef}
                onChange={(e) => setTransactionRef(e.target.value)}
                placeholder="e.g., REC-2026, JV-042, BILL-118..."
                className="h-9 rounded-xl font-mono text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-bold">Supporting Evidence Refs</Label>
              <Input
                value={supportingRefs}
                onChange={(e) => setSupportingRefs(e.target.value)}
                placeholder="e.g., Bank stmt date, Quotation check, UTR..."
                className="h-9 rounded-xl text-xs"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-bold">Audit Observation *</Label>
            <Textarea
              rows={3}
              value={observation}
              onChange={(e) => setObservation(e.target.value)}
              placeholder="Describe the verified discrepancy, missing evidence, or policy breach..."
              className="rounded-xl text-xs"
            />
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-bold">Required Corrective Action *</Label>
            <Textarea
              rows={2}
              value={requiredAction}
              onChange={(e) => setRequiredAction(e.target.value)}
              placeholder="Specify corrective adjustment, reversal voucher, or supporting proof required..."
              className="rounded-xl text-xs"
            />
          </div>

          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 flex items-start gap-2 text-[11px] text-amber-900">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
            <span>
              Original accounting source entries cannot be silently altered. Any post-posting correction must use an authorised reversal or adjustment entry referencing this objection number.
            </span>
          </div>
        </div>

        <DialogFooter className="gap-2 sm:gap-0">
          <Button variant="outline" onClick={() => onOpenChange(false)} className="rounded-xl text-xs font-bold">
            Cancel
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={submitting}
            className="rounded-xl text-xs font-black bg-rose-600 hover:bg-rose-700 text-white"
          >
            {submitting ? 'Issuing Official Objection...' : 'Issue Official Audit Objection'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Reusable trigger button placed on all Financial Slides for Internal Auditor / Secretary Education.
 * Hidden for Developer (no operational powers) and Branch/Staff users.
 */
export function RaiseAuditObjectionButton({
  preset,
  label = 'Raise Audit Objection',
  size = 'sm',
  className,
}: {
  preset?: RaiseAuditObjectionPreset;
  label?: string;
  size?: 'sm' | 'default';
  className?: string;
}) {
  const { currentUserRole, currentUserProfile } = useData();
  const [open, setOpen] = React.useState(false);

  const portalId = resolvePortalId(currentUserRole, currentUserProfile?.role);
  const canRaise = portalId === 'auditor' || portalId === 'secretary_education';

  if (!canRaise) return null;

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size={size}
        onClick={() => setOpen(true)}
        className={cn(
          'rounded-xl border-rose-300 bg-rose-50/80 text-rose-800 hover:bg-rose-100 hover:text-rose-900 font-bold text-xs gap-1.5 print:hidden',
          className
        )}
      >
        <ShieldAlert className="h-3.5 w-3.5 text-rose-600" />
        <span>{label}</span>
        <Badge className="ml-0.5 bg-rose-600 text-white text-[9px] px-1.5 py-0">Audit</Badge>
      </Button>
      <RaiseAuditObjectionDialog open={open} onOpenChange={setOpen} preset={preset} />
    </>
  );
}
