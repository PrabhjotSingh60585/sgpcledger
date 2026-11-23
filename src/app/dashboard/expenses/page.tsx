
'use client';

import * as React from 'react';
import { Button } from '@/components/ui/button';
import { ExpensesTable } from '@/components/expenses/expenses-table';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { AddExpenseDialog } from '@/components/expenses/add-expense-dialog';
import { useData } from '@/context/data-context';
import type { UserProfile, Bill, Expense } from '@/lib/types';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Filter, Download, Trash2, Printer } from 'lucide-react';
import { printBillSanctionLetter } from '@/lib/print-letter-service';
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { format, startOfMonth, endOfMonth, isWithinInterval } from 'date-fns';
import { getSafeUsers } from '@/lib/getSafeUsers';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import Image from 'next/image';
import { useToast } from '@/hooks/use-toast';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import { EditExpenseDialog } from '@/components/expenses/edit-expense-dialog';
import { AttachBillAndDocumentsDialog } from '@/components/expenses/attach-bill-and-documents-dialog';
import { useFirestore } from '@/firebase/provider';
import { generateSecurePdf } from '@/lib/secure-export';

const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'decimal',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

function MyExpensesTab() {
  const { expenses, currentUser, deleteExpense, currentUserRole, getEntityName } = useData();
  const { toast } = useToast();
  const isAdmin = currentUserRole === 'admin';

  const myExpenses = React.useMemo(() => {
    let relevantExpenses = expenses || [];
    if (isAdmin) {
        relevantExpenses = relevantExpenses.filter(e => e.userId !== '8zH7VYp5CzOTFTowKJiwcPf9f023');
    } else {
      if (!currentUser) return [];
      relevantExpenses = relevantExpenses.filter(e => e.userId === currentUser.uid);
    }
    return relevantExpenses.sort((a,b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [expenses, currentUser, isAdmin]);

  const handleDelete = (expense: Expense) => {
    deleteExpense(expense.id, expense.userId);
    toast({ title: 'Expense Deleted', description: 'The expense has been successfully removed.' });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>My Booked Expenses</CardTitle>
        <CardDescription>A list of all expenses you have recorded.</CardDescription>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Date</TableHead>
              <TableHead>Party/Budget</TableHead>
              <TableHead>Description</TableHead>
              <TableHead className="text-right">Amount</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {myExpenses.length > 0 ? (
              myExpenses.map(expense => (
                <TableRow key={expense.id}>
                  <TableCell>{format(new Date(expense.date), 'dd MMM, yyyy')}</TableCell>
                  <TableCell><PartyNameCell partyId={expense.partyId} /></TableCell>
                  <TableCell>{expense.description}</TableCell>
                  <TableCell className="text-right">{currencyFormatter.format(expense.amount)}</TableCell>
                  <TableCell className="flex justify-end gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => printBillSanctionLetter(expense, { partyName: getEntityName(expense.partyId) })}
                      className="h-8 rounded-xl border-emerald-200 bg-emerald-50/70 hover:bg-emerald-100 text-emerald-800 font-bold text-xs gap-1 px-2.5 shadow-sm"
                      title="Print Expense Disbursement Voucher"
                    >
                      <Printer className="h-3.5 w-3.5 text-emerald-600" />
                      <span>Print</span>
                    </Button>
                    <AttachBillAndDocumentsDialog expense={expense} />
                    <EditExpenseDialog expense={expense} />
                    <Button variant="destructive" size="icon" className="h-8 w-8" onClick={() => handleDelete(expense)}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={5} className="h-24 text-center">No expenses found.</TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  )
}

const PartyNameCell = ({ partyId }: { partyId: string }) => {
    const { getEntityName } = useData();
    return <>{getEntityName(partyId)}</>;
};


function ExpensesByPartyTab() {
  const { expenses, currentUser, parties, currentUserRole, getEntityName } = useData();
  
  const today = new Date();
  const [startDate, setStartDate] = React.useState(format(startOfMonth(today), 'yyyy-MM-dd'));
  const [endDate, setEndDate] = React.useState(format(endOfMonth(today), 'yyyy-MM-dd'));

  const isAdmin = currentUserRole === 'admin';

  const filteredExpenses = React.useMemo(() => {
    let userExpenses = expenses || [];

    if (isAdmin) {
         userExpenses = userExpenses.filter(e => e.userId !== '8zH7VYp5CzOTFTowKJiwcPf9f023');
    } else {
      if (currentUser) {
        userExpenses = userExpenses.filter(e => e.userId === currentUser.uid);
      } else {
        userExpenses = [];
      }
    }
    
    return userExpenses.sort((a, b) => {
        const partyNameA = getEntityName(a.partyId);
        const partyNameB = getEntityName(b.partyId);
        return partyNameA.localeCompare(partyNameB);
    });

  }, [expenses, currentUser, isAdmin, getEntityName]);

  const expensesByParty = React.useMemo(() => {
    if (!startDate || !endDate) return [];
    
    const start = new Date(startDate);
    const end = new Date(endDate);
    
    const expensesInDateRange = filteredExpenses.filter(e => 
        isWithinInterval(new Date(e.date), { start, end })
    );
    
    const partyMap: { [partyId: string]: { name: string; type: string; total: number } } = {};
    
    expensesInDateRange.forEach(expense => {
        if (!partyMap[expense.partyId]) {
            partyMap[expense.partyId] = {
                name: getEntityName(expense.partyId),
                type: parties.find(p => p.id === expense.partyId)?.type || 'N/A',
                total: 0
            };
        }
        partyMap[expense.partyId].total += expense.amount;
    });

    return Object.values(partyMap).sort((a,b) => a.name.localeCompare(b.name));

  }, [filteredExpenses, startDate, endDate, getEntityName, parties]);

  return (
    <Card>
      <CardHeader>
          <CardTitle>Expenses by Party</CardTitle>
          <CardDescription>A summary of expenses booked against each party within the selected date range.</CardDescription>
      </CardHeader>
      <CardContent>
           <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 mb-6">
              <div className="grid gap-2">
                  <Label>From Date</Label>
                  <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
              </div>
              <div className="grid gap-2">
                  <Label>To Date</Label>
                  <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
              </div>
           </div>
           <div className="rounded-md border">
              <Table>
                  <TableHeader>
                      <TableRow>
                          <TableHead>Party / Budget Head</TableHead>
                          <TableHead>Type</TableHead>
                          <TableHead className='text-right'>Total Expenses</TableHead>
                      </TableRow>
                  </TableHeader>
                  <TableBody>
                      {expensesByParty.length > 0 ? (
                          expensesByParty.map((partySummary) => (
                              <TableRow key={partySummary.name}>
                                  <TableCell className="font-medium">{partySummary.name}</TableCell>
                                  <TableCell>{partySummary.type}</TableCell>
                                  <TableCell className='text-right'>{currencyFormatter.format(partySummary.total)}</TableCell>
                              </TableRow>
                          ))
                      ) : (
                          <TableRow>
                              <TableCell colSpan={3} className="h-24 text-center">
                                  No expenses found for this period.
                              </TableCell>
                          </TableRow>
                      )}
                  </TableBody>
                   {expensesByParty.length > 0 && (
                      <TableFooter>
                          <TableRow className="font-bold text-base bg-muted/50">
                              <TableCell colSpan={2} className="text-right">Total</TableCell>
                              <TableCell className='text-right'>
                                  {currencyFormatter.format(expensesByParty.reduce((sum, p) => sum + p.total, 0))}
                              </TableCell>
                          </TableRow>
                      </TableFooter>
                   )}
              </Table>
           </div>
      </CardContent>
    </Card>
  )
}

const BillGallery = ({ bills, title }: { bills: Bill[], title: string }) => {
    const { toast } = useToast();
    const { currentUser, currentBranchId, currentUserProfile } = useData();
    const db = useFirestore();

    const handleDownloadPdf = async () => {
        if (bills.length === 0) {
            toast({ variant: 'destructive', title: 'No bills to download' });
            return;
        }

        const doc = new jsPDF();
        doc.text(title, 14, 16);
        doc.setFontSize(10);
        
        for (let i = 0; i < bills.length; i++) {
            if (i > 0) doc.addPage();
            const bill = bills[i];
            doc.text(`Bill ID: ${bill.id} | Status: ${bill.status}`, 14, 22)
            try {
                const img = new window.Image();
                img.src = bill.url;
                await new Promise(resolve => { img.onload = resolve; });

                const pageWidth = doc.internal.pageSize.getWidth() - 28;
                const pageHeight = doc.internal.pageSize.getHeight() - 40;
                const imgWidth = img.width;
                const imgHeight = img.height;

                const ratio = Math.min(pageWidth / imgWidth, pageHeight / imgHeight);

                const newWidth = imgWidth * ratio;
                const newHeight = imgHeight * ratio;
                const x = (doc.internal.pageSize.getWidth() - newWidth) / 2;
                const y = 30;

                doc.addImage(bill.url, bill.fileType.split('/')[1].toUpperCase(), x, y, newWidth, newHeight);
            } catch (e) {
                console.error("Error adding image to PDF", e);
                doc.text(`Could not load image for bill ${bill.id}`, 14, 30);
            }
        }
        
        await generateSecurePdf(
            db,
            doc,
            `Expense Bills Portfolio - ${title}`,
            currentUser?.uid || 'system',
            currentBranchId || 'all',
            {
                creatorName: currentUser?.displayName || currentUserProfile?.displayName || currentUser?.email || 'Authorized Officer',
                creatorEmail: currentUser?.email || '',
                branchName: currentUserProfile?.branchName || 'SGPC Central Accounts',
                institutionName: 'Shiromani Gurdwara Parbandhak Committee',
                approvalStatus: 'Approved'
            }
        );

        const fileName = `${title.toLowerCase().replace(/ /g, '-')}.pdf`;
        doc.save(fileName);
    };

    return (
        <Card>
            <CardHeader className="flex-row items-center justify-between">
                <div>
                    <CardTitle>{title}</CardTitle>
                    <CardDescription>{bills.length} bill(s)</CardDescription>
                </div>
                <Button onClick={handleDownloadPdf} disabled={bills.length === 0}>
                    <Download className="mr-2 h-4 w-4" /> Download PDF
                </Button>
            </CardHeader>
            <CardContent>
                {bills.length > 0 ? (
                    <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
                        {bills.map(bill => (
                            <div key={bill.id} className="relative aspect-square w-full">
                                <Image src={bill.url} alt={`Bill ${bill.id}`} fill objectFit="cover" className="rounded-md" />
                            </div>
                        ))}
                    </div>
                ) : (
                    <div className="text-center py-10 text-muted-foreground">
                        No bills in this category.
                    </div>
                )}
            </CardContent>
        </Card>
    );
};

function BillStatusTab() {
    const { bills } = useData();
    const passedBills = React.useMemo(() => (bills || []).filter(b => b.status === 'Passed'), [bills]);
    const unpassedBills = React.useMemo(() => (bills || []).filter(b => b.status !== 'Passed'), [bills]);
    
    return (
        <Tabs defaultValue="passed" className="space-y-4">
            <TabsList>
                <TabsTrigger value="passed">Passed Bills</TabsTrigger>
                <TabsTrigger value="unpassed">Unpassed Bills</TabsTrigger>
            </TabsList>
            <TabsContent value="passed">
                <BillGallery bills={passedBills} title="Passed Bills" />
            </TabsContent>
            <TabsContent value="unpassed">
                <BillGallery bills={unpassedBills} title="Unpassed Bills" />
            </TabsContent>
        </Tabs>
    )
}

function PendingPaymentsTab() {
    const { expenses, getEntityName, getUserName, currentUser, currentBranchId, currentUserProfile } = useData();
    const db = useFirestore();
    const { toast } = useToast();
    
    const pendingExpenses = React.useMemo(() => {
        if (!currentUser) return [];
        let filtered = expenses.filter(e => e.paymentMode === 'To be Paid' && e.userId === currentUser.uid);
        return filtered.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
    }, [expenses, currentUser]);

    const handleDownload = async () => {
        if (pendingExpenses.length === 0) {
            toast({ variant: 'destructive', title: 'No Data', description: 'There are no pending payments to report.' });
            return;
        }

        const doc = new jsPDF();
        doc.setFontSize(14);
        doc.text("Pending Payments Report", doc.internal.pageSize.getWidth() / 2, 15, { align: 'center' });
        doc.setFontSize(10);
        doc.text(`Generated on: ${format(new Date(), 'PPP p')}`, 14, 22);

        const head = [['Date', 'Created By', 'Expense For', 'Description', 'Amount']];
        const body = pendingExpenses.map(exp => [
            format(new Date(exp.date), 'dd-MM-yyyy'),
            getUserName(exp.userId),
            getEntityName(exp.partyId),
            exp.description,
            currencyFormatter.format(exp.amount)
        ]);

        (doc as any).autoTable({ head, body, startY: 30, theme: 'grid' });

        await generateSecurePdf(
            db,
            doc,
            'Pending Payments Schedule Report',
            currentUser?.uid || 'system',
            currentBranchId || 'all',
            {
                creatorName: currentUser?.displayName || currentUserProfile?.displayName || currentUser?.email || 'Authorized Officer',
                creatorEmail: currentUser?.email || '',
                branchName: currentUserProfile?.branchName || 'SGPC Central Accounts',
                institutionName: 'Shiromani Gurdwara Parbandhak Committee',
                approvalStatus: 'Draft'
            }
        );

        doc.save(`pending-payments-${format(new Date(), 'yyyy-MM-dd')}.pdf`);
    };

    return (
        <Card>
            <CardHeader className="flex-row items-center justify-between">
              <div>
                <CardTitle>Unpaid Expenses</CardTitle>
                <CardDescription>A list of all recorded expenses that are awaiting payment.</CardDescription>
              </div>
              <Button onClick={handleDownload} disabled={pendingExpenses.length === 0}>
                    <Download className="mr-2 h-4 w-4" /> Download PDF
                </Button>
            </CardHeader>
            <CardContent>
                <Table>
                    <TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Created By</TableHead><TableHead>Expense For</TableHead><TableHead>Description</TableHead><TableHead className="text-right">Amount</TableHead></TableRow></TableHeader>
                    <TableBody>
                        {pendingExpenses.length > 0 ? (
                            pendingExpenses.map(exp => (
                                <TableRow key={exp.id}>
                                    <TableCell>{format(new Date(exp.date), 'dd MMM, yyyy')}</TableCell>
                                    <TableCell>{getUserName(exp.userId)}</TableCell>
                                    <TableCell>{getEntityName(exp.partyId)}</TableCell>
                                    <TableCell>{exp.description}</TableCell>
                                    <TableCell className="text-right font-semibold">{currencyFormatter.format(exp.amount)}</TableCell>
                                </TableRow>
                            ))
                        ) : (
                            <TableRow><TableCell colSpan={5} className="h-24 text-center">No pending payments found.</TableCell></TableRow>
                        )}
                    </TableBody>
                </Table>
            </CardContent>
        </Card>
    );
}

export default function ExpensesPage() {
  const { currentUserRole } = useData();
  const isAdmin = currentUserRole === 'admin';

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between">
        <div>
           <h1 className="text-3xl font-bold tracking-tight md:text-4xl">
            {isAdmin ? 'Users Expenses' : 'Bills & Expenses'}
            </h1>
            <p className='text-muted-foreground'>
                {isAdmin ? 'Review all expenses booked by users.' : 'Record expenses, manage bills and track payments.'}
            </p>
        </div>
      </div>
      
      <Tabs defaultValue="book-expense" className="space-y-4">
        <TabsList>
            <TabsTrigger value="book-expense">Book Expense</TabsTrigger>
            <TabsTrigger value="my-expenses">My Expenses</TabsTrigger>
            <TabsTrigger value="by-party">Expenses by Party</TabsTrigger>
            <TabsTrigger value="bill-status">Bill Status</TabsTrigger>
            <TabsTrigger value="pending-payments">Pending Payments</TabsTrigger>
        </TabsList>
        <TabsContent value="book-expense">
            <AddExpenseDialog />
        </TabsContent>
        <TabsContent value="my-expenses">
            <MyExpensesTab />
        </TabsContent>
        <TabsContent value="by-party">
            <ExpensesByPartyTab />
        </TabsContent>
        <TabsContent value="bill-status">
            <BillStatusTab />
        </TabsContent>
        <TabsContent value="pending-payments">
            <PendingPaymentsTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}
