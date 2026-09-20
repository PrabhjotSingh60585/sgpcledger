'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import type { Student, StudentReceipt, ClassFee, BankDetail, FeeDiscount, AdvanceProof } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { 
    Search, 
    Calculator,
    ChevronRight,
    CheckCircle2,
    Loader2,
    Camera,
    Upload,
    Trash2,
    X,
    RotateCcw,
    UserCircle2,
    Check,
    CreditCard,
    ArrowLeft,
    Hash,
    TicketPercent,
    ArrowDown,
    Printer,
    FileDown,
    ShieldAlert,
    Edit,
    Save
} from 'lucide-react';
import { format, isValid } from 'date-fns';
import { useToast } from '@/hooks/use-toast';
import { v4 as uuidv4 } from 'uuid';
import { Checkbox } from '@/components/ui/checkbox';
import { StudentPaymentQrDialog } from './student-payment-qr-dialog';
import { cn } from '@/lib/utils';
import Image from 'next/image';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Textarea } from '@/components/ui/textarea';
import { EditReceiptDialog } from './edit-receipt-dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { ScrollArea } from '@/components/ui/scroll-area';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';

const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'decimal',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const MONTHS = [
  'April', 'May', 'June', 'July', 'August', 'September', 
  'October', 'November', 'December', 'January', 'February', 'March'
];

interface FeeHeadRow {
    id: string;
    name: string;
    dueAmount: number;
    paidAmount: number;
    selected: boolean;
}

function numberToWords(num: number): string {
    const a = ['', 'One ', 'Two ', 'Three ', 'Four ', 'Five ', 'Six ', 'Seven ', 'Eight ', 'Nine ', 'Ten ', 'Eleven ', 'Twelve ', 'Thirteen ', 'Fourteen ', 'Fifteen ', 'Sixteen ', 'Seventeen ', 'Eighteen ', 'Nineteen '];
    const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

    const numStr = Math.round(num).toString();
    if (numStr.length > 9) return 'overflow';
    const n = ('000000000' + numStr).substr(-9).match(/^(\d{2})(\d{2})(\d{2})(\d{1})(\d{2})$/);
    if (!n) return '';
    let str = '';
    str += (Number(n[1]) != 0) ? (a[Number(n[1])] || b[Number(n[1][0])] + ' ' + a[Number(n[1][1])]) + 'Crore ' : '';
    str += (Number(n[2]) != 0) ? (a[Number(n[2])] || b[Number(n[2][0])] + ' ' + a[Number(n[2][1])]) + 'Lakh ' : '';
    str += (Number(n[3]) != 0) ? (a[Number(n[3])] || b[Number(n[3][0])] + ' ' + a[Number(n[3][1])]) + 'Thousand ' : '';
    str += (Number(n[4]) != 0) ? (a[Number(n[4])] || b[Number(n[4][0])] + ' ' + a[Number(n[4][1])]) + 'Hundred ' : '';
    str += (Number(n[5]) != 0) ? ((str != '') ? 'and ' : '') + (a[Number(n[5])] || b[Number(n[5][0])] + ' ' + a[Number(n[5][1])]) + 'Rupees Only' : 'Rupees Only';
    return str;
}

