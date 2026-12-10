'use client';

import * as React from 'react';
import { useSearchParams } from 'next/navigation';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useToast } from '@/hooks/use-toast';
import {
  Download,
  Loader2,
  FileSpreadsheet,
  Printer,
  Calendar,
  Layers,
  ArrowUpDown,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  GraduationCap,
  BarChart3
} from 'lucide-react';
import jsPDF from 'jspdf';
import '../../../../lib/pdf/autotable-compat';
import * as XLSX from 'xlsx';
import { format } from 'date-fns';
import { Suspense } from 'react';
import { cn } from '@/lib/utils';
import { ReportsHub } from '@/components/fees/reports-hub';
import { calculateStudentFeeSummary, isRealizedFeeReceipt } from '@/lib/fee-calculation';
import {
  OFFICIAL_SGPC_FEE_DATA_2024_25,
  OFFICIAL_SGPC_FEE_DATA_2025_26,
  OFFICIAL_SGPC_FEE_DATA_2026_27,
  SgpcFeeSessionDataset,
  SgpcFeeSessionRow
} from '@/lib/sgpc-fee-proformas-data';
import { useLanguage } from '@/context/language-context';

export const dynamic = 'force-dynamic';

const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0
});

const numberFormatter = new Intl.NumberFormat('en-IN', {
  maximumFractionDigits: 0
});

