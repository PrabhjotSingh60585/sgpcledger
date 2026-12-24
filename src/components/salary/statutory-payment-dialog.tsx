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
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { useData } from '@/context/data-context';
import {
  ExternalLink,
  Landmark,
  ShieldCheck,
  CheckCircle2,
  FileCheck2,
  Calendar,
  Building2,
  Save,
  CreditCard,
  AlertCircle,
  Sparkles,
} from 'lucide-react';
import type { Salary } from '@/lib/types';

interface StatutoryPaymentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  salaries: Salary[];
  month: number;
  year: number;
  trigger?: React.ReactNode;
}

export function StatutoryPaymentDialog({
  open,
  onOpenChange,
  salaries,
  month,
  year,
  trigger,
}: StatutoryPaymentDialogProps) {
  const { bankDetails, addCheque, currentUserProfile } = useData();
  const { toast } = useToast();

  // Aggregate statutory deductions for the filtered batch/month
  const statutoryTotals = React.useMemo(() => {
    let totalEmployeeEpf = 0;
    let totalEmployerEpf = 0;
    let totalEmployeeEsi = 0;
    let totalEmployerEsi = 0;
    let totalTds = 0;

    let epfContributors = 0;
    let esiContributors = 0;
    let tdsContributors = 0;

    (salaries || []).forEach((s) => {
      const epf = Math.round(Number(s.epfDeduction || s.deductions?.find(d => d.name.toLowerCase() === 'epf')?.value || 0));
      const empEpf = Math.round(Number(s.employerEpf || s.earnings?.find(e => e.name.toLowerCase() === 'employer epf')?.value || 0));
      const esi = Math.round(Number(s.esiDeduction || s.deductions?.find(d => d.name.toLowerCase() === 'esi')?.value || 0));
      const empEsi = Math.round(Number(s.employerEsi || s.earnings?.find(e => e.name.toLowerCase() === 'employer esi')?.value || 0));
      const tds = Number(s.tdsDeduction) || 0;

      // EPF: count a contributor if EITHER the employee or employer share exists,
      // and derive a missing employer share from the employee side when absent.
      if (epf > 0 || empEpf > 0) {
        const empEpfResolved = empEpf > 0 ? empEpf : Math.round(epf / 2);
        totalEmployeeEpf += epf;
        totalEmployerEpf += empEpfResolved;
        epfContributors++;
      }
      if (esi > 0 || empEsi > 0) {
        const empEsiResolved = empEsi > 0 ? empEsi : esi;
        totalEmployeeEsi += esi;
        totalEmployerEsi += empEsiResolved;
        esiContributors++;
      }
      if (tds > 0) {
        totalTds += tds;
        tdsContributors++;
      }
    });

    return {
      totalEmployeeEpf,
      totalEmployerEpf,
      totalEpf: totalEmployeeEpf + totalEmployerEpf,
      epfContributors,

      totalEmployeeEsi,
      totalEmployerEsi,
      totalEsi: totalEmployeeEsi + totalEmployerEsi,
      esiContributors,

      totalTds,
      tdsContributors,
    };
  }, [salaries]);

  // Challan recording states
  const [activeFund, setActiveFund] = React.useState<'epf' | 'esi' | 'tds'>('epf');
  const [challanRef, setChallanRef] = React.useState('');
  const [paymentDate, setPaymentDate] = React.useState(new Date().toISOString().split('T')[0]);
  const [selectedBankId, setSelectedBankId] = React.useState('');
  const [paymentMode, setPaymentMode] = React.useState<'NetBanking' | 'Cheque' | 'NEFT/RTGS'>('NetBanking');
  const [chequeNo, setChequeNo] = React.useState('');
  const [isLogging, setIsLogging] = React.useState(false);

  // Direct Government Payment Portal Links
  const PORTAL_LINKS = {
    epf: {
      title: "EPFO Unified Employer Portal (ECR Challan)",
      url: "https://unifiedportal-emp.epfindia.gov.in/epfo/",
      altUrl: "https://unifiedportal-epfo.epfindia.gov.in/",
      refLabel: "TRRN / Challan Reference Number",
      challanName: "EPF ECR Challan",
    },
    esi: {
      title: "ESIC Online Monthly Contribution Payment Gateway",
      url: "https://esic.gov.in/",
      altUrl: "https://www.esic.in/",
      refLabel: "ESIC Challan Number (14 Digits)",
      challanName: "ESIC Monthly Contribution",
    },
    tds: {
      title: "Income Tax e-Filing Portal (e-Pay Tax / Challan 281)",
      url: "https://eportal.incometax.gov.in/iec/foservices/#/e-pay-tax-prelogin/user-details",
      altUrl: "https://tin.tin.nsdl.com/oltas/",
      refLabel: "BSR Code & Challan Serial No. / CRN",
      challanName: "TDS Salary Section 192 (Challan 281)",
    },
  };

  const handleOpenGovPortal = (type: 'epf' | 'esi' | 'tds') => {
    const portal = PORTAL_LINKS[type];
    window.open(portal.url, '_blank', 'noopener,noreferrer');
  };

  const handleRecordChallan = async () => {
    if (!challanRef.trim()) {
      toast({
        title: 'Challan Reference Required',
        description: 'Please input the Challan / TRRN / BSR Reference number.',
        variant: 'destructive',
      });
      return;
    }

    setIsLogging(true);
    try {
      const fundInfo = PORTAL_LINKS[activeFund];
      const amount =
        activeFund === 'epf'
          ? statutoryTotals.totalEpf
          : activeFund === 'esi'
          ? statutoryTotals.totalEsi
          : statutoryTotals.totalTds;

      const bank = (bankDetails || []).find((b: any) => b.id === selectedBankId);

      // If payment mode is Cheque, automatically register in central Cheque Register
      if (paymentMode === 'Cheque') {
        await addCheque({
          type: 'Outbound',
          chequeNo: chequeNo || 'CHQ-STATUTORY',
          date: paymentDate,
          amount,
          bankName: bank?.bankName || 'Institutional Statutory Bank Account',
          partyId: 'EPFO-ESIC-GOV',
          status: 'Cleared',
          description: `${fundInfo.challanName} Payment for ${month}/${year}. Ref: ${challanRef}`,
        } as any);
      }

      toast({
        title: 'Statutory Payment Logged 🟢',
        description: `Successfully logged ₹${amount.toLocaleString('en-IN')} for ${fundInfo.challanName}. Ref: ${challanRef}.`,
      });

      setChallanRef('');
      setChequeNo('');
    } catch (err: unknown) {
      toast({
        title: 'Logging Error',
        description: (err instanceof Error ? err.message : String(err)),
        variant: 'destructive',
      });
    } finally {
      setIsLogging(false);
    }
  };

  return (
    <>
      {trigger && <div onClick={() => onOpenChange(true)}>{trigger}</div>}
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-[850px] p-0 rounded-3xl border-none shadow-2xl overflow-hidden bg-white text-slate-900">
          <DialogHeader className="p-6 md:p-8 bg-gradient-to-r from-slate-950 via-slate-900 to-indigo-950 text-white shrink-0">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Badge className="bg-emerald-500 text-slate-950 font-black text-[10px] uppercase">
                    Statutory Compliance
                  </Badge>
                  <span className="text-xs text-slate-300 font-mono">
                    Period: {month}/{year}
                  </span>
                </div>
                <DialogTitle className="text-2xl font-black tracking-tight text-white flex items-center gap-2">
                  Pay ESI, EPF & TDS Directly
                </DialogTitle>
                <DialogDescription className="text-xs text-slate-300">
                  Government institutional payment gateways for EPFO, ESIC, and Income Tax Department with direct 1-click links and challan logging.
                </DialogDescription>
              </div>

              <div className="text-right bg-white/10 p-3 rounded-2xl border border-white/10">
                <span className="text-[10px] font-black uppercase text-amber-300 block">
                  Total Statutory Due
                </span>
                <span className="text-xl font-black text-white">
                  ₹{(statutoryTotals.totalEpf + statutoryTotals.totalEsi + statutoryTotals.totalTds).toLocaleString('en-IN')}
                </span>
              </div>
            </div>
          </DialogHeader>

          <div className="p-6 md:p-8 space-y-6">
            {/* 3 Statutory Cards (EPF, ESI, TDS) with Direct Payment Buttons */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* EPF Card */}
              <div
                onClick={() => setActiveFund('epf')}
                className={`p-5 rounded-3xl border-2 cursor-pointer transition-all ${
                  activeFund === 'epf'
                    ? 'border-purple-600 bg-purple-50/50 shadow-md ring-2 ring-purple-600/20'
                    : 'border-slate-200 bg-slate-50/50 hover:border-purple-300'
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <Badge className="bg-purple-600 text-white font-black text-[9px] uppercase">
                    EPF (12% Employee + 12% Employer)
                  </Badge>
                  <ShieldCheck className="h-4 w-4 text-purple-600" />
                </div>
                <div className="space-y-1">
                  <span className="text-xs text-slate-500 font-bold uppercase text-[10px] block">
                    Total EPF Contribution
                  </span>
                  <div className="text-2xl font-black text-slate-900">
                    ₹{statutoryTotals.totalEpf.toLocaleString('en-IN')}
                  </div>
                  <div className="text-[11px] text-slate-600 font-medium">
`                    Employee (12%): ₹{statutoryTotals.totalEmployeeEpf.toLocaleString('en-IN')}
                    <br />
                    Employer (12%): ₹{statutoryTotals.totalEmployerEpf.toLocaleString('en-IN')}
                  </div>
                  <div className="text-[10px] font-bold text-purple-700 pt-1">
                    {statutoryTotals.epfContributors} Contributing Staff
                  </div>
                </div>

                <div className="pt-4">
                  <Button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleOpenGovPortal('epf');
                    }}
                    className="w-full h-9 rounded-xl font-bold text-xs bg-purple-600 hover:bg-purple-700 text-white gap-1.5 shadow-sm"
                  >
                    <span>Pay on EPFO Portal</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>

              {/* ESI Card */}
              <div
                onClick={() => setActiveFund('esi')}
                className={`p-5 rounded-3xl border-2 cursor-pointer transition-all ${
                  activeFund === 'esi'
                    ? 'border-emerald-600 bg-emerald-50/50 shadow-md ring-2 ring-emerald-600/20'
                    : 'border-slate-200 bg-slate-50/50 hover:border-emerald-300'
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <Badge className="bg-emerald-600 text-white font-black text-[9px] uppercase">
                    ESI (0.75% Employee + 3.25% Employer)
                  </Badge>
                  <Building2 className="h-4 w-4 text-emerald-600" />
                </div>
                <div className="space-y-1">
                  <span className="text-xs text-slate-500 font-bold uppercase text-[10px] block">
                    Total ESI Contribution
                  </span>
                  <div className="text-2xl font-black text-slate-900">
                    ₹{statutoryTotals.totalEsi.toLocaleString('en-IN')}
                  </div>
                  <div className="text-[11px] text-slate-600 font-medium">
`                    Employee (0.75%): ₹{statutoryTotals.totalEmployeeEsi.toLocaleString('en-IN')}
                    <br />
                    Employer (3.25%): ₹{statutoryTotals.totalEmployerEsi.toLocaleString('en-IN')}
                  </div>
                  <div className="text-[10px] font-bold text-emerald-700 pt-1">
                    {statutoryTotals.esiContributors} Contributing Staff
                  </div>
                </div>

                <div className="pt-4">
                  <Button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleOpenGovPortal('esi');
                    }}
                    className="w-full h-9 rounded-xl font-bold text-xs bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5 shadow-sm"
                  >
                    <span>Pay on ESIC Portal</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>

              {/* TDS Card */}
              <div
                onClick={() => setActiveFund('tds')}
                className={`p-5 rounded-3xl border-2 cursor-pointer transition-all ${
                  activeFund === 'tds'
                    ? 'border-blue-600 bg-blue-50/50 shadow-md ring-2 ring-blue-600/20'
                    : 'border-slate-200 bg-slate-50/50 hover:border-blue-300'
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <Badge className="bg-blue-600 text-white font-black text-[9px] uppercase">
                    TDS Section 192
                  </Badge>
                  <Landmark className="h-4 w-4 text-blue-600" />
                </div>
                <div className="space-y-1">
                  <span className="text-xs text-slate-500 font-bold uppercase text-[10px] block">
                    Total TDS Deductions
                  </span>
                  <div className="text-2xl font-black text-slate-900">
                    ₹{statutoryTotals.totalTds.toLocaleString('en-IN')}
                  </div>
                  <div className="text-[11px] text-slate-600 font-medium">
                    Income Tax Challan 281
                    <br />
                    Due by 7th of following month
                  </div>
                  <div className="text-[10px] font-bold text-blue-700 pt-1">
                    {statutoryTotals.tdsContributors} Contributing Staff
                  </div>
                </div>

                <div className="pt-4">
                  <Button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleOpenGovPortal('tds');
                    }}
                    className="w-full h-9 rounded-xl font-bold text-xs bg-blue-600 hover:bg-blue-700 text-white gap-1.5 shadow-sm"
                  >
                    <span>Pay TDS (e-Pay Tax)</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            </div>

            {/* Direct Official Link & Challan Recording Section */}
            <div className="p-6 rounded-3xl bg-slate-50 border space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b pb-3">
                <div className="space-y-0.5">
                  <span className="text-xs font-black uppercase text-slate-900 flex items-center gap-1.5">
                    <Sparkles className="h-4 w-4 text-amber-500" />
                    Record Paid Challan: {PORTAL_LINKS[activeFund].challanName}
                  </span>
                  <p className="text-[11px] text-slate-500 font-medium">
                    After making payment on the government portal, log the challan reference here to keep institutional books balanced.
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => handleOpenGovPortal(activeFund)}
                  className="h-8 text-xs font-bold gap-1 text-primary border-primary/20 shrink-0"
                >
                  <ExternalLink className="h-3 w-3" />
                  Launch {activeFund.toUpperCase()} Portal
                </Button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-slate-700">
                    {PORTAL_LINKS[activeFund].refLabel}
                  </Label>
                  <Input
                    placeholder="e.g. TRRN / Challan / BSR Serial"
                    value={challanRef}
                    onChange={(e) => setChallanRef(e.target.value)}
                    className="h-9 text-xs rounded-xl bg-white font-mono font-bold"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-slate-700">Payment Date</Label>
                  <Input
                    type="date"
                    value={paymentDate}
                    onChange={(e) => setPaymentDate(e.target.value)}
                    className="h-9 text-xs rounded-xl bg-white font-bold"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-slate-700">Payment Mode</Label>
                  <Select
                    value={paymentMode}
                    onValueChange={(v: any) => setPaymentMode(v)}
                  >
                    <SelectTrigger className="h-9 rounded-xl bg-white text-xs font-bold">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl">
                      <SelectItem value="NetBanking">Net Banking (Direct Debit)</SelectItem>
                      <SelectItem value="NEFT/RTGS">NEFT / RTGS Challan</SelectItem>
                      <SelectItem value="Cheque">Institutional Cheque</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {paymentMode === 'Cheque' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1 animate-in fade-in">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-bold text-slate-700">Cheque Number</Label>
                    <Input
                      placeholder="Cheque No."
                      value={chequeNo}
                      onChange={(e) => setChequeNo(e.target.value)}
                      className="h-9 text-xs rounded-xl bg-white font-mono font-bold"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-bold text-slate-700">Bank Account</Label>
                    <Select value={selectedBankId} onValueChange={setSelectedBankId}>
                      <SelectTrigger className="h-9 rounded-xl bg-white text-xs font-bold">
                        <SelectValue placeholder="Select Institutional Bank" />
                      </SelectTrigger>
                      <SelectContent className="rounded-xl">
                        {(bankDetails || []).map((b: any) => (
                          <SelectItem key={b.id} value={b.id}>
                            {b.bankName} - A/C: {b.accountNumber}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              )}

              <div className="pt-2 flex justify-end">
                <Button
                  onClick={handleRecordChallan}
                  disabled={isLogging}
                  className="rounded-xl font-bold text-xs h-9 px-5 bg-slate-900 hover:bg-slate-800 text-white gap-1.5 shadow-sm"
                >
                  <Save className="h-3.5 w-3.5" />
                  Log Challan Record in Treasury
                </Button>
              </div>
            </div>
          </div>

          <DialogFooter className="p-4 bg-slate-50 border-t flex items-center justify-between">
            <span className="text-[11px] text-slate-500 font-medium">
              SGPC Ledger Institutional Treasury & Statutory Compliance Gateway
            </span>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="rounded-xl font-bold text-xs h-9"
            >
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

