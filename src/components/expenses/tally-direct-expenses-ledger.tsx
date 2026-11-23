'use client';

import * as React from 'react';
import Link from 'next/link';
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { useUser } from '@/firebase/auth/use-user';
import { useData } from '@/context/data-context';
import { getBudgetHeadMappings, resolveTallyLedgerToBudgetHead } from '@/lib/tally-budget-control-service';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { AlertTriangle, Download, FileSpreadsheet, FileText, LockKeyhole, RefreshCw, ShieldCheck } from 'lucide-react';

type PostedExpense = {
  id: string;
  date: string;
  voucherNumber: string;
  voucherType: string;
  tallyLedger: string;
  budgetHead: string;
  narration: string;
  amount: number;
  paymentMode: string;
  reference: string;
  source: 'TALLY';
};

const formatMoney = (value: number) => new Intl.NumberFormat('en-IN', {
  style: 'currency', currency: 'INR', maximumFractionDigits: 2,
}).format(value);

export function TallyDirectExpensesLedger() {
  const { user } = useUser();
  const { currentBranchId, currentUserProfile, currentUserRole, branches = [] } = useData();
  const centralRoles = ['admin', 'auditor', 'superadmin', 'super-admin', 'executive', 'secretary_education', 'head_office', 'assistant_director'];
  const isCentral = centralRoles.includes(String(currentUserRole || currentUserProfile?.role || '').toLowerCase());
  const ownBranch = String(currentBranchId || currentUserProfile?.branchId || currentUserProfile?.branchCode || '').trim();
  const [branchId, setBranchId] = React.useState(ownBranch === 'all-branches' ? '' : ownBranch);
  const [rows, setRows] = React.useState<PostedExpense[]>([]);
  const [excluded, setExcluded] = React.useState(0);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState('');
  const [fromDate, setFromDate] = React.useState('');
  const [toDate, setToDate] = React.useState('');
  const [search, setSearch] = React.useState('');

  React.useEffect(() => {
    if (!isCentral && ownBranch && ownBranch !== 'all-branches') setBranchId(ownBranch);
  }, [ownBranch, isCentral]);

  const load = React.useCallback(async () => {
    if (!user || !branchId || branchId === 'all-branches') {
      setRows([]);
      setError('');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const token = await user.getIdToken();
      const response = await fetch('/api/accounting/direct-expenses?branchId=' + encodeURIComponent(branchId), {
        headers: { Authorization: 'Bearer ' + token },
        cache: 'no-store',
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || 'Tally ledger is unavailable.');
      setRows(Array.isArray(result.rows) ? result.rows : []);
      setExcluded(Number(result.excluded || 0));
    } catch (err: any) {
      setRows([]);
      setExcluded(0);
      setError(err?.message || 'Unable to load the verified ledger.');
    } finally {
      setLoading(false);
    }
  }, [branchId, user]);

  React.useEffect(() => {
    void load();
    window.addEventListener('sgpc:daybook-updated', load);
    window.addEventListener('sgpc:tally-updated', load);
    return () => {
      window.removeEventListener('sgpc:daybook-updated', load);
      window.removeEventListener('sgpc:tally-updated', load);
    };
  }, [load]);

  const resolved = React.useMemo(() => {
    const mappings = getBudgetHeadMappings(branchId || undefined);
    return rows.map(row => {
      const mapped = resolveTallyLedgerToBudgetHead(row.tallyLedger, mappings);
      return { ...row, displayHead: mapped?.category === 'expense' ? mapped.coaName : row.budgetHead };
    });
  }, [rows, branchId]);

  const filtered = React.useMemo(() => resolved.filter(row => {
    if (fromDate && row.date.slice(0, 10) < fromDate) return false;
    if (toDate && row.date.slice(0, 10) > toDate) return false;
    const needle = search.trim().toLowerCase();
    return !needle || [
      row.voucherNumber, row.tallyLedger, row.displayHead, row.narration, row.reference,
    ].some(value => String(value || '').toLowerCase().includes(needle));
  }), [resolved, fromDate, toDate, search]);

  const total = React.useMemo(() => filtered.reduce((sum, row) => sum + row.amount, 0), [filtered]);
  const exportRows = () => filtered.map(row => ({
    Date: row.date.slice(0, 10),
    'Voucher No.': row.voucherNumber,
    'Voucher Type': row.voucherType,
    'ERP Budget Head': row.displayHead,
    'Original Tally Ledger': row.tallyLedger,
    Narration: row.narration,
    'Payment Mode': row.paymentMode,
    Reference: row.reference,
    'Amount (INR)': row.amount,
    Source: row.source,
  }));

  const exportExcel = () => {
    const book = XLSX.utils.book_new();
    const sheet = XLSX.utils.json_to_sheet(exportRows());
    XLSX.utils.book_append_sheet(book, sheet, 'Tally Expenses');
    XLSX.writeFile(book, 'SGPC-Tally-Expenses-' + branchId + '.xlsx');
  };

  const exportPdf = () => {
    const pdf = new jsPDF({ orientation: 'landscape' });
    pdf.setFontSize(13);
    pdf.text('SGPC Ledger - Verified Tally Direct Expenses', 14, 14);
    pdf.setFontSize(9);
    pdf.text('Institution: ' + branchId + ' | Records: ' + filtered.length +
      ' | Total: INR ' + total.toFixed(2), 14, 21);
    autoTable(pdf, {
      startY: 27,
      head: [['Date', 'Voucher', 'Budget Head', 'Tally Ledger', 'Narration', 'Amount (INR)']],
      body: filtered.map(row => [
        row.date.slice(0, 10), row.voucherNumber, row.displayHead,
        row.tallyLedger, row.narration, row.amount.toFixed(2),
      ]),
      styles: { fontSize: 8 },
    });
    pdf.save('SGPC-Tally-Expenses-' + branchId + '.pdf');
  };

  const selectableBranches = (branches as any[]).map(branch => ({
    id: String(branch.id || branch.branchId || branch.uid || '').trim(),
    name: String(branch.name || branch.branchName || branch.displayName || branch.id || ''),
  })).filter(branch => branch.id && /^[a-zA-Z0-9_-]+$/.test(branch.id));

  return (
    <div className="space-y-5">
      <Card className="border-primary/20 bg-primary/5">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-lg">
                <LockKeyhole className="h-5 w-5" /> Direct Expenses Ledger
              </CardTitle>
              <CardDescription>
                Read-only verified Tally postings. Original voucher numbers and ledger names are preserved.
                Manual booking, editing and deletion are unavailable here.
              </CardDescription>
            </div>
            <Badge variant="outline" className="gap-1"><ShieldCheck className="h-3 w-3" /> Tally source only</Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {isCentral && (
            <div className="max-w-sm space-y-1">
              <Label>Institution</Label>
              <Select value={branchId} onValueChange={setBranchId}>
                <SelectTrigger><SelectValue placeholder="Select an institution" /></SelectTrigger>
                <SelectContent>
                  {selectableBranches.map(branch => (
                    <SelectItem key={branch.id} value={branch.id}>{branch.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          {!branchId && <p className="text-sm text-amber-700">Select an institution to view its posted Tally transactions.</p>}
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => void load()} disabled={loading || !branchId}>
              <RefreshCw className="mr-2 h-4 w-4" /> {loading ? 'Refreshing…' : 'Refresh'}
            </Button>
            <Button variant="outline" onClick={exportExcel} disabled={!filtered.length}><FileSpreadsheet className="mr-2 h-4 w-4" /> Excel</Button>
            <Button variant="outline" onClick={exportPdf} disabled={!filtered.length}><FileText className="mr-2 h-4 w-4" /> PDF</Button>
            <Button asChild variant="outline"><Link href="/dashboard/accounting/tally"><Download className="mr-2 h-4 w-4" /> Tally Import & Mapping</Link></Button>
          </div>
        </CardContent>
      </Card>
      {error && <div className="flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
        <AlertTriangle className="h-4 w-4 shrink-0" /> {error}
      </div>}
      <div className="grid gap-3 sm:grid-cols-3">
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Posted Tally expenses</p><p className="text-2xl font-bold">{filtered.length}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Total expenditure</p><p className="text-2xl font-bold">{formatMoney(total)}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Unclassified / excluded postings</p><p className="text-2xl font-bold">{excluded}</p></CardContent></Card>
      </div>
      <Card>
        <CardContent className="space-y-3 p-4">
          <div className="flex flex-wrap gap-3">
            <div className="min-w-[180px] flex-1"><Label>Search vouchers</Label><Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Voucher, ledger, head, narration…" /></div>
            <div><Label>From</Label><Input type="date" value={fromDate} onChange={e => setFromDate(e.target.value)} /></div>
            <div><Label>To</Label><Input type="date" value={toDate} onChange={e => setToDate(e.target.value)} /></div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[800px] text-sm">
              <thead className="border-b text-left text-xs text-muted-foreground">
                <tr>{['Date', 'Tally Voucher', 'ERP Budget Head', 'Original Tally Ledger', 'Narration', 'Amount'].map(label => <th className="p-3" key={label}>{label}</th>)}</tr>
              </thead>
              <tbody>
                {filtered.map(row => (
                  <tr className="border-b last:border-0" key={row.id}>
                    <td className="p-3 whitespace-nowrap">{row.date.slice(0, 10)}</td>
                    <td className="p-3 font-medium">{row.voucherNumber}</td>
                    <td className="p-3">{row.displayHead}</td>
                    <td className="p-3 text-muted-foreground">{row.tallyLedger}</td>
                    <td className="p-3 max-w-[360px]">{row.narration}</td>
                    <td className="p-3 text-right whitespace-nowrap font-semibold">{formatMoney(row.amount)}</td>
                  </tr>
                ))}
                {!filtered.length && (
                  <tr><td className="p-8 text-center text-muted-foreground" colSpan={6}>
                    {loading ? 'Loading verified Tally postings…' : 'No classified, posted Tally expense vouchers found. Import and map expenses in Accounting Integration; no sample or manual entries will be shown.'}
                  </td></tr>
                )}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-muted-foreground">Only posted Tally expense debit entries mapped to Expense accounts are included. Unmapped and mixed vouchers are excluded until reconciled; they are not silently counted as expenses.</p>
        </CardContent>
      </Card>
    </div>
  );
}
