'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  Building2,
  Users,
  DollarSign,
  Bus,
  Landmark,
  Hammer,
  FileSpreadsheet,
  Download,
  Calendar,
  CheckCircle2,
  GraduationCap,
  ShieldCheck,
  TrendingUp,
  CreditCard,
  Edit3,
  Save,
  X
} from 'lucide-react';
import { SGPC_OFFICIAL_BUDGET_2026_27_ANNEXURES } from '@/lib/sgpc-budget-2026-data';
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import '@/lib/pdf/autotable-compat';
import { useToast } from '@/hooks/use-toast';
import { format } from 'date-fns';

const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0
});

const numberFormatter = new Intl.NumberFormat('en-IN', {
  maximumFractionDigits: 0
});

const BUDGET_FINANCIAL_YEARS = ['2025-26', '2026-27', '2027-28', '2028-29'] as const;

export function SgpcOfficialBudgetSchedule2026() {
  const { toast } = useToast();
  const [selectedBudgetYear, setSelectedBudgetYear] = React.useState<string>('2026-27');
  const [activeSubTab, setActiveSubTab] = React.useState<string>('income_expense');
  const [langMode, setLangMode] = React.useState<'bilingual' | 'pa' | 'en'>('bilingual');
  const [editOnScreen, setEditOnScreen] = React.useState(false);
  const [hasUnsavedEdits, setHasUnsavedEdits] = React.useState(false);
  const [scheduleData, setScheduleData] = React.useState<any>(SGPC_OFFICIAL_BUDGET_2026_27_ANNEXURES);
  const d = scheduleData;

  const yearLabels = React.useMemo(() => {
    const startYear = Number(selectedBudgetYear.split('-')[0]) || 2026;
    const fmtFy = (y: number) => `${y}-${String(y + 1).slice(-2)}`;
    return {
      prior2: fmtFy(startYear - 3),
      prior1: fmtFy(startYear - 2),
      currentBase: fmtFy(startYear - 1),
      proposed: fmtFy(startYear),
    };
  }, [selectedBudgetYear]);

  const storageKeyForYear = (yr: string) => `sgpc_official_budget_proforma_${yr.replace(/[^0-9]/g, '_')}`;

  React.useEffect(() => {
    try {
      const saved = window.localStorage.getItem(storageKeyForYear(selectedBudgetYear));
      setScheduleData(saved ? JSON.parse(saved) : SGPC_OFFICIAL_BUDGET_2026_27_ANNEXURES);
      setHasUnsavedEdits(false);
    } catch (error) {
      console.warn('Could not load saved official budget proforma', error);
      setScheduleData(SGPC_OFFICIAL_BUDGET_2026_27_ANNEXURES);
    }
  }, [selectedBudgetYear]);

  const updateField = (path: (string | number)[], value: string | number) => {
    setScheduleData((current: any) => {
      const next = JSON.parse(JSON.stringify(current));
      let target = next;
      for (const key of path.slice(0, -1)) target = target[key];
      const lastKey = path[path.length - 1];
      const oldValue = target[lastKey];
      target[lastKey] = typeof oldValue === 'number' ? (value === '' ? 0 : Number(value)) : String(value);
      return next;
    });
    setHasUnsavedEdits(true);
  };

  const renderEditable = (path: (string | number)[], value: string | number, numeric = typeof value === 'number') => {
    if (!editOnScreen) return String(value ?? '');
    return <Input aria-label={path.join(' ')} type={numeric ? 'number' : 'text'} value={value ?? ''} onChange={e => updateField(path, e.target.value)} className="h-8 min-w-[90px] text-xs font-normal" />;
  };

  const handleSaveOnScreen = () => {
    try {
      window.localStorage.setItem(storageKeyForYear(selectedBudgetYear), JSON.stringify(scheduleData));
      setHasUnsavedEdits(false);
      setEditOnScreen(false);
      toast({ title: `Budget Proforma (${selectedBudgetYear}) Saved`, description: `Your on-screen edits for FY ${selectedBudgetYear} have been saved.` });
    } catch {
      toast({ title: 'Save failed', description: 'Could not save the proforma. Please try again.', variant: 'destructive' });
    }
  };

  const handleClonePreviousYear = () => {
    const startYear = Number(selectedBudgetYear.split('-')[0]) || 2026;
    const prevKey = storageKeyForYear(`${startYear - 1}-${String(startYear).slice(-2)}`);
    try {
      const prevSaved = window.localStorage.getItem(prevKey);
      const source = prevSaved ? JSON.parse(prevSaved) : SGPC_OFFICIAL_BUDGET_2026_27_ANNEXURES;
      setScheduleData(JSON.parse(JSON.stringify(source)));
      setHasUnsavedEdits(true);
      setEditOnScreen(true);
      toast({ title: `Cloned into FY ${selectedBudgetYear}`, description: 'Previous year figures loaded into edit mode. Review and click Save Changes.' });
    } catch {
      toast({ title: 'Clone Failed', variant: 'destructive' });
    }
  };

  const handleCancelOnScreen = () => {
    try {
      const saved = window.localStorage.getItem(storageKeyForYear(selectedBudgetYear));
      setScheduleData(saved ? JSON.parse(saved) : SGPC_OFFICIAL_BUDGET_2026_27_ANNEXURES);
    } catch {
      setScheduleData(SGPC_OFFICIAL_BUDGET_2026_27_ANNEXURES);
    }
    setHasUnsavedEdits(false);
    setEditOnScreen(false);
  };

  // Export full multi-schedule annexure workbook
  const handleExportFullExcel = () => {
    try {
      const wb = XLSX.utils.book_new();

      // Sheet 1: Income and Expense Statement (Part B)
      const incExpData: any[][] = [
        [d.institutionDetails.institutionNameEn],
        ['PART B - INCOME & EXPENDITURE STATEMENT (2023-24 TO 2026-27 PROPOSED)'],
        [],
        ['INCOME HEADS', '2023-24 (Actual)', '2024-25 (Actual)', '2025-26 (9M to 31-12)', '2025-26 (3M Est.)', '2025-26 (Full Year)', '2026-27 (Proposed Demand)']
      ];

      d.incomeStatement.incomeRows.forEach((r: any) => {
        incExpData.push([r.namePa, r.y23, r.y24, r.m9, r.m3, r.fy25, r.demand26]);
      });

      incExpData.push([]);
      incExpData.push(['EXPENDITURE HEADS', '2023-24', '2024-25', '2025-26 (9M)', '2025-26 (3M)', '2025-26 (Full Year)', '2026-27 (Demand)']);

      d.incomeStatement.expenseRows.forEach((r: any) => {
        incExpData.push([r.namePa, r.y23, r.y24, r.m9, r.m3, r.fy25, r.demand26]);
      });

      const ws1 = XLSX.utils.aoa_to_sheet(incExpData);
      XLSX.utils.book_append_sheet(wb, ws1, 'Income_Expenditure_Part_B');

      // Sheet 2: Staff Salary Register (Part A)
      const staffData: any[][] = [
        [d.institutionDetails.institutionNameEn],
        ['PART A - STAFF STRENGTH & SALARY EXPENSE REGISTER'],
        [],
        ['Sr.', 'Category', 'Regular', 'Contract', '89-Day', 'Daily', 'Total Staff', 'Nov 2025 Salary (Paid)', 'Apr 2026 Est. Salary']
      ];

      d.staffStrengthAndSalary.forEach((s: any) => {
        staffData.push([
          s.srNo,
          s.categoryNameEn,
          s.regularCount,
          s.contractualCount,
          s.eightyNineDayCount,
          s.dailyWageCount,
          s.totalCount,
          s.monthlySalaryNov2025,
          s.estimatedMonthlySalaryApr2026
        ]);
      });

      const ws2 = XLSX.utils.aoa_to_sheet(staffData);
      XLSX.utils.book_append_sheet(wb, ws2, 'Staff_Salary_Part_A');

      // Sheet 3: Bus Transport Verva (Annexure 02)
      const busData: any[][] = [
        [d.institutionDetails.institutionNameEn],
        ['ANNEXURE - BUS VERVA & FLEET OPERATING PERFORMANCE'],
        [],
        ['Fleet Metric / Parameter', 'Institutional Value', 'Unit / Detail'],
        ['Total Buses Operated', d.busFleetSummary.totalBuses, 'Vehicles'],
        ['Students Availing Bus', d.busFleetSummary.studentsAvailingBus, 'Students'],
        ['Transport Fee Received (9 Months to Dec 2025)', d.busFleetSummary.totalBusFeeReceived9Months, 'INR'],
        ['Total Diesel Expense (9 Months)', d.busFleetSummary.totalDieselExp9Months, 'INR'],
        ['Private Hired Vehicles', d.busFleetSummary.privateHiredVehicles, 'Vehicles'],
        ['Private Vehicles Income', d.busFleetSummary.privateVehiclesIncome, 'INR'],
        ['Private Vehicles Expenses', d.busFleetSummary.privateVehiclesExp, 'INR'],
        ['Net Transport Surplus', d.busFleetSummary.netTransportProfitLoss, 'INR'],
        [],
        ['Sample Bus LogPB11 FB 2916 (Tata Magic 2024)', '', ''],
        ['Driver Name', d.busFleetSummary.sampleBusRecord.driverName, ''],
        ['Monthly Diesel Consumed', d.busFleetSummary.sampleBusRecord.monthlyDieselLitres, 'Litres'],
        ['Monthly Kilometres', d.busFleetSummary.sampleBusRecord.monthlyKm, 'Km'],
        ['Mileage', d.busFleetSummary.sampleBusRecord.mileageKmPerLtr, 'Km/Litre'],
        ['Monthly Total Operating Exp', d.busFleetSummary.sampleBusRecord.totalMonthlyBusExp, 'INR'],
        ['Monthly Fee Realized', d.busFleetSummary.sampleBusRecord.monthlyFeeCollected, 'INR'],
        ['Monthly Net Profit', d.busFleetSummary.sampleBusRecord.netMonthlyProfit, 'INR']
      ];

      const ws3 = XLSX.utils.aoa_to_sheet(busData);
      XLSX.utils.book_append_sheet(wb, ws3, 'Transport_Bus_Verva');

      // Sheet 4: Bank Balances (Section 12)
      const bankData: any[][] = [
        [d.institutionDetails.institutionNameEn],
        ['SECTION 12 - CONSOLIDATED BANK BALANCES (AS OF 31-12-2025)'],
        [],
        ['Sr.', 'Bank Name', 'Account Number', 'Balance as of 31-12-2025 (INR)', 'Purpose / Account Type']
      ];

      d.bankBalancesDec2025.forEach((b: any) => {
        bankData.push([b.srNo, b.bankName, b.accountNumber, b.balanceAsOfCutoff, b.purposeOrAccountType]);
      });
      bankData.push(['TOTAL', '', '', d.totalBankBalance, 'Verified via Bank Statements']);

      const ws4 = XLSX.utils.aoa_to_sheet(bankData);
      XLSX.utils.book_append_sheet(wb, ws4, 'Bank_Balances_Sec_12');

      // Sheet 5: Capital Infrastructure Needs 2026-27 (Section 10)
      const infraData: any[][] = [
        [d.institutionDetails.institutionNameEn],
        ['SECTION 10 - PROPOSED CAPITAL & INFRASTRUCTURE DEMANDS (2026-27)'],
        [],
        ['Sr.', 'Requirement / Proposal', 'Count / Quantity', 'Estimated Demand (INR)', 'Fund Source', 'Justification / Remarks']
      ];

      d.infrastructureEstimates2026_27.forEach((inf: any) => {
        infraData.push([inf.srNo, inf.requirementItemEn, inf.quantityOrCount, inf.estimatedCostNumeric, inf.fundSource, inf.remarks]);
      });

      const ws5 = XLSX.utils.aoa_to_sheet(infraData);
      XLSX.utils.book_append_sheet(wb, ws5, 'Capital_Infrastructure_Sec_10');

      XLSX.writeFile(wb, 'SGPC_Official_Budget_2026_27_Proformas.xlsx');

      toast({
        title: 'Budget Proforma Workbook Exported',
        description: 'Multi-sheet official SGPC budget schedules generated in Excel format.'
      });
    } catch (e: any) {
      toast({
        variant: 'destructive',
        title: 'Export Failed',
        description: e.message
      });
    }
  };

  return (
    <div className="space-y-6">
      {/* Overview Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white p-6 rounded-2xl shadow-xl flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
          <Select value={selectedBudgetYear} onValueChange={setSelectedBudgetYear}>
            <SelectTrigger className="h-9 w-[145px] bg-white/10 border-white/30 text-white text-xs font-bold">
              <Calendar className="w-3.5 h-3.5 mr-1.5 text-amber-300" />
              <SelectValue placeholder="Budget Year" />
            </SelectTrigger>
            <SelectContent>
              {BUDGET_FINANCIAL_YEARS.map((fy) => (
                <SelectItem key={fy} value={fy} className="text-xs font-bold">
                  FY {fy}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button onClick={handleClonePreviousYear} variant="outline" className="border-amber-400/40 bg-amber-500/15 text-amber-100 hover:bg-amber-500/25 text-xs h-9 gap-1.5">
            Clone Prev Year
          </Button>
            <span className="text-xs font-black tracking-widest uppercase bg-amber-500/20 text-amber-300 border border-amber-400/30 px-2.5 py-0.5 rounded-full">
              SGPC ਅਧਿਕਾਰਤ ਬਜਟ ਪ੍ਰੋਫਾਰਮਾ {selectedBudgetYear}
            </span>
            <Badge variant="outline" className="text-white border-white/20 text-[11px]">
              Multi-Year Budget FY {selectedBudgetYear}
            </Badge>
          </div>
          <h2 className="text-2xl font-black tracking-tight text-white">
            {d.institutionDetails.institutionNamePa}
          </h2>
          <p className="text-xs text-slate-300 max-w-2xl">
            ਪ੍ਰਿੰਸੀਪਲ: {d.institutionDetails.principalName} | ਬੋਰਡ: {d.institutionDetails.boardAffiliation} | ਕੁੱਲ ਵਿਦਿਆਰਥੀ: {d.institutionDetails.totalStudents} (ਲੜਕੇ: {d.institutionDetails.boysCount}, ਲੜਕੀਆਂ: {d.institutionDetails.girlsCount})
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select value={selectedBudgetYear} onValueChange={setSelectedBudgetYear}>
            <SelectTrigger className="h-9 w-[145px] bg-white/10 border-white/30 text-white text-xs font-bold">
              <Calendar className="w-3.5 h-3.5 mr-1.5 text-amber-300" />
              <SelectValue placeholder="Budget Year" />
            </SelectTrigger>
            <SelectContent>
              {BUDGET_FINANCIAL_YEARS.map((fy) => (
                <SelectItem key={fy} value={fy} className="text-xs font-bold">
                  FY {fy}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button onClick={handleClonePreviousYear} variant="outline" className="border-amber-400/40 bg-amber-500/15 text-amber-100 hover:bg-amber-500/25 text-xs h-9 gap-1.5">
            Clone Prev Year
          </Button>
          {!editOnScreen ? (
            <Button onClick={() => setEditOnScreen(true)} variant="outline" className="border-white/30 bg-white/10 text-white hover:bg-white/20 text-xs h-9 gap-1.5">
              <Edit3 className="w-4 h-4" /> Edit On Screen
            </Button>
          ) : (
            <>
              <Button onClick={handleSaveOnScreen} className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs h-9 gap-1.5">
                <Save className="w-4 h-4" /> {hasUnsavedEdits ? 'Save Changes' : 'Save Proforma'}
              </Button>
              <Button onClick={handleCancelOnScreen} variant="outline" className="border-white/30 bg-white/10 text-white hover:bg-white/20 text-xs h-9 gap-1.5">
                <X className="w-4 h-4" /> Cancel
              </Button>
            </>
          )}
          <Button
            onClick={handleExportFullExcel}
            className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs h-9 shadow-md flex items-center gap-1.5"
          >
            <FileSpreadsheet className="w-4 h-4" />
            Export Complete Proforma Workbook
          </Button>
        </div>
      </div>

      {/* Sub Navigation for Proforma Schedules */}
      <Tabs value={activeSubTab} onValueChange={setActiveSubTab} className="w-full">
        <TabsList className="grid grid-cols-2 md:grid-cols-5 h-auto p-1 bg-muted/70">
          <TabsTrigger value="income_expense" className="text-xs py-2 px-3 font-semibold">
            <TrendingUp className="w-3.5 h-3.5 mr-1.5" />
            ਭਾਗ- ਅ (ਆਮਦਨ ਤੇ ਖ਼ਰਚੇ)
          </TabsTrigger>
          <TabsTrigger value="staff_salary" className="text-xs py-2 px-3 font-semibold">
            <Users className="w-3.5 h-3.5 mr-1.5" />
            ਸਟਾਫ ਤੇ ਤਨਖਾਹ (Staff & Salary)
          </TabsTrigger>
          <TabsTrigger value="bus_verva" className="text-xs py-2 px-3 font-semibold">
            <Bus className="w-3.5 h-3.5 mr-1.5" />
            ਟ੍ਰਾਂਸਪੋਰਟ / ਬੱਸ ਵੇਰਵਾ (Annexure)
          </TabsTrigger>
          <TabsTrigger value="bank_balances" className="text-xs py-2 px-3 font-semibold">
            <Landmark className="w-3.5 h-3.5 mr-1.5" />
            ਲੜੀ 12 (ਬੈਂਕ ਬੈਲੇਂਸ)
          </TabsTrigger>
          <TabsTrigger value="infrastructure" className="text-xs py-2 px-3 font-semibold">
            <Hammer className="w-3.5 h-3.5 mr-1.5" />
            ਲੜੀ 10 (ਨਵੀਂ ਉਸਾਰੀ ਮੰਗ)
          </TabsTrigger>
        </TabsList>

        {/* Schedule 1: Part B Income & Expense */}
        <TabsContent value="income_expense" className="space-y-6 mt-4">
          <Card className="border shadow-sm">
            <CardHeader className="bg-slate-50 dark:bg-slate-900 border-b py-3 px-4">
              <CardTitle className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center justify-between">
                <span>ਭਾਗ- ਅ: ਸੰਸਥਾ ਦੇ ਆਮਦਨ ਅਤੇ ਖ਼ਰਚਿਆਂ ਸਬੰਧੀ ਜਾਣਕਾਰੀ (ਪਿਛਲੇ ਤਿੰਨ ਸਾਲਾਂ ਦੀ ਤੁਲਨਾ ਸਮੇਤ)</span>
                <Badge variant="outline" className="text-xs font-mono">{yearLabels.prior2} to {yearLabels.proposed}</Badge>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left border-collapse min-w-max border border-slate-300 dark:border-slate-700">
                  <thead>
                    <tr className="bg-slate-800 text-white text-[11px]">
                      <th className="p-2.5 border-r-2 border-slate-500 min-w-[260px] font-bold">
                        <span>ਖਾਤਾ / ਮੱਦ (Head)</span>
                      </th>
                      <th className="p-2.5 text-right border-r border-slate-600 min-w-[120px] whitespace-nowrap">{yearLabels.prior2} (Actual)</th>
                      <th className="p-2.5 text-right border-r-2 border-slate-500 min-w-[120px] whitespace-nowrap">{yearLabels.prior1} (Actual)</th>
                      <th className="p-2.5 text-right border-r border-slate-600 min-w-[120px] whitespace-nowrap bg-slate-900">{yearLabels.currentBase} (9 Months)</th>
                      <th className="p-2.5 text-right border-r border-slate-600 min-w-[120px] whitespace-nowrap">{yearLabels.currentBase} (3 Months Est.)</th>
                      <th className="p-2.5 text-right border-r-2 border-slate-500 min-w-[130px] whitespace-nowrap font-bold bg-slate-900 text-amber-300">{yearLabels.currentBase} (Full Year)</th>
                      <th className="p-2.5 text-right min-w-[130px] whitespace-nowrap font-black bg-emerald-950 text-emerald-300">{yearLabels.proposed} (Proposed)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    <tr className="bg-blue-50/60 dark:bg-blue-950/30 font-bold text-blue-950 dark:text-blue-200">
                      <td colSpan={7} className="p-2 uppercase tracking-wider text-[10px]">
                        ੧. ਆਮਦਨ ਸਬੰਧੀ ਵੇਰਵਾ (INSTITUTIONAL REVENUE HEADS)
                      </td>
                    </tr>
                    {d.incomeStatement.incomeRows.map((r: any, i: number) => (
                      <tr key={i} className={`hover:bg-slate-50 dark:hover:bg-slate-800/50 ${i === 4 ? 'bg-amber-50/60 dark:bg-amber-950/30 font-black' : ''}`}>
                        <td className="p-2 border-r-2 border-slate-300 dark:border-slate-600 font-medium min-w-[260px]" title={r.namePa}>{renderEditable(['incomeStatement','incomeRows',i,'namePa'], r.namePa, false)}</td>
                        <td className="p-2 text-right border-r border-slate-300 dark:border-slate-700 font-mono tabular-nums min-w-[120px] whitespace-nowrap">{editOnScreen ? renderEditable(['incomeStatement','incomeRows',i,'y23'], r.y23) : numberFormatter.format(r.y23)}</td>
                        <td className="p-2 text-right border-r-2 border-slate-300 dark:border-slate-600 font-mono tabular-nums min-w-[120px] whitespace-nowrap">{editOnScreen ? renderEditable(['incomeStatement','incomeRows',i,'y24'], r.y24) : numberFormatter.format(r.y24)}</td>
                        <td className="p-2 text-right border-r border-slate-300 dark:border-slate-700 font-mono tabular-nums min-w-[120px] whitespace-nowrap bg-slate-50/50 dark:bg-slate-900/30">{editOnScreen ? renderEditable(['incomeStatement','incomeRows',i,'m9'], r.m9) : numberFormatter.format(r.m9)}</td>
                        <td className="p-2 text-right border-r border-slate-300 dark:border-slate-700 font-mono tabular-nums min-w-[120px] whitespace-nowrap">{editOnScreen ? renderEditable(['incomeStatement','incomeRows',i,'m3'], r.m3) : numberFormatter.format(r.m3)}</td>
                        <td className="p-2 text-right border-r-2 border-slate-300 dark:border-slate-600 font-mono tabular-nums min-w-[130px] whitespace-nowrap font-bold text-amber-700 dark:text-amber-400">{editOnScreen ? renderEditable(['incomeStatement','incomeRows',i,'fy25'], r.fy25) : numberFormatter.format(r.fy25)}</td>
                        <td className="p-2 text-right font-mono tabular-nums min-w-[130px] whitespace-nowrap font-black text-emerald-700 dark:text-emerald-400 bg-emerald-50/40 dark:bg-emerald-950/20">{editOnScreen ? renderEditable(['incomeStatement','incomeRows',i,'demand26'], r.demand26) : numberFormatter.format(r.demand26)}</td>
                      </tr>
                    ))}

                    <tr className="bg-rose-50/60 dark:bg-rose-950/30 font-bold text-rose-950 dark:text-rose-200">
                      <td colSpan={7} className="p-2 uppercase tracking-wider text-[10px]">
                        ੨. ਖ਼ਰਚਿਆਂ ਸਬੰਧੀ ਵੇਰਵਾ (OPERATING EXPENDITURE HEADS)
                      </td>
                    </tr>
                    {d.incomeStatement.expenseRows.map((r: any, i: number) => (
                      <tr key={i} className={`hover:bg-slate-50 dark:hover:bg-slate-800/50 ${i === 4 ? 'bg-slate-200/60 dark:bg-slate-800 font-black' : i === 5 ? 'bg-emerald-50/70 dark:bg-emerald-950/40 font-black text-emerald-800 dark:text-emerald-300' : ''}`}>
                        <td className="p-2 border-r-2 border-slate-300 dark:border-slate-600 font-medium min-w-[260px]" title={r.namePa}>{renderEditable(['incomeStatement','expenseRows',i,'namePa'], r.namePa, false)}</td>
                        <td className="p-2 text-right border-r border-slate-300 dark:border-slate-700 font-mono tabular-nums min-w-[120px] whitespace-nowrap">{editOnScreen ? renderEditable(['incomeStatement','expenseRows',i,'y23'], r.y23) : numberFormatter.format(r.y23)}</td>
                        <td className="p-2 text-right border-r-2 border-slate-300 dark:border-slate-600 font-mono tabular-nums min-w-[120px] whitespace-nowrap">{editOnScreen ? renderEditable(['incomeStatement','expenseRows',i,'y24'], r.y24) : numberFormatter.format(r.y24)}</td>
                        <td className="p-2 text-right border-r border-slate-300 dark:border-slate-700 font-mono tabular-nums min-w-[120px] whitespace-nowrap bg-slate-50/50 dark:bg-slate-900/30">{editOnScreen ? renderEditable(['incomeStatement','expenseRows',i,'m9'], r.m9) : numberFormatter.format(r.m9)}</td>
                        <td className="p-2 text-right border-r border-slate-300 dark:border-slate-700 font-mono tabular-nums min-w-[120px] whitespace-nowrap">{editOnScreen ? renderEditable(['incomeStatement','expenseRows',i,'m3'], r.m3) : numberFormatter.format(r.m3)}</td>
                        <td className="p-2 text-right border-r-2 border-slate-300 dark:border-slate-600 font-mono tabular-nums min-w-[130px] whitespace-nowrap font-bold text-rose-700 dark:text-rose-400">{editOnScreen ? renderEditable(['incomeStatement','expenseRows',i,'fy25'], r.fy25) : numberFormatter.format(r.fy25)}</td>
                        <td className="p-2 text-right font-mono tabular-nums min-w-[130px] whitespace-nowrap font-black text-blue-700 dark:text-blue-400 bg-blue-50/40 dark:bg-blue-950/20">{editOnScreen ? renderEditable(['incomeStatement','expenseRows',i,'demand26'], r.demand26) : numberFormatter.format(r.demand26)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>

          {/* Unit Cost Per Student Card */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Card className="border border-blue-200 dark:border-blue-900 bg-blue-50/40 dark:bg-blue-950/20">
              <CardContent className="p-4 space-y-1">
                <span className="text-[11px] font-bold text-blue-800 dark:text-blue-300 uppercase">
                  ਸਿੱਖਿਆ ਦੀ ਯੂਨਿਟ ਲਾਗਤ (ਤਨਖਾਹ ਸਮੇਤ)
                </span>
                <p className="text-lg font-black text-slate-900 dark:text-slate-100">
                  {d.incomeStatement.unitCostPerStudent.withSalary}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  ਸੂਤਰ: ਕੁੱਲ ਸਾਲਾਨਾ ਖ਼ਰਚਾ (₹1,13,71,601) / ਦਾਖਲ ਵਿਦਿਆਰਥੀਆਂ ਦੀ ਗਿਣਤੀ (430)
                </p>
              </CardContent>
            </Card>

            <Card className="border border-emerald-200 dark:border-emerald-900 bg-emerald-50/40 dark:bg-emerald-950/20">
              <CardContent className="p-4 space-y-1">
                <span className="text-[11px] font-bold text-emerald-800 dark:text-emerald-300 uppercase">
                  ਸਿੱਖਿਆ ਦੀ ਯੂਨਿਟ ਲਾਗਤ (ਤਨਖਾਹ ਤੋਂ ਬਿਨਾਂ ਆਪਰੇਸ਼ਨਲ ਲਾਗਤ)
                </span>
                <p className="text-lg font-black text-slate-900 dark:text-slate-100">
                  {d.incomeStatement.unitCostPerStudent.withoutSalary}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  ਸੂਤਰ: (ਕੁੱਲ ਆਪਰੇਟਿੰਗ ਖ਼ਰਚੇ - ਤਨਖਾਹਾਂ) / ਦਾਖਲ ਵਿਦਿਆਰਥੀਆਂ ਦੀ ਗਿਣਤੀ (430)
                </p>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Schedule 2: Staff & Salary Registers */}
        <TabsContent value="staff_salary" className="space-y-6 mt-4">
          <Card className="border shadow-sm">
            <CardHeader className="bg-slate-50 dark:bg-slate-900 border-b py-3 px-4">
              <CardTitle className="text-sm font-bold text-slate-900 dark:text-slate-100">
                ਭਾਗ- ੳ (ਟੇਬਲ 2, 3, 4): ਟੀਚਿੰਗ ਅਤੇ ਨਾਨ-ਟੀਚਿੰਗ ਸਟਾਫ ਗਿਣਤੀ ਅਤੇ ਮਾਸਿਕ ਤਨਖਾਹ ਖ਼ਰਚਾ
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left border-collapse min-w-[800px]">
                  <thead>
                    <tr className="bg-slate-800 text-white text-[11px]">
                      <th className="p-2.5 text-center border-r border-slate-700 w-12">ਲੜੀ</th>
                      <th className="p-2.5 border-r border-slate-700">ਕੈਟਾਗਰੀ / ਅਹੁਦਾ</th>
                      <th className="p-2.5 text-center border-r border-slate-700">ਰੈਗੂਲਰ</th>
                      <th className="p-2.5 text-center border-r border-slate-700">ਕੰਟਰੈਕਟ</th>
                      <th className="p-2.5 text-center border-r border-slate-700">89 ਦਿਨਾਂ</th>
                      <th className="p-2.5 text-center border-r border-slate-700 font-bold bg-slate-900">ਕੁੱਲ ਸਟਾਫ</th>
                      <th className="p-2.5 text-right border-r border-slate-700 bg-slate-900 text-amber-300">ਸਾਲ 2025-26 ਨਵੰਬਰ-2025 ਮਹੀਨੇ ਦਾ ਖ਼ਰਚਾ</th>
                      <th className="p-2.5 text-right font-black bg-emerald-950 text-emerald-300">ਸਾਲ 2026-27 ਅਪ੍ਰੈਲ-2026 ਅਨੁਮਾਨਿਤ ਮਾਸਿਕ ਖ਼ਰਚਾ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {d.staffStrengthAndSalary.map((s: any, idx: number) => (
                      <tr key={idx} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                        <td className="p-2.5 text-center border-r border-slate-200 dark:border-slate-800 font-mono">{s.srNo}</td>
                        <td className="p-2.5 border-r border-slate-200 dark:border-slate-800 font-semibold">{s.categoryNamePa}</td>
                        <td className="p-2.5 text-center border-r border-slate-200 dark:border-slate-800 font-mono">{s.regularCount}</td>
                        <td className="p-2.5 text-center border-r border-slate-200 dark:border-slate-800 font-mono">{s.contractualCount}</td>
                        <td className="p-2.5 text-center border-r border-slate-200 dark:border-slate-800 font-mono">{s.eightyNineDayCount}</td>
                        <td className="p-2.5 text-center border-r border-slate-200 dark:border-slate-800 font-mono font-bold bg-slate-50/50 dark:bg-slate-900/30">{s.totalCount}</td>
                        <td className="p-2.5 text-right border-r border-slate-200 dark:border-slate-800 font-mono font-bold text-amber-700 dark:text-amber-400">{numberFormatter.format(s.monthlySalaryNov2025)}</td>
                        <td className="p-2.5 text-right font-mono font-black text-emerald-700 dark:text-emerald-400 bg-emerald-50/30 dark:bg-emerald-950/20">{numberFormatter.format(s.estimatedMonthlySalaryApr2026)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-slate-200 dark:bg-slate-800 font-black text-slate-900 dark:text-white border-t-2 border-slate-400">
                      <td colSpan={2} className="p-2.5 text-center border-r border-slate-300 dark:border-slate-700">ਕੁੱਲ ਜੋੜ (TOTAL SALARY)</td>
                      <td className="p-2.5 text-center border-r border-slate-300 dark:border-slate-700 font-mono">2</td>
                      <td className="p-2.5 text-center border-r border-slate-300 dark:border-slate-700 font-mono">15</td>
                      <td className="p-2.5 text-center border-r border-slate-300 dark:border-slate-700 font-mono">12</td>
                      <td className="p-2.5 text-center border-r border-slate-300 dark:border-slate-700 font-mono text-sm">29</td>
                      <td className="p-2.5 text-right border-r border-slate-300 dark:border-slate-700 font-mono text-sm text-amber-800 dark:text-amber-300">
                        ₹3,89,420/-
                      </td>
                      <td className="p-2.5 text-right font-mono text-sm text-emerald-800 dark:text-emerald-300 bg-emerald-100/60 dark:bg-emerald-950/40">
                        ₹4,02,000/-
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </CardContent>
          </Card>

          {/* Pending Salary & SGPC Central Aid Disbursed */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Card className="border">
              <CardHeader className="py-3 px-4 border-b bg-muted/40">
                <CardTitle className="text-xs font-bold">ਲੜੀ 6.1 ਤੇ 6.2: ਪੈਂਡਿੰਗ ਤਨਖਾਹ ਵੇਰਵਾ (31-12-2025 ਤੱਕ)</CardTitle>
              </CardHeader>
              <CardContent className="p-4 space-y-2 text-xs">
                <div className="flex justify-between py-1 border-b">
                  <span>ਟੀਚਿੰਗ ਸਟਾਫ ਪੈਂਡਿੰਗ (ਦਸੰਬਰ 2025):</span>
                  <span className="font-mono font-bold">{currencyFormatter.format(d.pendingSalaryDec2025.teachingStaffPending)}</span>
                </div>
                <div className="flex justify-between py-1 border-b">
                  <span>ਨਾਨ-ਟੀਚਿੰਗ ਸਟਾਫ ਪੈਂਡਿੰਗ (ਦਸੰਬਰ 2025):</span>
                  <span className="font-mono font-bold">{currencyFormatter.format(d.pendingSalaryDec2025.nonTeachingStaffPending)}</span>
                </div>
                <div className="flex justify-between py-1.5 font-black text-amber-700 dark:text-amber-300 text-sm">
                  <span>ਕੁੱਲ ਪੈਂਡਿੰਗ ਤਨਖਾਹ:</span>
                  <span className="font-mono">{currencyFormatter.format(d.pendingSalaryDec2025.totalPendingSalary)}</span>
                </div>
              </CardContent>
            </Card>

            <Card className="border">
              <CardHeader className="py-3 px-4 border-b bg-muted/40">
                <CardTitle className="text-xs font-bold">ਲੜੀ 6.3: ਸ਼੍ਰੋਮਣੀ ਕਮੇਟੀ ਅੰਮ੍ਰਿਤਸਰ ਤੋਂ ਪ੍ਰਾਪਤ ਕੁੱਲ ਸਹਾਇਤਾ ਰਾਸ਼ੀ</CardTitle>
              </CardHeader>
              <CardContent className="p-4 space-y-2 text-xs">
                {d.sgpcAidReceived.map((aid: any, i: number) => (
                  <div key={i} className="flex justify-between py-1 border-b">
                    <span>{aid.purpose}:</span>
                    <span className="font-mono font-bold">{currencyFormatter.format(aid.amount)}</span>
                  </div>
                ))}
                <div className="flex justify-between py-1.5 font-black text-emerald-700 dark:text-emerald-300 text-sm">
                  <span>ਕੁੱਲ ਪ੍ਰਾਪਤ ਸਹਾਇਤਾ:</span>
                  <span className="font-mono">{currencyFormatter.format(d.totalSgpcAid)}</span>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Schedule 3: Bus Transport Performance */}
        <TabsContent value="bus_verva" className="space-y-6 mt-4">
          <Card className="border shadow-sm">
            <CardHeader className="bg-slate-50 dark:bg-slate-900 border-b py-3 px-4">
              <CardTitle className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Bus className="w-4 h-4 text-primary" />
                Annexure - Bus Verva: Institutional Transport Fleet Performance & Expenditure Log
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 space-y-4 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 bg-muted/50 rounded-lg">
                  <span className="text-[10px] text-muted-foreground uppercase">ਕੁੱਲ ਬੱਸਾਂ ਦੀ ਗਿਣਤੀ</span>
                  <p className="text-base font-black">{d.busFleetSummary.totalBuses} (1 ਸਕੂਲ ਬੱਸ + 9 ਪ੍ਰਾਈਵੇਟ)</p>
                </div>
                <div className="p-3 bg-muted/50 rounded-lg">
                  <span className="text-[10px] text-muted-foreground uppercase">ਬੱਸ ਸੁਵਿਧਾ ਲੈਣ ਵਾਲੇ ਵਿਦਿਆਰਥੀ</span>
                  <p className="text-base font-black">{d.busFleetSummary.studentsAvailingBus} ਵਿਦਿਆਰਥੀ</p>
                </div>
                <div className="p-3 bg-muted/50 rounded-lg">
                  <span className="text-[10px] text-muted-foreground uppercase">9 ਮਹੀਨੇ ਦੀ ਬੱਸ ਫੀਸ ਵਸੂਲੀ</span>
                  <p className="text-base font-black text-emerald-600">{currencyFormatter.format(d.busFleetSummary.totalBusFeeReceived9Months)}</p>
                </div>
                <div className="p-3 bg-muted/50 rounded-lg">
                  <span className="text-[10px] text-muted-foreground uppercase">ਪ੍ਰਾਈਵੇਟ ਗੱਡੀਆਂ ਦਾ ਸ਼ੁੱਧ ਮੁਨਾਫਾ</span>
                  <p className="text-base font-black text-blue-600">{currencyFormatter.format(d.busFleetSummary.privateVehiclesProfit)}</p>
                </div>
              </div>

              {/* Sample Bus Log Details (Page 10) */}
              <div className="border rounded-xl p-4 bg-slate-50/60 dark:bg-slate-900/40 space-y-3">
                <h4 className="font-bold text-sm text-slate-900 dark:text-slate-100">
                  ਸਕੂਲ ਵਾਹਨ ਲੌਗ ਰਿਕਾਰਡ (ਰਜਿਸਟ੍ਰੇਸ਼ਨ ਨੰ: {d.busFleetSummary.sampleBusRecord.busNumberPlate} - {d.busFleetSummary.sampleBusRecord.model})
                </h4>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  <div>
                    <span className="text-muted-foreground">ਡਰਾਈਵਰ ਦਾ ਨਾਮ:</span>
                    <p className="font-semibold">{d.busFleetSummary.sampleBusRecord.driverName}</p>
                  </div>
                  <div>
                    <span className="text-muted-foreground">ਮਹੀਨਾਵਾਰ ਡੀਜ਼ਲ ਖਪਤ:</span>
                    <p className="font-semibold font-mono">{d.busFleetSummary.sampleBusRecord.monthlyDieselLitres} ਲੀਟਰ ({d.busFleetSummary.sampleBusRecord.mileageKmPerLtr} Km/Ltr)</p>
                  </div>
                  <div>
                    <span className="text-muted-foreground">ਮਹੀਨਾਵਾਰ ਚੱਲੀ ਬੱਸ (ਕਿਲੋਮੀਟਰ):</span>
                    <p className="font-semibold font-mono">{d.busFleetSummary.sampleBusRecord.monthlyKm} KM</p>
                  </div>
                  <div>
                    <span className="text-muted-foreground">ਸਵਾਰ ਵਿਦਿਆਰਥੀਆਂ ਦੀ ਗਿਣਤੀ:</span>
                    <p className="font-semibold font-mono">{d.busFleetSummary.sampleBusRecord.studentsCarried} Students</p>
                  </div>
                  <div>
                    <span className="text-muted-foreground">ਮਹੀਨਾਵਾਰ ਕੁੱਲ ਬੱਸ ਖ਼ਰਚਾ:</span>
                    <p className="font-semibold font-mono text-rose-600">{currencyFormatter.format(d.busFleetSummary.sampleBusRecord.totalMonthlyBusExp)}</p>
                  </div>
                  <div>
                    <span className="text-muted-foreground">ਵਿਦਿਆਰਥੀਆਂ ਤੋਂ ਪ੍ਰਾਪਤ ਫੀਸ:</span>
                    <p className="font-semibold font-mono text-emerald-600">{currencyFormatter.format(d.busFleetSummary.sampleBusRecord.monthlyFeeCollected)}</p>
                  </div>
                  <div>
                    <span className="text-muted-foreground">ਮਾਸਿਕ ਬੱਚਤ / ਮੁਨਾਫਾ:</span>
                    <p className="font-semibold font-mono text-emerald-700 font-bold">{currencyFormatter.format(d.busFleetSummary.sampleBusRecord.netMonthlyProfit)}</p>
                  </div>
                  <div>
                    <span className="text-muted-foreground">ਪਰਮਿਟ / ਇੰਸ਼ੋਰੈਂਸ ਵੈਲਿਡਿਟੀ:</span>
                    <p className="font-semibold">{d.busFleetSummary.sampleBusRecord.permitValidTill}</p>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Schedule 4: Bank Balances as of Dec 31 Cutoff */}
        <TabsContent value="bank_balances" className="space-y-6 mt-4">
          <Card className="border shadow-sm">
            <CardHeader className="bg-slate-50 dark:bg-slate-900 border-b py-3 px-4">
              <CardTitle className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center justify-between">
                <span>ਲੜੀ ਨੰਬਰ 12: ਸੰਸਥਾ ਦੇ ਸਮੁੱਚੇ ਬੈਂਕ ਖਾਤਿਆਂ ਦਾ ਮਿਤੀ 31-12-2025 ਨੂੰ Bank Balance (ਬੈਂਕ ਸਟੇਟਮੈਂਟਾਂ ਨੱਥੀ)</span>
                <Badge variant="outline" className="text-xs font-mono text-emerald-700 border-emerald-300">
                  ਕੁੱਲ ਬਕਾਇਆ: {currencyFormatter.format(d.totalBankBalance)}
                </Badge>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="bg-slate-800 text-white text-[11px]">
                    <th className="p-2.5 text-center border-r border-slate-700 w-12">ਸੀ.ਨੰ.</th>
                    <th className="p-2.5 border-r border-slate-700">ਬੈਂਕ ਦਾ ਨਾਮ</th>
                    <th className="p-2.5 border-r border-slate-700">ਬੈਂਕ ਖਾਤਾ ਨੰਬਰ</th>
                    <th className="p-2.5 text-right border-r border-slate-700 font-bold bg-slate-900 text-amber-300">
                      ਮਿਤੀ 31-12-2025 ਨੂੰ ਬੈਂਕ ਬੈਲੇਂਸ (ਰੁਪਏ)
                    </th>
                    <th className="p-2.5">ਕਿਹੜੇ ਫੰਡ ਜਾਂ ਖਾਤੇ ਨਾਲ ਸਬੰਧਤ ਹੈ (ਵੇਰਵਾ)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {d.bankBalancesDec2025.map((b: any) => (
                    <tr key={b.srNo} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                      <td className="p-2.5 text-center border-r border-slate-200 dark:border-slate-800 font-mono">{b.srNo}</td>
                      <td className="p-2.5 border-r border-slate-200 dark:border-slate-800 font-bold">{b.bankName}</td>
                      <td className="p-2.5 border-r border-slate-200 dark:border-slate-800 font-mono">{b.accountNumber}</td>
                      <td className="p-2.5 text-right border-r border-slate-200 dark:border-slate-800 font-mono font-bold text-slate-900 dark:text-slate-100">
                        {currencyFormatter.format(b.balanceAsOfCutoff)}
                      </td>
                      <td className="p-2.5 text-slate-600 dark:text-slate-400">{b.purposeOrAccountType}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-200 dark:bg-slate-800 font-black text-slate-900 dark:text-white border-t-2 border-slate-400">
                    <td colSpan={3} className="p-2.5 text-center border-r border-slate-300 dark:border-slate-700 uppercase">
                      ਕੁੱਲ ਬੈਂਕ ਬਕਾਇਆ (TOTAL BANK BALANCE)
                    </td>
                    <td className="p-2.5 text-right border-r border-slate-300 dark:border-slate-700 font-mono text-sm text-emerald-800 dark:text-emerald-300">
                      {currencyFormatter.format(d.totalBankBalance)}
                    </td>
                    <td className="p-2.5 text-[11px] text-muted-foreground">
                      ਅਧਿਕਾਰਤ ਬੈਂਕ ਸਟੇਟਮੈਂਟਾਂ ਅਨੁਸਾਰ ਤਸਦੀਕਸ਼ੁਦਾ
                    </td>
                  </tr>
                </tfoot>
              </table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Schedule 5: Capital Infrastructure Estimates */}
        <TabsContent value="infrastructure" className="space-y-6 mt-4">
          <Card className="border shadow-sm">
            <CardHeader className="bg-slate-50 dark:bg-slate-900 border-b py-3 px-4">
              <CardTitle className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center justify-between">
                <span>ਲੜੀ ਨੰਬਰ 10: ਵਿੱਤੀ ਸਾਲ 2026-27 ਦੌਰਾਨ ਨਵੇਂ ਇੰਫਰਾਸਟਰੱਕਚਰ ਦੀ ਜ਼ਰੂਰਤ ਦਾ ਵੇਰਵਾ</span>
                <Badge variant="outline" className="text-xs font-mono">2026-27 Capital Demands</Badge>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="bg-slate-800 text-white text-[11px]">
                    <th className="p-2.5 text-center border-r border-slate-700 w-12">ਲੜੀ</th>
                    <th className="p-2.5 border-r border-slate-700">ਲੋੜੀਂਦੀ ਵਸਤੂ / ਪ੍ਰੋਜੈਕਟ ਵੇਰਵਾ</th>
                    <th className="p-2.5 text-center border-r border-slate-700">ਗਿਣਤੀ</th>
                    <th className="p-2.5 text-right border-r border-slate-700 font-bold bg-slate-900 text-amber-300">
                      ਰਕਮ ਦੀ ਜ਼ਰੂਰਤ (Estimated Cost)
                    </th>
                    <th className="p-2.5 border-r border-slate-700">ਫੰਡਿੰਗ ਸ੍ਰੋਤ (Fund Source)</th>
                    <th className="p-2.5">ਵਿਸ਼ੇਸ਼ ਕਥਨ / ਲੋੜ ਦਾ ਕਾਰਨ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {d.infrastructureEstimates2026_27.map((inf: any) => (
                    <tr key={inf.srNo} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                      <td className="p-2.5 text-center border-r border-slate-200 dark:border-slate-800 font-mono">{inf.srNo}</td>
                      <td className="p-2.5 border-r border-slate-200 dark:border-slate-800 font-semibold">{inf.requirementItemPa}</td>
                      <td className="p-2.5 text-center border-r border-slate-200 dark:border-slate-800 font-mono">{inf.quantityOrCount}</td>
                      <td className="p-2.5 text-right border-r border-slate-200 dark:border-slate-800 font-mono font-bold text-slate-900 dark:text-slate-100">
                        {inf.estimatedCost}
                      </td>
                      <td className="p-2.5 border-r border-slate-200 dark:border-slate-800">
                        <Badge variant="secondary" className="text-[10px]">{inf.fundSource}</Badge>
                      </td>
                      <td className="p-2.5 text-slate-600 dark:text-slate-400">{inf.remarks}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
