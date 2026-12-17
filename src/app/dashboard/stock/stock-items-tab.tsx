'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useToast } from '@/hooks/use-toast';
import type { StockItem } from '@/lib/types';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Edit, Trash2, Package } from 'lucide-react';
import { AddStockItemDialog } from './add-stock-item-dialog';
import { EditStockItemDialog } from './edit-stock-item-dialog';
import { StockAdjustmentDialog } from './stock-adjustment-dialog';
import { cn } from '@/lib/utils';

export default function StockItemsTab() {
  const { stockItems, deleteStockItem, isLoading } = useData();
  const { toast } = useToast();

  const handleDelete = async (itemId: string) => {
    try {
      await deleteStockItem(itemId);
      toast({ title: 'Success', description: 'Stock item deleted.' });
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Error', description: (e instanceof Error ? e.message : String(e)) });
    }
  };

  return (
    <Card className="rounded-[2rem] border-none shadow-xl overflow-hidden">
      <CardHeader className="bg-muted/30 border-b py-6 flex flex-row items-center justify-between px-8">
        <div>
            <CardTitle className="text-xl font-black tracking-tight text-slate-900">Central Master List</CardTitle>
            <CardDescription className="font-medium text-sm">Active registry of all items held in the central institutional stock.</CardDescription>
        </div>
        <AddStockItemDialog />
      </CardHeader>
      <CardContent className="p-0">
        <Table>
          <TableHeader className="bg-muted/50 border-none">
            <TableRow className="border-none">
              <TableHead className="pl-8 text-[10px] font-black uppercase tracking-widest py-4">Item Identity</TableHead>
              <TableHead className="text-[10px] font-black uppercase tracking-widest text-center">Unit Type</TableHead>
              <TableHead className="text-right text-[10px] font-black uppercase tracking-widest">Inventory Level</TableHead>
              <TableHead className="text-right text-[10px] font-black uppercase tracking-widest">Re-order Point</TableHead>
              <TableHead className="text-right pr-8 text-[10px] font-black uppercase tracking-widest">Audit Control</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow><TableCell colSpan={5} className="h-64 text-center animate-pulse font-black uppercase text-[10px] tracking-[0.2em] text-muted-foreground italic">Syncing Central Catalog...</TableCell></TableRow>
            ) : (stockItems || []).map(item => {
              const isLow = item.quantity <= item.reorderLevel;
              return (
              <TableRow key={item.id} className="border-muted/50 hover:bg-primary/5 transition-colors">
                <TableCell className="pl-8 py-6">
                    <div className="flex items-center gap-3">
                        <div className={cn("h-10 w-10 rounded-xl flex items-center justify-center shadow-inner", isLow ? "bg-red-100 text-red-600" : "bg-primary/10 text-primary")}>
                            <Package className="h-5 w-5" />
                        </div>
                        <div className="font-black text-sm uppercase tracking-tight text-slate-700">{item.name}</div>
                    </div>
                </TableCell>
                <TableCell className="text-center font-bold text-xs text-muted-foreground uppercase">{item.unit}</TableCell>
                <TableCell className={cn("text-right font-black text-sm", isLow ? "text-red-600" : "text-slate-900")}>
                    {Number(item.quantity || 0).toLocaleString()}
                </TableCell>
                <TableCell className="text-right font-bold text-xs text-slate-400">{Number(item.reorderLevel || 0).toLocaleString()}</TableCell>
                <TableCell className="text-right pr-8">
                    <div className='flex items-center justify-end gap-2'>
                        <StockAdjustmentDialog item={item} />
                        <EditStockItemDialog item={item} />
                        <AlertDialog>
                            <AlertDialogTrigger asChild><Button variant="ghost" size="icon" className="h-8 w-8 rounded-xl text-destructive hover:bg-destructive/10"><Trash2 className="h-4 w-4" /></Button></AlertDialogTrigger>
                            <AlertDialogContent className="rounded-3xl border-none shadow-2xl text-slate-900">
                                <AlertDialogHeader>
                                    <AlertDialogTitle className="text-xl font-black">Purge SKU from Registry?</AlertDialogTitle>
                                    <AlertDialogDescription className="font-medium text-sm">This will permanently remove &quot;{item.name}&quot; from the central stock database. Historical ledger logs will be retained.</AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                    <AlertDialogCancel className="rounded-2xl font-bold">Cancel</AlertDialogCancel>
                                    <AlertDialogAction onClick={() => handleDelete(item.id)} className="rounded-2xl font-black bg-destructive text-white border-none shadow-lg">Confirm Delete</AlertDialogAction>
                                </AlertDialogFooter>
                            </AlertDialogContent>
                        </AlertDialog>
                    </div>
                </TableCell>
              </TableRow>
            )})}
            {!isLoading && (!stockItems || stockItems.length === 0) && (
                <TableRow><TableCell colSpan={5} className="h-64 text-center text-muted-foreground italic font-medium">No central stock items identified.</TableCell></TableRow>
            )}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
