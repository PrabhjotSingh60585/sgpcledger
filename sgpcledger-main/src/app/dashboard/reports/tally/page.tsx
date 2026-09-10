'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Download, Loader2 } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import type { Advance, Expense } from '@/lib/types';
import { format } from 'date-fns';
import { Suspense } from 'react';

export const dynamic = 'force-dynamic';

type TallyTransaction = (Advance | Expense) & { type: 'advance' | 'expense' };

function generateTallyXML(transactions: TallyTransaction[], bankName: string, getEntityName: (partyId: string) => string): string {

    const voucherEntries = transactions.map((tx, index) => {
        const txDate = new Date(tx.date);
        const tallyDate = `${txDate.getFullYear()}${String(txDate.getMonth() + 1).padStart(2, '0')}${String(txDate.getDate()).padStart(2, '0')}`;
        
        let debitLedger: string;
        let creditLedger: string;
        let narration: string;
        const amount = tx.type === 'advance' ? (tx as Advance).approvedAmount || tx.amount : tx.amount;


        if (tx.type === 'advance') {
            // Money Given (Advance): Debit Party, Credit Bank
            debitLedger = getEntityName(tx.partyId);
            creditLedger = bankName;
            narration = `Advance given to ${debitLedger} for ${(tx as any).description || 'advance'}. Ref: ${tx.id}`;
        } else { // expense
            // Expense Booked: Debit Expense Head, Credit Bank
            debitLedger = getEntityName(tx.partyId); // The "party" for an expense is the budget head
            creditLedger = bankName; 
            narration = `Expense booked: ${tx.description} against ${debitLedger}. Ref: ${tx.id}`;
        }

        return `
    <VOUCHER VCHTYPE="Journal" ACTION="Create">
        <DATE>${tallyDate}</DATE>
        <GUID>tally-guid-${tx.id}-${index}</GUID>
        <NARRATION>${narration}</NARRATION>
        <VOUCHERTYPENAME>Journal</VOUCHERTYPENAME>
        <VOUCHERNUMBER>${index + 1}</VOUCHERNUMBER>
        <PARTYLEDGERNAME>${debitLedger}</PARTYLEDGERNAME>
        <PERSISTEDVIEW>Accounting Voucher View</PERSISTEDVIEW>
        <EFFECTIVEDATE>${tallyDate}</EFFECTIVEDATE>
        <ISFORJOBWORKIN>No</ISFORJOBWORKIN>
        <ALLOWCONSUMPTION>No</ALLOWCONSUMPTION>
        <USEFORINTEREST>No</USEFORINTEREST>
        <USEFORGAINLOSS>No</USEFORGAINLOSS>
        <USEFORGODOWNTRANSFER>No</USEFORGODOWNTRANSFER>
        <USEFORCOMPOUND>No</USEFORCOMPOUND>
        <ALLLEDGERENTRIES.LIST>
            <LEDGERNAME>${debitLedger}</LEDGERNAME>
            <ISDEEMEDPOSITIVE>Yes</ISDEEMEDPOSITIVE>
            <AMOUNT>${amount}</AMOUNT>
        </ALLLEDGERENTRIES.LIST>
        <ALLLEDGERENTRIES.LIST>
            <LEDGERNAME>${creditLedger}</LEDGERNAME>
            <ISDEEMEDPOSITIVE>No</ISDEEMEDPOSITIVE>
            <AMOUNT>-${amount}</AMOUNT>
        </ALLLEDGERENTRIES.LIST>
    </VOUCHER>
    `;
    }).join('');

    return `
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
                    ${voucherEntries}
                </TALLYMESSAGE>
            </REQUESTDATA>
        </IMPORTDATA>
    </BODY>
</ENVELOPE>
    `;
}

function TallyExportContent() {
    const { advances, expenses, bankDetails, currentUser, getEntityName } = useData();
    const { toast } = useToast();
    const [selectedBankId, setSelectedBankId] = React.useState<string | null>(null);

    const userBankDetails = React.useMemo(() => {
        if (!currentUser) return [];
        return bankDetails.filter(bd => bd.userId === currentUser.uid);
    }, [bankDetails, currentUser]);

    const handleDownload = () => {
        if (!selectedBankId) {
            toast({ variant: 'destructive', title: 'No Bank Selected', description: 'Please select a bank account to export transactions.' });
            return;
        }

        const selectedBank = userBankDetails.find(bd => bd.id === selectedBankId);
        if (!selectedBank) {
            toast({ variant: 'destructive', title: 'Error', description: 'Selected bank account not found.' });
            return;
        }

        const userAdvances = (advances || []).filter(a => a.userId === currentUser?.uid && a.status === 'Approved' && a.bankAccountId === selectedBankId);
        const userExpenses = (expenses || []).filter(e => e.userId === currentUser?.uid && e.bankAccountId === selectedBankId);
        
        const transactions: TallyTransaction[] = [
            ...userAdvances.map(a => ({ ...a, type: 'advance' as const })),
            ...userExpenses.map(e => ({ ...e, type: 'expense' as const }))
        ].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

        if (transactions.length === 0) {
            toast({ title: 'No Data', description: 'There are no transactions to export for this bank account.' });
            return;
        }

        const xmlData = generateTallyXML(transactions, selectedBank.bankName, getEntityName);

        const blob = new Blob([xmlData], { type: 'application/xml' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `tally-vouchers-${format(new Date(), 'yyyy-MM-dd')}.xml`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    };

    return (
        <div className="space-y-8 text-slate-900">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h1 className="text-3xl font-bold tracking-tight md:text-4xl">
                        Export Tally Vouchers
                    </h1>
                    <p className="text-muted-foreground">
                        Generate a Tally-compatible XML file for your journal vouchers.
                    </p>
                </div>
            </div>

            <Card>
                <CardHeader>
                    <CardTitle>Export Configuration</CardTitle>
                    <CardDescription>Select the bank account for which to export transactions.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="flex items-center gap-4">
                        <label className="text-sm font-medium">Bank Account</label>
                        <Select onValueChange={setSelectedBankId} value={selectedBankId || ''}>
                            <SelectTrigger className="w-full">
                                <SelectValue placeholder="Select a bank account" />
                            </SelectTrigger>
                            <SelectContent>
                                {userBankDetails.map(bank => (
                                    <SelectItem key={bank.id} value={bank.id}>
                                        {bank.bankName} - {bank.accountNumber}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                </CardContent>
                <CardFooter>
                    <Button onClick={handleDownload} disabled={!selectedBankId}>
                        <Download className="mr-2 h-4 w-4" /> Download Tally XML
                    </Button>
                </CardFooter>
            </Card>
        </div>
    );
}

export default function TallyExportPage() {
  return (
    <Suspense fallback={
        <div className="flex h-[60svh] w-full items-center justify-center">
            <div className="flex flex-col items-center gap-4 text-slate-900">
                <Loader2 className="h-10 w-10 animate-spin text-primary opacity-20" />
                <p className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground animate-pulse">Syncing ERP Data...</p>
            </div>
        </div>
    }>
      <TallyExportContent />
    </Suspense>
  )
}
