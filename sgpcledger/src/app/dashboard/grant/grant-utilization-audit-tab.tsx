'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableFooter } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { FileSpreadsheet, Download, Printer, ShieldCheck, CheckCircle2, AlertTriangle, FileText } from 'lucide-react';
import { Party, PurchasePermission, PurchaseOrder, Expense, GrantAllocation, ApprovalRequest } from '@/lib/types';
import { calculateExactGrantBalances, calculatePortfolioGrantSummary } from '@/lib/grant-financial-engine';
import { jsPDF } from 'jspdf';
import 'jspdf-autotable';
import * as XLSX from 'xlsx';
import { useToast } from '@/hooks/use-toast';

const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 0,
});

export function GrantUtilizationAuditTab({
  grants,
  purchasePermissions,
  purchaseOrders,
  expenses,
  allocations = [],
  approvalRequests = [],
}: {
  grants: Party[];
  purchasePermissions: PurchasePermission[];
  purchaseOrders: PurchaseOrder[];
  expenses: Expense[];
  allocations?: GrantAllocation[];
  approvalRequests?: ApprovalRequest[];
}) {
  const { branches, currentUserProfile } = useData();
  const { toast } = useToast();

  const [selectedFiscalYear, setSelectedFiscalYear] = React.useState('All');
  const [selectedBranch, setSelectedBranch] = React.useState('All');

  const summary = React.useMemo(() => {
    return calculatePortfolioGrantSummary(
      grants,
      purchasePermissions,
      purchaseOrders,
      expenses,
      allocations,
      approvalRequests
    );
  }, [grants, purchasePermissions, purchaseOrders, expenses, allocations, approvalRequests]);

  const handleExportExcel = () => {
    const rows = summary.breakdowns.map((b, idx) => ({
      'Sr No': idx + 1,
      'Grant Identity': b.grantName,
      'Classification': b.classification,
      'Sanctioned Amount (Rs)': b.sanctionedAmount,
      'Received Amount (Rs)': b.receivedAmount,
      'Branch Allocated (Rs)': b.allocatedAmount,
      'Unallocated Funds (Rs)': b.unallocatedAmount,
      'Approved Commitments (Rs)': b.committedAmount,
      'Actual Realized Spend (Rs)': b.actualExpenditure,
      'Payments Made (Rs)': b.paymentsMade,
      'Unspent Cash Balance (Rs)': b.unspentCashBalance,
      'Available Uncommitted (Rs)': b.availableUncommittedBalance,
      'Bills Awaiting Verification': b.billsAwaitingVerification,
      'Audit Compliance Status': b.isOvercommitted ? 'OVERCOMMITTED' : 'HEALTHY & COMPLIANT',
    }));

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Grant Utilization');
    XLSX.writeFile(wb, `SGPC_Grant_Utilization_Audit_${new Date().toISOString().slice(0, 10)}.xlsx`);

    toast({
      title: 'Excel Report Downloaded',
      description: 'Comprehensive institutional grant audit report saved successfully.',
    });
  };

  const handleGenerateUC = (grantName: string, b: any) => {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });

    // Official Letterhead Header
    doc.setFontSize(16);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text('SHIROMANI GURDWARA PARBANDHAK COMMITTEE', 297, 50, { align: 'center' });

    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text('Teja Singh Samundri Hall, Sri Amritsar, Punjab', 297, 65, { align: 'center' });
    doc.text('CENTRAL AUDIT & GRANTS UTILIZATION BUREAU', 297, 78, { align: 'center' });

    doc.setLineWidth(1.5);
    doc.setDrawColor(30, 41, 59);
    doc.line(40, 90, 555, 90);

    doc.setFontSize(14);
    doc.setFont('helvetica', 'bold');
    doc.text('FORM GFR 12-A / FORM OF UTILIZATION CERTIFICATE (UC)', 297, 120, { align: 'center' });

    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text(`Certificate Ref: SGPC/UC/2026/${Date.now().toString().slice(-5)}`, 40, 150);
    doc.text(`Date of Issue: ${new Date().toLocaleDateString('en-GB')}`, 430, 150);

    const bodyText = `Certified that out of Rs. ${b.sanctionedAmount.toLocaleString('en-IN')} of Grants sanctioned during the financial period in favour of "${grantName}" under SGPC Sanction Order, a sum of Rs. ${b.receivedAmount.toLocaleString('en-IN')} has been received and Rs. ${b.actualExpenditure.toLocaleString('en-IN')} has been actually utilized for the sanctioned institutional purposes.`;

    const splitText = doc.splitTextToSize(bodyText, 515);
    doc.text(splitText, 40, 180);

    const tableData = [
      ['Sanctioned Corpus', `Rs. ${b.sanctionedAmount.toLocaleString('en-IN')}`],
      ['Actual Realized Funds Received', `Rs. ${b.receivedAmount.toLocaleString('en-IN')}`],
      ['Total Branch Allotments', `Rs. ${b.allocatedAmount.toLocaleString('en-IN')}`],
      ['Approved Procurement Commitments', `Rs. ${b.committedAmount.toLocaleString('en-IN')}`],
      ['Actual Realized Expenditure (Audited)', `Rs. ${b.actualExpenditure.toLocaleString('en-IN')}`],
      ['Net Payments Disbursed from Bank', `Rs. ${b.paymentsMade.toLocaleString('en-IN')}`],
      ['Unspent Cash Balance at Bank', `Rs. ${b.unspentCashBalance.toLocaleString('en-IN')}`],
      ['Net Available Uncommitted Surplus', `Rs. ${b.availableUncommittedBalance.toLocaleString('en-IN')}`],
    ];

    (doc as any).autoTable({
      startY: 230,
      head: [['Statutory Financial Head', 'Reconciled Audit Amount']],
      body: tableData,
      theme: 'grid',
      styles: { fontSize: 9, cellPadding: 6 },
      headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255] },
    });

    const finalY = (doc as any).lastAutoTable.finalY + 60;

    doc.text('Certified by Verification Officer', 70, finalY);
    doc.text('Chartered Auditor / Finance Secretary', 370, finalY);

    doc.text('__________________________________', 50, finalY + 40);
    doc.text('__________________________________', 350, finalY + 40);

    doc.save(`SGPC_Utilization_Certificate_${grantName.replace(/[^a-zA-Z0-9]/g, '_')}.pdf`);

    toast({
      title: 'Utilization Certificate Generated',
      description: `Official statutory UC downloaded for ${grantName}.`,
    });
  };

  return (
    <div className="space-y-6">
      <Card className="rounded-[2.5rem] border-none shadow-xl bg-white/70 dark:bg-slate-900/70 backdrop-blur-md">
        <CardHeader className="bg-muted/30 border-b py-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <CardTitle className="text-xl font-black text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-emerald-600" />
              Statutory Utilization & Institutional Audit Reports
            </CardTitle>
            <CardDescription className="text-sm font-medium">
              Source-backed compliance reports distinguishing sanctioned, received, allocated, committed, and realized funds. 1-click official Utilization Certificate (UC) generation.
            </CardDescription>
          </div>

          <div className="flex items-center gap-3">
            <Button onClick={handleExportExcel} variant="outline" className="h-9 rounded-xl text-xs font-bold gap-1.5 shadow-sm">
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
              Export Excel Audit Matrix
            </Button>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          <Table>
            <TableHeader className="bg-muted/50">
              <TableRow>
                <TableHead className="pl-6 text-[10px] font-black uppercase">Grant Name & Class</TableHead>
                <TableHead className="text-right text-[10px] font-black uppercase">Sanctioned</TableHead>
                <TableHead className="text-right text-[10px] font-black uppercase">Received</TableHead>
                <TableHead className="text-right text-[10px] font-black uppercase">Allocated</TableHead>
                <TableHead className="text-right text-[10px] font-black uppercase">Committed</TableHead>
                <TableHead className="text-right text-[10px] font-black uppercase">Actual Spend</TableHead>
                <TableHead className="text-right text-[10px] font-black uppercase">Unspent Cash</TableHead>
                <TableHead className="text-right text-[10px] font-black uppercase">Available Net</TableHead>
                <TableHead className="text-right pr-6 text-[10px] font-black uppercase">Statutory UC</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {summary.breakdowns.map(b => (
                <TableRow key={b.grantId} className="hover:bg-muted/10 border-b">
                  <TableCell className="pl-6">
                    <div className="font-bold text-xs text-foreground">{b.grantName}</div>
                    <Badge variant="outline" className="text-[9px] font-mono mt-0.5">
                      {b.classification}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right font-mono text-xs font-bold text-slate-600">
                    {currencyFormatter.format(b.sanctionedAmount)}
                  </TableCell>
                  <TableCell className="text-right font-mono text-xs font-bold text-foreground">
                    {currencyFormatter.format(b.receivedAmount)}
                  </TableCell>
                  <TableCell className="text-right font-mono text-xs font-semibold text-blue-600">
                    {currencyFormatter.format(b.allocatedAmount)}
                  </TableCell>
                  <TableCell className="text-right font-mono text-xs font-bold text-amber-600">
                    {currencyFormatter.format(b.committedAmount)}
                  </TableCell>
                  <TableCell className="text-right font-mono text-xs font-black text-rose-600">
                    {currencyFormatter.format(b.actualExpenditure)}
                  </TableCell>
                  <TableCell className="text-right font-mono text-xs font-bold text-emerald-600">
                    {currencyFormatter.format(b.unspentCashBalance)}
                  </TableCell>
                  <TableCell className="text-right font-mono text-xs font-black text-primary">
                    {currencyFormatter.format(b.availableUncommittedBalance)}
                  </TableCell>
                  <TableCell className="text-right pr-6">
                    <Button
                      size="sm"
                      onClick={() => handleGenerateUC(b.grantName, b)}
                      className="h-7 text-[10px] font-bold bg-slate-900 hover:bg-slate-800 text-white rounded-lg gap-1"
                    >
                      <Download className="w-3 h-3" />
                      Generate UC
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
            <TableFooter className="bg-slate-900 text-white font-bold">
              <TableRow className="border-none">
                <TableCell className="pl-6 py-4 uppercase text-xs tracking-wider text-slate-300">
                  Total Reconciled Aggregates
                </TableCell>
                <TableCell className="text-right font-mono text-xs text-slate-300">
                  {currencyFormatter.format(summary.totalSanctioned)}
                </TableCell>
                <TableCell className="text-right font-mono text-xs text-white">
                  {currencyFormatter.format(summary.totalReceived)}
                </TableCell>
                <TableCell className="text-right font-mono text-xs text-blue-400">
                  {currencyFormatter.format(summary.totalAllocated)}
                </TableCell>
                <TableCell className="text-right font-mono text-xs text-amber-400">
                  {currencyFormatter.format(summary.totalCommitted)}
                </TableCell>
                <TableCell className="text-right font-mono text-xs text-rose-400">
                  {currencyFormatter.format(summary.totalActualExpenditure)}
                </TableCell>
                <TableCell className="text-right font-mono text-xs text-emerald-400">
                  {currencyFormatter.format(summary.totalUnspentCash)}
                </TableCell>
                <TableCell className="text-right font-mono text-xs text-primary-300">
                  {currencyFormatter.format(summary.totalAvailableUncommitted)}
                </TableCell>
                <TableCell className="pr-6"></TableCell>
              </TableRow>
            </TableFooter>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