export function StudentFeeLedger({ student: initialStudent, onBack }: { student: Student | null; onBack: () => void }) {
  const { classFees, studentReceipts, currentUserProfile, students, feeStructures, bankDetails, addStudentReceipt, feeDiscounts, deleteStudentReceipt, currentUserRole, transportRoutes } = useData();
  const { toast } = useToast();
  
  const [currentStudent, setCurrentStudent] = React.useState<Student | null>(initialStudent);
  const [selectedMonth, setSelectedMonth] = React.useState('March');
  const [collectionDate, setSelectedDate] = React.useState(new Date().toISOString().split('T')[0]);
  const [isSearchOpen, setIsSearchOpen] = React.useState(false);
  const [isProcessing, setIsProcessing] = React.useState(false);

  const isAdmin = currentUserRole === 'admin';
  const isBranch = currentUserRole === 'branch';
  const canManageReceipts = isAdmin || isBranch;

  const [feeHeads, setFeeHeads] = React.useState<FeeHeadRow[]>([]);
  const [selectedDiscountId, setSelectedDiscountId] = React.useState<string>('none');
  const [manualDiscountAmount, setManualDiscountAmount] = React.useState<number>(0);
  const [manualReceiptNo, setManualReceiptNo] = React.useState('');
  const [paymentMode, setPaymentMode] = React.useState<'Cash' | 'Cheque' | 'UPI' | 'Card' | 'NEFT' | 'Razorpay'>('Cash');
  const [receivingBankId, setReceivingBankId] = React.useState('');
  const [sourceBankName, setSourceBankName] = React.useState('');
  const [referenceNo, setReferenceNo] = React.useState('');
  const [authorizedBy, setAuthorizedBy] = React.useState('Not Selected');
  const [narration, setNarration] = React.useState('');
  const [receiptProofs, setReceiptProofs] = React.useState<AdvanceProof[]>([]);

  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const [showCamera, setShowCamera] = React.useState(false);

  const studentClass = React.useMemo(() => 
    currentStudent ? classFees?.find(cf => cf.id === currentStudent.classId) : null,
  [classFees, currentStudent]);

  const userReceipts = React.useMemo(() => 
    currentStudent 
      ? (studentReceipts || []).filter(r => r.studentId === currentStudent.id)
        .sort((a,b) => new Date(b.receivedOn).getTime() - new Date(a.receivedOn).getTime())
      : [],
  [studentReceipts, currentStudent]);

  React.useEffect(() => {
    if (currentStudent && !manualReceiptNo) {
        setManualReceiptNo(`REC${Date.now().toString().slice(-6)}`);
    }
  }, [currentStudent, manualReceiptNo]);

  const stopCamera = React.useCallback(() => {
    if (videoRef.current && videoRef.current.srcObject) {
      (videoRef.current.srcObject as MediaStream).getTracks().forEach(track => track.stop());
      videoRef.current.srcObject = null;
    }
    setShowCamera(false);
  }, []);

  const handleCameraOpen = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true });
        setShowCamera(true);
        setTimeout(() => { if (videoRef.current) videoRef.current.srcObject = stream; }, 100);
      } catch (error) { toast({ variant: 'destructive', title: 'Camera Error' }); }
    };
    
   const handleCapture = () => {
    if (videoRef.current) {
      const canvas = document.createElement('canvas');
      canvas.width = videoRef.current.videoWidth;
      canvas.height = videoRef.current.videoHeight;
      canvas.getContext('2d')?.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg');
      setReceiptProofs(prev => [...prev, { dataUrl, fileType: 'image/jpeg', fileName: `capture-${Date.now()}.jpg` }]);
      stopCamera();
    }
  };
  
  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (files) {
      Array.from(files).forEach(file => {
        const reader = new FileReader();
        reader.onload = (e) => {
          const dataUrl = e.target?.result as string;
          setReceiptProofs(prev => [...prev, { dataUrl, fileType: file.type, fileName: file.name }]);
        };
        reader.readAsDataURL(file);
      });
    }
  };

  const handleGetFee = React.useCallback(() => {
    if (!currentStudent || !feeStructures) return;
    const structure = feeStructures.find(fs => fs.classId === currentStudent.classId && fs.section === currentStudent.section);
    if (!structure) {
        toast({ variant: 'destructive', title: 'Logic Missing', description: 'No fee structure defined.' });
        return;
    }
    const endMonthIdx = MONTHS.indexOf(selectedMonth);
    const monthsToCalculate = MONTHS.slice(0, endMonthIdx + 1);
    const headMap = new Map<string, number>();
    structure.heads.forEach(head => {
        let totalDue = 0;
        monthsToCalculate.forEach(month => { totalDue += head.monthlyAmounts[month] || 0; });
        headMap.set(head.name, totalDue);
    });

    // Reconcile paid receipts against standard heads
    userReceipts.forEach(receipt => {
        receipt.items?.forEach(item => {
            if (headMap.has(item.headName)) {
                const current = headMap.get(item.headName) || 0;
                headMap.set(item.headName, Math.max(0, current - item.paidAmount));
            }
        });
    });

    // Transport fee ingress calculation
    const isTransport = Boolean(currentStudent.transportEnrolled || (currentStudent.transportFare && currentStudent.transportFare > 0) || currentStudent.transportRouteId);
    let transportDue = 0;
    let transportHeadName = 'Transport Fee';

    if (isTransport) {
      let monthlyRate = Number(currentStudent.transportFare) || 0;
      if (!monthlyRate && currentStudent.transportRouteId && transportRoutes) {
        const r = transportRoutes.find(x => x.id === currentStudent.transportRouteId);
        if (r) {
          monthlyRate = currentStudent.transportTripType === 'One Side' ? r.fareOneSide : r.fareTwoSide;
        }
      }

      const totalTransportDemand = monthlyRate * monthsToCalculate.length;
      let totalTransportPaid = 0;
      userReceipts.forEach(receipt => {
        receipt.items?.forEach(item => {
          if (item.headId === 'transport-fee' || item.headName.toLowerCase().includes('transport') || item.headName.toLowerCase().includes('fleet')) {
            totalTransportPaid += (item.paidAmount || 0);
          }
        });
      });
      transportDue = Math.max(0, totalTransportDemand - totalTransportPaid);
      const tripLabel = currentStudent.transportTripType ? ` (${currentStudent.transportTripType})` : '';
      const routeLabel = currentStudent.transportRouteName ? ` - ${currentStudent.transportRouteName}` : '';
      transportHeadName = `Transport Fee${tripLabel}${routeLabel}`;
    }

    const newRows: FeeHeadRow[] = [];
    newRows.push({ id: 'last-year-due', name: 'Last Year Dues', dueAmount: 0, paidAmount: 0, selected: false });
    headMap.forEach((due, name) => { if (due > 0) newRows.push({ id: name, name, dueAmount: due, paidAmount: due, selected: true }); });
    if (transportDue > 0) {
      newRows.push({
        id: 'transport-fee',
        name: transportHeadName,
        dueAmount: transportDue,
        paidAmount: transportDue,
        selected: true
      });
    }
    newRows.push({ id: 'late-fine', name: 'Late Fine', dueAmount: 0, paidAmount: 0, selected: false });
    setFeeHeads(newRows);
    toast({ title: 'Dues Calculated', description: isTransport ? `Included Transport Fee (${transportHeadName}).` : undefined });
  }, [currentStudent, feeStructures, selectedMonth, userReceipts, transportRoutes, toast]);

  const subtotal = React.useMemo(() => feeHeads.reduce((sum, h) => sum + (h.selected ? Number(h.paidAmount || 0) : 0), 0), [feeHeads]);
  const activeDiscount = React.useMemo(() => selectedDiscountId === 'none' ? null : feeDiscounts?.find(d => d.id === selectedDiscountId), [selectedDiscountId, feeDiscounts]);
  const calculatedDiscountValue = React.useMemo(() => {
    if (!activeDiscount) return manualDiscountAmount;
    return activeDiscount.discountType === 'Percentage' ? Math.round(subtotal * (activeDiscount.value / 100)) : activeDiscount.value;
  }, [activeDiscount, subtotal, manualDiscountAmount]);

  const depositAmount = Math.max(0, subtotal - calculatedDiscountValue);

  const handleDepositFee = async () => {
    if (!currentStudent || !depositAmount) return;
    if (!manualReceiptNo.trim()) { toast({ variant: 'destructive', title: 'Receipt No. Required' }); return; }
    if (['UPI', 'Card', 'NEFT', 'Cheque'].includes(paymentMode) && receiptProofs.length === 0) {
        toast({ variant: 'destructive', title: 'Audit Failure', description: 'Institutional scan/screenshot required for digital/cheque modes.' });
        return;
    }
    setIsProcessing(true);
    try {
        const items = feeHeads.filter(h => h.selected).map(h => ({ headId: h.id, headName: h.name, dueAmount: h.dueAmount, paidAmount: h.paidAmount }));
        if (calculatedDiscountValue > 0) items.push({ headId: 'discount', headName: activeDiscount ? `Discount: ${activeDiscount.name}` : 'Manual Discount', dueAmount: 0, paidAmount: -Math.abs(calculatedDiscountValue) });
        
        const receiptData: any = {
            studentId: currentStudent.id, 
            receiptNo: manualReceiptNo.trim(), 
            amount: depositAmount, 
            balanceAmount: 0, 
            mode: paymentMode, 
            receivedOn: new Date().toISOString(), 
            transactionDate: new Date(collectionDate).toISOString(), 
            period: `April to ${selectedMonth}`, 
            items: items, 
            proofs: receiptProofs,
            branchId: currentStudent.branchId,
            chequeNo: paymentMode === 'Cheque' ? referenceNo : undefined,
            sourceBank: sourceBankName,
            transactionId: referenceNo
        };
        if (receivingBankId) receiptData.bankAccountId = receivingBankId;
        if (authorizedBy && authorizedBy !== 'Not Selected') receiptData.authorizedBy = authorizedBy;
        if (narration) receiptData.narration = narration;

        await addStudentReceipt(receiptData);
        toast({ title: 'Success', description: 'Receipt generated and instrument logged if applicable.' });
        setManualReceiptNo(`REC${Date.now().toString().slice(-6)}`); setFeeHeads([]); setNarration(''); setReferenceNo(''); setReceiptProofs([]);
    } catch (e: any) { toast({ variant: 'destructive', title: 'Error', description: e.message }); } finally { setIsProcessing(false); }
  };

  const handlePrintReceipt = (receipt: StudentReceipt) => {
    if (!currentStudent) return;
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;
    const itemsHtml = receipt.items?.filter(i => i.paidAmount > 0).map((it, idx) => `<tr><td style="border: 1px solid #e2e8f0; padding: 4px; text-align: center;">${idx + 1}</td><td style="border: 1px solid #e2e8f0; padding: 4px;">${it.headName}</td><td style="border: 1px solid #e2e8f0; padding: 4px; text-align: center;">${receipt.period.split('to')[1]?.trim() || ''}</td><td style="border: 1px solid #e2e8f0; padding: 4px; text-align: right;">${it.paidAmount.toFixed(0)}</td></tr>`).join('') || '';
    const emptyRows = Array.from({ length: Math.max(0, 8 - (receipt.items?.filter(i => i.paidAmount > 0).length || 0)) }).map(() => `<tr><td style="border: 1px solid #e2e8f0; padding: 4px;">&nbsp;</td><td style="border: 1px solid #e2e8f0; padding: 4px;">&nbsp;</td><td style="border: 10px solid #e2e8f0; padding: 4px;">&nbsp;</td><td style="border: 1px solid #e2e8f0; padding: 4px;">&nbsp;</td></tr>`).join('');
    const receiptHtml = `<div style="display: flex; gap: 40px; padding: 20px; font-family: sans-serif; font-size: 10pt; color: #1e293b;">${['SCHOOL\'S COPY', "STUDENT'S COPY"].map(copyType => `<div style="flex: 1; border: 1px solid #e2e8f0; padding: 15px; position: relative; min-width: 400px; box-sizing: border-box;"><div style="background: #334155; color: white; text-align: center; font-weight: bold; padding: 4px; margin-bottom: 10px; font-size: 9pt; border-radius: 4px;">${copyType}</div><div style="text-align: center; margin-bottom: 15px;"><h2 style="margin: 0; font-size: 14pt; font-weight: 900; color: #0f172a;">Baba Ajapal Singh Khalsa Public</h2><h2 style="margin: 0; font-size: 14pt; font-weight: 900; color: #0f172a;">School, Nabha</h2><p style="margin: 5px 0 0; font-size: 8pt;">Alhoran Gate, Nabha</p><p style="margin: 2px 0 0; font-size: 8pt;">Contact: 6239760585</p></div><div style="display: flex; justify-content: space-between; font-size: 8pt; margin-bottom: 10px; border-bottom: 1px solid #f1f5f9; padding-bottom: 5px;"><div><p style="margin: 2px 0;"><b>Rec No:</b> ${receipt.receiptNo}</p><p style="margin: 2px 0;"><b>Student:</b> ${currentStudent.name}</p><p style="margin: 2px 0;"><b>Class:</b> ${studentClass?.name || 'N/A'}</p></div><div style="text-align: right;"><p style="margin: 2px 0;"><b>Date:</b> ${format(new Date(receipt.receivedOn), 'dd/MM/yyyy')}</p><p style="margin: 2px 0;"><b>Adm No:</b> ${currentStudent.admissionNo}</p></div></div><table style="width: 100%; border-collapse: collapse; font-size: 8pt; margin-bottom: 10px;"><thead><tr style="background: #f8fafc;"><th style="text-align: left; padding: 5px; border: 1px solid #e2e8f0;">#</th><th style="text-align: left; padding: 5px; border: 1px solid #e2e8f0;">Fee Head</th><th style="text-align: center; padding: 5px; border: 1px solid #e2e8f0;">Period</th><th style="text-align: right; padding: 5px; border: 1px solid #e2e8f0;">Amount</th></tr></thead><tbody>${itemsHtml}${emptyRows}</tbody><tfoot><tr style="font-weight: bold;"><td colspan="2" style="padding: 5px; border: 1px solid #e2e8f0; text-align: right;">Total</td><td colspan="2" style="text-align: right; padding: 5px; border: 1px solid #e2e8f0;">${currencyFormatter.format(receipt.amount)}</td></tr></tfoot></table><div style="font-size: 8pt; margin-top: 5px;"><p style="margin: 2px 0;"><b>In Words:</b> ${numberToWords(receipt.amount)}</p></div><div style="margin-top: 25px; display: flex; justify-content: flex-end;"><div style="text-align: center; border-top: 1px solid #000; width: 120px; padding-top: 5px; font-size: 7pt; font-weight: bold;">Authorised Signatory</div></div></div>`).join('')}</div>`;
    printWindow.document.write(`<html><head><title>Receipt - ${receipt.receiptNo}</title><style>@page { size: landscape; margin: 0; } body { margin: 0; background: white; }</style></head><body>${receiptHtml}<script>window.onload = () => { setTimeout(() => { window.print(); window.close(); }, 500); };</script></body></html>`);
    printWindow.document.close();
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-500 text-slate-900 pb-20">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
            <h1 className="text-2xl font-black tracking-tight">Student Fee Registry</h1>
            <div className="flex items-center gap-2 text-[10px] font-black uppercase text-muted-foreground tracking-widest">
                <span className="cursor-pointer hover:text-primary" onClick={onBack}>HUB</span> <ChevronRight className="h-2.5 w-2.5" /> 
                <span className="text-orange-600">LEDGER</span>
            </div>
        </div>
        <div className="flex items-center gap-3 ml-auto">
          {currentStudent && <StudentPaymentQrDialog student={currentStudent} />}
          <Button variant="ghost" size="icon" onClick={onBack} className="rounded-full h-10 w-10 p-0 hover:bg-slate-200"><X className="h-5 w-5" /></Button>
        </div>
      </div>

      <Card className="rounded-xl border shadow-sm bg-white overflow-hidden text-slate-900">
        <CardHeader className="py-2 px-6 bg-slate-50 border-b"><CardTitle className="text-[10px] font-black uppercase text-muted-foreground tracking-widest">Registry Selection</CardTitle></CardHeader>
        <CardContent className="p-4 flex flex-col md:flex-row gap-4 items-center">
            <div className="relative flex-1">
                <Popover open={isSearchOpen} onOpenChange={setIsSearchOpen}>
                    <PopoverTrigger asChild><Button variant="outline" className="w-full justify-between h-10 bg-white rounded-md px-4 border-slate-200 font-bold text-slate-900"><div className="flex items-center gap-2"><Search className="h-4 w-4 text-muted-foreground" /><span className="text-slate-900">{currentStudent ? `${currentStudent.name} (${currentStudent.admissionNo})` : "Lookup Student..."}</span></div><ChevronRight className={cn("h-4 w-4 shrink-0 opacity-50 transition-transform", isSearchOpen && "rotate-90")} /></Button></PopoverTrigger>
                    <PopoverContent className="w-[600px] p-0" align="start">
                        <Command className="text-slate-900">
                            <CommandInput placeholder="Type name or ID..." />
                            <CommandList>
                                <CommandEmpty>No records identified.</CommandEmpty>
                                <CommandGroup>
                                    {(students || []).map((s) => (
                                        <CommandItem key={s.id} value={`${s.name} ${s.admissionNo}`} onSelect={() => { setCurrentStudent(s); setManualReceiptNo(''); setIsSearchOpen(false); }} className="cursor-pointer font-bold text-slate-900">
                                            {s.name} ({s.admissionNo})
                                        </CommandItem>
                                    ))}
                                </CommandGroup>
                            </CommandList>
                        </Command>
                    </PopoverContent>
                </Popover>
            </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="space-y-6">
            <Card className="rounded-xl border shadow-lg overflow-hidden">
                <CardHeader className="bg-orange-500 py-2.5 px-6"><CardTitle className="text-sm font-black text-white uppercase tracking-wider">Profile Abstract</CardTitle></CardHeader>
                <CardContent className="p-0 bg-white">
                  <div className="p-6 flex gap-8">
                    <div className="flex-1 space-y-0.5">
                      {[
                        { label: 'Name', value: currentStudent?.name },
                        { label: 'Class', value: studentClass?.name },
                        { label: 'ID', value: currentStudent?.admissionNo },
                        { label: 'Type', value: currentStudent?.studentType },
                        {
                          label: 'Transport',
                          value: currentStudent?.transportEnrolled
                            ? `${currentStudent.transportTripType || 'Both Sides'} • ${currentStudent.transportRouteName || 'Enrolled'} (₹${currentStudent.transportFare || 0}/mo)`
                            : 'None (Private)'
                        }
                      ].map((item, i) => (
                        <div key={i} className="grid grid-cols-12 gap-2 text-[13px] border-b border-slate-100 py-1.5 last:border-0">
                          <span className="col-span-4 font-bold text-slate-700">{item.label}</span>
                          <span className="col-span-1 text-center">:</span>
                          <span className="col-span-7 font-medium text-slate-600 truncate">{item.value || '-'}</span>
                        </div>
                      ))}
                    </div>
                    <div className="shrink-0">
                      <div className="h-36 w-32 rounded-lg border-4 border-slate-50 overflow-hidden bg-slate-100 relative shadow-inner">
                        {currentStudent?.photoUrl ? <Image src={currentStudent.photoUrl} alt="Student" fill className="object-cover" /> : <UserCircle2 className="h-full w-full text-slate-200" />}
                      </div>
                    </div>
                  </div>
                </CardContent>
            </Card>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <Card className="rounded-xl border shadow-md overflow-hidden bg-[#F5F7FA]"><CardHeader className="py-2.5 px-6 bg-slate-100 border-b"><CardTitle className="text-xs font-black uppercase text-slate-700 tracking-wider">Audit Logic</CardTitle></CardHeader><CardContent className="p-6 space-y-6"><div className="grid grid-cols-2 gap-4"><div className="space-y-1"><Label className="text-[10px] font-black uppercase text-muted-foreground">End Month</Label><Select value={selectedMonth} onValueChange={setSelectedMonth}><SelectTrigger className="h-9 bg-white border-slate-200"><SelectValue /></SelectTrigger><SelectContent className="rounded-xl">{MONTHS.map(m => <SelectItem key={m} value={m} className="font-bold">{m}</SelectItem>)}</SelectContent></Select></div><div className="space-y-1"><Label className="text-[10px] font-black uppercase text-muted-foreground">Receipt Date</Label><Input type="date" value={collectionDate} onChange={e => setSelectedDate(e.target.value)} className="h-9 bg-white border-slate-200 font-bold text-xs" /></div></div><Button className="w-full bg-orange-500 hover:bg-orange-600 font-black uppercase tracking-widest text-[10px] h-10 shadow-lg text-white" onClick={handleGetFee}><Calculator className="mr-2 h-4 w-4" /> COMPUTE DUES</Button></CardContent></Card>
                <Card className="rounded-xl border shadow-md overflow-hidden bg-[#F5F7FA] text-slate-900"><CardHeader className="py-2.5 px-6 bg-slate-100 border-b"><CardTitle className="text-xs font-black uppercase text-slate-700 tracking-wider">Waiver Protocol</CardTitle></CardHeader><CardContent className="p-6 space-y-4"><div className="space-y-1"><Label className="text-[10px] font-black uppercase text-muted-foreground">Discount Rule</Label><Select value={selectedDiscountId} onValueChange={setSelectedDiscountId}><SelectTrigger className="h-9 bg-white border-slate-200 text-slate-900"><SelectValue placeholder="No discount" /></SelectTrigger><SelectContent className="rounded-xl text-slate-900"><SelectItem value="none" className="italic">Standard (No Discount)</SelectItem>{feeDiscounts?.filter(d => d.isActive).map(d => (<SelectItem key={d.id} value={d.id}>{d.name} ({d.value}{d.discountType === 'Percentage' ? '%' : ' INR'})</SelectItem>))}<SelectItem value="manual" className="font-bold text-orange-600">Manual Correction</SelectItem></SelectContent></Select></div>{selectedDiscountId === 'manual' && (<div className="space-y-1"><Label className="text-[10px] font-black uppercase text-muted-foreground">Manual Amount</Label><Input type="number" value={manualDiscountAmount} onChange={e => setManualDiscountAmount(Number(e.target.value))} className="h-9 bg-white border-slate-200 font-black" /></div>)}{calculatedDiscountValue > 0 && (<div className="flex items-center gap-2 p-2 rounded-lg bg-orange-50 border border-orange-100"><TicketPercent className="h-4 w-4 text-orange-600" /><span className="text-[10px] font-black text-orange-700 uppercase">Saving: {currencyFormatter.format(calculatedDiscountValue)}</span></div>)}</CardContent></Card>
            </div>
        </div>
        <div className="space-y-6">
            <Card className="rounded-xl border shadow-lg overflow-hidden h-full flex flex-col"><CardHeader className="bg-orange-500 py-2.5 px-6 shrink-0"><CardTitle className="text-sm font-black text-white uppercase tracking-wider">Historical Audit Journal</CardTitle></CardHeader><CardContent className="p-0 bg-white flex-1 overflow-auto"><Table><TableBody>{userReceipts.length > 0 ? userReceipts.map((r) => (<TableRow key={r.id} className="border-b border-slate-100 hover:bg-orange-50/30 transition-all text-slate-900"><TableCell className="pl-6 py-3 font-mono text-[10px] font-black text-orange-600">
  <div className="flex items-center gap-1.5">
    <span>{r.receiptNo}</span>
    {((r as any).gateway === 'razorpay' || r.mode === 'Razorpay') ? (
      <Badge variant="outline" className="text-[8px] font-black px-1.5 py-0 h-4 border-orange-500/30 text-orange-600 bg-orange-50">
        Razorpay
      </Badge>
    ) : (r.mode === 'UPI' || (r as any).source === 'online_upi') ? (
      <Badge variant="outline" className="text-[8px] font-black px-1.5 py-0 h-4 border-emerald-500/30 text-emerald-600 bg-emerald-50">
        UPI
      </Badge>
    ) : null}
  </div>
</TableCell><TableCell className="py-3 font-black text-[13px]">{currencyFormatter.format(r.amount)}</TableCell><TableCell className="py-3 text-[10px] font-bold text-slate-500">{format(new Date(r.receivedOn), 'dd/MM/yyyy')}</TableCell><TableCell className="pr-6 py-3 text-right"><div className="flex justify-end gap-2">{canManageReceipts && <EditReceiptDialog receipt={r} />}{canManageReceipts && (<AlertDialog><AlertDialogTrigger asChild><Button variant="ghost" size="icon" className="h-9 w-9 rounded-full border text-destructive hover:bg-destructive/10"><Trash2 className="h-4 w-4" /></Button></AlertDialogTrigger><AlertDialogContent className="rounded-3xl border-none shadow-2xl"><AlertDialogHeader><AlertDialogTitle className="text-xl font-black">Archive Receipt?</AlertDialogTitle><AlertDialogDescription className="font-medium text-sm text-slate-600">Permanently remove receipt <b>{r.receiptNo}</b>.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel className="rounded-2xl font-bold h-12 px-8">Keep Record</AlertDialogCancel><AlertDialogAction onClick={() => deleteStudentReceipt(r.id)} className="rounded-2xl font-black bg-destructive text-white h-12 px-10 shadow-lg border-none">Delete</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>)}<Button variant="ghost" size="icon" className="h-7 w-7 rounded-full border text-primary" onClick={() => handlePrintReceipt(r)}><Printer className="h-3.5 w-3.5" /></Button></div></TableCell></TableRow>)) : (<TableRow><TableCell colSpan={4} className="h-64 text-center opacity-20 uppercase font-black text-[10px]">No records found</TableCell></TableRow>)}</TableBody></Table></CardContent></Card>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="space-y-4">
              <div className="bg-orange-500 text-white py-2 px-6 rounded-t-xl text-[10px] font-black uppercase tracking-widest shadow-lg">Component Analysis</div>
              <Card className="rounded-b-xl border-t-0 shadow-xl overflow-hidden"><CardContent className="p-0 text-slate-900"><Table><TableHeader className="bg-orange-50/50"><TableRow className="border-none"><TableHead className="w-12 pl-6"></TableHead><TableHead className="text-[10px] font-black uppercase text-slate-900">Component</TableHead><TableHead className="text-[10px] font-black uppercase text-right pr-6 text-slate-900">Adjustment</TableHead></TableRow></TableHeader><TableBody>{feeHeads.length > 0 ? feeHeads.map((head, idx) => (<TableRow key={head.id} className="border-slate-50 text-slate-900"><TableCell className="pl-6"><Checkbox checked={head.selected} onCheckedChange={(val) => { const newHeads = [...feeHeads]; newHeads[idx].selected = !!val; setFeeHeads(newHeads); }}/></TableCell><TableCell className="font-bold text-sm text-slate-700">{head.name}</TableCell><TableCell className="text-right pr-6"><Input type="number" className="h-8 w-24 text-right ml-auto bg-muted/30 border-none font-black text-slate-900 shadow-inner" value={head.paidAmount} onChange={(e) => { const newHeads = [...feeHeads]; newHeads[idx].paidAmount = Number(e.target.value); setFeeHeads(newHeads); }}/></TableCell></TableRow>)) : (<TableRow><TableCell colSpan={3} className="h-32 text-center text-muted-foreground italic">Prepare dues first.</TableCell></TableRow>)}</TableBody></Table></CardContent></Card>
          </div>
          <div className="space-y-4">
              <div className="bg-orange-500 text-white py-2 px-6 rounded-t-xl text-[10px] font-black uppercase tracking-widest shadow-lg">Settlement Gateway</div>
              <Card className="rounded-b-xl border-t-0 shadow-xl overflow-hidden bg-slate-50">
                  <CardContent className="p-6 grid grid-cols-2 gap-x-6 gap-y-4 text-slate-900">
                      <div className="space-y-1"><Label className="text-[10px] font-black uppercase text-muted-foreground">Receipt Number*</Label><Input value={manualReceiptNo} onChange={e => setManualReceiptNo(e.target.value)} className="bg-white border-slate-200 font-black h-11 shadow-sm" /></div>
                      <div className="space-y-1">
                        <Label className="text-[10px] font-black uppercase text-muted-foreground">Payment Mode</Label>
                        <Select value={paymentMode} onValueChange={(v: any) => setPaymentMode(v)}>
                            <SelectTrigger className="bg-white border-slate-200 h-11 font-bold text-slate-900">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent className="rounded-xl shadow-2xl text-slate-900">
                                <SelectItem value="Cash" className="font-bold">Cash In Hand</SelectItem>
                                <SelectItem value="Razorpay" className="font-bold text-orange-600">⚡ Razorpay Online Gateway</SelectItem>
                                <SelectItem value="UPI" className="font-bold">UPI / Digital</SelectItem>
                                <SelectItem value="NEFT" className="font-bold">NEFT / RTGS</SelectItem>
                                <SelectItem value="Cheque" className="font-bold">Clearing Cheque</SelectItem>
                                <SelectItem value="Card" className="font-bold">Card Swiped</SelectItem>
                            </SelectContent>
                        </Select>
                      </div>
                      <div className="p-4 rounded-xl bg-white border space-y-1 shadow-sm"><Label className="text-[10px] font-black uppercase text-muted-foreground">Computed Gross</Label><div className="font-black text-lg text-slate-400 line-through decoration-slate-300">{currencyFormatter.format(subtotal)}</div></div>
                      <div className="p-4 rounded-xl bg-orange-50 border border-orange-100 space-y-1 shadow-sm"><Label className="text-[10px] font-black uppercase text-orange-600 flex items-center gap-1.5"><TicketPercent className="h-3 w-3" /> Waiver Deduction</Label><div className="font-black text-lg text-orange-600">-{currencyFormatter.format(calculatedDiscountValue)}</div></div>
                      <div className="col-span-2 p-6 rounded-2xl bg-orange-500 text-white space-y-1 shadow-inner text-center"><Label className="text-[10px] font-black uppercase text-white/60 tracking-[0.2em]">Net Realized Receipt</Label><div className="text-4xl font-black tracking-tighter">{currencyFormatter.format(depositAmount)}</div></div>
                      <div className="col-span-2 space-y-3 pt-2">
                          <div className='flex items-center justify-between text-slate-900'><div className="flex items-center gap-2"><Label className="text-[10px] font-black uppercase text-muted-foreground">Audit Evidence</Label></div><div className="flex gap-2"><Button type="button" variant="outline" size="sm" className="h-8 rounded-xl font-bold bg-white" onClick={() => fileInputRef.current?.click()}><Upload className="mr-2 h-3.5 w-3.5" /> Upload</Button><Button type="button" variant="outline" size="sm" className="h-8 rounded-xl font-bold bg-white" onClick={handleCameraOpen}><Camera className="mr-2 h-3.5 w-3.5" /> Capture</Button></div><input type="file" ref={fileInputRef} className="hidden" multiple accept="image/*" onChange={handleFileChange} /></div>
                          {receiptProofs.length > 0 ? (<div className="grid grid-cols-4 gap-2">{receiptProofs.map((p, i) => (<div key={i} className="relative group aspect-square rounded-xl overflow-hidden border bg-white shadow-sm"><Image src={p.dataUrl} alt="Proof" fill className="object-cover" /><Button type="button" variant="destructive" size="icon" className="absolute top-0.5 right-0.5 h-5 w-5 rounded-md opacity-0 group-hover:opacity-100" onClick={() => setReceiptProofs(prev => prev.filter((_, idx) => idx !== i))}><X className="h-3 w-3" /></Button></div>))}</div>) : (<div className={cn("h-24 rounded-2xl border-2 border-dashed flex flex-col items-center justify-center text-muted-foreground/40 gap-2 transition-all", ['UPI', 'Card', 'NEFT', 'Cheque'].includes(paymentMode) && "border-destructive/30 bg-destructive/5")}><ShieldAlert className={cn("h-6 w-6 opacity-20 transition-all", ['UPI', 'Card', 'NEFT', 'Cheque'].includes(paymentMode) && "text-destructive opacity-100")} /><p className="text-[9px] font-black uppercase tracking-widest">{['UPI', 'Card', 'NEFT', 'Cheque'].includes(paymentMode) ? 'Evidence mandated' : 'Digital registry'}</p></div>)}
                      </div>
                      <div className="col-span-2 space-y-1">
                          <Label className="text-[10px] font-black uppercase text-muted-foreground">Ref No / Cheque No / Bank</Label>
                          <div className='flex gap-2'>
                              <Input value={referenceNo} onChange={e => setReferenceNo(e.target.value)} className="bg-white border-slate-200 h-11 font-bold flex-1" placeholder="Ref / Cheque #" />
                              <Input value={sourceBankName} onChange={e => setSourceBankName(e.target.value)} className="bg-white border-slate-200 h-11 font-bold flex-1" placeholder="Issuing Bank" />
                          </div>
                      </div>
                      <div className="col-span-2 space-y-1"><Label className="text-[10px] font-black uppercase text-muted-foreground">Audit Remarks</Label><Textarea value={narration} onChange={e => setNarration(e.target.value)} className="bg-white border-slate-200 min-h-[60px] resize-none rounded-xl shadow-sm text-slate-900" placeholder="Any manual overrides or concessions..." /></div>
                      <div className="col-span-2 pt-4"><Button className="w-full h-14 bg-orange-600 hover:bg-orange-700 text-white font-black text-base uppercase tracking-widest shadow-xl active:scale-95 transition-all" onClick={handleDepositFee} disabled={isProcessing || !depositAmount || (['UPI', 'Card', 'NEFT', 'Cheque'].includes(paymentMode) && receiptProofs.length === 0)}>{isProcessing ? <RotateCcw className="mr-2 h-5 w-5 animate-spin" /> : <Printer className="mr-2 h-5 w-5" />}GENERATE RECEIPT</Button></div>
                  </CardContent>
              </Card>
          </div>
      </div>
      {showCamera && (<div className='fixed inset-0 bg-black/80 z-[100] flex items-center justify-center p-4 backdrop-blur-sm'><div className='bg-background p-6 rounded-[2.5rem] space-y-4 w-full max-w-lg shadow-2xl'><div className="flex justify-between items-center"><h3 className="text-xl font-black text-slate-900">Lens Capture</h3><Button variant="ghost" size="icon" onClick={stopCamera} className="rounded-full"><X className="h-5 w-5" /></Button></div><video ref={videoRef} className="w-full aspect-video rounded-2xl bg-black" autoPlay muted playsInline /><div className='flex gap-3 pt-2'><Button className="flex-1 h-12 rounded-2xl font-bold" onClick={handleCapture}>Take Snap</Button><Button className="flex-1 h-12 rounded-2xl font-bold" variant="outline" onClick={stopCamera}>Cancel</Button></div></div></div>)}
    </div>
  );
}
