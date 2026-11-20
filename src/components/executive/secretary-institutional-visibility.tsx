'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

/** Secretary-wide, read-only visibility. All records are sourced from existing ERP stores. */
export function SecretaryInstitutionalVisibility() {
  const { branches = [], approvalRequests = [], employees = [] } = useData();
  const [search, setSearch] = React.useState('');
  const [branchId, setBranchId] = React.useState('all');

  const branchNames = React.useMemo(() => {
    const map = new Map<string, string>();
    branches.forEach((b: any) => {
      const name = String(b.branchName || b.name || b.id);
      [b.id, b.branchId, b.branchCode].filter(Boolean).forEach((id: string) => map.set(String(id), name));
    });
    return map;
  }, [branches]);

  const matches = (record: any) => {
    const branch = String(record.branchId || record.branchUid || '');
    if (branchId !== 'all' && branch !== branchId) return false;
    if (!search.trim()) return true;
    return [record.name, record.referenceTitle, record.referenceId, record.requestedByName,
      record.employeeId, branchNames.get(branch), record.module]
      .some(value => String(value || '').toLowerCase().includes(search.toLowerCase()));
  };

  const approvals = React.useMemo(
    () => approvalRequests.filter(matches),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [approvalRequests, branchId, search, branchNames],
  );
  const staff = React.useMemo(
    () => employees.filter(matches),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [employees, branchId, search, branchNames],
  );

  const auditorActions = approvals.filter((request: any) =>
    Boolean(request.adminApprovedAt) ||
    (request.history || []).some((entry: any) =>
      /admin|auditor/i.test(String(entry.stepRole || entry.role || ''))
    )
  );

  const exportCsv = (filename: string, headers: string[], rows: unknown[][]) => {
    const quote = (value: unknown) => '"' + String(value ?? '').replace(/"/g, '""') + '"';
    const csv = [headers, ...rows].map(row => row.map(quote).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  return (
    <Card className="border-indigo-200">
      <CardHeader>
        <CardTitle>All-Branch Visibility & Staff Workload</CardTitle>
        <CardDescription>
          Read-only institutional oversight, including Auditor decisions and recorded staff duties.
          Staff activity is shown only when supported by actual ERP records.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <Input aria-label="Search institution, staff or approval" placeholder="Search branch, staff or approval" value={search} onChange={e => setSearch(e.target.value)} className="max-w-xs" />
          <select aria-label="Filter institution" className="h-10 rounded-md border bg-background px-3 text-sm" value={branchId} onChange={e => setBranchId(e.target.value)}>
            <option value="all">All institutions</option>
            {Array.from(branchNames.entries()).filter(([id]) => branches.some((b: any) => String(b.id) === id)).map(([id, name]) =>
              <option key={id} value={id}>{name}</option>
            )}
          </select>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
          <div className="rounded-md border p-3"><div className="text-xs text-muted-foreground">Approval records</div><div className="text-xl font-semibold">{approvals.length}</div></div>
          <div className="rounded-md border p-3"><div className="text-xs text-muted-foreground">Auditor-reviewed requests</div><div className="text-xl font-semibold">{auditorActions.length}</div></div>
          <div className="rounded-md border p-3"><div className="text-xs text-muted-foreground">Staff records</div><div className="text-xl font-semibold">{staff.length}</div></div>
        </div>
        <Tabs defaultValue="approvals">
          <TabsList className="flex flex-wrap h-auto">
            <TabsTrigger value="approvals">All approval history</TabsTrigger>
            <TabsTrigger value="workload">Staff duties & workload</TabsTrigger>
          </TabsList>
          <TabsContent value="approvals" className="space-y-3">
            <button className="rounded-md border px-3 py-2 text-sm" onClick={() => exportCsv('secretary-approval-oversight.csv',
              ['Branch', 'Reference', 'Module', 'Status', 'Requested by', 'Auditor reviewed'],
              approvals.map((r: any) => [branchNames.get(r.branchId) || r.branchId, r.referenceTitle || r.referenceId, r.module, r.status, r.requestedByName,
                Boolean(r.adminApprovedAt) || (r.history || []).some((h: any) => /admin|auditor/i.test(String(h.stepRole || h.role || '')))]))}>
              Export approvals CSV
            </button>
            <div className="overflow-x-auto">
              <Table><TableHeader><TableRow><TableHead>Institution</TableHead><TableHead>Request</TableHead><TableHead>Module</TableHead><TableHead>Status</TableHead><TableHead>Auditor</TableHead></TableRow></TableHeader>
                <TableBody>{approvals.slice(0, 200).map((r: any) => <TableRow key={r.id}>
                  <TableCell>{branchNames.get(r.branchId) || r.branchId || 'Unassigned'}</TableCell>
                  <TableCell>{r.referenceTitle || r.referenceId || r.id}</TableCell><TableCell>{r.module}</TableCell>
                  <TableCell><Badge variant="outline">{r.status}</Badge></TableCell>
                  <TableCell>{Boolean(r.adminApprovedAt) || (r.history || []).some((h: any) => /admin|auditor/i.test(String(h.stepRole || h.role || ''))) ? 'Reviewed' : 'Not recorded'}</TableCell>
                </TableRow>)}</TableBody>
              </Table>
            </div>
            {approvals.length > 200 && <p className="text-xs text-muted-foreground">Showing first 200 records. Export CSV for all filtered records.</p>}
          </TabsContent>
          <TabsContent value="workload" className="space-y-3">
            <button className="rounded-md border px-3 py-2 text-sm" onClick={() => exportCsv('secretary-staff-duties.csv',
              ['Institution', 'Staff', 'Employee ID', 'Faculty', 'Assigned duties'],
              staff.map((e: any) => [branchNames.get(e.branchId) || e.branchId, e.name, e.employeeId, e.facultyType, JSON.stringify(e.assignedDuties || {})]))}>
              Export staff CSV
            </button>
            <div className="overflow-x-auto">
              <Table><TableHeader><TableRow><TableHead>Institution</TableHead><TableHead>Staff</TableHead><TableHead>Faculty</TableHead><TableHead>Assigned duties</TableHead></TableRow></TableHeader>
                <TableBody>{staff.slice(0, 200).map((e: any) => <TableRow key={e.id}>
                  <TableCell>{branchNames.get(e.branchId) || e.branchId || 'Unassigned'}</TableCell>
                  <TableCell>{e.name || e.employeeId || e.id}</TableCell><TableCell>{e.facultyType || 'Not specified'}</TableCell>
                  <TableCell className="max-w-xs break-words text-xs">{e.assignedDuties && Object.keys(e.assignedDuties).length ? Object.entries(e.assignedDuties).filter(([, enabled]) => Boolean(enabled)).map(([duty]) => duty).join(', ') || 'No active duties' : 'Not recorded'}</TableCell>
                </TableRow>)}</TableBody>
              </Table>
            </div>
            <p className="text-xs text-muted-foreground">Assigned duties are not proof of completed work. Period counts, classroom activity and verified attendance require their respective academic and attendance records.</p>
            {staff.length > 200 && <p className="text-xs text-muted-foreground">Showing first 200 records. Export CSV for all filtered records.</p>}
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
}
