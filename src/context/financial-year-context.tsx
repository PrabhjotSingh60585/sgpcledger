'use client';

import * as React from 'react';
import { CalendarRange } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

type FinancialYearContextValue = {
  selectedFinancialYear: string;
  setSelectedFinancialYear: (year: string) => void;
  financialYearStartDate: string | null;
  financialYearEndDate: string | null;
  isDateInSelectedFinancialYear: (date?: string | Date | null) => boolean;
};

export const financialYearStorageKey = (uid: string) => 'sgpc_selected_financial_year_v2:' + uid;
const FinancialYearContext = React.createContext<FinancialYearContextValue | null>(null);

export function getCurrentFinancialYear(): string {
  const now = new Date();
  const start = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
  return `${start}-${start + 1}`;
}

/**
 * Returns a list of supported financial years including the current year,
 * 1-2 future planning years, and at least 10 previous historical years.
 */
export function getSupportedFinancialYears(options?: { includeAll?: boolean; pastYears?: number; futureYears?: number }): string[] {
  const currentStart = Number(getCurrentFinancialYear().slice(0, 4));
  const pastYears = options?.pastYears ?? 12; // default 12 years back (covers 10+ previous years)
  const futureYears = options?.futureYears ?? 2; // up to 2 years ahead

  const years: string[] = [];
  if (options?.includeAll) {
    years.push('ALL');
  }

  for (let offset = futureYears; offset >= -pastYears; offset--) {
    const start = currentStart + offset;
    years.push(`${start}-${start + 1}`);
  }

  return years;
}

export function getFinancialYearBounds(year: string): { start: string; end: string } | null {
  if (year === 'ALL') return null;
  const match = /^(\d{4})-(\d{4})$/.exec(year);
  if (!match || Number(match[2]) !== Number(match[1]) + 1) return null;
  return { start: `${match[1]}-04-01`, end: `${match[2]}-03-31` };
}

export function FinancialYearProvider({ children, initialFinancialYear, uid }: { children: React.ReactNode; initialFinancialYear?: string | null; uid?: string }) {
  const storageKey = uid ? financialYearStorageKey(uid) : null;
  const [selectedFinancialYear, setSelectedFinancialYearState] = React.useState<string>(() => {
    if (initialFinancialYear && (initialFinancialYear === 'ALL' || getFinancialYearBounds(initialFinancialYear))) {
      return initialFinancialYear;
    }
    return getCurrentFinancialYear();
  });

  // Keep state synchronized with profile's defaultFinancialYear whenever set or updated
  React.useEffect(() => {
    if (initialFinancialYear && (initialFinancialYear === 'ALL' || getFinancialYearBounds(initialFinancialYear))) {
      setSelectedFinancialYearState(initialFinancialYear);
      try { if (storageKey) window.localStorage.setItem(storageKey, initialFinancialYear); } catch {}
    }
  }, [initialFinancialYear, storageKey]);

  React.useEffect(() => {
    try {
      const saved = storageKey && window.localStorage.getItem(storageKey);
      if (!initialFinancialYear && saved && (saved === 'ALL' || getFinancialYearBounds(saved))) {
        setSelectedFinancialYearState(saved);
      }
    } catch { /* Storage can be unavailable in private browsing. */ }
    const sync = (event: StorageEvent) => {
      if (!storageKey || event.key !== storageKey || !event.newValue) return;
      if (event.newValue === 'ALL' || getFinancialYearBounds(event.newValue)) setSelectedFinancialYearState(event.newValue);
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, [initialFinancialYear, storageKey]);

  const setSelectedFinancialYear = React.useCallback((year: string) => {
    if (year !== 'ALL' && !getFinancialYearBounds(year)) return;
    setSelectedFinancialYearState(year);
    try { if (storageKey) window.localStorage.setItem(storageKey, year); } catch { /* Keep in-memory selection. */ }
    window.dispatchEvent(new CustomEvent('sgpc:financial-year-changed', { detail: { year } }));
  }, [storageKey]);

  const bounds = React.useMemo(() => getFinancialYearBounds(selectedFinancialYear), [selectedFinancialYear]);
  const isDateInSelectedFinancialYear = React.useCallback((value?: string | Date | null) => {
    if (selectedFinancialYear === 'ALL') return true;
    if (!value) return false;
    const formattedDate = value instanceof Date
      ? `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`
      : String(value).slice(0, 10);
    return Boolean(bounds && /^\d{4}-\d{2}-\d{2}$/.test(formattedDate) && formattedDate >= bounds.start && formattedDate <= bounds.end);
  }, [bounds, selectedFinancialYear]);

  const value = React.useMemo(() => ({
    selectedFinancialYear,
    setSelectedFinancialYear,
    financialYearStartDate: bounds?.start ?? null,
    financialYearEndDate: bounds?.end ?? null,
    isDateInSelectedFinancialYear,
  }), [selectedFinancialYear, setSelectedFinancialYear, bounds, isDateInSelectedFinancialYear]);

  return <FinancialYearContext.Provider value={value}>{children}</FinancialYearContext.Provider>;
}

export function useFinancialYear() {
  const context = React.useContext(FinancialYearContext);
  if (!context) throw new Error('useFinancialYear must be used inside FinancialYearProvider');
  return context;
}

export function FinancialYearSelector({
  compact = false,
  showDateRange = false,
}: {
  compact?: boolean;
  showDateRange?: boolean;
} = {}) {
  const { selectedFinancialYear, setSelectedFinancialYear } = useFinancialYear();
  const currentStart = Number(getCurrentFinancialYear().slice(0, 4));
  const options = ['ALL', ...Array.from({ length: 15 }, (_, index) => {
    const start = currentStart - index;
    return `${start}-${start + 1}`;
  })];

  const bounds = showDateRange && selectedFinancialYear !== 'ALL' ? getFinancialYearBounds(selectedFinancialYear) : null;
  const dateRangeLabel = bounds ? `${bounds.start} to ${bounds.end}` : 'All Dates (Full Range)';

  return (
    <div
      className={
        compact
          ? 'no-print inline-flex items-center gap-1.5'
          : 'no-print flex items-center gap-2 rounded-xl border bg-card/80 px-2.5 py-1 shadow-sm'
      }
    >
      <CalendarRange className="h-3.5 w-3.5 shrink-0 text-primary" />
      <div className="flex flex-col text-left">
        <div className="flex items-center gap-1">
          <span className="hidden text-[10px] font-bold text-muted-foreground uppercase tracking-wider sm:inline">FY:</span>
          <Select value={selectedFinancialYear} onValueChange={setSelectedFinancialYear}>
            <SelectTrigger
              className={
                compact
                  ? 'h-6 w-[108px] border-0 bg-transparent p-0 text-xs font-bold text-slate-900 dark:text-slate-100 shadow-none focus:ring-0'
                  : 'h-7 w-[118px] border-0 bg-transparent p-0 text-xs font-bold text-slate-900 dark:text-slate-100 shadow-none focus:ring-0'
              }
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent align="end">
              {options.map((year) => (
                <SelectItem key={year} value={year} className="text-xs">
                  <span className="font-bold">{year === 'ALL' ? 'All financial years' : `FY ${year.slice(0, 4)}-${year.slice(-2)}`}</span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {showDateRange && (
          <span className="text-[10px] font-mono font-medium text-slate-500 hidden sm:inline" title="Active Financial Year Date Bounds">
            {dateRangeLabel}
          </span>
        )}
      </div>
    </div>
  );
}
