'use client';

/**
 * Fee Intelligence Dashboard
 * ─────────────────────────────────────────────────────────────────────────────
 * Chart layer for the Fee Hub dashboard: class-wise realization in the school's
 * configured class order, payment-channel split, demand coverage and the
 * month-wise collection trend. Every number comes from the canonical fee engine
 * through `buildFeeAnalytics`, so it always matches the ledgers and reports.
 */

import * as React from 'react';
import { useData } from '@/context/data-context';
import { buildFeeAnalytics } from '@/lib/fee-analytics';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import {
  AlertTriangle,
  BarChart3,
  IndianRupee,
  Layers,
  PieChart as PieChartIcon,
  TrendingUp,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

const compactFormatter = new Intl.NumberFormat('en-IN', {
  notation: 'compact',
  maximumFractionDigits: 1,
});

const formatMoney = (value: number) => currencyFormatter.format(Number(value) || 0);

const CHANNEL_COLORS = ['#f97316', '#8b5cf6', '#0ea5e9', '#10b981', '#f59e0b', '#64748b', '#ec4899'];
const COVERAGE_COLORS = ['#10b981', '#f43f5e'];

export function FeeAnalyticsDashboard() {
  const { students, studentReceipts, classFees, feeStructures, feeDiscounts } = useData();

  const analytics = React.useMemo(
    () => buildFeeAnalytics({ students, studentReceipts, classFees, feeStructures, feeDiscounts }),
    [students, studentReceipts, classFees, feeStructures, feeDiscounts]
  );

  const classChartData = React.useMemo(
    () => analytics.classes.map(row => ({
      label: row.label,
      Collected: row.collected,
      Outstanding: row.outstanding,
      recoveryRate: row.recoveryRate,
    })),
    [analytics.classes]
  );

  const coverageData = React.useMemo(
    () => [
      { name: 'Collected', value: analytics.totals.collected },
      { name: 'Outstanding', value: analytics.totals.outstanding },
    ].filter(entry => entry.value > 0),
    [analytics.totals.collected, analytics.totals.outstanding]
  );

  const stats = [
    {
      label: 'Total Demand',
      value: analytics.totals.demand,
      hint: `Concessions ${formatMoney(analytics.totals.concessions)}`,
      icon: IndianRupee,
      tone: 'bg-slate-900 text-white',
    },
    {
      label: 'Collected',
      value: analytics.totals.collected,
      hint: `${analytics.totals.receiptCount} receipts`,
      icon: TrendingUp,
      tone: 'bg-emerald-600 text-white',
    },
    {
      label: 'Outstanding',
      value: analytics.totals.outstanding,
      hint: `${analytics.totals.classesWithDues} classes with dues`,
      icon: AlertTriangle,
      tone: 'bg-rose-600 text-white',
    },
    {
      label: 'Recovery Rate',
      value: analytics.totals.recoveryRate,
      hint: `Avg receipt ${formatMoney(analytics.totals.averageReceipt)}`,
      icon: BarChart3,
      tone: 'bg-orange-500 text-white',
      percent: true,
    },
  ];

  if (analytics.totals.students === 0) {
    return (
      <Card className="rounded-3xl border-dashed border-slate-300 bg-slate-50/60">
        <CardContent className="p-8 text-center space-y-2">
          <Layers className="h-8 w-8 mx-auto text-slate-400" />
          <h3 className="text-sm font-black text-slate-800">Fee analytics unlocks with your student registry</h3>
          <p className="text-xs text-slate-500">
            Add students and class sections to see class-wise realization, payment channels and the monthly collection trend.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-[11px] font-black uppercase tracking-[0.2em] text-orange-600">
            <BarChart3 className="h-4 w-4" /> Fee Intelligence
          </div>
          <h2 className="text-xl font-black tracking-tight text-slate-900">Advanced Collection Analytics</h2>
          <p className="text-xs text-slate-500">
            Class-wise realization follows the same class order set in Class Management, section by section.
          </p>
        </div>
        <Badge variant="outline" className="w-fit border-slate-300 text-[10px] font-black uppercase tracking-wider">
          Canonical fee engine · live records
        </Badge>
      </div>

      {/* Stat tiles */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map(stat => (
          <Card key={stat.label} className="rounded-3xl border-slate-200/80 bg-white shadow-sm">
            <CardContent className="p-5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">{stat.label}</span>
                <span className={cn('h-8 w-8 rounded-xl flex items-center justify-center', stat.tone)}>
                  <stat.icon className="h-4 w-4" />
                </span>
              </div>
              <div className="mt-2 text-2xl font-black tracking-tight text-slate-900 tabular-nums">
                {stat.percent ? `${stat.value}%` : formatMoney(stat.value)}
              </div>
              <p className="mt-1 text-[11px] font-semibold text-slate-500">{stat.hint}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Head-wise accounting: concessions reduce demand and collections are not added twice. */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[
          { title: 'Transport', rows: [['Billed', analytics.breakdown.transportDemand], ['Collected', analytics.breakdown.transportCollected], ['Concession', analytics.breakdown.transportDiscount], ['Outstanding', analytics.breakdown.transportOutstanding]] },
          { title: 'Fine', rows: [['Imposed', analytics.breakdown.fineApplied], ['Collected', analytics.breakdown.fineCollected], ['Waived', analytics.breakdown.fineWaived], ['Outstanding', analytics.breakdown.fineOutstanding]] },
          { title: 'Discounts & allocation', rows: [['Tuition concession', analytics.breakdown.tuitionDiscount], ['Transport concession', analytics.breakdown.transportDiscount], ['Total concessions', analytics.totals.concessions], ['Unallocated receipt items', analytics.breakdown.unallocatedReceipts]] },
        ].map(section => (
          <Card key={section.title} className="rounded-2xl border-slate-200">
            <CardHeader className="pb-2"><CardTitle className="text-sm">{section.title}</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {section.rows.map(([label, amount]) => (
                <div key={String(label)} className="flex justify-between gap-2 border-b border-slate-100 pb-1.5 text-xs">
                  <span className="text-slate-500">{label}</span>
                  <span className="font-semibold tabular-nums">{formatMoney(Number(amount))}</span>
                </div>
              ))}
            </CardContent>
          </Card>
        ))}
      </div>
      <p className="text-[11px] text-slate-500">Head-wise collections use itemised receipts; unallocated receipt amounts are shown separately rather than assigned to transport or fines.</p>

      {/* Class-wise realization + payment channels */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <Card className="xl:col-span-2 rounded-3xl border-slate-200/80 bg-white shadow-sm overflow-hidden">
          <CardHeader className="border-b border-slate-100 bg-slate-50/60 pb-3">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-sm font-black text-slate-900">Class-wise Realization</CardTitle>
                <CardDescription className="text-xs text-slate-500">
                  Collected vs outstanding, in your configured class order
                </CardDescription>
              </div>
              <Layers className="h-4 w-4 text-slate-400" />
            </div>
          </CardHeader>
          <CardContent className="p-4">
            {classChartData.length === 0 ? (
              <p className="py-16 text-center text-xs font-semibold text-slate-400">No class sections configured yet.</p>
            ) : (
              <div className="h-80 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={classChartData} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 10, fontWeight: 700, fill: '#64748b' }}
                      interval={0}
                      height={54}
                      angle={classChartData.length > 6 ? -25 : 0}
                      textAnchor={classChartData.length > 6 ? 'end' : 'middle'}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 10, fill: '#94a3b8' }}
                      tickFormatter={value => compactFormatter.format(Number(value) || 0)}
                      axisLine={false}
                      tickLine={false}
                      width={52}
                    />
                    <Tooltip
                      formatter={(value) => formatMoney(Number(value) || 0)}
                      contentStyle={{ borderRadius: 12, border: '1px solid #e2e8f0', fontSize: 12, fontWeight: 700 }}
                    />
                    <Legend wrapperStyle={{ fontSize: 11, fontWeight: 700 }} />
                    <Bar dataKey="Collected" stackId="fee" fill="#10b981" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Outstanding" stackId="fee" fill="#f43f5e" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="rounded-3xl border-slate-200/80 bg-white shadow-sm overflow-hidden">
          <CardHeader className="border-b border-slate-100 bg-slate-50/60 pb-3">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-sm font-black text-slate-900">Payment Channels</CardTitle>
                <CardDescription className="text-xs text-slate-500">Share of verified collections</CardDescription>
              </div>
              <PieChartIcon className="h-4 w-4 text-slate-400" />
            </div>
          </CardHeader>
          <CardContent className="p-4">
            {analytics.modes.length === 0 ? (
              <p className="py-16 text-center text-xs font-semibold text-slate-400">No receipts recorded yet.</p>
            ) : (
              <>
                <div className="h-52 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={analytics.modes}
                        dataKey="amount"
                        nameKey="mode"
                        innerRadius={52}
                        outerRadius={82}
                        paddingAngle={2}
                        stroke="none"
                      >
                        {analytics.modes.map((entry, index) => (
                          <Cell key={entry.mode} fill={CHANNEL_COLORS[index % CHANNEL_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(value) => formatMoney(Number(value) || 0)}
                        contentStyle={{ borderRadius: 12, border: '1px solid #e2e8f0', fontSize: 12, fontWeight: 700 }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <ul className="mt-2 space-y-1.5">
                  {analytics.modes.map((entry, index) => (
                    <li key={entry.mode} className="flex items-center justify-between text-[11px] font-bold">
                      <span className="flex items-center gap-2 text-slate-600">
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: CHANNEL_COLORS[index % CHANNEL_COLORS.length] }}
                        />
                        {entry.mode}
                      </span>
                      <span className="text-slate-900 tabular-nums">
                        {formatMoney(entry.amount)}
                        <span className="ml-1.5 text-slate-400 font-semibold">{entry.share}%</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Coverage donut + monthly trend */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <Card className="rounded-3xl border-slate-200/80 bg-white shadow-sm overflow-hidden">
          <CardHeader className="border-b border-slate-100 bg-slate-50/60 pb-3">
            <CardTitle className="text-sm font-black text-slate-900">Demand Coverage</CardTitle>
            <CardDescription className="text-xs text-slate-500">Collected against collectible demand</CardDescription>
          </CardHeader>
          <CardContent className="p-4">
            <div className="relative h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={coverageData}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={58}
                    outerRadius={82}
                    startAngle={90}
                    endAngle={-270}
                    stroke="none"
                  >
                    {coverageData.map((entry, index) => (
                      <Cell key={entry.name} fill={COVERAGE_COLORS[index % COVERAGE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value) => formatMoney(Number(value) || 0)}
                    contentStyle={{ borderRadius: 12, border: '1px solid #e2e8f0', fontSize: 12, fontWeight: 700 }}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-2xl font-black text-slate-900">{analytics.totals.recoveryRate}%</span>
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Recovered</span>
              </div>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2 text-[11px] font-bold">
              <div className="rounded-xl bg-emerald-50 px-3 py-2 text-emerald-800">
                <div className="text-[9px] font-black uppercase tracking-wider text-emerald-600">Collected</div>
                {formatMoney(analytics.totals.collected)}
              </div>
              <div className="rounded-xl bg-rose-50 px-3 py-2 text-rose-800">
                <div className="text-[9px] font-black uppercase tracking-wider text-rose-500">Outstanding</div>
                {formatMoney(analytics.totals.outstanding)}
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="xl:col-span-2 rounded-3xl border-slate-200/80 bg-white shadow-sm overflow-hidden">
          <CardHeader className="border-b border-slate-100 bg-slate-50/60 pb-3">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-sm font-black text-slate-900">Month-wise Collection Trend</CardTitle>
                <CardDescription className="text-xs text-slate-500">April → March fiscal session</CardDescription>
              </div>
              <TrendingUp className="h-4 w-4 text-slate-400" />
            </div>
          </CardHeader>
          <CardContent className="p-4">
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={analytics.months} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="feeCollectionGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#f97316" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#f97316" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                  <XAxis
                    dataKey="shortMonth"
                    tick={{ fontSize: 10, fontWeight: 700, fill: '#64748b' }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 10, fill: '#94a3b8' }}
                    tickFormatter={value => compactFormatter.format(Number(value) || 0)}
                    axisLine={false}
                    tickLine={false}
                    width={52}
                  />
                  <Tooltip
                    formatter={(value) => formatMoney(Number(value) || 0)}
                    contentStyle={{ borderRadius: 12, border: '1px solid #e2e8f0', fontSize: 12, fontWeight: 700 }}
                  />
                  <Area
                    type="monotone"
                    dataKey="collected"
                    name="Collected"
                    stroke="#f97316"
                    strokeWidth={2.5}
                    fill="url(#feeCollectionGradient)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Class order table */}
      <Card className="rounded-3xl border-slate-200/80 bg-white shadow-sm overflow-hidden">
        <CardHeader className="border-b border-slate-100 bg-slate-50/60 pb-3">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-sm font-black text-slate-900">Class Performance Ledger</CardTitle>
              <CardDescription className="text-xs text-slate-500">
                Ordered by the class sort order and section configured in Class Management
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <Badge variant="outline" className="border-emerald-200 bg-emerald-50 text-[10px] font-black text-emerald-700">
                Paid {analytics.buckets.fullyPaid}
              </Badge>
              <Badge variant="outline" className="border-amber-200 bg-amber-50 text-[10px] font-black text-amber-700">
                Partial {analytics.buckets.partial}
              </Badge>
              <Badge variant="outline" className="border-rose-200 bg-rose-50 text-[10px] font-black text-rose-700">
                Unpaid {analytics.buckets.unpaid}
              </Badge>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-[10px] font-black uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3 text-left">#</th>
                <th className="px-4 py-3 text-left">Class & Section</th>
                <th className="px-4 py-3 text-right">Students</th>
                <th className="px-4 py-3 text-right">Demand</th>
                <th className="px-4 py-3 text-right">Collected</th>
                <th className="px-4 py-3 text-right">Outstanding</th>
                <th className="px-4 py-3 text-left">Recovery</th>
              </tr>
            </thead>
            <tbody>
              {analytics.classes.map(row => (
                <tr key={row.id} className="border-t border-slate-100 hover:bg-slate-50/70">
                  <td className="px-4 py-2.5 font-black text-slate-400 tabular-nums">{row.sortOrder}</td>
                  <td className="px-4 py-2.5 font-bold text-slate-800">{row.label}</td>
                  <td className="px-4 py-2.5 text-right font-semibold text-slate-600 tabular-nums">{row.students}</td>
                  <td className="px-4 py-2.5 text-right font-bold text-slate-900 tabular-nums">{formatMoney(row.demand)}</td>
                  <td className="px-4 py-2.5 text-right font-bold text-emerald-700 tabular-nums">{formatMoney(row.collected)}</td>
                  <td className="px-4 py-2.5 text-right font-bold text-rose-700 tabular-nums">{formatMoney(row.outstanding)}</td>
                  <td className="px-4 py-2.5">
                    <div className="flex items-center gap-2">
                      <div className="h-1.5 w-24 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className={cn(
                            'h-1.5 rounded-full',
                            row.recoveryRate >= 75 ? 'bg-emerald-500' : row.recoveryRate >= 40 ? 'bg-amber-500' : 'bg-rose-500'
                          )}
                          style={{ width: `${Math.min(100, Math.max(0, row.recoveryRate))}%` }}
                        />
                      </div>
                      <span className="font-black text-slate-700 tabular-nums">{row.recoveryRate}%</span>
                      <span className="text-[10px] font-semibold text-slate-400">{row.shareOfCollection}% of total</span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot className="bg-slate-900 text-white">
              <tr className="text-[11px] font-black">
                <td className="px-4 py-3" colSpan={2}>
                  TOTAL · {analytics.classes.length} class sections
                </td>
                <td className="px-4 py-3 text-right tabular-nums">{analytics.totals.students}</td>
                <td className="px-4 py-3 text-right tabular-nums">{formatMoney(analytics.totals.demand)}</td>
                <td className="px-4 py-3 text-right text-emerald-300 tabular-nums">{formatMoney(analytics.totals.collected)}</td>
                <td className="px-4 py-3 text-right text-rose-300 tabular-nums">{formatMoney(analytics.totals.outstanding)}</td>
                <td className="px-4 py-3 text-amber-300 tabular-nums">{analytics.totals.recoveryRate}% recovered</td>
              </tr>
            </tfoot>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}

export default FeeAnalyticsDashboard;
