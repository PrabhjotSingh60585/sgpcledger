'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { formatLocalDateKey } from '@/lib/fee-counter-receipt-summary';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableFooter } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { 
    Search, 
    Printer, 
    Plus, 
    Trash2, 
    Loader2, 
    ShoppingBag, 
    X, 
    ArrowLeft, 
    ChevronRight,
    Calculator,
    ShieldCheck,
    CheckCircle2,
    Store,
    BookOpen,
    Boxes,
    PackagePlus,
    Save,
    PlusCircle
} from 'lucide-react';
import type { StationerySet } from '@/lib/types';
import { useToast } from '@/hooks/use-toast';
import { format } from 'date-fns';
import { v4 as uuidv4 } from 'uuid';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import { inrOptionalPaiseFormatter as currencyFormatter } from '@/lib/indian-number-formatters';


interface StationeryItemRow {
    id: string;
    stockItemId: string;
    name: string;
    quantity: number;
    unitPrice: number;
    source: 'stock' | 'store';
}

function AddStationerySetDialog({ onAdded }: { onBack?: () => void, onAdded?: () => void }) {
    const { stockItems, storeItems, addStationerySet } = useData();
    const { toast } = useToast();
    const [open, setOpen] = React.useState(false);
    const [setName, setSetName] = React.useState('');
    const [selectedItems, setSelectedItems] = React.useState<StationeryItemRow[]>([]);
    const [isSaving, setIsSaving] = React.useState(false);

    const handleAddItem = (itemId: string, source: 'stock' | 'store') => {
        const item = source === 'stock' ? stockItems.find(i => i.id === itemId) : storeItems.find(i => i.id === itemId);
        if (!item) return;
        setSelectedItems(prev => [...prev, {
            id: uuidv4(),
            stockItemId: item.id,
            name: item.name,
            quantity: 1,
            unitPrice: 0,
            source
        }]);
    };

    const handleSave = async () => {
        if (!setName.trim() || selectedItems.length === 0) {
            toast({ variant: 'destructive', title: 'Details Missing' });
            return;
        }
        setIsSaving(true);
        try {
            const totalAmount = selectedItems.reduce((s, i) => s + (i.quantity * i.unitPrice), 0);
            await addStationerySet({
                name: setName,
                items: selectedItems.map(item => ({
                    id: item.id,
                    itemId: item.stockItemId,
                    name: item.name,
                    quantity: item.quantity,
                    unitPrice: item.unitPrice,
                    source: item.source
                })),
                totalAmount
            });
            toast({ title: "Set Created", description: `Predefined set "${setName}" saved.` });
            setOpen(false);
            setSetName('');
            setSelectedItems([]);
            onAdded?.();
        } finally { setIsSaving(false); }
    };

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                <Button variant="outline" className="h-12 rounded-2xl font-black uppercase text-[10px] gap-2 border-indigo-200 text-indigo-600 hover:bg-indigo-50 shadow-sm">
                    <PackagePlus className="h-4 w-4" /> Define New Set
                </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-2xl rounded-[2.5rem] border-none shadow-2xl p-0 overflow-hidden text-slate-900">
                <DialogHeader className="p-8 bg-indigo-50 border-b">
                    <DialogTitle className="text-xl font-black">Predefined Bundle Creator</DialogTitle>
                    <DialogDescription className="font-medium text-slate-600 text-xs">Define a bundle of items with preset quantities and prices for one-click collection.</DialogDescription>
                </DialogHeader>
                <div className="p-8 space-y-6">
                    <div className="grid gap-2">
                        <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Bundle Identifier (Name)</Label>
                        <Input value={setName} onChange={e => setSetName(e.target.value)} placeholder="e.g., 10th Class - Medical Stream Set" className="h-11 rounded-2xl bg-muted/50 border-none font-bold shadow-inner" />
                    </div>
                    <div className="space-y-3">
                        <div className="flex items-center justify-between">
                            <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Bundle Components</Label>
                            <Popover>
                                <PopoverTrigger asChild><Button size="sm" variant="ghost" className="h-7 text-indigo-600 font-black uppercase text-[9px]">+ ADD ITEM</Button></PopoverTrigger>
                                <PopoverContent className="w-80 p-0 rounded-xl shadow-2xl">
                                    <Command>
                                        <CommandInput placeholder="Search catalog..." />
                                        <CommandList>
                                            <CommandEmpty>No items found.</CommandEmpty>
                                            <CommandGroup heading="Store (Local)">{storeItems.map(i => <CommandItem key={i.id} onSelect={() => handleAddItem(i.id, 'store')} className='cursor-pointer font-bold text-xs'>{i.name}</CommandItem>)}</CommandGroup>
                                            <CommandGroup heading="Stock (Central)">{stockItems.map(i => <CommandItem key={i.id} onSelect={() => handleAddItem(i.id, 'stock')} className='cursor-pointer font-bold text-xs'>{i.name}</CommandItem>)}</CommandGroup>
                                        </CommandList>
                                    </Command>
                                </PopoverContent>
                            </Popover>
                        </div>
                        <ScrollArea className="h-64 border-2 border-dashed rounded-2xl p-4 bg-muted/5">
                            <div className="space-y-2">
                                {selectedItems.map((si, idx) => (
                                    <div key={si.id} className="flex items-center gap-2 p-2 bg-white rounded-xl shadow-sm border border-slate-100">
                                        <div className="flex-1 min-w-0"><p className="text-xs font-black uppercase truncate">{si.name}</p><p className='text-[8px] font-black opacity-40 uppercase'>{si.source}</p></div>
                                        <Input type="number" value={si.quantity} onChange={e => setSelectedItems(prev => prev.map((it, i) => i === idx ? { ...it, quantity: Number(e.target.value) } : it))} className="h-8 w-14 text-center text-xs font-black bg-muted/30 border-none rounded-lg" />
                                        <Input type="number" value={si.unitPrice} onChange={e => setSelectedItems(prev => prev.map((it, i) => i === idx ? { ...it, unitPrice: Number(e.target.value) } : it))} className="h-8 w-20 text-right text-xs font-black bg-indigo-50 border-none rounded-lg text-indigo-600" />
                                        <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => setSelectedItems(prev => prev.filter((_, i) => i !== idx))}><Trash2 className="h-3.5 w-3.5" /></Button>
                                    </div>
                                ))}
                            </div>
                        </ScrollArea>
                    </div>
                </div>
                <DialogFooter className="p-8 bg-muted/10 border-t gap-3">
                    <Button variant="ghost" className="rounded-xl font-bold px-8 h-12" onClick={() => setOpen(false)}>Discard</Button>
                    <Button className="rounded-xl font-black px-10 h-12 shadow-xl bg-indigo-600 text-white" onClick={handleSave} disabled={isSaving || !setName || selectedItems.length === 0}>
                        {isSaving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Save className="h-4 w-4 mr-2" />}
                        Record Bundle
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

