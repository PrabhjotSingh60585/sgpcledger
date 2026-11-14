'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  BarChart3,
  Download,
  FileSpreadsheet,
  Printer,
  Inbox,
  Send,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Building2,
  Calendar,
  Filter,
} from 'lucide-react';
import type { DispatchLetter, ReceiptLetter } from '@/lib/types';
import { format } from 'date-fns';

interface CommunicationReportsHubProps {
  dispatchLetters: DispatchLetter[];
  receiptLetters: ReceiptLetter[];
  duties: DispatchLetter[];
}

export function CommunicationReportsHub({
  dispatchLetters,
  receiptLetters,
  duties,
}: CommunicationReportsHubProps) {
  const [selectedReport, setSelectedReport] = React.useState<
    'dak_register' | 'dispatch_register' | 'duty_register' | 'department_summary'
  >('dak_register');
  const [search, setSearch] = React.useState('');
  const [deptFilter, setDeptFilter] = React.useState('ALL');
  const [dateRange, setDateRange] = React.useState({ from: '', to: '' });

  // Compute departmental distribution
  const departmentStats = React.useMemo(() => {
    const stats: Record<string, { dakCount: number; dispatchCount: number; pendingDuties: number }> = {};

    const registerDept = (dept: string) => {
      const d = dept || 'General';
      if (!stats[d]) stats[d] = { dakCount: 0, dispatchCount: 0, pendingDuties: 0 };
      return stats[d];
    };

    (receiptLetters || []).forEach((r) => {
      const anyR = r as any;
      const target = registerDept(anyR.assignedDepartment || anyR.department || 'General');
      target.dakCount++;
    });

    (dispatchLetters || []).forEach((d) => {
      const target = registerDept(d.category || 'General');
      target.dispatchCount++;
    });

    (duties || []).forEach((dt) => {
      if (dt.dutyStatus === 'Pending' || dt.dutyStatus === 'In Progress') {
        const target = registerDept(dt.category || 'General');
        target.pendingDuties++;
      }
    });

    return Object.entries(stats).map(([name, data]) => ({
      name,
      ...data,
      totalActivity: data.dakCount + data.dispatchCount + data.pendingDuties,
    }));
  }, [receiptLetters, dispatchLetters, duties]);

  const handleExportCSV = () => {
    let rows: string[][] = [];
    let filename = `sgpc_${selectedReport}_${new Date().toISOString().slice(0, 10)}.csv`;

    if (selectedReport === 'dak_register') {
      rows.push(['Receipt / DAK No', 'Subject', 'Sender', 'Department', 'Date', 'Status']);
      receiptLetters.forEach((r) => {
        const anyR = r as any;
        rows.push([
          `"${r.receiptNo || ''}"`,
          `"${(r.subject || '').replace(/"/g, '""')}"`,
          `"${(r.sender || '').replace(/"/g, '""')}"`,
          `"${anyR.assignedDepartment || anyR.department || 'General'}"`,
          `"${r.date || ''}"`,
          `"${anyR.status || 'Received'}"`,
        ]);
      });
    } else if (selectedReport === 'dispatch_register') {
      rows.push(['Dispatch No', 'Subject', 'Recipient', 'Category', 'Date', 'Postal Mode', 'Status']);
      dispatchLetters.forEach((d) => {
        const anyD = d as any;
        rows.push([
          `"${d.dispatchNo || ''}"`,
          `"${(d.subject || '').replace(/"/g, '""')}"`,
          `"${(d.recipient || '').replace(/"/g, '""')}"`,
          `"${d.category || ''}"`,
          `"${d.date || ''}"`,
          `"${d.dispatchMethod || anyD.postalServiceType || 'Direct'}"`,
          `"${d.status || 'Dispatched'}"`,
        ]);
      });
    } else if (selectedReport === 'duty_register') {
      rows.push(['Directive No', 'Subject', 'Assigned Officer / Staff', 'Priority', 'Due Date', 'Status']);
      duties.forEach((dt) => {
        rows.push([
          `"${dt.dispatchNo || ''}"`,
          `"${(dt.subject || '').replace(/"/g, '""')}"`,
          `"${dt.assignedOfficerName || (dt.dutyAssignedStaff || []).join(', ')}"`,
          `"${dt.priority || 'Normal'}"`,
          `"${dt.dutyDueDate || ''}"`,
          `"${dt.dutyStatus || 'Pending'}"`,
        ]);
      });
    } else {
      rows.push(['Department Name', 'Incoming DAK', 'Outward Dispatch', 'Pending Duties', 'Total Volume']);
      departmentStats.forEach((ds) => {
        rows.push([
          `"${ds.name}"`,
          `"${ds.dakCount}"`,
          `"${ds.dispatchCount}"`,
          `"${ds.pendingDuties}"`,
          `"${ds.totalActivity}"`,
        ]);
      });
    }

    const csvContent = 'data:text/csv;charset=utf-8,' + rows.map((e) => e.join(',')).join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6">
      {/* Report Selector Header */}
      <Card className="border-slate-200 dark:border-slate-800 shadow-sm">
        <CardHeader className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base font-black flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-primary" />
                Institutional Communication &amp; Dispatch Reports
              </CardTitle>
              <CardDescription className="text-xs">
                Official registers, audit logs, duty completion indices and departmental activity analytics.
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={handleExportCSV}
                className="rounded-xl text-xs font-bold h-9 gap-2 shadow-xs"
              >
                <Download className="w-3.5 h-3.5" />
                Export CSV / Excel
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => window.print()}
                className="rounded-xl text-xs font-bold h-9 gap-2 shadow-xs"
              >
                <Printer className="w-3.5 h-3.5" />
                Print Register
              </Button>
            </div>
          </div>

          {/* Navigation Pill Switcher */}
          <div className="flex items-center gap-2 pt-4 flex-wrap">
            <Button
              size="sm"
              variant={selectedReport === 'dak_register' ? 'default' : 'outline'}
              onClick={() => setSelectedReport('dak_register')}
              className="rounded-xl text-xs font-bold h-8 gap-1.5"
            >
              <Inbox className="w-3.5 h-3.5" />
              DAK Register ({receiptLetters.length})
            </Button>
            <Button
              size="sm"
              variant={selectedReport === 'dispatch_register' ? 'default' : 'outline'}
              onClick={() => setSelectedReport('dispatch_register')}
              className="rounded-xl text-xs font-bold h-8 gap-1.5"
            >
              <Send className="w-3.5 h-3.5" />
              Outward Dispatch Register ({dispatchLetters.length})
            </Button>
            <Button
              size="sm"
              variant={selectedReport === 'duty_register' ? 'default' : 'outline'}
              onClick={() => setSelectedReport('duty_register')}
              className="rounded-xl text-xs font-bold h-8 gap-1.5"
            >
              <Clock className="w-3.5 h-3.5" />
              Duty &amp; Permissions Register ({duties.length})
            </Button>
            <Button
              size="sm"
              variant={selectedReport === 'department_summary' ? 'default' : 'outline'}
              onClick={() => setSelectedReport('department_summary')}
              className="rounded-xl text-xs font-bold h-8 gap-1.5"
            >
              <Building2 className="w-3.5 h-3.5" />
              Department Matrix
            </Button>
          </div>
        </CardHeader>

        <CardContent className="p-4 sm:p-5">
          {/* Active Report Table */}
          {selectedReport === 'dak_register' && (
            <div className="rounded-xl border overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-slate-50 dark:bg-slate-900/50">
                    <TableHead className="text-xs font-black">Receipt No</TableHead>
                    <TableHead className="text-xs font-black">Date</TableHead>
                    <TableHead className="text-xs font-black">Sender / Office</TableHead>
                    <TableHead className="text-xs font-black">Subject / Matter</TableHead>
                    <TableHead className="text-xs font-black">Assigned Dept</TableHead>
                    <TableHead className="text-xs font-black">Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {receiptLetters.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center py-8 text-xs text-muted-foreground">
                        No received DAK entries logged.
                      </TableCell>
                    </TableRow>
                  ) : (
                    receiptLetters.map((r) => {
                      const anyR = r as any;
                      return (
                        <TableRow key={r.id} className="text-xs">
                          <TableCell className="font-mono font-bold text-slate-700 dark:text-slate-300">
                            {r.receiptNo || '—'}
                          </TableCell>
                          <TableCell>{r.date || '—'}</TableCell>
                          <TableCell className="font-semibold">{r.sender || '—'}</TableCell>
                          <TableCell className="max-w-md truncate">{r.subject || '—'}</TableCell>
                          <TableCell>{anyR.assignedDepartment || anyR.department || 'General'}</TableCell>
                          <TableCell>
                            <Badge variant="outline" className="text-[10px]">
                              {anyR.status || 'Received'}
                            </Badge>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </div>
          )}

          {selectedReport === 'dispatch_register' && (
            <div className="rounded-xl border overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-slate-50 dark:bg-slate-900/50">
                    <TableHead className="text-xs font-black">Dispatch No</TableHead>
                    <TableHead className="text-xs font-black">Date</TableHead>
                    <TableHead className="text-xs font-black">Recipient</TableHead>
                    <TableHead className="text-xs font-black">Subject / Title</TableHead>
                    <TableHead className="text-xs font-black">Postal Mode</TableHead>
                    <TableHead className="text-xs font-black">Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {dispatchLetters.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center py-8 text-xs text-muted-foreground">
                        No outward dispatch records logged.
                      </TableCell>
                    </TableRow>
                  ) : (
                    dispatchLetters.map((d) => {
                      const anyD = d as any;
                      return (
                        <TableRow key={d.id} className="text-xs">
                          <TableCell className="font-mono font-bold text-slate-700 dark:text-slate-300">
                            {d.dispatchNo || '—'}
                          </TableCell>
                          <TableCell>{d.date || '—'}</TableCell>
                          <TableCell className="font-semibold">{d.recipient || '—'}</TableCell>
                          <TableCell className="max-w-md truncate">{d.subject || '—'}</TableCell>
                          <TableCell>{d.dispatchMethod || anyD.postalServiceType || 'Direct Handover'}</TableCell>
                          <TableCell>
                            <Badge className="bg-emerald-500 text-white text-[10px]">
                              {d.status || 'Dispatched'}
                            </Badge>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </div>
          )}

          {selectedReport === 'duty_register' && (
            <div className="rounded-xl border overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-slate-50 dark:bg-slate-900/50">
                    <TableHead className="text-xs font-black">Directive No</TableHead>
                    <TableHead className="text-xs font-black">Duty Subject</TableHead>
                    <TableHead className="text-xs font-black">Assigned Personnel</TableHead>
                    <TableHead className="text-xs font-black">Priority</TableHead>
                    <TableHead className="text-xs font-black">Due Date</TableHead>
                    <TableHead className="text-xs font-black">Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {duties.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center py-8 text-xs text-muted-foreground">
                        No official duties recorded.
                      </TableCell>
                    </TableRow>
                  ) : (
                    duties.map((dt) => (
                      <TableRow key={dt.id} className="text-xs">
                        <TableCell className="font-mono font-bold">{dt.dispatchNo}</TableCell>
                        <TableCell className="font-semibold max-w-sm truncate">{dt.subject}</TableCell>
                        <TableCell>
                          {dt.assignedOfficerName || (dt.dutyAssignedStaff || []).join(', ') || 'Unassigned'}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="text-[10px]">
                            {dt.priority || 'Normal'}
                          </Badge>
                        </TableCell>
                        <TableCell>{dt.dutyDueDate || 'Immediate'}</TableCell>
                        <TableCell>
                          <Badge
                            className={
                              dt.dutyStatus === 'Completed'
                                ? 'bg-emerald-500 text-white text-[10px]'
                                : 'bg-amber-500 text-slate-950 text-[10px]'
                            }
                          >
                            {dt.dutyStatus || 'Pending'}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          )}

          {selectedReport === 'department_summary' && (
            <div className="rounded-xl border overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-slate-50 dark:bg-slate-900/50">
                    <TableHead className="text-xs font-black">Department / Branch</TableHead>
                    <TableHead className="text-xs font-black text-center">Incoming DAK</TableHead>
                    <TableHead className="text-xs font-black text-center">Dispatches</TableHead>
                    <TableHead className="text-xs font-black text-center">Pending Duties</TableHead>
                    <TableHead className="text-xs font-black text-right">Total Activity</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {departmentStats.map((ds) => (
                    <TableRow key={ds.name} className="text-xs">
                      <TableCell className="font-bold flex items-center gap-2">
                        <Building2 className="w-3.5 h-3.5 text-slate-400" />
                        {ds.name}
                      </TableCell>
                      <TableCell className="text-center font-semibold">{ds.dakCount}</TableCell>
                      <TableCell className="text-center font-semibold">{ds.dispatchCount}</TableCell>
                      <TableCell className="text-center">
                        {ds.pendingDuties > 0 ? (
                          <Badge className="bg-amber-500 text-slate-950 text-[10px] font-black">
                            {ds.pendingDuties} Pending
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="text-[10px] text-emerald-600 border-emerald-300">
                            Clear
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-right font-black text-primary">
                        {ds.totalActivity}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
