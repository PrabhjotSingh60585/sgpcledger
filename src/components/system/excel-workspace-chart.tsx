'use client';

import { X } from 'lucide-react';
import {
  Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';

export interface WorkbookChartData { name: string; value: number }

const COLORS = ['#047857', '#0369a1', '#a16207', '#7e22ce', '#be123c', '#0f766e'];

export function WorkbookChart({ type, data, onClose }: {
  type: 'bar' | 'line' | 'pie';
  data: WorkbookChartData[];
  onClose: () => void;
}) {
  const usable = type !== 'pie' || (data.every(({ value }) => value >= 0) && data.some(({ value }) => value > 0));
  const hasData = data.length > 0 && usable;
  return (
    <aside aria-label={`${type} chart`} className="flex w-[min(36%,28rem)] min-w-44 shrink-0 flex-col overflow-y-auto border-l border-slate-300 bg-white">
      <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-3 py-2">
        <h3 className="text-xs font-semibold capitalize">{type} chart</h3>
        <button type="button" aria-label="Hide chart" className="rounded p-1 text-slate-600 hover:bg-slate-100 focus-visible:outline-emerald-600" onClick={onClose}><X size={14} /></button>
      </div>
      {hasData ? (
        <div className="h-[270px] shrink-0 px-1 py-3">
          <ResponsiveContainer width="100%" height="100%">
            {type === 'pie' ? (
              <PieChart>
                <Pie data={data} dataKey="value" nameKey="name" outerRadius="75%" isAnimationActive={false}>
                  {data.map((_, index) => <Cell key={index} fill={COLORS[index % COLORS.length]} />)}
                </Pie>
                <Tooltip />
              </PieChart>
            ) : type === 'line' ? (
              <LineChart data={data} margin={{ right: 12, left: 6 }}>
                <CartesianGrid stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 10 }} minTickGap={12} />
                <YAxis width={52} tick={{ fontSize: 10 }} />
                <Tooltip />
                <Line type="linear" dataKey="value" stroke={COLORS[0]} strokeWidth={2} dot={false} isAnimationActive={false} />
              </LineChart>
            ) : (
              <BarChart data={data} margin={{ right: 12, left: 6 }}>
                <CartesianGrid stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 10 }} minTickGap={12} />
                <YAxis width={52} tick={{ fontSize: 10 }} />
                <Tooltip />
                <Bar dataKey="value" fill={COLORS[0]} isAnimationActive={false} />
              </BarChart>
            )}
          </ResponsiveContainer>
        </div>
      ) : <p className="p-3 text-xs text-slate-600">{usable ? 'The selected values column has no numbers.' : 'A pie chart needs non-negative values and at least one positive value.'}</p>}
      {hasData && <p className="border-t border-slate-200 px-3 py-2 text-xs text-slate-600">Chart preview · XLSX saves the source cells.</p>}
    </aside>
  );
}