function ClassFeeSummaryContent() {
  const { isPunjabi } = useLanguage();
  const { classFees, currentUser, currentUserProfile, studentReceipts, students, feeStructures, feeDiscounts } = useData();
  const { toast } = useToast();

  // Active view tab:
  // '2025-26': Official 20-col Budget-Comparative Report (FEE DETAIL {2024-25 To 2025-26}.xlsx Sheet 2)
  // '2024-25': Official 16-col Standard Session Audit Report (FEE DETAIL {2024-25 To 2025-26}.xlsx Sheet 1)
  // '2026-27': Proposed Budget Proforma (Aligned with SGPC Budget Files 2026-27)
  // 'live': Dynamic real-time calculation from current institutional Firestore database
  const [selectedSessionTab, setSelectedSessionTab] = React.useState<string>('live');
  const [displayLanguage, setDisplayLanguage] = React.useState<'pa' | 'en' | 'bilingual'>('bilingual');

  // Compute live current system database class fee data
  const liveSystemDataset: SgpcFeeSessionDataset = React.useMemo(() => {
    const rows: SgpcFeeSessionRow[] = (classFees || []).map((cf, index) => {
      const classStudents = (students || []).filter(s => s.classId === cf.id);
      const studentCount = classStudents.length || cf.numberOfStudents || 0;

      let totalGrossFee = 0;
      let totalConcession = 0;
      let totalFines = 0;
      let totalPaid = 0;

      if (classStudents.length > 0) {
        classStudents.forEach(st => {
          const summary = calculateStudentFeeSummary({
            student: st,
            studentReceipts: studentReceipts || [],
            feeStructures: feeStructures || [],
            feeDiscounts: feeDiscounts || []
          });
          totalGrossFee += summary.grossDues;
          totalConcession += summary.approvedDiscount;
          totalFines += summary.effectiveFine;
          totalPaid += summary.paidAmount;
        });
      } else {
        const perStudentBase = (cf.fees || []).reduce((sum, f) => sum + (f.amount || 0), 0);
        totalGrossFee = perStudentBase * studentCount;
        totalPaid = (studentReceipts || [])
          .filter(isRealizedFeeReceipt)
          .filter(r => (students || []).find(s => s.id === r.studentId)?.classId === cf.id)
          .reduce((sum, r) => sum + (r.amount || 0), 0);
      }

      const perStudent = studentCount > 0 ? Math.round(totalGrossFee / studentCount) : 0;
      const outstanding = Math.max(0, totalGrossFee - totalConcession + totalFines - totalPaid);

      return {
        srNo: cf.srNo || index + 1,
        classNameGurmukhi: `${cf.name} - ${cf.section}`,
        classNameEnglish: `${cf.name} - ${cf.section}`,
        studentCount,
        perStudentFeeRate: perStudent,
        totalCollectibleFee: totalGrossFee + totalFines,
        feeCollected: totalPaid,
        outstandingFee: outstanding,
        feeConcession: totalConcession,
        dropoutCount: 0,
        uncollectibleBadDebts: 0,
        netRealizableArrears: outstanding,
        priorArrearsBeforeDate: 0,
        priorArrearsCollectedInSession: 0,
        priorArrearsRemainingAtCutoff: 0,
        totalFeeCollectedInSession: totalPaid,
        carryoverArrearsToNextSession: outstanding
      };
    });

    const totalStudents = rows.reduce((s, r) => s + r.studentCount, 0);
    const totalCollectible = rows.reduce((s, r) => s + r.totalCollectibleFee, 0);
    const totalCollected = rows.reduce((s, r) => s + r.feeCollected, 0);
    const totalOutstanding = rows.reduce((s, r) => s + r.outstandingFee, 0);
    const totalConcessions = rows.reduce((s, r) => s + r.feeConcession, 0);

    const today = new Date();
    const liveStartYear = today.getMonth() >= 3 ? today.getFullYear() : today.getFullYear() - 1;
    const liveSession = `${liveStartYear}-${String(liveStartYear + 1).slice(-2)}`;

    const institutionLabel =
      (currentUserProfile as any)?.schoolName ||
      (currentUserProfile as any)?.branchName ||
      (currentUserProfile as any)?.institutionName ||
      (currentUser as any)?.schoolName ||
      (currentUser as any)?.branchName ||
      (currentUser as any)?.institutionName ||
      'Authorized Institution';

    return {
      session: liveSession,
      schoolName: institutionLabel,
      titleGurmukhi: 'ਲਾਈਵ ਵਿਦਿਅਕ ਸੈਸ਼ਨ - ਰੀਅਲ-ਟਾਈਮ ਫੀਸ ਕੁਲੈਕਸ਼ਨ ਰਜਿਸਟਰ',
      titleEnglish: 'Live Academic Session - Real-time Firestore Ledger Sync',
      columnsType: '16-col-standard',
      rows,
      totalRow: {
        srNo: 'TOTAL',
        classNameGurmukhi: 'ਕੁੱਲ ਜੋੜ (TOTAL)',
        classNameEnglish: 'Grand Total',
        studentCount: totalStudents,
        perStudentFeeRate: totalStudents > 0 ? Math.round(totalCollectible / totalStudents) : 0,
        totalCollectibleFee: totalCollectible,
        feeCollected: totalCollected,
        outstandingFee: totalOutstanding,
        feeConcession: totalConcessions,
        dropoutCount: 0,
        uncollectibleBadDebts: 0,
        netRealizableArrears: totalOutstanding,
        priorArrearsBeforeDate: 0,
        priorArrearsCollectedInSession: 0,
        priorArrearsRemainingAtCutoff: 0,
        totalFeeCollectedInSession: totalCollected,
        carryoverArrearsToNextSession: totalOutstanding
      }
    };
  }, [classFees, currentUser, currentUserProfile, studentReceipts, students, feeStructures, feeDiscounts]);

  const activeDataset: SgpcFeeSessionDataset = React.useMemo(() => {
    const base: SgpcFeeSessionDataset = (() => {
      switch (selectedSessionTab) {
        case '2024-25':
          return OFFICIAL_SGPC_FEE_DATA_2024_25;
        case '2025-26':
          return OFFICIAL_SGPC_FEE_DATA_2025_26;
        case '2026-27':
          return OFFICIAL_SGPC_FEE_DATA_2026_27;
        case 'live':
        default:
          return liveSystemDataset;
      }
    })();
    // The printed TOTAL row is always the arithmetic sum of the rows above it,
    // for archived proformas and live records alike.
    const sum = (key: keyof SgpcFeeSessionRow) =>
      base.rows.reduce((acc, row) => acc + (Number(row[key]) || 0), 0);
    return {
      ...base,
      totalRow: {
        ...base.totalRow,
        studentCount: sum('studentCount'),
        budgetStudentCount: sum('budgetStudentCount'),
        budgetFeeRateOrTotal: sum('budgetFeeRateOrTotal'),
        enrolmentVariance: sum('enrolmentVariance'),
        feeVariance: sum('feeVariance'),
        totalCollectibleFee: sum('totalCollectibleFee'),
        feeCollected: sum('feeCollected'),
        collectionsUpToCutoff: sum('collectionsUpToCutoff'),
        outstandingFee: sum('outstandingFee'),
        feeConcession: sum('feeConcession'),
        dropoutCount: sum('dropoutCount'),
        uncollectibleBadDebts: sum('uncollectibleBadDebts'),
        netRealizableArrears: sum('netRealizableArrears'),
        priorArrearsBeforeDate: sum('priorArrearsBeforeDate'),
        priorArrearsCollectedInSession: sum('priorArrearsCollectedInSession'),
        priorArrearsRemainingAtCutoff: sum('priorArrearsRemainingAtCutoff'),
        totalFeeCollectedInSession: sum('totalFeeCollectedInSession'),
        carryoverArrearsToNextSession: sum('carryoverArrearsToNextSession'),
      },
    };
  }, [selectedSessionTab, liveSystemDataset]);

  // Excel Export matching exact SGPC spreadsheet columns
  const handleExportExcel = () => {
    try {
      const isComparative = activeDataset.columnsType === '20-col-comparative';
      const wsData: any[][] = [];

      // Row 1: Title
      wsData.push([activeDataset.schoolName]);
      wsData.push([]);
      wsData.push([`FEE REPORT {SESSION- ${activeDataset.session}}`]);
      wsData.push([]);

      // Row 5: Headers
      if (isComparative) {
        wsData.push([
          'lVI nM:',
          'klws dw nwm',
          'ivid.dI igxqI',
          '2025-26 bjt Anuswr ividAwrQIAW dI igxqI',
          'bjt Anuswr r`KI PIs',
          'sYsn 2025-26 iv`c G`t jw v`D dwKl hoyey ividAwrQIAW dI igxqI',
          'G`t jw v`D dwKl hoyey ividAwrQIAW dI Pis (+-)',
          'pRqI ivid. PIs dI dr',
          'ku`l vsUlxXog PIs',
          'imqI 31-12-25 qIk vsUl kIqI PIs',
          'bkwieAw PIs',
          'PIs muAwP',
          'pVHweI iv`c C`f gey ivid. dI igxqI',
          'nw vsUl hoeI PIs/ pRwpq nw hox dy Aswr',
          '2025-26 dI Asl bkwieAw PIs',
          '31-3-2025 qON philwN dI ku~l bkwieAw PIs',
          '31-3-2024 qON philwN dI 31-12-25 qIk pRwpq bkwieAw PIs',
          '31-3-2025 qON philwN dI 31-12-2025 qIk Asl bkwieAw PIs',
          '(2025-26) iv~c 31-12-25 qIk pRwpq ku`l PIs',
          '(2025-26) iv~c pRwpq hOxXOg Asl bkwieAw PIs'
        ]);

        activeDataset.rows.forEach(r => {
          wsData.push([
            r.srNo,
            r.classNameEnglish,
            r.studentCount,
            r.budgetStudentCount || 0,
            r.budgetFeeRateOrTotal || 0,
            r.enrolmentVariance || 0,
            r.feeVariance || 0,
            r.perStudentFeeRate,
            r.totalCollectibleFee,
            r.collectionsUpToCutoff || r.feeCollected,
            r.outstandingFee,
            r.feeConcession,
            r.dropoutCount,
            r.uncollectibleBadDebts,
            r.netRealizableArrears,
            r.priorArrearsBeforeDate,
            r.priorArrearsCollectedInSession,
            r.priorArrearsRemainingAtCutoff,
            r.totalFeeCollectedInSession,
            r.carryoverArrearsToNextSession
          ]);
        });

        // Total Row
        const t = activeDataset.totalRow;
        wsData.push([
          'TOTAL =',
          '',
          t.studentCount,
          t.budgetStudentCount || 0,
          t.budgetFeeRateOrTotal || 0,
          t.enrolmentVariance || 0,
          t.feeVariance || 0,
          t.perStudentFeeRate,
          t.totalCollectibleFee,
          t.collectionsUpToCutoff || t.feeCollected,
          t.outstandingFee,
          t.feeConcession,
          t.dropoutCount,
          t.uncollectibleBadDebts,
          t.netRealizableArrears,
          t.priorArrearsBeforeDate,
          t.priorArrearsCollectedInSession,
          t.priorArrearsRemainingAtCutoff,
          t.totalFeeCollectedInSession,
          t.carryoverArrearsToNextSession
        ]);
      } else {
        wsData.push([
          'lVI nM:',
          'klws dw nwm',
          'ivid.dI igxqI',
          'pRqI ivid. PIs dI dr',
          'ku`l vsUlxXog PIs',
          'vsUl kIqI PIs',
          'bkwieAw PIs',
          'PIs muAwP',
          'pVHweI iv`c C`f gey ivid. dI igxqI',
          'nw vsUl hoeI PIs/ pRwpq nw hox dy Aswr',
          '2024-25 dI Asl bkwieAw PIs',
          '31-3-2024 qON pihlwN dI bkwieAw PIs',
          '31-3-2024 qON philwN dI 2024-25 iv~c pRwpq bkwieAw PIs',
          '31-3-2024 qON pihlwN dI 31-3-2025 qIk Asl bkwieAw PIs',
          '(2024-25) iv~c pRwpq ku`l PIs',
          'Agly swlwN (2025-26) iv~c pRwpq hOxXOg ku`l bkwieAw PIs'
        ]);

        activeDataset.rows.forEach(r => {
          wsData.push([
            r.srNo,
            r.classNameEnglish,
            r.studentCount,
            r.perStudentFeeRate,
            r.totalCollectibleFee,
            r.feeCollected,
            r.outstandingFee,
            r.feeConcession,
            r.dropoutCount,
            r.uncollectibleBadDebts,
            r.netRealizableArrears,
            r.priorArrearsBeforeDate,
            r.priorArrearsCollectedInSession,
            r.priorArrearsRemainingAtCutoff,
            r.totalFeeCollectedInSession,
            r.carryoverArrearsToNextSession
          ]);
        });

        const t = activeDataset.totalRow;
        wsData.push([
          'TOTAL =',
          '',
          t.studentCount,
          t.perStudentFeeRate,
          t.totalCollectibleFee,
          t.feeCollected,
          t.outstandingFee,
          t.feeConcession,
          t.dropoutCount,
          t.uncollectibleBadDebts,
          t.netRealizableArrears,
          t.priorArrearsBeforeDate,
          t.priorArrearsCollectedInSession,
          t.priorArrearsRemainingAtCutoff,
          t.totalFeeCollectedInSession,
          t.carryoverArrearsToNextSession
        ]);
      }

      const ws = XLSX.utils.aoa_to_sheet(wsData);
      const totalColumns = isComparative ? 20 : 16;
      ws['!merges'] = [
        { s: { r: 0, c: 0 }, e: { r: 0, c: totalColumns - 1 } },
        { s: { r: 2, c: 0 }, e: { r: 2, c: totalColumns - 1 } },
      ];
      ws['!freeze'] = { xSplit: 2, ySplit: 5, topLeftCell: 'C6', activePane: 'bottomRight', state: 'frozen' };
      ws['!cols'] = Array.from({ length: totalColumns }, (_, index) => ({
        wch: index === 0 ? 8 : index === 1 ? 22 : index <= 7 ? 14 : 16,
      }));
      ws['!rows'] = [{ hpt: 24 }, { hpt: 8 }, { hpt: 22 }, { hpt: 8 }, { hpt: 38 }];
      ws['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: 4, c: 0 }, e: { r: wsData.length - 1, c: totalColumns - 1 } }) };
      ws['!pageMargins'] = { left: 0.25, right: 0.25, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 };
      if (ws['A1']) ws['A1'].s = { font: { bold: true, sz: 16 }, alignment: { horizontal: 'center' } };
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, `FEE_DETAIL_${activeDataset.session.replace(/[^a-zA-Z0-9]/g, '_')}`);
      XLSX.writeFile(wb, `SGPC_Fee_Detail_Report_${activeDataset.session}.xlsx`);

      toast({
        title: 'Excel Export Completed',
        description: `Exported SGPC official fee detail sheet for ${activeDataset.session}`
      });
    } catch (e: any) {
      toast({
        variant: 'destructive',
        title: 'Export Error',
        description: e.message || 'Failed to export fee spreadsheet.'
      });
    }
  };

  // PDF Export
  const handleExportPDF = () => {
    try {
      const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
      doc.setFontSize(13);
      doc.text(activeDataset.schoolName, doc.internal.pageSize.getWidth() / 2, 12, { align: 'center' });
      doc.setFontSize(10);
      doc.text(`${activeDataset.titleEnglish} | Generated on ${format(new Date(), 'dd-MMM-yyyy')}`, doc.internal.pageSize.getWidth() / 2, 18, { align: 'center' });

      const isComparative = activeDataset.columnsType === '20-col-comparative';

      const head = isComparative
        ? [[
            'Sr.',
            'Class',
            'Enrol',
            'Budget Enrol',
            'Budget Fee',
            'Enrol Var',
            'Fee Var',
            'Rate/Std',
            'Total Fee',
            'Dec 31 Recv',
            'Balance',
            'Concession',
            'Drop',
            'Uncollectible',
            'Net Arrear',
            'Prior Arrear',
            'Prior Recv',
            'Prior Rem',
            'Total Recv',
            'Next Carryover'
          ]]
        : [[
            'Sr.',
            'Class',
            'Enrol',
            'Fee Rate',
            'Total Collectible',
            'Collected',
            'Outstanding',
            'Concession',
            'Dropout',
            'Uncollectible',
            'Net Realizable Arrear',
            'Prior Arrear',
            'Prior Recv',
            'Prior Bal',
            'Total Recv In Session',
            'Carryover To Next FY'
          ]];

      const body = activeDataset.rows.map(r => {
        if (isComparative) {
          return [
            r.srNo,
            r.classNameEnglish,
            r.studentCount,
            r.budgetStudentCount || '-',
            numberFormatter.format(r.budgetFeeRateOrTotal || 0),
            r.enrolmentVariance || 0,
            numberFormatter.format(r.feeVariance || 0),
            numberFormatter.format(r.perStudentFeeRate),
            numberFormatter.format(r.totalCollectibleFee),
            numberFormatter.format(r.collectionsUpToCutoff || r.feeCollected),
            numberFormatter.format(r.outstandingFee),
            numberFormatter.format(r.feeConcession),
            r.dropoutCount,
            numberFormatter.format(r.uncollectibleBadDebts),
            numberFormatter.format(r.netRealizableArrears),
            numberFormatter.format(r.priorArrearsBeforeDate),
            numberFormatter.format(r.priorArrearsCollectedInSession),
            numberFormatter.format(r.priorArrearsRemainingAtCutoff),
            numberFormatter.format(r.totalFeeCollectedInSession),
            numberFormatter.format(r.carryoverArrearsToNextSession)
          ];
        } else {
          return [
            r.srNo,
            r.classNameEnglish,
            r.studentCount,
            numberFormatter.format(r.perStudentFeeRate),
            numberFormatter.format(r.totalCollectibleFee),
            numberFormatter.format(r.feeCollected),
            numberFormatter.format(r.outstandingFee),
            numberFormatter.format(r.feeConcession),
            r.dropoutCount,
            numberFormatter.format(r.uncollectibleBadDebts),
            numberFormatter.format(r.netRealizableArrears),
            numberFormatter.format(r.priorArrearsBeforeDate),
            numberFormatter.format(r.priorArrearsCollectedInSession),
            numberFormatter.format(r.priorArrearsRemainingAtCutoff),
            numberFormatter.format(r.totalFeeCollectedInSession),
            numberFormatter.format(r.carryoverArrearsToNextSession)
          ];
        }
      });

      const t = activeDataset.totalRow;
      const foot = isComparative
        ? [[
            'TOTAL',
            '',
            t.studentCount,
            t.budgetStudentCount || '-',
            numberFormatter.format(t.budgetFeeRateOrTotal || 0),
            t.enrolmentVariance || 0,
            numberFormatter.format(t.feeVariance || 0),
            numberFormatter.format(t.perStudentFeeRate),
            numberFormatter.format(t.totalCollectibleFee),
            numberFormatter.format(t.collectionsUpToCutoff || t.feeCollected),
            numberFormatter.format(t.outstandingFee),
            numberFormatter.format(t.feeConcession),
            t.dropoutCount,
            numberFormatter.format(t.uncollectibleBadDebts),
            numberFormatter.format(t.netRealizableArrears),
            numberFormatter.format(t.priorArrearsBeforeDate),
            numberFormatter.format(t.priorArrearsCollectedInSession),
            numberFormatter.format(t.priorArrearsRemainingAtCutoff),
            numberFormatter.format(t.totalFeeCollectedInSession),
            numberFormatter.format(t.carryoverArrearsToNextSession)
          ]]
        : [[
            'TOTAL',
            '',
            t.studentCount,
            numberFormatter.format(t.perStudentFeeRate),
            numberFormatter.format(t.totalCollectibleFee),
            numberFormatter.format(t.feeCollected),
            numberFormatter.format(t.outstandingFee),
            numberFormatter.format(t.feeConcession),
            t.dropoutCount,
            numberFormatter.format(t.uncollectibleBadDebts),
            numberFormatter.format(t.netRealizableArrears),
            numberFormatter.format(t.priorArrearsBeforeDate),
            numberFormatter.format(t.priorArrearsCollectedInSession),
            numberFormatter.format(t.priorArrearsRemainingAtCutoff),
            numberFormatter.format(t.totalFeeCollectedInSession),
            numberFormatter.format(t.carryoverArrearsToNextSession)
          ]];

      (doc as any).autoTable({
        head,
        body,
        foot,
        startY: 23,
        margin: { top: 23, left: 4, right: 4, bottom: 10 },
        tableWidth: 'wrap',
        styles: { fontSize: isComparative ? 5.5 : 6.5, cellPadding: 1.2, halign: 'right', overflow: 'linebreak', valign: 'middle' },
        headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontStyle: 'bold', halign: 'center' },
        footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold' },
        columnStyles: {
          0: { halign: 'center', cellWidth: 8 },
          1: { halign: 'left', cellWidth: 22 }
        }
      });

      doc.save(`SGPC_Fee_Summary_${activeDataset.session}.pdf`);
      toast({
        title: 'PDF Export Ready',
        description: 'Landscape SGPC audit proforma PDF downloaded successfully.'
      });
    } catch (e: any) {
      toast({
        variant: 'destructive',
        title: 'PDF Export Failed',
        description: e.message
      });
    }
  };

  const isComparative = activeDataset.columnsType === '20-col-comparative';

  return (
    <div className="space-y-6 text-slate-900 dark:text-slate-100">
      {/* Top Header Card */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 bg-gradient-to-r from-slate-900 via-blue-950 to-slate-900 text-white p-6 rounded-2xl shadow-xl">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-black tracking-widest uppercase bg-amber-500/20 text-amber-300 border border-amber-400/30 px-2.5 py-0.5 rounded-full">
              ਸ਼੍ਰੋਮਣੀ ਗੁਰਦੁਆਰਾ ਪ੍ਰਬੰਧਕ ਕਮੇਟੀ (SGPC) ਅਧਿਕਾਰਤ ਫਾਰਮੈਟ
            </span>
            <Badge variant="outline" className="text-white border-white/20 text-[11px]">
              FEE DETAIL 2024-25 TO 2025-26 & 2026-27
            </Badge>
          </div>
          <h1 className="text-2xl lg:text-3xl font-black tracking-tight text-white">
            {activeDataset.schoolName}
          </h1>
          <p className="text-sm text-slate-300 max-w-3xl">
            {displayLanguage === 'pa'
              ? activeDataset.titleGurmukhi
              : displayLanguage === 'en'
              ? activeDataset.titleEnglish
              : `${activeDataset.titleGurmukhi} / ${activeDataset.titleEnglish}`}
          </p>
        </div>

        {/* Action Controls */}
        <div className="flex flex-wrap items-center gap-2 self-start lg:self-center">
          <div className="flex items-center rounded-lg bg-slate-800 p-1 border border-slate-700">
            <Button
              variant={displayLanguage === 'bilingual' ? 'secondary' : 'ghost'}
              size="sm"
              onClick={() => setDisplayLanguage('bilingual')}
              className="text-xs h-7 px-2"
            >
              ਦੋਭਾਸ਼ੀ (Bilingual)
            </Button>
            <Button
              variant={displayLanguage === 'pa' ? 'secondary' : 'ghost'}
              size="sm"
              onClick={() => setDisplayLanguage('pa')}
              className="text-xs h-7 px-2"
            >
              ਪੰਜਾਬੀ (Raavi)
            </Button>
            <Button
              variant={displayLanguage === 'en' ? 'secondary' : 'ghost'}
              size="sm"
              onClick={() => setDisplayLanguage('en')}
              className="text-xs h-7 px-2"
            >
              English
            </Button>
          </div>



          <Button
            onClick={handleExportPDF}
            className="bg-blue-600 hover:bg-blue-700 text-white text-xs h-9 shadow-md flex items-center gap-1.5"
          >
            <Download className="w-4 h-4" />
            PDF Proforma
          </Button>
        </div>
      </div>

      {/* Session Selection Navigation */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-4">
        <Tabs value={selectedSessionTab} onValueChange={setSelectedSessionTab} className="w-full sm:w-auto">
          <TabsList className="grid grid-cols-2 sm:grid-cols-4 h-auto p-1 bg-muted/70">
            <TabsTrigger value="2025-26" className="text-xs py-2 px-3 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground font-semibold">
              <Calendar className="w-3.5 h-3.5 mr-1.5" />
              ਸੈਸ਼ਨ 2025-26 (20-Col Comparative)
            </TabsTrigger>
            <TabsTrigger value="2024-25" className="text-xs py-2 px-3 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground font-semibold">
              <Calendar className="w-3.5 h-3.5 mr-1.5" />
              ਸੈਸ਼ਨ 2024-25 (16-Col Standard)
            </TabsTrigger>
            <TabsTrigger value="2026-27" className="text-xs py-2 px-3 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground font-semibold">
              <GraduationCap className="w-3.5 h-3.5 mr-1.5" />
              ਸੈਸ਼ਨ 2026-27 (Budget Estimates)
            </TabsTrigger>
            <TabsTrigger value="live" className="text-xs py-2 px-3 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground font-semibold">
              <Layers className="w-3.5 h-3.5 mr-1.5" />
              ਲਾਈਵ ਡੇਟਾਬੇਸ (Live Firestore Sync)
            </TabsTrigger>
          </TabsList>
        </Tabs>

        {/* Quick summary badges */}
        <div className="flex flex-wrap items-center gap-3 text-xs font-semibold">
          <span className="bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 px-3 py-1.5 rounded-lg">
            ਵਿਦਿਆਰਥੀ ਗਿਣਤੀ: <strong className="text-sm font-black">{activeDataset.totalRow.studentCount}</strong>
          </span>
          <span className="bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 px-3 py-1.5 rounded-lg">
            ਕੁੱਲ ਵਸੂਲ ਫੀਸ: <strong className="text-sm font-black">{currencyFormatter.format(activeDataset.totalRow.totalFeeCollectedInSession)}</strong>
          </span>
          <span className="bg-amber-50 dark:bg-amber-950 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 px-3 py-1.5 rounded-lg">
            ਅਸਲ ਬਕਾਇਆ: <strong className="text-sm font-black">{currencyFormatter.format(activeDataset.totalRow.carryoverArrearsToNextSession)}</strong>
          </span>
        </div>
      </div>

      {/* Main Table Card */}
      <Card className="border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        <CardHeader className="bg-slate-50/70 dark:bg-slate-900/40 border-b border-slate-200 dark:border-slate-800 py-3.5 px-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                <FileSpreadsheet className="w-4 h-4 text-primary" />
                {displayLanguage === 'en' ? activeDataset.titleEnglish : activeDataset.titleGurmukhi}
              </CardTitle>
              <CardDescription className="text-xs">
                {isComparative
                  ? 'Official 20-Column SGPC Institutional Proforma comparing target enrolment, fee variance, cutoff collections (31-12-2025), and net prior arrears.'
                  : 'Official 16-Column SGPC Annual Audit Proforma recording collectibles, realized fees, dropouts/bad debts, prior session realizations, and carryovers.'}
              </CardDescription>
            </div>
            {activeDataset.cutoffDate && (
              <Badge variant="outline" className="bg-amber-50 text-amber-800 border-amber-300 text-xs self-start">
                ਕੱਟ-ਆਫ ਮਿਤੀ: {activeDataset.cutoffDate}
              </Badge>
            )}
          </div>
        </CardHeader>

        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse min-w-[1500px]">
              {/* Table Column Headers */}
              <thead>
                <tr className="bg-slate-800 text-white text-[11px] font-semibold border-b border-slate-700">
                  <th className="p-2.5 text-center border-r border-slate-700 w-12">
                    {displayLanguage === 'pa' ? 'ਲੜੀ' : 'Sr. No.'}
                  </th>
                  <th className="p-2.5 border-r border-slate-700 min-w-[130px]">
                    {displayLanguage === 'pa' ? 'ਕਲਾਸ ਦਾ ਨਾਮ' : displayLanguage === 'en' ? 'Class Name' : 'ਕਲਾਸ ਦਾ ਨਾਮ / Class'}
                  </th>
                  <th className="p-2.5 text-center border-r border-slate-700">
                    {displayLanguage === 'pa' ? 'ਵਿਦਿ. ਗਿਣਤੀ' : 'Students'}
                  </th>

                  {/* Comparative Columns (2025-26 & 2026-27) */}
                  {isComparative && (
                    <>
                      <th className="p-2.5 text-center border-r border-slate-700 bg-slate-900/90 text-amber-300">
                        {displayLanguage === 'pa' ? 'ਬਜਟ ਅਨੁਸਾਰ ਗਿਣਤੀ' : 'Budget Std'}
                      </th>
                      <th className="p-2.5 text-right border-r border-slate-700 bg-slate-900/90 text-amber-300">
                        {displayLanguage === 'pa' ? 'ਬਜਟ ਫੀਸ ਟੀਚਾ' : 'Budget Fee Target'}
                      </th>
                      <th className="p-2.5 text-center border-r border-slate-700">
                        {displayLanguage === 'pa' ? 'ਘੱਟ/ਵੱਧ ਵਿਦਿ.' : 'Enrol Diff (+/-)'}
                      </th>
                      <th className="p-2.5 text-right border-r border-slate-700">
                        {displayLanguage === 'pa' ? 'ਘੱਟ/ਵੱਧ ਫੀਸ' : 'Fee Diff (+/-)'}
                      </th>
                    </>
                  )}

                  <th className="p-2.5 text-right border-r border-slate-700">
                    {displayLanguage === 'pa' ? 'ਪ੍ਰਤੀ ਵਿਦਿ. ਫੀਸ ਦਰ' : 'Fee Rate/Std'}
                  </th>
                  <th className="p-2.5 text-right border-r border-slate-700 font-bold bg-slate-900/60">
                    {displayLanguage === 'pa' ? 'ਕੁੱਲ ਵਸੂਲਣਯੋਗ ਫੀਸ' : 'Total Collectible'}
                  </th>
                  <th className="p-2.5 text-right border-r border-slate-700 font-bold text-emerald-300 bg-emerald-950/40">
                    {isComparative
                      ? displayLanguage === 'pa'
                        ? '31-12-25 ਤੱਕ ਵਸੂਲ ਫੀਸ'
                        : 'Collected (31-12 Cutoff)'
                      : displayLanguage === 'pa'
                      ? 'ਵਸੂਲ ਕੀਤੀ ਫੀਸ'
                      : 'Fee Collected'}
                  </th>
                  <th className="p-2.5 text-right border-r border-slate-700 font-bold text-amber-200">
                    {displayLanguage === 'pa' ? 'ਬਕਾਇਆ ਫੀਸ' : 'Outstanding Fee'}
                  </th>
                  <th className="p-2.5 text-right border-r border-slate-700">
                    {displayLanguage === 'pa' ? 'ਫੀਸ ਮੁਆਫ' : 'Fee Concession'}
                  </th>
                  <th className="p-2.5 text-center border-r border-slate-700">
                    {displayLanguage === 'pa' ? 'ਛੱਡ ਗਏ ਵਿਦਿ.' : 'Dropout Count'}
                  </th>
                  <th className="p-2.5 text-right border-r border-slate-700 text-rose-300">
                    {displayLanguage === 'pa' ? 'ਨਾ ਵਸੂਲ ਹੋਈ ਫੀਸ' : 'Uncollectible/Bad'}
                  </th>
                  <th className="p-2.5 text-right border-r border-slate-700 font-bold bg-slate-900/60">
                    {displayLanguage === 'pa' ? 'ਅਸਲ ਬਕਾਇਆ ਫੀਸ' : 'Net Current Arrears'}
                  </th>
                  <th className="p-2.5 text-right border-r border-slate-700">
                    {displayLanguage === 'pa' ? 'ਪਿਛਲਾ ਬਕਾਇਆ' : 'Prior Arrears'}
                  </th>
                  <th className="p-2.5 text-right border-r border-slate-700 text-emerald-300">
                    {displayLanguage === 'pa' ? 'ਪਿਛਲਾ ਵਸੂਲ ਹੋਇਆ' : 'Prior Recv In Session'}
                  </th>
                  <th className="p-2.5 text-right border-r border-slate-700">
                    {displayLanguage === 'pa' ? 'ਪਿਛਲਾ ਸ਼ੇਸ਼ ਬਕਾਇਆ' : 'Prior Arrear Rem.'}
                  </th>
                  <th className="p-2.5 text-right border-r border-slate-700 font-black bg-emerald-950/60 text-emerald-300">
                    {displayLanguage === 'pa' ? 'ਸੈਸ਼ਨ ਦੀ ਕੁੱਲ ਵਸੂਲੀ' : 'Total Gross Recv'}
                  </th>
                  <th className="p-2.5 text-right font-black bg-amber-950/60 text-amber-300">
                    {displayLanguage === 'pa' ? 'ਅਗਲੇ ਸਾਲ ਵਸੂਲਣਯੋਗ ਕੁੱਲ ਬਕਾਇਆ' : 'Carryover Arrears'}
                  </th>
                </tr>
              </thead>

              {/* Table Data Rows */}
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {activeDataset.rows.length === 0 ? (
                  <tr>
                    <td colSpan={isComparative ? 20 : 16} className="p-8 text-center text-sm font-semibold text-slate-500">
                      No fee records are available for this institution/session. Select Live after records are loaded.
                    </td>
                  </tr>
                ) : activeDataset.rows.map((row, idx) => (
                  <tr
                    key={row.srNo || idx}
                    className="hover:bg-blue-50/50 dark:hover:bg-slate-800/50 transition-colors"
                  >
                    <td className="p-2.5 text-center border-r border-slate-200 dark:border-slate-800 font-mono text-slate-500">
                      {row.srNo}
                    </td>
                    <td className="p-2.5 border-r border-slate-200 dark:border-slate-800 font-semibold">
                      <div>
                        {displayLanguage === 'en'
                          ? row.classNameEnglish
                          : displayLanguage === 'pa'
                          ? row.classNameGurmukhi
                          : (
                            <div>
                              <span>{row.classNameGurmukhi}</span>
                              <span className="block text-[10px] text-muted-foreground font-normal">
                                {row.classNameEnglish}
                              </span>
                            </div>
                          )}
                      </div>
                    </td>
                    <td className="p-2.5 text-center border-r border-slate-200 dark:border-slate-800 font-mono font-bold">
                      {row.studentCount}
                    </td>

                    {/* Comparative Columns */}
                    {isComparative && (
                      <>
                        <td className="p-2.5 text-center border-r border-slate-200 dark:border-slate-800 font-mono text-slate-600 dark:text-slate-400">
                          {row.budgetStudentCount || '-'}
                        </td>
                        <td className="p-2.5 text-right border-r border-slate-200 dark:border-slate-800 font-mono text-slate-600 dark:text-slate-400">
                          {row.budgetFeeRateOrTotal ? numberFormatter.format(row.budgetFeeRateOrTotal) : '-'}
                        </td>
                        <td
                          className={`p-2.5 text-center border-r border-slate-200 dark:border-slate-800 font-mono font-bold ${
                            (row.enrolmentVariance || 0) < 0
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : (row.enrolmentVariance || 0) > 0
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-slate-500'
                          }`}
                        >
                          {row.enrolmentVariance !== undefined ? row.enrolmentVariance : '-'}
                        </td>
                        <td
                          className={`p-2.5 text-right border-r border-slate-200 dark:border-slate-800 font-mono font-bold ${
                            (row.feeVariance || 0) < 0
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : (row.feeVariance || 0) > 0
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-slate-500'
                          }`}
                        >
                          {row.feeVariance !== undefined ? numberFormatter.format(row.feeVariance) : '-'}
                        </td>
                      </>
                    )}

                    <td className="p-2.5 text-right border-r border-slate-200 dark:border-slate-800 font-mono text-slate-600 dark:text-slate-400">
                      {numberFormatter.format(row.perStudentFeeRate)}
                    </td>
                    <td className="p-2.5 text-right border-r border-slate-200 dark:border-slate-800 font-mono font-bold text-slate-900 dark:text-slate-100 bg-slate-50/60 dark:bg-slate-900/30">
                      {numberFormatter.format(row.totalCollectibleFee)}
                    </td>
                    <td className="p-2.5 text-right border-r border-slate-200 dark:border-slate-800 font-mono font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50/30 dark:bg-emerald-950/20">
                      {numberFormatter.format(row.collectionsUpToCutoff || row.feeCollected)}
                    </td>
                    <td className="p-2.5 text-right border-r border-slate-200 dark:border-slate-800 font-mono text-amber-700 dark:text-amber-400 font-medium">
                      {numberFormatter.format(row.outstandingFee)}
                    </td>
                    <td className="p-2.5 text-right border-r border-slate-200 dark:border-slate-800 font-mono text-slate-500">
                      {row.feeConcession ? numberFormatter.format(row.feeConcession) : '-'}
                    </td>
                    <td className="p-2.5 text-center border-r border-slate-200 dark:border-slate-800 font-mono text-slate-600">
                      {row.dropoutCount || '-'}
                    </td>
                    <td className="p-2.5 text-right border-r border-slate-200 dark:border-slate-800 font-mono text-rose-600 dark:text-rose-400">
                      {row.uncollectibleBadDebts ? numberFormatter.format(row.uncollectibleBadDebts) : '-'}
                    </td>
                    <td className="p-2.5 text-right border-r border-slate-200 dark:border-slate-800 font-mono font-bold text-slate-900 dark:text-slate-100">
                      {numberFormatter.format(row.netRealizableArrears)}
                    </td>
                    <td className="p-2.5 text-right border-r border-slate-200 dark:border-slate-800 font-mono text-slate-600 dark:text-slate-400">
                      {row.priorArrearsBeforeDate ? numberFormatter.format(row.priorArrearsBeforeDate) : '-'}
                    </td>
                    <td className="p-2.5 text-right border-r border-slate-200 dark:border-slate-800 font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                      {row.priorArrearsCollectedInSession ? numberFormatter.format(row.priorArrearsCollectedInSession) : '-'}
                    </td>
                    <td className="p-2.5 text-right border-r border-slate-200 dark:border-slate-800 font-mono text-slate-600 dark:text-slate-400">
                      {row.priorArrearsRemainingAtCutoff ? numberFormatter.format(row.priorArrearsRemainingAtCutoff) : '-'}
                    </td>
                    <td className="p-2.5 text-right border-r border-slate-200 dark:border-slate-800 font-mono font-black text-emerald-700 dark:text-emerald-300 bg-emerald-50/50 dark:bg-emerald-950/30">
                      {numberFormatter.format(row.totalFeeCollectedInSession)}
                    </td>
                    <td className="p-2.5 text-right font-mono font-black text-amber-700 dark:text-amber-300 bg-amber-50/50 dark:bg-amber-950/30">
                      {numberFormatter.format(row.carryoverArrearsToNextSession)}
                    </td>
                  </tr>
                ))}
              </tbody>

              {/* Table Footer: Official SGPC Grand Totals */}
              <tfoot>
                <tr className="bg-slate-200 dark:bg-slate-800 text-slate-950 dark:text-white font-black text-xs border-t-2 border-slate-400 dark:border-slate-600">
                  <td colSpan={2} className="p-3 text-center border-r border-slate-300 dark:border-slate-700 uppercase tracking-wide">
                    {displayLanguage === 'pa' ? 'ਕੁੱਲ ਜੋੜ (TOTAL)' : 'Grand Total'}
                  </td>
                  <td className="p-3 text-center border-r border-slate-300 dark:border-slate-700 font-mono text-sm">
                    {activeDataset.totalRow.studentCount}
                  </td>

                  {/* Comparative Summary Totals */}
                  {isComparative && (
                    <>
                      <td className="p-3 text-center border-r border-slate-300 dark:border-slate-700 font-mono">
                        {activeDataset.totalRow.budgetStudentCount || '-'}
                      </td>
                      <td className="p-3 text-right border-r border-slate-300 dark:border-slate-700 font-mono">
                        {activeDataset.totalRow.budgetFeeRateOrTotal ? numberFormatter.format(activeDataset.totalRow.budgetFeeRateOrTotal) : '-'}
                      </td>
                      <td className="p-3 text-center border-r border-slate-300 dark:border-slate-700 font-mono">
                        {activeDataset.totalRow.enrolmentVariance || '-'}
                      </td>
                      <td className="p-3 text-right border-r border-slate-300 dark:border-slate-700 font-mono">
                        {activeDataset.totalRow.feeVariance ? numberFormatter.format(activeDataset.totalRow.feeVariance) : '-'}
                      </td>
                    </>
                  )}

                  <td className="p-3 text-right border-r border-slate-300 dark:border-slate-700 font-mono">
                    {numberFormatter.format(activeDataset.totalRow.perStudentFeeRate)}
                  </td>
                  <td className="p-3 text-right border-r border-slate-300 dark:border-slate-700 font-mono text-sm">
                    {numberFormatter.format(activeDataset.totalRow.totalCollectibleFee)}
                  </td>
                  <td className="p-3 text-right border-r border-slate-300 dark:border-slate-700 font-mono text-sm text-emerald-700 dark:text-emerald-300">
                    {numberFormatter.format(activeDataset.totalRow.collectionsUpToCutoff || activeDataset.totalRow.feeCollected)}
                  </td>
                  <td className="p-3 text-right border-r border-slate-300 dark:border-slate-700 font-mono text-amber-700 dark:text-amber-300">
                    {numberFormatter.format(activeDataset.totalRow.outstandingFee)}
                  </td>
                  <td className="p-3 text-right border-r border-slate-300 dark:border-slate-700 font-mono">
                    {activeDataset.totalRow.feeConcession ? numberFormatter.format(activeDataset.totalRow.feeConcession) : '-'}
                  </td>
                  <td className="p-3 text-center border-r border-slate-300 dark:border-slate-700 font-mono">
                    {activeDataset.totalRow.dropoutCount || 0}
                  </td>
                  <td className="p-3 text-right border-r border-slate-300 dark:border-slate-700 font-mono text-rose-700 dark:text-rose-400">
                    {activeDataset.totalRow.uncollectibleBadDebts ? numberFormatter.format(activeDataset.totalRow.uncollectibleBadDebts) : '-'}
                  </td>
                  <td className="p-3 text-right border-r border-slate-300 dark:border-slate-700 font-mono text-sm">
                    {numberFormatter.format(activeDataset.totalRow.netRealizableArrears)}
                  </td>
                  <td className="p-3 text-right border-r border-slate-300 dark:border-slate-700 font-mono">
                    {numberFormatter.format(activeDataset.totalRow.priorArrearsBeforeDate)}
                  </td>
                  <td className="p-3 text-right border-r border-slate-300 dark:border-slate-700 font-mono text-emerald-700 dark:text-emerald-300">
                    {numberFormatter.format(activeDataset.totalRow.priorArrearsCollectedInSession)}
                  </td>
                  <td className="p-3 text-right border-r border-slate-300 dark:border-slate-700 font-mono">
                    {numberFormatter.format(activeDataset.totalRow.priorArrearsRemainingAtCutoff)}
                  </td>
                  <td className="p-3 text-right border-r border-slate-300 dark:border-slate-700 font-mono text-sm text-emerald-700 dark:text-emerald-300 bg-emerald-100/60 dark:bg-emerald-950/40">
                    {numberFormatter.format(activeDataset.totalRow.totalFeeCollectedInSession)}
                  </td>
                  <td className="p-3 text-right font-mono text-sm text-amber-800 dark:text-amber-200 bg-amber-100/60 dark:bg-amber-950/40">
                    {numberFormatter.format(activeDataset.totalRow.carryoverArrearsToNextSession)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Official Sign-off & Audit Certification Footer */}
      <div className="pt-6 grid grid-cols-1 md:grid-cols-3 gap-6 text-center text-xs text-slate-600 dark:text-slate-400 border-t border-slate-200 dark:border-slate-800">
        <div className="space-y-6 p-4 rounded-xl border border-dashed border-slate-300 dark:border-slate-700">
          <div className="border-b border-slate-300 dark:border-slate-700 pb-2 font-bold text-slate-900 dark:text-slate-100">
            Accounts & Fee Incharge
          </div>
          <p className="text-[11px] font-semibold">
            {displayLanguage === 'pa' ? 'ਤਿਆਰ ਕਰਤਾ (ਫੀਸ ਕਲਰਕ / ਲੇਖਾਕਾਰ)' : 'Prepared By (Fee Clerk / Accountant)'}
          </p>
        </div>

        <div className="space-y-6 p-4 rounded-xl border border-dashed border-slate-300 dark:border-slate-700">
          <div className="border-b border-slate-300 dark:border-slate-700 pb-2 font-bold text-slate-900 dark:text-slate-100">
            Principal / Head of Institution
          </div>
          <p className="text-[11px] font-semibold">
            {displayLanguage === 'pa' ? 'ਪ੍ਰਿੰਸੀਪਲ / ਮੁੱਖ ਸੰਸਥਾ ਅਧਿਕਾਰੀ' : 'Verified By (Principal / Manager)'}
          </p>
        </div>

        <div className="space-y-6 p-4 rounded-xl border border-dashed border-slate-300 dark:border-slate-700">
          <div className="border-b border-slate-300 dark:border-slate-700 pb-2 font-bold text-slate-900 dark:text-slate-100">
            SGPC Internal Audit Wing (Education Directorate)
          </div>
          <p className="text-[11px] font-semibold">
            {displayLanguage === 'pa' ? 'ਆਡਿਟ ਸ਼ਾਖਾ (ਸ਼੍ਰੋਮਣੀ ਗੁਰਦੁਆਰਾ ਪ੍ਰਬੰਧਕ ਕਮੇਟੀ)' : 'Certified By SGPC Internal Audit Directorate'}
          </p>
        </div>
      </div>
    </div>
  );
}

function ClassFeeSummaryReportInner() {
  const searchParams = useSearchParams();
  const requestedReportId = searchParams.get('report') || undefined;
  const [reportSuiteView, setReportSuiteView] = React.useState<'suite' | 'proforma'>('suite');

  React.useEffect(() => {
    if (requestedReportId) {
      setReportSuiteView('suite');
    }
  }, [requestedReportId]);

  return (
    <div className="space-y-6">
      {/* Top Navigation Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div className="flex items-center gap-2">
          <Button
            variant={reportSuiteView === 'suite' ? 'default' : 'outline'}
            onClick={() => setReportSuiteView('suite')}
            className={cn(
              "rounded-2xl font-black text-xs uppercase tracking-wider h-11 px-6 gap-2",
              reportSuiteView === 'suite' ? "bg-slate-900 text-white shadow-lg" : "text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800"
            )}
          >
            <BarChart3 className="h-4 w-4 text-amber-400" />
            Fee Reports Suite (Unified Catalog)
          </Button>

          <Button
            variant={reportSuiteView === 'proforma' ? 'default' : 'outline'}
            onClick={() => setReportSuiteView('proforma')}
            className={cn(
              "rounded-2xl font-black text-xs uppercase tracking-wider h-11 px-6 gap-2",
              reportSuiteView === 'proforma' ? "bg-slate-900 text-white shadow-lg" : "text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800"
            )}
          >
            <FileSpreadsheet className="h-4 w-4 text-emerald-400" />
            Official SGPC 20-Col Comparative Proforma
          </Button>
        </div>
      </div>

      {reportSuiteView === 'suite' ? (
        <ReportsHub initialReportId={requestedReportId} />
      ) : (
        <ClassFeeSummaryContent />
      )}
    </div>
  );
}

export default function ClassFeeSummaryReportPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-[60svh] w-full items-center justify-center">
          <div className="flex flex-col items-center gap-4 text-slate-900">
            <Loader2 className="h-10 w-10 animate-spin text-primary opacity-30" />
            <p className="text-[11px] font-black uppercase tracking-[0.2em] text-muted-foreground animate-pulse">
              Loading SGPC Fee Reports...
            </p>
          </div>
        </div>
      }
    >
      <ClassFeeSummaryReportInner />
    </Suspense>
  );
}
