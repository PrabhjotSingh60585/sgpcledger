'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowUpRight, Building2, CalendarRange, ChartNoAxesColumn, CircleAlert, ClipboardCheck, HandCoins, Headphones, Loader2, Package, PieChart as PieIcon, ReceiptText, Sparkles, Wallet } from 'lucide-react';
import { parseISO } from 'date-fns';
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ReferenceLine, Tooltip, XAxis, YAxis } from 'recharts';
import { Button } from '@/components/ui/button';
import { ChartContainer } from '@/components/ui/chart';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useData } from '@/context/data-context';
import { useLanguage } from '@/context/language-context';
import { getBranchDisplayName } from '@/lib/branch-display';
import { getBranchDashboardData, getBranchDashboardJournal, getBranchDashboardSlidePath, type BranchDashboardAccess, type BranchDashboardPeriod, type BranchDashboardSlide, type PurchaseStage } from './branch-dashboard-data';

const metrics = {
  advances: { icon: HandCoins, color: '#167b70', title: ['Advances', 'ਪੇਸ਼ਗੀਆਂ'], unit: ['advance records', 'ਪੇਸ਼ਗੀ ਰਿਕਾਰਡ'] },
  expenses: { icon: ReceiptText, color: '#ab5c31', title: ['Direct expenses', 'ਸਿੱਧੇ ਖ਼ਰਚੇ'], unit: ['expense records', 'ਖ਼ਰਚੇ ਦੇ ਰਿਕਾਰਡ'] },
  purchaseOrders: { icon: ClipboardCheck, color: '#487ab3', title: ['Purchase orders', 'ਖ਼ਰੀਦ ਆਰਡਰ'], unit: ['orders raised', 'ਬਣਾਏ ਆਰਡਰ'] },
  salaries: { icon: Wallet, color: '#7861a7', title: ['Payroll', 'ਤਨਖ਼ਾਹ'], unit: ['salary records by pay month', 'ਤਨਖ਼ਾਹ ਮਹੀਨੇ ਦੇ ਰਿਕਾਰਡ'] },
  studentReceipts: { icon: ReceiptText, color: '#a54f77', title: ['Fee management', 'ਫ਼ੀਸ ਪ੍ਰਬੰਧਨ'], unit: ['fee receipts, all statuses', 'ਸਾਰੀਆਂ ਸਥਿਤੀਆਂ ਦੀਆਂ ਫ਼ੀਸ ਰਸੀਦਾਂ'] },
  stockLedgerEntries: { icon: Package, color: '#687847', title: ['Inventory', 'ਭੰਡਾਰ'], unit: ['stock movement entries', 'ਸਟਾਕ ਆਉਣ-ਜਾਣ ਦੇ ਇੰਦਰਾਜ਼'] },
  fiscalBudgets: { icon: PieIcon, color: '#6c69a0', title: ['Budget management', 'ਬਜਟ ਪ੍ਰਬੰਧਨ'], unit: ['allocations for overlapping fiscal years', 'ਮਿਆਦ ਵਿੱਚ ਆਉਂਦੇ ਵਿੱਤੀ ਸਾਲਾਂ ਦੀਆਂ ਵੰਡਾਂ'] },
} satisfies Record<BranchDashboardSlide, { icon: typeof Wallet; color: string; title: [string, string]; unit: [string, string] }>;

const stages: { id: PurchaseStage; color: string; title: [string, string] }[] = [
  { id: 'draft', color: '#758196', title: ['Draft', 'ਖਰੜਾ'] },
  { id: 'inProgress', color: '#457eac', title: ['In progress', 'ਕਾਰਵਾਈ ਅਧੀਨ'] },
  { id: 'approved', color: '#26877d', title: ['Approved', 'ਮਨਜ਼ੂਰ'] },
  { id: 'completed', color: '#6d7c45', title: ['Paid or closed', 'ਭੁਗਤਾਨ ਜਾਂ ਬੰਦ'] },
  { id: 'returned', color: '#ad6960', title: ['Returned or rejected', 'ਵਾਪਸ ਜਾਂ ਰੱਦ'] },
  { id: 'other', color: '#8573a6', title: ['Other status', 'ਹੋਰ ਸਥਿਤੀ'] },
];

type Props = {
  access?: BranchDashboardAccess;
  period: BranchDashboardPeriod | null;
  quickRange: string;
  startDate: string;
  endDate: string;
  financialYear: string;
  onQuickRangeChange: (value: string) => void;
  onStartDateChange: (value: string) => void;
  onEndDateChange: (value: string) => void;
  onWhatsNew: () => void;
  children: React.ReactNode;
};

const tooltipStyle = {
  backgroundColor: 'hsl(var(--card))',
  border: '1px solid hsl(var(--border))',
  borderRadius: '8px',
  color: 'hsl(var(--foreground))',
};

