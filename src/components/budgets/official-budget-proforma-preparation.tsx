'use client';

import * as React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  FileSpreadsheet,
  Printer,
  Download,
  Save,
  CheckCircle2,
  Lock,
  Unlock,
  ShieldCheck,
  Building2,
  Calendar,
  Users,
  Hammer,
  RotateCcw,
  AlertCircle,
  FileDown
} from 'lucide-react';
import type { BudgetDocument, BudgetHeadRow } from '@/types/budget-builder';
import type { FinanceDataSnapshot } from '@/lib/budget-finance-integration';
import { useToast } from '@/hooks/use-toast';
import { exportBudgetToExcelFile, generateBudgetSummaryPdf } from '@/lib/budget-storage';

const PROFORMA_SECTIONS = [
  { title: 'Institution profile and approvals', fields: ['Full address', 'Email', 'Website', 'Principal name and contact', 'Affiliated university', 'Establishment year', 'Institution type', 'Campus land area', 'Covered area', 'Playground area', 'CLU / building plan / NOC', 'Land ownership', 'Departments and courses'] },
  { title: 'Staff census and payroll', fields: ['Teaching staff 2023-24: regular / contract / adhoc / guest / other', 'Teaching staff 2024-25: regular / contract / adhoc / guest / other', 'Teaching staff 2025-26: regular / contract / adhoc / guest / other', 'Non-teaching staff 2023-24 by category', 'Non-teaching staff 2024-25 by category', 'Non-teaching staff 2025-26 by category', 'Payroll Nov 2025 by staff category', 'Estimated payroll Apr 2026 by staff category', 'Pending salary as of 1 Jan 2026', 'Salary arrears by cutoff (31 Mar 2022, 2023, 2024, 2025; 31 Dec 2025)', 'SGPC assistance Apr-Dec 2025 by month and purpose', 'Salary paid Apr-Dec 2025 from own funds / SGPC assistance'] },
  { title: 'Accreditation, students and fees', fields: ['UGC / NAAC / other accreditation details and dates', 'Student census 2023-24 by gender and class', 'Student census 2024-25 by gender and class', 'Student census 2025-26 by gender and class', 'Student census estimate 2026-27 by gender and class', 'Class-wise sections, enrollment and exam candidates 2025-26', 'Fees actual 2024-25 by fee head', 'Fees actual 2025-26 by fee head', 'Fees estimate 2026-27 by fee head', 'Fee arrears 2024-25 at 31 Mar; collected Apr-Dec; scholarships; balance', '2025-26 fee due / received through 31 Dec / balance by class'] },
  { title: 'Income and expenditure (last three years)', fields: ['Income: tuition and other fees', 'Income: donations and other sources', 'Income: SGPC grant', 'Income: transport fees and other receipts', 'Total income', 'SGPC grant utilization by purpose', 'Expense: teaching regular payroll', 'Expense: non-teaching regular payroll', 'Expense: salary arrears', 'Expense: bus diesel / repair / operations', 'Expense: other recurring', 'Expense: non-recurring', 'Expense: miscellaneous', 'Total expenditure', 'Unit cost per student', 'Annual expense per admission', 'Non-salary expense per admission', 'Pending fees', 'Non-recurring receipts: SGPC / state / other'] },
  { title: 'Transport, bank, assets and infrastructure', fields: ['Transport 2023-24: students, buses, users, fees, operating costs, surplus / deficit', 'Transport 2024-25: students, buses, users, fees, operating costs, surplus / deficit', 'Transport 2025-26: students, buses, users, fees, operating costs, surplus / deficit', 'Bus register: number, make/model/year, tax/insurance/permit and expiry', 'Bus register: driver/conductor, licence and expiry', 'Bus monthly: diesel, km, mileage, tax, repairs, salaries, uniforms, depreciation', 'Bus monthly: students, fee revenue, total cost and net result', 'Bank accounts at 31 Dec 2025: bank, account, balance, fund type, restrictions', 'Bank statements Oct-Dec 2025 reference', 'SGPC / bank / other assets received 1 Apr 2021-Dec 2025 by date and cost', 'Fee receipts Apr-Dec 2025: receipt count/range, cash, online, bank deposits', 'Fee collection 2025-26 by class: enrollment, receivable, collected, deposited, balance', 'Infrastructure requirement: item, count, amount, funding source, remarks'] },
];

