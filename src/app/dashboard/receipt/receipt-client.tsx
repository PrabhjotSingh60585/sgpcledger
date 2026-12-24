'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format, subDays } from 'date-fns';
import { MailOpen, PlusCircle, Search, Download, Eye, Trash2, FileText, ExternalLink, RefreshCw, Mail, Lock, Settings2, AlertTriangle, CheckCircle2, Power, Inbox, TrendingUp, Zap, Globe, LayoutGrid } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { UploadReceiptDialog } from './upload-receipt-dialog';
import { isPdf, openDocument } from '@/lib/utils';
import Image from 'next/image';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { syncGmailReceiptsAction } from '@/app/actions';
import { AuthorizeGmailDialog } from './authorize-gmail-dialog';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import Link from 'next/link';
import { cn } from '@/lib/utils';

import { Switch } from '@/components/ui/switch';
import { ShieldCheck } from 'lucide-react';

export function ReceiptClient() {
  const { receiptLetters, deleteReceiptLetter, addReceiptLetter, disconnectGmail, isLoading, currentUserRole, getUserName, setSelectedUserIdForAdmin, selectedUserIdForAdmin, safeNonAdminUsers, currentUserProfile } = useData();
  const [searchQuery, setSearchQuery] = React.useState('');
  const [isSyncing, setIsSyncing] = React.useState(false);
  const [authDialogOpen, setAuthDialogOpen] = React.useState(false);
  const [showApiError, setShowApiError] = React.useState(false);
  const [showDisconnectConfirm, setShowDisconnectConfirm] = React.useState(false);
  const [ignoreNoReply, setIgnoreNoReply] = React.useState(true);
  const { toast } = useToast();

  const [syncStartDate, setSyncStartDate] = React.useState(format(subDays(new Date(), 7), 'yyyy-MM-dd'));
  const [syncEndDate, setSyncEndDate] = React.useState(format(new Date(), 'yyyy-MM-dd'));

  const isAdmin = currentUserRole === 'admin';
  const isGmailAuthorized = currentUserProfile?.gmailAuthorized;

  const filteredLetters = React.useMemo(() => {
    let list = [...(receiptLetters || [])];
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      list = list.filter(l => 
        l.receiptNo.toLowerCase().includes(q) || 
        l.sender.toLowerCase().includes(q) || 
        l.subject.toLowerCase().includes(q)
      );
    }
    return list.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [receiptLetters, searchQuery]);

  const handleDelete = async (id: string) => {
    try {
      await deleteReceiptLetter(id);
      toast({ title: 'Deleted', description: 'Receipt record removed from register.' });
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Error', description: (e instanceof Error ? e.message : String(e)) });
    }
  };

  const handleGmailSync = async () => {
    if (!isGmailAuthorized) {
        setAuthDialogOpen(true);
        return;
    }
    setIsSyncing(true);
    setShowApiError(false);
    try {
        const accessToken = currentUserProfile?.gmailAccessToken;
        if (!accessToken) { setAuthDialogOpen(true); setIsSyncing(false); return; }
        const { data, error } = await syncGmailReceiptsAction({ 
            accessToken, 
            startDate: syncStartDate, 
            endDate: syncEndDate,
            ignoreNoReply
        });
        if (error) {
            if (error.includes('Gmail API access denied')) setShowApiError(true);
            throw new Error(error);
        }
        
        if (Array.isArray(data)) {
            let count = 0;
            for (const item of data) {
                if (item && item.isReceipt) {
                    await addReceiptLetter({
                        receiptNo: item.receiptNo || `REC/${new Date().getFullYear()}/SYNC`,
                        date: new Date(item.date).toISOString(),
                        sender: item.sender,
                        subject: item.subject,
                        notes: `Synced from Gmail: ${syncStartDate} to ${syncEndDate}.`,
                        fileUrl: 'https://placehold.co/600x400/png?text=Gmail+Metadata+Logged',
                        fileName: 'gmail_correspondence.png',
                        fileType: 'image/png'
                    });
                    count++;
                }
            }
            if (count > 0) {
                toast({ title: "Sync Successful", description: `${count} new receipt(s) logged.` });
            } else {
                toast({ title: "No New Receipts", description: "No matching correspondence found in this range." });
            }
        } else if (data && (data as any).isReceipt) {
            const single = data as any;
            await addReceiptLetter({
                receiptNo: single.receiptNo || `REC/${new Date().getFullYear()}/SYNC`,
                date: new Date(single.date).toISOString(),
                sender: single.sender,
                subject: single.subject,
                notes: `Synced from Gmail: ${syncStartDate} to ${syncEndDate}.`,
                fileUrl: 'https://placehold.co/600x400/png?text=Gmail+Metadata+Logged',
                fileName: 'gmail_correspondence.png',
                fileType: 'image/png'
            });
            toast({ title: "Sync Successful", description: `New receipt from ${single.sender} logged.` });
        } else {
            toast({ title: "No New Receipts", description: "No matching correspondence found in this range." });
        }
    } catch (error: unknown) {
        if ((error instanceof Error ? error.message : String(error)) && (error instanceof Error ? error.message : String(error)).includes('GMAIL_TOKEN_EXPIRED')) {
            disconnectGmail();
            toast({
                variant: 'destructive',
                title: 'Gmail Session Expired',
                description: 'Your Google Access Token has expired. Please connect again.'
            });
            setAuthDialogOpen(true);
        } else {
            toast({ variant: 'destructive', title: "Sync Error", description: (error instanceof Error ? error.message : String(error)) });
        }
    } finally { setIsSyncing(false); }
  };

  return (
    <div className="space-y-10 animate-in fade-in duration-500 max-w-[1600px] mx-auto">
      <AuthorizeGmailDialog open={authDialogOpen} onOpenChange={setAuthDialogOpen} />
      
      <AlertDialog open={showDisconnectConfirm} onOpenChange={setShowDisconnectConfirm}>
        <AlertDialogContent className="rounded-3xl border-none shadow-2xl">
          <AlertDialogHeader><AlertDialogTitle className="text-xl font-black">Disconnect Gmail Account?</AlertDialogTitle><AlertDialogDescription className="font-medium">This will unlink your Google account from the Institutional Ledger. Automated sync will be disabled.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel className="rounded-2xl font-bold">Cancel</AlertDialogCancel><AlertDialogAction onClick={disconnectGmail} className="rounded-2xl font-bold bg-destructive text-white shadow-lg">Disconnect Hub</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-8">
        <div className="space-y-1">
            <div className="flex items-center gap-2 text-primary font-black uppercase tracking-[0.2em] text-[10px]">
                <Inbox className="h-3 w-3" />
                SGPC Ledger Institutional Communication & Official DAK Registry
            </div>
            <div className="flex items-center gap-3">
              <h1 className="text-4xl font-black tracking-tighter md:text-5xl lg:text-6xl text-slate-900 dark:text-slate-50">
                  Inward DAK Registry
              </h1>
              <Badge className="bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 text-xs font-bold">ਆਮਦ ਡਾਕ ਰਜਿਸਟਰ</Badge>
            </div>
            <p className="text-muted-foreground font-medium text-lg">Central diary for official incoming letters, ministerial orders, and inbound mail.</p>
        </div>
        
        <div className="flex flex-wrap items-center gap-4 bg-white dark:bg-slate-900 p-4 rounded-[2.5rem] border shadow-xl">
            {isAdmin && (
                <div className="grid gap-1.5 px-2">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground tracking-widest ml-1">Branch View</Label>
                    <Select value={selectedUserIdForAdmin || 'all-users'} onValueChange={(val) => setSelectedUserIdForAdmin(val === 'all-users' ? null : val)}>
                        <SelectTrigger className="w-[200px] border-none bg-muted/50 rounded-2xl font-bold h-10"><SelectValue placeholder="All Branches" /></SelectTrigger>
                        <SelectContent className="rounded-2xl shadow-2xl">
                            <SelectItem value="all-users" className="font-bold text-primary">Consolidated View (All)</SelectItem>
                            {safeNonAdminUsers.map(user => <SelectItem key={user.uid} value={user.uid}>{user.displayName || user.email}</SelectItem>)}
                        </SelectContent>
                    </Select>
                </div>
            )}
            <div className="grid gap-1.5 px-2 border-l">
                <Label className="text-[10px] font-black uppercase text-muted-foreground tracking-widest ml-1">Universal Find</Label>
                <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input placeholder="Receipt No or Sender..." className="pl-10 border-none bg-muted/50 rounded-xl h-10 text-xs font-bold w-64 shadow-inner" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} />
                </div>
            </div>
            <div className="pl-2 border-l">
                <UploadReceiptDialog />
            </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <Card className="rounded-[2.5rem] border-none shadow-xl bg-slate-900 text-white overflow-hidden relative group">
                    <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:scale-110 transition-transform"><Inbox className="h-12 w-12" /></div>
                    <CardHeader className="pb-2"><CardTitle className="text-[10px] font-black uppercase tracking-widest text-white/60">Total Receipts</CardTitle></CardHeader>
                    <CardContent><div className="text-3xl font-black tracking-tighter">{filteredLetters.length} Records</div><p className="text-[10px] font-bold text-white/40 mt-1 uppercase">Institutional inbound total</p></CardContent>
                </Card>
                <Card className="rounded-[2.5rem] border-none shadow-xl bg-white dark:bg-slate-900 overflow-hidden group">
                    <CardHeader className="pb-2"><CardTitle className="text-[10px] font-black uppercase tracking-widest text-muted-foreground flex items-center gap-2"><Globe className="h-3 w-3 text-primary" /> Gmail Gateway</CardTitle></CardHeader>
                    <CardContent><div className="text-2xl font-black tracking-tighter text-slate-900">{isGmailAuthorized ? 'Live Connector' : 'Unlinked'}</div><p className="text-[10px] font-bold text-muted-foreground mt-1 uppercase">Cloud sync status</p></CardContent>
                </Card>
            </div>

            <Card className="rounded-[3rem] border-none shadow-2xl overflow-hidden">
                <CardHeader className="bg-muted/30 border-b py-6">
                    <CardTitle className="text-xl font-black">Registry Journal</CardTitle>
                    <CardDescription className="text-sm font-medium">Comprehensive audit log of all correspondence and documents received.</CardDescription>
                </CardHeader>
                <CardContent className="p-0">
                    <Table>
                        <TableHeader className="bg-muted/50">
                            <TableRow className="border-none">
                                <TableHead className="pl-8 text-[10px] font-black uppercase tracking-widest">Receipt No</TableHead>
                                <TableHead className="text-[10px] font-black uppercase tracking-widest text-center">Date</TableHead>
                                <TableHead className="text-[10px] font-black uppercase tracking-widest">Sender</TableHead>
                                <TableHead className="text-[10px] font-black uppercase tracking-widest">Subject</TableHead>
                                <TableHead className="text-[10px] font-black uppercase tracking-widest">Evidence</TableHead>
                                <TableHead className="text-right pr-8 text-[10px] font-black uppercase tracking-widest">Actions</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {filteredLetters.length > 0 ? (
                                filteredLetters.map(letter => {
                                    const pdf = isPdf(letter.fileUrl, letter.fileName, letter.fileType);
                                    return (
                                        <TableRow key={letter.id} className="border-muted/50 hover:bg-muted/20 transition-all">
                                            <TableCell className="pl-8 font-mono text-[10px] font-black text-primary uppercase">{letter.receiptNo}</TableCell>
                                            <TableCell className="text-center font-bold text-xs">{format(new Date(letter.date), 'dd/MM/yy')}</TableCell>
                                            <TableCell className="font-black text-xs uppercase tracking-tight truncate max-w-[150px]">{letter.sender}</TableCell>
                                            <TableCell className="max-w-[200px] truncate text-muted-foreground text-[11px] font-medium">{letter.subject}</TableCell>
                                            <TableCell>
                                                <Button variant="ghost" size="sm" className="h-8 gap-2 hover:bg-primary/5 rounded-xl border border-transparent hover:border-primary/10" onClick={() => openDocument(letter.fileUrl)}>
                                                    {pdf ? <FileText className="h-4 w-4 text-primary/60" /> : <div className="h-6 w-6 relative overflow-hidden rounded-md border"><Image src={letter.fileUrl} fill alt="P" className="object-cover" /></div>}
                                                    <span className="text-[9px] font-black uppercase tracking-tighter truncate max-w-[60px]">{letter.fileName}</span>
                                                </Button>
                                            </TableCell>
                                            <TableCell className="text-right pr-8">
                                                <div className="flex items-center justify-end gap-2">
                                                    <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full hover:bg-primary/10 text-primary" onClick={() => openDocument(letter.fileUrl)}><ExternalLink className="h-4 w-4" /></Button>
                                                    <AlertDialog>
                                                        <AlertDialogTrigger asChild><Button variant="ghost" size="icon" className="h-8 w-8 rounded-full text-destructive hover:bg-destructive/10"><Trash2 className="h-4 w-4" /></Button></AlertDialogTrigger>
                                                        <AlertDialogContent className="rounded-3xl border-none shadow-2xl">
                                                            <AlertDialogHeader><AlertDialogTitle className="text-xl font-black">Archive Receipt?</AlertDialogTitle><AlertDialogDescription className="font-medium text-sm">This will permanently remove <b>{letter.receiptNo}</b> and its attached document from the registry.</AlertDialogDescription></AlertDialogHeader>
                                                            <AlertDialogFooter><AlertDialogCancel className="rounded-2xl font-bold">Cancel</AlertDialogCancel><AlertDialogAction onClick={() => handleDelete(letter.id)} className="rounded-2xl font-bold bg-destructive text-white border-none shadow-lg">Delete Permanently</AlertDialogAction></AlertDialogFooter>
                                                        </AlertDialogContent>
                                                    </AlertDialog>
                                                </div>
                                            </TableCell>
                                        </TableRow>
                                    );
                                })
                            ) : (
                                <TableRow><TableCell colSpan={isAdmin ? 7 : 6} className="h-64 text-center text-muted-foreground italic">No inbound records identified.</TableCell></TableRow>
                            )}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>
        </div>

        <div className="lg:col-span-1 space-y-6">
            <Card className="rounded-[2.5rem] border-none shadow-2xl overflow-hidden sticky top-24">
                <CardHeader className="bg-primary text-white py-6">
                    <CardTitle className="text-xl font-black flex items-center gap-2"><Mail className="h-5 w-5" /> Inbound Sync</CardTitle>
                    <CardDescription className="text-white/60 font-medium text-xs uppercase tracking-widest">Automated Gmail Integration</CardDescription>
                </CardHeader>
                <CardContent className="p-8 space-y-8">
                    {!isGmailAuthorized ? (
                        <div className="text-center space-y-6 py-4">
                            <div className="h-20 w-20 rounded-[2.5rem] bg-muted flex items-center justify-center mx-auto shadow-inner"><Mail className="h-10 w-10 text-muted-foreground/30" /></div>
                            <div className="space-y-2">
                                <p className="font-black text-sm uppercase tracking-tight">Authorization Required</p>
                                <p className="text-[11px] text-muted-foreground leading-relaxed px-4">Securely link your institutional inbox to enable automatic correspondence categorization.</p>
                            </div>
                            <Button onClick={() => setAuthDialogOpen(true)} className="w-full h-12 rounded-2xl font-black shadow-xl">Connect Account</Button>
                        </div>
                    ) : (
                        <div className="space-y-6">
                            <div className="flex items-center gap-4 p-4 rounded-[1.5rem] bg-green-50 border border-green-100 shadow-inner">
                                <div className="h-10 w-10 rounded-xl bg-white flex items-center justify-center shadow-sm"><CheckCircle2 className="h-5 w-5 text-green-600" /></div>
                                <div className="min-w-0 flex-1">
                                    <p className="text-[9px] font-black uppercase text-green-600 tracking-widest">Live Link Active</p>
                                    <p className="text-xs font-bold truncate text-slate-900">{currentUserProfile?.gmailEmail}</p>
                                </div>
                                <Button variant="ghost" size="icon" onClick={() => setShowDisconnectConfirm(true)} className="h-8 w-8 rounded-full text-destructive hover:bg-destructive/10"><Power className="h-4 w-4" /></Button>
                            </div>

                            <div className="space-y-5 pt-2">
                                <div className="grid gap-2">
                                    <Label className="text-[10px] font-black uppercase text-muted-foreground tracking-widest ml-1">Capture From</Label>
                                    <Input type="date" value={syncStartDate} onChange={e => setSyncStartDate(e.target.value)} className="h-11 rounded-2xl border-none bg-muted/50 font-bold shadow-inner" />
                                </div>
                                <div className="grid gap-2">
                                    <Label className="text-[10px] font-black uppercase text-muted-foreground tracking-widest ml-1">Capture To</Label>
                                    <Input type="date" value={syncEndDate} onChange={e => setSyncEndDate(e.target.value)} className="h-11 rounded-2xl border-none bg-muted/50 font-bold shadow-inner" />
                                </div>
                                <div className="flex items-center justify-between p-3.5 rounded-2xl bg-muted/40 border shadow-inner">
                                    <div className="space-y-0.5 pr-2">
                                        <Label className="text-[11px] font-black uppercase tracking-tight text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                                            <ShieldCheck className="h-3.5 w-3.5 text-primary" /> Ignore No-Reply Mail
                                        </Label>
                                        <p className="text-[9px] text-muted-foreground font-medium leading-tight">
                                            Skips automated notifications, OTPs & system mail
                                        </p>
                                    </div>
                                    <Switch checked={ignoreNoReply} onCheckedChange={setIgnoreNoReply} className="data-[state=checked]:bg-primary" />
                                </div>
                                <Button size="lg" className="w-full h-14 rounded-2xl font-black text-base shadow-xl gap-3 active:scale-95 transition-all" onClick={handleGmailSync} disabled={isSyncing}>
                                    {isSyncing ? <RefreshCw className="h-5 w-5 animate-spin" /> : <Zap className="h-5 w-5 fill-current" />}
                                    Sync Inbox Now
                                </Button>
                            </div>
                        </div>
                    )}
                </CardContent>
                <CardFooter className="bg-muted/20 p-4 border-t text-center">
                    <p className="text-[10px] font-black uppercase tracking-tighter text-muted-foreground/60 w-full flex items-center justify-center gap-2">
                        <Settings2 className="h-3 w-3" /> Secure Google OAuth 2.0 API v1.0
                    </p>
                </CardFooter>
            </Card>
        </div>
      </div>
    </div>
  );
}
