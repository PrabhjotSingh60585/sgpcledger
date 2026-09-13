'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { 
    Search, 
    PlusCircle, 
    Trash2, 
    Loader2, 
    Camera, 
    Upload, 
    X, 
    FileCheck2, 
    History, 
    Filter,
    ShieldCheck,
    AlertCircle,
    CheckCircle2,
    Eye,
    TrendingUp,
    TrendingDown,
    Landmark,
    Printer
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { format, isValid, parseISO } from 'date-fns';
import { cn } from '@/lib/utils';
import Image from 'next/image';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import type { Cheque } from '@/lib/types';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { hasPermission } from '@/lib/permission-presets';

const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 0,
});

function AddChequeDialog() {
    const { addCheque, parties, currentUser } = useData();
    const { toast } = useToast();
    const [open, setOpen] = React.useState(false);
    const [isSaving, setIsSaving] = React.useState(false);
    const fileInputRef = React.useRef<HTMLInputElement>(null);
    const videoRef = React.useRef<HTMLVideoElement>(null);
    const [showCamera, setShowCamera] = React.useState(false);

    const [form, setForm] = React.useState({
        type: 'Inbound' as 'Inbound' | 'Outbound',
        chequeNo: '',
        date: new Date().toISOString().split('T')[0],
        amount: '',
        partyId: '',
        bankName: '',
        status: 'Pending' as any,
        image: null as any
    });

    const stopCamera = React.useCallback(() => {
        if (videoRef.current && videoRef.current.srcObject) {
            (videoRef.current.srcObject as MediaStream).getTracks().forEach(track => track.stop());
            videoRef.current.srcObject = null;
        }
        setShowCamera(false);
    }, []);

    const handleCapture = () => {
        if (videoRef.current) {
            const canvas = document.createElement('canvas');
            canvas.width = videoRef.current.videoWidth;
            canvas.height = videoRef.current.videoHeight;
            canvas.getContext('2d')?.drawImage(videoRef.current, 0, 0);
            setForm(prev => ({ ...prev, image: { url: canvas.toDataURL('image/jpeg'), fileName: `cheque-${Date.now()}.jpg`, fileType: 'image/jpeg' } }));
            stopCamera();
        }
    };

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = (event) => {
                setForm(prev => ({ ...prev, image: { url: event.target?.result as string, fileName: file.name, fileType: file.type } }));
            };
            reader.readAsDataURL(file);
        }
    };

    const handleSubmit = async () => {
        if (!form.chequeNo || !form.amount || !form.bankName) {
            toast({ variant: 'destructive', title: 'Details Missing' });
            return;
        }
        setIsSaving(true);
        try {
            await addCheque({
                type: form.type,
                chequeNo: form.chequeNo,
                date: new Date(form.date).toISOString(),
                amount: Number(form.amount),
                partyId: form.partyId,
                bankName: form.bankName,
                status: form.status,
                image: form.image || undefined,
            });
            toast({ title: "Success", description: "Cheque record added to register." });
            setOpen(false);
            setForm({ type: 'Inbound', chequeNo: '', date: new Date().toISOString().split('T')[0], amount: '', partyId: '', bankName: '', status: 'Pending', image: null });
        } finally { setIsSaving(false); }
    };

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                <Button className="rounded-2xl font-black h-12 px-8 shadow-xl bg-primary text-white active:scale-95 transition-all">
                    <PlusCircle className="mr-2 h-4 w-4" /> Record New Cheque
                </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-2xl rounded-[3rem] border-none shadow-2xl p-0 overflow-hidden text-slate-900">
                <DialogHeader className="p-8 bg-primary/5 border-b">
                    <DialogTitle className="text-2xl font-black">Cheque Log Wizard</DialogTitle>
                    <DialogDescription className="font-medium text-slate-600">Maintain a digital specimen and metadata for institutional cheques.</DialogDescription>
                </DialogHeader>
                <div className="p-8 space-y-6">
                    <div className="grid grid-cols-2 gap-4">
                        <div className="grid gap-2">
                            <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Log Category</Label>
                            <Select value={form.type} onValueChange={(v: any) => setForm({ ...form, type: v })}>
                                <SelectTrigger className="h-11 rounded-2xl bg-muted/50 border-none font-bold shadow-inner text-slate-900"><SelectValue /></SelectTrigger>
                                <SelectContent className="rounded-2xl shadow-2xl">
                                    <SelectItem value="Inbound" className="font-bold">Inbound (Received)</SelectItem>
                                    <SelectItem value="Outbound" className="font-bold">Outbound (Issued)</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="grid gap-2">
                            <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Cheque Number*</Label>
                            <Input value={form.chequeNo} onChange={e => setForm({ ...form, chequeNo: e.target.value })} placeholder="6-digit number" className="h-11 rounded-2xl bg-muted/50 border-none font-black shadow-inner" />
                        </div>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                        <div className="grid gap-2">
                            <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Instrument Date*</Label>
                            <Input type="date" value={form.date} onChange={e => setForm({ ...form, date: e.target.value })} className="h-11 rounded-2xl bg-muted/50 border-none font-bold shadow-inner" />
                        </div>
                        <div className="grid gap-2">
                            <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Amount (INR)*</Label>
                            <Input type="number" value={form.amount} onChange={e => setForm({ ...form, amount: e.target.value })} className="h-11 rounded-2xl bg-primary/5 border-none font-black text-primary text-lg" />
                        </div>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                         <div className="grid gap-2">
                            <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Issuing Bank</Label>
                            <Input value={form.bankName} onChange={e => setForm({ ...form, bankName: e.target.value })} placeholder="e.g., SBI, HDFC" className="h-11 rounded-2xl bg-muted/50 border-none font-bold" />
                        </div>
                        <div className="grid gap-2">
                            <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Entity/Party</Label>
                            <Select value={form.partyId} onValueChange={(v: any) => setForm({ ...form, partyId: v })}>
                                <SelectTrigger className="h-11 rounded-2xl bg-muted/50 border-none font-bold text-slate-900"><SelectValue placeholder="Select Party..." /></SelectTrigger>
                                <SelectContent className="rounded-2xl">
                                    {parties.map(p => <SelectItem key={p.id} value={p.id} className="font-bold">{p.name}</SelectItem>)}
                                </SelectContent>
                            </Select>
                        </div>
                    </div>

                    <div className="space-y-3">
                        <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Cheque Specimen (Visual Evidence)</Label>
                        <div className="flex gap-3">
                            <Button variant="outline" className="flex-1 h-12 rounded-2xl font-black uppercase text-[10px] gap-2 border-primary/20 text-primary" onClick={() => fileInputRef.current?.click()}><Upload className="h-4 w-4" /> Upload Scan</Button>
                            <Button variant="outline" className="flex-1 h-12 rounded-2xl font-black uppercase text-[10px] gap-2 border-primary/20 text-primary" onClick={async () => {
                                try {
                                    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
                                    setShowCamera(true);
                                    setTimeout(() => { if (videoRef.current) videoRef.current.srcObject = stream; }, 100);
                                } catch (e) { toast({ variant: 'destructive', title: 'Camera Error' }); }
                            }}><Camera className="h-4 w-4" /> Take Photo</Button>
                        </div>
                        <input type="file" ref={fileInputRef} className="hidden" accept="image/*" onChange={handleFileChange} />
                        {form.image && (
                            <div className="relative group w-48 h-24 mt-4 rounded-xl overflow-hidden border-4 border-white shadow-xl mx-auto">
                                <Image src={form.image.url} alt="Specimen" fill className="object-cover" />
                                <Button variant="destructive" size="icon" className="absolute top-1 right-1 h-6 w-6 rounded-md opacity-0 group-hover:opacity-100" onClick={() => setForm({ ...form, image: null })}><X className="h-3 w-3" /></Button>
                            </div>
                        )}
                    </div>
                </div>

                {showCamera && (
                    <div className="fixed inset-0 bg-black/80 z-[100] flex items-center justify-center p-4 backdrop-blur-sm text-slate-900">
                        <div className="bg-background p-6 rounded-[2.5rem] space-y-4 w-full max-w-lg shadow-2xl">
                            <h3 className="text-xl font-black text-slate-900">Audit Lens</h3>
                            <video ref={videoRef} className="w-full aspect-[3/1] rounded-2xl bg-black object-cover" autoPlay muted playsInline />
                            <div className="flex gap-3">
                                <Button className="flex-1 h-12 rounded-2xl font-bold" onClick={handleCapture}>Snap Specimen</Button>
                                <Button className="flex-1 h-12 rounded-2xl font-bold" variant="outline" onClick={stopCamera}>Cancel</Button>
                            </div>
                        </div>
                    </div>
                )}

                <DialogFooter className="p-8 bg-muted/5 border-t gap-3">
                    <Button variant="ghost" className="rounded-xl font-bold px-8 h-12" onClick={() => setOpen(false)}>Discard</Button>
                    <Button className="rounded-xl font-black px-12 h-12 shadow-xl bg-primary text-white" onClick={handleSubmit} disabled={isSaving}>
                        {isSaving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <ShieldCheck className="h-4 w-4 mr-2" />}
                        Record Cheque
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

