'use client';

import * as React from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { useFirestore } from '@/firebase/provider';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Printer, KeyRound } from 'lucide-react';
import { format } from 'date-fns';
import type { Student, StudentReceipt, ClassFee } from '@/lib/types';
import { generateQrDataUrl } from '@/lib/qr-code';

// Convert number to words helper
const a = ['', 'One ', 'Two ', 'Three ', 'Four ', 'Five ', 'Six ', 'Seven ', 'Eight ', 'Nine ', 'Ten ', 'Eleven ', 'Twelve ', 'Thirteen ', 'Fourteen ', 'Fifteen ', 'Sixteen ', 'Seventeen ', 'Eighteen ', 'Nineteen '];
const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

const numberToWords = (num: number): string => {
    if (!num || isNaN(num)) return 'Zero Only';
    const s = Math.round(num).toString();
    let x = s.indexOf('.');
    if (x === -1) x = s.length;
    if (x > 15) return 'Too Large';
    const n = s.split('');
    let str = '';
    let sk = 0;
    for (let i = 0; i < x; i++) {
        if ((x - i) % 3 === 2) {
            if (n[i] === '1') {
                str += a[Number(n[i] + n[i + 1])] + ' ';
                i++;
                sk = 1;
            } else if (n[i] !== '0') {
                str += b[Number(n[i])] + ' ';
                sk = 1;
            }
        } else if (n[i] !== '0') {
            str += a[Number(n[i])] + ' ';
            if ((x - i) % 3 === 0) str += 'Hundred ';
            sk = 1;
        }
        if ((x - i) % 3 === 1) {
            if (sk) str += (x - i - 1) === 0 ? '' : (x - i - 1) === 3 ? 'Thousand ' : (x - i - 1) === 6 ? 'Lakh ' : (x - i - 1) === 9 ? 'Crore ' : '';
            sk = 0;
        }
    }
    return str.trim() ? str + ' Only' : 'Zero Only';
};

const currencyFormatter = new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
});

interface PrintReceiptDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    receipt: StudentReceipt | null;
    student: Student | null;
    studentClass: ClassFee | null;
}

