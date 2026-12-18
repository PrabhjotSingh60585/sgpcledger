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
  QrCode,
  Download,
  Copy,
  Check,
  ExternalLink,
  Eye,
  Loader2
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { Student } from '@/lib/types';
import { generateQrDataUrl } from '@/lib/qr-code';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import '@/lib/pdf/autotable-compat';
import { resolveAuthenticatedBranchName } from '@/lib/reporting/report-formatters';
import { isEligibleFeeBankAccount } from '@/lib/fee-bank-eligibility';
import { inrRoundedFormatter as money } from '@/lib/indian-number-formatters';


export function DefaultersDemandNoticesTab() {
  const { students, classFees, currentBranchId, currentUserProfile, branches, bankDetails } = useData();
  const { toast } = useToast();

  const [searchQuery, setSearchQuery] = React.useState('');
  const [selectedClassId, setSelectedClassId] = React.useState('all');
  const [agingFilter, setAgingFilter] = React.useState<'all' | '30' | '60' | '90'>('all');
  const [minDues, setMinDues] = React.useState<number>(0);
  const [noticeStudent, setNoticeStudent] = React.useState<Student | null>(null);
  const [noticeQrUrl, setNoticeQrUrl] = React.useState<string>('');
  const [copiedPortalLink, setCopiedPortalLink] = React.useState(false);
  const [isGeneratingPdf, setIsGeneratingPdf] = React.useState(false);

  // Authoritative application origin
  const appOrigin = React.useMemo(() => {
    if (typeof window !== 'undefined' && window.location.origin) {
      const loc = window.location.origin;
      if (!loc.includes('localhost') && !loc.includes('127.0.0.1')) {
        return loc;
      }
    }
    const envUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://www.sgpcledger.org';
    try {
      const u = new URL(envUrl);
      if (u.hostname === 'localhost' || u.hostname === '127.0.0.1') return 'https://www.sgpcledger.org';
      return u.origin;
    } catch {
      return 'https://www.sgpcledger.org';
    }
  }, []);

  // Resolve human-readable school name for any student record
  const getStudentSchoolName = React.useCallback((student?: any) => {
    const targetBranchId = student?.branchId || currentBranchId || currentUserProfile?.branchId;
    const res = resolveAuthenticatedBranchName(
      currentUserProfile,
      branches,
      targetBranchId,
      'BABA AJAPAL SINGH KHALSA PUBLIC SCHOOL, NABHA'
    );
    return res.name;
  }, [currentBranchId, currentUserProfile, branches]);

  // Construct official student fee payment portal URL
  const getPaymentPortalUrl = React.useCallback((student: any) => {
    if (!student) return '';
    const dues = Number(student.computedDues ?? student.balance ?? 0);
    const base = `${appOrigin}/pay/${student.id}`;
    return dues > 0 ? `${base}?amount=${dues}` : base;
  }, [appOrigin]);

  // Active student school and payment portal details
  const resolvedSchoolName = React.useMemo(() => {
    return getStudentSchoolName(noticeStudent);
  }, [getStudentSchoolName, noticeStudent]);

  const paymentPortalUrl = React.useMemo(() => {
    return getPaymentPortalUrl(noticeStudent);
  }, [getPaymentPortalUrl, noticeStudent]);

  const activeFeeBank = React.useMemo(() => {
    if (!bankDetails || bankDetails.length === 0) return null;
    const targetBranch = noticeStudent?.branchId || currentBranchId;
    const branchBanks = bankDetails.filter((b) => !b.branchId || b.branchId === targetBranch);
    const eligible = branchBanks.filter(isEligibleFeeBankAccount);
    return eligible.find((b) => b.upiId || (b as any).vpa) || eligible[0] || branchBanks[0] || null;
  }, [bankDetails, noticeStudent?.branchId, currentBranchId]);

  const feeBankName = activeFeeBank?.bankName || 'Punjab & Sind Bank (Fee Collection A/C)';
  const feeUpi = activeFeeBank?.upiId || (activeFeeBank as any)?.vpa || 'babaajapalsingh@psb';

  // Generate Original Payment Portal QR for notice dialog
  React.useEffect(() => {
    if (noticeStudent) {
      const portalUrl = getPaymentPortalUrl(noticeStudent);
      generateQrDataUrl(portalUrl, 300)
        .then(setNoticeQrUrl)
        .catch(() => setNoticeQrUrl(''));
    } else {
      setNoticeQrUrl('');
      setCopiedPortalLink(false);
    }
  }, [noticeStudent, getPaymentPortalUrl]);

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

  const handleCopyPortalLink = () => {
    if (!paymentPortalUrl) return;
    navigator.clipboard.writeText(paymentPortalUrl);
    setCopiedPortalLink(true);
    toast({
      title: 'Payment Link Copied',
      description: `Official student fee portal link copied: ${paymentPortalUrl}`,
    });
    setTimeout(() => setCopiedPortalLink(false), 2500);
  };

  // Download Official Demand Notice as PDF with Original Payment Portal QR
  const handleDownloadNoticePdf = async (student: any) => {
    if (!student) return;
    setIsGeneratingPdf(true);
    try {
      const dues = Number(student.computedDues ?? student.balance ?? 0);
      const total = Number(student.computedTotal ?? student.totalFee ?? 25000);
      const paid = Number(student.computedPaid ?? student.paidFee ?? 0);
      const schoolName = getStudentSchoolName(student);
      const portalUrl = getPaymentPortalUrl(student);

      // Generate high-resolution Original QR code for the student's Payment Portal
      const qrDataUrl = await generateQrDataUrl(portalUrl, 300);

      const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

      // Page styling & Border
      doc.setDrawColor(217, 119, 6); // Amber border
      doc.setLineWidth(1.2);
      doc.rect(8, 8, 194, 281);
      doc.setDrawColor(245, 158, 11);
      doc.setLineWidth(0.3);
      doc.rect(10, 10, 190, 277);

      // Institutional Header
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(14.5);
      doc.setTextColor(15, 23, 42);
      doc.text('SHIROMANI GURDWARA PARBANDHAK COMMITTEE, SRI AMRITSAR SAHIB', 105, 20.5, { align: 'center' });

      doc.setFontSize(10.5);
      doc.setTextColor(217, 119, 6);
      doc.text('DIRECTORATE OF EDUCATION • INSTITUTIONAL FEE RECOVERY CELL', 105, 26.5, { align: 'center' });

      // School Name in prominent gold box
      doc.setFillColor(254, 243, 199);
      doc.roundedRect(16, 31, 178, 11, 2, 2, 'F');
      doc.setFontSize(10.5);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(120, 53, 15);
      doc.text(schoolName.toUpperCase(), 105, 38, { align: 'center' });

      // Notice Ref & Date
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(71, 85, 105);
      const refNo = `SGPC/DEMAND/${student.admissionNo || student.id}/${new Date().getFullYear()}`;
      const dateStr = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
      doc.text(`Notice Ref: ${refNo}`, 18, 47);
      doc.text(`Date of Issue: ${dateStr}`, 192, 47, { align: 'right' });

      // Recipient Box (Grey background)
      doc.setDrawColor(226, 232, 240);
      doc.setFillColor(248, 250, 252);
      doc.roundedRect(16, 51, 178, 26, 2, 2, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text('TO PARENT / GUARDIAN:', 20, 56.5);

      doc.setFontSize(9.5);
      doc.setTextColor(15, 23, 42);
      doc.text(`S. ${student.fatherName || 'Parent / Guardian of ' + student.name}`, 20, 62);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(51, 65, 85);
      doc.text(`Student Name: ${student.name}    •    Roll / Adm No: ${student.admissionNo || student.id}`, 20, 67.5);
      doc.text(`Class & Section: ${student.className || 'General'} - ${student.section || 'A'}    •    Address: ${student.address || 'Punjab'}`, 20, 72.5);

      // Subject Banner (Rose tinted)
      doc.setFillColor(255, 241, 242);
      doc.roundedRect(16, 80, 178, 9, 1.5, 1.5, 'F');
      doc.setDrawColor(225, 29, 72);
      doc.setLineWidth(0.8);
      doc.line(16, 80, 16, 89);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(159, 18, 57);
      doc.text('SUBJECT: FINAL NOTICE FOR REMITTANCE OF OUTSTANDING INSTITUTIONAL TUITION & TERM FEES', 20, 85.5);

      // Notice Body Text
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(51, 65, 85);
      doc.text('Respected Parent / Guardian,', 18, 94);

      const dueFormatted = `Rs. ${dues.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
      const dueDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toLocaleDateString('en-IN', { day: '2-digit', month: 'long', year: 'numeric' });

      const p1 = `As per official institutional financial audit records for the current academic session, an amount of ${dueFormatted} remains overdue against the fee allocation of your ward. Despite prior academic term notifications, this balance has not yet been reconciled.`;
      const p2 = `You are hereby formally requested to remit the pending balance on or before ${dueDate} via the school fee counter or through the official SGPC zero-fee digital payment portal provided below.`;

      doc.text(doc.splitTextToSize(p1, 174), 18, 100);
      doc.text(doc.splitTextToSize(p2, 174), 18, 111);

      // Fee Breakdown Table
      (doc as any).autoTable({
        startY: 122,
        margin: { left: 16, right: 16 },
        head: [['Fee Allocation & Remittance Description', 'Amount (Rs.)']],
        body: [
          ['Session Fee Allocation', `Rs. ${total.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`],
          ['Less: Remitted / Paid to Date', `- Rs. ${paid.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`],
          ['NET OVERDUE BALANCE TO REMIT', dueFormatted]
        ],
        theme: 'grid',
        headStyles: {
          fillColor: [15, 23, 42],
          textColor: [255, 255, 255],
          fontSize: 8.5,
          fontStyle: 'bold',
        },
        columnStyles: {
          0: { cellWidth: 128, fontSize: 8.5 },
          1: { cellWidth: 50, fontSize: 8.5, halign: 'right', fontStyle: 'bold' }
        },
        styles: {
          cellPadding: 2.8,
          valign: 'middle'
        }
      });

      const tableFinalY = (doc as any).lastAutoTable?.finalY || 150;

      // Digital Remittance Details & Original QR Box
      const qrBoxY = tableFinalY + 4;
      doc.setDrawColor(226, 232, 240);
      doc.setFillColor(248, 250, 252);
      doc.roundedRect(16, qrBoxY, 178, 45, 2, 2, 'FD');

      // Left info in QR Box
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(15, 23, 42);
      doc.text('OFFICIAL DIGITAL REMITTANCE PORTAL & PAYMENT QR', 20, qrBoxY + 6.5);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(71, 85, 105);
      doc.text(`Official Fee Portal: ${portalUrl}`, 20, qrBoxY + 12.5, { maxWidth: 126 });

      const studentBranchBanks = (bankDetails || []).filter(b => !b.branchId || b.branchId === (student.branchId || currentBranchId));
      const studentFeeBank = studentBranchBanks.filter(isEligibleFeeBankAccount).find(b => b.upiId || (b as any).vpa) || studentBranchBanks[0];
      const docBankName = studentFeeBank?.bankName || feeBankName;
      const docUpi = studentFeeBank?.upiId || (studentFeeBank as any)?.vpa || feeUpi;

      doc.text(`Authorized Bank: ${docBankName}`, 20, qrBoxY + 18);
      doc.text(`Institutional UPI VPA: ${docUpi}`, 20, qrBoxY + 23.5);
      doc.text('Scan the QR code on the right with your smartphone camera or any UPI App', 20, qrBoxY + 29);
      doc.text('(Google Pay, PhonePe, Paytm, BHIM, NetBanking) to complete payment.', 20, qrBoxY + 34);

      // Embed the QR Code
      if (qrDataUrl) {
        doc.setFillColor(255, 255, 255);
        doc.roundedRect(150, qrBoxY + 4, 38, 37, 1, 1, 'F');
        doc.addImage(qrDataUrl, 'PNG', 153, qrBoxY + 5, 32, 32);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6.5);
        doc.setTextColor(15, 23, 42);
        doc.text('SCAN TO PAY ONLINE', 169, qrBoxY + 39.5, { align: 'center' });
      }

      // Signatures
      const sigY = qrBoxY + 56;
      doc.setDrawColor(100, 116, 139);
      doc.setLineWidth(0.4);

      // Left signature
      doc.line(22, sigY, 75, sigY);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(15, 23, 42);
      doc.text('ACCOUNTS SUPERINTENDENT', 48, sigY + 5, { align: 'center' });
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text('Fee Audit & Recovery Wing', 48, sigY + 9, { align: 'center' });

      // Right signature
      doc.line(135, sigY, 188, sigY);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(15, 23, 42);
      doc.text('PRINCIPAL / HEAD OF INSTITUTION', 161, sigY + 5, { align: 'center' });
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text(schoolName.slice(0, 32), 161, sigY + 9, { align: 'center' });

      // Statutory Audit Footer
      doc.setFontSize(7);
      doc.setTextColor(148, 163, 184);
      doc.text('This is an official administrative fee demand notice issued under the authority of the Directorate of Education, Shiromani Gurdwara Parbandhak Committee.', 105, 275, { align: 'center' });
      doc.text(`Generated securely from SGPC Cloud Portal on ${new Date().toLocaleString('en-IN')}.`, 105, 279, { align: 'center' });

      const safeAdm = String(student.admissionNo || student.id).replace(/[^a-zA-Z0-9]/g, '_');
      doc.save(`SGPC_Fee_Demand_Notice_${safeAdm}.pdf`);
      toast({
        title: 'Demand Notice PDF Downloaded',
        description: `Official fee demand notice with payment portal QR exported for ${student.name}.`,
      });
    } catch (err: unknown) {
      console.error('Error generating Demand Notice PDF:', err);
      toast({
        variant: 'destructive',
        title: 'PDF Generation Failed',
        description: (err instanceof Error ? err.message : String(err)) || 'Could not build demand notice PDF.',
      });
    } finally {
      setIsGeneratingPdf(false);
    }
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
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleDownloadNoticePdf(s)}
                            className="h-8 rounded-xl border-slate-300 text-slate-700 hover:text-indigo-600 hover:border-indigo-300 font-bold text-[10px] uppercase gap-1 shadow-sm"
                            title="Download Official Demand Notice PDF"
                          >
                            <Download className="h-3 w-3" />
                            <span>PDF</span>
                          </Button>
                          <Button
                            size="sm"
                            onClick={() => handlePrintNotice(s)}
                            className="h-8 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-[10px] uppercase gap-1 shadow-sm"
                          >
                            <Eye className="h-3 w-3" />
                            <span>Demand Notice</span>
                          </Button>
                        </div>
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
                  Shiromani Gurdwara Parbandhak Committee, Sri Amritsar Sahib
                </h2>
                <p className="text-xs font-bold text-amber-700 uppercase tracking-widest">
                  Directorate of Education • Institutional Fee Recovery Cell
                </p>
                <div className="p-2 rounded-xl bg-amber-50 border border-amber-200 mt-2 inline-block max-w-lg">
                  <p className="text-xs font-black uppercase text-amber-950">
                    🏛️ {resolvedSchoolName}
                  </p>
                </div>
                <p className="text-[10px] text-slate-500 pt-0.5">
                  Official Statutory Fee Demand Notice • Reg: SGPC/EDU/FEE/{new Date().getFullYear()}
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

              {/* Payment Info & Original Payment Portal QR */}
              <div className="p-4 rounded-2xl bg-gradient-to-br from-slate-50 to-indigo-50/40 border border-indigo-100 space-y-3">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                  <div className="space-y-1.5 text-xs flex-1">
                    <div className="flex items-center gap-1.5">
                      <Badge className="bg-indigo-600 text-white text-[9px] font-black uppercase tracking-wider">
                        Official Zero-Fee Portal
                      </Badge>
                      <span className="text-[10px] font-bold text-slate-500">Instant Verification</span>
                    </div>
                    <div className="bg-white p-2.5 rounded-xl border border-indigo-100 space-y-1">
                      <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Student Payment Portal URL:</span>
                      <p className="font-mono text-[11px] text-indigo-900 font-bold break-all">
                        {paymentPortalUrl}
                      </p>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-[10px] text-slate-600">
                      <div>
                        <span className="text-slate-400 uppercase font-bold text-[9px] block">Fee Collection Bank:</span>
                        <strong className="text-slate-800">{feeBankName}</strong>
                      </div>
                      <div>
                        <span className="text-slate-400 uppercase font-bold text-[9px] block">Institutional UPI VPA:</span>
                        <strong className="text-slate-800 font-mono">{feeUpi}</strong>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 pt-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={handleCopyPortalLink}
                        className="h-7 text-[10px] font-bold rounded-lg border-indigo-200 text-indigo-700 hover:bg-indigo-50 gap-1"
                      >
                        {copiedPortalLink ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                        <span>{copiedPortalLink ? 'Copied' : 'Copy Portal Link'}</span>
                      </Button>
                      <a
                        href={paymentPortalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[10px] font-bold text-indigo-600 hover:text-indigo-800 hover:underline"
                      >
                        <ExternalLink className="h-3 w-3" />
                        <span>Open Fee Portal</span>
                      </a>
                    </div>
                  </div>

                  {noticeQrUrl && (
                    <div className="text-center shrink-0 mx-auto sm:mx-0 p-2.5 bg-white rounded-2xl border border-indigo-200 shadow-sm">
                      <img src={noticeQrUrl} alt="Fee Payment Portal QR" className="h-28 w-28 rounded-xl mx-auto" />
                      <p className="text-[10px] font-black text-indigo-950 mt-1 uppercase tracking-tight">Scan with Camera or UPI</p>
                      <span className="text-[8px] font-semibold text-slate-500 block">Instant Zero-Fee Portal</span>
                    </div>
                  )}
                </div>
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
                  <p className="text-[9px] text-slate-500">{resolvedSchoolName.slice(0, 32)}</p>
                </div>
              </div>
            </div>

            <DialogFooter className="p-4 bg-slate-50 border-t flex flex-col sm:flex-row items-center justify-between gap-3">
              <Button variant="ghost" onClick={() => setNoticeStudent(null)} className="rounded-xl font-bold">
                Close
              </Button>
              <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                <Button
                  onClick={() => handleDownloadNoticePdf(noticeStudent)}
                  disabled={isGeneratingPdf}
                  className="rounded-xl font-black bg-emerald-600 hover:bg-emerald-700 text-white gap-2 shadow-sm"
                >
                  {isGeneratingPdf ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                  Download Notice (PDF)
                </Button>
                <Button
                  onClick={handleExecutePrint}
                  variant="outline"
                  className="rounded-xl font-bold border-slate-300 text-slate-700 hover:bg-slate-100 gap-2"
                >
                  <Printer className="h-4 w-4" />
                  Print Notice
                </Button>
              </div>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

