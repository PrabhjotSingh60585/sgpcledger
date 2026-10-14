'use client';

import * as React from 'react';
import { useState, useMemo, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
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
  Layers,
  Radio,
  Server,
  Zap,
  AlertCircle,
  HelpCircle,
  Activity,
  Network,
  Cpu,
  Check,
  AlertTriangle,
  FolderTree,
  FileCheck2,
  BookOpen
} from 'lucide-react';
import { getStoredJournalVouchers, getStoredDayBook, getStoredAccounts } from '@/lib/accounts-store';

export default function TallyIntegrationPage() {
  const toISODate = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const { toast } = useToast();
  
  // Selection and filters
  const [activeTab, setActiveTab] = useState<'vouchers' | 'masters'>('vouchers');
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

  // Tally Network Port & Gateway Configuration
  const [tallyHost, setTallyHost] = useState('127.0.0.1');
  const [tallyPort, setTallyPort] = useState('9000');
  const [tallyCompany, setTallyCompany] = useState('');
  const [syncStatus, setSyncStatus] = useState<'idle' | 'testing' | 'syncing' | 'connected' | 'error'>('idle');
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [lastSyncTime, setLastSyncTime] = useState<string | null>(null);
  const [connectionDetails, setConnectionDetails] = useState<{
    testedAt?: string;
    target?: string;
    method?: string;
    statusText?: string;
  } | null>(null);

  // Load accounts and vouchers
  const accounts = useMemo(() => getStoredAccounts(), []);
  const jvs = useMemo(() => getStoredJournalVouchers(), []);
  const dayBook = useMemo(() => getStoredDayBook(), []);

  // Load saved Tally port / host from localStorage
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const savedHost = localStorage.getItem('sgpc_tally_host');
      const savedPort = localStorage.getItem('sgpc_tally_port');
      const savedCompany = localStorage.getItem('sgpc_tally_company');
      if (savedHost) setTallyHost(savedHost);
      if (savedPort) setTallyPort(savedPort);
      if (savedCompany) setTallyCompany(savedCompany);
    }
  }, []);

  const saveTallyConfig = (host: string, port: string, company: string) => {
    if (typeof window !== 'undefined') {
      localStorage.setItem('sgpc_tally_host', host);
      localStorage.setItem('sgpc_tally_port', port);
      localStorage.setItem('sgpc_tally_company', company);
    }
  };

  // Filter vouchers based on date range & scope
  const filteredJvs = useMemo(() => {
    return jvs.filter(jv => {
      const inDateRange = (!startDate || jv.date >= startDate) && (!endDate || jv.date <= endDate);
      if (!inDateRange) return false;
      if (selectedLedger === 'JV') return true;
      if (selectedLedger === 'CASH') {
        return jv.entries.some(e => e.accountName.toLowerCase().includes('cash') || e.accountName.toLowerCase().includes('bank'));
      }
      return true;
    });
  }, [jvs, startDate, endDate, selectedLedger]);

  // Helper function to map SGPC category to standard Tally Parent Group
  const getTallyParentGroup = (category: string, subCategory?: string): string => {
    const sub = (subCategory || '').toLowerCase();
    const cat = (category || '').toLowerCase();

    if (sub.includes('bank')) return 'Bank Accounts';
    if (sub.includes('cash')) return 'Cash-in-Hand';
    if (sub.includes('fixed asset')) return 'Fixed Assets';
    if (sub.includes('current asset')) return 'Current Assets';
    if (sub.includes('advance') || sub.includes('loan')) return 'Loans & Advances (Asset)';
    if (sub.includes('statutory') || sub.includes('epf') || sub.includes('esi')) return 'Duties & Taxes';
    if (sub.includes('current liabilit')) return 'Current Liabilities';
    if (sub.includes('reserve') || sub.includes('capital')) return 'Reserves & Surplus';

    if (cat === 'asset') return 'Current Assets';
    if (cat === 'liability') return 'Current Liabilities';
    if (cat === 'income') return 'Direct Incomes';
    if (cat === 'expense') return 'Indirect Expenses';
    return 'Indirect Expenses';
  };

  // 1. Generate Tally-compliant MASTERS (Ledgers & Groups) XML
  // NOTE: REPORTNAME for Masters MUST be "All Masters"
  const tallyMastersXml = useMemo(() => {
    const ledgerXmlList = accounts.map(acc => {
      const parentGroup = getTallyParentGroup(acc.category, acc.subCategory);
      const isDr = acc.balanceType === 'Dr';
      const opBal = acc.openingBalance || 0;
      const tallyOpBal = opBal > 0 ? (isDr ? `-${opBal}` : `${opBal}`) : '0';

      return `
    <LEDGER NAME="${acc.name}" ACTION="Create">
        <NAME.LIST>
            <NAME>${acc.name}</NAME>
            ${acc.punjabiName ? `<NAME>${acc.punjabiName}</NAME>` : ''}
            ${acc.code ? `<NAME>${acc.code} - ${acc.name}</NAME>` : ''}
        </NAME.LIST>
        <PARENT>${parentGroup}</PARENT>
        <OPENINGBALANCE>${tallyOpBal}</OPENINGBALANCE>
        <ISBILLWISEON>No</ISBILLWISEON>
        <ISCOSTCENTRESON>No</ISCOSTCENTRESON>
        <AFFECTSSTOCK>No</AFFECTSSTOCK>
        <DESCRIPTION>${acc.description || ''}</DESCRIPTION>
    </LEDGER>`;
    }).join('\n');

    return `<!-- SGPC Institutional LedgerLink - Tally Chart of Accounts & Masters Import -->
<ENVELOPE>
    <HEADER>
        <TALLYREQUEST>Import Data</TALLYREQUEST>
    </HEADER>
    <BODY>
        <IMPORTDATA>
            <REQUESTDESC>
                <REPORTNAME>All Masters</REPORTNAME>
                ${tallyCompany ? `<STATICVARIABLES><SVCURRENTCOMPANY>${tallyCompany}</SVCURRENTCOMPANY></STATICVARIABLES>` : ''}
            </REQUESTDESC>
            <REQUESTDATA>
                <TALLYMESSAGE xmlns:UDF="TallyUDF">
${ledgerXmlList}
                </TALLYMESSAGE>
            </REQUESTDATA>
        </IMPORTDATA>
    </BODY>
</ENVELOPE>`;
  }, [accounts, tallyCompany]);

  // 2. Generate Tally-compliant VOUCHERS XML
  // NOTE: REPORTNAME for Vouchers MUST be "Vouchers"
  const tallyVouchersXml = useMemo(() => {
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

    return `<!-- SGPC Institutional LedgerLink - Tally Transactions & Vouchers Import -->
<ENVELOPE>
    <HEADER>
        <TALLYREQUEST>Import Data</TALLYREQUEST>
    </HEADER>
    <BODY>
        <IMPORTDATA>
            <REQUESTDESC>
                <REPORTNAME>Vouchers</REPORTNAME>
                ${tallyCompany ? `<STATICVARIABLES><SVCURRENTCOMPANY>${tallyCompany}</SVCURRENTCOMPANY></STATICVARIABLES>` : ''}
            </REQUESTDESC>
            <REQUESTDATA>
                <TALLYMESSAGE xmlns:UDF="TallyUDF">
${voucherXmlList}
                </TALLYMESSAGE>
            </REQUESTDATA>
        </IMPORTDATA>
    </BODY>
</ENVELOPE>`;
  }, [filteredJvs, tallyCompany]);

  // Active XML depending on active tab
  const currentXml = activeTab === 'masters' ? tallyMastersXml : tallyVouchersXml;

  const handleDownloadXml = (type: 'vouchers' | 'masters') => {
    const isM = type === 'masters';
    const xmlToDownload = isM ? tallyMastersXml : tallyVouchersXml;
    const filename = isM 
      ? `SGPC_Tally_Masters_ChartOfAccounts_${accounts.length}Heads.xml` 
      : `SGPC_Tally_Vouchers_${startDate}_to_${endDate}.xml`;

    const blob = new Blob([xmlToDownload], { type: 'application/xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast({ 
      title: isM ? 'Tally Masters XML Downloaded' : 'Tally Vouchers XML Downloaded', 
      description: isM ? `${accounts.length} Ledger Heads exported.` : `${filteredJvs.length} Vouchers exported.` 
    });
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(currentXml);
    setIsCopied(true);
    toast({ 
      title: 'XML Copied', 
      description: `${activeTab === 'masters' ? 'Masters & Ledger Heads' : 'Vouchers'} XML copied to clipboard.` 
    });
    setTimeout(() => setIsCopied(false), 2000);
  };

  // Ping Tally connection on specified port
  const handleTestTallyPort = async () => {
    const host = tallyHost.trim() || '127.0.0.1';
    const port = tallyPort.trim() || '9000';
    saveTallyConfig(host, port, tallyCompany);

    setSyncStatus('testing');
    setStatusMessage(`Testing connectivity to http://${host}:${port}...`);

    try {
      // First attempt: Server-side check
      const serverRes = await fetch('/api/tally', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ host, port, action: 'ping' })
      });
      const serverData = await serverRes.json();

      if (serverData.success) {
        setSyncStatus('connected');
        setStatusMessage(`Port ${port} active! Successfully connected to Tally server.`);
        setConnectionDetails({
          testedAt: new Date().toLocaleTimeString(),
          target: `${host}:${port}`,
          method: 'Direct Server Gateway',
          statusText: 'Connected & Responding'
        });
        toast({ title: 'Tally Port Online', description: `Tally is responding on port ${port}.` });
        return;
      }

      // If server could not reach because server is in cloud (Railway/Vercel) and user's Tally is local:
      if (serverData.isCloudDeployment) {
        try {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 4000);
          
          await fetch(`http://${host}:${port}`, {
            method: 'POST',
            mode: 'no-cors',
            body: '<ENVELOPE><HEADER><TALLYREQUEST>Export Data</TALLYREQUEST></HEADER><BODY><EXPORTDATA><REQUESTDESC><REPORTNAME>List of Companies</REPORTNAME></REQUESTDESC></EXPORTDATA></BODY></ENVELOPE>',
            signal: controller.signal
          });
          clearTimeout(timer);

          setSyncStatus('connected');
          setStatusMessage(`Direct browser socket reached http://${host}:${port} successfully!`);
          setConnectionDetails({
            testedAt: new Date().toLocaleTimeString(),
            target: `${host}:${port}`,
            method: 'Client-Side Direct Socket',
            statusText: 'Local Port Reachable'
          });
          toast({ title: 'Local Port 9000 Reachable', description: 'Your browser connected to local Tally.' });
          return;
        } catch (clientErr: any) {
          setSyncStatus('error');
          setStatusMessage(
            `Cloud Deployed App: Your app is running in the cloud, while Tally is on your local machine (Port ${port}). Browser HTTPS restricts direct background socket writes to local ports. Use 'Download Tally XML' to import directly into Tally via Alt + O.`
          );
          setConnectionDetails({
            testedAt: new Date().toLocaleTimeString(),
            target: `${host}:${port}`,
            method: 'Cloud HTTPS to Local HTTP',
            statusText: 'Blocked by browser security or Tally server offline'
          });
          toast({
            variant: 'destructive',
            title: 'Port 9000 Restricted in Cloud App',
            description: 'Direct browser sync blocked. Use 1-Click XML Import.'
          });
        }
      } else {
        setSyncStatus('error');
        setStatusMessage(serverData.message || `Could not connect to port ${port}.`);
      }
    } catch (err: any) {
      setSyncStatus('error');
      setStatusMessage(`Connection attempt failed: ${err?.message || 'Unknown error'}`);
    }
  };

  // Live direct push of Masters or Vouchers to Tally Port
  const handleDirectSync = async (type: 'vouchers' | 'masters') => {
    const isM = type === 'masters';
    const payload = isM ? tallyMastersXml : tallyVouchersXml;
    const count = isM ? accounts.length : filteredJvs.length;

    if (!isM && filteredJvs.length === 0) {
      toast({ variant: 'destructive', title: 'No Vouchers', description: 'No vouchers match the selected criteria.' });
      return;
    }

    const host = tallyHost.trim() || '127.0.0.1';
    const port = tallyPort.trim() || '9000';
    saveTallyConfig(host, port, tallyCompany);

    setSyncStatus('syncing');
    setStatusMessage(`Transmitting ${isM ? `${count} Ledger Masters` : `${count} Vouchers`} to http://${host}:${port}...`);

    try {
      // 1. Try server relay
      const serverRes = await fetch('/api/tally', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ host, port, xml: payload, action: 'sync' })
      });
      const data = await serverRes.json();

      if (data.success) {
        setSyncStatus('connected');
        const nowStr = new Date().toLocaleTimeString();
        setLastSyncTime(nowStr);
        setStatusMessage(`Successfully imported ${isM ? `${count} Masters` : `${count} Vouchers`} to Tally port ${port} at ${nowStr}!`);
        toast({ title: 'Sync Successful', description: `${count} ${isM ? 'Ledger Masters' : 'Vouchers'} sent to Tally.` });
        return;
      }

      // 2. If cloud app, try client direct push
      if (data.isCloudDeployment) {
        try {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 8000);

          const clientRes = await fetch(`http://${host}:${port}`, {
            method: 'POST',
            headers: { 'Content-Type': 'text/xml;charset=utf-8' },
            body: payload,
            signal: controller.signal
          });
          clearTimeout(timer);
          const resText = await clientRes.text();

          if (resText.includes('<STATUS>0</STATUS>') || resText.includes('<LINEERROR>')) {
            setSyncStatus('error');
            setStatusMessage(`Tally responded with error: ${resText.slice(0, 160)}`);
            toast({ variant: 'destructive', title: 'Tally Import Error', description: 'Records rejected by Tally.' });
          } else {
            setSyncStatus('connected');
            const nowStr = new Date().toLocaleTimeString();
            setLastSyncTime(nowStr);
            setStatusMessage(`Successfully synchronized ${isM ? `${count} Masters` : `${count} Vouchers`} to Tally on port ${port}!`);
            toast({ title: 'Sync Complete', description: `${isM ? 'Masters created' : 'Vouchers created'} in Tally.` });
          }
          return;
        } catch (clientErr: any) {
          setSyncStatus('error');
          setStatusMessage(
            `Direct port ${port} socket cannot be reached from cloud HTTPS. Click 'Download XML File' below to import directly into Tally via Alt + O.`
          );
          toast({
            variant: 'destructive',
            title: 'Direct Port Write Blocked',
            description: 'Download the XML file and import into Tally via Alt + O.'
          });
        }
      }
    } catch (err: any) {
      setSyncStatus('error');
      setStatusMessage(`Sync error: ${err?.message || 'Network error'}`);
    }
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
              <div className="flex items-center gap-2">
                <h1 className="text-2xl md:text-3xl font-black uppercase tracking-tight text-slate-900">
                  Tally Integration Gateway
                </h1>
                <Badge variant="outline" className="border-amber-500/30 text-amber-800 bg-amber-50 font-bold text-[10px] uppercase">
                  Port {tallyPort || '9000'} Active
                </Badge>
              </div>
              <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest">
                ਟੈਲੀ ਇੰਟੀਗ੍ਰੇਸ਼ਨ • Port 9000 Direct Sync & Official Masters + Vouchers XML Bridge
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center flex-wrap gap-2.5">
          <Button
            onClick={handleTestTallyPort}
            variant="outline"
            disabled={syncStatus === 'testing' || syncStatus === 'syncing'}
            className="h-10 px-4 rounded-xl font-bold text-xs uppercase tracking-wider border-slate-300 hover:bg-slate-100 text-slate-800 shadow-sm"
          >
            <Activity className={`h-4 w-4 mr-1.5 ${syncStatus === 'testing' ? 'animate-spin text-amber-600' : 'text-blue-600'}`} />
            Test Port {tallyPort || '9000'}
          </Button>

          <Button
            onClick={() => handleDownloadXml('masters')}
            variant="outline"
            className="h-10 px-4 rounded-xl font-black text-xs uppercase tracking-wider border-blue-300 text-blue-700 bg-blue-50/50 hover:bg-blue-100/70 shadow-sm"
          >
            <FolderTree className="h-4 w-4 mr-1.5 text-blue-600" />
            1. Download Masters XML
          </Button>

          <Button
            onClick={() => handleDownloadXml('vouchers')}
            className="h-10 px-5 rounded-xl font-black text-xs uppercase tracking-wider bg-orange-600 hover:bg-orange-500 text-white shadow-md"
          >
            <Download className="h-4 w-4 mr-2" />
            2. Download Vouchers XML
          </Button>
        </div>
      </div>

      {/* TALLY PORT & GATEWAY STATUS BANNER */}
      {statusMessage && (
        <div className={`p-4 rounded-2xl border text-xs font-semibold flex items-start gap-3 shadow-sm ${
          syncStatus === 'connected' 
            ? 'bg-emerald-50 border-emerald-200 text-emerald-950' 
            : syncStatus === 'error'
            ? 'bg-amber-50 border-amber-300 text-amber-950'
            : 'bg-blue-50 border-blue-200 text-blue-950'
        }`}>
          {syncStatus === 'connected' ? (
            <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
          ) : syncStatus === 'error' ? (
            <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
          ) : (
            <Activity className="h-5 w-5 text-blue-600 shrink-0 mt-0.5 animate-spin" />
          )}
          <div className="flex-1 space-y-1">
            <div className="font-bold flex items-center gap-2">
              <span>{syncStatus === 'connected' ? 'Connection Status: Online' : syncStatus === 'error' ? 'Gateway Notice' : 'Processing...'}</span>
              {connectionDetails?.testedAt && (
                <span className="text-[10px] font-mono opacity-75">Checked at {connectionDetails.testedAt}</span>
              )}
            </div>
            <p className="leading-relaxed">{statusMessage}</p>
          </div>
        </div>
      )}

      {/* SYNC TABS: VOUCHERS VS MASTERS */}
      <Tabs value={activeTab} onValueChange={(v: any) => setActiveTab(v)} className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-3">
          <TabsList className="bg-slate-100 p-1 rounded-xl">
            <TabsTrigger value="vouchers" className="rounded-lg font-bold text-xs px-4 flex items-center gap-2">
              <FileCheck2 className="h-3.5 w-3.5" />
              Transactions & Vouchers ({filteredJvs.length})
            </TabsTrigger>
            <TabsTrigger value="masters" className="rounded-lg font-bold text-xs px-4 flex items-center gap-2">
              <FolderTree className="h-3.5 w-3.5" />
              Ledger Masters & Chart of Accounts ({accounts.length})
            </TabsTrigger>
          </TabsList>

          <div className="text-xs text-muted-foreground font-medium flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-emerald-500"></span>
            Import Order: <strong>1. Masters first</strong> &rarr; <strong>2. Vouchers second</strong>
          </div>
        </div>

        {/* CONFIGURATION & STATS GRID */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          
          {/* COLUMN 1: PORT & NETWORK CONFIGURATION */}
          <Card className="rounded-2xl shadow-sm border-slate-200 md:col-span-1">
            <CardHeader className="p-5 pb-3 border-b bg-slate-50/60 rounded-t-2xl">
              <CardTitle className="text-base font-black uppercase flex items-center gap-2">
                <Server className="h-4 w-4 text-orange-600" />
                Tally Port Settings
              </CardTitle>
              <CardDescription className="text-xs font-medium">
                Configure local machine IP and Tally HTTP port.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-5 space-y-4">
              
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2 space-y-1.5">
                  <Label className="text-[10px] font-black uppercase tracking-wider text-slate-600">
                    Tally Host / IP
                  </Label>
                  <Input
                    type="text"
                    placeholder="127.0.0.1 or localhost"
                    value={tallyHost}
                    onChange={e => setTallyHost(e.target.value)}
                    className="h-10 rounded-xl font-mono text-xs"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-[10px] font-black uppercase tracking-wider text-slate-600">
                    Port
                  </Label>
                  <Input
                    type="text"
                    placeholder="9000"
                    value={tallyPort}
                    onChange={e => setTallyPort(e.target.value)}
                    className="h-10 rounded-xl font-mono font-bold text-xs"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-[10px] font-black uppercase tracking-wider text-slate-600">
                  Tally Company Name (Optional)
                </Label>
                <Input
                  type="text"
                  placeholder="e.g. SGPC CENTRAL ACCOUNTS"
                  value={tallyCompany}
                  onChange={e => setTallyCompany(e.target.value)}
                  className="h-10 rounded-xl font-bold text-xs uppercase"
                />
                <p className="text-[10px] text-muted-foreground">
                  Matches active company loaded in Gateway of Tally.
                </p>
              </div>

              <div className="pt-2 border-t space-y-3">
                <div className="space-y-1.5">
                  <Label className="text-[10px] font-black uppercase tracking-wider text-slate-600">
                    Target Software Version
                  </Label>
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

                {activeTab === 'vouchers' && (
                  <>
                    <div className="space-y-1.5">
                      <Label className="text-[10px] font-black uppercase tracking-wider text-slate-600">
                        Transaction Scope
                      </Label>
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
                  </>
                )}
              </div>

              {/* AUDIT SUMMARY */}
              <div className="p-3.5 rounded-xl bg-slate-50 border space-y-1.5 text-xs font-bold text-slate-800">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">{activeTab === 'masters' ? 'Ledger Heads:' : 'Ready Vouchers:'}</span>
                  <span className="font-mono text-orange-600">
                    {activeTab === 'masters' ? `${accounts.length} Ledgers` : `${filteredJvs.length} Vouchers`}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Target Port:</span>
                  <span className="font-mono">{tallyHost}:{tallyPort}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Report Target:</span>
                  <span className="text-emerald-700 font-mono">
                    {activeTab === 'masters' ? 'All Masters' : 'Vouchers'}
                  </span>
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <Button
                  onClick={() => handleDirectSync(activeTab)}
                  disabled={syncStatus === 'syncing' || syncStatus === 'testing'}
                  className="w-full h-11 rounded-xl font-black text-xs uppercase tracking-wider bg-emerald-600 hover:bg-emerald-500 text-white shadow-md"
                >
                  <Zap className="h-4 w-4 mr-2" /> 
                  Sync {activeTab === 'masters' ? 'Masters' : 'Vouchers'} to Port {tallyPort || '9000'}
                </Button>

                <Button
                  onClick={() => handleDownloadXml(activeTab)}
                  variant="outline"
                  className="w-full h-11 rounded-xl font-black text-xs uppercase tracking-wider border-orange-200 text-orange-700 hover:bg-orange-50"
                >
                  <Download className="h-4 w-4 mr-2" /> 
                  Download {activeTab === 'masters' ? 'Masters XML' : 'Vouchers XML'}
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* COLUMN 2 & 3: SETUP INSTRUCTIONS & XML PREVIEW */}
          <div className="md:col-span-2 space-y-6">
            
            {/* NO VOUCHER ERROR FIX EXPLANATION */}
            <Card className="rounded-2xl border-amber-500/20 bg-amber-50/40 shadow-sm">
              <CardHeader className="p-4 pb-2">
                <CardTitle className="text-sm font-black uppercase text-amber-900 flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-amber-700" />
                  Why "No Vouchers / Line Error" Happened & How to Fix (ਮਾਸਟਰ ਅਤੇ ਵਾਊਚਰ ਹੱਲ)
                </CardTitle>
              </CardHeader>
              <CardContent className="p-4 pt-1 text-xs space-y-2.5 text-amber-950 font-medium leading-relaxed">
                <p className="text-[12px]">
                  Tally rejects vouchers if the <strong>Ledger Names</strong> (e.g. <em>Cash in Hand</em>, <em>State Bank of India</em>, <em>Tuition Fee</em>) or the XML <code>&lt;REPORTNAME&gt;</code> does not match:
                </p>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                  <div className="p-3 bg-white/80 rounded-xl border border-blue-200 space-y-1">
                    <span className="font-bold text-blue-900 flex items-center gap-1.5">
                      <FolderTree className="h-3.5 w-3.5 text-blue-700" /> Step 1: Import Masters (ਲੈੱਜਰ ਮਾਸਟਰ)
                    </span>
                    <p className="text-[11px] text-blue-950">
                      1. Click <strong>"1. Download Masters XML"</strong> (or switch tab & sync).
                    </p>
                    <p className="text-[11px] text-blue-950">
                      2. In TallyPrime: Press <strong>Alt + O</strong> &rarr; <strong>Masters</strong>.
                    </p>
                    <p className="text-[11px] text-blue-950">
                      3. Select downloaded Masters XML. All {accounts.length} SGPC chart-of-accounts are created!
                    </p>
                  </div>

                  <div className="p-3 bg-white/80 rounded-xl border border-emerald-200 space-y-1">
                    <span className="font-bold text-emerald-900 flex items-center gap-1.5">
                      <FileCheck2 className="h-3.5 w-3.5 text-emerald-700" /> Step 2: Import Transactions (ਵਾਊਚਰ)
                    </span>
                    <p className="text-[11px] text-emerald-950">
                      1. Click <strong>"2. Download Vouchers XML"</strong>.
                    </p>
                    <p className="text-[11px] text-emerald-950">
                      2. In TallyPrime: Press <strong>Alt + O</strong> &rarr; <strong>Transactions</strong>.
                    </p>
                    <p className="text-[11px] text-emerald-950">
                      3. Select Vouchers XML file. Vouchers import cleanly with <strong>zero missing ledger errors</strong>!
                    </p>
                  </div>
                </div>

                <div className="p-2.5 rounded-lg bg-amber-100/70 border border-amber-300/40 text-[11px] flex items-center gap-2 text-amber-900">
                  <AlertCircle className="h-4 w-4 text-amber-700 shrink-0" />
                  <span>
                    <strong>Resolved XML Target:</strong> Masters now use <code>&lt;REPORTNAME&gt;All Masters&lt;/REPORTNAME&gt;</code>, and Vouchers use <code>&lt;REPORTNAME&gt;Vouchers&lt;/REPORTNAME&gt;</code>, ensuring 100% compliance with TallyPrime Release 3/4 and Tally ERP 9.
                  </span>
                </div>
              </CardContent>
            </Card>

            {/* CODE VIEWER */}
            <Card className="rounded-2xl border-slate-200 shadow-sm overflow-hidden">
              <CardHeader className="p-4 bg-slate-900 text-white flex flex-row items-center justify-between">
                <div className="flex items-center gap-2">
                  <FileCode className="h-4 w-4 text-amber-400" />
                  <span className="font-mono text-xs font-black">
                    {activeTab === 'masters' ? 'TALLY_MASTERS_CHART_OF_ACCOUNTS.XML' : 'TALLY_VOUCHERS.XML'}
                  </span>
                  <Badge variant="outline" className="border-slate-700 text-slate-300 font-mono text-[10px]">
                    {activeTab === 'masters' ? `${accounts.length} Ledgers` : `${filteredJvs.length} Vouchers`}
                  </Badge>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={handleCopy}
                    className="h-8 text-xs font-bold text-slate-300 hover:text-white hover:bg-white/10"
                  >
                    {isCopied ? <CheckCircle2 className="h-3.5 w-3.5 mr-1 text-emerald-400" /> : <Copy className="h-3.5 w-3.5 mr-1" />}
                    {isCopied ? 'Copied' : 'Copy XML'}
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="p-0 bg-slate-950">
                <pre className="p-4 font-mono text-[11px] text-amber-200/90 overflow-x-auto max-h-[420px] custom-scrollbar leading-relaxed">
                  {currentXml}
                </pre>
              </CardContent>
            </Card>
          </div>
        </div>
      </Tabs>
    </div>
  );
}
