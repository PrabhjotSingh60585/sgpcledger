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

export default function StoresTab() {
  const { stores, addStore, updateStore, deleteStore, isLoading } = useData();
  const { toast } = useToast();
  const [newStoreName, setNewStoreName] = React.useState('');
  const [newStoreDesc, setNewStoreDesc] = React.useState('');
  const [editingStoreId, setEditingStoreId] = React.useState<string | null>(null);
  const [editingStoreName, setEditingStoreName] = React.useState('');
  const [editingStoreDesc, setEditingStoreDesc] = React.useState('');
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const handleAddStore = async () => {
    if (!newStoreName.trim()) {
      toast({ variant: 'destructive', title: 'Error', description: 'Store name cannot be empty.' });
      return;
    }
    setIsSubmitting(true);
    try {
      await addStore({ name: newStoreName, description: newStoreDesc });
      toast({ title: 'Success', description: 'Store created.' });
      setNewStoreName('');
      setNewStoreDesc('');
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Error', description: (e instanceof Error ? e.message : String(e)) });
    } finally {
      setIsSubmitting(false);
    }
  };
  
    const handleUpdateStore = async (storeId: string) => {
    if (!editingStoreName.trim()) {
      toast({ variant: 'destructive', title: 'Error', description: 'Store name cannot be empty.' });
      return;
    }
    setIsSubmitting(true);
    try {
      await updateStore(storeId, { name: editingStoreName, description: editingStoreDesc });
      toast({ title: 'Success', description: 'Store updated.' });
      setEditingStoreId(null);
      setEditingStoreName('');
      setEditingStoreDesc('');
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Error', description: (e instanceof Error ? e.message : String(e)) });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Card className="rounded-[2rem] border-none shadow-xl">
      <CardHeader className="py-6 border-b">
        <CardTitle className="text-lg font-black uppercase tracking-tight">Institutional Warehouse Registry</CardTitle>
        <CardDescription className="font-medium">Define branch-level stores or secondary storage locations.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-8 p-8">
        <div className="flex flex-col lg:flex-row w-full items-end gap-6 bg-indigo-50/30 p-6 rounded-3xl border-2 border-dashed border-indigo-100">
          <div className="grid flex-1 gap-2">
            <Label className="text-[10px] font-black uppercase text-indigo-700 ml-1">Store Unit Title</Label>
            <Input value={newStoreName} onChange={(e) => setNewStoreName(e.target.value)} disabled={isSubmitting} className="h-11 rounded-2xl bg-white border-none shadow-sm font-bold" />
          </div>
          <div className="grid flex-1 gap-2">
            <Label className="text-[10px] font-black uppercase text-indigo-700 ml-1">Locational Reference</Label>
            <Input value={newStoreDesc} onChange={(e) => setNewStoreDesc(e.target.value)} disabled={isSubmitting} className="h-11 rounded-2xl bg-white border-none shadow-sm font-medium" />
          </div>
          <Button onClick={handleAddStore} disabled={isSubmitting} className="rounded-2xl h-11 px-8 font-black uppercase text-xs tracking-widest shadow-lg bg-indigo-600 hover:bg-indigo-700 text-white">
            {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <PlusCircle className="mr-2 h-4 w-4" />}
            Register Unit
          </Button>
        </div>

        <div className="flex items-center gap-4">
            <Separator className="flex-1 opacity-50" />
            <span className="text-[9px] font-black uppercase text-muted-foreground tracking-[0.3em]">Vault Directory</span>
            <Separator className="flex-1 opacity-50" />
        </div>

        <div className="space-y-3">
          {isLoading ? (
            <div className="p-12 text-center text-muted-foreground font-medium animate-pulse italic">Retrieving stores...</div>
          ) : (stores || []).map(store => (
            <div key={store.id} className="flex items-center justify-between rounded-2xl border bg-white p-4 group hover:border-indigo-600/30 transition-all shadow-sm">
              {editingStoreId === store.id ? (
                 <div className="flex flex-1 items-center gap-4 animate-in fade-in slide-in-from-left-2">
                    <Input value={editingStoreName} onChange={(e) => setEditingStoreName(e.target.value)} className="h-10 rounded-xl bg-muted/50 border-none font-black" disabled={isSubmitting} />
                    <Input value={editingStoreDesc} onChange={(e) => setEditingStoreDesc(e.target.value)} className="h-10 rounded-xl bg-muted/50 border-none font-medium" disabled={isSubmitting} />
                    <div className="flex gap-2">
                        <Button size="sm" onClick={() => handleUpdateStore(store.id)} disabled={isSubmitting} className="rounded-xl h-10 font-bold px-6 bg-indigo-600">{isSubmitting ? 'Syncing...' : 'Commit'}</Button>
                        <Button size="sm" variant="ghost" onClick={() => setEditingStoreId(null)} className="rounded-xl h-10">Cancel</Button>
                    </div>
                 </div>
              ) : (
                <>
                <div className="flex items-center gap-4">
                    <div className="h-10 w-10 rounded-xl bg-indigo-100 flex items-center justify-center text-indigo-600 font-black text-xs shadow-inner">{store.name.charAt(0)}</div>
                    <div><p className="font-black text-sm uppercase tracking-tight text-slate-700">{store.name}</p><p className="text-[10px] font-medium text-muted-foreground italic line-clamp-1">{store.description || 'Active branch storage unit.'}</p></div>
                </div>
                <div className="flex items-center gap-2">
                    <Button variant="ghost" size="icon" className="h-9 w-9 rounded-xl hover:bg-indigo-50 text-indigo-600" onClick={() => { setEditingStoreId(store.id); setEditingStoreName(store.name); setEditingStoreDesc(store.description); }}><Edit className="h-4 w-4" /></Button>
                    <AlertDialog>
                        <AlertDialogTrigger asChild><Button variant="ghost" size="icon" className="h-9 w-9 rounded-xl text-destructive hover:bg-destructive/5"><Trash2 className="h-4 w-4" /></Button></AlertDialogTrigger>
                        <AlertDialogContent className="rounded-3xl border-none shadow-2xl">
                            <AlertDialogHeader><AlertDialogTitle className="text-xl font-black">Decommission Store?</AlertDialogTitle><AlertDialogDescription className="font-medium text-sm">This will permanently remove the &quot;{store.name}&quot; location from the registry. Transfer all associated local stock before deletion.</AlertDialogDescription></AlertDialogHeader>
                            <AlertDialogFooter><AlertDialogCancel className="rounded-2xl font-bold">Cancel</AlertDialogCancel><AlertDialogAction onClick={() => deleteStore(store.id)} className="rounded-2xl font-black bg-destructive text-white border-none shadow-lg">Confirm Delete</AlertDialogAction></AlertDialogFooter>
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
