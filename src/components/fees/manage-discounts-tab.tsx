'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Switch } from '@/components/ui/switch';
import { Button } from '@/components/ui/button';
import { Edit, Trash2, Eye, Search } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { AddDiscountDialog } from './add-discount-dialog';
import { BulkOperationsDialog } from './bulk-operations-dialog';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

export default function ManageDiscountsTab() {
  const { feeDiscounts, updateFeeDiscount, deleteFeeDiscount, isLoading, currentUserRole } = useData();
  const { toast } = useToast();
  const [searchQuery, setSearchQuery] = React.useState('');
  const isAdmin = currentUserRole === 'admin';

  const filteredDiscounts = React.useMemo(() => {
    if (!feeDiscounts) return [];
    let list = [...feeDiscounts];
    if (searchQuery) {
      list = list.filter(d => d.name.toLowerCase().includes(searchQuery.toLowerCase()));
    }
    return list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [feeDiscounts, searchQuery]);

  const handleToggleStatus = async (id: string, isActive: boolean) => {
    if (isAdmin) return;
    try {
      await updateFeeDiscount(id, { isActive });
      toast({ title: 'Status Updated', description: `Discount is now ${isActive ? 'Active' : 'Inactive'}.` });
    } catch (e) {
      toast({ variant: 'destructive', title: 'Error' });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        {!isAdmin && (
          <div className="flex items-center gap-3">
            <AddDiscountDialog />
            <BulkOperationsDialog initialTab="discount" />
          </div>
        )}
        <div className="relative w-72">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input 
            placeholder="Search concessions..." 
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            className="pl-10 h-10 rounded-2xl bg-white dark:bg-slate-900 border shadow-inner"
          />
        </div>
      </div>

      <Card className="rounded-[3rem] border-none shadow-2xl overflow-hidden">
        <CardHeader className="bg-orange-50 border-b border-orange-100 py-6">
          <CardTitle className="text-xl font-black text-orange-900">Discount & Concession Rules</CardTitle>
          <CardDescription className="text-orange-700">Manage financial waivers for specific student categories.</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader className="bg-muted/50">
              <TableRow className="border-none">
                <TableHead className="w-20 pl-8 text-[10px] font-black uppercase">S. No.</TableHead>
                <TableHead className="text-[10px] font-black uppercase">Admission Type</TableHead>
                <TableHead className="text-[10px] font-black uppercase">Concession Name</TableHead>
                <TableHead className="text-[10px] font-black uppercase text-right">Value</TableHead>
                <TableHead className="text-right pr-8 text-[10px] font-black uppercase">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow><TableCell colSpan={5} className="h-24 text-center">Loading discounts...</TableCell></TableRow>
              ) : filteredDiscounts.length > 0 ? (
                filteredDiscounts.map((discount, index) => (
                  <TableRow key={discount.id} className="border-muted/50 hover:bg-orange-50/30 transition-colors">
                    <TableCell className="pl-8 font-black text-xs text-muted-foreground">{index + 1}</TableCell>
                    <TableCell>
                      <Badge variant="outline" className="font-bold border-orange-200 text-orange-700">
                        {discount.admissionType.toUpperCase()}
                      </Badge>
                    </TableCell>
                    <TableCell className="font-bold text-sm">{discount.name}</TableCell>
                    <TableCell className="text-right font-black">
                      {discount.value}{discount.discountType === 'Percentage' ? '%' : ' INR'}
                    </TableCell>
                    <TableCell className="text-right pr-8">
                      <div className="flex items-center justify-end gap-3">
                        <Button variant="outline" size="icon" className="h-8 w-8 rounded-full border-muted-foreground/20">
                          <Eye className="h-3.5 w-3.5" />
                        </Button>
                        {!isAdmin && (
                            <AddDiscountDialog 
                            discount={discount}
                            trigger={
                                <Button variant="outline" size="icon" className="h-8 w-8 rounded-full border-green-200 text-green-600 hover:bg-green-50">
                                <Edit className="h-3.5 w-3.5" />
                                </Button>
                            }
                            />
                        )}
                        {!isAdmin && (
                            <AlertDialog>
                            <AlertDialogTrigger asChild>
                                <Button variant="outline" size="icon" className="h-8 w-8 rounded-full border-red-200 text-red-600 hover:bg-red-50">
                                <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent className="rounded-3xl border-none shadow-2xl">
                                <AlertDialogHeader>
                                <AlertDialogTitle className="text-xl font-black">Archive Discount Rule?</AlertDialogTitle>
                                <AlertDialogDescription className="font-medium text-sm">
                                    This will remove the rule &quot;{discount.name}&quot;. Historical applications to student ledgers will remain unaffected.
                                </AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                <AlertDialogCancel className="rounded-2xl font-bold">Cancel</AlertDialogCancel>
                                <AlertDialogAction onClick={() => deleteFeeDiscount(discount.id)} className="rounded-2xl font-bold bg-destructive text-white border-none shadow-lg">Delete Permanently</AlertDialogAction>
                                </AlertDialogFooter>
                            </AlertDialogContent>
                            </AlertDialog>
                        )}
                        <div className="flex items-center gap-2 ml-2 pl-2 border-l">
                          <Switch 
                            checked={discount.isActive} 
                            onCheckedChange={(checked) => handleToggleStatus(discount.id, checked)}
                            className="data-[state=checked]:bg-orange-500"
                            disabled={isAdmin}
                          />
                          <span className={cn("text-[10px] font-black uppercase w-8", discount.isActive ? "text-orange-600" : "text-muted-foreground")}>
                            {discount.isActive ? 'ON' : 'OFF'}
                          </span>
                        </div>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow><TableCell colSpan={5} className="h-64 text-center text-muted-foreground italic">No discount rules identified yet. Click &quot;ADD DISCOUNT&quot; to begin.</TableCell></TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}