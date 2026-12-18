'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useToast } from '@/hooks/use-toast';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Edit, Trash2, Store, Lock, Unlock, ShieldCheck } from 'lucide-react';
import { AddStoreItemDialog } from './add-store-item-dialog';
import { EditStoreItemDialog } from './edit-store-item-dialog';
import { StoreAdjustmentDialog } from './store-adjustment-dialog';
import { cn } from '@/lib/utils';

export default function StoreItemsTab() {
  const { storeItems, deleteStoreItem, updateStoreItem, currentUserRole, isLoading } = useData();
  const { toast } = useToast();
  const isAdmin = currentUserRole === 'admin' || (currentUserRole as string) === 'superadmin';

  const handleDelete = async (itemId: string) => {
    try {
      await deleteStoreItem(itemId);
      toast({ title: 'Success', description: 'Store item deleted.' });
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Error', description: (e instanceof Error ? e.message : String(e)) });
    }
  };

  const handleToggleLock = async (item: any) => {
    const isCurrentlyApproved = Boolean(item.adminApproved || item.isLocked || item.approvalStatus === 'Approved');
    try {
      await updateStoreItem(item.id, {
        adminApproved: !isCurrentlyApproved,
        isLocked: !isCurrentlyApproved,
        approvalStatus: !isCurrentlyApproved ? 'Approved' : 'Draft',
      });
      toast({
        title: !isCurrentlyApproved ? 'Item Approved & Locked' : 'Item Unlocked',
        description: !isCurrentlyApproved 
          ? `"${item.name}" approved by admin. Branch modifications and deletions are now locked.` 
          : `"${item.name}" unlocked. Branch users can now edit or delete this item.`,
      });
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Error', description: (e instanceof Error ? e.message : String(e)) });
    }
  };

  return (
    <Card className="rounded-[2rem] border-none shadow-xl overflow-hidden">
      <CardHeader className="bg-muted/30 border-b py-6 flex flex-row items-center justify-between px-8">
        <div>
            <CardTitle className="text-xl font-black tracking-tight text-slate-900">Store Inventory Ledger</CardTitle>
            <CardDescription className="font-medium text-sm">Real-time balances for all items held at the local branch stores.</CardDescription>
        </div>
        <AddStoreItemDialog />
      </CardHeader>
      <CardContent className="p-0">
        <Table>
          <TableHeader className="bg-muted/50 border-none">
            <TableRow className="border-none">
              <TableHead className="pl-8 text-[10px] font-black uppercase tracking-widest py-4">Item Identity</TableHead>
              <TableHead className="text-[10px] font-black uppercase tracking-widest text-center">Unit Type</TableHead>
              <TableHead className="text-right text-[10px] font-black uppercase tracking-widest">Inventory Level</TableHead>
              <TableHead className="text-right text-[10px] font-black uppercase tracking-widest">Re-order Point</TableHead>
              <TableHead className="text-center text-[10px] font-black uppercase tracking-widest">Admin Status</TableHead>
              <TableHead className="text-right pr-8 text-[10px] font-black uppercase tracking-widest">Audit Control</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow><TableCell colSpan={6} className="h-64 text-center animate-pulse font-black uppercase text-[10px] tracking-[0.2em] text-muted-foreground italic">Scanning Local Vaults...</TableCell></TableRow>
            ) : (storeItems || []).map(item => {
              const isLow = item.quantity <= item.reorderLevel;
              const isApprovedByAdmin = Boolean(item.adminApproved || item.isLocked || (item as any).approvalStatus === 'Approved');
              return (
              <TableRow key={item.id} className="border-muted/50 hover:bg-indigo-50/20 transition-colors">
                <TableCell className="pl-8 py-6">
                    <div className="flex items-center gap-3">
                        <div className={cn("h-10 w-10 rounded-xl flex items-center justify-center shadow-inner", isLow ? "bg-red-100 text-red-600" : "bg-indigo-100 text-indigo-600")}>
                            <Store className="h-5 w-5" />
                        </div>
                        <div>
                          <div className="font-black text-sm uppercase tracking-tight text-slate-700">{item.name}</div>
                          {isApprovedByAdmin && (
                            <div className="text-[10px] font-bold text-amber-700 flex items-center gap-1 mt-0.5">
                              <Lock className="h-3 w-3" /> Admin Approved (Locked)
                            </div>
                          )}
                        </div>
                    </div>
                </TableCell>
                <TableCell className="text-center font-bold text-xs text-muted-foreground uppercase">{item.unit}</TableCell>
                <TableCell className={cn("text-right font-black text-sm", isLow ? "text-red-600" : "text-slate-900")}>
                    {Number(item.quantity || 0).toLocaleString()}
                </TableCell>
                <TableCell className="text-right font-bold text-xs text-slate-400">{Number(item.reorderLevel || 0).toLocaleString()}</TableCell>
                <TableCell className="text-center">
                  {isApprovedByAdmin ? (
                    <Badge variant="outline" className="gap-1 border-amber-300 bg-amber-50 text-[9px] font-black uppercase text-amber-800">
                      <Lock className="h-3 w-3" /> Locked
                    </Badge>
                  ) : (
                    <Badge variant="outline" className="gap-1 border-slate-200 bg-slate-50 text-[9px] font-bold uppercase text-slate-600">
                      <Unlock className="h-3 w-3 text-slate-400" /> Pending Admin
                    </Badge>
                  )}
                </TableCell>
                <TableCell className="text-right pr-8">
                    <div className='flex items-center justify-end gap-2'>
                        {!isApprovedByAdmin ? (
                          <>
                            <StoreAdjustmentDialog item={item} />
                            <EditStoreItemDialog item={item} />
                            <AlertDialog>
                                <AlertDialogTrigger asChild>
                                  <Button variant="ghost" size="icon" title="Delete SKU (Allowed prior to admin approval)" className="h-8 w-8 rounded-xl text-destructive hover:bg-destructive/10">
                                    <Trash2 className="h-4 w-4" />
                                  </Button>
                                </AlertDialogTrigger>
                                <AlertDialogContent className="rounded-3xl border-none shadow-2xl text-slate-900">
                                    <AlertDialogHeader>
                                        <AlertDialogTitle className="text-xl font-black">Decommission SKU?</AlertDialogTitle>
                                        <AlertDialogDescription className="font-medium text-sm">
                                          This item has not yet been approved by admin. This will permanently remove &quot;{item.name}&quot; from this store&apos;s registry.
                                        </AlertDialogDescription>
                                    </AlertDialogHeader>
                                    <AlertDialogFooter>
                                        <AlertDialogCancel className="rounded-2xl font-bold">Cancel</AlertDialogCancel>
                                        <AlertDialogAction onClick={() => handleDelete(item.id)} className="rounded-2xl font-black bg-destructive text-white border-none shadow-lg">Confirm Delete</AlertDialogAction>
                                    </AlertDialogFooter>
                                </AlertDialogContent>
                            </AlertDialog>
                          </>
                        ) : (
                          <div className="flex items-center gap-1.5">
                            <span className="text-[10px] font-bold text-slate-400 italic flex items-center gap-1 mr-1">
                              <Lock className="h-3 w-3 text-amber-600" /> Locked
                            </span>
                          </div>
                        )}

                        {isAdmin && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleToggleLock(item)}
                            className="h-8 rounded-xl font-black text-[10px] uppercase border-slate-200 hover:bg-slate-50"
                            title={isApprovedByAdmin ? 'Unlock store item for branch edits' : 'Approve store item to lock data'}
                          >
                            {isApprovedByAdmin ? (
                              <><Unlock className="h-3 w-3 mr-1" /> Unlock</>
                            ) : (
                              <><ShieldCheck className="h-3 w-3 mr-1 text-emerald-600" /> Approve & Lock</>
                            )}
                          </Button>
                        )}
                    </div>
                </TableCell>
              </TableRow>
            )})}
            {!isLoading && (!storeItems || storeItems.length === 0) && (
                <TableRow><TableCell colSpan={6} className="h-64 text-center text-muted-foreground italic font-medium">No store items identified for this branch.</TableCell></TableRow>
            )}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