function ChartPanel({ title, description, children }: { title: string; description: string; children: React.ReactNode }) {
  return (
    <section className="min-w-0 space-y-4 rounded-xl border bg-card p-4 shadow-sm sm:p-5">
      <div className="space-y-1">
        <h3 className="text-base font-semibold text-card-foreground">{title}</h3>
        <p className="text-sm leading-relaxed text-muted-foreground">{description}</p>
      </div>
      {children}
    </section>
  );
}

function ChartEmpty({ children }: { children: React.ReactNode }) {
  return (
    <p className="grid min-h-40 place-content-center rounded-lg border border-dashed bg-muted/30 px-4 py-8 text-center text-sm text-muted-foreground">
      {children}
    </p>
  );
}

function combinedRecordStatus(statuses: BranchDashboardAccess[]): BranchDashboardAccess {
  if (statuses.includes('error')) return 'error';
  if (statuses.includes('loading')) return 'loading';
  return 'ready';
}

function RecordStatusMessage({ status }: { status: BranchDashboardAccess }) {
  const { isPunjabi } = useLanguage();
  const loading = status === 'loading';
  const label = loading
    ? (isPunjabi ? 'ਰਿਕਾਰਡ ਲੋਡ ਹੋ ਰਹੇ ਹਨ…' : 'Loading records…')
    : (isPunjabi ? 'ਰਿਕਾਰਡ ਉਪਲਬਧ ਨਹੀਂ ਹਨ।' : 'Records are unavailable.');
  return (
    <span role={loading ? 'status' : undefined} className="inline-flex items-center gap-2 text-sm text-muted-foreground">
      {loading && <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />}
      {label}
    </span>
  );
}

