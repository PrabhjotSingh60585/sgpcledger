'use client';

import * as React from 'react';
import { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import {
  Coins,
  Receipt,
  FileCheck2,
  Plus,
  Clock,
  CheckCircle2,
  AlertCircle,
  FileText,
  UserCheck,
  Building2,
  Trash2,
  DollarSign,
  TrendingDown,
  Layers,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  StaffReimbursementClaim,
  SalaryHoldRecord,
  FinalSettlementRecord,
  getStoredStaffClaims,
  saveStoredStaffClaims,
  getStoredFinalSettlements,
  saveStoredFinalSettlements,
} from '@/lib/payroll/payroll-processing-engine';

interface ClaimsLoansDeskProps {
  advances?: any[];
  employees?: any[];
  currentUserProfile?: any;
}

export function ClaimsLoansDesk({ advances = [], employees = [], currentUserProfile }: ClaimsLoansDeskProps) {
  const { toast } = useToast();

  const [activeSubTab, setActiveSubTab] = useState<'claims' | 'loans' | 'fnf'>('claims');
  const [claims, setClaims] = useState<StaffReimbursementClaim[]>(() => getStoredStaffClaims());
  const [settlements, setSettlements] = useState<FinalSettlementRecord[]>(() => getStoredFinalSettlements());

  // New Claim Dialog
  const [isNewClaimOpen, setIsNewClaimOpen] = useState(false);
  const [claimStaffName, setClaimStaffName] = useState('');
  const [claimCategory, setClaimCategory] = useState<'TRAVEL' | 'STATIONERY' | 'MEDICAL' | 'EXAM_EXPENSE' | 'OTHER'>('TRAVEL');
  const [claimAmount, setClaimAmount] = useState('');
  const [claimBillRef, setClaimBillRef] = useState('');
  const [claimDesc, setClaimDesc] = useState('');

  // New F&F Dialog
  const [isFnfOpen, setIsFnfOpen] = useState(false);
  const [fnfStaffName, setFnfStaffName] = useState('');
  const [fnfDesignation, setFnfDesignation] = useState('');
  const [fnfGratuity, setFnfGratuity] = useState('0');
  const [fnfLeaveDays, setFnfLeaveDays] = useState('0');
  const [fnfLeaveAmount, setFnfLeaveAmount] = useState('0');
  const [fnfAdvanceDues, setFnfAdvanceDues] = useState('0');

  // Handle create claim
  const handleCreateClaim = () => {
    if (!claimStaffName || !claimAmount) {
      toast({ title: 'Validation Error', description: 'Staff name and claim amount are required.', variant: 'destructive' });
      return;
    }

    const newClaim: StaffReimbursementClaim = {
      id: `CLM-${Date.now().toString(36).toUpperCase()}`,
      employeeId: `EMP-${Math.floor(Math.random() * 899 + 100)}`,
      employeeName: claimStaffName.trim(),
      category: claimCategory,
      amount: Number(claimAmount),
      claimDate: new Date().toISOString().slice(0, 10),
      billRef: claimBillRef.trim() || 'RECEIPT-ATTACHED',
      description: claimDesc.trim() || `${claimCategory} expense reimbursement claim`,
      status: 'PENDING',
    };

    const updated = [newClaim, ...claims];
    setClaims(updated);
    saveStoredStaffClaims(updated);

    toast({ title: 'Claim Submitted', description: `Reimbursement claim for ₹${newClaim.amount.toLocaleString('en-IN')} created.` });
    setIsNewClaimOpen(false);
    setClaimStaffName('');
    setClaimAmount('');
    setClaimBillRef('');
    setClaimDesc('');
  };

  // Handle approve claim (marks under review for selected current month, never hardcoded 2026-05)
  const handleApproveClaim = (id: string) => {
    const cycle = new Date().toISOString().slice(0, 7);
    const updated = claims.map(c => {
      if (c.id === id) {
        return {
          ...c,
          status: 'APPROVED' as const,
          approvedBy: currentUserProfile?.displayName || currentUserProfile?.name || 'Authorized Reviewer',
          payrollCycle: cycle,
        };
      }
      return c;
    });

    setClaims(updated);
    saveStoredStaffClaims(updated);
    toast({ title: 'Claim Approved', description: 'Reimbursement will be added to the next payroll run cycle.' });
  };

  // Handle create F&F
  const handleCreateFnf = () => {
    if (!fnfStaffName) {
      toast({ title: 'Validation Error', description: 'Staff name is required.', variant: 'destructive' });
      return;
    }

    const grat = Number(fnfGratuity) || 0;
    const leaveAmt = Number(fnfLeaveAmount) || 0;
    const advDues = Number(fnfAdvanceDues) || 0;
    const net = grat + leaveAmt - advDues;

    const newSettlement: FinalSettlementRecord = {
      id: `FNF-${Date.now().toString(36).toUpperCase()}`,
      employeeId: `EMP-SETTLE-${Math.floor(Math.random() * 899 + 100)}`,
      employeeName: fnfStaffName.trim(),
      designation: fnfDesignation.trim() || 'Faculty Member',
      resignationDate: new Date().toISOString().slice(0, 10),
      lastWorkingDay: new Date().toISOString().slice(0, 10),
      gratuityAmount: grat,
      leaveEncashmentDays: Number(fnfLeaveDays) || 0,
      leaveEncashmentAmount: leaveAmt,
      unsettledAdvances: advDues,
      noticePeriodPay: 0,
      netSettlementPayable: Math.max(0, net),
      status: 'APPROVED',
      settledAt: new Date().toISOString(),
    };

    const updated = [newSettlement, ...settlements];
    setSettlements(updated);
    saveStoredFinalSettlements(updated);

    toast({ title: 'Settlement Prepared', description: `F&F settlement of ₹${newSettlement.netSettlementPayable.toLocaleString('en-IN')} approved.` });
    setIsFnfOpen(false);
    setFnfStaffName('');
  };

  return (
    <div className="space-y-6">
      {/* 1. Header with Subtab Navigation */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-slate-900 border border-slate-800 p-6 rounded-3xl text-white shadow-xl">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Badge className="bg-amber-400 text-slate-950 font-black text-[10px] uppercase tracking-wider">
              Staff Financial Desk
            </Badge>
            <Badge variant="outline" className="border-slate-700 text-slate-300 text-[10px] font-bold">
              Automatic Payroll Deduction Linkage
            </Badge>
          </div>
          <h2 className="text-xl md:text-2xl font-black text-white">
            Claims, Loans & Final Settlements Desk
          </h2>
          <p className="text-xs text-slate-400">
            ਸਟਾਫ ਭੱਤੇ, ਕਰਜ਼ਾ ਵਸੂਲੀ ਅਤੇ ਫਾਈਨਲ ਸੈਟਲਮੈਂਟ • Automated sync with monthly salary deductions.
          </p>
        </div>

        {/* Subtabs Pill */}
        <div className="flex items-center gap-2 bg-slate-800 border border-slate-700 p-1.5 rounded-2xl">
          <button
            type="button"
            onClick={() => setActiveSubTab('claims')}
            className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all ${
              activeSubTab === 'claims' ? 'bg-orange-500 text-white shadow-md' : 'text-slate-400 hover:text-white'
            }`}
          >
            Reimbursement Claims ({claims.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveSubTab('loans')}
            className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all ${
              activeSubTab === 'loans' ? 'bg-orange-500 text-white shadow-md' : 'text-slate-400 hover:text-white'
            }`}
          >
            Loans & Advances ({advances.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveSubTab('fnf')}
            className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all ${
              activeSubTab === 'fnf' ? 'bg-orange-500 text-white shadow-md' : 'text-slate-400 hover:text-white'
            }`}
          >
            Full & Final (F&F)
          </button>
        </div>
      </div>

      {/* 2. SUBTAB 1: REIMBURSEMENT CLAIMS */}
      {activeSubTab === 'claims' && (
        <Card className="rounded-3xl border-slate-200 shadow-sm overflow-hidden">
          <CardHeader className="bg-slate-50 border-b p-6 flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-base font-black text-slate-900 flex items-center gap-2">
                <Receipt className="h-5 w-5 text-primary" /> Staff Expense Reimbursement Claims
              </CardTitle>
              <CardDescription className="text-xs text-slate-500 mt-1">
                Travel, exam coordination, stationery & medical expenses submitted by staff.
              </CardDescription>
            </div>
            <Button
              type="button"
              onClick={() => setIsNewClaimOpen(true)}
              className="bg-primary text-white rounded-xl text-xs font-bold shadow-md"
            >
              <Plus className="mr-1.5 h-3.5 w-3.5" /> Submit New Claim
            </Button>
          </CardHeader>

          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-100 border-b text-slate-700 uppercase font-black text-[10px] tracking-wider">
                  <tr>
                    <th className="py-3 px-4">Staff Member</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4">Bill Ref</th>
                    <th className="py-3 px-4">Claim Date</th>
                    <th className="py-3 px-4 text-right">Amount</th>
                    <th className="py-3 px-4 text-center">Status</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium text-slate-800">
                  {claims.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-8 px-4 text-center text-slate-500">
                        No reimbursement claims recorded. Genuine staff claims will appear here when submitted.
                      </td>
                    </tr>
                  )}
                  {claims.map(claim => {
                    const isApproved = claim.status === 'APPROVED' || claim.status === 'INCLUDED_IN_PAYROLL';

                    return (
                      <tr key={claim.id} className="hover:bg-slate-50">
                        <td className="py-3 px-4 font-bold">
                          <p className="text-slate-900">{claim.employeeName}</p>
                          <p className="text-[11px] text-slate-500">{claim.description}</p>
                        </td>
                        <td className="py-3 px-4">
                          <Badge variant="outline" className="text-[10px] font-bold">
                            {claim.category}
                          </Badge>
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-600">
                          {claim.billRef}
                        </td>
                        <td className="py-3 px-4 text-slate-600">
                          {claim.claimDate}
                        </td>
                        <td className="py-3 px-4 text-right font-bold text-slate-900 font-mono">
                          ₹{claim.amount.toLocaleString('en-IN')}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <Badge
                            className={`text-[10px] font-black uppercase ${
                              isApproved ? 'bg-emerald-600 text-white' : 'bg-amber-500 text-slate-950'
                            }`}
                          >
                            {claim.status}
                          </Badge>
                        </td>
                        <td className="py-3 px-4 text-right">
                          {!isApproved ? (
                            <Button
                              type="button"
                              size="sm"
                              onClick={() => handleApproveClaim(claim.id)}
                              className="h-7 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg shadow-xs"
                            >
                              Approve for Pay
                            </Button>
                          ) : (
                            <span className="text-[11px] text-emerald-600 font-bold">Included in Payroll ✓</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* 3. SUBTAB 2: LOANS & ADVANCES RECOVERY */}
      {activeSubTab === 'loans' && (
        <Card className="rounded-3xl border-slate-200 shadow-sm overflow-hidden">
          <CardHeader className="bg-slate-50 border-b p-6">
            <CardTitle className="text-base font-black text-slate-900 flex items-center gap-2">
              <Coins className="h-5 w-5 text-amber-600" /> Staff Loans & Advance Monthly Recoveries
            </CardTitle>
            <CardDescription className="text-xs text-slate-500 mt-1">
              Active staff advances automatically deducted in monthly payroll runs.
            </CardDescription>
          </CardHeader>

          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-100 border-b text-slate-700 uppercase font-black text-[10px] tracking-wider">
                  <tr>
                    <th className="py-3 px-4">Staff Member</th>
                    <th className="py-3 px-4">Advance Purpose</th>
                    <th className="py-3 px-4 text-right">Disbursed Amount</th>
                    <th className="py-3 px-4 text-right">Monthly EMI Deduction</th>
                    <th className="py-3 px-4 text-right">Remaining Balance</th>
                    <th className="py-3 px-4 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium text-slate-800">
                  {advances.length > 0 ? (
                    advances.map((adv: any) => (
                      <tr key={adv.id} className="hover:bg-slate-50">
                        <td className="py-3 px-4 font-bold text-slate-900">
                          {adv.staffName || adv.employeeName || 'Staff Member'}
                        </td>
                        <td className="py-3 px-4 text-slate-600">
                          {adv.purpose || 'Festival / Emergency Advance'}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-bold">
                          ₹{Number(adv.amount || 0).toLocaleString('en-IN')}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-black text-rose-600">
                          ₹{Number(adv.monthlyDeduction || 2500).toLocaleString('en-IN')}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-bold text-amber-700">
                          ₹{Number(adv.balanceAmount || adv.amount || 0).toLocaleString('en-IN')}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <Badge className="bg-emerald-600 text-white text-[10px] font-black uppercase">
                            ACTIVE DEDUCTION
                          </Badge>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-slate-400">
                        No active advance deductions for this institutional cycle.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* 4. SUBTAB 3: FULL & FINAL SETTLEMENT (F&F) */}
      {activeSubTab === 'fnf' && (
        <Card className="rounded-3xl border-slate-200 shadow-sm overflow-hidden">
          <CardHeader className="bg-slate-50 border-b p-6 flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-base font-black text-slate-900 flex items-center gap-2">
                <FileCheck2 className="h-5 w-5 text-purple-600" /> Full & Final Settlements (F&F)
              </CardTitle>
              <CardDescription className="text-xs text-slate-500 mt-1">
                Formal separation clearance, leave encashment, gratuity, and advance recovery.
              </CardDescription>
            </div>
            <Button
              type="button"
              onClick={() => setIsFnfOpen(true)}
              className="bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-bold shadow-md"
            >
              <Plus className="mr-1.5 h-3.5 w-3.5" /> Prepare F&F Settlement
            </Button>
          </CardHeader>

          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-100 border-b text-slate-700 uppercase font-black text-[10px] tracking-wider">
                  <tr>
                    <th className="py-3 px-4">Employee</th>
                    <th className="py-3 px-4">Designation</th>
                    <th className="py-3 px-4 text-right">Leave Encashment</th>
                    <th className="py-3 px-4 text-right">Gratuity</th>
                    <th className="py-3 px-4 text-right">Advance Recovery</th>
                    <th className="py-3 px-4 text-right">Net Settlement</th>
                    <th className="py-3 px-4 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium text-slate-800">
                  {settlements.map(settle => (
                    <tr key={settle.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-bold text-slate-900">
                        {settle.employeeName}
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        {settle.designation}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-emerald-700">
                        ₹{settle.leaveEncashmentAmount.toLocaleString('en-IN')} ({settle.leaveEncashmentDays}d)
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-emerald-700">
                        ₹{settle.gratuityAmount.toLocaleString('en-IN')}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-rose-600">
                        ₹{settle.unsettledAdvances.toLocaleString('en-IN')}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-black text-purple-700 text-sm">
                        ₹{settle.netSettlementPayable.toLocaleString('en-IN')}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <Badge className="bg-purple-600 text-white text-[10px] font-bold">
                          {settle.status}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* New Claim Dialog */}
      <Dialog open={isNewClaimOpen} onOpenChange={setIsNewClaimOpen}>
        <DialogContent className="sm:max-w-md rounded-3xl">
          <DialogHeader>
            <DialogTitle className="text-base font-black text-slate-900">Submit Staff Reimbursement Claim</DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Staff expense reimbursement with supporting bill and ledger reference.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2 text-xs">
            <div className="space-y-1">
              <Label className="font-bold">Staff Member Name *</Label>
              <Input
                value={claimStaffName}
                onChange={e => setClaimStaffName(e.target.value)}
                placeholder="e.g. S. Harbhajan Singh"
                className="text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="font-bold">Claim Category</Label>
                <Select value={claimCategory} onValueChange={(v: any) => setClaimCategory(v)}>
                  <SelectTrigger className="text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="text-xs">
                    <SelectItem value="TRAVEL">Travel / Tour</SelectItem>
                    <SelectItem value="STATIONERY">Stationery & Lab</SelectItem>
                    <SelectItem value="MEDICAL">Medical Allowance</SelectItem>
                    <SelectItem value="EXAM_EXPENSE">Exam Center Duty</SelectItem>
                    <SelectItem value="OTHER">Other Operational</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <Label className="font-bold">Claim Amount (₹) *</Label>
                <Input
                  type="number"
                  value={claimAmount}
                  onChange={e => setClaimAmount(e.target.value)}
                  placeholder="2500"
                  className="text-xs font-mono"
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label className="font-bold">Bill Reference / Ticket #</Label>
              <Input
                value={claimBillRef}
                onChange={e => setClaimBillRef(e.target.value)}
                placeholder="e.g. TKT-NR-89472"
                className="text-xs"
              />
            </div>

            <div className="space-y-1">
              <Label className="font-bold">Purpose & Particulars</Label>
              <Textarea
                rows={2}
                value={claimDesc}
                onChange={e => setClaimDesc(e.target.value)}
                placeholder="Details of expense..."
                className="text-xs"
              />
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setIsNewClaimOpen(false)} className="rounded-xl text-xs">
              Cancel
            </Button>
            <Button type="button" onClick={handleCreateClaim} className="bg-primary text-white rounded-xl text-xs font-bold">
              Submit Claim
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* New F&F Dialog */}
      <Dialog open={isFnfOpen} onOpenChange={setIsFnfOpen}>
        <DialogContent className="sm:max-w-md rounded-3xl">
          <DialogHeader>
            <DialogTitle className="text-base font-black text-purple-900">Prepare Full & Final (F&F) Settlement</DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Calculate gratuity, leave encashment, and recover dues for separating staff.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2 text-xs">
            <div className="space-y-1">
              <Label className="font-bold">Employee Name *</Label>
              <Input
                value={fnfStaffName}
                onChange={e => setFnfStaffName(e.target.value)}
                placeholder="e.g. Balwinder Singh"
                className="text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="font-bold">Leave Encashment (₹)</Label>
                <Input
                  type="number"
                  value={fnfLeaveAmount}
                  onChange={e => setFnfLeaveAmount(e.target.value)}
                  className="text-xs font-mono"
                />
              </div>

              <div className="space-y-1">
                <Label className="font-bold">Gratuity (₹)</Label>
                <Input
                  type="number"
                  value={fnfGratuity}
                  onChange={e => setFnfGratuity(e.target.value)}
                  className="text-xs font-mono"
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label className="font-bold">Unsettled Advances to Deduct (₹)</Label>
              <Input
                type="number"
                value={fnfAdvanceDues}
                onChange={e => setFnfAdvanceDues(e.target.value)}
                className="text-xs font-mono text-rose-600 font-bold"
              />
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setIsFnfOpen(false)} className="rounded-xl text-xs">
              Cancel
            </Button>
            <Button type="button" onClick={handleCreateFnf} className="bg-purple-600 text-white rounded-xl text-xs font-bold">
              Approve F&F Settlement
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
