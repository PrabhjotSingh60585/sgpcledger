'use client';

import * as React from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Printer } from 'lucide-react';
import { format } from 'date-fns';
import type { Student, StudentReceipt, ClassFee } from '@/lib/types';

// Convert number to words helper
const a = ['', 'One ', 'Two ', 'Three ', 'Four ', 'Five ', 'Six ', 'Seven ', 'Eight ', 'Nine ', 'Ten ', 'Eleven ', 'Twelve ', 'Thirteen ', 'Fourteen ', 'Fifteen ', 'Sixteen ', 'Seventeen ', 'Eighteen ', 'Nineteen '];
const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

const numberToWords = (num: number): string => {
    if ((num = num.toString().replace(/[\, ]/g, '')) != parseFloat(num)) return 'not a number';
    let x = num.indexOf('.');
    if (x == -1) x = num.length;
    if (x > 15) return 'too big';
    let n = num.split('');
    let str = '';
    let sk = 0;
    for (let i = 0; i < x; i++) {
        if ((x - i) % 3 == 2) {
            if (n[i] == '1') {
                str += a[Number(n[i] + n[i + 1])] + ' ';
                i++;
                sk = 1;
            } else if (n[i] != 0) {
                str += b[n[i]] + ' ';
                sk = 1;
            }
        } else if (n[i] != 0) {
            str += a[n[i]] + ' ';
            if ((x - i) % 3 == 0) str += 'Hundred ';
            sk = 1;
        }
        if ((x - i) % 3 == 1) {
            if (sk) str += (x - i - 1) == 0 ? '' : (x - i - 1) == 3 ? 'Thousand ' : (x - i - 1) == 6 ? 'Million ' : (x - i - 1) == 9 ? 'Billion ' : (x - i - 1) == 12 ? 'Trillion ' : '';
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
    const [pageSize, setPageSize] = React.useState('A5 Landscape');
    const [template, setTemplate] = React.useState('Standard');
    const [showLogo, setShowLogo] = React.useState(false);
    const [copies, setCopies] = React.useState(2);

    const handlePrint = () => {
        if (!receipt || !student) return;

        const printWindow = window.open('', '_blank', 'width=1000,height=800');
        if (!printWindow) return;

        const itemsHtml = receipt.items?.filter(i => i.paidAmount > 0).map((it, idx) => `
            <tr>
                <td style="border: 1px solid #e2e8f0; padding: 6px; text-align: center;">${idx + 1}</td>
                <td style="border: 1px solid #e2e8f0; padding: 6px;">${it.headName}</td>
                <td style="border: 1px solid #e2e8f0; padding: 6px; text-align: center;">${receipt.period.split('to')[1]?.trim() || ''}</td>
                <td style="border: 1px solid #e2e8f0; padding: 6px; text-align: right;">${it.paidAmount.toFixed(0)}</td>
            </tr>
        `).join('') || '';

        const emptyRowsCount = template === 'Minimal' ? 0 : Math.max(0, 8 - (receipt.items?.filter(i => i.paidAmount > 0).length || 0));
        const emptyRows = Array.from({ length: emptyRowsCount }).map(() => `
            <tr>
                <td style="border: 1px solid #e2e8f0; padding: 6px;">&nbsp;</td>
                <td style="border: 1px solid #e2e8f0; padding: 6px;">&nbsp;</td>
                <td style="border: 1px solid #e2e8f0; padding: 6px;">&nbsp;</td>
                <td style="border: 1px solid #e2e8f0; padding: 6px;">&nbsp;</td>
            </tr>
        `).join('');

        const logoHtml = showLogo 
            ? `<div style="text-align: center; margin-bottom: 10px;"><img src="https://ui-avatars.com/api/?name=BA&background=f97316&color=fff&rounded=true&size=64" alt="Logo" style="height: 50px; width: 50px;" /></div>` 
            : '';

        const getCopyHtml = (copyType: string) => `
            <div style="flex: 1; border: 1px solid #e2e8f0; padding: 20px; position: relative; min-width: 400px; box-sizing: border-box; background: white; border-radius: 8px;">
                <div style="background: #334155; color: white; text-align: center; font-weight: bold; padding: 6px; margin-bottom: 15px; font-size: 10pt; border-radius: 4px;">
                    ${copyType}
                </div>
                ${logoHtml}
                <div style="text-align: center; margin-bottom: 20px;">
                    <h2 style="margin: 0; font-size: ${template === 'Detailed' ? '16pt' : '14pt'}; font-weight: 900; color: #0f172a;">Baba Ajapal Singh Khalsa Public</h2>
                    <h2 style="margin: 0; font-size: ${template === 'Detailed' ? '16pt' : '14pt'}; font-weight: 900; color: #0f172a;">School, Nabha</h2>
                    <p style="margin: 5px 0 0; font-size: 9pt;">Alhoran Gate, Nabha</p>
                    <p style="margin: 2px 0 0; font-size: 9pt;">Contact: 6239760585</p>
                </div>
                <div style="display: flex; justify-content: space-between; font-size: 9pt; margin-bottom: 15px; border-bottom: 2px solid #f1f5f9; padding-bottom: 10px;">
                    <div>
                        <p style="margin: 3px 0;"><b>Rec No:</b> ${receipt.receiptNo}</p>
                        <p style="margin: 3px 0;"><b>Student:</b> ${student.name}</p>
                        <p style="margin: 3px 0;"><b>Class:</b> ${studentClass?.name || 'N/A'}</p>
                    </div>
                    <div style="text-align: right;">
                        <p style="margin: 3px 0;"><b>Date:</b> ${format(new Date(receipt.receivedOn), 'dd/MM/yyyy')}</p>
                        <p style="margin: 3px 0;"><b>Adm No:</b> ${student.admissionNo}</p>
                        ${template === 'Detailed' ? `<p style="margin: 3px 0;"><b>Mode:</b> ${receipt.paymentMode || 'Cash'}</p>` : ''}
                    </div>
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
                    <p style="margin: 3px 0;"><b>In Words:</b> ${numberToWords(receipt.amount)}</p>
                    ${receipt.narration ? `<p style="margin: 3px 0;"><b>Notes:</b> ${receipt.narration}</p>` : ''}
                </div>
                <div style="margin-top: 40px; display: flex; justify-content: space-between; align-items: flex-end;">
                    <div style="font-size: 8pt; color: #64748b; font-style: italic;">
                        Computer generated receipt.
                    </div>
                    <div style="text-align: center; border-top: 1px solid #000; width: 150px; padding-top: 5px; font-size: 9pt; font-weight: bold;">
                        Authorised Signatory
                    </div>
                </div>
            </div>
        `;

        const copyLabels = copies === 1 ? ["STUDENT'S COPY"] : ["SCHOOL'S COPY", "STUDENT'S COPY"];
        const flexDirection = pageSize === 'A4' ? 'column' : (pageSize === 'A5 Landscape' ? 'row' : 'column');
        
        let pageStyle = '';
        if (pageSize === 'A4') {
            pageStyle = '@page { size: A4 portrait; margin: 10mm; }';
        } else if (pageSize === 'A5 Landscape') {
            pageStyle = '@page { size: A5 landscape; margin: 5mm; }';
        } else if (pageSize === 'Thermal') {
            pageStyle = '@page { size: 80mm auto; margin: 0; }';
        }

        const containerStyle = pageSize === 'Thermal' 
            ? `display: flex; flex-direction: column; gap: 20px; font-family: monospace; font-size: 9pt; color: #000; padding: 10px;`
            : `display: flex; flex-direction: ${flexDirection}; gap: 30px; padding: 20px; font-family: sans-serif; font-size: 10pt; color: #1e293b;`;

        const receiptHtml = `
            <div style="${containerStyle}">
                ${copyLabels.map(getCopyHtml).join('')}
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
                    <div className="grid grid-cols-4 items-center gap-4">
                        <Label className="text-right font-bold text-xs">Page Size</Label>
                        <Select value={pageSize} onValueChange={setPageSize}>
                            <SelectTrigger className="col-span-3 rounded-xl">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent className="rounded-xl">
                                <SelectItem value="A4">A4 Portrait</SelectItem>
                                <SelectItem value="A5 Landscape">A5 Landscape (Side-by-side)</SelectItem>
                                <SelectItem value="Thermal">Thermal (80mm)</SelectItem>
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
