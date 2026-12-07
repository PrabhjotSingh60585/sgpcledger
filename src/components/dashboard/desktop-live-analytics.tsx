'use client';

import * as React from 'react';
import * as XLSX from 'xlsx';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Download, Eye, EyeOff } from 'lucide-react';

type AnalyticsPoint = { month: string; income: number; expenses: number };
const COLORS = ['#2563eb', '#0f766e', '#d97706', '#7c3aed', '#db2777', '#64748b'];
const WIDGETS_KEY = 'sgpc.desktop.dashboard-widgets.v1';

function inRange(value: unknown, start: string, end: string): boolean {
  const date = new Date(String(value || ''));
  return Number.isFinite(date.getTime()) && date >= new Date(`${start}T00:00:00`) && date <= new Date(`${end}T23:59:59.999`);
}

function monthKey(value: unknown): string {
  const date = new Date(String(value || ''));
  return Number.isFinite(date.getTime()) ? `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}` : '';
}

export function DesktopLiveAnalytics({ startDate, endDate }: { startDate: string; endDate: string }) {
  const { expenses = [], studentReceipts = [], students = [] } = useData();
  const [visible, setVisible] = React.useState({ trends: true, expenses: true, students: true });

  React.useEffect(() => {
    try {
      const stored = JSON.parse(localStorage.getItem(WIDGETS_KEY) || '{}');
      setVisible((current) => ({ ...current, ...stored }));
    } catch { /* Keep the defaults if local storage is unavailable. */ }
  }, []);

  const analytics = React.useMemo(() => {
    const byMonth = new Map<string, AnalyticsPoint>();
    const byHead = new Map<string, number>();
    const byClass = new Map<string, number>();
    for (const receipt of studentReceipts as any[]) {
      if (!inRange(receipt.transactionDate || receipt.receivedOn || receipt.receiptDate, startDate, endDate)) continue;
      if (['cancelled', 'reversed'].includes(String(receipt.status || '').toLowerCase())) continue;
      const key = monthKey(receipt.transactionDate || receipt.receivedOn || receipt.receiptDate);
      if (!key) continue;
      const point = byMonth.get(key) || { month: key, income: 0, expenses: 0 };
      point.income += Number(receipt.amountPaid ?? receipt.amount) || 0;
      byMonth.set(key, point);
    }
    for (const expense of expenses as any[]) {
      if (String(expense.status || '').toLowerCase() !== 'approved' || !inRange(expense.date, startDate, endDate)) continue;
      const key = monthKey(expense.date);
      if (!key) continue;
      const value = Number(expense.amount) || 0;
      const point = byMonth.get(key) || { month: key, income: 0, expenses: 0 };
      point.expenses += value;
      byMonth.set(key, point);
      const head = String(expense.budgetHeadName || expense.category || 'Unclassified');
      byHead.set(head, (byHead.get(head) || 0) + value);
    }
    for (const student of students as any[]) {
      if (student.status && !['active', 'enrolled'].includes(String(student.status).toLowerCase())) continue;
      const className = String(student.className || student.class || student.grade || '').trim();
      if (className) byClass.set(className, (byClass.get(className) || 0) + 1);
    }
    return {
      monthly: Array.from(byMonth.values()).sort((a, b) => a.month.localeCompare(b.month)),
      expenseHeads: Array.from(byHead, ([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value).slice(0, 6),
      classes: Array.from(byClass, ([name, count]) => ({ name, count })).sort((a, b) => a.name.localeCompare(b.name)).slice(0, 18),
    };
  }, [expenses, studentReceipts, students, startDate, endDate]);

  const toggle = (key: keyof typeof visible) => {
    setVisible((current) => {
      const next = { ...current, [key]: !current[key] };
      try { localStorage.setItem(WIDGETS_KEY, JSON.stringify(next)); } catch { /* Preference remains active for this session. */ }
      return next;
    });
  };

  const exportExcel = () => {
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(analytics.monthly), 'Income and expenses');
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(analytics.expenseHeads), 'Expense heads');
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(analytics.classes), 'Student strength');
    XLSX.writeFile(workbook, `SGPC-Dashboard-${startDate}-to-${endDate}.xlsx`);
  };

  return (
    <section className="space-y-3 pt-5" aria-label="Live institutional analytics">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><h2 className="text-lg font-black text-foreground">Live financial and institutional trends</h2><p className="text-xs text-muted-foreground">Using records already loaded for the selected institution and date range.</p></div>
        <div className="flex items-center gap-2">
          <details className="relative"><summary className="list-none cursor-pointer"><Button type="button" variant="outline" size="sm" className="gap-1.5"><Eye className="h-3.5 w-3.5" />Widgets</Button></summary>
            <div className="absolute right-0 z-20 mt-1 grid min-w-44 gap-1 rounded-xl border bg-popover p-2 text-popover-foreground shadow-xl">
              {(['trends', 'expenses', 'students'] as const).map((key) => <button key={key} type="button" onClick={() => toggle(key)} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs hover:bg-muted">{visible[key] ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}{key === 'trends' ? 'Income and expenses' : key === 'expenses' ? 'Expense heads' : 'Class strength'}</button>)}
            </div>
          </details>
          <Button type="button" variant="outline" size="sm" onClick={exportExcel} className="gap-1.5"><Download className="h-3.5 w-3.5" />Export Excel</Button>
        </div>
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        {visible.trends && <Card><CardHeader className="pb-1"><CardTitle className="text-sm">Monthly fee income and approved expenses</CardTitle></CardHeader><CardContent className="h-64">
          {analytics.monthly.length ? <ResponsiveContainer width="100%" height="100%"><LineChart data={analytics.monthly}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="month" /><YAxis /><Tooltip formatter={(value: number) => `₹${Number(value).toLocaleString('en-IN')}`} /><Legend /><Line type="monotone" dataKey="income" name="Fee income" stroke="#2563eb" strokeWidth={2} /><Line type="monotone" dataKey="expenses" name="Approved expenses" stroke="#dc2626" strokeWidth={2} /></LineChart></ResponsiveContainer> : <EmptyChart />}
        </CardContent></Card>}
        {visible.expenses && <Card><CardHeader className="pb-1"><CardTitle className="text-sm">Approved expenses by budget head</CardTitle></CardHeader><CardContent className="h-64">
          {analytics.expenseHeads.length ? <ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={analytics.expenseHeads} dataKey="value" nameKey="name" outerRadius={82} label={({ name }) => name}>{analytics.expenseHeads.map((entry, index) => <Cell key={entry.name} fill={COLORS[index % COLORS.length]} />)}</Pie><Tooltip formatter={(value: number) => `₹${Number(value).toLocaleString('en-IN')}`} /></PieChart></ResponsiveContainer> : <EmptyChart />}
        </CardContent></Card>}
        {visible.students && <Card><CardHeader className="pb-1"><CardTitle className="text-sm">Currently enrolled students by class</CardTitle></CardHeader><CardContent className="h-64">
          {analytics.classes.length ? <ResponsiveContainer width="100%" height="100%"><BarChart data={analytics.classes}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="name" /><YAxis allowDecimals={false} /><Tooltip /><Bar dataKey="count" name="Students" fill="#0f766e" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer> : <EmptyChart />}
        </CardContent></Card>}
      </div>
    </section>
  );
}

function EmptyChart() {
  return <div className="flex h-full items-center justify-center rounded-lg border border-dashed text-xs text-slate-500">No matching institutional data for this range.</div>;
}
