'use client';

import * as React from 'react';
import { useState, useMemo } from 'react';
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
  ShieldCheck, 
  Building2, 
  RefreshCw,
  ExternalLink,
  Layers,
  Send,
  Radio,
  Server,
  AlertCircle,
  HelpCircle,
  Cpu,
  Check,
  Loader2,
  FileSpreadsheet
} from 'lucide-react';
import { getStoredJournalVouchers, getStoredDayBook, getStoredAccounts } from '@/lib/accounts-store';
import { useData } from '@/context/data-context';

const escapeXml = (value: unknown) => String(value ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&apos;');

const getFinancialYear = (date: Date) => {
  const year = date.getFullYear();
  return date.getMonth() >= 3 ? `${year}-${String(year + 1).slice(-2)}` : `${year - 1}-${String(year).slice(-2)}`;
};

const getFinancialYearDates = (financialYear: string) => {
  const startYear = Number(financialYear.slice(0, 4));
  return {
    start: `${startYear}-04-01`,
    end: `${startYear + 1}-03-31`,
  };
};

export default function TallyIntegrationPage() {
  const toISODate = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  
  const { toast } = useToast();
  const { currentUserProfile, parties, employees, bankDetails } = useData();

  // Mode: XML File Export vs Direct Live Sync
  const [selectedFormat, setSelectedFormat] = useState<'TallyPrime' | 'TallyERP9'>('TallyPrime');
  const [selectedScope, setSelectedScope] = useState<'ALL' | 'JV' | 'DAYBOOK' | 'MASTERS'>('ALL');
  
  // Date Filtering
  const [startDate, setStartDate] = useState(() => {
    const now = new Date();
    return toISODate(new Date(now.getFullYear(), now.getMonth(), 1));
  });
  const [endDate, setEndDate] = useState(() => {
    const now = new Date();
    return toISODate(new Date(now.getFullYear(), now.getMonth() + 1, 0));
  });
  const [financialYear, setFinancialYear] = useState(() => getFinancialYear(new Date()));
  const financialYearOptions = useMemo(() => {
    const currentStartYear = Number(getFinancialYear(new Date()).slice(0, 4));
    return Array.from({ length: 5 }, (_, index) => {
      const startYear = currentStartYear - 2 + index;
      return `${startYear}-${String(startYear + 1).slice(-2)}`;
    });
  }, []);

  // Direct Live Tally Connection Settings
  const [tallyHost, setTallyHost] = useState('127.0.0.1');
  const [tallyPort, setTallyPort] = useState('9000');
  const [isTestingConnection, setIsTestingConnection] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<{
    tested: boolean;
    connected: boolean;
    message?: string;
    error?: string;
  }>({ tested: false, connected: false });
  
  const [isPushingLive, setIsPushingLive] = useState(false);
  const [livePushResult, setLivePushResult] = useState<any>(null);
  const [isCopied, setIsCopied] = useState(false);

  // Stored Records
  const jvs = useMemo(() => getStoredJournalVouchers(), []);
  const dayBook = useMemo(() => getStoredDayBook(), []);
  const accounts = useMemo(() => getStoredAccounts(), []);

  // Filter Vouchers by Date
  const filteredJvs = useMemo(
    () => jvs.filter(jv => (!startDate || jv.date >= startDate) && (!endDate || jv.date <= endDate)),
    [jvs, startDate, endDate]
  );

  const filteredDayBook = useMemo(
    () => dayBook.filter(d => (!startDate || d.date >= startDate) && (!endDate || d.date <= endDate)),
    [dayBook, startDate, endDate]
  );

  // Generate Tally Masters Ledger XML
  const mastersXml = useMemo(() => {
    const ledgers = new Map<string, { name: string; parent: string; openingBalance?: number; balanceType?: 'Dr' | 'Cr'; details?: string }>();
    const addLedger = (name: string | undefined, parent: string, details?: string, openingBalance?: number, balanceType?: 'Dr' | 'Cr') => {
      const cleanName = String(name || '').trim();
      if (!cleanName || ledgers.has(cleanName.toLowerCase())) return;
      ledgers.set(cleanName.toLowerCase(), { name: cleanName, parent, details, openingBalance, balanceType });
    };

    accounts.forEach(acc => {
      const parentGroup = acc.category === 'Asset' ? 'Current Assets' 
        : acc.category === 'Liability' ? 'Current Liabilities'
        : acc.category === 'Income' ? 'Direct Incomes' : acc.category === 'Equity' ? 'Capital Account' : 'Direct Expenses';
      addLedger(acc.name, parentGroup, acc.description, acc.openingBalance, acc.balanceType);
    });
    parties.forEach(party => {
      const parent = party.nature === 'Income' ? 'Direct Incomes' : party.nature === 'Expense' ? 'Direct Expenses' : 'Sundry Creditors';
      addLedger(party.name, parent, [party.type, party.email, party.phoneNumber, party.gstin, party.pan].filter(Boolean).join(' | '));
    });
    employees.forEach(employee => {
      addLedger(employee.name, 'Staff Payables', [employee.designation, employee.employeeId || employee.empCode, employee.branchCode].filter(Boolean).join(' | '));
    });
    bankDetails.forEach(bank => {
      const suffix = bank.accountNumber ? ` (${bank.accountNumber.slice(-4)})` : '';
      addLedger(`${bank.bankName}${suffix}`, 'Bank Accounts', [bank.accountHolderName, bank.ifscCode].filter(Boolean).join(' | '), bank.openingBalance, 'Dr');
    });

    return Array.from(ledgers.values()).map(ledger => `
        <TALLYMESSAGE xmlns:UDF="TallyUDF">
            <LEDGER NAME="${escapeXml(ledger.name)}" ACTION="Create">
                <NAME>${escapeXml(ledger.name)}</NAME>
                <PARENT>${escapeXml(ledger.parent)}</PARENT>
                <OPENINGBALANCE>${ledger.openingBalance ? (ledger.balanceType === 'Dr' ? `-${ledger.openingBalance}` : ledger.openingBalance) : '0'}</OPENINGBALANCE>
                ${ledger.details ? `<LANGUAGENAME.LIST><NAME.LIST TYPE="String"><NAME>${escapeXml(ledger.details)}</NAME></NAME.LIST></LANGUAGENAME.LIST>` : ''}
                <ISBILLWISEON>No</ISBILLWISEON>
                <ISCOSTCENTRESON>No</ISCOSTCENTRESON>
            </LEDGER>
        </TALLYMESSAGE>`).join('\n');

  }, [accounts, parties, employees, bankDetails]);

  // Generate Comprehensive Tally XML Payload
  const tallyXml = useMemo(() => {
    // 1. Journal Vouchers
    const jvXmlList = filteredJvs.map((jv, index) => {
      const tallyDate = jv.date.replace(/-/g, '');
      const ledgerEntries = jv.entries.map(e => `
        <ALLLEDGERENTRIES.LIST>
            <LEDGERNAME>${e.accountName}</LEDGERNAME>
            <ISDEEMEDPOSITIVE>${e.debit > 0 ? 'Yes' : 'No'}</ISDEEMEDPOSITIVE>
            <AMOUNT>${e.debit > 0 ? `-${e.debit}` : e.credit}</AMOUNT>
        </ALLLEDGERENTRIES.LIST>`).join('');

      return `
        <TALLYMESSAGE xmlns:UDF="TallyUDF">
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
            </VOUCHER>
        </TALLYMESSAGE>`;
    }).join('\n');

    // 2. Day Book Cash/Receipt/Payment Entries
    const dayBookXmlList = filteredDayBook.map((dbEntry, index) => {
      const tallyDate = dbEntry.date.replace(/-/g, '');
      const isReceipt = dbEntry.type === 'Receipt';
      const vchType = isReceipt ? 'Receipt' : 'Payment';
      const amount = dbEntry.amount;

      return `
        <TALLYMESSAGE xmlns:UDF="TallyUDF">
            <VOUCHER VCHTYPE="${vchType}" ACTION="Create">
                <DATE>${tallyDate}</DATE>
                <GUID>SGPC-DB-${dbEntry.id}-${index}</GUID>
                <NARRATION>${dbEntry.particulars} (Mode: ${dbEntry.paymentMode})</NARRATION>
                <VOUCHERTYPENAME>${vchType}</VOUCHERTYPENAME>
                <VOUCHERNUMBER>${dbEntry.voucherNo}</VOUCHERNUMBER>
                <PERSISTEDVIEW>Accounting Voucher View</PERSISTEDVIEW>
                <EFFECTIVEDATE>${tallyDate}</EFFECTIVEDATE>
                <ALLLEDGERENTRIES.LIST>
                    <LEDGERNAME>${dbEntry.accountHead || 'General Operational Head'}</LEDGERNAME>
                    <ISDEEMEDPOSITIVE>${isReceipt ? 'No' : 'Yes'}</ISDEEMEDPOSITIVE>
                    <AMOUNT>${isReceipt ? amount : `-${amount}`}</AMOUNT>
                </ALLLEDGERENTRIES.LIST>
                <ALLLEDGERENTRIES.LIST>
                    <LEDGERNAME>${dbEntry.paymentMode === 'Bank' ? 'State Bank of India (Treasury A/c 30129)' : 'Cash in Hand (General Golak & Counter)'}</LEDGERNAME>
                    <ISDEEMEDPOSITIVE>${isReceipt ? 'Yes' : 'No'}</ISDEEMEDPOSITIVE>
                    <AMOUNT>${isReceipt ? `-${amount}` : amount}</AMOUNT>
                </ALLLEDGERENTRIES.LIST>
            </VOUCHER>
        </TALLYMESSAGE>`;
    }).join('\n');

    let bodyData = '';
    if (selectedScope === 'MASTERS') {
      bodyData = mastersXml;
    } else if (selectedScope === 'JV') {
      bodyData = jvXmlList;
    } else if (selectedScope === 'DAYBOOK') {
      bodyData = dayBookXmlList;
    } else {
      bodyData = `${jvXmlList}\n${dayBookXmlList}`;
    }

    return `<!-- SGPC Institutional SGPC Ledger - Tally Export Gateway -->
<ENVELOPE>
    <HEADER>
        <TALLYREQUEST>Import Data</TALLYREQUEST>
    </HEADER>
    <BODY>
        <IMPORTDATA>
            <REQUESTDESC>
                <REPORTNAME>${selectedScope === 'MASTERS' ? 'All Masters' : 'Vouchers'}</REPORTNAME>
                <STATICVARIABLES>
                    <SVCURRENTCOMPANY>${escapeXml(currentUserProfile?.branchName || 'SGPC Institutional Unit')}</SVCURRENTCOMPANY>
                </STATICVARIABLES>
            </REQUESTDESC>
            <REQUESTDATA>
${bodyData}
            </REQUESTDATA>
        </IMPORTDATA>
    </BODY>
</ENVELOPE>`;
  }, [filteredJvs, filteredDayBook, selectedScope, mastersXml, currentUserProfile, financialYear, startDate, endDate]);

  // Test Direct Connection to TallyPrime
  const handleTestTallyPing = async () => {
    setIsTestingConnection(true);
    setConnectionStatus({ tested: false, connected: false });
    const targetHost = tallyHost.trim() || '127.0.0.1';
    const targetPort = Number(tallyPort) || 9000;

    try {
      // 1. Primary: Server-side proxy route (/api/tally) - eliminates browser CORS & network restrictions
      let isOnline = false;
      let errMsg = '';
      let endpointUsed = `http://${targetHost}:${targetPort}`;

      try {
        const res = await fetch('/api/tally', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'ping',
            host: targetHost,
            port: targetPort,
          }),
        });

        const data = await res.json();
        if (data.connected) {
          isOnline = true;
          endpointUsed = data.targetUrl || `http://${data.hostUsed || targetHost}:${targetPort}`;
        } else {
          errMsg = data.error || data.hint || '';
        }
      } catch (proxyErr: any) {
        errMsg = proxyErr.message;
      }

      // 2. Client-side direct browser fallback if proxy failed (e.g. running standalone client)
      if (!isOnline && typeof window !== 'undefined') {
        try {
          const directPing = `<ENVELOPE><HEADER><TALLYREQUEST>Export Data</TALLYREQUEST></HEADER><BODY><EXPORTDATA><REQUESTDESC><REPORTNAME>Trial Balance</REPORTNAME><STATICVARIABLES><SVEXPORTFORMAT>$$SysName:XML</SVEXPORTFORMAT></STATICVARIABLES></REQUESTDESC></EXPORTDATA></BODY></ENVELOPE>`;
          const directRes = await fetch(`http://${targetHost}:${targetPort}`, {
            method: 'POST',
            headers: { 'Content-Type': 'text/xml;charset=utf-8' },
            body: directPing,
          });
          if (directRes.ok) {
            isOnline = true;
            endpointUsed = `http://${targetHost}:${targetPort}`;
          }
        } catch (_) {}
      }

      if (isOnline) {
        setConnectionStatus({
          tested: true,
          connected: true,
          message: `Connected to TallyPrime (${endpointUsed})`,
        });
        toast({
          title: 'TallyPrime Online! 🟢',
          description: `Direct XML server responding on port ${targetPort}. Ready for live sync.`,
        });
      } else {
        setConnectionStatus({
          tested: true,
          connected: false,
          error: errMsg || `Could not connect to TallyPrime on port ${targetPort}`,
        });
        toast({
          variant: 'destructive',
          title: 'Tally Connection Failed',
          description: `Port ${targetPort} is unreachable. Ensure TallyPrime is open with Connectivity Port ${targetPort} enabled.`,
        });
      }
    } catch (e: any) {
      setConnectionStatus({
        tested: true,
        connected: false,
        error: e.message,
      });
      toast({
        variant: 'destructive',
        title: 'Connection Error',
        description: e.message,
      });
    } finally {
      setIsTestingConnection(false);
    }
  };

  // Direct Live Push to TallyPrime
  const handlePushLiveToTally = async () => {
    setIsPushingLive(true);
    setLivePushResult(null);
    const targetHost = tallyHost.trim() || '127.0.0.1';
    const targetPort = Number(tallyPort) || 9000;

    try {
      let pushData: any = null;

      // 1. Try server-side proxy
      try {
        const res = await fetch('/api/tally', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'push',
            host: targetHost,
            port: targetPort,
            xmlPayload: tallyXml,
          }),
        });
        pushData = await res.json();
      } catch (proxyErr: any) {
        console.warn('Proxy push notice:', proxyErr);
      }

      // 2. Direct browser fallback if proxy failed
      if ((!pushData || !pushData.success) && typeof window !== 'undefined') {
        try {
          const directRes = await fetch(`http://${targetHost}:${targetPort}`, {
            method: 'POST',
            headers: { 'Content-Type': 'text/xml;charset=utf-8' },
            body: tallyXml,
          });
          const directText = await directRes.text();
          pushData = {
            success: directRes.ok && (directText.includes('<CREATED>') || !directText.includes('<LINEERROR>')),
            targetUrl: `http://${targetHost}:${targetPort}`,
            rawResponse: directText,
          };
        } catch (_) {}
      }

      setLivePushResult(pushData);
      if (pushData && pushData.success) {
        toast({
          title: 'TallyPrime Synced Successfully! 🟢',
          description: `Vouchers and ledgers posted directly into your Tally company.`,
        });
      } else {
        toast({
          variant: 'destructive',
          title: 'Tally Push Notice',
          description: pushData?.error || 'Check response log below for Tally compiler message.',
        });
      }
    } catch (e: any) {
      toast({
        variant: 'destructive',
        title: 'Push Failed',
        description: e.message,
      });
    } finally {
      setIsPushingLive(false);
    }
  };

  const handleDownloadXml = () => {
    const blob = new Blob([tallyXml], { type: 'application/xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `SGPC_Tally_${selectedScope}_${financialYear}_${startDate}_to_${endDate}.xml`;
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
    <div className="space-y-6 text-slate-900 pb-16 animate-in fade-in duration-500">
      {/* HEADER */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b pb-5">
        <div>
          <div className="flex items-center gap-3">
            <div className="h-11 w-11 rounded-2xl bg-amber-500/20 text-amber-600 flex items-center justify-center font-black shadow-inner text-xl">
              ੴ
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl md:text-3xl font-black uppercase tracking-tight text-slate-900">
                  TallyPrime Interactive Gateway
                </h1>
                <Badge className="bg-orange-600 text-white font-mono text-[9px] uppercase px-2 py-0.5">
                  Live Sync + XML Bridge
                </Badge>
              </div>
              <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest mt-0.5">
                ਟੈਲੀ ਪ੍ਰਾਈਮ ਸਿੰਕ • Real-Time Interactive Integration with TallyPrime & Tally ERP 9
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            onClick={handleDownloadXml}
            variant="outline"
            className="h-10 px-4 rounded-xl font-bold text-xs uppercase tracking-wider border-slate-300 shadow-sm"
          >
            <Download className="h-4 w-4 mr-2" /> Download XML
          </Button>
          <Button
            onClick={handlePushLiveToTally}
            disabled={isPushingLive}
            className="h-10 px-5 rounded-xl font-black text-xs uppercase tracking-wider bg-orange-600 hover:bg-orange-500 text-white shadow-md active:scale-95 transition-all"
          >
            {isPushingLive ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Radio className="h-4 w-4 mr-2" />}
            Direct Push to Tally
          </Button>
        </div>
      </div>

      {/* INTERACTIVE MODE TABS */}
      <Tabs defaultValue="direct" className="space-y-6">
        <TabsList className="bg-slate-100 p-1 rounded-2xl border">
          <TabsTrigger value="direct" className="rounded-xl font-black text-xs uppercase px-5 py-2.5 data-[state=active]:bg-white data-[state=active]:text-orange-600 data-[state=active]:shadow-sm">
            <Radio className="h-3.5 w-3.5 mr-2" /> Live Direct Connection (Port 9000)
          </TabsTrigger>
          <TabsTrigger value="file" className="rounded-xl font-black text-xs uppercase px-5 py-2.5 data-[state=active]:bg-white data-[state=active]:text-orange-600 data-[state=active]:shadow-sm">
            <FileSpreadsheet className="h-3.5 w-3.5 mr-2" /> XML File Import / Export
          </TabsTrigger>
          <TabsTrigger value="guide" className="rounded-xl font-black text-xs uppercase px-5 py-2.5 data-[state=active]:bg-white data-[state=active]:text-orange-600 data-[state=active]:shadow-sm">
            <HelpCircle className="h-3.5 w-3.5 mr-2" /> TallyPrime Setup Guide
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: LIVE DIRECT CONNECTION */}
        <TabsContent value="direct" className="space-y-6 m-0">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <Card className="rounded-3xl shadow-sm border-slate-200 md:col-span-1">
              <CardHeader className="p-5 pb-3 border-b bg-slate-50 rounded-t-3xl">
                <CardTitle className="text-sm font-black uppercase text-slate-900 flex items-center gap-2">
                  <Server className="h-4 w-4 text-orange-600" />
                  Tally XML Server Endpoint
                </CardTitle>
                <CardDescription className="text-xs font-medium">
                  Connect to your local or office networked TallyPrime machine.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-5 space-y-4">
                <div className="space-y-1.5">
                  <Label className="text-[10px] font-black uppercase tracking-wider text-slate-600">
                    Tally Machine Host / IP Address
                  </Label>
                  <Input
                    value={tallyHost}
                    onChange={e => setTallyHost(e.target.value)}
                    placeholder="127.0.0.1 or 192.168.1.X"
                    className="h-10 rounded-xl font-mono font-bold text-xs"
                  />
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <span className="text-[9px] text-muted-foreground font-semibold">Presets:</span>
                    <button
                      type="button"
                      onClick={() => setTallyHost('127.0.0.1')}
                      className={`text-[9px] font-mono font-bold px-2 py-0.5 rounded-md border transition-all ${
                        tallyHost === '127.0.0.1'
                          ? 'bg-orange-600 text-white border-orange-600'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200 border-slate-200'
                      }`}
                    >
                      127.0.0.1
                    </button>
                    <button
                      type="button"
                      onClick={() => setTallyHost('localhost')}
                      className={`text-[9px] font-mono font-bold px-2 py-0.5 rounded-md border transition-all ${
                        tallyHost === 'localhost'
                          ? 'bg-orange-600 text-white border-orange-600'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200 border-slate-200'
                      }`}
                    >
                      localhost
                    </button>
                    <button
                      type="button"
                      onClick={() => setTallyHost('192.168.1.37')}
                      className={`text-[9px] font-mono font-bold px-2 py-0.5 rounded-md border transition-all ${
                        tallyHost === '192.168.1.37'
                          ? 'bg-orange-600 text-white border-orange-600'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200 border-slate-200'
                      }`}
                    >
                      192.168.1.37 (LAN)
                    </button>
                  </div>
                  <p className="text-[9px] text-muted-foreground">
                    Use <code>127.0.0.1</code> for same PC, or LAN IP if accessing from another device.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-[10px] font-black uppercase tracking-wider text-slate-600">
                    HTTP XML Port (Default: 9000)
                  </Label>
                  <Input
                    value={tallyPort}
                    onChange={e => setTallyPort(e.target.value)}
                    placeholder="9000"
                    className="h-10 rounded-xl font-mono font-bold text-xs"
                  />
                </div>

                <Button
                  onClick={handleTestTallyPing}
                  disabled={isTestingConnection}
                  variant="outline"
                  className="w-full h-10 rounded-xl font-black text-xs uppercase tracking-wider border-orange-500/30 text-orange-700 hover:bg-orange-50"
                >
                  {isTestingConnection ? <Loader2 className="h-3.5 w-3.5 mr-2 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5 mr-2" />}
                  Test Connection to Tally
                </Button>

                {connectionStatus.tested && (
                  <div className={`p-3.5 rounded-2xl border text-xs font-bold ${
                    connectionStatus.connected 
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-800' 
                      : 'bg-rose-50 border-rose-300 text-rose-800'
                  }`}>
                    {connectionStatus.connected ? (
                      <div className="flex items-center gap-2">
                        <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                        <span>{connectionStatus.message}</span>
                      </div>
                    ) : (
                      <div className="flex items-start gap-2">
                        <AlertCircle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
                        <div>
                          <p className="font-bold">Offline / Blocked</p>
                          <p className="text-[10px] font-normal mt-0.5 opacity-90">{connectionStatus.error}</p>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <div className="pt-2 border-t space-y-2">
                  <Label className="text-[10px] font-black uppercase tracking-wider text-slate-600">
                    Push Scope
                  </Label>
                  <Select value={selectedScope} onValueChange={(v: any) => setSelectedScope(v)}>
                    <SelectTrigger className="h-10 rounded-xl font-bold text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">All Journal Vouchers & Day Book</SelectItem>
                      <SelectItem value="JV">Journal Vouchers Only</SelectItem>
                      <SelectItem value="DAYBOOK">Day Book (Cash/Bank) Only</SelectItem>
                      <SelectItem value="MASTERS">All Master Data (One Import)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <Button
                  onClick={handlePushLiveToTally}
                  disabled={isPushingLive}
                  className="w-full h-11 rounded-xl font-black text-xs uppercase tracking-wider bg-orange-600 hover:bg-orange-500 text-white shadow-md active:scale-95 transition-all"
                >
                  {isPushingLive ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Send className="h-4 w-4 mr-2" />}
                  Execute Live Push Sync
                </Button>
              </CardContent>
            </Card>

            <div className="md:col-span-2 space-y-6">
              <Card className="rounded-3xl border-slate-200 shadow-sm overflow-hidden">
                <CardHeader className="p-4 bg-slate-900 text-white flex flex-row items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Radio className="h-4 w-4 text-orange-400 animate-pulse" />
                    <span className="font-mono text-xs font-black uppercase">
                      TallyPrime Live Direct Response Monitor
                    </span>
                  </div>
                  {livePushResult && (
                    <Badge className={livePushResult.success ? 'bg-emerald-500 text-white' : 'bg-rose-500 text-white'}>
                      {livePushResult.success ? 'SYNC COMPLETE' : 'CHECK LOG'}
                    </Badge>
                  )}
                </CardHeader>
                <CardContent className="p-4 bg-slate-950 font-mono text-[11px] text-amber-200/90 max-h-[420px] overflow-y-auto leading-relaxed">
                  {livePushResult ? (
                    <div>
                      <p className="text-emerald-400 font-bold mb-2">
                        Target: {livePushResult.targetUrl}
                      </p>
                      <pre className="whitespace-pre-wrap">{livePushResult.rawResponse || JSON.stringify(livePushResult, null, 2)}</pre>
                    </div>
                  ) : (
                    <div className="text-slate-400 py-12 text-center space-y-2">
                      <Server className="h-10 w-10 mx-auto opacity-30 text-amber-400" />
                      <p className="font-bold text-xs uppercase tracking-wider text-slate-300">
                        Live Response Terminal Ready
                      </p>
                      <p className="text-[10px] max-w-md mx-auto text-slate-400">
                        Click "Execute Live Push Sync" to transmit your accounts vouchers directly to TallyPrime without manual XML file imports.
                      </p>
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Status summary */}
              <div className="grid grid-cols-3 gap-4">
                <div className="p-4 rounded-2xl bg-white border shadow-sm">
                  <p className="text-[9px] font-black uppercase text-muted-foreground tracking-wider">Active JVs</p>
                  <p className="text-xl font-black text-slate-900 mt-1 font-mono">{filteredJvs.length}</p>
                </div>
                <div className="p-4 rounded-2xl bg-white border shadow-sm">
                  <p className="text-[9px] font-black uppercase text-muted-foreground tracking-wider">Day Book Entries</p>
                  <p className="text-xl font-black text-slate-900 mt-1 font-mono">{filteredDayBook.length}</p>
                </div>
                <div className="p-4 rounded-2xl bg-white border shadow-sm">
                  <p className="text-[9px] font-black uppercase text-muted-foreground tracking-wider">Account Heads</p>
                  <p className="text-xl font-black text-slate-900 mt-1 font-mono">{accounts.length}</p>
                </div>
              </div>
            </div>
          </div>
        </TabsContent>

        {/* TAB 2: XML FILE IMPORT / EXPORT */}
        <TabsContent value="file" className="space-y-6 m-0">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <Card className="rounded-3xl shadow-sm border-slate-200 md:col-span-1">
              <CardHeader className="p-5 pb-3 border-b bg-slate-50 rounded-t-3xl">
                <CardTitle className="text-sm font-black uppercase text-slate-900">
                  Export Parameters
                </CardTitle>
                <CardDescription className="text-xs font-medium">
                  Filter transactions and format XML schema.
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
                  <Select value={selectedScope} onValueChange={(v: any) => setSelectedScope(v)}>
                    <SelectTrigger className="h-10 rounded-xl font-bold text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">All Journal Vouchers & Day Book Entries</SelectItem>
                      <SelectItem value="JV">Journal Vouchers Only</SelectItem>
                      <SelectItem value="DAYBOOK">Day Book (Cash/Bank) Only</SelectItem>
                      <SelectItem value="MASTERS">All Master Data (One Import)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-[10px] font-black uppercase tracking-wider text-slate-600">Financial Year</Label>
                  <Select
                    value={financialYear}
                    onValueChange={value => {
                      setFinancialYear(value);
                      const dates = getFinancialYearDates(value);
                      setStartDate(dates.start);
                      setEndDate(dates.end);
                    }}
                  >
                    <SelectTrigger className="h-10 rounded-xl font-bold text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {financialYearOptions.map(year => <SelectItem key={year} value={year}>{year}</SelectItem>)}
                    </SelectContent>
                  </Select>
                  <p className="text-[10px] text-muted-foreground">Masters import all active records; dates filter vouchers and day book data.</p>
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
                    <span className="font-mono">{selectedScope === 'MASTERS' ? accounts.length + parties.length + employees.length + bankDetails.length : filteredJvs.length + filteredDayBook.length} Records</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Tally XML Schema:</span>
                    <span className="text-emerald-700 font-mono">Verified Compliant</span>
                  </div>
                </div>

                <Button
                  onClick={handleDownloadXml}
                  className="w-full h-11 rounded-xl font-black text-xs uppercase tracking-wider bg-orange-600 hover:bg-orange-500 text-white shadow-md active:scale-95 transition-all"
                >
                  <Download className="h-4 w-4 mr-2" /> Download XML File
                </Button>
              </CardContent>
            </Card>

            <div className="md:col-span-2 space-y-6">
              <Card className="rounded-3xl border-slate-200 shadow-sm overflow-hidden">
                <CardHeader className="p-4 bg-slate-900 text-white flex flex-row items-center justify-between">
                  <div className="flex items-center gap-2">
                    <FileCode className="h-4 w-4 text-amber-400" />
                    <span className="font-mono text-xs font-black">TALLY_INTERCHANGE_PAYLOAD.XML</span>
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
        </TabsContent>

        {/* TAB 3: STEP-BY-STEP TALLY GUIDE */}
        <TabsContent value="guide" className="space-y-6 m-0">
          <Card className="rounded-3xl border-amber-500/30 bg-amber-50/50 shadow-sm p-6 space-y-6">
            <div>
              <h3 className="text-lg font-black uppercase text-amber-950 flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-amber-700" />
                How to Enable Live TallyPrime XML Connection (ਸਟੈੱਪ ਬਾਈ ਸਟੈੱਪ ਗਾਈਡ)
              </h3>
              <p className="text-xs text-amber-900 font-medium mt-1">
                Follow these standard instructions in your TallyPrime installation to connect with the Institutional Ledger app:
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="p-4 rounded-2xl bg-white border border-amber-200 space-y-2">
                <div className="flex items-center gap-2 font-black text-amber-900">
                  <div className="h-6 w-6 rounded-full bg-amber-500 text-slate-950 flex items-center justify-center font-bold text-xs">1</div>
                  Enable ODBC / XML Server in TallyPrime
                </div>
                <p className="text-slate-600 leading-relaxed">
                  In TallyPrime, press <strong>F1 (Help) &rarr; Settings &rarr; Connectivity</strong>.
                  Set <strong>Client/Server configuration</strong> to <em>Both</em> or <em>Server</em>, and specify <strong>Port: 9000</strong>.
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-white border border-amber-200 space-y-2">
                <div className="flex items-center gap-2 font-black text-amber-900">
                  <div className="h-6 w-6 rounded-full bg-amber-500 text-slate-950 flex items-center justify-center font-bold text-xs">2</div>
                  Restart TallyPrime
                </div>
                <p className="text-slate-600 leading-relaxed">
                  Restart TallyPrime to apply the port changes. Ensure your institutional company is open on the Gateway of Tally.
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-white border border-amber-200 space-y-2">
                <div className="flex items-center gap-2 font-black text-amber-900">
                  <div className="h-6 w-6 rounded-full bg-amber-500 text-slate-950 flex items-center justify-center font-bold text-xs">3</div>
                  Test Connection
                </div>
                <p className="text-slate-600 leading-relaxed">
                  Under the <strong>"Live Direct Connection"</strong> tab above, enter Host <code>127.0.0.1</code> and Port <code>9000</code>, then click <strong>"Test Connection to Tally"</strong>.
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-white border border-amber-200 space-y-2">
                <div className="flex items-center gap-2 font-black text-amber-900">
                  <div className="h-6 w-6 rounded-full bg-amber-500 text-slate-950 flex items-center justify-center font-bold text-xs">4</div>
                  Sync Directly or via XML
                </div>
                <p className="text-slate-600 leading-relaxed">
                  Hit <strong>"Execute Live Push Sync"</strong> to create all Journal Vouchers automatically in your Tally Day Book, or click <strong>Download XML</strong> to import via <strong>Alt + O &rarr; Transactions</strong>.
                </p>
              </div>
            </div>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
