'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useData } from '@/context/data-context';
import { useFinancialYear } from '@/context/financial-year-context';
import { unresolvedPunch, verifiedPunchReview } from '@/lib/attendance-punch-review';
import { getAdminSlide } from '@/lib/admin-slides';
import type { BiometricRecord } from '@/lib/types';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

export function AdminAttendanceReview() {
  const { biometricData, currentBranchId, selectedUserIdForAdmin, getEntityName, employees, branches, setSelectedUserIdForAdmin } = useData();
  const { selectedFinancialYear, isDateInSelectedFinancialYear } = useFinancialYear();
  const params = useSearchParams();
  const router = useRouter();
  const tab = params.get('tab');
  const [search, setSearch] = useState('');
  const [limit, setLimit] = useState(100);
  const slide = getAdminSlide('/dashboard/attendance')!;
  // Aggregate data loses the branch for each punch, so never infer it from an employee ID.
  if (!selectedUserIdForAdmin || !currentBranchId) {
    return (
      <section className="space-y-3">
        <h1 className="text-xl font-bold">{slide.titleEn}</h1>
        <p>Select one institution to review attendance. Combined logs cannot identify the source institution for each punch.</p>
        <select aria-label="Institution" className="max-w-full rounded-md border bg-background p-2" value=""
          onChange={e => setSelectedUserIdForAdmin(e.target.value || null)}>
          <option value="" disabled>Select institution</option>
          {branches.map(b => <option key={b.id} value={b.branchId || b.id}>{b.name || b.branchName || b.id}</option>)}
        </select>
      </section>
    );
  }
  if (!biometricData || biometricData.branchId !== currentBranchId || !Array.isArray(biometricData.data)) {
    return (
      <div>
        <p role="status">No verified biometric source available for {getEntityName(currentBranchId)}.</p>
        <button className="text-primary underline" onClick={() => setSelectedUserIdForAdmin(null)}>Change institution</button>
      </div>
    );
  }
  const annual = biometricData.data.filter(r => /^\d{4}-\d{2}-\d{2}$/.test(r.date) && isDateInSelectedFinancialYear(r.date));
  const months = Array.from(new Set(annual.map(r => r.date.slice(0, 7)))).sort().reverse();
  const month = params.get('month') || months[0];
  const staff = new Set(employees.filter(e => e.branchId === currentBranchId).map(e => e.id));
  const issue = (r: BiometricRecord) => unresolvedPunch(r) || (!staff.has(r.employeeId) ? 'Staff ID not matched' : '');
  const rows = annual.filter(r => r.date.slice(0, 7) === month &&
    (r.name + ' ' + r.employeeId).toLowerCase().includes(search.trim().toLowerCase()) &&
    (tab !== 'exceptions' || issue(r)));
  const byEmployee = new Map<string, BiometricRecord[]>();
  for (const row of rows) {
    const key = row.employeeId || row.sourceBiometricId || row.name;
    const list = byEmployee.get(key) ?? [];
    list.push(row);
    byEmployee.set(key, list);
  }
  const dates = Array.from(new Set(rows.map(r => r.date))).sort();
  const sheet = tab === 'sheet';
  const logs = tab === 'logs' || tab === 'exceptions';
  const matrix = tab === 'detailed-report';
  const count = logs ? rows.length : byEmployee.size;
  return (
    <section className="space-y-4">
      <h1 className="text-xl font-bold">{slide.titleEn}</h1>
      <button className="text-primary underline" onClick={() => setSelectedUserIdForAdmin(null)}>Change institution</button>
      <p className="text-sm text-muted-foreground">
        Read-only biometric records · {getEntityName(currentBranchId)} · FY {selectedFinancialYear} ·
        Source update {biometricData.updatedAt || 'unknown'}. Only recorded dates are shown. Missing records do not establish absence.
      </p>
      <nav className="flex flex-wrap gap-3 text-sm" aria-label="Attendance views">
        {slide.tabs.map(({ titleEn, href }) => {
          if (!href) return null;
          const target = new URL(href, 'https://ledger.invalid');
          const local = target.pathname === slide.href;
          if (local && month) target.searchParams.set('month', month);
          const active = local && target.searchParams.get('tab') === tab;
          return <Link key={href} href={target.pathname + target.search} aria-current={active ? 'page' : undefined}
            className={active ? 'font-bold text-primary underline underline-offset-4' : 'hover:underline'}>{sheet && active ? 'Interactive Sheet' : titleEn.split(' (')[0]}</Link>;
        })}
      </nav>
      <div className="flex flex-wrap items-center gap-3">
        <select aria-label="Attendance month" className="rounded-md border bg-background p-2" value={month || ''}
          onChange={e => {
            const next = new URLSearchParams(params.toString());
            next.set('month', e.target.value);
            router.replace(slide.href + '?' + next.toString(), { scroll: false });
          }}>
          {!months.includes(month) && <option value={month || ''}>No records for this month</option>}
          {months.map(m => <option key={m}>{m}</option>)}
        </select>
        <Input type="search" aria-label="Find staff" placeholder="Name or staff ID" className="max-w-xs" value={search}
          onChange={e => setSearch(e.target.value)} />
      </div>
      {!count ? <p role="status">No matching records in this period.</p> : logs ? (
        <Table>
          <TableHeader><TableRow>{['Staff', 'Date', 'Arrival', 'Departure', 'Status', 'Review'].map(h => <TableHead key={h}>{h}</TableHead>)}</TableRow></TableHeader>
          <TableBody>{rows.slice(0, limit).map((r, i) => (
            <TableRow key={i}>
              <TableCell>{r.name} · {r.employeeId}</TableCell><TableCell>{r.date}</TableCell>
              <TableCell>{r.inTime || '—'}</TableCell><TableCell>{r.outTime || '—'}</TableCell>
              <TableCell>{r.status || '—'}</TableCell>
              <TableCell>{issue(r) || (verifiedPunchReview(r) ? 'Reviewed' : '—')}</TableCell>
            </TableRow>
          ))}</TableBody>
        </Table>
      ) : (
        <Table>
          <TableHeader><TableRow><TableHead>Staff</TableHead>
            {(matrix || sheet ? dates : ['Recorded days', 'Unresolved punches']).map(h => <TableHead key={h}>{matrix || sheet ? h.slice(-2) : h}</TableHead>)}
          </TableRow></TableHeader>
          <TableBody>{Array.from(byEmployee).slice(0, limit).map(([id, records]) => (
            <TableRow key={id}>
              <TableCell>{records[0].name} · {id}</TableCell>
              {matrix || sheet ? dates.map(date => (
                <TableCell key={date}>{records.filter(r => r.date === date).map((r, i) => sheet ? (
                  <details key={i}><summary className="cursor-pointer">{r.status || 'Log'}</summary>
                    {r.inTime || '—'} – {r.outTime || '—'} {issue(r)}
                  </details>
                ) : <span key={i}>{r.status || '—'} </span>)}</TableCell>
              )) : <>
                <TableCell>{new Set(records.map(r => r.date)).size}</TableCell>
                <TableCell>{records.filter(unresolvedPunch).length}</TableCell>
              </>}
            </TableRow>
          ))}</TableBody>
        </Table>
      )}
      {count > limit && <button className="text-primary underline" onClick={() => setLimit(limit + 100)}>Show more</button>}
    </section>
  );
}
