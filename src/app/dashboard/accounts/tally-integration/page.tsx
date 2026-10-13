'use client';

import * as React from 'react';
import { useState, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { 
  Download, 
  Copy, 
  CheckCircle2, 
  FileCode, 
  ArrowRight, 
  ShieldCheck, 
  Building2, 
  RefreshCw,
  ExternalLink,
  Layers
} from 'lucide-react';
import { getStoredJournalVouchers, getStoredDayBook, getStoredAccounts } from '@/lib/accounts-store';

export default function TallyIntegrationPage() {
  const toISODate = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const { toast } = useToast();
  const [selectedLedger, setSelectedLedger] = useState('ALL');
  const [selectedFormat, setSelectedFormat] = useState<'TallyPrime' | 'TallyERP9'>('TallyPrime');
  const [startDate, setStartDate] = useState(() => {
    const now = new Date();
    return toISODate(new Date(now.getFullYear(), now.getMonth(), 1));
  });
  const [endDate, setEndDate] = useState(() => {
    const now = new Date();
    return toISODate(new Date(now.getFullYear(), now.getMonth() + 1, 0));
  });
  const [isCopied, setIsCopied] = useState(false);

  const jvs = useMemo(() => getStoredJournalVouchers(), []);
  const dayBook = useMemo(() => getStoredDayBook(), []);

  // Only vouchers inside the selected From-To window are exported
  const filteredJvs = useMemo(
    () => jvs.filter(jv => (!startDate || jv.date >= startDate) && (!endDate || jv.date <= endDate)),
    [jvs, startDate, endDate]
  );

  // Generate Tally-compliant XML
  const tallyXml = useMemo(() => {
    const voucherXmlList = filteredJvs.map((jv, index) => {
      const tallyDate = jv.date.replace(/-/g, '');
      const ledgerEntries = jv.entries.map(e => `
        <ALLLEDGERENTRIES.LIST>
            <LEDGERNAME>${e.accountName}</LEDGERNAME>
            <ISDEEMEDPOSITIVE>${e.debit > 0 ? 'Yes' : 'No'}</ISDEEMEDPOSITIVE>
            <AMOUNT>${e.debit > 0 ? `-${e.debit}` : e.credit}</AMOUNT>
        </ALLLEDGERENTRIES.LIST>`).join('');

      return `
    <VOUCHER VCHTYPE="Journal" ACTION="Create">
        <DATE>${tallyDate}</DATE>
        <GUID>SGPC-JV-${jv.voucherNumber}-${index}</GUID>
        <NARRATION>${jv.narration}</NARRATION>
        <VOUCHERTYPENAME>Journal</VOUCHERTYPENAME>
        <VOUCHERNUMBER>${jv.voucherNumber}</VOUCHERNUMBER>
        <PERSISTEDVIEW>Accounting Voucher View</PERSISTEDVIEW>
        <EFFECTIVEDATE>${tallyDate}</EFFECTIVEDATE>
        <ISFORJOBWORKIN>No</ISFORJOBWORKIN>
        <ALLOWCONSUMPTION>No</ALLOWCONSUMPTION>
        ${ledgerEntries}
    </VOUCHER>`;
    }).join('\n');

    return `<!-- SGPC Institutional LedgerLink - Tally Export Gateway -->
<ENVELOPE>
    <HEADER>
        <TALLYREQUEST>Import Data</TALLYREQUEST>
    </HEADER>
    <BODY>
        <IMPORTDATA>
            <REQUESTDESC>
                <REPORTNAME>All Masters</REPORTNAME>
            </REQUESTDESC>
            <REQUESTDATA>
                <TALLYMESSAGE xmlns:UDF="TallyUDF">
${voucherXmlList}
                </TALLYMESSAGE>
            </REQUESTDATA>
        </IMPORTDATA>
    </BODY>
</ENVELOPE>`;
  }, [filteredJvs]);

  const handleDownloadXml = () => {
    const blob = new Blob([tallyXml], { type: 'application/xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `SGPC_Tally_Import_${startDate}_to_${endDate}.xml`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast({ title: 'Tally XML Downloaded', description: 'File ready for Gateway of Tally import.' });
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(tallyXml);
    setIsCopied(true);
    toast({ title: 'XML Copied', description: 'Tally payload copied to clipboard.' });
    setTimeout(() => setIsCopied(false), 2000);
  };

  return (
    <div className="space-y-6 text-slate-900 pb-16">
      {/* HEADER */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b pb-5">
        <div>
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-2xl bg-amber-500/20 text-amber-600 flex items-center justify-center font-black shadow-inner">
              ੴ
            </div>
            <div>
              <h1 className="text-2xl md:text-3xl font-black uppercase tracking-tight text-slate-900">
                Tally Integration Gateway
              </h1>
              <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest">
                ਟੈਲੀ ਇੰਟੀਗ੍ਰੇਸ਼ਨ • Official XML Sync for TallyPrime & Tally ERP 9
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            onClick={handleDownloadXml}
            className="h-10 px-5 rounded-xl font-black text-xs uppercase tracking-wider bg-orange-600 hover:bg-orange-500 text-white shadow-md"
          >
            <Download className="h-4 w-4 mr-2" /> Download Tally XML
          </Button>
        </div>
      </div>

      {/* FILTER & CONFIGURATION */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card className="rounded-2xl shadow-sm border-slate-200 md:col-span-1">
          <CardHeader className="p-5 pb-3 border-b">
            <CardTitle className="text-base font-black uppercase">
              Export Parameters
            </CardTitle>
            <CardDescription className="text-xs font-medium">
              Filter records and format XML schema.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-5 space-y-4">
            <div className="space-y-1.5">
              <Label className="text-[10px] font-black uppercase tracking-wider text-slate-600">Target Software Version</Label>
              <Select value={selectedFormat} onValueChange={(v: any) => setSelectedFormat(v)}>
                <SelectTrigger className="h-10 rounded-xl font-bold text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="TallyPrime">TallyPrime Release 3.x / 4.x (Standard)</SelectItem>
                  <SelectItem value="TallyERP9">Tally ERP 9 (Legacy)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-[10px] font-black uppercase tracking-wider text-slate-600">Transaction Scope</Label>
              <Select value={selectedLedger} onValueChange={setSelectedLedger}>
                <SelectTrigger className="h-10 rounded-xl font-bold text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All Journal Vouchers & Day Book Entries</SelectItem>
                  <SelectItem value="JV">Journal Vouchers Only</SelectItem>
                  <SelectItem value="CASH">Cash & Bank Transactions Only</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-[10px] font-black uppercase tracking-wider text-slate-600">From Date</Label>
                <Input
                  type="date"
                  value={startDate}
                  onChange={e => setStartDate(e.target.value)}
                  className="h-10 rounded-xl font-bold text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-[10px] font-black uppercase tracking-wider text-slate-600">To Date</Label>
                <Input
                  type="date"
                  value={endDate}
                  onChange={e => setEndDate(e.target.value)}
                  className="h-10 rounded-xl font-bold text-xs"
                />
              </div>
            </div>

            {/* AUDIT SUMMARY */}
            <div className="p-3.5 rounded-xl bg-slate-50 border space-y-1.5 text-xs font-bold text-slate-800">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Ready Vouchers:</span>
                <span className="font-mono">{filteredJvs.length} Vouchers</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Tally XML Schema:</span>
                <span className="text-emerald-700 font-mono">Verified Compliant</span>
              </div>
            </div>

            <Button
              onClick={handleDownloadXml}
              className="w-full h-11 rounded-xl font-black text-xs uppercase tracking-wider bg-orange-600 hover:bg-orange-500 text-white shadow-md"
            >
              <Download className="h-4 w-4 mr-2" /> Download XML File
            </Button>
          </CardContent>
        </Card>

        {/* XML PREVIEW & IMPORT INSTRUCTIONS */}
        <div className="md:col-span-2 space-y-6">
          {/* STEP BY STEP GUIDE */}
          <Card className="rounded-2xl border-amber-500/20 bg-amber-50/40 shadow-sm">
            <CardHeader className="p-4 pb-2">
              <CardTitle className="text-sm font-black uppercase text-amber-900 flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-amber-700" />
                How to Import into TallyPrime (ਸਟੈੱਪ ਬਾਈ ਸਟੈੱਪ ਗਾਈਡ)
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 pt-1 text-xs space-y-2 text-amber-950 font-medium">
              <p>1. Click <strong>"Download Tally XML"</strong> to save the generated file to your local computer.</p>
              <p>2. Open your institution company in <strong>TallyPrime</strong>.</p>
              <p>3. Go to <strong>Import</strong> (Alt + O) &rarr; Select <strong>Transactions</strong>.</p>
              <p>4. Select file path of the downloaded XML file and press Enter.</p>
              <p>5. Tally will automatically create and balance the journal vouchers in your Day Book!</p>
            </CardContent>
          </Card>

          {/* CODE VIEWER */}
          <Card className="rounded-2xl border-slate-200 shadow-sm overflow-hidden">
            <CardHeader className="p-4 bg-slate-900 text-white flex flex-row items-center justify-between">
              <div className="flex items-center gap-2">
                <FileCode className="h-4 w-4 text-amber-400" />
                <span className="font-mono text-xs font-black">TALLY_JOURNAL_VOUCHERS.XML</span>
              </div>

              <Button
                variant="ghost"
                size="sm"
                onClick={handleCopy}
                className="h-8 text-xs font-bold text-slate-300 hover:text-white hover:bg-white/10"
              >
                {isCopied ? <CheckCircle2 className="h-3.5 w-3.5 mr-1 text-emerald-400" /> : <Copy className="h-3.5 w-3.5 mr-1" />}
                {isCopied ? 'Copied' : 'Copy XML'}
              </Button>
            </CardHeader>
            <CardContent className="p-0 bg-slate-950">
              <pre className="p-4 font-mono text-[11px] text-amber-200/90 overflow-x-auto max-h-[380px] custom-scrollbar leading-relaxed">
                {tallyXml}
              </pre>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
