'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { useFirestore } from '@/firebase/provider';
import { collection, deleteDoc, doc, onSnapshot, query, setDoc, where } from 'firebase/firestore';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { useNextgenCapabilities } from '@/hooks/use-nextgen-capabilities';
import { CapabilityOffCard } from '@/components/nextgen/capability-off-card';
import { AlertTriangle, FlaskConical, Save, Trash2, Wand2 } from 'lucide-react';
import type { BudgetDocument } from '@/types/budget-builder';
import { sumSalaryExpenseBudget } from '@/lib/budget-analytics';
import {
  simulateInstitution,
  type SimulationBaseline,
  type SimulationProjection,
  type SimulationScenario,
} from '@/lib/nextgen/simulation-engine';

interface SavedScenario {
  id: string;
  name: string;
  branchId: string;
  baseline: SimulationBaseline;
  scenario: SimulationScenario;
  fingerprint: string;
  createdAt?: string;
}

const BASELINE_FIELDS: { key: keyof SimulationBaseline; label: string }[] = [
  { key: 'salaryMonthly', label: 'Salary cost / month' },
  { key: 'feeMonthly', label: 'Fee income / month' },
  { key: 'otherIncomeMonthly', label: 'Other income / month' },
  { key: 'otherExpenseMonthly', label: 'Other expense / month' },
  { key: 'students', label: 'Students' },
  { key: 'staff', label: 'Staff' },
];

const SCENARIO_FIELDS: { key: keyof SimulationScenario; label: string }[] = [
  { key: 'salaryChangePct', label: 'Salary change (%)' },
  { key: 'feeChangePct', label: 'Fee change (%)' },
  { key: 'otherIncomeChangePct', label: 'Other income change (%)' },
  { key: 'otherExpenseChangePct', label: 'Other expense change (%)' },
  { key: 'staffChange', label: 'Staff added (+) or removed (-)' },
  { key: 'studentChange', label: 'Students added (+) or removed (-)' },
  { key: 'oneTimeCost', label: 'One-time cost' },
  { key: 'oneTimeMonth', label: 'One-time cost month' },
  { key: 'months', label: 'Months to project (1–36)' },
];

const BASELINE_DEFAULTS: Record<keyof SimulationBaseline, string> = {
  salaryMonthly: '',
  feeMonthly: '',
  otherIncomeMonthly: '',
  otherExpenseMonthly: '',
  students: '',
  staff: '',
};

const SCENARIO_DEFAULTS: Record<keyof SimulationScenario, string> = {
  salaryChangePct: '0',
  staffChange: '0',
  feeChangePct: '0',
  studentChange: '0',
  otherIncomeChangePct: '0',
  otherExpenseChangePct: '0',
  months: '12',
  oneTimeCost: '0',
  oneTimeMonth: '1',
};

function toNumber(text: string): number {
  if (text.trim() === '') return NaN;
  return Number(text.trim());
}

function readErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error || '');
}

function formatRupees(value: number): string {
  return `₹${Math.round(value).toLocaleString('en-IN')}`;
}

function parseBaseline(values: Record<keyof SimulationBaseline, string>): Partial<SimulationBaseline> {
  return {
    salaryMonthly: toNumber(values.salaryMonthly),
    feeMonthly: toNumber(values.feeMonthly),
    otherIncomeMonthly: toNumber(values.otherIncomeMonthly),
    otherExpenseMonthly: toNumber(values.otherExpenseMonthly),
    students: toNumber(values.students),
    staff: toNumber(values.staff),
  };
}

function parseScenario(values: Record<keyof SimulationScenario, string>): Partial<SimulationScenario> {
  return {
    salaryChangePct: toNumber(values.salaryChangePct),
    staffChange: toNumber(values.staffChange),
    feeChangePct: toNumber(values.feeChangePct),
    studentChange: toNumber(values.studentChange),
    otherIncomeChangePct: toNumber(values.otherIncomeChangePct),
    otherExpenseChangePct: toNumber(values.otherExpenseChangePct),
    months: toNumber(values.months),
    oneTimeCost: toNumber(values.oneTimeCost),
    oneTimeMonth: toNumber(values.oneTimeMonth),
  };
}

