'use client';

import * as React from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useToast } from '@/hooks/use-toast';
import { useData } from '@/context/data-context';
import { useUser } from '@/firebase';
import type { Employee } from '@/lib/types';
import {
  KeyRound,
  ShieldCheck,
  ShieldAlert,
  Copy,
  Printer,
  RefreshCw,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Sparkles,
  Users,
  IdCard,
  Building,
  Check,
} from 'lucide-react';
import { format, parseISO, isValid } from 'date-fns';

interface GeneratedCodeResult {
  employeeId: string;
  staffName: string;
  staffId: string;
  branchId: string;
  signupCode: string;
  generatedAt: string;
  expiresAt: string;
  status: string;
}

interface GenerateSignupCodeDialogProps {
  /** If provided, generates code for this specific employee */
  targetEmployee?: Employee | null;
  /** Optional custom trigger button */
  trigger?: React.ReactNode;
  /** Open state when controlled externally */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Optional callback after successful generation */
  onSuccess?: () => void;
}

export function GenerateSignupCodeDialog({
  targetEmployee,
  trigger,
  open: controlledOpen,
  onOpenChange: setControlledOpen,
  onSuccess,
}: GenerateSignupCodeDialogProps) {
  const [internalOpen, setInternalOpen] = React.useState(false);
  const open = controlledOpen !== undefined ? controlledOpen : internalOpen;
  const setOpen = setControlledOpen || setInternalOpen;

  const { toast } = useToast();
  const { user } = useUser();
  const { employees, branches, currentUserProfile, currentUserRole } = useData();

  const [selectedEmpIds, setSelectedEmpIds] = React.useState<string[]>([]);
  const [isGenerating, setIsGenerating] = React.useState(false);
  const [generatedResults, setGeneratedResults] = React.useState<GeneratedCodeResult[]>([]);
  const [copiedCode, setCopiedCode] = React.useState<string | null>(null);

  const isBulkMode = !targetEmployee;

  // Sync selected employee when single targetEmployee changes
  React.useEffect(() => {
    if (targetEmployee) {
      setSelectedEmpIds([targetEmployee.id]);
    } else {
      setSelectedEmpIds([]);
    }
    setGeneratedResults([]);
    setCopiedCode(null);
  }, [targetEmployee, open]);

  // Filter candidates for bulk mode
  const eligibleEmployees = React.useMemo(() => {
    const branchId = currentUserProfile?.branchId;
    const isBranchRole = currentUserRole === 'branch' || (currentUserProfile?.role as string) === 'branch_manager';

    return (employees || []).filter((emp) => {
      // Branch users are restricted to their branch
      if (isBranchRole && branchId) {
        if (emp.branchId !== branchId && (emp as any).branchCode !== currentUserProfile?.branchCode) {
          return false;
        }
      }
      return emp.status !== 'Inactive';
    });
  }, [employees, currentUserProfile, currentUserRole]);

  const handleSelectAll = () => {
    if (selectedEmpIds.length === eligibleEmployees.length) {
      setSelectedEmpIds([]);
    } else {
      setSelectedEmpIds(eligibleEmployees.map((e) => e.id));
    }
  };

  const handleToggleSelect = (id: string) => {
    setSelectedEmpIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleGenerate = async () => {
    if (selectedEmpIds.length === 0) {
      toast({
        variant: 'destructive',
        title: 'Selection Required',
        description: 'Please select at least one staff member to generate a signup code.',
      });
      return;
    }

    if (!user) {
      toast({
        variant: 'destructive',
        title: 'Authentication Required',
        description: 'Please sign in to generate authorized signup codes.',
      });
      return;
    }

    setIsGenerating(true);
    try {
      const token = await user.getIdToken();
      const res = await fetch('/api/auth/staff-signup-codes/regenerate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ employeeIds: selectedEmpIds }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to generate signup codes.');
      }

      setGeneratedResults(data.codes || []);
      toast({
        title: 'Signup Code Issued Successfully 🔑',
        description: `Generated ${data.count} secure, single-use signup code(s) with 30-day validity.`,
      });

      if (onSuccess) onSuccess();
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'Generation Failed',
        description: (err instanceof Error ? err.message : String(err)) || 'Could not generate signup codes.',
      });
    } finally {
      setIsGenerating(false);
    }
  };

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      toast({
        title: 'Code Copied to Clipboard 📋',
        description: `Signup code ${code} is ready to share with the staff member.`,
      });
      setTimeout(() => setCopiedCode(null), 2500);
    } catch (_) {}
  };

  const handlePrintSlip = (result: GeneratedCodeResult) => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;

    const formattedDate = isValid(parseISO(result.generatedAt))
      ? format(parseISO(result.generatedAt), 'dd MMM yyyy, hh:mm a')
      : new Date().toLocaleDateString();

    const formattedExpiry = isValid(parseISO(result.expiresAt))
      ? format(parseISO(result.expiresAt), 'dd MMM yyyy')
      : '30 Days from issue';

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>SGPC Ledger — Staff Registration Slip</title>
          <style>
            body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; padding: 24px; color: #0f172a; margin: 0; }
            .card { border: 2px dashed #0284c7; border-radius: 16px; padding: 24px; max-width: 480px; margin: 0 auto; background: #f8fafc; }
            .header { text-align: center; border-bottom: 2px solid #e2e8f0; padding-bottom: 12px; margin-bottom: 16px; }
            .title { font-size: 16px; font-weight: 900; text-transform: uppercase; letter-spacing: 1px; color: #0369a1; }
            .subtitle { font-size: 11px; font-weight: 700; color: #64748b; margin-top: 4px; }
            .code-box { background: #0369a1; color: white; border-radius: 12px; padding: 14px; text-align: center; margin: 16px 0; }
            .code-label { font-size: 10px; font-weight: 800; text-transform: uppercase; letter-spacing: 2px; opacity: 0.85; }
            .code-val { font-size: 24px; font-weight: 900; letter-spacing: 4px; font-family: monospace; margin-top: 4px; }
            .details { font-size: 12px; line-height: 1.8; color: #334155; }
            .row { display: flex; justify-content: space-between; border-bottom: 1px solid #f1f5f9; padding: 4px 0; }
            .label { font-weight: 700; color: #64748b; }
            .val { font-weight: 800; }
            .footer { margin-top: 16px; text-align: center; font-size: 10px; color: #94a3b8; font-weight: 600; }
            @media print { body { padding: 0; } .card { border: 1px solid #0284c7; } }
          </style>
        </head>
        <body>
          <div class="card">
            <div class="header">
              <div class="title">SGPC LEDGER INSTITUTIONAL ERP</div>
              <div class="subtitle">Confidential Staff Registration Access Code</div>
            </div>
            <div class="code-box">
              <div class="code-label">One-Time Staff Signup Code</div>
              <div class="code-val">${result.signupCode}</div>
            </div>
            <div class="details">
              <div class="row"><span class="label">Staff Name:</span><span class="val">${result.staffName}</span></div>
              <div class="row"><span class="label">Staff ID:</span><span class="val">${result.staffId}</span></div>
              <div class="row"><span class="label">Issue Date:</span><span class="val">${formattedDate}</span></div>
              <div class="row"><span class="label">Valid Until:</span><span class="val">${formattedExpiry}</span></div>
              <div class="row"><span class="label">Portal:</span><span class="val">https://www.sgpcledger.org/login/staff</span></div>
            </div>
            <div class="footer">
              This code is bound to your authorized personnel dossier and will be permanently consumed upon account activation. Do not share.
            </div>
          </div>
          <script>window.print();</script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  const getStaffStatusBadge = (emp: Employee) => {
    if (emp.userId) {
      return (
        <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30 text-[9px] font-black uppercase">
          <CheckCircle2 className="h-2.5 w-2.5 mr-1" /> Active Account
        </Badge>
      );
    }
    if (emp.signupCodeConsumed) {
      return (
        <Badge variant="outline" className="text-amber-700 dark:text-amber-400 border-amber-300 text-[9px] font-black uppercase">
          <Clock className="h-2.5 w-2.5 mr-1" /> Code Used / Deleted
        </Badge>
      );
    }
    if (emp.signupCode) {
      return (
        <Badge className="bg-sky-500/15 text-sky-700 dark:text-sky-400 border-sky-500/30 text-[9px] font-black uppercase">
          <ShieldCheck className="h-2.5 w-2.5 mr-1" /> Code Active
        </Badge>
      );
    }
    return (
      <Badge variant="outline" className="text-slate-500 text-[9px] font-bold uppercase">
        Not Generated
      </Badge>
    );
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {trigger ? (
        <DialogTrigger asChild>{trigger}</DialogTrigger>
      ) : isBulkMode ? (
        <DialogTrigger asChild>
          <Button
            variant="outline"
            size="sm"
            className="rounded-2xl border-primary/30 bg-primary/5 hover:bg-primary/10 text-primary font-black uppercase text-[10px] tracking-wider h-11 px-4 shadow-sm flex items-center gap-2"
          >
            <KeyRound className="h-4 w-4 text-primary" />
            <span>Generate Codes</span>
          </Button>
        </DialogTrigger>
      ) : null}

      <DialogContent className="sm:max-w-xl max-h-[90vh] flex flex-col rounded-3xl border-none shadow-2xl p-6 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100">
        <DialogHeader className="pb-3 border-b">
          <div className="flex items-center gap-2.5">
            <div className="h-10 w-10 rounded-2xl bg-primary/10 flex items-center justify-center text-primary">
              <KeyRound className="h-5 w-5" />
            </div>
            <div>
              <DialogTitle className="text-lg font-black tracking-tight">
                {isBulkMode ? 'Bulk Generate Staff Signup Codes' : 'Issue New Staff Signup Code'}
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground font-medium">
                {isBulkMode
                  ? 'Generate branch-bound, single-use registration codes for staff members with 30-day validity.'
                  : `Generate a replacement registration code for ${targetEmployee?.name || 'this staff member'}.`}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {generatedResults.length > 0 ? (
          /* Success Results View */
          <div className="space-y-4 py-2">
            <div className="p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 flex items-center gap-3">
              <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
              <div className="text-xs">
                <span className="font-bold text-emerald-900 dark:text-emerald-200 block">
                  Successfully Issued {generatedResults.length} Signup Code(s)
                </span>
                <span className="text-emerald-700 dark:text-emerald-400">
                  Previous codes have been retired. Staff can activate their account using these single-use codes.
                </span>
              </div>
            </div>

            <ScrollArea className="max-h-72 pr-2">
              <div className="space-y-2.5">
                {generatedResults.map((result) => (
                  <div
                    key={result.employeeId}
                    className="p-3.5 rounded-2xl border bg-slate-50 dark:bg-slate-900 flex items-center justify-between gap-3 shadow-xs"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-black text-xs text-foreground uppercase tracking-tight">
                          {result.staffName}
                        </span>
                        <Badge variant="outline" className="text-[9px] font-mono text-muted-foreground px-1.5 py-0">
                          {result.staffId}
                        </Badge>
                      </div>
                      <div className="flex items-center gap-2 mt-1">
                        <span className="font-mono font-black text-sm text-primary tracking-wider">
                          {result.signupCode}
                        </span>
                        <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 text-[8px] font-bold uppercase">
                          Single-Use Active
                        </Badge>
                      </div>
                      <span className="text-[10px] text-muted-foreground block mt-0.5">
                        Expires: {isValid(parseISO(result.expiresAt)) ? format(parseISO(result.expiresAt), 'dd MMM yyyy') : '30 Days'}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => handleCopyCode(result.signupCode)}
                        className="h-8 px-2.5 rounded-xl text-xs font-bold gap-1"
                        title="Copy code to clipboard"
                      >
                        {copiedCode === result.signupCode ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                            <span className="text-emerald-600">Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            <span>Copy</span>
                          </>
                        )}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => handlePrintSlip(result)}
                        className="h-8 px-2.5 rounded-xl text-xs font-bold gap-1"
                        title="Print official registration slip"
                      >
                        <Printer className="h-3.5 w-3.5" />
                        <span>Print</span>
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </ScrollArea>
          </div>
        ) : (
          /* Selection / Confirmation View */
          <div className="space-y-4 py-2">
            {isBulkMode ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
                    Select Staff Personnel ({selectedEmpIds.length} of {eligibleEmployees.length} selected)
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={handleSelectAll}
                    className="h-7 text-xs font-bold text-primary hover:text-primary/80"
                  >
                    {selectedEmpIds.length === eligibleEmployees.length ? 'Deselect All' : 'Select All'}
                  </Button>
                </div>

                <ScrollArea className="max-h-64 border rounded-2xl p-2 bg-slate-50/50 dark:bg-slate-900/50">
                  <div className="space-y-1.5">
                    {eligibleEmployees.map((emp) => {
                      const isSelected = selectedEmpIds.includes(emp.id);
                      return (
                        <div
                          key={emp.id}
                          onClick={() => handleToggleSelect(emp.id)}
                          className={`p-2.5 rounded-xl cursor-pointer transition-all flex items-center justify-between gap-3 border ${
                            isSelected
                              ? 'bg-primary/10 border-primary/40 shadow-xs'
                              : 'bg-white dark:bg-slate-900 border-transparent hover:bg-slate-100 dark:hover:bg-slate-800'
                          }`}
                        >
                          <div className="flex items-center gap-2.5">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => {}}
                              className="h-4 w-4 rounded text-primary focus:ring-primary cursor-pointer"
                            />
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-xs uppercase">{emp.name}</span>
                                <span className="text-[10px] text-muted-foreground font-mono">
                                  {emp.employeeId || emp.staffId || (emp.srNo ? `#${emp.srNo}` : emp.id.slice(0, 6))}
                                </span>
                              </div>
                              <span className="text-[10px] text-muted-foreground block">{emp.designation}</span>
                            </div>
                          </div>
                          {getStaffStatusBadge(emp)}
                        </div>
                      );
                    })}
                  </div>
                </ScrollArea>
              </div>
            ) : (
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-xs font-black uppercase text-foreground block">
                      {targetEmployee?.name}
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      Staff ID: {targetEmployee?.employeeId || targetEmployee?.staffId || (targetEmployee?.srNo ? `#${targetEmployee.srNo}` : targetEmployee?.id)}
                    </span>
                  </div>
                  {targetEmployee && getStaffStatusBadge(targetEmployee)}
                </div>

                {targetEmployee?.signupCode && (
                  <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
                    <span className="text-[11px] text-amber-800 dark:text-amber-300">
                      Existing code <code className="font-mono font-bold">{targetEmployee.signupCode}</code> will be retired and replaced immediately.
                    </span>
                  </div>
                )}
              </div>
            )}

            <div className="p-3 rounded-2xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 text-[11px] text-sky-800 dark:text-sky-300 space-y-1">
              <div className="font-bold flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-sky-600 shrink-0" />
                <span>Cryptographic Single-Use Policy</span>
              </div>
              <p className="leading-relaxed opacity-90">
                Signup codes are strictly single-use and bound to the staff member&apos;s authoritative branch dossier. Accounts deleted from the backend require a newly generated code to register.
              </p>
            </div>
          </div>
        )}

        <DialogFooter className="pt-3 border-t gap-2 sm:justify-between">
          <Button
            type="button"
            variant="ghost"
            onClick={() => setOpen(false)}
            className="rounded-xl text-xs font-bold"
          >
            {generatedResults.length > 0 ? 'Done' : 'Cancel'}
          </Button>

          {generatedResults.length === 0 && (
            <Button
              type="button"
              disabled={isGenerating || selectedEmpIds.length === 0}
              onClick={handleGenerate}
              className="rounded-xl font-black text-xs uppercase tracking-wider bg-primary text-white shadow-md gap-2 px-5"
            >
              {isGenerating ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
              <span>{isGenerating ? 'Generating...' : `Generate ${selectedEmpIds.length} Code(s)`}</span>
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