export function StationeryCollectionHub({ onBack }: { onBack: () => void }) {
    const { stockItems, storeItems, stationerySets, addStudentReceipt, addStockLedgerEntry, addStoreLedgerEntry, students, classFees, deleteStationerySet } = useData();
    const { toast } = useToast();
    
    const [buyerName, setBuyerName] = React.useState('');
    const [manualClassId, setManualClassId] = React.useState('');
    const [selectedStudentId, setSelectedStudentId] = React.useState<string | null>(null);
    const [selectedDate, setSelectedDate] = React.useState(() => formatLocalDateKey());
    const [manualReceiptNo, setManualReceiptNo] = React.useState(`STN${Date.now().toString().slice(-6)}`);
    const [paymentMode, setPaymentMode] = React.useState<'Cash' | 'UPI' | 'Card'>('Cash');
    const [isProcessing, setIsProcessing] = React.useState(false);
    
    const [selectedItems, setSelectedItems] = React.useState<StationeryItemRow[]>([]);
    const [isSearchOpen, setIsSearchOpen] = React.useState(false);

    const buyerDisplayName = React.useMemo(() => {
        if (selectedStudentId) {
            const s = students.find(x => x.id === selectedStudentId);
            return s ? `${s.name} (${s.admissionNo})` : buyerName;
        }
        return buyerName;
    }, [selectedStudentId, students, buyerName]);

    const handleAddItem = (itemId: string, source: 'stock' | 'store') => {
        const item = source === 'stock' ? stockItems.find(i => i.id === itemId) : storeItems.find(i => i.id === itemId);
        if (!item) return;

        if (selectedItems.some(si => si.stockItemId === itemId)) {
            toast({ title: "Item Already Added", variant: "destructive" });
            return;
        }

        setSelectedItems(prev => [...prev, {
            id: uuidv4(),
            stockItemId: item.id,
            name: item.name,
            quantity: 1,
            unitPrice: 0,
            source
        }]);
    };

    const handleApplySet = (set: StationerySet) => {
        const newItems: StationeryItemRow[] = set.items.map((si: any) => ({
            id: uuidv4(),
            stockItemId: si.itemId,
            name: si.name,
            quantity: si.quantity,
            unitPrice: si.unitPrice,
            source: si.source
        }));
        setSelectedItems(prev => {
            const existingIds = new Set(prev.map(p => p.stockItemId));
            const uniqueNew = newItems.filter(n => !existingIds.has(n.stockItemId));
            return [...prev, ...uniqueNew];
        });
        toast({ title: "Bundle Applied", description: `Added ${newItems.length} components from "${set.name}".` });
    };

    const updateItem = (id: string, field: keyof StationeryItemRow, value: any) => {
        setSelectedItems(prev => prev.map(item => item.id === id ? { ...item, [field]: value } : item));
    };

    const removeItem = (id: string) => {
        setSelectedItems(prev => prev.filter(item => item.id !== id));
    };

    const totalAmount = React.useMemo(() => 
        selectedItems.reduce((sum, item) => sum + (item.quantity * item.unitPrice), 0),
    [selectedItems]);

    const handleFinalizeSale = async () => {
        if (!buyerDisplayName.trim() || selectedItems.length === 0 || totalAmount <= 0) {
            toast({ variant: 'destructive', title: 'Details Required', description: 'Enter buyer name and items with valid prices.' });
            return;
        }

        setIsProcessing(true);
        try {
            const selectedClass = classFees.find(cf => cf.id === manualClassId);
            const classInfo = selectedClass ? ` (Class: ${selectedClass.name}-${selectedClass.section})` : '';

            // 1. Create Receipt Record
            const receiptDateKey = selectedDate || formatLocalDateKey();
            const createdReceiptId = await addStudentReceipt({
                studentId: selectedStudentId || 'WALK_IN',
                receiptNo: manualReceiptNo,
                amount: totalAmount,
                balanceAmount: 0,
                mode: paymentMode as any,
                paymentMode: paymentMode as any,
                receivedOn: new Date().toISOString(),
                receiptDate: receiptDateKey,
                transactionDate: new Date(`${receiptDateKey}T12:00:00`).toISOString(),
                period: 'Stationery Purchase',
                items: selectedItems.map(si => ({
                    headId: si.stockItemId,
                    headName: si.name,
                    dueAmount: si.quantity * si.unitPrice,
                    paidAmount: si.quantity * si.unitPrice
                })),
                narration: `Stationery Sale to ${buyerDisplayName}${classInfo}`
            });

            const txLink = {
                sourceType: 'student_receipt' as const,
                sourceId: createdReceiptId || manualReceiptNo,
                sourceRef: manualReceiptNo,
                transactionDate: receiptDateKey,
                amount: totalAmount,
            };

            // 2. Reduce Stock/Store for each item (strictly linked to the created receipt transaction)
            for (const item of selectedItems) {
                if (item.source === 'stock') {
                    const stockItem = stockItems.find(i => i.id === item.stockItemId);
                    if (stockItem) {
                        await addStockLedgerEntry(stockItem, 'out', item.quantity, `Sale to ${buyerDisplayName}${classInfo} (Rec: ${manualReceiptNo})`, undefined, txLink);
                    }
                } else {
                    const storeItem = storeItems.find(i => i.id === item.stockItemId);
                    if (storeItem) {
                        await addStoreLedgerEntry(storeItem, 'out', item.quantity, `Sale to ${buyerDisplayName}${classInfo} (Rec: ${manualReceiptNo})`, undefined, txLink);
                    }
                }
            }

            toast({ title: 'Sale Finalized', description: `Receipt ${manualReceiptNo} generated and inventory updated.` });
            
            // Reset
            setBuyerName('');
            setManualClassId('');
            setSelectedStudentId(null);
            setSelectedItems([]);
            setManualReceiptNo(`STN${Date.now().toString().slice(-6)}`);
        } catch (e: unknown) {
            toast({ variant: 'destructive', title: 'Error', description: (e instanceof Error ? e.message : String(e)) });
        } finally {
            setIsProcessing(false);
        }
    };

    return (
        <div className="space-y-8 animate-in fade-in duration-500 text-slate-900 pb-20">
            <div className="flex items-center justify-between">
                <div className="space-y-1 text-slate-900">
                    <h1 className="text-3xl font-black tracking-tight">Stationery Hub</h1>
                    <div className="flex items-center gap-2 text-[10px] font-black uppercase text-muted-foreground tracking-widest">
                        <span className="cursor-pointer hover:text-primary" onClick={onBack}>FEES</span> 
                        <ChevronRight className="h-2.5 w-2.5" /> 
                        <span className="text-blue-600">STATIONERY COLLECTION</span>
                    </div>
                </div>
                <Button variant="ghost" size="icon" onClick={onBack} className="rounded-full h-12 w-12 border bg-white shadow-sm text-slate-900">
                    <ArrowLeft className="h-6 w-6" />
                </Button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 text-slate-900">
                <div className="lg:col-span-1 space-y-6">
                    <Card className="rounded-[2.5rem] border-none shadow-xl overflow-hidden bg-white/50 backdrop-blur-sm text-slate-900">
                        <CardHeader className="bg-blue-500 text-white py-6">
                            <CardTitle className="text-lg font-black uppercase tracking-tighter flex items-center gap-2">
                                <ShoppingBag className="h-5 w-5" />
                                Buyer Context
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="p-8 space-y-6 text-slate-900">
                            <div className="space-y-2">
                                <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Lookup Student (Registry)</Label>
                                <Popover open={isSearchOpen} onOpenChange={setIsSearchOpen}>
                                    <PopoverTrigger asChild>
                                        <Button variant="outline" className="w-full justify-between h-12 rounded-2xl bg-white shadow-inner font-bold text-slate-900 border-none">
                                            {selectedStudentId ? students.find(s => s.id === selectedStudentId)?.name : "Find Student..."}
                                            <Search className="h-4 w-4 opacity-50" />
                                        </Button>
                                    </PopoverTrigger>
                                    <PopoverContent className="w-[400px] p-0 rounded-2xl shadow-2xl border-none">
                                        <Command>
                                            <CommandInput placeholder="Type name or ID..." />
                                            <CommandList>
                                                <CommandEmpty>No records found.</CommandEmpty>
                                                <CommandGroup>
                                                    {students.map(s => (
                                                        <CommandItem 
                                                            key={s.id} 
                                                            value={`${s.name} ${s.admissionNo}`}
                                                            onSelect={() => { setSelectedStudentId(s.id); setBuyerName(s.name); setIsSearchOpen(false); }}
                                                            className="cursor-pointer font-bold"
                                                        >
                                                            {s.name} ({s.admissionNo})
                                                        </CommandItem>
                                                    ))}
                                                </CommandGroup>
                                            </CommandList>
                                        </Command>
                                    </PopoverContent>
                                </Popover>
                            </div>

                            <div className="grid gap-2">
                                <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Manual Buyer Name*</Label>
                                <Input 
                                    value={buyerName}
                                    onChange={e => setBuyerName(e.target.value)}
                                    placeholder="Enter name for manual entry..."
                                    className="h-12 rounded-2xl bg-muted/50 border-none font-bold shadow-inner"
                                />
                            </div>

                            <div className="grid gap-2">
                                <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Buyer Class (Manual Entry)</Label>
                                <Select value={manualClassId} onValueChange={setManualClassId}>
                                    <SelectTrigger className="h-12 rounded-2xl bg-muted/50 border-none font-bold text-slate-900 shadow-inner">
                                        <SelectValue placeholder="Select Class..." />
                                    </SelectTrigger>
                                    <SelectContent className="rounded-2xl shadow-2xl">
                                        <SelectItem value="none" className="italic">N/A (General Sale)</SelectItem>
                                        {classFees.map(cf => (
                                            <SelectItem key={cf.id} value={cf.id} className="font-bold">
                                                {cf.name} - {cf.section}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div className="grid gap-2">
                                    <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Sale Date</Label>
                                    <Input type="date" value={selectedDate} onChange={e => setSelectedDate(e.target.value)} className="h-11 rounded-2xl bg-muted/50 border-none font-bold" />
                                </div>
                                <div className="grid gap-2">
                                    <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Receipt No.</Label>
                                    <Input value={manualReceiptNo} onChange={e => setManualReceiptNo(e.target.value)} className="h-11 rounded-2xl bg-muted/50 border-none font-black text-blue-600" />
                                </div>
                            </div>
                        </CardContent>
                    </Card>

                    <Card className="rounded-[2.5rem] border-none shadow-xl overflow-hidden bg-slate-900 text-white">
                        <CardHeader className="py-6 border-b border-white/5">
                            <CardTitle className="text-sm font-black uppercase tracking-widest text-white/40">Settlement Gateway</CardTitle>
                        </CardHeader>
                        <CardContent className="p-8 space-y-6">
                            <div className="flex justify-between items-center bg-white/5 p-4 rounded-2xl border border-white/10">
                                <span className="text-[10px] font-black uppercase tracking-widest text-white/60">Total Value</span>
                                <span className="text-2xl font-black tracking-tighter">{currencyFormatter.format(totalAmount)}</span>
                            </div>
                            
                            <div className="space-y-3">
                                <Label className="text-[10px] font-black uppercase tracking-widest text-white/40 ml-1">Mode of Payment</Label>
                                <div className="grid grid-cols-3 gap-2">
                                    {['Cash', 'UPI', 'Card'].map(mode => (
                                        <Button 
                                            key={mode} 
                                            variant="ghost" 
                                            onClick={() => setPaymentMode(mode as any)}
                                            className={cn(
                                                "h-12 rounded-2xl font-black uppercase text-[10px] tracking-widest border transition-all",
                                                paymentMode === mode ? "bg-blue-600 border-blue-500 text-white shadow-lg" : "bg-white/5 border-white/10 text-white/60 hover:bg-white/10"
                                            )}
                                        >
                                            {mode}
                                        </Button>
                                    ))}
                                </div>
                            </div>

                            <Button 
                                className="w-full h-16 rounded-[2rem] bg-blue-600 hover:bg-blue-700 text-white font-black text-lg shadow-2xl active:scale-95 transition-all gap-3"
                                onClick={handleFinalizeSale}
                                disabled={isProcessing || selectedItems.length === 0}
                            >
                                {isProcessing ? <Loader2 className="h-6 w-6 animate-spin" /> : <Printer className="h-6 w-6" />}
                                FINALIZE & PRINT
                            </Button>
                        </CardContent>
                    </Card>
                </div>

                <div className="lg:col-span-2 space-y-6 text-slate-900">
                    <Card className="rounded-[3rem] border-none shadow-xl overflow-hidden bg-white/50 backdrop-blur-sm text-slate-900">
                        <CardHeader className="bg-muted/20 border-b py-8 px-10 flex flex-row items-center justify-between text-slate-900">
                            <div>
                                <CardTitle className="text-xl font-black">Item Selection Matrix</CardTitle>
                                <CardDescription className="font-medium text-muted-foreground text-slate-900">Select bundled sets or individual items from inventory units.</CardDescription>
                            </div>
                            <div className="flex items-center gap-3">
                                <AddStationerySetDialog />
                                <Popover>
                                    <PopoverTrigger asChild>
                                        <Button className="rounded-2xl font-black bg-slate-900 text-white h-12 shadow-xl px-8 uppercase text-xs gap-2">
                                            <Plus className="h-4 w-4" />
                                            Add Inventory SKU
                                        </Button>
                                    </PopoverTrigger>
                                    <PopoverContent className="w-[450px] p-0 rounded-2xl shadow-2xl border-none">
                                        <Command>
                                            <CommandInput placeholder="Search catalog & sets..." />
                                            <CommandList>
                                                <CommandEmpty>No records found.</CommandEmpty>
                                                <CommandGroup heading="Predefined Bundles (Sets)">
                                                    {stationerySets.map(set => (
                                                        <CommandItem 
                                                            key={set.id} 
                                                            onSelect={() => { handleApplySet(set); }}
                                                            className="cursor-pointer p-4 border-b last:border-0 hover:bg-indigo-50"
                                                        >
                                                            <div className="flex items-center justify-between w-full">
                                                                <div>
                                                                    <p className="font-black text-sm uppercase tracking-tight text-indigo-600">{set.name}</p>
                                                                    <p className="text-[10px] font-bold text-muted-foreground uppercase">{set.items.length} components • {currencyFormatter.format(set.totalAmount)}</p>
                                                                </div>
                                                                <div className="flex items-center gap-2">
                                                                    <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={(e) => { e.stopPropagation(); deleteStationerySet(set.id); }}><Trash2 className="h-4 w-4" /></Button>
                                                                    <ChevronRight className="h-4 w-4 opacity-30" />
                                                                </div>
                                                            </div>
                                                        </CommandItem>
                                                    ))}
                                                </CommandGroup>
                                                <CommandGroup heading="Store Items (Local)">
                                                    {storeItems.filter(i => i.quantity > 0).map(item => (
                                                        <CommandItem 
                                                            key={item.id} 
                                                            onSelect={() => handleAddItem(item.id, 'store')}
                                                            className="cursor-pointer p-4 border-b last:border-0"
                                                        >
                                                            <div className="flex items-center justify-between w-full">
                                                                <div>
                                                                    <p className="font-black text-sm uppercase tracking-tight">{item.name}</p>
                                                                    <p className="text-[10px] font-bold text-muted-foreground uppercase">Store Balance: {item.quantity} {item.unit}</p>
                                                                </div>
                                                                <ChevronRight className="h-4 w-4 opacity-30" />
                                                            </div>
                                                        </CommandItem>
                                                    ))}
                                                </CommandGroup>
                                                <CommandGroup heading="Stock Items (Central)">
                                                    {stockItems.filter(i => i.quantity > 0).map(item => (
                                                        <CommandItem 
                                                            key={item.id} 
                                                            onSelect={() => handleAddItem(item.id, 'stock')}
                                                            className="cursor-pointer p-4 border-b last:border-0"
                                                        >
                                                            <div className="flex items-center justify-between w-full">
                                                                <div>
                                                                    <p className="font-black text-sm uppercase tracking-tight">{item.name}</p>
                                                                    <p className="text-[10px] font-bold text-muted-foreground uppercase">Stock Balance: {item.quantity} {item.unit}</p>
                                                                </div>
                                                                <ChevronRight className="h-4 w-4 opacity-30" />
                                                            </div>
                                                        </CommandItem>
                                                    ))}
                                                </CommandGroup>
                                            </CommandList>
                                        </Command>
                                    </PopoverContent>
                                </Popover>
                            </div>
                        </CardHeader>
                        <CardContent className="p-0 text-slate-900">
                            <Table>
                                <TableHeader className="bg-muted/50 border-none">
                                    <TableRow className="border-none">
                                        <TableHead className="pl-10 text-[10px] font-black uppercase tracking-widest py-4 text-slate-900">Inventory SKU</TableHead>
                                        <TableHead className="text-[10px] font-black uppercase tracking-widest text-center text-slate-900">Unit Price (INR)</TableHead>
                                        <TableHead className="text-[10px] font-black uppercase tracking-widest text-center w-32 text-slate-900">Quantity</TableHead>
                                        <TableHead className="text-right text-[10px] font-black uppercase tracking-widest text-slate-900">Subtotal</TableHead>
                                        <TableHead className="text-right pr-10 text-[10px] font-black uppercase tracking-widest text-slate-900">Action</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {selectedItems.length > 0 ? selectedItems.map((item) => (
                                        <TableRow key={item.id} className="border-muted/50 hover:bg-blue-50/20 transition-all group text-slate-900">
                                            <TableCell className="pl-10 py-6">
                                                <div className="flex items-center gap-3">
                                                    <div className={cn("h-10 w-10 rounded-xl flex items-center justify-center shadow-inner", item.source === 'store' ? "bg-indigo-100 text-indigo-600" : "bg-blue-100 text-blue-600")}>
                                                        {item.source === 'store' ? <Store className="h-5 w-5" /> : <BookOpen className="h-5 w-5" />}
                                                    </div>
                                                    <div>
                                                        <div className="font-black text-sm uppercase tracking-tight">{item.name}</div>
                                                        <span className="text-[8px] font-black uppercase opacity-40">{item.source} Inventory</span>
                                                    </div>
                                                </div>
                                            </TableCell>
                                            <TableCell className="text-center">
                                                <Input 
                                                    type="number" 
                                                    value={item.unitPrice} 
                                                    onChange={e => updateItem(item.id, 'unitPrice', Number(e.target.value))}
                                                    className="h-10 w-28 mx-auto text-center rounded-xl bg-muted/50 border-none font-black shadow-inner"
                                                />
                                            </TableCell>
                                            <TableCell className="text-center">
                                                <Input 
                                                    type="number" 
                                                    value={item.quantity} 
                                                    onChange={e => updateItem(item.id, 'quantity', Number(e.target.value))}
                                                    className="h-10 w-20 mx-auto text-center rounded-xl bg-muted/50 border-none font-black shadow-inner"
                                                />
                                            </TableCell>
                                            <TableCell className="text-right font-black text-sm text-blue-600">
                                                {currencyFormatter.format(item.quantity * item.unitPrice)}
                                            </TableCell>
                                            <TableCell className="text-right pr-10">
                                                <Button variant="ghost" size="icon" className="h-9 w-9 rounded-2xl text-destructive hover:bg-destructive/10" onClick={() => removeItem(item.id)}>
                                                    <Trash2 className="h-4 w-4" />
                                                </Button>
                                            </TableCell>
                                        </TableRow>
                                    )) : (
                                        <TableRow>
                                            <TableCell colSpan={5} className="h-64 text-center text-muted-foreground italic">
                                                No items selected. Use &quot;Bundles&quot; or &quot;Add SKU&quot; to begin.
                                            </TableCell>
                                        </TableRow>
                                    )}
                                </TableBody>
                                {selectedItems.length > 0 && (
                                    <TableFooter className="bg-slate-900 text-white">
                                        <TableRow className="border-none hover:bg-slate-900">
                                            <TableCell colSpan={3} className="pl-10 py-6 font-black uppercase text-[10px] tracking-widest text-white/60 text-right">Aggregate Total</TableCell>
                                            <TableCell className="text-right font-black text-2xl text-blue-400">{currencyFormatter.format(totalAmount)}</TableCell>
                                            <TableCell />
                                        </TableRow>
                                    </TableFooter>
                                )}
                            </Table>
                        </CardContent>
                    </Card>
                </div>
            </div>
        </div>
    );
}
