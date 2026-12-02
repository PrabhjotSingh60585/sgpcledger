import type { useData } from '@/context/data-context';
import { resolveBranchKeys } from '@/lib/branch-alias-resolver';
import { isCountableReceipt, resolveStudentFeePosition } from '@/lib/fee-calculation';
import type { GatewayCommand } from '@/lib/desktop-command-registry';
import { getBranchDashboardSlidePath, type BranchDashboardSlide } from './branch-dashboard-data';
import { resolvePortalIdSafe } from '@/lib/portal-registry';

export type ChartRow = { name: string; [key: string]: string | number };
export type DashboardChart = {
  id: string; title: string; kind: 'line' | 'bars' | 'pie' | 'donut' | 'area' | 'stacked' | 'heat';
  series: string[]; rows: ChartRow[]; unit: string; path: string;
};
type Metric = { label: string; value: number | null; path: string; detail: string; money?: boolean };
type Data = ReturnType<typeof useData>;

function group<T>(rows: T[], key: (row: T) => string, value: (row: T) => number, series: string): ChartRow[] {
  const totals = new Map<string, number>();
  for (const row of rows) {
    const name = key(row);
    const amount = value(row);
    if (name && Number.isFinite(amount)) totals.set(name, (totals.get(name) ?? 0) + amount);
  }
  return Array.from(totals, ([name, amount]) => ({ name, [series]: amount })).sort((a, b) => a.name.localeCompare(b.name));
}