export function SimulationLab({ budget }: { budget?: BudgetDocument | null }) {
  const { currentUser, currentUserProfile, currentBranchId } = useData();
  const db = useFirestore();
  const { toast } = useToast();
  const { flags, loading: capabilityLoading, error: capabilityError } = useNextgenCapabilities();

  const branchId = String(
    currentBranchId || currentUserProfile?.branchId || currentUser?.uid || 'central'
  );

  const [baselineValues, setBaselineValues] = React.useState({ ...BASELINE_DEFAULTS });
  const [scenarioValues, setScenarioValues] = React.useState({ ...SCENARIO_DEFAULTS });
  const [scenarioName, setScenarioName] = React.useState('');
  const [savedScenarios, setSavedScenarios] = React.useState<SavedScenario[]>([]);
  const [loadingSaved, setLoadingSaved] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [busyId, setBusyId] = React.useState<string | null>(null);

  const baseline = React.useMemo(() => parseBaseline(baselineValues), [baselineValues]);
  const scenario = React.useMemo(() => parseScenario(scenarioValues), [scenarioValues]);
  const projection: SimulationProjection = React.useMemo(
    () => simulateInstitution(baseline, scenario),
    [baseline, scenario]
  );

  React.useEffect(() => {
    if (!db) return;
    setLoadingSaved(true);
    const unsubscribe = onSnapshot(
      query(collection(db, 'simulation_scenarios'), where('branchId', '==', branchId)),
      (snapshot) => {
        const rows = snapshot.docs.map((item) => {
          const data = item.data() as Omit<SavedScenario, 'id'>;
          return { ...data, id: item.id } as SavedScenario;
        });
        rows.sort((left, right) => String(right.createdAt || '').localeCompare(String(left.createdAt || '')));
        setSavedScenarios(rows);
        setLoadingSaved(false);
      },
      () => {
        setSavedScenarios([]);
        setLoadingSaved(false);
      }
    );
    return () => unsubscribe();
  }, [db, branchId]);

  const fillSalaryFromBudget = () => {
    const annualSalary = sumSalaryExpenseBudget(budget);
    if (!Number.isFinite(annualSalary) || annualSalary <= 0) {
      toast({
        variant: 'destructive',
        title: 'No salary estimate',
        description: 'The active budget has no salary expense amount. Enter the monthly cost yourself.',
      });
      return;
    }
    setBaselineValues((current) => ({
      ...current,
      salaryMonthly: String(Math.round(annualSalary / 12)),
    }));
    toast({
      title: 'Salary estimate loaded',
      description: `Annual salary expense ${formatRupees(annualSalary)} divided by 12 months.`,
    });
  };

  const resetAll = () => {
    setBaselineValues({ ...BASELINE_DEFAULTS });
    setScenarioValues({ ...SCENARIO_DEFAULTS });
    setScenarioName('');
  };

  const saveScenario = async () => {
    if (!db || !currentUser) {
      toast({ variant: 'destructive', title: 'Sign in required', description: 'Please sign in again.' });
      return;
    }
    if (projection.status !== 'ok') {
      toast({
        variant: 'destructive',
        title: 'Projection unavailable',
        description: 'Complete the baseline and levers before saving.',
      });
      return;
    }
    if (!scenarioName.trim()) {
      toast({ variant: 'destructive', title: 'Name required', description: 'Give the scenario a name.' });
      return;
    }

    setSaving(true);
    try {
      const id = `sim_${branchId}_${Date.now()}`;
      await setDoc(doc(db, 'simulation_scenarios', id), {
        branchId,
        name: scenarioName.trim(),
        baseline,
        scenario,
        fingerprint: projection.fingerprint,
        createdAt: new Date().toISOString(),
        createdBy: currentUser.uid,
      });
      toast({ title: 'Scenario saved', description: 'This is a saved projection only. No voucher was posted.' });
      setScenarioName('');
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Save failed',
        description: readErrorMessage(error) || 'The scenario could not be saved.',
      });
    } finally {
      setSaving(false);
    }
  };

  const loadScenario = (saved: SavedScenario) => {
    const nextBaseline = { ...BASELINE_DEFAULTS };
    (Object.keys(BASELINE_DEFAULTS) as Array<keyof SimulationBaseline>).forEach((key) => {
      const value = saved.baseline?.[key];
      nextBaseline[key] = Number.isFinite(Number(value)) ? String(Number(value)) : '';
    });
    const nextScenario = { ...SCENARIO_DEFAULTS };
    (Object.keys(SCENARIO_DEFAULTS) as Array<keyof SimulationScenario>).forEach((key) => {
      const value = saved.scenario?.[key];
      nextScenario[key] = Number.isFinite(Number(value)) ? String(Number(value)) : '';
    });
    setBaselineValues(nextBaseline);
    setScenarioValues(nextScenario);
    setScenarioName(saved.name);
  };

  const removeScenario = async (saved: SavedScenario) => {
    if (!db) return;
    if (!window.confirm(`Delete the saved scenario "${saved.name}"?`)) return;
    setBusyId(saved.id);
    try {
      await deleteDoc(doc(db, 'simulation_scenarios', saved.id));
      toast({ title: 'Scenario deleted', description: `"${saved.name}" was removed.` });
    } catch (error) {
      toast({ variant: 'destructive', title: 'Delete failed', description: readErrorMessage(error) || 'Try again.' });
    } finally {
      setBusyId(null);
    }
  };

  if (capabilityLoading || flags.sim !== true) {
    return (
      <CapabilityOffCard
        title="Institutional Simulation Lab"
        capabilityId="sim"
        loading={capabilityLoading}
        error={capabilityError}
      />
    );
  }

  const hasBaseline = BASELINE_FIELDS.some((field) => baselineValues[field.key].trim() !== '');

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-indigo-200 bg-gradient-to-r from-indigo-50 to-blue-50 p-4">
        <div>
          <div className="flex items-center gap-2 text-sm font-extrabold text-indigo-950">
            <FlaskConical className="h-4 w-4" /> Institutional Simulation Lab
          </div>
          <p className="mt-0.5 text-xs text-indigo-900/80">
            Test salary, fee and enrolment changes. The lab never posts a voucher and never changes a salary record.
          </p>
        </div>
        <Badge variant="outline" className="border-amber-300 bg-amber-50 text-[10px] font-bold text-amber-900">
          Phase 3 · sim off by default
        </Badge>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-4">
          <Card className="border border-slate-200 shadow-sm">
            <CardHeader className="pb-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-sm font-bold">1. Baseline snapshot</CardTitle>
                  <CardDescription className="text-xs">
                    Enter the current monthly figures. A blank value stays unavailable; it is never treated as zero.
                  </CardDescription>
                </div>
                <Button type="button" size="sm" variant="outline" className="h-7 text-[11px]" onClick={fillSalaryFromBudget}>
                  <Wand2 className="mr-1 h-3.5 w-3.5" /> Salary from budget
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {BASELINE_FIELDS.map((field) => (
                  <div key={field.key} className="space-y-1">
                    <Label className="text-xs font-bold">{field.label}</Label>
                    <Input
                      type="number"
                      min={0}
                      value={baselineValues[field.key]}
                      onChange={(event) =>
                        setBaselineValues((current) => ({ ...current, [field.key]: event.target.value }))
                      }
                      placeholder="Unavailable"
                      className="h-9 text-xs"
                    />
                  </div>
                ))}
              </div>
              {!hasBaseline && (
                <p className="mt-2 text-[11px] text-amber-800">
                  The baseline is empty. The projection stays unavailable until you enter the figures.
                </p>
              )}
            </CardContent>
          </Card>

          <Card className="border border-slate-200 shadow-sm">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-bold">2. Scenario levers</CardTitle>
              <CardDescription className="text-xs">
                Changes apply to every projected month. One-time cost applies to one month only.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {SCENARIO_FIELDS.map((field) => (
                  <div key={field.key} className="space-y-1">
                    <Label className="text-xs font-bold">{field.label}</Label>
                    <Input
                      type="number"
                      value={scenarioValues[field.key]}
                      onChange={(event) =>
                        setScenarioValues((current) => ({ ...current, [field.key]: event.target.value }))
                      }
                      className="h-9 text-xs"
                    />
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card className="border border-slate-200 shadow-sm">
            <CardHeader className="pb-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="text-sm font-bold">3. Projection</CardTitle>
                {projection.status === 'ok' && (
                  <span className="font-mono text-[10px] text-slate-500">run {projection.fingerprint}</span>
                )}
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              {projection.status === 'invalid' ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-[11px] text-amber-900">
                  <div className="mb-1 flex items-center gap-1.5 font-bold">
                    <AlertTriangle className="h-3.5 w-3.5" /> Projection unavailable
                  </div>
                  <ul className="space-y-0.5">
                    {projection.errors.slice(0, 6).map((error) => (
                      <li key={error}>• {error}</li>
                    ))}
                  </ul>
                  {projection.errors.length > 6 && (
                    <div className="mt-1">And {projection.errors.length - 6} more.</div>
                  )}
                </div>
              ) : (
                <>
                  <div className="grid gap-2 sm:grid-cols-4">
                    <div className="rounded-xl border bg-slate-50 p-2">
                      <div className="text-[10px] font-bold uppercase text-slate-500">Baseline net</div>
                      <div className="text-sm font-extrabold text-slate-900">
                        {projection.baselineAnnualNet === null ? 'Unavailable' : formatRupees(projection.baselineAnnualNet)}
                      </div>
                    </div>
                    <div className="rounded-xl border bg-slate-50 p-2">
                      <div className="text-[10px] font-bold uppercase text-slate-500">Scenario net</div>
                      <div className="text-sm font-extrabold text-slate-900">
                        {projection.totals ? formatRupees(projection.totals.net) : 'Unavailable'}
                      </div>
                    </div>
                    <div className="rounded-xl border bg-slate-50 p-2">
                      <div className="text-[10px] font-bold uppercase text-slate-500">Change</div>
                      <div
                        className={`text-sm font-extrabold ${
                          (projection.annualNetDelta || 0) < 0 ? 'text-rose-700' : 'text-emerald-700'
                        }`}
                      >
                        {projection.annualNetDelta === null
                          ? 'Unavailable'
                          : `${projection.annualNetDelta >= 0 ? '+' : ''}${formatRupees(projection.annualNetDelta)}`}
                      </div>
                    </div>
                    <div className="rounded-xl border bg-slate-50 p-2">
                      <div className="text-[10px] font-bold uppercase text-slate-500">Break-even</div>
                      <div className="text-sm font-extrabold text-slate-900">
                        {projection.breakEvenMonth ? `Month ${projection.breakEvenMonth}` : 'Not reached'}
                      </div>
                    </div>
                  </div>

                  {projection.warnings.length > 0 && (
                    <ul className="space-y-1 rounded-xl border border-amber-200 bg-amber-50 p-2 text-[11px] text-amber-900">
                      {projection.warnings.map((warning) => (
                        <li key={warning} className="flex items-start gap-1">
                          <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" /> {warning}
                        </li>
                      ))}
                    </ul>
                  )}

                  <div className="max-h-[340px] overflow-auto rounded-xl border">
                    <table className="w-full text-[11px]">
                      <thead className="sticky top-0 bg-slate-100 text-slate-700">
                        <tr>
                          <th className="p-1.5 text-left font-bold">Month</th>
                          <th className="p-1.5 text-right font-bold">Salary</th>
                          <th className="p-1.5 text-right font-bold">Fee</th>
                          <th className="p-1.5 text-right font-bold">Other income</th>
                          <th className="p-1.5 text-right font-bold">Other expense</th>
                          <th className="p-1.5 text-right font-bold">One-time</th>
                          <th className="p-1.5 text-right font-bold">Net</th>
                          <th className="p-1.5 text-right font-bold">Cumulative</th>
                        </tr>
                      </thead>
                      <tbody>
                        {projection.rows.map((row) => (
                          <tr key={row.month} className="border-t">
                            <td className="p-1.5 font-semibold">{row.month}</td>
                            <td className="p-1.5 text-right">{formatRupees(row.salaryCost)}</td>
                            <td className="p-1.5 text-right">{formatRupees(row.feeIncome)}</td>
                            <td className="p-1.5 text-right">{formatRupees(row.otherIncome)}</td>
                            <td className="p-1.5 text-right">{formatRupees(row.otherExpense)}</td>
                            <td className="p-1.5 text-right">{row.oneTimeCost ? formatRupees(row.oneTimeCost) : '—'}</td>
                            <td className={`p-1.5 text-right font-bold ${row.net < 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
                              {formatRupees(row.net)}
                            </td>
                            <td className={`p-1.5 text-right ${row.cumulative < 0 ? 'text-rose-700' : 'text-slate-700'}`}>
                              {formatRupees(row.cumulative)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    Estimate only. No voucher, salary draft or budget revision is created by this lab.
                  </p>
                </>
              )}
            </CardContent>
          </Card>
        </div>

        <Card className="h-fit border border-slate-200 shadow-sm">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-bold">Save this scenario</CardTitle>
            <CardDescription className="text-xs">
              Saved scenarios keep their baseline and levers. They do not touch the budget.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-1">
              <Label className="text-xs font-bold">Scenario name</Label>
              <Input
                value={scenarioName}
                onChange={(event) => setScenarioName(event.target.value)}
                placeholder="For example: 10% salary rise, +80 students"
                className="h-9 text-xs"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                disabled={saving || projection.status !== 'ok'}
                onClick={() => void saveScenario()}
              >
                <Save className="mr-1.5 h-3.5 w-3.5" /> Save scenario
              </Button>
              <Button type="button" size="sm" variant="ghost" onClick={resetAll}>
                Clear
              </Button>
            </div>

            <div className="border-t pt-2">
              <div className="mb-1 text-xs font-bold text-slate-800">Saved scenarios</div>
              {loadingSaved ? (
                <p className="py-3 text-center text-[11px] text-muted-foreground">Loading…</p>
              ) : savedScenarios.length === 0 ? (
                <p className="py-3 text-center text-[11px] text-muted-foreground">
                  No saved scenario yet.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {savedScenarios.map((saved) => (
                    <div key={saved.id} className="rounded-lg border bg-white p-2">
                      <div className="text-[11px] font-bold text-slate-900">{saved.name}</div>
                      <div className="text-[10px] text-muted-foreground">
                        {saved.scenario?.months || 0} months · run {saved.fingerprint || 'unavailable'}
                      </div>
                      <div className="mt-1 flex gap-1">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-6 text-[10px]"
                          onClick={() => loadScenario(saved)}
                        >
                          Load
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="h-6 text-[10px] text-rose-700"
                          disabled={busyId === saved.id}
                          onClick={() => void removeScenario(saved)}
                        >
                          <Trash2 className="h-3 w-3" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
