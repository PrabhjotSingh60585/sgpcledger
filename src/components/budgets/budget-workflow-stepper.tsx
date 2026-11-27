'use client';

import * as React from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  CheckCircle2,
  Clock,
  Send,
  ShieldCheck,
  FileCheck2,
  ArrowRight,
  AlertTriangle,
  Lock,
  GitBranch,
  RefreshCw,
  Eye,
  Check
} from 'lucide-react';
import type { BudgetDocument, BudgetStatus } from '@/types/budget-builder';
import { useToast } from '@/hooks/use-toast';

interface BudgetWorkflowStepperProps {
  budget: BudgetDocument;
  currentUserRole?: string;
  onRefreshFinanceData: () => void;
  onSubmitForApproval: () => void;
  onPrincipalEndorse: () => void;
  onAuditorVerify: () => void;
  onSecretarySanction: () => void;
  onCreateRevision: () => void;
  isSubmitting?: boolean;
}

export function BudgetWorkflowStepper({
  budget,
  currentUserRole = 'accountant',
  onRefreshFinanceData,
  onSubmitForApproval,
  onPrincipalEndorse,
  onAuditorVerify,
  onSecretarySanction,
  onCreateRevision,
  isSubmitting = false,
}: BudgetWorkflowStepperProps) {
  const { toast } = useToast();
  const [validationModalOpen, setValidationModalOpen] = React.useState(false);

  // Derive workflow steps
  const isDraft = budget.status === 'DRAFT';
  const isSubmitted = budget.status === 'SUBMITTED';
  const isUnderReview = budget.status === 'UNDER REVIEW';
  const isApproved = budget.status === 'APPROVED' || budget.status === 'REGISTERED' || budget.status === 'ACTIVE';

  // Perform validation check
  const validationResults = React.useMemo(() => {
    const totalProposed = budget.proposedTotal || budget.heads.reduce((sum, h) => sum + (Number(h.proposedAmount) || 0), 0);
    const hasTotal = totalProposed > 0;
    const allHeadsHaveCategory = budget.heads.every(h => Boolean(h.category));
    const financeDataSynced = Boolean(budget.financeDataFetchedAt);
    const hasHeads = budget.heads.length > 0;

    const allPassed = hasTotal && allHeadsHaveCategory && hasHeads;

    return {
      hasTotal,
      totalProposed,
      allHeadsHaveCategory,
      financeDataSynced,
      hasHeads,
      allPassed,
    };
  }, [budget]);

  // Enforce SGPC hierarchical authority boundaries (Developer / non-delegated roles blocked)
  const normRole = String(currentUserRole || '').toLowerCase().trim();
  const isDeveloperRole = normRole.includes('developer');
  const canEndorseRole = !isDeveloperRole && ['principal', 'admin', 'superadmin', 'executive', 'secretary_education'].includes(normRole);
  const canAuditRole = !isDeveloperRole && ['auditor', 'admin', 'superadmin', 'executive', 'secretary_education'].includes(normRole);
  const canSanctionRole = !isDeveloperRole && !normRole.includes('assistant_director') && ['admin', 'superadmin', 'executive', 'secretary_education', 'director'].includes(normRole);

  const steps = [
    {
      num: '1',
      title: 'Fetch Finance Data',
      desc: budget.financeDataFetchedAt ? 'Finance data synchronized' : 'Ready to fetch live records',
      status: budget.financeDataFetchedAt ? 'completed' : 'active',
    },
    {
      num: '2',
      title: 'Prepare Budget',
      desc: `${budget.heads.length} heads configured`,
      status: budget.heads.length > 0 ? 'completed' : 'pending',
    },
    {
      num: '3',
      title: 'Review & Validate',
      desc: validationResults.allPassed ? 'Validation passed' : 'Pending verification',
      status: validationResults.allPassed ? 'completed' : 'pending',
    },
    {
      num: '4',
      title: 'Submit for Approval',
      desc: isDraft ? 'Draft ready for submission' : `Submitted by ${budget.submittedBy || 'Branch Maker'}`,
      status: !isDraft ? 'completed' : 'active',
    },
    {
      num: '5',
      title: 'Approval Chain',
      desc: isApproved ? 'Fully Sanctioned' : isUnderReview ? 'Under Audit Inspection' : isSubmitted ? 'Principal & Auditor Review' : 'Hierarchy Pending',
      status: isApproved ? 'completed' : !isDraft ? 'active' : 'pending',
    },
    {
      num: '6',
      title: 'Approved Register',
      desc: isApproved ? `Registered (v${budget.version})` : 'Awaiting Sanction',
      status: isApproved ? 'completed' : 'pending',
    },
  ];

  return (
    <Card className="rounded-3xl border-slate-200 bg-white shadow-xs overflow-hidden mb-6">
      <CardContent className="p-4 sm:p-5 space-y-4">
        {/* Step Progress Pills */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2">
          {steps.map(step => (
            <div
              key={step.num}
              className={`p-3 rounded-2xl border transition-all ${
                step.status === 'completed'
                  ? 'border-emerald-200 bg-emerald-50/60 text-emerald-900'
                  : step.status === 'active'
                  ? 'border-brand-300 bg-brand-50/60 text-brand-900 ring-1 ring-brand-400'
                  : 'border-slate-200 bg-slate-50 text-slate-500'
              }`}
            >
              <div className="flex items-center justify-between mb-1">
                <span className="text-[10px] font-black uppercase tracking-wider font-mono">Stage 0{step.num}</span>
                {step.status === 'completed' ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                ) : step.status === 'active' ? (
                  <Clock className="h-4 w-4 text-brand-600 animate-pulse" />
                ) : (
                  <div className="h-2 w-2 rounded-full bg-slate-300" />
                )}
              </div>
              <div className="text-xs font-black truncate">{step.title}</div>
              <div className="text-[10px] text-slate-500 truncate mt-0.5">{step.desc}</div>
            </div>
          ))}
        </div>

        {/* Action Controls Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-bold text-slate-700">Governance Status:</span>
            <Badge
              className={`text-xs font-black uppercase px-2.5 py-0.5 ${
                isApproved
                  ? 'bg-emerald-600 text-white'
                  : isUnderReview
                  ? 'bg-purple-600 text-white'
                  : isSubmitted
                  ? 'bg-amber-600 text-white'
                  : 'bg-slate-700 text-white'
              }`}
            >
              {budget.status} (v{budget.version})
            </Badge>
            {budget.submittedAt && (
              <span className="text-[11px] text-slate-500">
                Submitted {new Date(budget.submittedAt).toLocaleDateString('en-IN')} by {budget.submittedBy || 'Branch'}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Step 3: Validate */}
            <Button
              size="sm"
              variant="outline"
              onClick={() => setValidationModalOpen(true)}
              className="h-8 text-xs font-bold border-slate-300 gap-1.5"
            >
              <FileCheck2 className="h-3.5 w-3.5 text-blue-600" />
              <span>Validate &amp; Review</span>
            </Button>

            {/* Step 4: Submit button (locks submitted version) */}
            {isDraft && (
              <Button
                size="sm"
                onClick={onSubmitForApproval}
                disabled={isSubmitting || !validationResults.allPassed}
                className="h-8 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5 shadow-sm"
              >
                <Send className="h-3.5 w-3.5" />
                <span>Submit for Approval</span>
              </Button>
            )}

            {/* Step 5: Multi-tier Approval Chain actions (Role-enforced) */}
            {(isSubmitted || isUnderReview) && (
              <>
                {isSubmitted && canEndorseRole && (
                  <Button
                    size="sm"
                    onClick={onPrincipalEndorse}
                    className="h-8 text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white gap-1.5"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    <span>Principal Endorsement</span>
                  </Button>
                )}
                {onAuditorVerify && canAuditRole && (
                  <Button
                    size="sm"
                    onClick={onAuditorVerify}
                    className="h-8 text-xs font-bold bg-blue-700 hover:bg-blue-800 text-white gap-1.5 shadow-sm"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    <span>Auditor Verification</span>
                  </Button>
                )}
                {onSecretarySanction && canSanctionRole && (
                  <Button
                    size="sm"
                    onClick={onSecretarySanction}
                    className="h-8 text-xs font-bold bg-emerald-700 hover:bg-emerald-800 text-white gap-1.5 shadow-sm"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    <span>Secretary Sanction &amp; Register</span>
                  </Button>
                )}
                {isDeveloperRole && (
                  <Badge variant="outline" className="text-[10px] font-bold text-rose-700 border-rose-200 bg-rose-50">
                    Developer: Operational Financial Sanction Blocked
                  </Badge>
                )}
              </>
            )}

            {/* Step 6: Create Revision for approved budget */}
            {isApproved && (
              <Button
                size="sm"
                variant="outline"
                onClick={onCreateRevision}
                className="h-8 text-xs font-bold text-purple-700 border-purple-300 hover:bg-purple-50 gap-1.5"
              >
                <GitBranch className="h-3.5 w-3.5" />
                <span>Create Revision (v{budget.version + 1})</span>
              </Button>
            )}
          </div>
        </div>
      </CardContent>

      {/* VALIDATION & REVIEW MODAL */}
      <Dialog open={validationModalOpen} onOpenChange={setValidationModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-black flex items-center gap-2">
              <FileCheck2 className="h-5 w-5 text-blue-600" />
              Budget Review &amp; Validation Scorecard
            </DialogTitle>
            <DialogDescription className="text-xs">
              Pre-submission compliance check for {budget.budgetName} ({budget.financialYear}).
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2 text-xs">
            <div className={`p-3 rounded-xl border flex items-center justify-between ${
              validationResults.hasTotal ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-rose-50 border-rose-200 text-rose-900'
            }`}>
              <div className="space-y-0.5">
                <span className="font-bold">Total Proposed Allocation</span>
                <p className="text-[11px] opacity-80">Proposed amount must exceed ₹0</p>
              </div>
              <Badge className={validationResults.hasTotal ? 'bg-emerald-600' : 'bg-rose-600'}>
                ₹{Number(validationResults.totalProposed).toLocaleString('en-IN')}
              </Badge>
            </div>

            <div className={`p-3 rounded-xl border flex items-center justify-between ${
              validationResults.allHeadsHaveCategory ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-amber-50 border-amber-200 text-amber-900'
            }`}>
              <div className="space-y-0.5">
                <span className="font-bold">Classification Integrity</span>
                <p className="text-[11px] opacity-80">All heads assigned to Income, P/L, or Expense</p>
              </div>
              <Badge className={validationResults.allHeadsHaveCategory ? 'bg-emerald-600' : 'bg-amber-600'}>
                {validationResults.hasHeads ? `${budget.heads.length} Heads Verified` : 'No Heads'}
              </Badge>
            </div>

            <div className={`p-3 rounded-xl border flex items-center justify-between ${
              validationResults.financeDataSynced ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-blue-50 border-blue-200 text-blue-900'
            }`}>
              <div className="space-y-0.5">
                <span className="font-bold">Finance Data Linkage</span>
                <p className="text-[11px] opacity-80">Previous expenditure fetched from verified Finance</p>
              </div>
              <Badge className={validationResults.financeDataSynced ? 'bg-emerald-600' : 'bg-blue-600'}>
                {validationResults.financeDataSynced ? 'Synchronized' : 'Ready'}
              </Badge>
            </div>
          </div>

          <DialogFooter>
            <Button size="sm" variant="outline" onClick={() => setValidationModalOpen(false)}>
              Close
            </Button>
            {isDraft && validationResults.allPassed && (
              <Button
                size="sm"
                onClick={() => {
                  setValidationModalOpen(false);
                  onSubmitForApproval();
                }}
                className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5 font-bold"
              >
                <Send className="h-3.5 w-3.5" />
                Submit Proposal Now
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

