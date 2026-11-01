'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { 
  AlertTriangle, 
  Printer, 
  FileSpreadsheet, 
  Search, 
  IndianRupee, 
  Clock, 
  Users, 
  ShieldAlert, 
  CheckCircle2, 
  Send,
  Building2,
  QrCode
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { Student } from '@/lib/types';
import { generateQrDataUrl } from '@/lib/qr-code';

const money = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

export function DefaultersDemandNoticesTab() {
  const { students, classFees, currentBranchId, currentUserProfile } = useData();
  const { toast } = useToast();

  const [searchQuery, setSearchQuery] = React.useState('');
  const [selectedClassId, setSelectedClassId] = React.useState('all');
  const [agingFilter, setAgingFilter] = React.useState<'all' | '30' | '60' | '90'>('all');
  const [minDues, setMinDues] = React.useState<number>(0);
  const [noticeStudent, setNoticeStudent] = React.useState<Student | null>(null);
  const [noticeQrUrl, setNoticeQrUrl] = React.useState<string>('');

  // Generate QR for notice dialog
  React.useEffect(() => {
    if (noticeStudent) {
      const due = Number((noticeStudent as any).balance || (noticeStudent as any).outstandingBalance || 0);
      const upiUrl = `upi://pay?pa=sgpcfee@psb&pn=SGPC%20School%20Fee&am=${due > 0 ? due : 1}&cu=INR&tn=Fee_Adm_${noticeStudent.admissionNo || noticeStudent.id}`;
      generateQrDataUrl(upiUrl).then(setNoticeQrUrl).catch(() => setNoticeQrUrl(''));
    }
  }, [noticeStudent]);

  // Compute student dues and aging
  const defaulterList = React.useMemo(() => {
    return (students || []).map((student: any) => {
      const totalFee = Number(student.totalFee || student.annualFee || student.allocatedFee || 25000);
      const paidFee = Number(student.paidFee || student.collectedFee || 0);
      const dues = student.balance !== undefined ? Number(student.balance) : Math.max(0, totalFee - paidFee);

      // Estimate days overdue based on admission date or academic session start
      const admDate = student.admissionDate ? new Date(student.admissionDate) : new Date(new Date().getFullYear(), 3, 1);
      const diffTime = Math.abs(Date.now() - admDate.getTime());
      const daysOverdue = Math.floor(diffTime / (1000 * 60 * 60 * 24));

      const className = classFees.find(c => c.id === student.classId)?.name || student.className || 'General';

      return {
        ...student,
        computedTotal: totalFee,
        computedPaid: paidFee,
        computedDues: dues,
        className,
        daysOverdue,
      };
    }).filter(s => s.computedDues > minDues);
  }, [students, classFees, minDues]);

  // Filtered list
  const filteredDefaulters = React.useMemo(() => {
    return defaulterList.filter(s => {
      if (selectedClassId !== 'all' && s.classId !== selectedClassId) return false;
      if (agingFilter === '30' && s.daysOverdue < 30) return false;
      if (agingFilter === '60' && s.daysOverdue < 60) return false;
      if (agingFilter === '90' && s.daysOverdue < 90) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matches = (
          (s.name && s.name.toLowerCase().includes(q)) ||
          (s.admissionNo && s.admissionNo.toLowerCase().includes(q)) ||
          (s.fatherName && s.fatherName.toLowerCase().includes(q)) ||
          (s.phoneNumber && s.phoneNumber.includes(q))
        );
        if (!matches) return false;
      }
      return true;
    });
  }, [defaulterList, selectedClassId, agingFilter, searchQuery]);

  // Aggregate stats
  const totalDefaultersAmount = React.useMemo(() => {
    return filteredDefaulters.reduce((sum, s) => sum + s.computedDues, 0);
  }, [filteredDefaulters]);

  const critical90Count = React.useMemo(() => {
    return filteredDefaulters.filter(s => s.daysOverdue >= 90).length;
  }, [filteredDefaulters]);

  // Export Defaulters CSV
  const handleExportCSV = () => {
    const headers = ['Sr No', 'Admission No', 'Student Name', 'Class', 'Section', 'Father Name', 'Parent Mobile', 'Total Fee', 'Paid Fee', 'Outstanding Dues', 'Days Overdue'];
    const rows = filteredDefaulters.map((s, idx) => [
      idx + 1,
      s.admissionNo || '',
      s.name || '',
      s.className || '',
      s.section || 'A',
      s.fatherName || '',
      s.phoneNumber || '',
      s.computedTotal,
      s.computedPaid,
      s.computedDues,
      s.daysOverdue,
    ]);

    const csvContent = [headers.join(','), ...rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(','))].join('\r\n');
    const blob = new Blob(['\uFEFF', csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `SGPC_Fee_Defaulters_Register_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    toast({ title: 'Recovery Register Exported', description: `Exported ${filteredDefaulters.length} student records.` });
  };

  // Print Demand Notice for Selected Student
  const handlePrintNotice = (student: any) => {
    setNoticeStudent(student);
  };

  const handleExecutePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-6">
      {/* 1. Header Overview & KPI Tiles */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="rounded-2xl border-rose-200 bg-rose-50/50 shadow-sm">
          <CardContent className="p-4 flex items-center justify-between">
            <div className="space-y-1">
              <span className="text-[10px] font-black uppercase text-rose-800 tracking-wider">Total Outstanding Dues</span>
              <h3 className="text-2xl font-black text-rose-900 font-mono">{money.format(totalDefaultersAmount)}</h3>
              <p className="text-[10px] text-rose-700 font-semibold">{filteredDefaulters.length} pending fee accounts</p>
            </div>
            <div className="h-10 w-10 rounded-2xl bg-rose-100 text-rose-700 flex items-center justify-center font-black">
              <IndianRupee className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-amber-200 bg-amber-50/50 shadow-sm">
          <CardContent className="p-4 flex items-center justify-between">
            <div className="space-y-1">
              <span className="text-[10px] font-black uppercase text-amber-800 tracking-wider">Defaulters Count</span>
              <h3 className="text-2xl font-black text-amber-900 font-mono">{filteredDefaulters.length} Students</h3>
              <p className="text-[10px] text-amber-700 font-semibold">Across all filtered classes</p>
            </div>
            <div className="h-10 w-10 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center font-black">
              <Users className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-orange-200 bg-orange-50/50 shadow-sm">
          <CardContent className="p-4 flex items-center justify-between">
            <div className="space-y-1">
              <span className="text-[10px] font-black uppercase text-orange-800 tracking-wider">Critical Aging (&gt;90 Days)</span>
              <h3 className="text-2xl font-black text-orange-900 font-mono">{critical90Count} Students</h3>
              <p className="text-[10px] text-orange-700 font-semibold">Requires formal demand notice</p>
            </div>
            <div className="h-10 w-10 rounded-2xl bg-orange-100 text-orange-700 flex items-center justify-center font-black">
              <Clock className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-indigo-200 bg-indigo-50/50 shadow-sm">
          <CardContent className="p-4 flex items-center justify-between">
            <div className="space-y-1">
              <span className="text-[10px] font-black uppercase text-indigo-800 tracking-wider">Statutory Notice Engine</span>
              <h3 className="text-base font-black text-indigo-900">SGPC Legal Header</h3>
              <p className="text-[10px] text-indigo-700 font-semibold">Instant 1-click notice print</p>
            </div>
            <div className="h-10 w-10 rounded-2xl bg-indigo-100 text-indigo-700 flex items-center justify-center font-black">
              <ShieldAlert className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* 2. Control Bar */}
      <Card className="rounded-3xl border-slate-200 bg-white shadow-sm p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[300px]">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <Input
                placeholder="Search student, admission no, father name..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="h-10 pl-9 rounded-xl border-slate-200 text-xs font-bold"
              />
            </div>

            <Select value={selectedClassId} onValueChange={setSelectedClassId}>
              <SelectTrigger className="h-10 w-44 rounded-xl border-slate-200 text-xs font-bold">
                <SelectValue placeholder="All Classes" />
              </SelectTrigger>
              <SelectContent className="rounded-xl">
                <SelectItem value="all" className="font-bold">All Classes</SelectItem>
                {classFees.map(c => (
                  <SelectItem key={c.id} value={c.id} className="font-bold">{c.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={agingFilter} onValueChange={(val: any) => setAgingFilter(val)}>
              <SelectTrigger className="h-10 w-40 rounded-xl border-slate-200 text-xs font-bold">
                <SelectValue placeholder="Dues Aging" />
              </SelectTrigger>
              <SelectContent className="rounded-xl">
                <SelectItem value="all" className="font-bold">All Overdue</SelectItem>
                <SelectItem value="30" className="font-bold">&gt; 30 Days Overdue</SelectItem>
                <SelectItem value="60" className="font-bold">&gt; 60 Days Overdue</SelectItem>
                <SelectItem value="90" className="font-bold">&gt; 90 Days Critical</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-center gap-2">
            <Button
              onClick={handleExportCSV}
              variant="outline"
              size="sm"
              className="h-10 rounded-xl font-bold text-xs border-slate-300 text-slate-700 hover:bg-slate-50 gap-1.5"
            >
              <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
              <span>Export Recovery Register</span>
            </Button>
          </div>
        </div>
      </Card>

      {/* 3. Defaulters Ledger Table */}
      <Card className="rounded-3xl border-slate-200 bg-white shadow-sm overflow-hidden">
        <CardHeader className="py-4 px-6 border-b bg-slate-50/60 flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-base font-black text-slate-900 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-rose-600" />
              Institutional Fee Recovery &amp; Dues Register
            </CardTitle>
            <CardDescription className="text-xs text-slate-500">
              Showing {filteredDefaulters.length} defaulter accounts eligible for statutory demand notice generation.
            </CardDescription>
          </div>
          <Badge className="bg-rose-100 text-rose-800 text-[10px] font-black uppercase">
            Live Overdue Stream
          </Badge>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader className="bg-slate-50/80">
                <TableRow>
                  <TableHead className="w-12 text-center text-[10px] font-black uppercase text-slate-500">Sr</TableHead>
                  <TableHead className="text-[10px] font-black uppercase text-slate-500">Admission No</TableHead>
                  <TableHead className="text-[10px] font-black uppercase text-slate-500">Student Profile</TableHead>
                  <TableHead className="text-[10px] font-black uppercase text-slate-500">Class &amp; Section</TableHead>
                  <TableHead className="text-[10px] font-black uppercase text-slate-500">Guardian Contact</TableHead>
                  <TableHead className="text-right text-[10px] font-black uppercase text-slate-500">Total Fee</TableHead>
                  <TableHead className="text-right text-[10px] font-black uppercase text-slate-500">Paid Fee</TableHead>
                  <TableHead className="text-right text-[10px] font-black uppercase text-rose-600">Outstanding Due</TableHead>
                  <TableHead className="text-center text-[10px] font-black uppercase text-slate-500">Days Overdue</TableHead>
                  <TableHead className="text-right pr-6 text-[10px] font-black uppercase text-slate-500">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="text-xs font-medium">
                {filteredDefaulters.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={10} className="py-12 text-center text-slate-400">
                      <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-500 mb-2" />
                      <p className="font-bold text-slate-700">No overdue fee accounts found</p>
                      <p className="text-[11px] text-slate-500">All student accounts under the selected filter are in good standing.</p>
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredDefaulters.map((s, idx) => (
                    <TableRow key={s.id || idx} className="hover:bg-slate-50/70 transition-colors">
                      <TableCell className="text-center font-bold text-slate-500">{idx + 1}</TableCell>
                      <TableCell className="font-mono font-bold text-slate-900">{s.admissionNo || '—'}</TableCell>
                      <TableCell>
                        <p className="font-black text-slate-900">{s.name}</p>
                        <p className="text-[10px] text-slate-500">{s.gender || 'Student'} • Reg: {s.academicYear || '2025-26'}</p>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="border-slate-200 bg-slate-50 font-bold text-[10px]">
                          {s.className} - {s.section || 'A'}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <p className="font-bold text-slate-800">{s.fatherName || 'Parent'}</p>
                        <p className="text-[10px] font-mono text-slate-500">{s.phoneNumber || '—'}</p>
                      </TableCell>
                      <TableCell className="text-right font-mono text-slate-700">{money.format(s.computedTotal)}</TableCell>
                      <TableCell className="text-right font-mono text-emerald-600">{money.format(s.computedPaid)}</TableCell>
                      <TableCell className="text-right font-mono font-black text-rose-600 text-sm">
                        {money.format(s.computedDues)}
                      </TableCell>
                      <TableCell className="text-center">
                        <Badge className={`text-[10px] font-black ${s.daysOverdue >= 90 ? 'bg-rose-600 text-white' : s.daysOverdue >= 60 ? 'bg-amber-500 text-white' : 'bg-slate-200 text-slate-700'}`}>
                          {s.daysOverdue} Days
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right pr-6">
                        <Button
                          size="sm"
                          onClick={() => handlePrintNotice(s)}
                          className="h-8 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-[10px] uppercase gap-1 shadow-sm"
                        >
                          <Printer className="h-3 w-3" />
                          <span>Demand Notice</span>
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* 4. Formal SGPC Demand Notice Print Modal */}
      {noticeStudent && (
        <Dialog open={Boolean(noticeStudent)} onOpenChange={(open) => !open && setNoticeStudent(null)}>
          <DialogContent className="max-w-2xl rounded-3xl p-0 overflow-hidden text-slate-900 border-none shadow-2xl">
            <div className="p-8 space-y-6 bg-white" id="official-demand-notice-sheet">
              {/* Institutional Header */}
              <div className="border-b-2 border-slate-900 pb-4 text-center space-y-1">
                <span className="text-2xl font-black font-serif text-slate-950">ੴ</span>
                <h2 className="text-xl font-black uppercase tracking-tight text-slate-900">
                  Shiromani Gurdwara Parbandhak Committee
                </h2>
                <p className="text-xs font-bold text-amber-700 uppercase tracking-widest">
                  Directorate of Education • Institutional Fee Recovery Cell
                </p>
                <p className="text-[10px] text-slate-500">
                  Baba Ajapal Singh Khalsa Public School, Nabha • Reg: SGPC/EDU/FEE/2026
                </p>
              </div>

              {/* Notice Title */}
              <div className="flex items-center justify-between border-b pb-3 text-xs">
                <div>
                  <span className="font-bold text-slate-500">Notice Ref:</span>{' '}
                  <span className="font-mono font-bold text-slate-900">SGPC/DEMAND/{noticeStudent.admissionNo || '001'}/{new Date().getFullYear()}</span>
                </div>
                <div>
                  <span className="font-bold text-slate-500">Date:</span>{' '}
                  <span className="font-bold text-slate-900">{new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</span>
                </div>
              </div>

              {/* Recipient */}
              <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100 text-xs space-y-1">
                <p className="text-[10px] font-black uppercase text-slate-500 tracking-wider">To Parent / Guardian:</p>
                <p className="text-sm font-black text-slate-900">S. {noticeStudent.fatherName || 'Guardian of ' + noticeStudent.name}</p>
                <p className="text-slate-600">Student Name: <strong className="text-slate-900">{noticeStudent.name}</strong> • Roll / Adm No: <strong className="text-slate-900">{noticeStudent.admissionNo}</strong></p>
                <p className="text-slate-600">Class &amp; Section: <strong className="text-slate-900">{(noticeStudent as any).className} - {noticeStudent.section || 'A'}</strong></p>
                <p className="text-slate-600">Address: {noticeStudent.address || 'Nabha, Punjab'}</p>
              </div>

              {/* Subject */}
              <div className="text-xs font-black text-slate-900 uppercase tracking-wide bg-rose-50 border-l-4 border-rose-600 p-3">
                Subject: Final Notice for Remittance of Outstanding Institutional Tuition &amp; Term Fees
              </div>

              {/* Body */}
              <div className="text-xs leading-relaxed text-slate-700 space-y-2">
                <p>Respected Parent / Guardian,</p>
                <p>
                  As per institutional financial audit records for the current academic session, an amount of{' '}
                  <strong className="text-rose-600 font-mono text-sm">{money.format((noticeStudent as any).computedDues || 0)}</strong>{' '}
                  remains overdue against the fee allocation of your ward. Despite prior academic term notifications, this balance has not been reconciled.
                </p>
                <p>
                  You are hereby requested to remit the pending balance on or before{' '}
                  <strong>{new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toLocaleDateString('en-IN', { day: '2-digit', month: 'long', year: 'numeric' })}</strong>{' '}
                  via the school fee counter or the official SGPC zero-fee digital payment gateway provided below.
                </p>
              </div>

              {/* Fee Breakdown Table */}
              <div className="border rounded-2xl overflow-hidden">
                <table className="w-full text-xs">
                  <thead className="bg-slate-100 text-[10px] font-black uppercase text-slate-600">
                    <tr>
                      <th className="py-2 px-3 text-left">Description</th>
                      <th className="py-2 px-3 text-right">Amount (₹)</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="border-t">
                      <td className="py-2 px-3 font-medium">Session Fee Allocation</td>
                      <td className="py-2 px-3 text-right font-mono">{money.format((noticeStudent as any).computedTotal || 0)}</td>
                    </tr>
                    <tr className="border-t">
                      <td className="py-2 px-3 font-medium text-emerald-700">Less: Remitted / Paid to Date</td>
                      <td className="py-2 px-3 text-right font-mono text-emerald-700">-{money.format((noticeStudent as any).computedPaid || 0)}</td>
                    </tr>
                    <tr className="border-t bg-rose-50/70 font-black text-rose-900">
                      <td className="py-2 px-3">NET OVERDUE BALANCE TO REMIT</td>
                      <td className="py-2 px-3 text-right font-mono text-sm">{money.format((noticeStudent as any).computedDues || 0)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Payment Info & QR */}
              <div className="flex items-center justify-between p-4 rounded-2xl bg-slate-50 border gap-4">
                <div className="space-y-1 text-xs">
                  <p className="font-black text-slate-900 text-[11px] uppercase tracking-wide">Digital Remittance Details</p>
                  <p className="text-[10px] text-slate-600">Bank: <strong>HDFC Bank (Fee Collection A/C)</strong></p>
                  <p className="text-[10px] text-slate-600">UPI VPA: <strong>babaajapalsingh@psb</strong></p>
                  <p className="text-[10px] text-slate-500">Scan QR via any UPI App (GPay, PhonePe, Paytm)</p>
                </div>
                {noticeQrUrl && (
                  <div className="text-center shrink-0">
                    <img src={noticeQrUrl} alt="Fee QR" className="h-20 w-20 rounded-xl border bg-white p-1" />
                    <span className="text-[9px] font-bold text-slate-500">Instant Pay</span>
                  </div>
                )}
              </div>

              {/* Signatures */}
              <div className="pt-8 flex justify-between items-end text-center text-xs">
                <div>
                  <div className="w-36 border-b border-slate-400 mb-1" />
                  <p className="font-bold text-slate-800">Accounts Superintendent</p>
                  <p className="text-[9px] text-slate-500">Fee Audit Section</p>
                </div>
                <div>
                  <div className="w-36 border-b border-slate-400 mb-1" />
                  <p className="font-bold text-slate-800">Principal / Head of Institution</p>
                  <p className="text-[9px] text-slate-500">SGPC Institutional Wing</p>
                </div>
              </div>
            </div>

            <DialogFooter className="p-4 bg-slate-50 border-t flex justify-between">
              <Button variant="ghost" onClick={() => setNoticeStudent(null)} className="rounded-xl font-bold">
                Close
              </Button>
              <Button onClick={handleExecutePrint} className="rounded-xl font-black bg-indigo-600 hover:bg-indigo-700 text-white gap-2">
                <Printer className="h-4 w-4" />
                Print Official Demand Notice
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

