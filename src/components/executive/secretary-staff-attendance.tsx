'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Activity, Building2, Clock3, RefreshCw, Search, Users } from 'lucide-react';
import { useData } from '@/context/data-context';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

type AttendanceRecord = {
  id: string;
  branchId: string;
  branchName: string;
  employeeCode: string;
  name: string;
  designation: string;
  status: string;
  attendanceStatus: string;
  firstPunch: string;
  lastPunch: string;
  punchCount: number;
  lateMinutes: number;
  lateThreshold: string;
};

type AttendanceResponse = {
  date: string;
  refreshedAt: string;
  totalSchools: number;
  totalStaff: number;
  punchReceived: number;
  lateArrivals: number;
  unmatchedPunches: number;
  records: AttendanceRecord[];
  branches: { id: string; name: string }[];
};

function todayInLocalTime() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function SecretaryStaffAttendance() {
  const { currentUser } = useData();
  const [date, setDate] = useState(todayInLocalTime);
  const [branchId, setBranchId] = useState('ALL');
  const [search, setSearch] = useState('');
  const [data, setData] = useState<AttendanceResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async (signal?: AbortSignal) => {
    if (!currentUser) {
      setError('Sign in to view the cross-school attendance overview.');
      setLoading(false);
      return;
    }

    setRefreshing(true);
    try {
      const token = await currentUser.getIdToken();
      const params = new URLSearchParams({ date });
      if (branchId !== 'ALL') params.set('branchId', branchId);
      const response = await fetch(`/api/executive/attendance?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
        signal,
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.error || 'Unable to load attendance.');
      }
      setData(result as AttendanceResponse);
      setError(null);
    } catch (loadError: unknown) {
      if ((loadError as { name?: string; message?: string })?.name !== 'AbortError') {
        setError((loadError as { name?: string; message?: string })?.message || 'Unable to load attendance.');
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [branchId, currentUser, date]);

  useEffect(() => {
    const controller = new AbortController();
    void refresh(controller.signal);
    const timer = window.setInterval(() => void refresh(), 30_000);
    return () => {
      controller.abort();
      window.clearInterval(timer);
    };
  }, [refresh]);

  const filteredRecords = useMemo(() => {
    const query = search.trim().toLowerCase();
    return (data?.records || []).filter((record) => {
      if (!query) return true;
      return [record.name, record.employeeCode, record.designation, record.branchName]
        .some((value) => value.toLowerCase().includes(query));
    });
  }, [data?.records, search]);

  return (
    <div className="space-y-5">
      <Card className="border-indigo-200 bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900 text-white">
        <CardHeader className="gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-xl">
              <Activity className="h-5 w-5 text-cyan-300" />
              School Staff & Live Attendance
            </CardTitle>
            <CardDescription className="mt-1 max-w-2xl text-slate-300">
              Branch-scoped ADMS punches across registered schools. The view refreshes every 30 seconds; late arrivals use each school’s configured arrival cutoff.
            </CardDescription>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input type="date" value={date} onChange={(event) => setDate(event.target.value)} className="w-full border-slate-600 bg-slate-900 text-white sm:w-40" />
            <Select value={branchId} onValueChange={setBranchId}>
              <SelectTrigger className="w-full border-slate-600 bg-slate-900 text-white sm:w-64">
                <SelectValue placeholder="All schools" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All schools</SelectItem>
                {(data?.branches || []).map((branch) => (
                  <SelectItem key={branch.id} value={branch.id}>{branch.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button variant="secondary" onClick={() => void refresh()} disabled={refreshing} className="gap-2">
              <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
          </div>
        </CardHeader>
      </Card>

      {error && (
        <Card className="border-rose-200 bg-rose-50">
          <CardContent className="flex items-center justify-between gap-3 p-4 text-sm text-rose-900">
            <span>{error}</span>
            <Button variant="outline" size="sm" onClick={() => void refresh()}>Retry</Button>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { title: 'Schools in scope', value: data?.totalSchools ?? '—', icon: Building2, tone: 'text-indigo-700 bg-indigo-50' },
          { title: 'Staff directory', value: data?.totalStaff ?? '—', icon: Users, tone: 'text-sky-700 bg-sky-50' },
          { title: 'Late arrivals', value: data?.lateArrivals ?? '—', icon: Clock3, tone: 'text-rose-700 bg-rose-50' },
          { title: 'Punches received', value: data?.punchReceived ?? '—', icon: Activity, tone: 'text-emerald-700 bg-emerald-50' },
        ].map((metric) => (
          <Card key={metric.title}>
            <CardContent className="flex items-center gap-3 p-4">
              <span className={`rounded-xl p-2 ${metric.tone}`}><metric.icon className="h-5 w-5" /></span>
              <div>
                <p className="text-xs font-semibold text-muted-foreground">{metric.title}</p>
                <p className="text-2xl font-black">{loading ? '…' : metric.value}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader className="gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="text-base">Staff directory and first-punch review</CardTitle>
            <CardDescription>
              “No punch received” is a data status, not an absence determination. Confirm leave, holidays, and device connectivity before action.
              {data?.refreshedAt && ` Last updated ${new Date(data.refreshedAt).toLocaleTimeString()}.`}
            </CardDescription>
          </div>
          <div className="relative w-full sm:max-w-xs">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search staff, school, or code" className="pl-9" />
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>School</TableHead>
                  <TableHead>Staff member</TableHead>
                  <TableHead>Employee code</TableHead>
                  <TableHead>First punch</TableHead>
                  <TableHead>Last punch</TableHead>
                  <TableHead>Status / cutoff</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow><TableCell colSpan={6} className="py-10 text-center text-muted-foreground">Loading secure attendance data…</TableCell></TableRow>
                ) : filteredRecords.length === 0 ? (
                  <TableRow><TableCell colSpan={6} className="py-10 text-center text-muted-foreground">No staff records match this filter.</TableCell></TableRow>
                ) : filteredRecords.map((record) => (
                  <TableRow key={`${record.branchId}:${record.id}`}>
                    <TableCell className="min-w-40 font-medium">{record.branchName}</TableCell>
                    <TableCell className="min-w-48">
                      <span className="block font-semibold">{record.name}</span>
                      <span className="text-xs text-muted-foreground">{record.designation || 'Staff'}</span>
                    </TableCell>
                    <TableCell className="font-mono text-xs">{record.employeeCode || '—'}</TableCell>
                    <TableCell className={record.lateMinutes > 0 ? 'font-bold text-rose-700' : ''}>{record.firstPunch || '—'}</TableCell>
                    <TableCell>{record.lastPunch || '—'}</TableCell>
                    <TableCell>
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant={record.lateMinutes > 0 ? 'destructive' : record.punchCount ? 'default' : 'outline'}>
                          {record.lateMinutes > 0 ? `${record.lateMinutes} min late` : record.attendanceStatus}
                        </Badge>
                        <span className="text-xs text-muted-foreground">Cutoff {record.lateThreshold}</span>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          {data?.unmatchedPunches ? (
            <p className="border-t px-4 py-3 text-xs text-amber-800">
              {data.unmatchedPunches} punch{data.unmatchedPunches === 1 ? '' : 'es'} could not be matched to the staff directory; review the branch’s biometric ID mapping before treating them as attendance.
            </p>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
