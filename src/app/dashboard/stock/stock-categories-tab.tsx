'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PlusCircle, Edit, Trash2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Loader2 } from 'lucide-react';
import { Separator } from '@/components/ui/separator';

export default function StockCategoriesTab() {
  const { stockCategories, addStockCategory, updateStockCategory, deleteStockCategory, isLoading } = useData();
  const { toast } = useToast();
  const [newCategoryName, setNewCategoryName] = React.useState('');
  const [newCategoryDesc, setNewCategoryDesc] = React.useState('');
  const [editingCategoryId, setEditingCategoryId] = React.useState<string | null>(null);
  const [editingCategoryName, setEditingCategoryName] = React.useState('');
  const [editingCategoryDesc, setEditingCategoryDesc] = React.useState('');
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const handleAddCategory = async () => {
    if (!newCategoryName.trim()) {
      toast({ variant: 'destructive', title: 'Error', description: 'Category name cannot be empty.' });
      return;
    }
    setIsSubmitting(true);
    try {
      await addStockCategory({ name: newCategoryName, description: newCategoryDesc });
      toast({ title: 'Success', description: 'Category created.' });
      setNewCategoryName('');
      setNewCategoryDesc('');
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Error', description: (e instanceof Error ? e.message : String(e)) });
    } finally {
      setIsSubmitting(false);
    }
  };
  
    const handleUpdateCategory = async (categoryId: string) => {
    if (!editingCategoryName.trim()) {
      toast({ variant: 'destructive', title: 'Error', description: 'Category name cannot be empty.' });
      return;
    }
    setIsSubmitting(true);
    try {
      await updateStockCategory(categoryId, { name: editingCategoryName, description: editingCategoryDesc });
      toast({ title: 'Success', description: 'Category updated.' });
      setEditingCategoryId(null);
      setEditingCategoryName('');
      setEditingCategoryDesc('');
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Error', description: (e instanceof Error ? e.message : String(e)) });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Card className="rounded-[2rem] border-none shadow-xl">
      <CardHeader className="py-6 border-b">
        <CardTitle className="text-lg font-black uppercase tracking-tight">Audit Category Registry</CardTitle>
        <CardDescription className="font-medium">Define structural groupings for central stock items.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-8 p-8">
        <div className="flex flex-col lg:flex-row w-full items-end gap-6 bg-muted/20 p-6 rounded-3xl border-2 border-dashed">
          <div className="grid flex-1 gap-2">
            <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">New Category Title</Label>
            <Input value={newCategoryName} onChange={(e) => setNewCategoryName(e.target.value)} disabled={isSubmitting} className="h-11 rounded-2xl bg-white border-none shadow-sm font-bold" />
          </div>
          <div className="grid flex-1 gap-2">
            <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Functional Description</Label>
            <Input value={newCategoryDesc} onChange={(e) => setNewCategoryDesc(e.target.value)} disabled={isSubmitting} className="h-11 rounded-2xl bg-white border-none shadow-sm font-medium" />
          </div>
          <Button onClick={handleAddCategory} disabled={isSubmitting} className="rounded-2xl h-11 px-8 font-black uppercase text-xs tracking-widest shadow-lg">
            {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <PlusCircle className="mr-2 h-4 w-4" />}
            Record Head
          </Button>
        </div>

        <div className="flex items-center gap-4">
            <Separator className="flex-1 opacity-50" />
            <span className="text-[9px] font-black uppercase text-muted-foreground tracking-[0.3em]">Historical Journal</span>
            <Separator className="flex-1 opacity-50" />
        </div>

        <div className="space-y-3">
          {isLoading ? (
            <div className="p-12 text-center text-muted-foreground font-medium animate-pulse italic">Retrieving catalog...</div>
          ) : stockCategories.map(cat => (
            <div key={cat.id} className="flex items-center justify-between rounded-2xl border bg-white p-4 group hover:border-primary/30 transition-all shadow-sm">
              {editingCategoryId === cat.id ? (
                 <div className="flex flex-1 items-center gap-4 animate-in fade-in slide-in-from-left-2">
                    <Input value={editingCategoryName} onChange={(e) => setEditingCategoryName(e.target.value)} className="h-10 rounded-xl bg-muted/50 border-none font-black" disabled={isSubmitting} />
                    <Input value={editingCategoryDesc} onChange={(e) => setEditingCategoryDesc(e.target.value)} className="h-10 rounded-xl bg-muted/50 border-none font-medium" disabled={isSubmitting} />
                    <div className="flex gap-2">
                        <Button size="sm" onClick={() => handleUpdateCategory(cat.id)} disabled={isSubmitting} className="rounded-xl h-10 font-bold px-6">{isSubmitting ? 'Syncing...' : 'Commit'}</Button>
                        <Button size="sm" variant="ghost" onClick={() => setEditingCategoryId(null)} className="rounded-xl h-10">Cancel</Button>
                    </div>
                 </div>
              ) : (
                <>
                <div className="flex items-center gap-4">
                    <div className="h-10 w-10 rounded-xl bg-primary/5 flex items-center justify-center text-primary font-black text-xs shadow-inner">{cat.name.charAt(0)}</div>
                    <div><p className="font-black text-sm uppercase tracking-tight text-slate-700">{cat.name}</p><p className="text-[10px] font-medium text-muted-foreground italic line-clamp-1">{cat.description || 'No specialized description provided.'}</p></div>
                </div>
                <div className="flex items-center gap-2">
                    <Button variant="ghost" size="icon" className="h-9 w-9 rounded-xl hover:bg-primary/5 text-primary" onClick={() => { setEditingCategoryId(cat.id); setEditingCategoryName(cat.name); setEditingCategoryDesc(cat.description); }}><Edit className="h-4 w-4" /></Button>
                    <AlertDialog>
                        <AlertDialogTrigger asChild><Button variant="ghost" size="icon" className="h-9 w-9 rounded-xl text-destructive hover:bg-destructive/5"><Trash2 className="h-4 w-4" /></Button></AlertDialogTrigger>
                        <AlertDialogContent className="rounded-3xl border-none shadow-2xl">
                            <AlertDialogHeader><AlertDialogTitle className="text-xl font-black">Archive Category?</AlertDialogTitle><AlertDialogDescription className="font-medium text-sm">This will permanently remove the &quot;{cat.name}&quot; category. Ensure no active stock items are linked before purging.</AlertDialogDescription></AlertDialogHeader>
                            <AlertDialogFooter><AlertDialogCancel className="rounded-2xl font-bold">Cancel</AlertDialogCancel><AlertDialogAction onClick={() => deleteStockCategory(cat.id)} className="rounded-2xl font-black bg-destructive text-white border-none shadow-lg">Confirm Delete</AlertDialogAction></AlertDialogFooter>
                        </AlertDialogContent>
                    </AlertDialog>
                </div>
                </>
              )}
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
