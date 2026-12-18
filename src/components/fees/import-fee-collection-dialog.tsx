'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import type { Student, StudentReceipt } from '@/lib/types';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useToast } from '@/hooks/use-toast';
import * as XLSX from 'xlsx';
import { format, isValid } from 'date-fns';
import { 
  FileSpreadsheet, 
  Upload, 
  Download, 
  CheckCircle2, 
  AlertCircle, 
  XCircle, 
  Loader2, 
  Search, 
  Filter, 
  IndianRupee, 
  Calendar, 
  CreditCard, 
  UserCheck, 
  FileCheck2,
  RefreshCw,
  Sparkles
} from 'lucide-react';
import { v4 as uuidv4 } from 'uuid';
import { inrWholeFormatter as currencyFormatter } from '@/lib/indian-number-formatters';


const FEE_MONTH_NAMES = [
  'April', 'May', 'June', 'July', 'August', 'September',
  'October', 'November', 'December', 'January', 'February', 'March',
];

type PeriodSource = 'column' | 'date' | 'fixed' | 'sheet' | 'installment' | 'none';

const PERIOD_SOURCE_OPTIONS: Array<{ value: PeriodSource; label: string; hint: string }> = [
  { value: 'column', label: '1. Period / month column in the file', hint: 'Reads Period, Month, Fee Month or Period Name from the sheet and normalises it to “April 2025”.' },
  { value: 'date', label: '2. Derive from receipt date', hint: 'Uses the month of each receipt date — best for day-wise ERP collection exports.' },
  { value: 'fixed', label: '3. One fixed month for every row', hint: 'Posts the whole sheet to a single month you choose — best for one month per file.' },
  { value: 'sheet', label: '4. Worksheet name as the month', hint: 'Each sheet is treated as its own month, e.g. sheets named “April-2025”, “May-2025”.' },
  { value: 'installment', label: '5. Instalment / quarter / term column', hint: 'Maps Q1→April, Q2→July, Q3→October, Q4→January of the session.' },
  { value: 'none', label: '6. No month (lump-sum arrears)', hint: 'Registers the collection without a month, e.g. opening balances carried forward.' },
];

interface ParsedReceiptRow {
  rowId: string;
  selected: boolean;
  raw: any;
  admissionNo: string;
  studentName: string;
  className: string;
  section: string;
  receiptNo: string;
  receiptDate: string; // YYYY-MM-DD
  period: string;
  amount: number;
  paymentMode: 'Cash' | 'Cheque' | 'UPI' | 'Card' | 'NEFT' | 'Razorpay' | 'Online';
  referenceNo: string;
  bankName: string;
  narration: string;
  concession: number;
  headName: string;
  // Match results
  matchedStudent: Student | null;
  matchType: 'exact_admission' | 'roll_and_class' | 'fuzzy_name' | 'unmatched';
  matchReason: string;
  /** Same receipt number already seen earlier in this file. */
  duplicate: boolean;
}