export function ChequeRegisterClient() {
    const { cheques, parties, getEntityName, deleteCheque, updateCheque, isLoading, currentUserRole, selectedUserIdForAdmin, setSelectedUserIdForAdmin, safeNonAdminUsers, currentUserProfile } = useData();
    const [activeTab, setActiveTab] = React.useState('all');
    const [searchQuery, setSearchQuery] = React.useState('');
    const { toast } = useToast();

    const effectiveRole = currentUserRole || currentUserProfile?.role || 'user';
    const isAdmin = effectiveRole === 'admin';
    const isBranch = effectiveRole === 'branch';
    const canManageCheques = isAdmin || isBranch || hasPermission('canManageCheques', effectiveRole, currentUserProfile?.assignedDuties);

    const filteredCheques = React.useMemo(() => {
        let list = [...(cheques || [])];
        if (activeTab !== 'all') {
            list = list.filter(c => c.type === (activeTab === 'inbound' ? 'Inbound' : 'Outbound'));
        }
        if (searchQuery) {
            const q = searchQuery.toLowerCase();
            list = list.filter(c => 
                c.chequeNo.toLowerCase().includes(q) || 
                c.bankName.toLowerCase().includes(q) || 
                getEntityName(c.partyId).toLowerCase().includes(q)
            );
        }
        return list.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    }, [cheques, activeTab, searchQuery, getEntityName]);

    const stats = React.useMemo(() => {
        const inbound = filteredCheques.filter(c => c.type === 'Inbound').reduce((s, c) => s + c.amount, 0);
        const outbound = filteredCheques.filter(c => c.type === 'Outbound').reduce((s, c) => s + c.amount, 0);
        return { inbound, outbound, count: filteredCheques.length };
    }, [filteredCheques]);

    const handleStatusUpdate = async (id: string, status: Cheque['status']) => {
        try {
            await updateCheque(id, { status });
            toast({ title: "Status Synchronized", description: `Instrument status updated to ${status}.` });
        } catch (e) { toast({ variant: 'destructive', title: 'Error' }); }
    };

    return (
        <div className="space-y-10 animate-in fade-in duration-500 max-w-[1600px] mx-auto text-slate-900">
            <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-8">
                <div className="space-y-1">
                    <div className="flex items-center gap-2 text-primary font-black uppercase tracking-[0.2em] text-[10px]">
                        <FileCheck2 className="h-3 w-3" />
                        Instrument Registry
                    </div>
                    <h1 className="text-4xl font-black tracking-tighter md:text-5xl lg:text-6xl text-slate-900 dark:text-slate-50">
                        Cheque Register
                    </h1>
                    <p className="text-muted-foreground font-medium text-lg">Digital audit journal for inbound and outbound clearing instruments.</p>
                </div>
                
                <div className="flex flex-wrap items-center gap-4 bg-white dark:bg-slate-900 p-4 rounded-[2.5rem] border shadow-xl text-slate-900">
                    {isAdmin && (
                        <div className="grid gap-1.5 px-2">
                            <Label className="text-[10px] font-black uppercase text-muted-foreground tracking-widest ml-1">Branch Scope</Label>
                            <Select value={selectedUserIdForAdmin || 'all-users'} onValueChange={(val) => setSelectedUserIdForAdmin(val === 'all-users' ? null : val)}>
                                <SelectTrigger className="w-[200px] border-none bg-muted/50 rounded-2xl font-bold h-10 text-slate-900"><SelectValue placeholder="All Branches" /></SelectTrigger>
                                <SelectContent className="rounded-2xl shadow-2xl">
                                    <SelectItem value="all-users" className="font-bold text-primary italic">Global View (All)</SelectItem>
                                    {safeNonAdminUsers.map(user => <SelectItem key={user.uid} value={user.uid}>{user.displayName || user.email}</SelectItem>)}
                                </SelectContent>
                            </Select>
                        </div>
                    )}
                    <div className="grid gap-1.5 px-2 border-l">
                        <Label className="text-[10px] font-black uppercase text-muted-foreground tracking-widest ml-1">Instrument Finder</Label>
                        <div className="relative">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                            <Input placeholder="Cheque No, Bank, or Party..." className="pl-10 border-none bg-muted/50 rounded-xl h-10 text-xs font-bold w-64 shadow-inner" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} />
                        </div>
                    </div>
                    <div className="pl-2 border-l">
                        {!isAdmin && canManageCheques && <AddChequeDialog />}
                    </div>
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <Card className="rounded-[2.5rem] border-none shadow-xl bg-gradient-to-br from-green-50 to-white text-green-900 overflow-hidden relative group">
                    <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:scale-110 transition-transform"><TrendingUp className="h-12 w-12" /></div>
                    <CardHeader className="pb-2"><CardTitle className="text-[10px] font-black uppercase tracking-widest text-green-700">Total Inbound Value</CardTitle></CardHeader>
                    <CardContent><div className="text-3xl font-black tracking-tighter">{currencyFormatter.format(stats.inbound)}</div><p className="text-[10px] font-bold text-green-600/40 mt-1 uppercase">Received instruments in scope</p></CardContent>
                </Card>
                <Card className="rounded-[2.5rem] border-none shadow-xl bg-gradient-to-br from-red-50 to-white text-red-900 overflow-hidden relative group">
                    <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:scale-110 transition-transform"><TrendingDown className="h-12 w-12" /></div>
                    <CardHeader className="pb-2"><CardTitle className="text-[10px] font-black uppercase tracking-widest text-red-700">Total Outbound Value</CardTitle></CardHeader>
                    <CardContent><div className="text-3xl font-black tracking-tighter">{currencyFormatter.format(stats.outbound)}</div><p className="text-[10px] font-bold text-red-600/40 mt-1 uppercase">Issued payments in scope</p></CardContent>
                </Card>
                <Card className="rounded-[2.5rem] border-none shadow-xl bg-white dark:bg-slate-900 overflow-hidden group">
                    <CardHeader className="pb-2"><CardTitle className="text-[10px] font-black uppercase tracking-widest text-primary/70 flex items-center gap-2"><Landmark className="h-3 w-3 text-primary" /> Active Journal</CardTitle></CardHeader>
                    <CardContent><div className="text-3xl font-black tracking-tighter text-slate-900 dark:text-white">{stats.count} Items</div><p className="text-[10px] font-bold text-muted-foreground mt-1 uppercase">Log entries for selected filters</p></CardContent>
                </Card>
            </div>

            <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full space-y-10">
                <div className="relative">
                    <div className="absolute top-1/2 left-0 w-full h-px bg-muted -translate-y-1/2 -z-10" />
                    <TabsList className="bg-transparent h-auto w-full flex justify-center gap-6 p-0">
                        {['all', 'inbound', 'outbound'].map(tab => (
                            <TabsTrigger 
                                key={tab} value={tab}
                                className="flex-1 max-w-[200px] flex flex-col items-center gap-2 bg-white dark:bg-slate-900 border-2 p-4 rounded-2xl transition-all duration-300 shadow-sm data-[state=active]:border-primary data-[state=active]:bg-primary/5 data-[state=active]:shadow-md data-[state=active]:-translate-y-1"
                            >
                                <span className="text-[10px] font-black uppercase tracking-widest">{tab.toUpperCase()} JOURNAL</span>
                            </TabsTrigger>
                        ))}
                    </TabsList>
                </div>

                <TabsContent value={activeTab} className="m-0 focus-visible:ring-0">
                    <Card className="rounded-[3rem] border-none shadow-2xl overflow-hidden bg-white/50 backdrop-blur-sm text-slate-900">
                        <CardHeader className="bg-muted/20 border-b py-6 flex-row items-center justify-between text-slate-900">
                            <div><CardTitle className="text-xl font-black">Instrument Registry Journal</CardTitle><CardDescription className="text-sm font-medium">Verified historical log of all institutional cheques.</CardDescription></div>
                        </CardHeader>
                        <CardContent className="p-0 text-slate-900">
                            <Table>
                                <TableHeader className="bg-muted/50 border-none text-slate-900">
                                    <TableRow className="border-none">
                                        <TableHead className="pl-8 text-[10px] font-black uppercase tracking-widest py-4 text-slate-900">Date</TableHead>
                                        <TableHead className="text-[10px] font-black uppercase tracking-widest text-slate-900">Cheque No.</TableHead>
                                        <TableHead className="text-[10px] font-black uppercase tracking-widest text-slate-900">Issuing Bank</TableHead>
                                        <TableHead className="text-[10px] font-black uppercase tracking-widest text-slate-900">Recipient/Entity</TableHead>
                                        <TableHead className="text-[10px] font-black uppercase tracking-widest text-right text-slate-900">Amount</TableHead>
                                        <TableHead className="text-[10px] font-black uppercase tracking-widest text-center text-slate-900">Status</TableHead>
                                        <TableHead className="text-[10px] font-black uppercase tracking-widest text-center text-slate-900">Specimen</TableHead>
                                        <TableHead className="text-right pr-8 text-[10px] font-black uppercase tracking-widest text-slate-900">Action</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {filteredCheques.length > 0 ? filteredCheques.map(cheque => (
                                        <TableRow key={cheque.id} className="border-muted/50 hover:bg-primary/5 transition-all text-slate-900">
                                            <TableCell className="pl-8 font-bold text-xs">{format(new Date(cheque.date), 'dd/MM/yyyy')}</TableCell>
                                            <TableCell className="font-mono text-[11px] font-black text-primary">{cheque.chequeNo}</TableCell>
                                            <TableCell className="font-black text-xs uppercase tracking-tight text-slate-700">{cheque.bankName}</TableCell>
                                            <TableCell><Badge variant="outline" className="text-[9px] font-black uppercase border-primary/20 text-primary">{getEntityName(cheque.partyId)}</Badge></TableCell>
                                            <TableCell className={cn("text-right font-black text-sm", cheque.type === 'Inbound' ? 'text-green-600' : 'text-red-600')}>{currencyFormatter.format(cheque.amount)}</TableCell>
                                            <TableCell className="text-center">
                                                <Select value={cheque.status} onValueChange={(v: any) => handleStatusUpdate(cheque.id, v)} disabled={!canManageCheques}>
                                                    <SelectTrigger className="h-7 w-28 rounded-full border-none shadow-sm font-black text-[9px] uppercase mx-auto">
                                                        <SelectValue />
                                                    </SelectTrigger>
                                                    <SelectContent className="rounded-xl shadow-2xl">
                                                        <SelectItem value="Pending" className="text-amber-600 font-bold">Pending</SelectItem>
                                                        <SelectItem value="Cleared" className="text-green-600 font-bold">Cleared</SelectItem>
                                                        <SelectItem value="Bounced" className="text-red-600 font-bold">Bounced</SelectItem>
                                                        <SelectItem value="Cancelled" className="text-slate-500 font-bold">Cancelled</SelectItem>
                                                    </SelectContent>
                                                </Select>
                                            </TableCell>
                                            <TableCell className="text-center">
                                                {cheque.image ? (
                                                    <Dialog>
                                                        <DialogTrigger asChild><Button variant="ghost" size="icon" className="h-10 w-16 p-1 border rounded-lg hover:bg-primary/5 transition-all group overflow-hidden"><Image src={cheque.image.url} alt="C" width={64} height={32} className="object-cover group-hover:scale-110 transition-transform" /></Button></DialogTrigger>
                                                        <DialogContent className="max-w-3xl rounded-[2.5rem] border-none shadow-2xl p-0 overflow-hidden">
                                                            <div className="relative w-full aspect-[2/1] bg-slate-900 flex items-center justify-center">
                                                                <Image src={cheque.image.url} alt="Cheque Specimen" fill className="object-contain" />
                                                            </div>
                                                            <div className="p-6 bg-white border-t flex items-center justify-between">
                                                                <div className="flex items-center gap-4">
                                                                    <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shadow-inner"><FileCheck2 className="h-5 w-5" /></div>
                                                                    <div><p className="font-black text-sm uppercase tracking-tight">Instrument: {cheque.chequeNo}</p><p className="text-[10px] font-bold text-muted-foreground uppercase">{cheque.bankName}</p></div>
                                                                </div>
                                                                <Button variant="outline" className="rounded-xl font-bold gap-2" onClick={() => {
                                                                    const win = window.open();
                                                                    win?.document.write(`<iframe src="${cheque.image!.url}" frameborder="0" style="border:0; top:0px; left:0px; bottom:0px; right:0px; width:100%; height:100%;" allowfullscreen></iframe>`);
                                                                }}><Printer className="h-4 w-4" /> Export Specimen</Button>
                                                            </div>
                                                        </DialogContent>
                                                    </Dialog>
                                                ) : <span className="text-[8px] font-black uppercase opacity-20 italic">No Specimen</span>}
                                            </TableCell>
                                            <TableCell className="text-right pr-8">
                                                {canManageCheques && (
                                                    <AlertDialog>
                                                        <AlertDialogTrigger asChild><Button variant="ghost" size="icon" className="h-8 w-8 rounded-full text-destructive hover:bg-destructive/10" disabled={isAdmin}><Trash2 className="h-4 w-4" /></Button></AlertDialogTrigger>
                                                        <AlertDialogContent className="rounded-3xl border-none shadow-2xl text-slate-900">
                                                            <AlertDialogHeader><AlertDialogTitle className="text-xl font-black">Archive Instrument?</AlertDialogTitle><AlertDialogDescription className="font-medium text-sm">This will permanently remove the record for cheque <b>{cheque.chequeNo}</b> from the branch hub.</AlertDialogDescription></AlertDialogHeader>
                                                            <AlertDialogFooter><AlertDialogCancel className="rounded-2xl font-bold">Cancel</AlertDialogCancel><AlertDialogAction onClick={() => deleteCheque(cheque.id)} className="rounded-2xl font-black bg-destructive text-white border-none shadow-lg">Confirm Delete</AlertDialogAction></AlertDialogFooter>
                                                        </AlertDialogContent>
                                                    </AlertDialog>
                                                )}
                                            </TableCell>
                                        </TableRow>
                                    )) : (
                                        <TableRow><TableCell colSpan={8} className="h-64 text-center text-muted-foreground italic font-medium">No instruments identified for this context.</TableCell></TableRow>
                                    )}
                                </TableBody>
                            </Table>
                        </CardContent>
                    </Card>
                </TabsContent>
            </Tabs>
        </div>
    );
}