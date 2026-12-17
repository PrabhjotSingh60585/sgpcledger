'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { useToast } from '@/hooks/use-toast';
import type { StockItem } from '@/lib/types';
import { StockAdjustmentDialog } from '../stock-adjustment-dialog';
import { Edit, Trash2 } from 'lucide-react';
import { EditStockItemDialog } from '../edit-stock-item-dialog';


export function CategoryItemsClient({ categoryId }: { categoryId: string }) {
    const { stockItems, stockCategories, deleteStockItem, isLoading } = useData();
    const { toast } = useToast();

    const category = React.useMemo(() => stockCategories.find(c => c.id === categoryId), [stockCategories, categoryId]);

    const itemsInCategory = React.useMemo(() => {
        if (!stockItems) return [];
        return stockItems.filter(item => item.categoryId === categoryId);
    }, [stockItems, categoryId]);

    const handleDelete = async (itemId: string) => {
        try {
            await deleteStockItem(itemId);
            toast({ title: 'Success', description: 'Stock item deleted.' });
        } catch (e: unknown) {
            toast({ variant: 'destructive', title: 'Error', description: (e instanceof Error ? e.message : String(e)) });
        }
    };

    if (isLoading) {
        return <p>Loading stock items...</p>;
    }

    if (!category) {
        return <p>Category not found.</p>;
    }

    return (
        <Table>
            <TableHeader>
                <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead className="text-right">Quantity</TableHead>
                    <TableHead>Unit</TableHead>
                    <TableHead className="text-right">Re-order Level</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                </TableRow>
            </TableHeader>
            <TableBody>
                {itemsInCategory.length > 0 ? (
                    itemsInCategory.map(item => (
                        <TableRow key={item.id}>
                            <TableCell className="font-medium">{item.name}</TableCell>
                            <TableCell className="text-right">{item.quantity}</TableCell>
                            <TableCell>{item.unit}</TableCell>
                            <TableCell className="text-right">{item.reorderLevel}</TableCell>
                            <TableCell className="text-right">
                                <div className='flex items-center justify-end'>
                                    <StockAdjustmentDialog item={item} />
                                    <EditStockItemDialog item={item} />
                                    <AlertDialog>
                                        <AlertDialogTrigger asChild><Button variant="ghost" size="icon"><Trash2 className="h-4 w-4 text-destructive" /></Button></AlertDialogTrigger>
                                        <AlertDialogContent>
                                            <AlertDialogHeader><AlertDialogTitle>Are you sure?</AlertDialogTitle><AlertDialogDescription>This will permanently delete the item &quot;{item.name}&quot;.</AlertDialogDescription></AlertDialogHeader>
                                            <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={() => handleDelete(item.id)}>Delete</AlertDialogAction></AlertDialogFooter>
                                        </AlertDialogContent>
                                    </AlertDialog>
                                </div>
                            </TableCell>
                        </TableRow>
                    ))
                ) : (
                    <TableRow>
                        <TableCell colSpan={5} className="h-24 text-center">
                            No stock items in this category yet.
                        </TableCell>
                    </TableRow>
                )}
            </TableBody>
        </Table>
    );
}
