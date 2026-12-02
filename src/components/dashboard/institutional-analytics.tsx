'use client';

import * as React from 'react';

import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useData } from '@/context/data-context';
import { useFinancialYear } from '@/context/financial-year-context';
import { getInstitutionalMetrics, type DashboardChart } from './institutional-metrics';
import type { GatewayCommand } from '@/lib/desktop-command-registry';
import { Button } from '@/components/ui/button';
import { Download } from 'lucide-react';

const COLORS = ['#2563eb', '#0f766e', '#d97706', '#7c3aed', '#db2777', '#64748b'];
const money = (value: number) => `₹${Number(value).toLocaleString('en-IN')}`;

export default function InstitutionalAnalytics({ commands }: { commands: GatewayCommand[] }) {
  const data = useData();
  const { selectedFinancialYear, financialYearStartDate, financialYearEndDate } = useFinancialYear();
  const portal = String(data.currentUserRole || '').toLowerCase();
  const central = ['admin', 'superadmin', 'executive', 'auditor'].includes(portal) || data.isExecutive || data.isHeadOffice || data.isSuperAdmin;
  const branchOptions = (data.branches || []).map((branch: any) => ({ id: String(branch.id || branch.branchId || ''), label: String(branch.branchName || branch.name || branch.branchCode || branch.id || '') })).filter((branch) => branch.id && branch.label);
  const [branch, setBranch] = React.useState(data.selectedUserIdForAdmin || data.currentBranchId || data.currentUserProfile?.branchId || '');
  React.useEffect(() => setBranch(data.selectedUserIdForAdmin || data.currentBranchId || data.currentUserProfile?.branchId || ''), [data.selectedUserIdForAdmin, data.currentBranchId, data.currentUserProfile?.branchId]);
  const [dates, setDates] = React.useState({from:'',to:''});
  React.useEffect(() => setDates({from:'',to:''}), [selectedFinancialYear]);
  const [compact, setCompact] = React.useState(false);
  const [showCharts, setShowCharts] = React.useState(true);
  const key = data.currentUser?.uid ? 'sgpc:analytics-layout:' + data.currentUser.uid : '';
  React.useEffect(() => {
    try { const saved = JSON.parse(localStorage.getItem(key) || '{}'); setCompact(saved.compact === true); setShowCharts(saved.charts !== false); } catch { setCompact(false); setShowCharts(true); }
  }, [key]);
  function layout(compact: boolean, charts: boolean) {
    setCompact(compact); setShowCharts(charts);
    if(key) try {localStorage.setItem(key,JSON.stringify({compact,charts}));} catch {}
  }
  const start = dates.from || financialYearStartDate || `${new Date().getFullYear()}-04-01`;
  const end = dates.to || financialYearEndDate || new Date().toISOString().slice(0, 10);
  const result = React.useMemo(() => branch ? getInstitutionalMetrics(data, commands, branch, start, end, selectedFinancialYear === 'ALL' ? start.slice(0, 4) : selectedFinancialYear) : null,
    [data, commands, branch, start, end, selectedFinancialYear]);

  const exportWorkbook = async () => {
    const XLSX = await import('xlsx');
    if (!result) return;
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(result.metrics.map(({ label, value, detail }) => ({ Metric: label, Value: value ?? '', Detail: detail }))), 'Dashboard metrics');
    for (const chart of result.charts) XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(chart.rows), chart.title.slice(0, 31));
    XLSX.writeFile(workbook, `SGPC-Institutional-Analytics-${start}-to-${end}.xlsx`);
  };

  return (
    <section className="space-y-4 rounded-2xl border bg-card p-4" aria-label="Institutional analytics">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h2 className="font-bold">Live institutional analytics</h2><p className="text-xs text-muted-foreground">Authorised records for the selected branch and financial year.</p></div>
        <div className="flex items-center gap-2">
          {central && <Select value={branch || undefined} onValueChange={setBranch}><SelectTrigger className="w-56"><SelectValue placeholder="Choose an institution" /></SelectTrigger><SelectContent>{branchOptions.map((item) => <SelectItem key={item.id} value={item.id}>{item.label}</SelectItem>)}</SelectContent></Select>}
          <Button type="button" size="sm" variant="outline" onClick={exportWorkbook} disabled={!result} className="gap-2"><Download className="h-4 w-4" />Export Excel</Button>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3 text-xs">
        <label>From <input type="date" value={start} max={end} onChange={e => setDates({...dates,from:e.target.value})}/></label>
        <label>To <input type="date" min={start} value={end} onChange={e => setDates({...dates,to:e.target.value})}/></label>
        <label><input type="checkbox" checked={showCharts} onChange={e => layout(compact,e.target.checked)}/> Charts</label>
        <label><input type="checkbox" checked={compact} onChange={e => layout(e.target.checked,showCharts)}/> Compact cards</label>
        <button onClick={() => {layout(false,true);setDates({from:'',to:''});}}>Reset</button>
      </div>
      {!result ? <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">Choose an authorised institution to view its analytics.</p> : <>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{result.metrics.map((metric) => <a key={metric.label} href={metric.path} className="rounded-xl border p-3 transition hover:border-primary/40 hover:bg-muted/40"><div className="text-xs text-muted-foreground">{metric.label}</div><div className="mt-1 text-xl font-black tabular-nums">{metric.value == null ? '—' : metric.money ? money(metric.value) : metric.label === 'Staff Attendance' ? `${metric.value}%` : metric.value.toLocaleString('en-IN')}</div>{!compact && <div className="mt-1 text-[11px] text-muted-foreground">{metric.detail}</div>}</a>)}</div>
        <div className="grid gap-4 xl:grid-cols-2">{showCharts && result.charts.map((chart) => <ChartCard key={chart.id} chart={chart} />)}</div>
        {result.lastBankSync && <p className="text-[11px] text-muted-foreground">Last successful bank synchronisation: {new Date(result.lastBankSync).toLocaleString()}</p>}
      </>}
    </section>
  );
}