export function PrintReceiptDialog({ open, onOpenChange, receipt, student, studentClass }: PrintReceiptDialogProps) {
    const db = useFirestore();
    const [pageSize, setPageSize] = React.useState('A5 Landscape');
    const [template, setTemplate] = React.useState('Standard');
    const [showLogo, setShowLogo] = React.useState(false);
    const [copies, setCopies] = React.useState(2);
    const [useDefaults, setUseDefaults] = React.useState(true);
    const [receiptSettings, setReceiptSettings] = React.useState<any>({
        customHeader: 'Baba Ajapal Singh Khalsa Public School',
        schoolAddress: 'Alhoran Gate, Nabha',
        schoolPhone: '6239760585',
        customFooter: 'Thank you for your timely payment. This is a computer generated receipt.',
        logoUrl: '',
        showGuardian: true,
        showContactInfo: true,
        showAdmissionNo: true,
        showPaymentMode: true,
        showAmountInWords: true,
        showSignature: true,
        showArrears: true,
        showWatermark: false,
        paperSize: 'A5 Landscape',
        copies: 2,
    });

    const [qrCodeDataUrl, setQrCodeDataUrl] = React.useState<string>('');

    // Student Access Code: 8 alphanumeric characters used on /pay to access student fee ledger & receipts
    const accessCode = React.useMemo(() => {
        if (!student) return '';
        const raw = student.studentAccessCode || (student as any).accessCode || (student as any).portalAccessCode;
        if (raw) return String(raw).trim().toUpperCase();
        const seed = student.admissionNo || student.id || 'FEE';
        return `AC${seed.replace(/[^a-zA-Z0-9]/g, '').slice(-6).toUpperCase().padStart(6, '0')}`;
    }, [student]);

    React.useEffect(() => {
        if (!open || !student) return;
        const targetId = student.id || student.admissionNo || accessCode;
        const verifyUrl = `${typeof window !== 'undefined' ? window.location.origin : 'https://www.sgpcledger.org'}/pay/${encodeURIComponent(targetId)}`;
        generateQrDataUrl(verifyUrl, 160).then(setQrCodeDataUrl).catch(() => {});
    }, [open, student, accessCode]);

    React.useEffect(() => {
        if (!db || !open) return;
        let active = true;
        getDoc(doc(db, 'system_settings', 'fee_receipt_template')).then(snapshot => {
            if (!active || !snapshot.exists()) return;
            const saved = snapshot.data();
            setReceiptSettings((previous: any) => ({ ...previous, ...saved }));
            // Apply default print settings if available
            const savedPaper = saved.defaultPaperSize || saved.paperSize || 'A5 Landscape';
            const paperToUse = savedPaper === '80mm' ? 'Thermal' : savedPaper;
            if (paperToUse) setPageSize(paperToUse);
            if (saved.defaultCopies != null) setCopies(Math.max(1, Math.min(4, Number(saved.defaultCopies) || 2)));
            if (saved.defaultTemplate) setTemplate(saved.defaultTemplate);
            if (saved.defaultShowLogo !== undefined) setShowLogo(saved.defaultShowLogo);
            setUseDefaults(true);
        }).catch(() => {});
        return () => { active = false; };
    }, [db, open]);

    const handlePrint = () => {
        if (!receipt || !student) return;

        const printWindow = window.open('', '_blank', 'width=1000,height=800');
        if (!printWindow) return;

        const regularItems = receipt.items?.filter(i => i.paidAmount > 0) || [];
        const discountItems = receipt.items?.filter(i => i.paidAmount < 0) || [];

        const itemsHtml = [
            ...regularItems.map((it, idx) => `
                <tr>
                    <td style="border: 1px solid #e2e8f0; padding: 6px; text-align: center;">${idx + 1}</td>
                    <td style="border: 1px solid #e2e8f0; padding: 6px;">${it.headName}</td>
                    <td style="border: 1px solid #e2e8f0; padding: 6px; text-align: center;">${receipt.period.split('to')[1]?.trim() || ''}</td>
                    <td style="border: 1px solid #e2e8f0; padding: 6px; text-align: right;">${it.paidAmount.toFixed(0)}</td>
                </tr>
            `),
            ...discountItems.map(it => `
                <tr style="color: #047857; background-color: #f0fdf4;">
                    <td style="border: 1px solid #e2e8f0; padding: 6px; text-align: center;">—</td>
                    <td style="border: 1px solid #e2e8f0; padding: 6px; font-weight: bold;">${it.headName}</td>
                    <td style="border: 1px solid #e2e8f0; padding: 6px; text-align: center;">Concession</td>
                    <td style="border: 1px solid #e2e8f0; padding: 6px; text-align: right; font-weight: bold;">-₹${Math.abs(it.paidAmount).toFixed(0)}</td>
                </tr>
            `)
        ].join('') || '';

        const totalRenderedRows = regularItems.length + discountItems.length;
        const emptyRowsCount = template === 'Minimal' ? 0 : Math.max(0, 8 - totalRenderedRows);
        const emptyRows = Array.from({ length: emptyRowsCount }).map(() => `
            <tr>
                <td style="border: 1px solid #e2e8f0; padding: 6px;">&nbsp;</td>
                <td style="border: 1px solid #e2e8f0; padding: 6px;">&nbsp;</td>
                <td style="border: 1px solid #e2e8f0; padding: 6px;">&nbsp;</td>
                <td style="border: 1px solid #e2e8f0; padding: 6px;">&nbsp;</td>
            </tr>
        `).join('');

        const logoHtml = showLogo 
            ? `<div style="text-align: center; margin-bottom: 10px;"><img src="${receiptSettings.logoUrl || 'https://ui-avatars.com/api/?name=SGPC&background=f97316&color=fff&rounded=true&size=64'}" alt="Institution Logo" style="height: 50px; max-width: 100px; object-fit: contain;" /></div>` 
            : '';

        const watermarkHtml = receiptSettings.showWatermark
            ? `<div style="position:absolute; inset:20%; display:flex; align-items:center; justify-content:center; opacity:0.05; pointer-events:none; z-index:0;"><img src="${receiptSettings.logoUrl || ''}" alt="" style="max-width:100%; max-height:100%; object-fit:contain;" /></div>`
            : '';

        const isThermal = pageSize === 'Thermal';

        const getThermalReceiptHtml = (copyType: string) => `
            <div style="width: 72mm; max-width: 80mm; margin: 0 auto; padding: 4px 2px 14px 2px; font-family: 'Courier New', Courier, monospace; font-size: 8.5pt; color: #000; line-height: 1.25; border-bottom: 2px dashed #000; box-sizing: border-box;">
                <div style="text-align: center; font-weight: bold; font-size: 9pt; border-bottom: 1px dashed #000; padding-bottom: 3px; margin-bottom: 5px;">
                    *** ${copyType} ***
                </div>
                ${logoHtml}
                <div style="text-align: center; margin-bottom: 6px;">
                    <div style="font-size: 10pt; font-weight: bold; text-transform: uppercase;">${receiptSettings.customHeader || 'Institution Fee Receipt'}</div>
                    ${receiptSettings.schoolAddress ? `<div style="font-size: 7.5pt;">${receiptSettings.schoolAddress}</div>` : ''}
                    ${receiptSettings.schoolPhone ? `<div style="font-size: 7.5pt;">Tel: ${receiptSettings.schoolPhone}</div>` : ''}
                </div>
                <div style="border-top: 1px dashed #000; border-bottom: 1px dashed #000; padding: 4px 0; margin-bottom: 6px; font-size: 8pt;">
                    <div style="display: flex; justify-content: space-between;">
                        <span><b>Rcpt#:</b> ${receipt.receiptNo}</span>
                        <span><b>Date:</b> ${format(new Date(receipt.receivedOn), 'dd/MM/yy')}</span>
                    </div>
                    <div><b>Student:</b> ${student.name}</div>
                    ${receiptSettings.showGuardian && student.fatherName ? `<div><b>Guardian:</b> ${student.fatherName}</div>` : ''}
                    <div style="display: flex; justify-content: space-between;">
                        <span><b>Class:</b> ${studentClass?.name || 'N/A'}</span>
                        ${receiptSettings.showAdmissionNo ? `<span><b>Adm:</b> ${student.admissionNo}</span>` : ''}
                    </div>
                    ${receiptSettings.showPaymentMode ? `<div><b>Mode:</b> ${receipt.paymentMode || 'Cash'}</div>` : ''}
                </div>
                <div style="border: 1px dashed #000; padding: 4px 6px; margin: 5px 0; text-align: center;">
                    <div style="font-size: 7pt; font-weight: bold; text-transform: uppercase;">Student Fee Access Code</div>
                    <div style="font-family: monospace; font-size: 11pt; font-weight: 900; letter-spacing: 1.5px; margin: 2px 0;">${accessCode}</div>
                    <div style="font-size: 6.5pt;">Enter at /pay for full ledger & receipts</div>
                    ${qrCodeDataUrl ? `<div style="margin-top: 4px;"><img src="${qrCodeDataUrl}" style="width: 50px; height: 50px;" /></div>` : ''}
                </div>
                <table style="width: 100%; border-collapse: collapse; font-size: 8pt; margin-bottom: 6px;">
                    <thead>
                        <tr style="border-bottom: 1px solid #000; text-align: left;">
                            <th style="padding: 2px 0;">Item</th>
                            <th style="text-align: right; padding: 2px 0;">Amt (₹)</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${regularItems.map(it => `
                            <tr>
                                <td style="padding: 2px 0; word-break: break-word;">${it.headName}</td>
                                <td style="text-align: right; padding: 2px 0;">${it.paidAmount.toFixed(0)}</td>
                            </tr>
                        `).join('')}
                        ${discountItems.map(it => `
                            <tr>
                                <td style="padding: 2px 0; font-style: italic;">Concession: ${it.headName}</td>
                                <td style="text-align: right; padding: 2px 0;">-${Math.abs(it.paidAmount).toFixed(0)}</td>
                            </tr>
                        `).join('')}
                    </tbody>
                    <tfoot>
                        <tr style="border-top: 1px solid #000; font-weight: bold;">
                            <td style="padding: 3px 0;">TOTAL PAID:</td>
                            <td style="text-align: right; padding: 3px 0;">${currencyFormatter.format(receipt.amount)}</td>
                        </tr>
                    </tfoot>
                </table>
                ${receiptSettings.showAmountInWords ? `<div style="font-size: 7.5pt; font-style: italic; margin-bottom: 4px;">Words: ${numberToWords(receipt.amount)}</div>` : ''}
                ${receiptSettings.showArrears && Number(receipt.balanceAmount || 0) > 0 ? `<div style="font-size: 7.5pt; font-weight: bold; margin-bottom: 4px;">Balance Due: ${currencyFormatter.format(Number(receipt.balanceAmount))}</div>` : ''}
                <div style="text-align: center; margin-top: 8px; font-size: 7pt; color: #333;">
                    ${receiptSettings.customFooter || 'Thank you for your payment.'}
                </div>
                ${receiptSettings.showSignature ? `
                    <div style="margin-top: 14px; text-align: right; font-size: 7.5pt;">
                        <span style="border-top: 1px solid #000; padding-top: 2px; display: inline-block;">Auth Signatory</span>
                    </div>
                ` : ''}
            </div>
        `;

        const getCopyHtml = (copyType: string) => `
            <div style="flex: 1; border: 1px solid #e2e8f0; padding: 20px; position: relative; min-width: 400px; box-sizing: border-box; background: white; border-radius: 8px;">
                <div style="background: #334155; color: white; text-align: center; font-weight: bold; padding: 6px; margin-bottom: 15px; font-size: 10pt; border-radius: 4px;">
                    ${copyType}
                </div>
                ${watermarkHtml}
                ${logoHtml}
                <div style="text-align: center; margin-bottom: 20px;">
                    <h2 style="margin: 0; font-size: ${template === 'Detailed' ? '16pt' : '14pt'}; font-weight: 900; color: #0f172a;">${receiptSettings.customHeader || 'Institution Fee Receipt'}</h2>
                    <p style="margin: 5px 0 0; font-size: 9pt;">${receiptSettings.schoolAddress || ''}</p>
                    <p style="margin: 2px 0 0; font-size: 9pt;">Contact: ${receiptSettings.schoolPhone || ''}</p>
                </div>
                <div style="display: flex; justify-content: space-between; font-size: 9pt; margin-bottom: 15px; border-bottom: 2px solid #f1f5f9; padding-bottom: 10px;">
                    <div>
                        <p style="margin: 3px 0;"><b>Rec No:</b> ${receipt.receiptNo}</p>
                        <p style="margin: 3px 0;"><b>Student:</b> ${student.name}</p>
                        ${receiptSettings.showGuardian ? `<p style="margin: 3px 0;"><b>Father/Guardian:</b> ${student.fatherName || '—'}</p>` : ''}
                        <p style="margin: 3px 0;"><b>Class:</b> ${studentClass?.name || 'N/A'}</p>
                        ${receiptSettings.showContactInfo ? `<p style="margin: 3px 0;"><b>Contact:</b> ${student.phoneNumber || '—'}</p>` : ''}
                    </div>
                    <div style="text-align: right;">
                        <p style="margin: 3px 0;"><b>Date:</b> ${format(new Date(receipt.receivedOn), 'dd/MM/yyyy')}</p>
                        ${receiptSettings.showAdmissionNo ? `<p style="margin: 3px 0;"><b>Adm No:</b> ${student.admissionNo}</p>` : ''}
                        ${receiptSettings.showPaymentMode ? `<p style="margin: 3px 0;"><b>Mode:</b> ${receipt.paymentMode || 'Cash'}</p>` : ''}
                    </div>
                </div>
                <!-- Official Access Code & Quick Fee Access Banner -->
                <div style="background: #f0f9ff; border: 1.5px dashed #0284c7; padding: 8px 12px; border-radius: 6px; margin-bottom: 12px; display: flex; align-items: center; justify-content: space-between;">
                    <div>
                        <div style="font-size: 7.5pt; text-transform: uppercase; font-weight: 800; color: #0369a1; letter-spacing: 0.05em;">Student Fee Access Code (Official)</div>
                        <div style="font-family: 'Courier New', Courier, monospace; font-size: 13pt; font-weight: 900; color: #0f172a; letter-spacing: 0.12em; margin-top: 1px;">
                            ${accessCode}
                        </div>
                        <div style="font-size: 7.5pt; color: #475569; margin-top: 2px;">
                            Use this code at <b>${typeof window !== 'undefined' ? window.location.host : 'sgpcledger.org'}/pay</b> to access live fee ledger & receipt records.
                        </div>
                    </div>
                    ${qrCodeDataUrl ? `
                        <div style="text-align: right; display: flex; flex-direction: column; align-items: center;">
                            <img src="${qrCodeDataUrl}" alt="Access QR" style="width: 54px; height: 54px; border-radius: 4px; border: 1px solid #cbd5e1; background: white;" />
                            <span style="font-size: 6.5pt; font-weight: bold; color: #0369a1; margin-top: 2px;">Scan for Fee Data</span>
                        </div>
                    ` : ''}
                </div>
                <table style="width: 100%; border-collapse: collapse; font-size: 9pt; margin-bottom: 15px;">
                    <thead>
                        <tr style="background: #f8fafc;">
                            <th style="text-align: left; padding: 8px; border: 1px solid #e2e8f0;">#</th>
                            <th style="text-align: left; padding: 8px; border: 1px solid #e2e8f0;">Fee Head</th>
                            <th style="text-align: center; padding: 8px; border: 1px solid #e2e8f0;">Period</th>
                            <th style="text-align: right; padding: 8px; border: 1px solid #e2e8f0;">Amount</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${itemsHtml}
                        ${emptyRows}
                    </tbody>
                    <tfoot>
                        <tr style="font-weight: bold; font-size: 10pt; background: #f8fafc;">
                            <td colspan="3" style="padding: 8px; border: 1px solid #e2e8f0; text-align: right;">Total Paid</td>
                            <td style="text-align: right; padding: 8px; border: 1px solid #e2e8f0; color: #16a34a;">${currencyFormatter.format(receipt.amount)}</td>
                        </tr>
                    </tfoot>
                </table>
                <div style="font-size: 9pt; margin-top: 10px;">
                    ${receiptSettings.showAmountInWords ? `<p style="margin: 3px 0;"><b>In Words:</b> ${numberToWords(receipt.amount)}</p>` : ''}
                    ${receiptSettings.showArrears && Number(receipt.balanceAmount || 0) > 0 ? `<p style="margin: 3px 0;"><b>Outstanding arrears:</b> ${currencyFormatter.format(Number(receipt.balanceAmount))}</p>` : ''}
                    ${receipt.narration ? `<p style="margin: 3px 0;"><b>Notes:</b> ${receipt.narration}</p>` : ''}
                </div>
                <div style="margin-top: 40px; display: flex; justify-content: space-between; align-items: flex-end;">
                    <div style="font-size: 8pt; color: #64748b; font-style: italic;">${receiptSettings.customFooter || 'Computer generated receipt.'}</div>
                    ${receiptSettings.showSignature ? `<div style="text-align: center; border-top: 1px solid #000; width: 150px; padding-top: 5px; font-size: 9pt; font-weight: bold;">Authorised Signatory</div>` : ''}
                </div>
            </div>
        `;

        const copyLabels = copies === 1
            ? ["STUDENT'S COPY"]
            : Array.from({ length: Math.max(2, Math.min(4, copies)) }, (_, index) =>
                index === 0 ? "SCHOOL'S COPY" : index === 1 ? "STUDENT'S COPY" : `OFFICE COPY ${index - 1}`
              );
        const flexDirection = pageSize === 'A4' ? 'column' : (pageSize === 'A5 Landscape' ? 'row' : 'column');
        
        let pageStyle = '';
        if (pageSize === 'A4') {
            pageStyle = '@page { size: A4 portrait; margin: 10mm; }';
        } else if (pageSize === 'A5 Landscape') {
            pageStyle = '@page { size: A5 landscape; margin: 5mm; }';
        } else if (pageSize === 'Thermal') {
            pageStyle = '@page { size: 80mm auto; margin: 0; } @media print { body { width: 78mm; margin: 0; } }';
        }

        const containerStyle = pageSize === 'Thermal' 
            ? `display: flex; flex-direction: column; gap: 8px; width: 78mm; max-width: 80mm; margin: 0 auto; padding: 2px; background: white;`
            : `display: flex; flex-direction: ${flexDirection}; gap: 30px; padding: 20px; font-family: sans-serif; font-size: 10pt; color: #1e293b;`;

        const receiptHtml = `
            <div style="${containerStyle}">
                ${copyLabels.map(label => isThermal ? getThermalReceiptHtml(label) : getCopyHtml(label)).join('')}
            </div>
        `;

        printWindow.document.write(`
            <html>
                <head>
                    <title>Receipt - ${receipt.receiptNo}</title>
                    <style>
                        ${pageStyle}
                        body { margin: 0; background: white; -webkit-print-color-adjust: exact; }
                        * { box-sizing: border-box; }
                    </style>
                </head>
                <body>
                    ${receiptHtml}
                    <script>
                        window.onload = () => { 
                            setTimeout(() => { 
                                window.print(); 
                                window.close(); 
                            }, 500); 
                        };
                    </script>
                </body>
            </html>
        `);
        
        onOpenChange(false);
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-[425px] rounded-3xl border-none shadow-2xl">
                <DialogHeader>
                    <DialogTitle className="font-black text-xl">Print Options</DialogTitle>
                    <DialogDescription className="font-medium text-slate-500">
                        Configure receipt appearance before printing.
                    </DialogDescription>
                </DialogHeader>
                <div className="grid gap-6 py-4">
                    <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200">
                        <div className="space-y-1">
                            <Label className="text-xs font-bold text-slate-900">Use Default Print Settings</Label>
                            <p className="text-[10px] text-slate-500">Apply the default settings configured in Receipt Template Settings</p>
                        </div>
                        <Switch checked={useDefaults} onCheckedChange={setUseDefaults} />
                    </div>

                    <div className="p-3 bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-900 rounded-2xl flex items-center justify-between">
                        <div className="flex items-center gap-2.5">
                            <div className="p-2 rounded-xl bg-sky-100 dark:bg-sky-900 text-sky-700 dark:text-sky-300">
                                <KeyRound className="h-4 w-4" />
                            </div>
                            <div>
                                <span className="text-[10px] font-black uppercase tracking-wider text-sky-700 dark:text-sky-400 block">Student Fee Access Code</span>
                                <span className="font-mono font-black text-sm text-slate-900 dark:text-slate-100 tracking-wider">{accessCode}</span>
                            </div>
                        </div>
                        <span className="text-[10px] text-sky-700 dark:text-sky-300 font-bold bg-white dark:bg-slate-900 px-2 py-1 rounded-lg border border-sky-200 shadow-xs">
                            Access QR Enabled
                        </span>
                    </div>

                    <div className="grid grid-cols-4 items-center gap-4">
                        <Label className="text-right font-bold text-xs">Page Size</Label>
                        <Select value={pageSize} onValueChange={setPageSize}>
                            <SelectTrigger className="col-span-3 rounded-xl">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent className="rounded-xl">
                                <SelectItem value="A4">A4 Portrait</SelectItem>
                                <SelectItem value="A5 Landscape">A5 Landscape (Side-by-side)</SelectItem>
                                <SelectItem value="Thermal">Thermal (80mm POS)</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                    
                    <div className="grid grid-cols-4 items-center gap-4">
                        <Label className="text-right font-bold text-xs">Template</Label>
                        <Select value={template} onValueChange={setTemplate}>
                            <SelectTrigger className="col-span-3 rounded-xl">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent className="rounded-xl">
                                <SelectItem value="Standard">Standard</SelectItem>
                                <SelectItem value="Detailed">Detailed</SelectItem>
                                <SelectItem value="Minimal">Minimal</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>

                    <div className="grid grid-cols-4 items-center gap-4">
                        <Label className="text-right font-bold text-xs">Copies</Label>
                        <Select value={copies.toString()} onValueChange={(v) => setCopies(parseInt(v))}>
                            <SelectTrigger className="col-span-3 rounded-xl">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent className="rounded-xl">
                                <SelectItem value="1">1 Copy</SelectItem>
                                <SelectItem value="2">2 Copies (Student + School)</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>

                    <div className="grid grid-cols-4 items-center gap-4">
                        <Label className="text-right font-bold text-xs">Logo</Label>
                        <div className="col-span-3">
                            <Switch checked={showLogo} onCheckedChange={setShowLogo} />
                        </div>
                    </div>
                </div>
                <div className="flex justify-end gap-3 mt-4">
                    <Button variant="ghost" onClick={() => onOpenChange(false)} className="rounded-xl font-bold">
                        Cancel
                    </Button>
                    <Button onClick={handlePrint} className="bg-orange-500 hover:bg-orange-600 text-white font-black rounded-xl shadow-lg gap-2">
                        <Printer className="h-4 w-4" />
                        Print Now
                    </Button>
                </div>
            </DialogContent>
        </Dialog>
    );
}