export function ImportFeeCollectionDialog({
  trigger,
  open: controlledOpen,
  onOpenChange,
  hideTrigger = false,
}: {
  trigger?: React.ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  hideTrigger?: boolean;
}) {
  const { students, classFees, addStudentReceiptsBatch, currentUserProfile, currentUserRole } = useData();
  const { toast } = useToast();

  const [internalOpen, setInternalOpen] = React.useState(false);
  const open = controlledOpen ?? internalOpen;
  const setOpen = (nextOpen: boolean) => {
    if (controlledOpen === undefined) setInternalOpen(nextOpen);
    onOpenChange?.(nextOpen);
  };
  const [file, setFile] = React.useState<File | null>(null);
  const [isParsing, setIsParsing] = React.useState(false);
  const [isImporting, setIsImporting] = React.useState(false);

  const [parsedRows, setParsedRows] = React.useState<ParsedReceiptRow[]>([]);

  // Month-wise historical ingestion options (financial session runs April → March).
  const currentDate = React.useMemo(() => new Date(), []);
  const [periodSource, setPeriodSource] = React.useState<PeriodSource>('column');
  const [sessionYear, setSessionYear] = React.useState<string>(() => {
    const startYear = currentDate.getMonth() >= 3 ? currentDate.getFullYear() : currentDate.getFullYear() - 1;
    return String(startYear);
  });
  const [fixedMonth, setFixedMonth] = React.useState<string>(() => {
    const monthName = currentDate.toLocaleString('en-US', { month: 'long' });
    return FEE_MONTH_NAMES.includes(monthName) ? monthName : 'April';
  });
  const [previewFilter, setPreviewFilter] = React.useState<'all' | 'matched' | 'unmatched'>('all');
  const [searchQuery, setSearchQuery] = React.useState('');

  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  // Helper to parse Excel dates (number or string)
  const parseExcelDate = (val: any): string => {
    if (!val) return new Date().toISOString().split('T')[0];
    if (val instanceof Date && !isNaN(val.getTime())) {
      return val.toISOString().split('T')[0];
    }
    if (typeof val === 'number') {
      // Excel serial date to JS Date (1900 epoch offset)
      const jsDate = new Date(Math.round((val - 25569) * 86400 * 1000));
      if (!isNaN(jsDate.getTime())) {
        return jsDate.toISOString().split('T')[0];
      }
    }
    const str = String(val).trim();
    // Try DD/MM/YYYY or DD-MM-YYYY
    const dmyMatch = str.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
    if (dmyMatch) {
      const day = dmyMatch[1].padStart(2, '0');
      const month = dmyMatch[2].padStart(2, '0');
      const year = dmyMatch[3];
      return `${year}-${month}-${day}`;
    }
    // Try YYYY-MM-DD
    const ymdMatch = str.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/);
    if (ymdMatch) {
      const year = ymdMatch[1];
      const month = ymdMatch[2].padStart(2, '0');
      const day = ymdMatch[3].padStart(2, '0');
      return `${year}-${month}-${day}`;
    }
    const parsed = new Date(str);
    if (!isNaN(parsed.getTime())) {
      return parsed.toISOString().split('T')[0];
    }
    return new Date().toISOString().split('T')[0];
  };

  // Helper to normalize payment mode
  const normalizePaymentMode = (val: any): 'Cash' | 'Cheque' | 'UPI' | 'Card' | 'NEFT' | 'Razorpay' | 'Online' => {
    const s = String(val || '').toUpperCase().trim();
    if (s.includes('UPI') || s.includes('GPAY') || s.includes('PHONEPE') || s.includes('PAYTM') || s.includes('QR')) return 'UPI';
    if (s.includes('CHEQUE') || s.includes('CHQ') || s.includes('DD')) return 'Cheque';
    if (s.includes('CARD') || s.includes('POS') || s.includes('DEBIT') || s.includes('CREDIT')) return 'Card';
    if (s.includes('NEFT') || s.includes('RTGS') || s.includes('IMPS') || s.includes('BANK TRANSFER')) return 'NEFT';
    if (s.includes('RAZORPAY') || s.includes('GATEWAY')) return 'Razorpay';
    if (s.includes('ONLINE') || s.includes('PORTAL')) return 'Online';
    return 'Cash';
  };

  // 1. Download Sample Excel Report
  const handleDownloadSample = () => {
    const headers = [
      'Receipt No*',
      'Receipt Date* (YYYY-MM-DD)',
      'Admission No*',
      'Student Name',
      'Class Name',
      'Section',
      'Period / Month',
      'Amount Collected*',
      'Payment Mode* (Cash/UPI/Cheque/Card/NEFT)',
      'Reference / UTR / Cheque No',
      'Bank Name',
      'Fee Head',
      'Concession Amount',
      'Narration / Remarks'
    ];

    // Build sample rows using existing active students if available
    const activeSampleStudents = (students || []).slice(0, 5);
    const today = new Date().toISOString().split('T')[0];

    const sampleRows: any[] = [];
    if (activeSampleStudents.length > 0) {
      activeSampleStudents.forEach((s, idx) => {
        const clsName = classFees?.find(c => c.id === s.classId)?.name || '10th';
        sampleRows.push([
          `REC-2025-${String(idx + 101).padStart(4, '0')}`,
          today,
          s.admissionNo,
          s.name,
          clsName,
          s.section || 'A',
          'April 2025',
          2500 + idx * 500,
          idx % 2 === 0 ? 'Cash' : 'UPI',
          idx % 2 === 0 ? '' : `UPI${Date.now() + idx}`,
          idx % 2 === 0 ? '' : 'HDFC Bank',
          'Tuition Fee',
          0,
          'Regular fee realization'
        ]);
      });
    } else {
      sampleRows.push([
        'REC-2025-0101',
        today,
        'ADM2025001',
        'Amrit Singh',
        '10th',
        'A',
        'April 2025',
        3500,
        'Cash',
        '',
        '',
        'Tuition Fee',
        0,
        'Regular fee realization'
      ]);
    }

    const ws = XLSX.utils.aoa_to_sheet([headers, ...sampleRows]);
    ws['!cols'] = [
      { wch: 16 }, { wch: 20 }, { wch: 16 }, { wch: 22 }, { wch: 12 }, { wch: 10 },
      { wch: 14 }, { wch: 18 }, { wch: 20 }, { wch: 24 }, { wch: 16 }, { wch: 16 },
      { wch: 18 }, { wch: 26 }
    ];

    // Second sheet documents the accepted ERP column aliases and month options so a
    // legacy export can be adapted without guessing which header is expected.
    const guideRows: any[][] = [
      ['Accepted Column Names (any one per field is enough)'],
      ['Receipt No', 'Receipt No, Rec No, Receipt Number, Voucher No, Voucher Number, Bill No, Invoice No, Challan No, Transaction ID'],
      ['Receipt Date', 'Receipt Date, Collection Date, Date, Paid Date, Transaction Date, Voucher Date, Invoice Date, Bill Date'],
      ['Admission No', 'Admission No, Adm No, Admission Number, Student Adm No, Student Code, Student ID, Sr No, Roll No'],
      ['Student Name', 'Student Name, Name, Student, Candidate Name, Party Name, Ledger Name, Account Name'],
      ['Class / Section', 'Class Name, Class, Grade, Standard / Section, Sec'],
      ['Amount', 'Amount Collected, Amount, Amount Paid, Paid Amount, Total Paid, Fee Amount, Net Amount, Collection Amount, Received Amount, Deposit Amount, Paid, Collection, Received, Deposit, Credit'],
      ['Payment Mode', 'Payment Mode, Mode, Type, Payment Method, Mode of Payment, Instrument, Instrument Type'],
      ['Reference', 'Reference / UTR / Cheque No, Reference No, UTR, UTR No, Cheque No, Ref No, Instrument No, Transaction Ref'],
      ['Bank', 'Bank Name, Bank, Deposit Bank'],
      ['Fee Head', 'Fee Head, Head, Particulars, Ledger, Account, Fee Type'],
      ['Concession', 'Concession Amount, Concession, Discount'],
      ['Narration', 'Narration / Remarks, Narration, Remarks, Notes, Description'],
      [''],
      ['Fee Month Source (Historical Period Mapping)'],
      ['1. Column in file', 'Period, Period Month, Month, Fee Month, Month Name, Period Name'],
      ['2. Receipt date', 'Month is derived from each receipt date'],
      ['3. Fixed month', 'One month selected in the dialog applies to every row'],
      ['4. Worksheet name', 'Each sheet is read as its own month, e.g. April-2025, May-2025'],
      ['5. Instalment / quarter / term', 'Q1 = April, Q2 = July, Q3 = October, Q4 = January'],
      ['6. No month', 'Lump-sum arrears carried forward without a month'],
      [''],
      ['Layout notes'],
      ['Title rows', 'Company / report titles above the header row are detected and skipped automatically.'],
      ['Multiple sheets', 'Every sheet in the workbook is read; totals and "opening balance" rows are ignored.'],
      ['Duplicates', 'Rows repeating an earlier receipt number are flagged and excluded from the import.'],
    ];
    const guideWs = XLSX.utils.aoa_to_sheet(guideRows);
    guideWs['!cols'] = [{ wch: 28 }, { wch: 110 }];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'FeeCollectionReport');
    XLSX.utils.book_append_sheet(wb, guideWs, 'Accepted Formats & Month Options');
    XLSX.writeFile(wb, 'SGPC_Fee_Collection_Report_Template.xlsx');

    toast({
      title: 'Template Downloaded 📄',
      description: 'Fill in your past fee collection entries and upload below.',
    });
  };

  // 2. Parse Excel File
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    if (selected) {
      setFile(selected);
      processFile(selected);
    }
  };

  const processFile = async (f: File) => {
    setIsParsing(true);
    try {
      const buffer = await f.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: 'array', cellDates: true });

      if (!workbook.SheetNames?.length) {
        throw new Error('The selected file contains no worksheets.');
      }

      // ---- Header-row detection -------------------------------------------------
      // ERP exports usually carry a company title, report name and date line above
      // the real column headers, so the header row is scored instead of assumed.
      const HEADER_HINTS = [
        'admission', 'admno', 'adm', 'student', 'name', 'receipt', 'voucher', 'bill', 'invoice',
        'amount', 'credit', 'paid', 'deposit', 'received', 'collection', 'date', 'class', 'section',
        'mode', 'cash', 'cheque', 'utr', 'bank', 'period', 'month', 'particular', 'ledger', 'head', 'narration',
      ];
      const scoreHeaderRow = (cells: any[]) => {
        let score = 0;
        cells.forEach(cell => {
          const key = String(cell ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
          if (!key) return;
          if (HEADER_HINTS.some(hint => key.includes(hint))) score += 1;
        });
        return score;
      };

      type RawRow = { data: Record<string, unknown>; sheetName: string };
      const rawRows: RawRow[] = [];

      workbook.SheetNames.forEach(sheetName => {
        const worksheet = workbook.Sheets[sheetName];
        if (!worksheet) return;
        const matrix: any[][] = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: '', blankrows: false }) as any[][];
        if (!matrix.length) return;

        let headerIndex = -1;
        let bestScore = 0;
        const scanLimit = Math.min(matrix.length, 25);
        for (let r = 0; r < scanLimit; r += 1) {
          const score = scoreHeaderRow(matrix[r] || []);
          if (score > bestScore) {
            bestScore = score;
            headerIndex = r;
          }
        }
        if (headerIndex < 0 || bestScore < 2) headerIndex = 0;

        const headerCells = (matrix[headerIndex] || []).map(cell => String(cell ?? '').trim());
        matrix.slice(headerIndex + 1).forEach(cells => {
          const record: Record<string, unknown> = {};
          headerCells.forEach((header, columnIndex) => {
            if (header) record[header] = cells[columnIndex] ?? '';
          });
          const hasData = Object.values(record).some(value => String(value ?? '').trim() !== '');
          if (hasData) rawRows.push({ data: record, sheetName });
        });
      });

      if (!rawRows.length) {
        throw new Error('The selected file contains no data rows.');
      }

      // ---- Period helpers -------------------------------------------------------
      const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
      const monthFromDate = (dateStr: string): string => {
        const parsed = new Date(`${dateStr}T00:00:00`);
        if (!isNaN(parsed.getTime())) return `${MONTHS[parsed.getMonth()]} ${parsed.getFullYear()}`;
        return `${MONTHS[new Date().getMonth()]} ${sessionYear}`;
      };
      const normalizePeriod = (raw: any, fallbackYear: string): string => {
        const text = String(raw ?? '').replace(/[._]/g, ' ').replace(/\s+/g, ' ').trim();
        if (!text) return '';
        if (/^(total|grand total|sub total|subtotal|opening|closing|balance|b\/f|c\/f)$/i.test(text)) return '';

        let match = text.match(/^(\d{4})[-\/ ](\d{1,2})$/);
        if (match) {
          const monthIndex = Number(match[2]);
          if (monthIndex >= 1 && monthIndex <= 12) return `${MONTHS[monthIndex - 1]} ${match[1]}`;
        }
        match = text.match(/^(\d{1,2})[-\/ ](\d{4})$/);
        if (match) {
          const monthIndex = Number(match[1]);
          if (monthIndex >= 1 && monthIndex <= 12) return `${MONTHS[monthIndex - 1]} ${match[2]}`;
        }
        match = text.match(/^([A-Za-z]{3,9})[-\/'’ ]*(\d{2,4})$/);
        if (match) {
          const monthIndex = MONTHS.findIndex(month => month.toLowerCase().startsWith(match![1].toLowerCase().slice(0, 3)));
          if (monthIndex >= 0) {
            const year = match[2].length === 2 ? `20${match[2]}` : match[2];
            return `${MONTHS[monthIndex]} ${year}`;
          }
        }
        const bareMonthIndex = MONTHS.findIndex(month => month.toLowerCase() === text.toLowerCase());
        if (bareMonthIndex >= 0) return `${MONTHS[bareMonthIndex]} ${fallbackYear}`;

        const parsedDate = new Date(text);
        if (!isNaN(parsedDate.getTime())) return `${MONTHS[parsedDate.getMonth()]} ${parsedDate.getFullYear()}`;
        return text;
      };

      // Quarter / instalment codes map onto the usual April–March fee cycle.
      const INSTALMENT_MONTHS = ['April', 'July', 'October', 'January'];
      const installmentToPeriod = (raw: any): string => {
        const text = String(raw ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
        if (!text) return '';
        const digit = text.match(/([1-4])/);
        if (!digit) return '';
        if (!/(q|inst|installment|term|quarter|slot)/.test(text)) return '';
        const index = Number(digit[1]) - 1;
        const month = INSTALMENT_MONTHS[index];
        if (!month) return '';
        const year = index === 3 ? String(Number(sessionYear) + 1) : sessionYear;
        return `${month} ${year}`;
      };

      const parseAmount = (value: any): number => {
        if (typeof value === 'number' && Number.isFinite(value)) return Math.abs(value);
        const cleaned = String(value ?? '').replace(/[^0-9.-]+/g, '');
        const numeric = Number(cleaned);
        return Number.isFinite(numeric) ? Math.abs(numeric) : 0;
      };

      // Pre-index existing students for quick matching
      const studentMapByAdm = new Map<string, Student>();
      const studentMapByNameAndClass = new Map<string, Student>();

      (students || []).forEach(s => {
        if (s.admissionNo) {
          studentMapByAdm.set(s.admissionNo.trim().toLowerCase(), s);
        }
        if (s.rollNo && s.classId) {
          studentMapByAdm.set(`${s.classId}_${s.rollNo.trim().toLowerCase()}`, s);
        }
        if (s.name) {
          const cls = classFees?.find(c => c.id === s.classId)?.name || '';
          const key = `${s.name.trim().toLowerCase()}_${cls.trim().toLowerCase()}`;
          studentMapByNameAndClass.set(key, s);
        }
      });

      const seenReceiptNos = new Set<string>();
      const parsed: ParsedReceiptRow[] = [];

      rawRows.forEach((entry, index) => {
        const row = entry.data;
        // Clean and normalize keys
        const mappedRow: Record<string, unknown> = {};
        Object.keys(row).forEach(k => {
          const cleanK = k.toLowerCase().replace(/[^a-z0-9]/g, '');
          mappedRow[cleanK] = row[k];
        });

        // 1. Admission No (ERP variants: Sr No, Student Code, Student ID)
        const adm = String(
          mappedRow['admissionno'] ||
          mappedRow['admno'] ||
          mappedRow['admissionnumber'] ||
          mappedRow['studentadmno'] ||
          mappedRow['studentcode'] ||
          mappedRow['studentid'] ||
          mappedRow['srno'] ||
          mappedRow['rollno'] ||
          ''
        ).trim();

        // 2. Student Name (party / ledger style exports)
        const name = String(
          mappedRow['studentname'] ||
          mappedRow['name'] ||
          mappedRow['student'] ||
          mappedRow['candidatename'] ||
          mappedRow['partyname'] ||
          mappedRow['ledgername'] ||
          mappedRow['accountname'] ||
          ''
        ).trim();

        // 3. Class & Section
        const className = String(
          mappedRow['classname'] ||
          mappedRow['class'] ||
          mappedRow['grade'] ||
          mappedRow['standard'] ||
          ''
        ).trim();

        const section = String(
          mappedRow['section'] ||
          mappedRow['sec'] ||
          ''
        ).trim();

        // 4. Receipt No (voucher / bill / challan style exports)
        let receiptNo = String(
          mappedRow['receiptno'] ||
          mappedRow['recno'] ||
          mappedRow['receiptnumber'] ||
          mappedRow['voucherno'] ||
          mappedRow['vouchernumber'] ||
          mappedRow['billno'] ||
          mappedRow['invoiceno'] ||
          mappedRow['challanno'] ||
          mappedRow['transactionid'] ||
          ''
        ).trim();

        if (!receiptNo) {
          receiptNo = `REC-IMP-${Date.now().toString().slice(-6)}-${index + 1}`;
        }

        // 5. Date
        const rawDate = mappedRow['receiptdate'] || mappedRow['collectiondate'] || mappedRow['date'] ||
          mappedRow['paiddate'] || mappedRow['transactiondate'] || mappedRow['voucherdate'] ||
          mappedRow['invoicedate'] || mappedRow['billdate'];
        const receiptDate = parseExcelDate(rawDate);

        // 6. Period / month column value (resolved later by the chosen strategy)
        const periodColumnValue =
          mappedRow['period'] || mappedRow['periodmonth'] || mappedRow['month'] || mappedRow['feemonth'] ||
          mappedRow['monthname'] || mappedRow['periodname'] || mappedRow['installment'] ||
          mappedRow['instalment'] || mappedRow['quarter'] || mappedRow['term'] || '';

        // 7. Amount (collection reports differ: amount / paid / credit / deposit)
        const primaryAmount = mappedRow['amountcollected'] ?? mappedRow['amount'] ?? mappedRow['amountpaid'] ??
          mappedRow['paidamount'] ?? mappedRow['totalpaid'] ?? mappedRow['feeamount'] ?? mappedRow['netamount'] ??
          mappedRow['collectionamount'] ?? mappedRow['receivedamount'] ?? mappedRow['depositamount'] ??
          mappedRow['paid'] ?? mappedRow['collection'] ?? mappedRow['received'] ?? mappedRow['deposit'];
        let amount = parseAmount(primaryAmount);
        if (!amount) {
          // Tally / ledger exports usually carry the receipt value in the credit column.
          amount = parseAmount(mappedRow['credit'] || mappedRow['creditamount'] || mappedRow['cramount']);
        }

        // 8. Payment Mode
        const rawMode = mappedRow['paymentmode'] || mappedRow['mode'] || mappedRow['type'] ||
          mappedRow['paymentmethod'] || mappedRow['modeofpayment'] || mappedRow['instrument'] ||
          mappedRow['instrumenttype'];
        const paymentMode = normalizePaymentMode(rawMode);

        // 9. Details
        const referenceNo = String(
          mappedRow['referenceutrchequeno'] || mappedRow['referenceno'] || mappedRow['utr'] ||
          mappedRow['utrno'] || mappedRow['chequeno'] || mappedRow['refno'] || mappedRow['instrumentno'] ||
          mappedRow['transactionref'] || ''
        ).trim();
        const bankName = String(mappedRow['bankname'] || mappedRow['bank'] || mappedRow['depositbank'] || '').trim();
        const feeHead = String(
          mappedRow['feehead'] || mappedRow['head'] || mappedRow['particulars'] || mappedRow['ledger'] ||
          mappedRow['account'] || mappedRow['feetype'] || 'Tuition Fee'
        ).trim();
        const concession = parseAmount(mappedRow['concessionamount'] || mappedRow['concession'] || mappedRow['discount'] || 0);
        const narration = String(
          mappedRow['narrationremarks'] || mappedRow['narration'] || mappedRow['remarks'] ||
          mappedRow['notes'] || mappedRow['description'] || 'Imported from past Excel fee collection report'
        ).trim();

        // 10. Fee period by the selected strategy
        let period = '';
        switch (periodSource) {
          case 'column':
            period = normalizePeriod(periodColumnValue, sessionYear);
            break;
          case 'date':
            period = monthFromDate(receiptDate);
            break;
          case 'fixed':
            period = `${fixedMonth} ${sessionYear}`;
            break;
          case 'sheet':
            period = normalizePeriod(entry.sheetName, sessionYear);
            break;
          case 'installment':
            period = installmentToPeriod(periodColumnValue) || normalizePeriod(periodColumnValue, sessionYear);
            break;
          case 'none':
            period = '';
            break;
          default:
            period = normalizePeriod(periodColumnValue, sessionYear);
        }
        if (!period) period = periodSource === 'none' ? '' : 'Past Fee Realization';

        // Match against existing students
        let matchedStudent: Student | null = null;
        let matchType: ParsedReceiptRow['matchType'] = 'unmatched';
        let matchReason = 'Student not found in branch directory';

        if (adm && studentMapByAdm.has(adm.toLowerCase())) {
          matchedStudent = studentMapByAdm.get(adm.toLowerCase())!;
          matchType = 'exact_admission';
          matchReason = `Matched by Adm No (${adm})`;
        } else if (name && className) {
          const key = `${name.toLowerCase()}_${className.toLowerCase()}`;
          if (studentMapByNameAndClass.has(key)) {
            matchedStudent = studentMapByNameAndClass.get(key)!;
            matchType = 'fuzzy_name';
            matchReason = `Matched by Name & Class (${matchedStudent.name}, ${className})`;
          }
        }

        // If no strict match, try fallback search by name only
        if (!matchedStudent && name) {
          const cleanN = name.toLowerCase().replace(/[^a-z]/g, '');
          const byName = (students || []).find(s => s.name.toLowerCase().replace(/[^a-z]/g, '') === cleanN);
          if (byName) {
            matchedStudent = byName;
            matchType = 'fuzzy_name';
            matchReason = `Matched by Student Name (${byName.name})`;
          }
        }

        // 11. In-file duplicate guard: the same receipt must never be posted twice,
        //     otherwise a re-exported sheet silently double-counts collections.
        const receiptKey = receiptNo.trim().toLowerCase();
        const duplicate = seenReceiptNos.has(receiptKey);
        if (!duplicate) seenReceiptNos.add(receiptKey);

        parsed.push({
          rowId: `row_${index}_${uuidv4().substring(0, 6)}`,
          selected: !!matchedStudent && amount > 0 && !duplicate,
          raw: { ...row, __sheet: entry.sheetName },
          admissionNo: adm || (matchedStudent ? matchedStudent.admissionNo : ''),
          studentName: name || (matchedStudent ? matchedStudent.name : 'Unknown Student'),
          className: className || '',
          section: section || '',
          receiptNo,
          receiptDate,
          period,
          amount,
          paymentMode,
          referenceNo,
          bankName,
          narration,
          concession,
          headName: feeHead,
          matchedStudent,
          matchType,
          matchReason,
          duplicate,
        });
      });

      setParsedRows(parsed);
      const duplicateCount = parsed.filter(p => p.duplicate).length;
      toast({
        title: 'Report Parsed Successfully 📊',
        description: `Parsed ${parsed.length} rows across ${workbook.SheetNames.length} sheet(s). ${parsed.filter(p => p.matchedStudent).length} matched students${duplicateCount ? `, ${duplicateCount} duplicate receipt number(s) skipped` : ''}.`,
      });
    } catch (err: unknown) {
      toast({ variant: 'destructive', title: 'File Parsing Error', description: (err instanceof Error ? err.message : String(err)) });
      setParsedRows([]);
    } finally {
      setIsParsing(false);
    }
  };

  // Preview filtering
  const displayedRows = React.useMemo(() => {
    let list = [...parsedRows];
    if (previewFilter === 'matched') {
      list = list.filter(r => r.matchedStudent !== null);
    } else if (previewFilter === 'unmatched') {
      list = list.filter(r => r.matchedStudent === null);
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter(r =>
        r.studentName.toLowerCase().includes(q) ||
        r.admissionNo.toLowerCase().includes(q) ||
        r.receiptNo.toLowerCase().includes(q)
      );
    }
    return list;
  }, [parsedRows, previewFilter, searchQuery]);

  // Statistics
  const stats = React.useMemo(() => {
    const totalCount = parsedRows.length;
    const matchedCount = parsedRows.filter(r => r.matchedStudent !== null).length;
    const unmatchedCount = totalCount - matchedCount;
    const selectedCount = parsedRows.filter(r => r.selected).length;
    const duplicateCount = parsedRows.filter(r => r.duplicate).length;
    const selectedTotalAmount = parsedRows.filter(r => r.selected).reduce((sum, r) => sum + r.amount, 0);

    return { totalCount, matchedCount, unmatchedCount, selectedCount, selectedTotalAmount, duplicateCount };
  }, [parsedRows]);

  // Month-wise realisation preview so a historical batch can be checked per month.
  const monthWiseTotals = React.useMemo(() => {
    const buckets = new Map<string, { count: number; amount: number }>();
    parsedRows.filter(row => row.selected).forEach(row => {
      const key = row.period?.trim() || 'No month';
      const bucket = buckets.get(key) || { count: 0, amount: 0 };
      bucket.count += 1;
      bucket.amount += row.amount;
      buckets.set(key, bucket);
    });
    return Array.from(buckets.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .slice(0, 12);
  }, [parsedRows]);

  // Toggle selection
  const handleToggleSelectAll = (checked: boolean) => {
    setParsedRows(prev =>
      prev.map(row => ({
        ...row,
        selected: checked ? (row.matchedStudent !== null && row.amount > 0) : false,
      }))
    );
  };

  const handleToggleRow = (rowId: string, checked: boolean) => {
    setParsedRows(prev =>
      prev.map(row => (row.rowId === rowId ? { ...row, selected: checked } : row))
    );
  };

  // 3. Import Selected Fee Receipts to Firestore
  const handleExecuteImport = async () => {
    const validRows = parsedRows.filter(r => r.selected && r.matchedStudent && r.amount > 0);
    if (validRows.length === 0) {
      toast({
        variant: 'destructive',
        title: 'No Valid Records',
        description: 'Please select at least one matched fee record with an amount greater than ₹0.',
      });
      return;
    }

    setIsImporting(true);
    try {
      const receiptsPayload: Partial<StudentReceipt>[] = validRows.map(r => {
        const student = r.matchedStudent!;
        const clsName = classFees?.find(c => c.id === student.classId)?.name || r.className || 'General';

        return {
          id: uuidv4(),
          studentId: student.id,
          receiptNo: r.receiptNo,
          amount: r.amount,
          balanceAmount: 0,
          mode: r.paymentMode,
          paymentMode: r.paymentMode,
          receivedOn: `${r.receiptDate}T10:00:00.000Z`,
          transactionDate: `${r.receiptDate}T10:00:00.000Z`,
          period: r.period,
          source: 'excel_import',
          status: 'Paid',
          referenceNo: r.referenceNo || undefined,
          bankName: r.bankName || undefined,
          narration: r.narration || 'Imported from past Excel fee collection report',
          studentName: student.name,
          admissionNo: student.admissionNo,
          className: clsName,
          section: student.section || r.section || 'A',
          items: [
            {
              headId: r.headName ? r.headName.toLowerCase().replace(/\s+/g, '-') : 'tuition-fee',
              headName: r.headName || 'Tuition Fee',
              dueAmount: r.amount,
              paidAmount: r.amount,
            }
          ],
        };
      });

      await addStudentReceiptsBatch(receiptsPayload);

      toast({
        title: 'Fee Collection Ingress Completed 🟢',
        description: `Successfully imported ${receiptsPayload.length} fee receipts totalling ${currencyFormatter.format(stats.selectedTotalAmount)}.`,
      });

      setOpen(false);
      setParsedRows([]);
      setFile(null);
    } catch (err: unknown) {
      toast({ variant: 'destructive', title: 'Import Failed', description: (err instanceof Error ? err.message : String(err)) });
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {!hideTrigger && (
        <DialogTrigger asChild>
          {trigger ? (
            trigger
          ) : (
            <Button
              className="rounded-2xl font-black shadow-md bg-emerald-600 hover:bg-emerald-700 text-white gap-2 h-11 px-5"
            >
              <FileSpreadsheet className="h-4 w-4" />
              <span>Upload Fee Collection (Excel)</span>
            </Button>
          )}
        </DialogTrigger>
      )}

      <DialogContent className="sm:max-w-[95vw] w-full max-h-[94vh] overflow-hidden flex flex-col p-0 rounded-[2rem] border-none shadow-2xl text-slate-900 bg-white">
        {/* Header */}
        <div className="bg-gradient-to-r from-slate-900 via-emerald-950 to-slate-900 text-white p-6 sm:p-8 shrink-0 relative overflow-hidden">
          <div className="absolute top-0 right-0 w-80 h-80 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />
          <div className="relative z-10 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-emerald-400 font-black uppercase tracking-[0.2em] text-[10px]">
                <FileCheck2 className="h-3.5 w-3.5" />
                Historical Ingress & Collection Ingestion
              </div>
              <DialogTitle className="text-2xl sm:text-3xl font-black text-white">
                Upload Already Received Fee (Collection Report Excel)
              </DialogTitle>
              <DialogDescription className="text-slate-300 text-xs font-medium">
                Upload existing or past fee realization sheets exported from legacy software, tally, or spreadsheets to register all collected receipts.
              </DialogDescription>
            </div>

            <div className="flex items-center gap-3">
              <Button
                variant="outline"
                size="sm"
                onClick={handleDownloadSample}
                className="h-10 rounded-xl font-black text-xs uppercase tracking-wider bg-white/10 hover:bg-white/20 text-white border-white/20 gap-2"
              >
                <Download className="h-3.5 w-3.5" /> Download Template
              </Button>
            </div>
          </div>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* File Upload Zone */}
          <div className="border-2 border-dashed border-slate-200 hover:border-emerald-500 transition-colors rounded-3xl p-6 bg-slate-50/60 text-center flex flex-col items-center justify-center">
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileChange}
              accept=".xlsx, .xls, .csv, .tsv, .ods, .txt"
              className="hidden"
            />
            <div className="h-14 w-14 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center mb-3">
              <FileSpreadsheet className="h-7 w-7" />
            </div>
            <h4 className="text-base font-black text-slate-900">
              {file ? file.name : 'Select or Drop Fee Collection Report (.xlsx, .xls, .csv, .ods, .tsv)'}
            </h4>
            <p className="text-xs text-slate-500 max-w-lg mt-1">
              Excel (.xlsx, .xls), CSV, TSV, OpenDocument (.ods) and text tables — including ERP and Tally exports with title rows, multiple sheets, ledger-style credit columns and mixed period formats.
            </p>
            <div className="flex items-center gap-3 mt-4">
              <Button
                onClick={() => fileInputRef.current?.click()}
                disabled={isParsing}
                className="rounded-xl font-black bg-emerald-600 hover:bg-emerald-700 text-white h-10 px-5 shadow-sm"
              >
                {isParsing ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Upload className="h-4 w-4 mr-2" />}
                {file ? 'Replace Excel File' : 'Browse Excel File'}
              </Button>
              {file && (
                <Button
                  variant="outline"
                  onClick={() => processFile(file)}
                  disabled={isParsing}
                  className="rounded-xl font-bold h-10 px-4 gap-1.5"
                >
                  <RefreshCw className="h-3.5 w-3.5" /> Re-parse
                </Button>
              )}
            </div>
          </div>

          {/* Historical period mapping — six supported month-wise strategies */}
          <div className="rounded-3xl border border-indigo-200/70 bg-gradient-to-br from-indigo-50/70 via-white to-emerald-50/50 p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <p className="text-[10px] font-black uppercase tracking-[0.18em] text-indigo-700 flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5" /> Historical Period Mapping
                </p>
                <p className="text-[11px] font-semibold text-slate-600 mt-1">
                  Choose how the fee month is decided for this upload, then apply it to the parsed rows.
                </p>
              </div>
              {file && (
                <Button
                  variant="outline"
                  onClick={() => processFile(file)}
                  disabled={isParsing}
                  className="h-9 rounded-xl font-bold text-xs gap-1.5"
                >
                  {isParsing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                  Apply &amp; Re-parse
                </Button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="space-y-1 md:col-span-2">
                <Label className="text-[9px] font-black uppercase text-muted-foreground">Fee Month Source</Label>
                <Select value={periodSource} onValueChange={value => setPeriodSource(value as PeriodSource)}>
                  <SelectTrigger className="h-10 rounded-xl bg-white border-slate-200 text-xs font-bold">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl">
                    {PERIOD_SOURCE_OPTIONS.map(option => (
                      <SelectItem key={option.value} value={option.value} className="text-xs font-semibold">
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-[9px] font-black uppercase text-muted-foreground">Session Start Year</Label>
                <Input
                  inputMode="numeric"
                  value={sessionYear}
                  onChange={e => setSessionYear(e.target.value.replace(/[^0-9]/g, '').slice(0, 4))}
                  className="h-10 rounded-xl bg-white border-slate-200 text-xs font-bold"
                />
              </div>
              {periodSource === 'fixed' && (
                <div className="space-y-1 md:col-span-1">
                  <Label className="text-[9px] font-black uppercase text-muted-foreground">Month Applied to All Rows</Label>
                  <Select value={fixedMonth} onValueChange={setFixedMonth}>
                    <SelectTrigger className="h-10 rounded-xl bg-white border-slate-200 text-xs font-bold">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl max-h-64">
                      {FEE_MONTH_NAMES.map(month => (
                        <SelectItem key={month} value={month} className="text-xs font-semibold">{month}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>

            <p className="text-[10px] font-semibold text-indigo-900/70">
              {PERIOD_SOURCE_OPTIONS.find(option => option.value === periodSource)?.hint}
            </p>

            {monthWiseTotals.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <span className="text-[9px] font-black uppercase text-slate-500">Month-wise (selected):</span>
                {monthWiseTotals.map(([month, bucket]) => (
                  <span key={month} className="rounded-full bg-white border border-slate-200 px-2 py-0.5 text-[9px] font-black text-slate-700">
                    {month} · {currencyFormatter.format(bucket.amount)} ({bucket.count})
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Metric Cards if Parsed */}
          {parsedRows.length > 0 && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-4">
                <div className="text-[10px] font-black uppercase text-slate-400">Total Rows</div>
                <div className="text-2xl font-black text-slate-900 mt-1">{stats.totalCount}</div>
                <div className="text-[9px] font-bold text-slate-400 mt-0.5">
                  {stats.duplicateCount} duplicate receipt no.
                </div>
              </div>
              <div className="bg-emerald-50 border border-emerald-100 rounded-2xl p-4">
                <div className="text-[10px] font-black uppercase text-emerald-700">Matched Students</div>
                <div className="text-2xl font-black text-emerald-900 mt-1">{stats.matchedCount}</div>
              </div>
              <div className="bg-rose-50 border border-rose-100 rounded-2xl p-4">
                <div className="text-[10px] font-black uppercase text-rose-700">Unmatched</div>
                <div className="text-2xl font-black text-rose-900 mt-1">{stats.unmatchedCount}</div>
              </div>
              <div className="bg-indigo-50 border border-indigo-100 rounded-2xl p-4">
                <div className="text-[10px] font-black uppercase text-indigo-700">Selected Realization</div>
                <div className="text-xl sm:text-2xl font-black text-indigo-950 mt-1 tabular-nums">
                  {currencyFormatter.format(stats.selectedTotalAmount)}
                </div>
              </div>
            </div>
          )}

          {/* Preview Table */}
          {parsedRows.length > 0 && (
            <div className="bg-white border border-slate-200/80 rounded-3xl p-5 shadow-sm space-y-4">
              {/* Toolbar */}
              <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="relative w-full sm:w-72">
                  <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <Input
                    placeholder="Search by student, adm, receipt..."
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    className="pl-10 h-10 rounded-xl bg-slate-50 border-slate-200 text-xs font-medium"
                  />
                </div>

                <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                  <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
                    <Button
                      size="sm"
                      variant={previewFilter === 'all' ? 'default' : 'ghost'}
                      onClick={() => setPreviewFilter('all')}
                      className={`h-8 rounded-lg text-xs font-bold ${previewFilter === 'all' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}
                    >
                      All ({stats.totalCount})
                    </Button>
                    <Button
                      size="sm"
                      variant={previewFilter === 'matched' ? 'default' : 'ghost'}
                      onClick={() => setPreviewFilter('matched')}
                      className={`h-8 rounded-lg text-xs font-bold ${previewFilter === 'matched' ? 'bg-emerald-600 text-white shadow-sm' : 'text-slate-600'}`}
                    >
                      Matched ({stats.matchedCount})
                    </Button>
                    <Button
                      size="sm"
                      variant={previewFilter === 'unmatched' ? 'default' : 'ghost'}
                      onClick={() => setPreviewFilter('unmatched')}
                      className={`h-8 rounded-lg text-xs font-bold ${previewFilter === 'unmatched' ? 'bg-rose-600 text-white shadow-sm' : 'text-slate-600'}`}
                    >
                      Unmatched ({stats.unmatchedCount})
                    </Button>
                  </div>
                </div>
              </div>

              {/* Table */}
              <div className="rounded-2xl border border-slate-100 overflow-hidden">
                <ScrollArea className="h-[380px]">
                  <Table>
                    <TableHeader className="bg-slate-50 border-b border-slate-100 sticky top-0 z-10">
                      <TableRow className="border-none text-slate-500">
                        <TableHead className="w-12 pl-4">
                          <Checkbox
                            checked={stats.selectedCount === stats.matchedCount && stats.matchedCount > 0}
                            onCheckedChange={handleToggleSelectAll}
                            className="rounded-md"
                          />
                        </TableHead>
                        <TableHead className="text-[10px] font-black uppercase">Receipt No</TableHead>
                        <TableHead className="text-[10px] font-black uppercase">Date</TableHead>
                        <TableHead className="text-[10px] font-black uppercase">Fee Month</TableHead>
                        <TableHead className="text-[10px] font-black uppercase">Excel Student Info</TableHead>
                        <TableHead className="text-[10px] font-black uppercase">Matched Registry Student</TableHead>
                        <TableHead className="text-[10px] font-black uppercase text-right">Amount</TableHead>
                        <TableHead className="text-[10px] font-black uppercase text-center">Mode</TableHead>
                        <TableHead className="text-[10px] font-black uppercase pr-4">Match Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {displayedRows.length > 0 ? (
                        displayedRows.map(row => {
                          const isMatched = row.matchedStudent !== null;
                          return (
                            <TableRow
                              key={row.rowId}
                              className={`border-b border-slate-100 transition-colors ${
                                row.selected ? 'bg-emerald-50/50' : 'hover:bg-slate-50/60'
                              }`}
                            >
                              <TableCell className="pl-4 py-3">
                                <Checkbox
                                  checked={row.selected}
                                  disabled={!isMatched || row.amount <= 0 || row.duplicate}
                                  onCheckedChange={v => handleToggleRow(row.rowId, !!v)}
                                  className="rounded-md"
                                />
                              </TableCell>
                              <TableCell className="font-mono text-xs font-black text-slate-900">
                                {row.receiptNo}
                              </TableCell>
                              <TableCell className="text-xs font-medium text-slate-600">
                                {row.receiptDate}
                              </TableCell>
                              <TableCell className="text-[11px] font-bold text-indigo-800">
                                {row.period || '—'}
                              </TableCell>
                              <TableCell>
                                <div className="font-bold text-xs text-slate-800">{row.studentName}</div>
                                <div className="text-[10px] font-mono text-slate-500">
                                  Adm: {row.admissionNo || '—'} {row.className ? `• ${row.className}` : ''}
                                </div>
                              </TableCell>
                              <TableCell>
                                {isMatched ? (
                                  <div>
                                    <div className="font-black text-xs text-emerald-800 flex items-center gap-1.5">
                                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                                      {row.matchedStudent!.name}
                                    </div>
                                    <div className="text-[10px] text-slate-500">
                                      Adm: {row.matchedStudent!.admissionNo} • S/O {row.matchedStudent!.fatherName || 'Guardian'}
                                    </div>
                                  </div>
                                ) : (
                                  <div className="flex items-center gap-1.5 text-xs text-rose-600 font-bold">
                                    <XCircle className="h-3.5 w-3.5 shrink-0" /> No match found
                                  </div>
                                )}
                              </TableCell>
                              <TableCell className="text-right font-black text-sm text-slate-900 tabular-nums">
                                {currencyFormatter.format(row.amount)}
                              </TableCell>
                              <TableCell className="text-center">
                                <Badge variant="outline" className="font-bold text-[9px] uppercase border-slate-200">
                                  {row.paymentMode}
                                </Badge>
                              </TableCell>
                              <TableCell className="pr-4">
                                {row.duplicate && (
                                  <Badge className="bg-rose-600 text-white text-[9px] font-black uppercase border-none mr-1">
                                    Duplicate
                                  </Badge>
                                )}
                                {row.matchType === 'exact_admission' && (
                                  <Badge className="bg-emerald-100 text-emerald-800 text-[9px] font-black uppercase border-none">
                                    Exact Adm
                                  </Badge>
                                )}
                                {row.matchType === 'fuzzy_name' && (
                                  <Badge className="bg-amber-100 text-amber-800 text-[9px] font-black uppercase border-none">
                                    Name Match
                                  </Badge>
                                )}
                                {row.matchType === 'unmatched' && (
                                  <Badge className="bg-rose-100 text-rose-800 text-[9px] font-black uppercase border-none">
                                    Not Found
                                  </Badge>
                                )}
                              </TableCell>
                            </TableRow>
                          );
                        })
                      ) : (
                        <TableRow>
                          <TableCell colSpan={9} className="h-32 text-center text-slate-400 text-xs">
                            No records match the current filter.
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </ScrollArea>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="bg-slate-50 border-t border-slate-200/80 px-6 py-4 flex items-center justify-between shrink-0">
          <div className="text-xs text-slate-500 font-medium">
            Ready to import <span className="font-black text-emerald-700">{stats.selectedCount}</span> receipts (
            <span className="font-bold text-slate-900">{currencyFormatter.format(stats.selectedTotalAmount)}</span>)
          </div>
          <div className="flex items-center gap-3">
            <Button variant="outline" onClick={() => setOpen(false)} className="rounded-xl font-bold h-10 px-5">
              Cancel
            </Button>
            <Button
              onClick={handleExecuteImport}
              disabled={isImporting || stats.selectedCount === 0}
              className="rounded-xl font-black bg-emerald-600 hover:bg-emerald-700 text-white h-10 px-6 shadow-md gap-2"
            >
              {isImporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileCheck2 className="h-4 w-4" />}
              <span>Import ({stats.selectedCount}) Receipts</span>
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
