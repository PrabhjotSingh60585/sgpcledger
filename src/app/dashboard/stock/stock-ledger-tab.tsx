
'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format } from 'date-fns';
import { safeFormat } from '@/lib/date-utils';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Button } from '@/components/ui/button';
import Image from 'next/image';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { Download } from 'lucide-react';
import jsPDF from 'jspdf';
import { generateSecurePdf } from '@/lib/secure-export';
import { firestore } from '@/firebase/firebase';
import 'jspdf-autotable';
import '@/lib/pdf/autotable-compat';
import { useToast } from '@/hooks/use-toast';


export default function StockLedgerTab() {
  const { stockLedgerEntries, stockItems, stockCategories,
  currentUser,
  currentUserProfile,
  isLoading,
} = useData();
  const [categoryFilter, setCategoryFilter] = React.useState('all');
  const { toast } = useToast();

  const getItemName = (itemId: string) => {
    return stockItems.find(i => i.id === itemId)?.name || 'N/A';
  };

  const filteredLedger = React.useMemo(() => {
    if(!stockLedgerEntries) return [];

    let filtered = [...stockLedgerEntries];

    if (categoryFilter !== 'all') {
        const itemIdsInCategory = stockItems
            .filter(item => item.categoryId === categoryFilter)
            .map(item => item.id);
        
        filtered = filtered.filter(entry => itemIdsInCategory.includes(entry.itemId));
    }
    
    return filtered.sort((a,b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [stockLedgerEntries, stockItems, categoryFilter]);


  const handleDownloadPdf = async () => {
    if (filteredLedger.length === 0) {
      toast({
        variant: 'destructive',
        title: 'No Data',
        description: 'There are no ledger entries to export for the selected category.',
      });
      return;
    }

    const doc = new jsPDF();
    const categoryName = categoryFilter === 'all' ? 'All Categories' : stockCategories.find(c => c.id === categoryFilter)?.name;

    doc.setFontSize(16);
    doc.text('Stock Ledger Report', 14, 22);
    doc.setFontSize(10);
    doc.text(`Category: ${categoryName}`, 14, 30);
    doc.text(`Generated on: ${format(new Date(), 'PPP p')}`, 14, 36);

    const head = [['Sr. No.', 'Date', 'Item', 'Remarks', 'Received', 'Issued', 'Balance']];
    const body = filteredLedger.map(entry => [
      entry.srNo,
      format(new Date(entry.date), 'dd-MM-yyyy'),
      getItemName(entry.itemId),
      entry.remarks,
      entry.type === 'in' ? entry.quantity : '-',
      entry.type === 'out' ? entry.quantity : '-',
      entry.balance
    ]);

    (doc as any).autoTable({
      head,
      body,
      startY: 45,
      theme: 'grid'
    });

    await generateSecurePdf(firestore, doc, 'Document Export', currentUser?.uid || 'Unknown', currentUserProfile?.branchId || 'Unknown', { approvalStatus: 'Draft' });
    doc.save(`stock-ledger-${categoryName?.replace(/ /g, '_')}-${format(new Date(), 'yyyyMMdd')}.pdf`);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Stock Ledger</CardTitle>
        <CardDescription>A complete history of all stock transactions.</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex items-end gap-4 mb-4">
            <div className="grid gap-1.5 w-full max-w-sm">
                <Label htmlFor="category-filter">Filter by Category</Label>
                <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                    <SelectTrigger id="category-filter">
                        <SelectValue placeholder="Select a category" />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="all">All Categories</SelectItem>
                        {stockCategories.map(cat => (
                            <SelectItem key={cat.id} value={cat.id}>{cat.name}</SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            </div>
            <Button onClick={handleDownloadPdf} variant="outline" disabled={filteredLedger.length === 0}>
                <Download className="mr-2 h-4 w-4" />
                Download PDF
            </Button>
        </div>

        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Sr. No.</TableHead>
              <TableHead>Date</TableHead>
              <TableHead>Item</TableHead>
              <TableHead>Remarks</TableHead>
              <TableHead className="text-right">Received</TableHead>
              <TableHead className="text-right">Issued</TableHead>
              <TableHead className="text-right">Balance</TableHead>
              <TableHead>Proofs</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
             {isLoading ? <TableRow><TableCell colSpan={8} className="h-24 text-center">Loading...</TableCell></TableRow> 
             : filteredLedger.map(entry => (
              <TableRow key={entry.id}>
                <TableCell>{entry.srNo}</TableCell>
                <TableCell>{safeFormat(entry.date, 'dd-MM-yyyy')}</TableCell>
                <TableCell>{getItemName(entry.itemId)}</TableCell>
                <TableCell>
                  <div>{entry.remarks}</div>
                  {entry.sourceRef && (
                    <Badge variant="outline" className="mt-1 text-[10px] font-mono">
                      Tx: {entry.sourceType || 'linked'} · {entry.sourceRef}
                    </Badge>
                  )}
                </TableCell>
                <TableCell className="text-right text-green-600">{entry.type === 'in' ? entry.quantity : '-'}</TableCell>
                <TableCell className="text-right text-red-600">{entry.type === 'out' ? entry.quantity : '-'}</TableCell>
                <TableCell className="text-right font-semibold">{entry.balance}</TableCell>
                <TableCell>
                  {entry.proofs && entry.proofs.length > 0 ? (
                    <Popover>
                      <PopoverTrigger asChild>
                        <Button variant="outline" size="sm">{entry.proofs.length} proof(s)</Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-80">
                        <div className="grid gap-4">
                          <div className="space-y-2"><h4 className="font-medium leading-none">Attached Proofs</h4></div>
                          <div className="grid grid-cols-3 gap-2">
                            {entry.proofs.map((proof, index) => (
                              <div key={index} className="relative">
                                <a href={proof.dataUrl} target="_blank" rel="noopener noreferrer">
                                  <Image src={proof.dataUrl} alt={`Proof ${index + 1}`} width={80} height={80} className="rounded-md object-cover w-full aspect-square" />
                                </a>
                              </div>
                            ))}
                          </div>
                        </div>
                      </PopoverContent>
                    </Popover>
                  ) : (
                    <Badge variant="secondary">No proofs</Badge>
                  )}
                </TableCell>
              </TableRow>
            ))}
            {!isLoading && filteredLedger.length === 0 && (
                <TableRow>
                    <TableCell colSpan={8} className="h-24 text-center">No ledger entries found for this category.</TableCell>
                </TableRow>
            )}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