function ChartCard({ chart }: { chart: DashboardChart }) {
  const isPie = chart.kind === 'pie' || chart.kind === 'donut';
  const total = isPie
    ? chart.rows.reduce((sum, row) => sum + Number(row[chart.series[0]] || 0), 0)
    : 0;

  return <article className="rounded-xl border p-3.5 bg-card/60"><div className="mb-2 flex items-center justify-between gap-2"><h3 className="text-sm font-semibold"><a href={chart.path} className="hover:underline">{chart.title}</a></h3><span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-semibold uppercase text-muted-foreground">{chart.kind}</span></div>{chart.rows.length ? <div className="space-y-2"><div className="h-64">
    <ResponsiveContainer width="100%" height="100%">
      {isPie ? <PieChart><Pie data={chart.rows} dataKey={chart.series[0]} nameKey="name" outerRadius={80} innerRadius={chart.kind === 'donut' ? 44 : 0} label={({ name, percent }) => `${String(name).slice(0, 14)} ${(percent * 100).toFixed(0)}%`}>{chart.rows.map((row, index) => <Cell key={`${row.name}-${index}`} fill={COLORS[index % COLORS.length]} />)}</Pie><Tooltip formatter={(value: number) => chart.unit === 'INR' ? money(value) : Number(value).toLocaleString('en-IN')} /><Legend wrapperStyle={{ fontSize: '11px' }} /></PieChart>
        : chart.kind === 'line' ? <LineChart data={chart.rows}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="name" tick={{ fontSize: 11 }} /><YAxis tick={{ fontSize: 11 }} /><Tooltip formatter={(value: number) => chart.unit === 'INR' ? money(value) : value} /><Legend wrapperStyle={{ fontSize: '11px' }} />{chart.series.map((series, index) => <Line key={series} dataKey={series} stroke={COLORS[index % COLORS.length]} strokeWidth={2} />)}</LineChart>
          : chart.kind === 'area' ? <AreaChart data={chart.rows}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="name" tick={{ fontSize: 11 }} /><YAxis tick={{ fontSize: 11 }} /><Tooltip formatter={(value: number) => chart.unit === 'INR' ? money(value) : value} /><Legend wrapperStyle={{ fontSize: '11px' }} />{chart.series.map((series, index) => <Area key={series} dataKey={series} stroke={COLORS[index % COLORS.length]} fill={COLORS[index % COLORS.length]} fillOpacity={0.18} />)}</AreaChart>
            : <BarChart data={chart.rows}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="name" tick={{ fontSize: 11 }} /><YAxis tick={{ fontSize: 11 }} /><Tooltip formatter={(value: number) => chart.unit === 'INR' ? money(value) : value} /><Legend wrapperStyle={{ fontSize: '11px' }} />{chart.series.map((series, index) => <Bar key={series} dataKey={series} fill={COLORS[index % COLORS.length]} />)}</BarChart>}
    </ResponsiveContainer>
  </div>{isPie && total > 0 && <div className="grid grid-cols-2 gap-1.5 border-t pt-2 text-[11px]">{chart.rows.slice(0, 6).map((row, index) => { const val = Number(row[chart.series[0]] || 0); return <div key={`${row.name}-sum-${index}`} className="flex items-center justify-between gap-2 rounded bg-muted/40 px-2 py-1"><span className="flex items-center gap-1.5 truncate"><span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: COLORS[index % COLORS.length] }} />{row.name}</span><span className="font-mono font-semibold shrink-0">{chart.unit === 'INR' ? money(val) : val.toLocaleString('en-IN')}</span></div>; })}</div>}</div> : <div className="flex h-64 items-center justify-center rounded-lg border border-dashed text-xs text-muted-foreground">No matching data for this period.</div>}</article>;
}