export function BranchDashboardAuditJournal({ access, period }: { access: BranchDashboardAccess; period: BranchDashboardPeriod | null }) {
  const data = useData();
  const { isPunjabi } = useLanguage();
  const t = (english: string, punjabi: string) => isPunjabi ? punjabi : english;
  const rows = React.useMemo(() => access === 'ready' && period && getBranchDashboardJournal(data, period), [access, data, period]);
  const journalStatus = combinedRecordStatus(
    (['advances', 'expenses', 'purchaseOrders'] as const)
      .filter((id) => getBranchDashboardSlidePath(data, id))
      .map((id) => data.branchRecordStatuses[id]),
  );
  if (rows && journalStatus !== 'ready') return <ChartEmpty><RecordStatusMessage status={journalStatus} /></ChartEmpty>;
  if (!period) return <ChartEmpty>{t('Select a valid period to view the journal.', 'ਰੋਜ਼ਨਾਮਚਾ ਵੇਖਣ ਲਈ ਸਹੀ ਮਿਤੀਆਂ ਚੁਣੋ।')}</ChartEmpty>;
  if (!data.currentBranchId || access === 'error') return <ChartEmpty>{t('The journal is unavailable for this session.', 'ਇਸ ਸੈਸ਼ਨ ਲਈ ਰੋਜ਼ਨਾਮਚਾ ਉਪਲਬਧ ਨਹੀਂ ਹੈ।')}</ChartEmpty>;
  if (access === 'loading') return <p role="status" className="p-4 text-sm text-muted-foreground">{t('Checking branch access…', 'ਸ਼ਾਖਾ ਦੀ ਪਹੁੰਚ ਦੀ ਜਾਂਚ ਹੋ ਰਹੀ ਹੈ…')}</p>;
  if (!rows) return <ChartEmpty>{t('The journal requires access to advances or expenses.', 'ਰੋਜ਼ਨਾਮਚੇ ਲਈ ਪੇਸ਼ਗੀਆਂ ਜਾਂ ਖ਼ਰਚੇ ਵੇਖਣ ਦੀ ਇਜਾਜ਼ਤ ਚਾਹੀਦੀ ਹੈ।')}</ChartEmpty>;
  if (!rows.length) return <ChartEmpty>{t('No journal entries for this period.', 'ਇਸ ਮਿਆਦ ਲਈ ਰੋਜ਼ਨਾਮਚੇ ਵਿੱਚ ਕੋਈ ਇੰਦਰਾਜ਼ ਨਹੀਂ ਹੈ।')}</ChartEmpty>;

  const locale = isPunjabi ? 'pa-IN' : 'en-IN';
  const currency = new Intl.NumberFormat(locale, { style: 'currency', currency: 'INR' });
  const day = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' });
  return (
    <ul className="divide-y rounded-xl border bg-card px-4">
      {rows.map(({ id, date, partyId, userId, description, amount, type }) => {
        const Icon = type === 'expense' ? ReceiptText : HandCoins;
        const label = type === 'expense' ? t('Expense', 'ਖ਼ਰਚਾ') : type === 'credit' ? t('Manual credit', 'ਦਰਜ ਕੀਤਾ ਕ੍ਰੈਡਿਟ') : t('Advance', 'ਪੇਸ਼ਗੀ');
        const operator = data.allUsers.find((user) => user.uid === userId)?.displayName;
        return (
          <li key={`${type}-${id}`} className="flex flex-wrap items-start gap-x-3 gap-y-2 py-3">
            <Icon aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">{data.getEntityName(partyId)}</p>
              {description && <p className="text-sm text-muted-foreground">{description}</p>}
              <p className="text-xs text-muted-foreground"><time dateTime={date}>{day.format(parseISO(date))}</time>{operator && ` · ${operator}`}</p>
            </div>
            <div className="text-right">
              <p className="text-sm font-semibold tabular-nums">{amount === null ? '—' : currency.format(amount)}</p>
              <p className="text-xs text-muted-foreground">{label}</p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function BranchDashboardOverview({ access: accessOverride, period, quickRange, startDate, endDate, financialYear, onQuickRangeChange, onStartDateChange, onEndDateChange, onWhatsNew, children }: Props) {
  const data = useData();
  const access = accessOverride ?? data.permissionSettingsStatus;
  const { isPunjabi } = useLanguage();
  const [focusedTrend, setFocusedTrend] = React.useState<BranchDashboardSlide | null>(null);
  const language = isPunjabi ? 1 : 0;
  const t = (english: string, punjabi: string) => isPunjabi ? punjabi : english;
  const locale = isPunjabi ? 'pa-IN' : 'en-IN';
  const numbers = new Intl.NumberFormat(locale);
  const money = new Intl.NumberFormat(locale, { style: 'currency', currency: 'INR', maximumFractionDigits: 2 });
  const compactMoney = new Intl.NumberFormat(locale, { style: 'currency', currency: 'INR', notation: 'compact', maximumFractionDigits: 1 });
  const day = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' });
  const dayTick = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' });
  const monthTick = new Intl.DateTimeFormat(locale, { month: 'short', year: '2-digit' });
  const yearTick = new Intl.DateTimeFormat(locale, { year: 'numeric' });
  const printBucket = (value: string) => (value.length === 4 ? yearTick : value.length === 7 ? monthTick : dayTick).format(parseISO(value));
  const helpEnabled = !data.keyboardShortcuts.some((shortcut) => shortcut.path === '/dashboard/help' && shortcut.disabled);
  const scope = data.currentBranchId && data.currentUserProfile ? getBranchDisplayName(data.currentBranchId, { currentUserProfile: data.currentUserProfile, branches: data.branches }) : null;
  const summary = React.useMemo(() => {
    if (!period || access !== 'ready') return null;
    return getBranchDashboardData(data, period);
  }, [data, period, access]);
  const visible = summary?.cards.map(({ id }) => id) ?? [];
  const trendSeries = visible.filter((id) => id !== 'fiscalBudgets' && id !== 'salaries');
  const activeTrend = focusedTrend && trendSeries.some((id) => id === focusedTrend) ? focusedTrend : null;
  const plottedTrendSeries = activeTrend ? trendSeries.filter((id) => id === activeTrend) : trendSeries;
  const trendStatus = combinedRecordStatus(trendSeries.map((id) => data.branchRecordStatuses[id]));
  const purchaseStatus = data.branchRecordStatuses.purchaseOrders;
  const expenseStatus = data.branchRecordStatuses.expenses;
  const stageData = stages.flatMap(({ id, title, color }) => {
    const count = summary?.purchaseStages.get(id);
    return count ? [{ id, name: title[language], color, count }] : [];
  });
  const topExpenses = summary?.expenseCategories.slice(0, 5).map(({ category, ...row }) => ({
    ...row, name: category || t('Uncategorized', 'ਬਿਨਾਂ ਸ਼੍ਰੇਣੀ'),
  })) ?? [];
  const hasSpending = visible.includes('expenses');
  const hasPurchases = visible.includes('purchaseOrders');
  const tooltipCount = t('Records', 'ਰਿਕਾਰਡ');
  const summaryEmpty = t('No records for this period.', 'ਇਸ ਮਿਆਦ ਲਈ ਕੋਈ ਰਿਕਾਰਡ ਨਹੀਂ ਹੈ।');
  const periodText = period?.start && period.end
    ? `${day.format(parseISO(period.start))} – ${day.format(parseISO(period.end))}`
    : t('All dates', 'ਸਾਰੀਆਂ ਮਿਤੀਆਂ');

  return (
    <>
      <header className="overflow-hidden rounded-xl border border-slate-700 bg-slate-900 text-slate-50 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-5 p-3 sm:p-4">
          <div className="min-w-0 space-y-2">
            {scope && <p className="flex items-center gap-2 text-sm font-medium text-slate-300"><Building2 aria-hidden="true" className="h-4 w-4 shrink-0 text-teal-300" />{scope}</p>}
            <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">{t('Institutional command centre', 'ਸੰਸਥਾ ਕੰਟਰੋਲ ਕੇਂਦਰ')}</h1>
            {period && <p className="flex items-center gap-2 text-sm text-slate-300"><CalendarRange aria-hidden="true" className="h-4 w-4 shrink-0" /><span>{periodText}</span></p>}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={onWhatsNew} className="border-slate-600 bg-slate-800 text-slate-100 hover:bg-slate-700 hover:text-white">
              <Sparkles aria-hidden="true" className="h-4 w-4" />{t('What’s new', 'ਨਵਾਂ ਕੀ ਹੈ')}
            </Button>
            {helpEnabled && <Button asChild size="sm" variant="outline" className="border-slate-600 bg-slate-800 text-slate-100 hover:bg-slate-700 hover:text-white">
              <Link href="/dashboard/help"><Headphones aria-hidden="true" className="h-4 w-4" />{t('Help desk', 'ਸਹਾਇਤਾ ਡੈਸਕ')}</Link>
            </Button>}
          </div>
        </div>
        <div role="group" aria-label={t('Reporting period', 'ਰਿਪੋਰਟ ਦੀ ਮਿਆਦ')} className="grid gap-3 border-t border-slate-700 bg-slate-800/70 p-4 sm:max-w-none sm:grid-cols-[minmax(0,13rem)_repeat(2,minmax(0,10rem))] sm:px-7">
          <div className="grid gap-1.5">
            <Label htmlFor="branch-period" className="text-xs text-slate-200">{t('Reporting period', 'ਰਿਪੋਰਟ ਦੀ ਮਿਆਦ')}</Label>
            <Select value={quickRange} onValueChange={onQuickRangeChange}>
              <SelectTrigger id="branch-period" className="h-9 border-slate-600 bg-slate-900 text-slate-100"><SelectValue /></SelectTrigger>
              <SelectContent>
                {financialYear !== 'ALL' && <SelectItem value="this-year">{t('FY', 'ਵਿੱਤੀ ਸਾਲ')} {financialYear}</SelectItem>}
                <SelectItem value="all-time">{t('All dates', 'ਸਾਰੀਆਂ ਮਿਤੀਆਂ')}</SelectItem>
                <SelectItem value="today">{t('Today', 'ਅੱਜ')}</SelectItem>
                <SelectItem value="this-month">{t('This month', 'ਇਹ ਮਹੀਨਾ')}</SelectItem>
                <SelectItem value="last-month">{t('Last month', 'ਪਿਛਲਾ ਮਹੀਨਾ')}</SelectItem>
                <SelectItem value="this-quarter">{t('This quarter', 'ਇਹ ਤਿਮਾਹੀ')}</SelectItem>
                <SelectItem value="custom">{t('Custom dates', 'ਚੁਣੀਆਂ ਮਿਤੀਆਂ')}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="grid min-w-0 gap-1.5">
            <Label htmlFor="branch-period-start" className="text-xs text-slate-200">{t('From', 'ਤੋਂ')}</Label>
            <Input id="branch-period-start" type="date" value={startDate} onChange={(event) => onStartDateChange(event.target.value)} aria-invalid={!period} aria-describedby={!period ? 'branch-period-error' : undefined} className="h-9 min-w-0 border-slate-600 bg-slate-900 text-slate-100 [color-scheme:dark]" />
          </div>
          <div className="grid min-w-0 gap-1.5">
            <Label htmlFor="branch-period-end" className="text-xs text-slate-200">{t('Through', 'ਤੱਕ')}</Label>
            <Input id="branch-period-end" type="date" value={endDate} onChange={(event) => onEndDateChange(event.target.value)} aria-invalid={!period} aria-describedby={!period ? 'branch-period-error' : undefined} className="h-9 min-w-0 border-slate-600 bg-slate-900 text-slate-100 [color-scheme:dark]" />
          </div>
        </div>
      </header>

      {!period && <p id="branch-period-error" role="alert" className="flex gap-2 rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-sm text-foreground"><CircleAlert aria-hidden="true" className="h-5 w-5 shrink-0 text-destructive" />{t('Enter both dates and make sure the end date is on or after the start date.', 'ਦੋਵੇਂ ਮਿਤੀਆਂ ਭਰੋ ਅਤੇ ਯਕੀਨੀ ਬਣਾਓ ਕਿ ਅੰਤ ਦੀ ਮਿਤੀ ਸ਼ੁਰੂ ਦੀ ਮਿਤੀ ਤੋਂ ਪਹਿਲਾਂ ਨਾ ਹੋਵੇ।')}</p>}
      {period && !scope && <p role="alert" className="rounded-xl border border-destructive/40 bg-card p-4 text-sm">{t('Branch records are unavailable because this session has no branch assigned.', 'ਇਸ ਸੈਸ਼ਨ ਨਾਲ ਕੋਈ ਸ਼ਾਖਾ ਜੁੜੀ ਨਾ ਹੋਣ ਕਾਰਨ ਸ਼ਾਖਾ ਦੇ ਰਿਕਾਰਡ ਉਪਲਬਧ ਨਹੀਂ ਹਨ।')}</p>}
      {period && scope && access === 'loading' && <p role="status" className="flex items-center gap-2 rounded-xl border bg-card p-4 text-sm text-muted-foreground"><Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />{t('Checking branch access…', 'ਸ਼ਾਖਾ ਦੀ ਪਹੁੰਚ ਦੀ ਜਾਂਚ ਹੋ ਰਹੀ ਹੈ…')}</p>}
      {period && scope && access === 'error' && <p role="alert" className="rounded-xl border border-destructive/40 bg-card p-4 text-sm">{t('Branch records are unavailable. The dashboard could not verify your access.', 'ਸ਼ਾਖਾ ਦੇ ਰਿਕਾਰਡ ਉਪਲਬਧ ਨਹੀਂ ਹਨ। ਡੈਸ਼ਬੋਰਡ ਤੁਹਾਡੀ ਪਹੁੰਚ ਦੀ ਪੁਸ਼ਟੀ ਨਹੀਂ ਕਰ ਸਕਿਆ।')}</p>}

      {period && scope && summary && (
        <section aria-labelledby="branch-records" className="space-y-3">
          <h2 id="branch-records" className="text-lg font-semibold tracking-tight">{t('Branch records', 'ਸ਼ਾਖਾ ਦੇ ਰਿਕਾਰਡ')}</h2>
          {summary.cards.length ? (
            <ul className="grid gap-2 grid-cols-2 lg:grid-cols-4 2xl:grid-cols-7">
              {summary.cards.map(({ id, path }) => {
                const metric = metrics[id];
                const Icon = metric.icon;
                const status = data.branchRecordStatuses[id];
                return (
                  <li key={id} className="min-w-0">
                    <Link href={path} className="group flex h-full flex-col gap-2 rounded-lg border bg-card p-3 shadow-sm transition-colors hover:border-primary/50 hover:bg-muted/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                      <span className="flex items-start gap-2 text-sm font-semibold text-card-foreground">
                        <Icon aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                        <span className="min-w-0 flex-1">{metric.title[language]}</span>
                        <ArrowUpRight aria-hidden="true" className="h-4 w-4 shrink-0 text-muted-foreground group-hover:text-primary" />
                      </span>
                      <span className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                        {status !== 'ready' ? <RecordStatusMessage status={status} /> : <>
                          <span className="text-xl font-semibold leading-none tabular-nums tracking-tight text-card-foreground">{numbers.format(summary.count[id])}</span>
                          <span className="text-xs leading-relaxed text-muted-foreground">{metric.unit[language]}</span>
                        </>}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : <ChartEmpty>{t('There are no branch slides available with your current access.', 'ਤੁਹਾਡੀ ਮੌਜੂਦਾ ਪਹੁੰਚ ਨਾਲ ਕੋਈ ਸ਼ਾਖਾ ਸਲਾਈਡ ਉਪਲਬਧ ਨਹੀਂ ਹੈ।')}</ChartEmpty>}
        </section>
      )}

      {period && scope && summary && visible.includes('studentReceipts') && (
        <section aria-label={t('Fee intelligence', 'ਫ਼ੀਸ ਵਿਸ਼ਲੇਸ਼ਣ')} className="grid gap-3 lg:grid-cols-3">
          <ChartPanel title={t('Recorded fee receipts', 'ਦਰਜ ਫ਼ੀਸ ਰਸੀਦਾਂ')} description={t('Paid or active records, excluding pending, rejected and reversed payments. Not bank settlement.', 'ਦਰਜ ਰਸੀਦਾਂ; ਬੈਂਕ ਨਿਪਟਾਰਾ ਨਹੀਂ।')}>
            {data.branchRecordStatuses.studentReceipts !== 'ready' ? <RecordStatusMessage status={data.branchRecordStatuses.studentReceipts} /> : <>
              <p className="text-2xl font-semibold tabular-nums">{money.format(summary.recordedFeeTotal)}</p>
              <Link className="text-xs text-primary underline" href={summary.cards.find(card => card.id === 'studentReceipts')!.path}>{t('Open fee register', 'ਫ਼ੀਸ ਰਜਿਸਟਰ ਖੋਲ੍ਹੋ')}</Link>
            </>}
          </ChartPanel>
          <ChartPanel title={t('Fee payment mix', 'ਫ਼ੀਸ ਭੁਗਤਾਨ ਕਿਸਮਾਂ')} description={t('Recorded eligible receipts by payment mode.', 'ਭੁਗਤਾਨ ਕਿਸਮ ਅਨੁਸਾਰ ਰਸੀਦਾਂ।')}>
            {data.branchRecordStatuses.studentReceipts !== 'ready' ? <RecordStatusMessage status={data.branchRecordStatuses.studentReceipts} /> : summary.feePaymentModes.length ? <>
              <ChartContainer config={{}} className="aspect-auto h-36 w-full">
                <PieChart><Pie data={summary.feePaymentModes} dataKey="amount" nameKey="name" innerRadius="60%" outerRadius="90%" isAnimationActive={false}>
                  {summary.feePaymentModes.map(({ name }, index) => <Cell key={name} fill={['#167b70', '#487ab3', '#ab5c31', '#7861a7'][index % 4]} />)}
                </Pie><Tooltip contentStyle={tooltipStyle} formatter={(value) => money.format(Number(value))} /></PieChart>
              </ChartContainer>
              <ul className="space-y-1 text-xs">{summary.feePaymentModes.map(({name, amount}) => <li key={name} className="flex justify-between gap-2"><span>{name}</span><span className="tabular-nums">{money.format(amount)}</span></li>)}</ul>
            </> : <ChartEmpty>{summaryEmpty}</ChartEmpty>}
          </ChartPanel>
          <ChartPanel title={t('Monthly fee receipt amounts', 'ਮਹੀਨਾਵਾਰ ਫ਼ੀਸ ਰਸੀਦਾਂ')} description={t('Months with eligible receipt records.', 'ਦਰਜ ਰਸੀਦਾਂ ਵਾਲੇ ਮਹੀਨੇ।')}>
            {data.branchRecordStatuses.studentReceipts !== 'ready' ? <RecordStatusMessage status={data.branchRecordStatuses.studentReceipts} /> : summary.feeMonthlyTrend.length ? (
              <ChartContainer config={{}} className="aspect-auto h-40 w-full">
                <BarChart data={summary.feeMonthlyTrend} accessibilityLayer>
                  <CartesianGrid vertical={false} stroke="hsl(var(--border))" strokeDasharray="3 3" />
                  <XAxis dataKey="period" tickFormatter={printBucket} minTickGap={16} />
                  <YAxis width={55} tickFormatter={(value) => compactMoney.format(value)} />
                  <Tooltip contentStyle={tooltipStyle} labelFormatter={printBucket} formatter={(value) => money.format(Number(value))} />
                  <Bar dataKey="amount" fill="#167b70" maxBarSize={24} isAnimationActive={false} />
                </BarChart>
              </ChartContainer>
            ) : <ChartEmpty>{summaryEmpty}</ChartEmpty>}
          </ChartPanel>
        </section>
      )}

      {children}

      {period && scope && summary && trendSeries.length > 0 && (
        <section aria-labelledby="branch-activity" className="space-y-3">
          <h2 id="branch-activity" className="flex items-center gap-2 text-lg font-semibold tracking-tight"><ChartNoAxesColumn aria-hidden="true" className="h-5 w-5 text-muted-foreground" />{t('Period activity', 'ਮਿਆਦ ਦੀ ਸਰਗਰਮੀ')}</h2>
          <div className={hasPurchases ? 'grid gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]' : undefined}>
            <ChartPanel title={t('Activity trend', 'ਸਰਗਰਮੀ ਦਾ ਰੁਝਾਨ')} description={t('Number of dated records by slide.', 'ਹਰ ਸਲਾਈਡ ਦੇ ਮਿਤੀ ਵਾਲੇ ਰਿਕਾਰਡਾਂ ਦੀ ਗਿਣਤੀ।')}>
              {trendStatus !== 'ready' ? <ChartEmpty><RecordStatusMessage status={trendStatus} /></ChartEmpty> : summary.trend.length > 0 ? (
                <>
                  <ChartContainer config={{}} className="aspect-auto h-48 w-full min-w-0">
                    <LineChart accessibilityLayer data={summary.trend} margin={{ left: 0, right: 18, top: 8, bottom: 4 }}>
                      <CartesianGrid vertical={false} stroke="hsl(var(--border))" strokeDasharray="3 3" />
                      <XAxis dataKey="period" tickFormatter={printBucket} minTickGap={22} tickMargin={8} tickLine={false} axisLine={false} />
                      <YAxis width={40} allowDecimals={false} tickFormatter={(value) => numbers.format(value)} tickLine={false} axisLine={false} />
                      <Tooltip contentStyle={tooltipStyle} labelFormatter={printBucket} formatter={(value, name) => [numbers.format(Number(value)), name]} />
                      {plottedTrendSeries.map((id) => <Line key={id} dataKey={id} name={metrics[id].title[language]} stroke={metrics[id].color} strokeWidth={2.5} dot={summary.trend.length === 1} activeDot={{ r: 4 }} isAnimationActive={false} />)}
                    </LineChart>
                  </ChartContainer>
                  <ul aria-label={t('Focus an activity line', 'ਸਰਗਰਮੀ ਦੀ ਇੱਕ ਰੇਖਾ ਚੁਣੋ')} className="flex flex-wrap gap-1.5">
                    {trendSeries.map((id) => (
                      <li key={id}>
                        <button
                          type="button"
                          aria-pressed={activeTrend === id}
                          onClick={() => setFocusedTrend((active) => active === id ? null : id)}
                          className="flex min-h-8 items-center gap-1.5 rounded-md border px-2 text-xs text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-pressed:border-primary aria-pressed:bg-primary/10"
                        >
                          <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ backgroundColor: metrics[id].color }} />
                          {metrics[id].title[language]}
                        </button>
                      </li>
                    ))}
                  </ul>
                </>
              ) : <ChartEmpty>{summaryEmpty}</ChartEmpty>}
            </ChartPanel>
            {hasPurchases && <ChartPanel title={t('Purchase order status', 'ਖ਼ਰੀਦ ਆਰਡਰਾਂ ਦੀ ਸਥਿਤੀ')} description={t('Current status of orders raised in the selected period.', 'ਚੁਣੀ ਮਿਆਦ ਵਿੱਚ ਬਣਾਏ ਆਰਡਰਾਂ ਦੀ ਮੌਜੂਦਾ ਸਥਿਤੀ।')}>
              {purchaseStatus !== 'ready' ? <ChartEmpty><RecordStatusMessage status={purchaseStatus} /></ChartEmpty> : stageData.length ? (
                <div className="grid items-center gap-4 min-[450px]:grid-cols-[10rem_minmax(0,1fr)]">
                  <div className="relative mx-auto w-full max-w-44">
                    <ChartContainer config={{}} className="h-40 w-full">
                      <PieChart>
                        <Pie data={stageData} dataKey="count" nameKey="name" innerRadius="65%" outerRadius="90%" paddingAngle={stageData.length > 1 ? 2 : 0} stroke="none" isAnimationActive={false}>
                          {stageData.map(({ id, color }) => <Cell key={id} fill={color} />)}
                        </Pie>
                        <Tooltip contentStyle={tooltipStyle} formatter={(value) => [numbers.format(Number(value)), tooltipCount]} />
                      </PieChart>
                    </ChartContainer>
                    <div aria-hidden="true" className="pointer-events-none absolute inset-0 grid content-center justify-items-center">
                      <span className="text-2xl font-semibold tabular-nums text-card-foreground">{numbers.format(summary.count.purchaseOrders)}</span>
                      <span className="text-xs text-muted-foreground">{t('orders', 'ਆਰਡਰ')}</span>
                    </div>
                  </div>
                  <ul className="space-y-2.5 text-sm">
                    {stageData.map(({ id, name, count, color }) => <li key={id} className="flex items-start gap-2"><span aria-hidden="true" className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-sm" style={{ backgroundColor: color }} /><span className="flex-1 text-muted-foreground">{name}</span><span className="font-semibold tabular-nums text-card-foreground">{numbers.format(count)}</span></li>)}
                  </ul>
                </div>
              ) : <ChartEmpty>{t('No purchase orders were raised in this period.', 'ਇਸ ਮਿਆਦ ਵਿੱਚ ਕੋਈ ਖ਼ਰੀਦ ਆਰਡਰ ਨਹੀਂ ਬਣਾਇਆ ਗਿਆ।')}</ChartEmpty>}
            </ChartPanel>}
          </div>
          {hasSpending && expenseStatus === 'ready' && summary.expenseCategories.some(row => row.amount > 0) && (
            <ChartPanel title={t('Approved direct expense distribution', 'ਮਨਜ਼ੂਰ ਖ਼ਰਚਿਆਂ ਦੀ ਵੰਡ')} description={t('Positive budget-head totals only; reversals remain in the signed expense chart below.', 'ਸਿਰਫ਼ ਧਨਾਤਮਕ ਕੁੱਲ।')}>
              <div className="grid gap-3 sm:grid-cols-[12rem_minmax(0,1fr)]">
                <ChartContainer config={{}} className="aspect-auto h-40 w-full">
                  <PieChart><Pie data={summary.expenseCategories.filter(row => row.amount > 0).slice(0, 5).map(row => ({ ...row, name: row.category || t('Uncategorized', 'ਬਿਨਾਂ ਸ਼੍ਰੇਣੀ') }))} dataKey="amount" nameKey="name" innerRadius="55%" outerRadius="90%" isAnimationActive={false}>
                    {summary.expenseCategories.filter(row => row.amount > 0).slice(0, 5).map((row, index) => <Cell key={row.key} fill={['#167b70','#487ab3','#ab5c31','#7861a7','#687847'][index % 5]} />)}
                  </Pie><Tooltip contentStyle={tooltipStyle} formatter={value => money.format(Number(value))} /></PieChart>
                </ChartContainer>
                <ul className="space-y-2 text-xs">{summary.expenseCategories.filter(row => row.amount > 0).slice(0, 5).map(row => <li key={row.key} className="flex justify-between gap-2"><span>{row.category || t('Uncategorized', 'ਬਿਨਾਂ ਸ਼੍ਰੇਣੀ')}</span><span className="tabular-nums">{money.format(row.amount)}</span></li>)}<li className="text-muted-foreground">{t('Up to five largest positive heads shown.', 'ਪੰਜ ਵੱਡੀਆਂ ਧਨਾਤਮਕ ਮੱਦਾਂ।')}</li></ul>
              </div>
            </ChartPanel>
          )}
          {hasSpending && <ChartPanel title={t('Approved direct expenses by budget head', 'ਬਜਟ ਮੱਦ ਅਨੁਸਾਰ ਮਨਜ਼ੂਰ ਸਿੱਧੇ ਖ਼ਰਚੇ')} description={t('The five largest totals in INR, ranked by absolute amount. Expenses without a budget head use their recorded category.', 'ਰਕਮ ਦੇ ਪਰਮ ਮੁੱਲ ਅਨੁਸਾਰ ਪੰਜ ਸਭ ਤੋਂ ਵੱਡੇ ਜੋੜ (ਭਾਰਤੀ ਰੁਪਏ)। ਬਜਟ ਮੱਦ ਤੋਂ ਬਿਨਾਂ ਖ਼ਰਚੇ ਦਰਜ ਸ਼੍ਰੇਣੀ ਦੇ ਅਧੀਨ ਹਨ।')}>
            {expenseStatus !== 'ready' ? <ChartEmpty><RecordStatusMessage status={expenseStatus} /></ChartEmpty> : topExpenses.length ? (
              <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:items-center">
                <ChartContainer config={{}} className="aspect-auto h-56 w-full min-w-0">
                  <BarChart accessibilityLayer layout="vertical" data={topExpenses} margin={{ top: 4, right: 16, left: 4, bottom: 4 }}>
                    <CartesianGrid horizontal={false} stroke="hsl(var(--border))" strokeDasharray="3 3" />
                    <XAxis type="number" domain={[(minimum: number) => Math.min(minimum, 0), (maximum: number) => Math.max(maximum, 0)]} tickFormatter={(value) => compactMoney.format(value)} tickLine={false} axisLine={false} minTickGap={18} />
                    <YAxis dataKey="name" type="category" width={98} tickFormatter={(name: string) => name.length > 14 ? `${name.slice(0, 13)}…` : name} tickLine={false} axisLine={false} />
                    <ReferenceLine x={0} stroke="hsl(var(--muted-foreground))" />
                    <Tooltip contentStyle={tooltipStyle} formatter={(value) => [money.format(Number(value)), t('Approved amount', 'ਮਨਜ਼ੂਰ ਰਕਮ')]} />
                    <Bar dataKey="amount" fill={metrics.expenses.color} maxBarSize={20} isAnimationActive={false} />
                  </BarChart>
                </ChartContainer>
                <ul className="divide-y rounded-lg border px-3 text-sm">
                  {topExpenses.map(({ key, name, amount, count }) => <li key={key} className="flex flex-wrap justify-between gap-x-3 gap-y-1 py-2.5"><span className="min-w-0 break-words text-muted-foreground">{name} <span className="text-xs">({numbers.format(count)} {t('records', 'ਰਿਕਾਰਡ')})</span></span><span className="font-semibold tabular-nums text-card-foreground">{money.format(amount)}</span></li>)}
                </ul>
              </div>
            ) : <ChartEmpty>{t('No approved direct expenses with recorded amounts in this period.', 'ਇਸ ਮਿਆਦ ਵਿੱਚ ਦਰਜ ਰਕਮ ਵਾਲਾ ਕੋਈ ਮਨਜ਼ੂਰ ਸਿੱਧਾ ਖ਼ਰਚਾ ਨਹੀਂ ਹੈ।')}</ChartEmpty>}
          </ChartPanel>}
        </section>
      )}
    </>
  );
}
