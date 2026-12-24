'use client';

import * as React from 'react';
import { useState, useMemo } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Calculator,
  CheckCircle2,
  Clock,
  Fingerprint,
  FileCheck2,
  AlertTriangle,
  ArrowRight,
  ArrowLeft,
  ShieldCheck,
  Building2,
  Landmark,
  Coins,
  Send,
  Lock,
  FileSpreadsheet,
  RefreshCw,
  Users,
  Eye,
} from 'lucide-react';
import { useData } from '@/context/data-context';
import {
  PayrollRunRecord,
  PayGroup,
  runPrePayrollValidation,
  PrePayrollValidationItem,
  generateSalaryJournalLines,
  saveStoredPayrollRuns,
  getStoredPayrollRuns,
  MONTH_NAMES,
} from '@/lib/payroll/payroll-processing-engine';
import { resolveAttendanceVerification } from '@/lib/payroll/payroll-integrity';

interface PayrollRunWizardProps {
  onComplete?: (run: PayrollRunRecord) => void;
  currentUserRole?: string;
  currentUserProfile?: any;
}

export function PayrollRunWizard({ onComplete, currentUserRole, currentUserProfile }: PayrollRunWizardProps) {
  const { toast } = useToast();
  const { employees, salaries, selectedUserIdForAdmin, leaveRequests } = useData();

  const today = new Date();
  const [currentStep, setCurrentStep] = useState<number>(1);
  const [selectedMonth, setSelectedMonth] = useState<number>(today.getMonth() + 1);
  const [selectedYear, setSelectedYear] = useState<number>(today.getFullYear());
  const [selectedPayGroup, setSelectedPayGroup] = useState<PayGroup>('all');
  const isProcessing = false;

  // Filter actual salaries for selected period and branch
  const relevantSalaries = useMemo(() => {
    return salaries.filter(s => {
      const matchPeriod = s.month === selectedMonth && s.year === selectedYear;
      if (!matchPeriod) return false;
      const branch = selectedUserIdForAdmin || currentUserProfile?.branchId;
      return Boolean(branch) && s.branchId === branch;
    });
  }, [salaries, selectedMonth, selectedYear, selectedUserIdForAdmin, currentUserProfile?.branchId]);

  // Actual staff count
  const activeStaffCount = relevantSalaries.length;

  // Real financial aggregates (0 if no draft computed yet, not hardcoded demo data)
  const grossSalary = useMemo(() => {
    return relevantSalaries.reduce((sum, s) => sum + Math.round(Number(s.grossSalary || (s as any).totalSalary || 0)), 0);
  }, [relevantSalaries]);

  const totalDeductions = useMemo(() => {
    return relevantSalaries.reduce((sum, s) => sum + Math.round(Number(s.totalDeductions || (Number((s as any).epf || (s as any).pfDeduction || 0) + Number(s.advanceDeduction || 0) + Number(s.otherDeductions || 0)))), 0);
  }, [relevantSalaries]);

  const netPayable = useMemo(() => {
    return relevantSalaries.reduce((sum, s) => sum + Math.round(Number(s.netSalary || 0)), 0);
  }, [relevantSalaries]);

  const [approvedMonthlyBudget, setApprovedMonthlyBudget] = useState(0);

  // Dynamic pre-payroll validations based on genuine staff data
  const validations = useMemo<PrePayrollValidationItem[]>(() => {
    if (employees.length === 0) return [];
    const branch = selectedUserIdForAdmin || currentUserProfile?.branchId;
    const scopedEmployees = (employees as any[]).filter((employee) => !branch || employee.branchId === branch);
    const salaryByEmployee = new Map<string, any>();
    (relevantSalaries as any[]).forEach((salary) => {
      if (!salaryByEmployee.has(salary.employeeId)) salaryByEmployee.set(salary.employeeId, salary);
    });

    const attendanceStatuses = scopedEmployees.map((employee) => {
      const salary = salaryByEmployee.get(employee.id);
      const verification = resolveAttendanceVerification(salary || null);
      return {
        employeeId: employee.id,
        employeeName: employee.name || employee.displayName,
        verified: verification === 'verified' || verification === 'legacy',
        missing: !salary || verification === 'missing',
      };
    });

    const duplicateSalaryEmployeeIds = Array.from(
      (relevantSalaries as any[]).reduce<Set<string>>((duplicates, salary) => {
        const count = (relevantSalaries as any[]).filter((row) => row.employeeId === salary.employeeId).length;
        if (count > 1) duplicates.add(salary.employeeId);
        return duplicates;
      }, new Set<string>())
    );

    const negativeNetEmployeeIds = (relevantSalaries as any[])
      .filter((salary) => Number(salary.netSalary ?? salary.netPayable ?? 0) < 0)
      .map((salary) => salary.employeeId);

    const pendingLeaveEmployees = (leaveRequests || [])
      .filter((leave: any) => ['Pending', 'HR_Verified'].includes(String(leave.status || '')))
      .filter((leave: any) => scopedEmployees.some((employee) => employee.id === leave.employeeId))
      .map((leave: any) => ({
        employeeId: leave.employeeId,
        employeeName: scopedEmployees.find((employee) => employee.id === leave.employeeId)?.name,
      }));

    return runPrePayrollValidation({
      month: selectedMonth,
      year: selectedYear,
      employees: scopedEmployees,
      salaries: relevantSalaries as any,
      approvedBudgetMonthly: approvedMonthlyBudget,
      attendanceStatuses,
      pendingLeaveEmployees,
      duplicateSalaryEmployeeIds,
      negativeNetEmployeeIds,
    });
  }, [employees, relevantSalaries, selectedMonth, selectedYear, approvedMonthlyBudget, selectedUserIdForAdmin, currentUserProfile?.branchId, leaveRequests]);

  const attendanceCoverage = useMemo(() => {
    const branch = selectedUserIdForAdmin || currentUserProfile?.branchId;
    const scopedEmployees = (employees as any[]).filter((employee) => !branch || employee.branchId === branch);
    const salaryByEmployee = new Map<string, any>();
    (relevantSalaries as any[]).forEach((salary) => {
      if (!salaryByEmployee.has(salary.employeeId)) salaryByEmployee.set(salary.employeeId, salary);
    });
    let verified = 0;
    let unverified = 0;
    let lastSaved = '';
    scopedEmployees.forEach((employee) => {
      const salary = salaryByEmployee.get(employee.id);
      const state = resolveAttendanceVerification(salary || null);
      if (state === 'verified' || state === 'legacy') verified++;
      else unverified++;
      if (salary?.attendanceSavedAt && salary.attendanceSavedAt > lastSaved) lastSaved = salary.attendanceSavedAt;
    });
    return { verified, unverified, total: scopedEmployees.length, lastSaved };
  }, [employees, relevantSalaries, selectedUserIdForAdmin, currentUserProfile?.branchId]);

  const syncTimestamp = attendanceCoverage.lastSaved
    ? new Date(attendanceCoverage.lastSaved).toLocaleString('en-IN')
    : 'No attendance saved';
  const totalStaff = activeStaffCount;
  const presentDaysAvg = relevantSalaries.length > 0
    ? Number((relevantSalaries.reduce((sum, s) => sum + Number((s as any).presentDays || (s as any).salaryDays || 0), 0) / relevantSalaries.length).toFixed(1))
    : 0;
  const lwpDaysTotal = relevantSalaries.reduce((sum, s) => sum + Number(s.lwp || 0), 0);

  const monthName = MONTH_NAMES[selectedMonth - 1] || 'Current Month';
  const isBudgetSafe = grossSalary <= approvedMonthlyBudget;
  const budgetVariance = approvedMonthlyBudget - grossSalary;

  // Handle step navigation
  const handleNextStep = () => {
    if (currentStep < 5) {
      setCurrentStep(prev => prev + 1);
    }
  };

  const handlePrevStep = () => {
    if (currentStep > 1) {
      setCurrentStep(prev => prev - 1);
    }
  };

  // This wizard is a review workspace, not an approval or posting authority.
  const handleFinalizePayroll = () => {
    toast({ title: 'Review salary records', description: 'Use Salary Desk Final Review for authorized submission and approval. No salary has been posted or paid.' });
  };

  return (
    <Card className="rounded-3xl border-slate-200 shadow-sm overflow-hidden">
      {/* 1. Header with Month & Pay Group Filter */}
      <CardHeader className="bg-gradient-to-r from-slate-900 via-[#0f2744] to-slate-900 p-6 text-white">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Badge className="bg-amber-400 text-slate-950 font-black text-[10px] uppercase tracking-wider">
                Zoho Payroll Standard
              </Badge>
              <Badge variant="outline" className="border-emerald-400/40 text-emerald-300 text-[10px] font-bold">
                <Fingerprint className="mr-1 h-3 w-3" /> Attendance review required
              </Badge>
            </div>
            <CardTitle className="text-xl md:text-2xl font-black text-white">
              Guided Monthly Payroll Run Wizard
            </CardTitle>
            <CardDescription className="text-xs text-slate-300">
              ਮਾਸਿਕ ਤਨਖਾਹ ਪ੍ਰੋਸੈਸਿੰਗ • 5-Step Automated Workflow from Attendance to Bank NEFT
            </CardDescription>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <Select value={String(selectedMonth)} onValueChange={v => setSelectedMonth(Number(v))}>
              <SelectTrigger className="w-[130px] h-9 text-xs font-bold bg-slate-800 border-slate-700 text-white rounded-xl">
                <SelectValue placeholder="Month" />
              </SelectTrigger>
              <SelectContent className="rounded-xl border-slate-700 bg-slate-900 text-white">
                {MONTH_NAMES.map((name, i) => (
                  <SelectItem key={i} value={String(i + 1)} className="text-xs font-semibold">
                    {name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={selectedPayGroup} onValueChange={(v: any) => setSelectedPayGroup(v)}>
              <SelectTrigger className="w-[160px] h-9 text-xs font-bold bg-slate-800 border-slate-700 text-white rounded-xl">
                <SelectValue placeholder="Pay Group" />
              </SelectTrigger>
              <SelectContent className="rounded-xl border-slate-700 bg-slate-900 text-white">
                <SelectItem value="all" className="text-xs font-semibold">All Staff Groups</SelectItem>
                <SelectItem value="teaching" className="text-xs font-semibold">Teaching Faculty</SelectItem>
                <SelectItem value="non_teaching" className="text-xs font-semibold">Non-Teaching Staff</SelectItem>
                <SelectItem value="contractual" className="text-xs font-semibold">Contractual / 89-Day</SelectItem>
                <SelectItem value="support_staff" className="text-xs font-semibold">Transport & Support</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* 2. Wizard Stepper Bar */}
        <div className="grid grid-cols-5 gap-2 pt-6">
          {[
            { num: 1, title: 'Sync Attendance', punjabi: 'ਹਾਜ਼ਰੀ ਮਿਲਾਨ' },
            { num: 2, title: 'Salary Structure', punjabi: 'ਤਨਖਾਹ ਢਾਂਚਾ' },
            { num: 3, title: 'Calculations', punjabi: 'ਕਟੌਤੀਆਂ ਤੇ ਨੈੱਟ' },
            { num: 4, title: 'Audit & Exceptions', punjabi: 'ਆਡਿਟ ਜਾਂਚ' },
            { num: 5, title: 'Review', punjabi: 'ਮਨਜ਼ੂਰੀ ਤੇ ਪੋਸਟ' },
          ].map(step => {
            const isActive = currentStep === step.num;
            const isCompleted = currentStep > step.num;

            return (
              <div key={step.num} className="text-center space-y-1">
                <div
                  className={`h-2 rounded-full transition-all duration-300 ${isActive
                    ? 'bg-amber-400 shadow-md shadow-amber-400/50'
                    : isCompleted
                      ? 'bg-emerald-500'
                      : 'bg-slate-700'
                    }`}
                />
                <span
                  className={`text-[10px] font-bold block truncate ${isActive ? 'text-amber-300 font-black' : isCompleted ? 'text-emerald-400' : 'text-slate-400'
                    }`}
                >
                  {step.num}. {step.title}
                </span>
              </div>
            );
          })}
        </div>
      </CardHeader>

      {/* 3. Wizard Content Body */}
      <CardContent className="p-6">
        {/* STEP 1: SYNC ATTENDANCE & LEAVES */}
        {currentStep === 1 && (
          <div className="space-y-4 animate-in fade-in duration-300">
            <div className="flex items-center justify-between border-b pb-3">
              <div>
                <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                  <Fingerprint className="h-5 w-5 text-primary" />
                  Step 1: Sync Finalized Attendance & Leave Records
                </h3>
                <p className="text-xs text-slate-500">
                  Import biometric punches, official outdoor duties, and approved leaves for {monthName} {selectedYear}.
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => toast({ title: 'Attendance verification required', description: 'Use the Attendance Matrix and save verified attendance before reviewing salary.' })}
                className="rounded-xl text-xs font-bold"
              >
                <RefreshCw className="mr-1.5 h-3.5 w-3.5" /> Attendance instructions
              </Button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
              <div className="bg-slate-50 p-4 rounded-2xl border">
                <span className="text-xs font-bold text-slate-500 uppercase">Eligible Employees</span>
                <p className="text-2xl font-black text-slate-900 mt-1">{totalStaff}</p>
                <span className="text-[11px] text-slate-600">Across {selectedPayGroup.replace('_', ' ')}</span>
              </div>

              <div className="bg-emerald-50 p-4 rounded-2xl border border-emerald-200">
                <span className="text-xs font-bold text-emerald-700 uppercase">Average Present Days</span>
                <p className="text-2xl font-black text-emerald-800 mt-1">{presentDaysAvg} Days</p>
                <span className="text-[11px] text-emerald-600">From saved salary records</span>
              </div>

              <div className="bg-amber-50 p-4 rounded-2xl border border-amber-200">
                <span className="text-xs font-bold text-amber-700 uppercase">Total LWP Unpaid Days</span>
                <p className="text-2xl font-black text-amber-800 mt-1">{lwpDaysTotal} Days</p>
                <span className="text-[11px] text-amber-700">Prorated salary deductions</span>
              </div>

              <div className="bg-blue-50 p-4 rounded-2xl border border-blue-200">
                <span className="text-xs font-bold text-blue-700 uppercase">Biometric Status</span>
                <p className="text-base font-black text-blue-900 mt-1 flex items-center gap-1">
                  <CheckCircle2 className="h-4 w-4 text-blue-600" /> {attendanceCoverage.verified}/{attendanceCoverage.total} verified
                </p>
                <span className="text-[11px] text-blue-600">Synced: {syncTimestamp}</span>
              </div>
            </div>

            <div className="bg-slate-100 p-4 rounded-2xl border text-xs text-slate-700 space-y-1">
              <p className="font-bold text-slate-900">Attendance locking:</p>
              <p>
                Verify the attendance lock in Attendance Matrix. This wizard does not lock attendance.
              </p>
            </div>
          </div>
        )}

        {/* STEP 2: VALIDATE SALARY COMPONENTS & REVISIONS */}
        {currentStep === 2 && (
          <div className="space-y-4 animate-in fade-in duration-300">
            <div className="border-b pb-3">
              <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                <Building2 className="h-5 w-5 text-primary" />
                Step 2: Validate Employee Salary Components & Pay Structures
              </h3>
              <p className="text-xs text-slate-500">
                Review allowances, basic pay, grade pay, and newly effective salary revisions for {monthName} {selectedYear}.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Card className="rounded-2xl border-slate-200">
                <CardHeader className="pb-2">
                  <span className="text-xs font-bold text-slate-500 uppercase">Recorded Payroll Staff</span>
                  <CardTitle className="text-xl font-black text-slate-900">{relevantSalaries.length}</CardTitle>
                </CardHeader>
                <CardContent className="pt-0 text-xs text-slate-600">
                  Employees with salary records for {monthName} {selectedYear}.
                </CardContent>
              </Card>

              <Card className="rounded-2xl border-slate-200">
                <CardHeader className="pb-2">
                  <span className="text-xs font-bold text-slate-500 uppercase">Recorded Gross Salary</span>
                  <CardTitle className="text-xl font-black text-slate-900">₹{grossSalary.toLocaleString('en-IN')}</CardTitle>
                </CardHeader>
                <CardContent className="pt-0 text-xs text-slate-600">
                  Calculated from the selected period&apos;s salary records only.
                </CardContent>
              </Card>

              <Card className="rounded-2xl border-slate-200">
                <CardHeader className="pb-2">
                  <span className="text-xs font-bold text-slate-500 uppercase">Revision Verification</span>
                  <CardTitle className="text-base font-black text-slate-900">Review saved records</CardTitle>
                </CardHeader>
                <CardContent className="pt-0 text-xs text-slate-600">
                  Verify salary revisions in Revision & Claims before finalizing payroll; no demo revisions are assumed.
                </CardContent>
              </Card>
            </div>
          </div>
        )}

        {/* STEP 3: CALCULATIONS & SUMMARY */}
        {currentStep === 3 && (
          <div className="space-y-4 animate-in fade-in duration-300">
            <div className="border-b pb-3">
              <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                <Calculator className="h-5 w-5 text-emerald-600" />
                Step 3: Earnings, Deductions & Net Salary Calculations
              </h3>
              <p className="text-xs text-slate-500">
                Summary of monthly earnings, EPF/ESI statutory withholdings, advance recoveries, and net payable.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200">
                <span className="text-xs font-bold text-slate-500 uppercase">Gross Salary</span>
                <p className="text-3xl font-black text-slate-900 mt-1">₹{grossSalary.toLocaleString('en-IN')}</p>
                <p className="text-xs text-slate-500 mt-1">Includes basic, DA, allowances & arrears</p>
              </div>

              <div className="p-5 rounded-2xl bg-rose-50 border border-rose-200">
                <span className="text-xs font-bold text-rose-700 uppercase">Total Deductions</span>
                <p className="text-3xl font-black text-rose-700 mt-1">₹{totalDeductions.toLocaleString('en-IN')}</p>
                <p className="text-xs text-rose-600 mt-1">Recorded deductions</p>
              </div>

              <div className="p-5 rounded-2xl bg-emerald-50 border border-emerald-200">
                <span className="text-xs font-bold text-emerald-700 uppercase">Net Disbursable</span>
                <p className="text-3xl font-black text-emerald-700 mt-1">₹{netPayable.toLocaleString('en-IN')}</p>
                <p className="text-xs text-emerald-600 mt-1">Recorded net salary; payment not initiated</p>
              </div>
            </div>
          </div>
        )}

        {/* STEP 4: AUDIT & PRE-PAYROLL VALIDATIONS */}
        {currentStep === 4 && (
          <div className="space-y-4 animate-in fade-in duration-300">
            <div className="border-b pb-3">
              <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-amber-600" />
                Step 4: Pre-Payroll Validation & Budget Comparison
              </h3>
              <p className="text-xs text-slate-500">
                Verify salary bill against approved budget and audit individual staff flags.
              </p>
            </div>

            {/* Budget Bar */}
            <div className="p-4 rounded-2xl border bg-slate-50 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-700">Monthly Approved Budget Comparison:</span>
                <span className={isBudgetSafe ? 'text-emerald-700 font-black' : 'text-rose-700 font-black'}>
                  {approvedMonthlyBudget <= 0 ? 'Budget not verified' : isBudgetSafe ? `Under Budget by ₹${budgetVariance.toLocaleString('en-IN')}` : `Over Budget!`}
                </span>
              </div>
              <div className="w-full bg-slate-200 rounded-full h-3 overflow-hidden">
                <div
                  className={`h-full transition-all ${isBudgetSafe ? 'bg-emerald-500' : 'bg-rose-500'}`}
                  style={{ width: `${approvedMonthlyBudget > 0 ? Math.min(100, Math.round((grossSalary / approvedMonthlyBudget) * 100)) : 0}%` }}
                />
              </div>
              <div className="flex justify-between text-[11px] text-slate-500">
                <span>Salary Bill: ₹{grossSalary.toLocaleString('en-IN')}</span>
                <span>Approved Cap: ₹{approvedMonthlyBudget.toLocaleString('en-IN')}</span>
              </div>
            </div>

            {/* Validations List */}
            <div className="space-y-2">
              <h4 className="text-xs font-black text-slate-700 uppercase">Staff Pre-Payroll Flags ({validations.length})</h4>
              {validations.map(val => (
                <div key={val.id} className="p-3 rounded-xl border border-amber-200 bg-amber-50/70 flex items-start justify-between gap-3 text-xs">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-900">{val.employeeName}</span>
                      <Badge className="text-[10px] bg-amber-200 text-amber-900 uppercase font-black">{val.category}</Badge>
                    </div>
                    <p className="text-slate-700 font-medium">{val.message}</p>
                    <p className="text-slate-500 text-[11px]">Fix: {val.suggestedFix}</p>
                  </div>
                  <Button type="button" size="sm" variant="ghost" className="h-7 text-xs text-primary font-bold">
                    Resolved
                  </Button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* STEP 5: APPROVAL & ACCOUNTING POSTING */}
        {currentStep === 5 && (
          <div className="space-y-4 animate-in fade-in duration-300">
            <div className="border-b pb-3">
              <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                <Send className="h-5 w-5 text-primary" />
                Step 5: Review before authorized submission
              </h3>
              <p className="text-xs text-slate-500">
                This preview does not approve, post or initiate payment.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 rounded-2xl bg-slate-50 border space-y-3">
                <h4 className="text-xs font-black text-slate-900 uppercase flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-primary" /> Double-Entry General Ledger Impact
                </h4>
                <div className="space-y-1.5 text-xs font-mono">
                  <div className="flex justify-between py-1 border-b">
                    <span className="text-slate-700">Dr. Staff Salary Expense</span>
                    <span className="font-bold">₹{grossSalary.toLocaleString('en-IN')}</span>
                  </div>
                  <div className="flex justify-between py-1 border-b">
                    <span className="text-slate-600">Cr. EPF Payable (12%)</span>
                    <span className="text-rose-600 font-bold">Not verified</span>
                  </div>
                  <div className="flex justify-between py-1 border-b">
                    <span className="text-slate-600">Cr. ESI Payable (0.75%)</span>
                    <span className="text-rose-600 font-bold">Not verified</span>
                  </div>
                  <div className="flex justify-between py-1 border-b">
                    <span className="text-slate-600">Cr. Staff Advances Recovered</span>
                    <span className="text-rose-600 font-bold">Not verified</span>
                  </div>
                  <div className="flex justify-between py-1 font-bold bg-emerald-50 p-1.5 rounded-lg text-emerald-800">
                    <span>Cr. Net Salary Payable (Bank)</span>
                    <span>₹{netPayable.toLocaleString('en-IN')}</span>
                  </div>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-blue-50/70 border border-blue-200 space-y-3 text-xs">
                <h4 className="text-xs font-black text-blue-950 uppercase flex items-center gap-2">
                  <Landmark className="h-4 w-4 text-blue-600" /> Bank NEFT Disbursement Batch
                </h4>
                <p className="text-slate-700">
                  Recorded net salary of <strong>₹{netPayable.toLocaleString('en-IN')}</strong> to <strong>{totalStaff}</strong> employee salary records; bank verification required.
                </p>
                <div className="p-3 bg-white rounded-xl border border-blue-100 space-y-1">
                  <p className="font-bold text-slate-900">SGPC Ledger Approval Trail:</p>
                  <p className="text-slate-600 text-[11px]">
                    Approval status must be verified in Salary Desk.
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}
      </CardContent>

      {/* 4. Footer Controls */}
      <CardFooter className="bg-slate-50 border-t p-4 flex items-center justify-between">
        <Button
          type="button"
          variant="outline"
          onClick={handlePrevStep}
          disabled={currentStep === 1 || isProcessing}
          className="rounded-xl text-xs font-bold"
        >
          <ArrowLeft className="mr-1.5 h-3.5 w-3.5" /> Previous Step
        </Button>

        <div className="flex items-center gap-2">
          {currentStep < 5 ? (
            <Button
              type="button"
              onClick={handleNextStep}
              className="bg-primary text-white rounded-xl text-xs font-bold shadow-md"
            >
              Next Step <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
            </Button>
          ) : (
            <Button
              type="button"
              onClick={handleFinalizePayroll}
              disabled={isProcessing}
              className="bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black shadow-lg shadow-emerald-600/30"
            >
              <CheckCircle2 className="mr-1.5 h-4 w-4" /> Review submission instructions
            </Button>
          )}
        </div>
      </CardFooter>
    </Card>
  );
}
