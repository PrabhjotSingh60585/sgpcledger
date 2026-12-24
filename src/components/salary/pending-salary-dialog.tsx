'use client';

import * as React from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useData } from '@/context/data-context';
import {
  FileSpreadsheet,
  Download,
  AlertCircle,
  ShieldCheck,
  FileText,
  Calendar,
  Building2,
  Landmark,
  Layers,
  ArrowRight,
  ExternalLink,
} from 'lucide-react';
import { format } from 'date-fns';
import { useToast } from '@/hooks/use-toast';
import Link from 'next/link';
import {
  generatePendingSalaryProformaExcel,
  generatePendingSalaryProformaPdf,
  type PendingSalaryEntry,
} from '@/lib/internal-audit-parser';

export function PendingSalaryDialog({ trigger }: { trigger?: React.ReactNode }) {
  const { employees, salaries, currentUserProfile } = useData();
  const { toast } = useToast();
  const [open, setOpen] = React.useState(false);

  // Form State
  const instName =
    currentUserProfile?.branchName ||
    currentUserProfile?.displayName ||
    'Baba Ajapal Singh Khalsa Public School, Nabha';
  const [institutionName, setInstitutionName] = React.useState(instName);
  const [asOfDate, setAsOfDate] = React.useState(format(new Date(), 'dd-MM-yyyy'));
  const [pendingMonthsStr, setPendingMonthsStr] = React.useState('August, September 2026');
  const [financialYear, setFinancialYear] = React.useState('2025-26');
  const [monthsCount, setMonthsCount] = React.useState(2);

  // Bank & Fund State
  const [bankBalance, setBankBalance] = React.useState(5624195);
  const [govFunds, setGovFunds] = React.useState(0);
  const [urgentExpenses, setUrgentExpenses] = React.useState(0);
  const [feeCollected, setFeeCollected] = React.useState(2723000);
  const [sgpcGrant, setSgpcGrant] = React.useState(0);

  // Derive pending entries from active employees and salaries
  const computedEntries: PendingSalaryEntry[] = React.useMemo(() => {
    const list: PendingSalaryEntry[] = [];
    const activeStaff = (employees || []).filter((e) => e.status !== 'Inactive');

    activeStaff.forEach((emp, idx) => {
      // Find latest approved or submitted salary to gauge monthly net pay
      const empSalaries = (salaries || []).filter((s) => s.employeeId === emp.id);
      const latestSal =
        empSalaries.find((s) => s.status === 'approved') ||
        empSalaries.find((s) => s.status === 'submitted') ||
        empSalaries[0];

      const monthlyNet = latestSal
        ? Number(latestSal.netSalary) || 0
        : Number(emp.amount) || 0;
      const totalDue = monthlyNet * monthsCount;

      list.push({
        srNo: emp.srNo || idx + 1,
        name: emp.name || 'Unnamed Employee',
        designation: emp.designation || 'Staff',
        bankAccount: emp.accountNumber || 'N/A',
        financialYear,
        pendingMonths: pendingMonthsStr,
        monthlyNetSalary: monthlyNet,
        monthsCount,
        totalPendingAmount: totalDue,
        remarks: 'Pending Head Office Disbursement',
      });
    });

    return list.sort((a, b) => a.srNo - b.srNo);
  }, [employees, salaries, financialYear, pendingMonthsStr, monthsCount]);

  const totalPendingAmount = computedEntries.reduce((s, e) => s + e.totalPendingAmount, 0);

  const handleExportExcel = () => {
    try {
      generatePendingSalaryProformaExcel(
        {
          institutionName,
          asOfDate,
          totalBankBalance: bankBalance,
          governmentFundBalance: govFunds,
          urgentCollegeExpenses: urgentExpenses,
          netAvailableBankBalance: Math.max(0, bankBalance - govFunds - urgentExpenses),
          feeReceivedAprToOct: feeCollected,
          helpReceivedFromSgpc: sgpcGrant,
          entries: computedEntries,
        },
        `SGPC_Pending_Salary_Proforma_${asOfDate.replace(/-/g, '_')}.xlsx`
      );
      toast({
        title: 'Excel Generated',
        description: 'SGPC Ledger Pending Salary Proforma (.xlsx) downloaded successfully.',
      });
    } catch (e: unknown) {
      toast({
        variant: 'destructive',
        title: 'Export Error',
        description: (e instanceof Error ? e.message : String(e)) || 'Failed to export excel.',
      });
    }
  };

  const handleExportPdf = () => {
    try {
      generatePendingSalaryProformaPdf(
        {
          institutionName,
          asOfDate,
          totalBankBalance: bankBalance,
          governmentFundBalance: govFunds,
          urgentCollegeExpenses: urgentExpenses,
          netAvailableBankBalance: Math.max(0, bankBalance - govFunds - urgentExpenses),
          feeReceivedAprToOct: feeCollected,
          helpReceivedFromSgpc: sgpcGrant,
          entries: computedEntries,
        },
        `SGPC_Pending_Salary_Proforma_${asOfDate.replace(/-/g, '_')}.pdf`
      );
      toast({
        title: 'PDF Generated',
        description: 'Official SGPC Ledger Pending Salary Proforma (PDF) downloaded successfully.',
      });
    } catch (e: unknown) {
      toast({
        variant: 'destructive',
        title: 'Export Error',
        description: (e instanceof Error ? e.message : String(e)) || 'Failed to generate PDF.',
      });
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger || (
          <Button
            variant="outline"
            className="h-9 rounded-xl font-bold text-xs gap-1.5 border-emerald-600/30 text-emerald-800 bg-emerald-50/50 hover:bg-emerald-100/70 shadow-xs active:scale-95 transition-all"
          >
            <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
            <span>Make Pending Salary File</span>
          </Button>
        )}
      </DialogTrigger>

      <DialogContent className="max-w-4xl p-0 overflow-hidden border-emerald-500/20 shadow-2xl rounded-[2.5rem]">
        <DialogHeader className="bg-gradient-to-r from-slate-900 via-emerald-950 to-slate-900 text-white p-6 md:p-8">
          <div className="flex items-center gap-2 mb-2">
            <Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-400/30 uppercase text-[9px] font-black tracking-widest px-2.5 py-0.5">
              Standard Format Generator
            </Badge>
            <span className="text-white/40 text-xs">•</span>
            <span className="text-emerald-200 text-xs font-semibold">
              Directorate Proforma Engine
            </span>
          </div>
          <DialogTitle className="text-2xl font-black tracking-tight text-white flex items-center gap-2.5">
            <FileSpreadsheet className="h-6 w-6 text-emerald-400" />
            Make Pending Salary Files & Audit Proforma
          </DialogTitle>
          <DialogDescription className="text-slate-300 text-xs md:text-sm">
            Generate authentic Central Directorate Pending Salary statement files (.xlsx &amp; PDF) populated with your institution&apos;s current staff records, attendance, and bank balance metrics.
          </DialogDescription>
        </DialogHeader>

        <div className="p-6 space-y-6">
          {/* Institution & Period Settings */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 bg-slate-50 p-4 rounded-2xl border border-slate-200">
            <div className="space-y-1.5 md:col-span-2">
              <Label className="text-[10px] font-black uppercase text-slate-500">Institution Name</Label>
              <Input
                value={institutionName}
                onChange={(e) => setInstitutionName(e.target.value)}
                className="h-9 rounded-xl font-bold text-xs bg-white"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-[10px] font-black uppercase text-slate-500">Proforma Cut-off Date</Label>
              <Input
                value={asOfDate}
                onChange={(e) => setAsOfDate(e.target.value)}
                className="h-9 rounded-xl font-bold text-xs bg-white"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-[10px] font-black uppercase text-slate-500">Financial Year</Label>
              <Input
                value={financialYear}
                onChange={(e) => setFinancialYear(e.target.value)}
                className="h-9 rounded-xl font-bold text-xs bg-white"
              />
            </div>

            <div className="space-y-1.5 md:col-span-3">
              <Label className="text-[10px] font-black uppercase text-slate-500">Pending Months Label</Label>
              <Input
                value={pendingMonthsStr}
                onChange={(e) => setPendingMonthsStr(e.target.value)}
                placeholder="e.g. August, September 2026"
                className="h-9 rounded-xl font-bold text-xs bg-white"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-[10px] font-black uppercase text-slate-500">Months Multiplier</Label>
              <Input
                type="number"
                min={1}
                max={12}
                value={monthsCount}
                onChange={(e) => setMonthsCount(Number(e.target.value) || 1)}
                className="h-9 rounded-xl font-bold text-xs bg-white"
              />
            </div>
          </div>

          {/* Bank Position & Fees */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 bg-emerald-50/50 p-3.5 rounded-2xl border border-emerald-200/60">
            <div className="space-y-1">
              <Label className="text-[9px] font-black uppercase text-emerald-800">Total Bank Balance (₹)</Label>
              <Input
                type="number"
                value={bankBalance}
                onChange={(e) => setBankBalance(Number(e.target.value) || 0)}
                className="h-8 rounded-lg text-xs font-bold bg-white"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-[9px] font-black uppercase text-emerald-800">Fee Collected (₹)</Label>
              <Input
                type="number"
                value={feeCollected}
                onChange={(e) => setFeeCollected(Number(e.target.value) || 0)}
                className="h-8 rounded-lg text-xs font-bold bg-white"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-[9px] font-black uppercase text-emerald-800">Urgent Committed Dues (₹)</Label>
              <Input
                type="number"
                value={urgentExpenses}
                onChange={(e) => setUrgentExpenses(Number(e.target.value) || 0)}
                className="h-8 rounded-lg text-xs font-bold bg-white"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-[9px] font-black uppercase text-emerald-800">Management / Society Aid Received (₹)</Label>
              <Input
                type="number"
                value={sgpcGrant}
                onChange={(e) => setSgpcGrant(Number(e.target.value) || 0)}
                className="h-8 rounded-lg text-xs font-bold bg-white"
              />
            </div>
          </div>

          {/* Staff Roster Preview */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black uppercase text-slate-700 tracking-wider">
                Staff Pending Roster Preview ({computedEntries.length} Staff Members)
              </span>
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-500 font-medium">Total Pending Due:</span>
                <span className="text-sm font-black text-rose-700">
                  ₹{Math.round(totalPendingAmount).toLocaleString('en-IN')}
                </span>
              </div>
            </div>

            <ScrollArea className="h-44 rounded-2xl border border-slate-200 bg-white">
              <table className="w-full text-xs">
                <thead className="bg-slate-100 text-slate-600 font-bold sticky top-0">
                  <tr>
                    <th className="p-2 text-left w-12">Sr.</th>
                    <th className="p-2 text-left">Staff Name</th>
                    <th className="p-2 text-left">Designation</th>
                    <th className="p-2 text-left">Pending Months</th>
                    <th className="p-2 text-right">Monthly Net (₹)</th>
                    <th className="p-2 text-right">Total Due (₹)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {computedEntries.slice(0, 15).map((e) => (
                    <tr key={e.srNo} className="hover:bg-slate-50/80">
                      <td className="p-2 text-slate-500">{e.srNo}</td>
                      <td className="p-2 font-bold text-slate-800">{e.name}</td>
                      <td className="p-2 text-slate-600">{e.designation}</td>
                      <td className="p-2 text-slate-600">{e.pendingMonths}</td>
                      <td className="p-2 text-right font-mono">
                        {Math.round(e.monthlyNetSalary).toLocaleString('en-IN')}
                      </td>
                      <td className="p-2 text-right font-bold text-rose-600 font-mono">
                        {Math.round(e.totalPendingAmount).toLocaleString('en-IN')}
                      </td>
                    </tr>
                  ))}
                  {computedEntries.length > 15 && (
                    <tr>
                      <td colSpan={6} className="p-2 text-center text-xs text-slate-400 font-medium">
                        ...and {computedEntries.length - 15} more staff members will be included in the downloaded file
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </ScrollArea>
          </div>

          <div className="flex items-center justify-between p-3 rounded-xl bg-amber-50 border border-amber-200">
            <div className="flex items-center gap-2 text-amber-800 text-xs font-semibold">
              <AlertCircle className="h-4 w-4 shrink-0 text-amber-600" />
              <span>Need to upload and reconcile an existing Institutional Audit or Pending Salary Excel?</span>
            </div>
            <Button asChild variant="ghost" size="sm" className="h-7 text-xs font-bold text-amber-900 hover:bg-amber-100">
              <Link href="/dashboard/reports/internal-audit-hub" onClick={() => setOpen(false)}>
                Open Audit Hub <ExternalLink className="ml-1 h-3 w-3" />
              </Link>
            </Button>
          </div>
        </div>

        <DialogFooter className="bg-slate-50 border-t p-4 md:px-8 flex flex-col sm:flex-row items-center justify-between gap-3">
          <Button variant="ghost" onClick={() => setOpen(false)} className="rounded-xl font-bold text-xs">
            Cancel
          </Button>

          <div className="flex items-center gap-2.5">
            <Button
              type="button"
              variant="outline"
              onClick={handleExportPdf}
              className="h-10 rounded-xl font-bold text-xs gap-1.5 border-rose-200 text-rose-800 bg-rose-50 hover:bg-rose-100 active:scale-95 transition-all"
            >
              <FileText className="h-4 w-4 text-rose-600" />
              Download Proforma (PDF)
            </Button>

            <Button
              type="button"
              onClick={handleExportExcel}
              className="h-10 rounded-xl font-black text-xs gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white shadow-md active:scale-95 transition-all"
            >
              <FileSpreadsheet className="h-4 w-4 text-emerald-100" />
              Make Pending Salary Excel (.xlsx)
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