export function getInstitutionalMetrics(data: Data, commands: GatewayCommand[], branch: string, start: string, end: string, fiscalYear: string) {
  const metrics: Metric[] = [];
  const charts: DashboardChart[] = [];
  const routes = new Map(commands.map(command => [command.code, command.path]));
  const access = (code: string, slide?: BranchDashboardSlide) => {
    if (slide && data.branchRecordStatuses[slide] !== 'ready') return;
    if (slide && resolvePortalIdSafe(data.currentUserRole, data.currentUserProfile?.role) === 'branch' && !getBranchDashboardSlidePath(data, slide)) return;
    return routes.get(code);
  };
  const keys = resolveBranchKeys(branch, { branches: data.branches });
  const scoped = <T extends { branchId?: string; userId?: string }>(rows: T[], nested = false) =>
    rows.filter(row => keys.has(String(row.branchId || (nested && row.userId) || '').toLowerCase()));
  const within = (date: string | undefined) => Boolean(date && date.slice(0, 10) >= start && date.slice(0, 10) <= end);
  const fiscalStart = Number(fiscalYear.slice(0, 4));
  const students = scoped(data.students);
  const activeStudents = students.filter(row => row.status === 'Active');
  const classes = scoped(data.classFees);
  const classNames = new Map(classes.map(row => [row.id, row.name]));
  const studentRoute = access('ST');
  if (studentRoute) {
    metrics.push({ label: 'Total Students', value: activeStudents.length, path: studentRoute, detail: 'Current active register' });
    charts.push({ id: 'strength', title: 'Class-wise student strength', kind: 'bars', unit: 'Students', path: studentRoute, series: ['Students'],
      rows: group(activeStudents, row => row.className || classNames.get(row.classId) || row.classId || 'Unassigned', () => 1, 'Students') });
    charts.push({ id: 'admissions', title: 'Admissions by month', kind: 'line', unit: 'Students', path: studentRoute, series: ['Admissions'],
      rows: group(students.filter(row => within(row.admissionDate)), row => row.admissionDate.slice(0, 7), () => 1, 'Admissions') });
  }
  const staffRoute = access('SF');
  if (staffRoute) {
    const activeEmployees = data.isEmployeesLoading ? [] : scoped(data.employees).filter(row => row.status === 'Active');
    metrics.push({ label: 'Total Staff', value: data.isEmployeesLoading ? null : activeEmployees.length, path: staffRoute, detail: 'Current active register' });
    if (!data.isEmployeesLoading && activeEmployees.length > 0) {
      charts.push({
        id: 'staff-dept',
        title: 'Staff distribution by department',
        kind: 'pie',
        unit: 'Staff',
        path: staffRoute,
        series: ['Staff'],
        rows: group(activeEmployees, row => (row as any).department || row.designation || 'General', () => 1, 'Staff'),
      });
    }
  }
  if (studentRoute && activeStudents.length > 0) {
    charts.push({
      id: 'student-gender',
      title: 'Student composition by gender',
      kind: 'donut',
      unit: 'Students',
      path: studentRoute,
      series: ['Students'],
      rows: group(activeStudents, row => (row as any).gender || 'Unspecified', () => 1, 'Students'),
    });
  }

  const feeRoute = access('FC', 'studentReceipts');
  if (feeRoute) {
    const receipts = scoped(data.studentReceipts).filter(row => isCountableReceipt(row) && !['Pending', 'Reversed'].includes(row.status ?? '') && row.onlinePaymentStatus !== 'pending_verification');
    const dateOf = (row: typeof receipts[number]) => row.receiptDate || row.transactionDate || row.receivedOn;
    const periodReceipts = receipts.filter(row => within(dateOf(row)));
    metrics.push({ label: 'Fee Realised', value: periodReceipts.reduce((sum, row) => sum + Number(row.amountPaid ?? row.amount), 0), path: feeRoute, detail: `${periodReceipts.length} verified receipts in period`, money: true });
    if (periodReceipts.length > 0) {
      charts.push({
        id: 'fee-mode',
        title: 'Fee collection by payment mode',
        kind: 'donut',
        unit: 'INR',
        path: feeRoute,
        series: ['Amount'],
        rows: group(periodReceipts, row => (row as any).paymentMode || (row as any).mode || 'Cash / Counter', row => Number(row.amountPaid ?? row.amount), 'Amount'),
      });
    }
    const dues = commands.find(command => command.path === '/dashboard/fee-management?tab=dues')?.path;
    if (dues && studentRoute && Number.isFinite(fiscalStart)) {
      const byStudent = new Map<string, typeof receipts>();
      for (const row of receipts) {
        const date = dateOf(row)?.slice(0, 10);
        if (!date || date < fiscalStart + '-04-01' || date > (fiscalStart + 1) + '-03-31' || date > end) continue;
        const list = byStudent.get(row.studentId);
        if (list) list.push(row); else byStudent.set(row.studentId, [row]);
      }
      const structures = scoped(data.feeStructures);
      const discounts = scoped(data.feeDiscounts);
      let outstanding = 0;
      const positions = { Paid: 0, Partial: 0, Pending: 0 };
      for (const student of activeStudents) {
        if (student.academicYear && student.academicYear.slice(0, 4) !== String(fiscalStart)) continue;
        const position = resolveStudentFeePosition({ student, studentReceipts: byStudent.get(student.id) ?? [], classFees: classes, feeStructures: structures, feeDiscounts: discounts, monthsElapsed: 12 });
        outstanding += position.outstanding;
        if (position.demand > 0) positions[position.outstanding <= 0 ? 'Paid' : position.paid > 0 ? 'Partial' : 'Pending']++;
      }
      metrics.push({ label: 'Outstanding Fees', value: outstanding, path: dues, detail: 'Annual demand less payments through period end', money: true });
      charts.push({ id: 'fees', title: 'Fee collection by student', kind: 'donut', unit: 'Students', path: dues, series: ['Students'], rows: Object.entries(positions).filter(([,n]) => n > 0).map(([name, Students]) => ({ name, Students })) });
    }
  }

  const bank = access('BK');
  const accounts = bank ? scoped(data.bankDetails, true) : [];
  if (bank) {
    const balances = accounts.map(row => row.bankReportedAvailableBalance ?? row.statementEndingBalance);
    metrics.push({ label: 'Bank Balance', value: balances.length && balances.every(value => typeof value === 'number' && Number.isFinite(value)) ? balances.reduce<number>((total, amount) => total + Number(amount), 0) : null, path: bank, detail: 'Latest reported or statement balances', money: true });
  }
  const expensesRoute = access('BM', 'expenses');
  const expenses = expensesRoute ? scoped(data.expenses, true).filter(row => within(row.date) && row.status === 'Approved') : [];
  const byHead = group(expenses, row => row.budgetHeadName || row.category || 'Unassigned', row => row.amount, 'Expenditure');
  if (expensesRoute) {
    metrics.push({ label: 'Total Expenses', value: expenses.reduce((total, row) => total + row.amount, 0), path: expensesRoute, detail: 'Approved expenditure in period', money: true });
    charts.push({ id: 'spending', title: 'Expenditure by budget head', kind: 'pie', unit: 'INR', path: expensesRoute, rows: byHead, series: ['Expenditure'] });
  }
  const budget = access('BP', 'fiscalBudgets');
  if (budget && Number.isFinite(fiscalStart)) {
    const allocations = scoped(data.fiscalBudgets).filter(row => row.status === 'Approved' && row.fiscalYear.slice(0, 4) === String(fiscalStart));
    const value = (row: typeof allocations[number]) => row.revisedAmount ?? row.allocatedAmount;
    metrics.push({ label: 'Approved Budget', value: allocations.reduce((sum, row) => sum + value(row), 0), path: budget, detail: 'Approved allocations for financial year', money: true });
    if (expensesRoute) {
      const heads = new Map<string, ChartRow>();
      for (const row of allocations) {
        const key = row.budgetHeadId || row.budgetHeadName;
        const head = heads.get(key) ?? { name: row.budgetHeadName || key, Approved: 0, Spent: 0 };
        head.Approved = Number(head.Approved) + value(row);
        heads.set(key, head);
      }
      for (const row of expenses) {
        const key = row.budgetHeadId || row.budgetHeadName || 'Unassigned';
        const head = heads.get(key) ?? { name: row.budgetHeadName || key, Approved: 0, Spent: 0 };
        head.Spent = Number(head.Spent) + row.amount;
        heads.set(key, head);
      }
      charts.push({ id: 'budget', title: 'Approved budget and expenditure', unit: 'INR', kind: 'bars', path: budget, rows: [...heads.values()], series: ['Approved', 'Spent'] });
    }
  }
  const approvals = access('APR');
  if (approvals) metrics.push({ label: 'Pending Approvals', value: scoped(data.approvalRequests).filter(row => row.status === 'Pending').length, path: approvals, detail: 'Currently awaiting a decision' });
  const attendance = access('AM');
  if (attendance) {
    const records = data.biometricData && keys.has(data.biometricData.branchId.toLowerCase()) ? data.biometricData.data.filter(row => within(row.date)) : [];
    const total = records.filter(row => ['P','A','HD','OD','CL','ML','LWP'].includes(row.status ?? ''));
    const present = total.filter(row => ['P','OD'].includes(row.status ?? '')).length + total.filter(row => row.status === 'HD').length / 2;
    metrics.push({ label: 'Staff Attendance', value: total.length ? Math.round(1000 * present / total.length) / 10 : null, path: attendance, detail: '% of recorded workdays present' });
    charts.push({ id: 'attendance', title: 'Staff attendance by day', unit: 'Present days', kind: 'heat', path: attendance, series: ['Present'], rows: group(total, row => row.date.slice(0,10), row => row.status === 'HD' ? 0.5 : ['P','OD'].includes(row.status ?? '') ? 1 : 0, 'Present') });
  }
  const salary = access('SC', 'salaries');
  if (salary) {
    const rows = scoped(data.salaries).filter(row => {
      const month = String(row.year) + '-' + String(row.month).padStart(2,'0');
      return month >= start.slice(0,7) && month <= end.slice(0,7);
    });
    const totalNetSalary = rows.reduce((sum, row) => sum + Number(row.netPayable ?? row.netSalary ?? 0), 0);
    metrics.push({ label: 'Payroll Outflow', value: totalNetSalary, path: salary, detail: `${rows.length} salary records in period`, money: true });
    charts.push({ id: 'salary', title: 'Salary approval and disbursement', kind: 'bars', unit: 'INR', path: salary, series: ['Net salary'],
      rows: group(rows, row => row.isDisbursed ? 'Disbursed' : (row.status || 'Draft'), row => row.netPayable ?? row.netSalary, 'Net salary') });
    charts.push({ id: 'salary-pie', title: 'Payroll share by status', kind: 'pie', unit: 'INR', path: salary, series: ['Net salary'],
      rows: group(rows, row => row.isDisbursed ? 'Disbursed' : (row.status || 'Draft'), row => row.netPayable ?? row.netSalary, 'Net salary') });
  }
  const billsRoute = access('PM') || access('BM');
  if (billsRoute && Array.isArray((data as any).bills)) {
    const periodBills = scoped((data as any).bills, true).filter((row: any) => within(row.billDate || row.date || row.createdAt));
    const totalBills = periodBills.reduce((sum: number, row: any) => sum + Number(row.amount || row.totalAmount || 0), 0);
    metrics.push({ label: 'Bills & Purchases', value: totalBills, path: billsRoute, detail: `${periodBills.length} bills in period`, money: true });
    if (periodBills.length > 0) {
      charts.push({
        id: 'bills-pie',
        title: 'Purchase bills by status',
        kind: 'donut',
        unit: 'INR',
        path: billsRoute,
        series: ['Amount'],
        rows: group(periodBills, (row: any) => row.status || 'Submitted', (row: any) => Number(row.amount || row.totalAmount || 0), 'Amount'),
      });
    }
  }
  const transport = access('TF');
  if (transport) {
    const vehicles = new Map(scoped(data.vehicles).map(row => [row.id, row.registrationNumber]));
    charts.push({ id: 'fuel', title: 'Fuel expenditure by vehicle', kind: 'bars', unit: 'INR', path: transport, series: ['Fuel cost'],
      rows: group(scoped(data.fuelLogs).filter(row => within(row.date)), row => vehicles.get(row.vehicleId) || row.vehicleId, row => row.totalCost, 'Fuel cost') });
  }
  const cash = access('DB');
  if (cash) {
    const entries = scoped(data.cashBookEntries);
    const months = new Map<string, ChartRow>();
    for (const row of entries.filter(row => within(row.entryDate))) {
      const name = row.entryDate.slice(0, 7);
      const month = months.get(name) ?? { name, Receipts: 0, Payments: 0 };
      const field = row.entryType === 'Receipt' ? 'Receipts' : 'Payments';
      month[field] = Number(month[field]) + row.amount;
      months.set(name, month);
    }
    const rows = [...months.values()].sort((a,b) => a.name.localeCompare(b.name));
    const totalReceipts = rows.reduce((s, r) => s + Number(r.Receipts || 0), 0);
    const totalPayments = rows.reduce((s, r) => s + Number(r.Payments || 0), 0);
    metrics.push({ label: 'Cashbook Receipts', value: totalReceipts, path: cash, detail: 'Total receipts in selected period', money: true });
    charts.push({ id: 'financial', title: 'Monthly receipts and payments', unit: 'INR', kind: 'line', path: cash, rows, series: ['Receipts', 'Payments'] },
      { id: 'cash', title: 'Net cash flow', unit: 'INR', kind: 'area', path: cash, rows: rows.map(row => ({ name: row.name, Net: Number(row.Receipts) - Number(row.Payments) })), series: ['Net'] });
    if (totalReceipts > 0 || totalPayments > 0) {
      charts.push({
        id: 'receipts-vs-payments',
        title: 'Receipts vs Payments share',
        unit: 'INR',
        kind: 'pie',
        path: cash,
        series: ['Amount'],
        rows: [
          ...(totalReceipts > 0 ? [{ name: 'Receipts', Amount: totalReceipts }] : []),
          ...(totalPayments > 0 ? [{ name: 'Payments', Amount: totalPayments }] : []),
        ],
      });
    }
    if (Number.isFinite(fiscalStart)) {
      const totals = group(entries.filter(row => row.entryDate >= (fiscalStart - 1) + '-04-01' && row.entryDate <= (fiscalStart + 1) + '-03-31'), row => row.entryDate < fiscalStart + '-04-01' ? 'Previous year' : 'Selected year', row => row.entryType === 'Receipt' ? row.amount : -row.amount, 'Net');
      charts.push({ id: 'comparison', title: 'Net cash flow by financial year', unit: 'INR', kind: 'bars', path: cash, rows: totals, series: ['Net'] });
    }
  }
  return { metrics, charts, lastBankSync: accounts.map(row => row.lastSuccessfulSync).filter((date): date is string => Boolean(date && Number.isFinite(Date.parse(date)))).sort().at(-1) };
}