interface OfficialBudgetProformaPreparationProps {
  budget: BudgetDocument;
  snapshot: FinanceDataSnapshot;
  onUpdateBudget: (updated: BudgetDocument) => void;
  onSave: () => void;
  isSaving?: boolean;
}

export function OfficialBudgetProformaPreparation({
  budget,
  snapshot,
  onUpdateBudget,
  onSave,
  isSaving = false,
}: OfficialBudgetProformaPreparationProps) {
  const { toast } = useToast();
  const isReadOnly = budget.status === 'APPROVED' || budget.status === 'ACTIVE' || budget.status === 'CLOSED';

  // Sub-tabs for the official proforma schedules
  const [activeSubTab, setActiveSubTab] = React.useState<'schedule_a' | 'schedule_b' | 'schedule_c' | 'schedule_d'>('schedule_a');
  const [isActualsUnlocked, setIsActualsUnlocked] = React.useState(false);

  // Institution & header details
  const [institutionName, setInstitutionName] = React.useState(budget.institutionName || 'Baba Ajapal Singh Khalsa Public School, Nabha');
  const [financialYear, setFinancialYear] = React.useState(budget.financialYear || '2026-2027');
  const [budgetPeriod, setBudgetPeriod] = React.useState('1st April to 31st March');
  const [departmentName, setDepartmentName] = React.useState('Directorate of Education, SGPC');

  // Establishment / Salary details (Schedule B)
  const [teachingStaffCount, setTeachingStaffCount] = React.useState(0);
  const [nonTeachingStaffCount, setNonTeachingStaffCount] = React.useState(0);
  const [proposedSalaryTotal, setProposedSalaryTotal] = React.useState(0);
  const [epfContribution, setEpfContribution] = React.useState(0);
  const [gratuityReserve, setGratuityReserve] = React.useState(0);

  // Capital & Infrastructure (Schedule D)
  const [civilWorksDemand, setCivilWorksDemand] = React.useState(0);
  const [itInfrastructureDemand, setItInfrastructureDemand] = React.useState(0);
  const [solarPlantDemand, setSolarPlantDemand] = React.useState(0);
  const [furnitureLabDemand, setFurnitureLabDemand] = React.useState(0);

  // Local state for heads in proforma
  const [heads, setHeads] = React.useState<BudgetHeadRow[]>(budget.heads || []);
  const [proformaData, setProformaData] = React.useState<Record<string, string | number | boolean | null>>(
    budget.officialProformaData || {}
  );
  const draftHydrated = React.useRef(false);

  React.useEffect(() => {
    setHeads(budget.heads || []);
  }, [budget.heads]);
  React.useEffect(() => setProformaData(budget.officialProformaData || {}), [budget.officialProformaData]);
  React.useEffect(() => {
    draftHydrated.current = false;
    try {
      const saved = window.localStorage.getItem(`budget-proforma-draft:${budget.id}`);
      if (saved) {
        const draft = JSON.parse(saved);
        if (draft && typeof draft === 'object') setProformaData(prev => ({ ...prev, ...draft }));
      }
    } catch { /* Ignore malformed or unavailable local draft storage. */ }
    draftHydrated.current = true;
  }, [budget.id]);
  React.useEffect(() => {
    if (!draftHydrated.current || isReadOnly) return;
    try { window.localStorage.setItem(`budget-proforma-draft:${budget.id}`, JSON.stringify(proformaData)); } catch { /* Storage may be unavailable. */ }
  }, [budget.id, isReadOnly, proformaData]);

  const inr = (val: number) =>
    new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(val || 0);

  // Handle row field change
  const handleHeadChange = (headId: string, field: keyof BudgetHeadRow, value: any) => {
    if (isReadOnly) return;
    setHeads(prev =>
      prev.map(h => {
        if (h.headId !== headId) return h;
        if (field === 'proposedAmount' || field === 'approvedAmount' || field === 'demandNextYear') {
          return { ...h, [field]: Math.max(0, Number(value) || 0) };
        }
        return { ...h, [field]: value };
      })
    );
  };

  // Sync proforma edits back to BudgetDocument
  const handleSaveProforma = () => {
    const proposedTotal = heads
      .filter(h => h.category === 'expense')
      .reduce((sum, h) => sum + (Number(h.proposedAmount) || 0), 0);

    const updated: BudgetDocument = {
      ...budget,
      institutionName,
      financialYear,
      heads,
      officialProformaData: {
        ...proformaData,
        'Teaching Staff Strength': teachingStaffCount,
        'Non-Teaching Staff Strength': nonTeachingStaffCount,
        'Proposed Annual Net Salaries': proposedSalaryTotal,
        'EPF & Statutory Contributions': epfContribution,
        'Gratuity Reserve': gratuityReserve,
        'Civil Works Demand': civilWorksDemand,
        'IT Infrastructure Demand': itInfrastructureDemand,
        'Solar Plant Demand': solarPlantDemand,
        'Furniture / Lab Demand': furnitureLabDemand,
      },
      proposedTotal,
      updatedAt: new Date().toISOString(),
    };

    onUpdateBudget(updated);
    onSave();
    try { window.localStorage.removeItem(`budget-proforma-draft:${budget.id}`); } catch { /* Ignore storage failures. */ }
    toast({
      title: 'Official Proforma Updated',
      description: `Proforma changes for FY ${financialYear} saved successfully.`,
    });
  };

  // Calculate Totals
  const totals = React.useMemo(() => {
    let prevApprovedSum = 0;
    let prevActualSum = 0;
    let proposedSum = 0;

    heads.filter(h => h.category === 'expense').forEach(h => {
      prevApprovedSum += Number(h.approvedAmount || 0);
      prevActualSum += Number(h.actualOpening || (h.historicalYears && Object.values(h.historicalYears)[0]) || 0);
      proposedSum += Number(h.proposedAmount || 0);
    });

    const variance = proposedSum - prevApprovedSum;
    const pctChange = prevApprovedSum > 0 ? (variance / prevApprovedSum) * 100 : 0;

    return { prevApprovedSum, prevActualSum, proposedSum, variance, pctChange };
  }, [heads]);

  return (
    <div className="space-y-6">
      {/* Official Form Header Card */}
      <Card className="rounded-3xl border-slate-300 dark:border-slate-800 bg-white shadow-sm overflow-hidden">
        <CardHeader className="py-5 px-6 border-b border-slate-200 bg-slate-50 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-xs font-serif font-black text-amber-700 dark:text-amber-400">
                ੴ ਵਾਹਿਗੁਰੂ ਜੀ ਕੀ ਫਤਹਿ॥
              </span>
              <span className="text-xs text-slate-400">•</span>
              <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
                ਸ਼੍ਰੋਮਣੀ ਗੁਰਦੁਆਰਾ ਪ੍ਰਬੰਧਕ ਕਮੇਟੀ (ਡਾਇਰੈਕਟੋਰੇਟ ਆਫ਼ ਐਜੂਕੇਸ਼ਨ)
              </span>
            </div>
            <CardTitle className="text-lg font-black text-slate-900 flex items-center gap-2">
              <FileSpreadsheet className="h-5 w-5 text-brand-600" />
              <span>Official Budget Proforma (ਅਧਿਕਾਰਤ ਬਜਟ ਪ੍ਰੋਫਾਰਮਾ)</span>
            </CardTitle>
            <CardDescription className="text-xs text-slate-600 mt-1">
              Comprehensive editable proposal form generated from Budget Builder heads, finance actuals, and institutional establishment schedules.
            </CardDescription>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <Button
              size="sm"
              variant="outline"
              onClick={async () => {
                const doc = await generateBudgetSummaryPdf(budget);
                doc.save(`SGPC-Official-Budget-Proforma-${financialYear}.pdf`);
              }}
              className="h-8 text-xs font-bold border-slate-300 gap-1.5"
            >
              <FileDown className="h-3.5 w-3.5 text-rose-600" />
              <span>Print / PDF</span>
            </Button>

            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                const bytes = exportBudgetToExcelFile(budget);
                const blob = new Blob([new Uint8Array(bytes)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `SGPC-Official-Budget-Proforma-${financialYear}.xlsx`;
                a.click();
                URL.revokeObjectURL(url);
              }}
              className="h-8 text-xs font-bold border-slate-300 gap-1.5"
            >
              <Download className="h-3.5 w-3.5 text-emerald-600" />
              <span>Export Excel</span>
            </Button>

            {!isReadOnly && (
              <Button
                size="sm"
                onClick={handleSaveProforma}
                disabled={isSaving}
                className="h-8 text-xs font-bold bg-brand-600 hover:bg-brand-700 text-white gap-1.5 shadow-sm"
              >
                <Save className="h-3.5 w-3.5" />
                <span>{isSaving ? 'Saving...' : 'Save Proforma Changes'}</span>
              </Button>
            )}
          </div>
        </CardHeader>

        {/* Proforma Identification Details Grid */}
        <CardContent className="p-4 sm:p-6 space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 p-4 rounded-2xl bg-slate-50/80 border border-slate-200">
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-600 uppercase tracking-wide">Institution / Branch</label>
              <Input
                disabled={isReadOnly}
                value={institutionName}
                onChange={e => setInstitutionName(e.target.value)}
                className="h-8 text-xs font-semibold bg-white"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-600 uppercase tracking-wide">Financial Year</label>
              <Input
                disabled={isReadOnly}
                value={financialYear}
                onChange={e => setFinancialYear(e.target.value)}
                className="h-8 text-xs font-semibold bg-white"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-600 uppercase tracking-wide">Budget Period</label>
              <Input
                disabled={isReadOnly}
                value={budgetPeriod}
                onChange={e => setBudgetPeriod(e.target.value)}
                className="h-8 text-xs font-semibold bg-white"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-600 uppercase tracking-wide">Department / Directive</label>
              <Input
                disabled={isReadOnly}
                value={departmentName}
                onChange={e => setDepartmentName(e.target.value)}
                className="h-8 text-xs font-semibold bg-white"
              />
            </div>
          </div>

          <section className="space-y-4" aria-label="SGPC Budget Proforma schedules">
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
              The Budget Heads schedule uses the ERP finance snapshot. These institution-specific schedules remain blank unless a matching verified ERP report is available; no substitute values are inserted. Attach bank statements and supporting reports where specified.
              <span className="ml-1 font-bold">Finance snapshot reference FY {snapshot.sourceFinancialYear}.</span>
            </div>
            {PROFORMA_SECTIONS.map(section => (
              <Card key={section.title} className="border-slate-200 shadow-none">
                <CardHeader className="py-3"><CardTitle className="text-sm">{section.title}</CardTitle><CardDescription className="text-xs">Recorded against FY {financialYear}; use the remarks/value field for the detailed breakdown shown in the proforma.</CardDescription></CardHeader>
                <CardContent className="space-y-2">
                  {section.fields.map(field => {
                    const key = field;
                    const value = proformaData[key] ?? '';
                    return <div key={key} className="grid grid-cols-1 gap-1 sm:grid-cols-[minmax(220px,1fr)_minmax(220px,2fr)] sm:items-center border-b border-slate-100 pb-2">
                      <label htmlFor={`proforma-${key}`} className="text-xs font-medium text-slate-700">{field}</label>
                      <Input id={`proforma-${key}`} disabled={isReadOnly} value={String(value)} onChange={e => setProformaData(prev => ({ ...prev, [key]: e.target.value }))} placeholder="No verified ERP value; enter or link a report" className="h-8 text-xs" />
                    </div>;
                  })}
                </CardContent>
              </Card>
            ))}
          </section>

          {/* Schedule Navigation Subtabs */}
          <Tabs value={activeSubTab} onValueChange={(val: any) => setActiveSubTab(val)} className="w-full">
            <TabsList className="bg-slate-100 p-1 rounded-2xl border border-slate-200 flex flex-wrap gap-1">
              <TabsTrigger value="schedule_a" className="rounded-xl text-xs font-bold data-[state=active]:bg-white data-[state=active]:shadow-xs">
                Schedule A: Budget Heads &amp; Allocations
              </TabsTrigger>
              <TabsTrigger value="schedule_b" className="rounded-xl text-xs font-bold data-[state=active]:bg-white data-[state=active]:shadow-xs">
                Schedule B: Salary &amp; Establishment Details
              </TabsTrigger>
              <TabsTrigger value="schedule_c" className="rounded-xl text-xs font-bold data-[state=active]:bg-white data-[state=active]:shadow-xs">
                Schedule C: Recurring vs Non-recurring
              </TabsTrigger>
              <TabsTrigger value="schedule_d" className="rounded-xl text-xs font-bold data-[state=active]:bg-white data-[state=active]:shadow-xs">
                Schedule D: Infrastructure &amp; Purchases
              </TabsTrigger>
            </TabsList>

            {/* TAB 1: SCHEDULE A - BUDGET HEADS & ALLOCATIONS */}
            <TabsContent value="schedule_a" className="space-y-4 pt-4">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div className="text-xs font-bold text-slate-700 flex items-center gap-2">
                  <span>Showing {heads.length} Budget Heads with Finance-sourced Actuals</span>
                  <Badge variant="outline" className="text-[10px] bg-emerald-50 text-emerald-800 border-emerald-300">
                    Finance Link Active
                  </Badge>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setIsActualsUnlocked(!isActualsUnlocked)}
                    className="h-7 text-[11px] font-semibold text-slate-600 hover:text-slate-900 gap-1"
                  >
                    {isActualsUnlocked ? <Unlock className="h-3 w-3 text-amber-600" /> : <Lock className="h-3 w-3 text-slate-400" />}
                    <span>{isActualsUnlocked ? 'Actuals Unlocked for Audit' : 'Actuals Protected (Finance-sourced)'}</span>
                  </Button>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 overflow-x-auto min-w-0">
                <Table className="min-w-[950px] text-xs">
                  <TableHeader className="bg-slate-100/80">
                    <TableRow>
                      <TableHead className="w-16 font-black">Code</TableHead>
                      <TableHead className="w-64 font-black">Budget Head &amp; Subhead</TableHead>
                      <TableHead className="w-28 font-black">Category</TableHead>
                      <TableHead className="w-36 text-right font-black">Previous Approved</TableHead>
                      <TableHead className="w-40 text-right font-black">
                        <span>Previous Actual</span>
                        <Badge className="ml-1 bg-indigo-100 text-indigo-800 text-[8px] font-black uppercase">Finance</Badge>
                      </TableHead>
                      <TableHead className="w-40 text-right font-black text-brand-900 bg-brand-50/50">Current Proposed *</TableHead>
                      <TableHead className="w-60 font-black">Justification &amp; Remarks</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {heads.map(h => {
                      const prevApproved = Number(h.approvedAmount || 0);
                      const prevActual = Number(h.actualOpening || (h.historicalYears && Object.values(h.historicalYears)[0]) || 0);
                      const currentProposed = Number(h.proposedAmount || 0);

                      return (
                        <TableRow key={h.headId} className="hover:bg-slate-50/70">
                          <TableCell className="font-mono text-slate-500 font-bold">{h.headCode}</TableCell>
                          <TableCell>
                            <div className="font-bold text-slate-900">{h.englishName}</div>
                            {h.punjabiName && <div className="text-[10px] text-slate-500">{h.punjabiName}</div>}
                            {h.subCategory && <div className="text-[9px] text-brand-700 font-medium mt-0.5">{h.subCategory}</div>}
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant="outline"
                              className={`text-[9px] uppercase font-bold ${
                                h.category === 'income'
                                  ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                                  : h.category === 'pl_support'
                                  ? 'border-blue-300 bg-blue-50 text-blue-800'
                                  : 'border-rose-300 bg-rose-50 text-rose-800'
                              }`}
                            >
                              {h.category}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right font-mono font-medium text-slate-600">
                            {inr(prevApproved)}
                          </TableCell>
                          <TableCell className="text-right font-mono font-bold text-indigo-700 bg-indigo-50/20">
                            {isActualsUnlocked ? (
                              <Input
                                type="number"
                                value={prevActual}
                                onChange={e => handleHeadChange(h.headId, 'actualOpening', e.target.value)}
                                className="h-7 text-xs text-right font-mono font-bold"
                              />
                            ) : (
                              <span>{inr(prevActual)}</span>
                            )}
                          </TableCell>
                          <TableCell className="text-right bg-brand-50/40">
                            <Input
                              type="number"
                              disabled={isReadOnly}
                              value={currentProposed}
                              onChange={e => handleHeadChange(h.headId, 'proposedAmount', e.target.value)}
                              className="h-7 text-xs text-right font-mono font-black border-brand-300 text-brand-950 focus:border-brand-500"
                            />
                          </TableCell>
                          <TableCell>
                            <Input
                              disabled={isReadOnly}
                              value={h.notes || ''}
                              onChange={e => handleHeadChange(h.headId, 'notes', e.target.value)}
                              placeholder="Operational rationale..."
                              className="h-7 text-xs"
                            />
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            </TabsContent>

            {/* TAB 2: SCHEDULE B - SALARY & ESTABLISHMENT DETAILS */}
            <TabsContent value="schedule_b" className="space-y-4 pt-4">
              <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 space-y-4">
                <div className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-blue-600" />
                  <h4 className="text-sm font-black text-slate-900">Establishment &amp; Staffing Expenditure Matrix</h4>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700">Teaching Staff Strength</label>
                    <Input
                      type="number"
                      disabled={isReadOnly}
                      value={teachingStaffCount}
                      onChange={e => setTeachingStaffCount(Number(e.target.value) || 0)}
                      className="h-8 text-xs font-bold bg-white"
                    />
                    <p className="text-[10px] text-slate-500">Regular &amp; contractual faculty</p>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700">Non-Teaching &amp; Admin Staff</label>
                    <Input
                      type="number"
                      disabled={isReadOnly}
                      value={nonTeachingStaffCount}
                      onChange={e => setNonTeachingStaffCount(Number(e.target.value) || 0)}
                      className="h-8 text-xs font-bold bg-white"
                    />
                    <p className="text-[10px] text-slate-500">Accounts, lab, transport, sewadars</p>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700">Proposed Annual Net Salaries</label>
                    <Input
                      type="number"
                      disabled={isReadOnly}
                      value={proposedSalaryTotal}
                      onChange={e => setProposedSalaryTotal(Number(e.target.value) || 0)}
                      className="h-8 text-xs font-bold bg-white"
                    />
                    <p className="text-[10px] text-slate-500">Prior FY actual payroll: {inr(snapshot.salaryExpenditure.totalSalarySpent)}. Proposed amount requires review.</p>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700">EPF &amp; Statutory Contributions</label>
                    <Input
                      type="number"
                      disabled={isReadOnly}
                      value={epfContribution}
                      onChange={e => setEpfContribution(Number(e.target.value) || 0)}
                      className="h-8 text-xs font-bold bg-white"
                    />
                    <p className="text-[10px] text-slate-500">12% institutional provident fund</p>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700">Gratuity &amp; Terminal Benefits Reserve</label>
                    <Input
                      type="number"
                      disabled={isReadOnly}
                      value={gratuityReserve}
                      onChange={e => setGratuityReserve(Number(e.target.value) || 0)}
                      className="h-8 text-xs font-bold bg-white"
                    />
                    <p className="text-[10px] text-slate-500">Statutory staff gratuity allocations</p>
                  </div>
                </div>
              </div>
            </TabsContent>

            {/* TAB 3: SCHEDULE C - RECURRING VS NON-RECURRING EXPENDITURE */}
            <TabsContent value="schedule_c" className="space-y-4 pt-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
                  <h4 className="text-sm font-black text-slate-900 border-b pb-2 flex items-center justify-between">
                    <span>Recurring Expenditure (ਚਾਲੂ ਖ਼ਰਚੇ)</span>
                    <Badge className="bg-emerald-600 text-white text-[10px]">Annual Routine</Badge>
                  </h4>
                  <ul className="text-xs space-y-2 text-slate-700">
                    <li className="flex justify-between"><span>Faculty &amp; Staff Salaries</span><span className="font-mono font-bold">{inr(proposedSalaryTotal)}</span></li>
                    <li className="flex justify-between"><span>Other recurring expenses</span><span className="font-mono font-bold">Enter verified amounts in the proforma fields</span></li>
                  </ul>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
                  <h4 className="text-sm font-black text-slate-900 border-b pb-2 flex items-center justify-between">
                    <span>Non-Recurring &amp; Capital (ਗ਼ੈਰ-ਚਾਲੂ ਪੂੰਜੀਗਤ)</span>
                    <Badge className="bg-purple-600 text-white text-[10px]">Capital Works</Badge>
                  </h4>
                  <ul className="text-xs space-y-2 text-slate-700">
                    <li className="flex justify-between"><span>Building Expansion &amp; Civil Works</span><span className="font-mono font-bold">{inr(civilWorksDemand)}</span></li>
                    <li className="flex justify-between"><span>Computer Lab &amp; Biometric Terminals</span><span className="font-mono font-bold">{inr(itInfrastructureDemand)}</span></li>
                    <li className="flex justify-between"><span>Rooftop Solar Power System</span><span className="font-mono font-bold">{inr(solarPlantDemand)}</span></li>
                    <li className="flex justify-between"><span>Classroom Desks &amp; Lab Equipment</span><span className="font-mono font-bold">{inr(furnitureLabDemand)}</span></li>
                  </ul>
                </div>
              </div>
            </TabsContent>

            {/* TAB 4: SCHEDULE D - INFRASTRUCTURE & CAPITAL PURCHASES */}
            <TabsContent value="schedule_d" className="space-y-4 pt-4">
              <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 space-y-4">
                <div className="flex items-center gap-2">
                  <Hammer className="h-4 w-4 text-purple-600" />
                  <h4 className="text-sm font-black text-slate-900">Capital Purchase &amp; Infrastructure Requisition</h4>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700">Civil Building &amp; Boundary Wall Repairs</label>
                    <Input
                      type="number"
                      disabled={isReadOnly}
                      value={civilWorksDemand}
                      onChange={e => setCivilWorksDemand(Number(e.target.value) || 0)}
                      className="h-8 text-xs font-bold bg-white"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700">IT Hardware &amp; Smart Classrooms</label>
                    <Input
                      type="number"
                      disabled={isReadOnly}
                      value={itInfrastructureDemand}
                      onChange={e => setItInfrastructureDemand(Number(e.target.value) || 0)}
                      className="h-8 text-xs font-bold bg-white"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700">Solar Power &amp; Energy Efficiency</label>
                    <Input
                      type="number"
                      disabled={isReadOnly}
                      value={solarPlantDemand}
                      onChange={e => setSolarPlantDemand(Number(e.target.value) || 0)}
                      className="h-8 text-xs font-bold bg-white"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700">Laboratory &amp; Library Furniture</label>
                    <Input
                      type="number"
                      disabled={isReadOnly}
                      value={furnitureLabDemand}
                      onChange={e => setFurnitureLabDemand(Number(e.target.value) || 0)}
                      className="h-8 text-xs font-bold bg-white"
                    />
                  </div>
                </div>
              </div>
            </TabsContent>
          </Tabs>

          {/* Grand Totals Summary Bar */}
          <div className="rounded-2xl border border-slate-300 bg-slate-900 text-white p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Total Proposed Budget Allocation</span>
              <div className="text-2xl font-black font-mono text-amber-400">{inr(totals.proposedSum)}</div>
              <p className="text-xs text-slate-300">
                Previous Approved: {inr(totals.prevApprovedSum)} • Variance: {totals.variance >= 0 ? '+' : ''}{inr(totals.variance)} ({totals.pctChange.toFixed(1)}%)
              </p>
            </div>

            <div className="flex items-center gap-3">
              {!isReadOnly && (
                <Button
                  onClick={handleSaveProforma}
                  disabled={isSaving}
                  className="bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-xs px-4 h-9 shadow-md"
                >
                  <Save className="h-4 w-4 mr-1.5" />
                  Save &amp; Commit Proforma
                </Button>
              )}
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

