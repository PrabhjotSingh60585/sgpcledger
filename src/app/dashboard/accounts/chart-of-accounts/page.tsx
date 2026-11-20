'use client';

import * as React from 'react';
import { useState, useMemo, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogTrigger } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useToast } from '@/hooks/use-toast';
import { 
  Building2, 
  Search, 
  Plus, 
  Download, 
  Printer, 
  ArrowUpDown, 
  CheckCircle2, 
  AlertCircle, 
  Wallet, 
  CreditCard, 
  TrendingUp, 
  TrendingDown, 
  Scale, 
  Edit3,
  ExternalLink,
  BookOpen,
  ShieldCheck,
  LockKeyhole,
  Unlock,
  Trash2,
  KeyRound,
  Key,
  Eye,
  EyeOff,
  Sparkles,
} from 'lucide-react';
import Link from 'next/link';
import { AccountHead, AccountCategory } from '@/lib/types';
import { getStoredAccounts, saveStoredAccounts, clearStoredAccounts, getStoredJournalVouchers, getStoredDayBook } from '@/lib/accounts-store';
import { clearStoredTallyBatches } from '@/lib/tally-importer';
import { useData } from '@/context/data-context';
import { useFirestore } from '@/firebase';
import {
  verifyBranchUnlockKey,
  fetchBranchUnlockKey,
  saveBranchUnlockKey,
  generateSuggestedBranchKey,
} from '@/lib/branch-unlock-key';

const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

export default function ChartOfAccountsPage() {
  const { toast } = useToast();
  const [accounts, setAccounts] = useState<AccountHead[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<AccountHead | null>(null);
  const db = useFirestore();
  const { currentBranchId, selectedUserIdForAdmin, currentUserProfile, branches = [] } = useData();
  const activeBranchId = selectedUserIdForAdmin || currentBranchId || currentUserProfile?.branchId || 'central';
  const activeBranchObj: any = branches.find((b: any) => (b.id || b.branchId) === activeBranchId);
  const activeBranchName = activeBranchObj?.name || activeBranchObj?.schoolName || currentUserProfile?.branchName || 'Central Branch / Head Office';

  const [isChartLocked, setIsChartLocked] = useState(false);
  const CHART_LOCK_KEY = 'sgpc_chart_of_accounts_locked';
  const [unlockDialogOpen, setUnlockDialogOpen] = useState(false);
  const [adminPin, setAdminPin] = useState('');
  const [clearDataDialogOpen, setClearDataDialogOpen] = useState(false);

  // Branch-specific unlock key state
  const [hasCustomKey, setHasCustomKey] = useState(false);
  const [showKeyConfig, setShowKeyConfig] = useState(false);
  const [newCustomKey, setNewCustomKey] = useState('');
  const [showKeyText, setShowKeyText] = useState(false);
  const [isSavingNewKey, setIsSavingNewKey] = useState(false);

  // Form State
  const [formData, setFormData] = useState({
    code: '',
    name: '',
    punjabiName: '',
    category: 'Asset' as AccountCategory,
    subCategory: 'Current Assets',
    openingBalance: '',
    balanceType: 'Dr' as 'Dr' | 'Cr',
    description: '',
  });

  useEffect(() => {
    setAccounts(getStoredAccounts());
    setIsChartLocked(localStorage.getItem(CHART_LOCK_KEY) === 'true');

    const handleRemoteAccountsUpdate = () => {
      setAccounts(getStoredAccounts());
    };
    window.addEventListener('sgpc:accounts-updated', handleRemoteAccountsUpdate);
    return () => window.removeEventListener('sgpc:accounts-updated', handleRemoteAccountsUpdate);
  }, []);

  // Check if active branch has a custom unlock key configured
  useEffect(() => {
    if (!activeBranchId) return;
    fetchBranchUnlockKey(activeBranchId, db).then((key) => {
      setHasCustomKey(Boolean(key));
    });
  }, [activeBranchId, db, unlockDialogOpen]);

  const handleSaveAccounts = (updated: AccountHead[]) => {
    setAccounts(updated);
    saveStoredAccounts(updated, activeBranchId);
  };

  const setChartLock = (locked: boolean) => {
    localStorage.setItem(CHART_LOCK_KEY, String(locked));
    setIsChartLocked(locked);
  };

  const handleVerifyAndLock = () => {
    const duplicateCodes = accounts.filter((a, i) => accounts.some((b, j) => i !== j && a.code.trim() === b.code.trim()));
    const duplicateNames = accounts.filter((a, i) => accounts.some((b, j) => i !== j && a.name.trim().toLowerCase() === b.name.trim().toLowerCase()));
    const invalid = accounts.filter(a => !a.id || !a.code?.trim() || !a.name?.trim() || !['Asset', 'Liability', 'Income', 'Expense', 'Equity'].includes(a.category));
    if (duplicateCodes.length || duplicateNames.length || invalid.length) {
      toast({
        variant: 'destructive',
        title: 'Chart Verification Failed',
        description: duplicateCodes.length + ' duplicate-code record(s), ' + duplicateNames.length + ' duplicate-name record(s), and ' + invalid.length + ' incomplete/invalid record(s). Correct these before locking.',
      });
      return;
    }
    // Save current verified accounts state to storage and server sync
    saveStoredAccounts(accounts, activeBranchId);
    setChartLock(true);
    toast({ title: 'Chart Verified, Saved & Locked', description: accounts.length + ' account head(s) verified, saved to central store, and locked against modification.' });
  };

  const handleAdminUnlock = async () => {
    const trimmed = adminPin.trim();
    if (!trimmed) {
      toast({
        variant: 'destructive',
        title: 'Passkey Required',
        description: 'Please enter your branch unlock key or admin master passkey.',
      });
      return;
    }

    const result = await verifyBranchUnlockKey(activeBranchId, trimmed, db);
    if (result.success) {
      setChartLock(false);
      setUnlockDialogOpen(false);
      setAdminPin('');
      setShowKeyConfig(false);
      toast({
        title: 'Chart Unlocked 🟢',
        description: result.isCustomKey
          ? `Branch authorization verified for ${activeBranchName}. Editing, additions, and deletions are now enabled.`
          : 'Central administrative authorization verified. Editing, additions, and deletions are now enabled.',
      });
    } else {
      toast({
        variant: 'destructive',
        title: 'Authorization Failed',
        description: result.reason || 'Invalid administrative credential or passkey. Chart remains strictly locked.',
      });
    }
  };

  const handleCreateCustomKey = async () => {
    const trimmed = newCustomKey.trim();
    if (!trimmed || trimmed.length < 4) {
      toast({
        variant: 'destructive',
        title: 'Invalid Passkey',
        description: 'Custom unlock key must be at least 4 characters long.',
      });
      return;
    }
    setIsSavingNewKey(true);
    try {
      await saveBranchUnlockKey(activeBranchId, trimmed, {
        branchName: activeBranchName,
        updatedBy: currentUserProfile?.email || 'Branch Admin',
        updatedByName: currentUserProfile?.name || currentUserProfile?.displayName || 'Branch Admin',
        notes: `Created from Chart of Accounts unlock panel for ${activeBranchName}`,
        db,
      });
      setHasCustomKey(true);
      setAdminPin(trimmed);
      setShowKeyConfig(false);
      toast({
        title: 'Custom Unlock Key Created! 🔑',
        description: `Your custom unlock key has been set for ${activeBranchName}. It has been filled into the authorization box.`,
      });
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Could Not Save Key',
        description: err.message || 'Error saving branch unlock key.',
      });
    } finally {
      setIsSavingNewKey(false);
    }
  };

  const handleClearAccountsAndTallyData = () => {
    if (isChartLocked) {
      toast({
        variant: 'destructive',
        title: 'Action Prohibited: Locked Module',
        description: 'Chart and accounting data are locked. You must unlock with Admin authorization first.',
      });
      return;
    }
    clearStoredAccounts(activeBranchId);
    clearStoredTallyBatches(activeBranchId);
    setAccounts([]);
    setClearDataDialogOpen(false);
    toast({
      title: 'Accounting & Tally Data Cleared',
      description: 'Imported Tally batches and custom chart accounts were removed. You can now rebuild or import fresh data.',
    });
  };

  const handleDeleteSingleAccount = (accId: string) => {
    if (isChartLocked) {
      toast({
        variant: 'destructive',
        title: 'Chart Is Locked',
        description: 'Unlock with Admin authorization before deleting account heads.',
      });
      return;
    }
    const updated = accounts.filter(a => a.id !== accId);
    handleSaveAccounts(updated);
    toast({
      title: 'Account Head Removed',
      description: 'Account head deleted from the chart.',
    });
  };

  // Metrics
  const metrics = useMemo(() => {
    const assets = accounts.filter(a => a.category === 'Asset').reduce((acc, a) => acc + (a.currentBalance || 0), 0);
    const liabilities = accounts.filter(a => a.category === 'Liability').reduce((acc, a) => acc + (a.currentBalance || 0), 0);
    const income = accounts.filter(a => a.category === 'Income').reduce((acc, a) => acc + (a.currentBalance || 0), 0);
    const expenses = accounts.filter(a => a.category === 'Expense').reduce((acc, a) => acc + (a.currentBalance || 0), 0);
    return { assets, liabilities, income, expenses, totalCount: accounts.length };
  }, [accounts]);

  // Filtered Accounts
  const filteredAccounts = useMemo(() => {
    return accounts.filter(acc => {
      const matchesCategory = selectedCategory === 'ALL' || acc.category.toUpperCase() === selectedCategory;
      const matchesSearch = 
        acc.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        acc.code.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (acc.punjabiName && acc.punjabiName.toLowerCase().includes(searchTerm.toLowerCase())) ||
        acc.subCategory.toLowerCase().includes(searchTerm.toLowerCase());
      return matchesCategory && matchesSearch;
    });
  }, [accounts, selectedCategory, searchTerm]);

  // Add or Edit Submission
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isChartLocked) {
      toast({ variant: 'destructive', title: 'Chart Is Locked', description: 'Unlock the Chart of Accounts before making changes.' });
      return;
    }
    if (!formData.name.trim() || !formData.code.trim()) {
      toast({ variant: 'destructive', title: 'Missing Information', description: 'Account Code and Title are required.' });
      return;
    }

    const opBal = parseFloat(formData.openingBalance) || 0;

    if (editingAccount) {
      const hasPostedActivity =
        Math.abs((editingAccount.currentBalance || 0) - (editingAccount.openingBalance || 0)) > 0.009 ||
        getStoredJournalVouchers().some(voucher => voucher.entries.some(entry => entry.accountId === editingAccount.id)) ||
        getStoredDayBook().some(entry =>
          entry.debitAccount.trim().toLowerCase() === editingAccount.name.trim().toLowerCase() ||
          entry.creditAccount.trim().toLowerCase() === editingAccount.name.trim().toLowerCase()
        );
      const openingChanged = Math.abs(opBal - editingAccount.openingBalance) > 0.009 || formData.balanceType !== editingAccount.balanceType;
      const categoryChanged = formData.category !== editingAccount.category;
      if (hasPostedActivity && categoryChanged) {
        toast({
          variant: 'destructive',
          title: 'Account Classification Locked',
          description: 'This account has posted activity. Changing its category could alter normal-balance calculations; create a reclassification Journal Voucher instead.',
        });
        return;
      }
      if (hasPostedActivity && openingChanged) {
        toast({
          variant: 'destructive',
          title: 'Opening Balance Locked',
          description: 'This account has posted activity. Use a Journal Voucher to adjust its balance instead of overwriting the opening balance.',
        });
        return;
      }
      if (accounts.some(a => a.id !== editingAccount.id && a.code.trim() === formData.code.trim())) {
        toast({ variant: 'destructive', title: 'Duplicate Code', description: 'Another account already uses this account code.' });
        return;
      }
      if (accounts.some(a => a.id !== editingAccount.id && a.name.trim().toLowerCase() === formData.name.trim().toLowerCase())) {
        toast({ variant: 'destructive', title: 'Duplicate Account', description: 'Another account already uses this account name.' });
        return;
      }
      const updated = accounts.map(a =>
        a.id === editingAccount.id
          ? {
              ...a,
              code: formData.code.trim(),
              name: formData.name.trim(),
              punjabiName: formData.punjabiName.trim(),
              category: formData.category,
              subCategory: formData.subCategory.trim(),
              openingBalance: opBal,
              openingBalanceType: formData.balanceType,
              balanceType: hasPostedActivity ? a.balanceType : formData.balanceType,
              currentBalance: hasPostedActivity ? a.currentBalance : opBal,
              description: formData.description.trim(),
            }
          : a
      );
      handleSaveAccounts(updated);
      toast({ title: 'Account Updated', description: `${formData.name} has been updated.` });
      setEditingAccount(null);
    } else {
      // Prevent duplicate codes and names in the chart.
      if (accounts.some(a => a.code.trim() === formData.code.trim())) {
        toast({ variant: 'destructive', title: 'Duplicate Code', description: 'An account with this code already exists.' });
        return;
      }
      if (accounts.some(a => a.name.trim().toLowerCase() === formData.name.trim().toLowerCase())) {
        toast({ variant: 'destructive', title: 'Duplicate Account', description: 'An account with this name already exists.' });
        return;
      }

      const newAccount: AccountHead = {
        id: `acc-${Date.now()}`,
        code: formData.code.trim(),
        name: formData.name.trim(),
        punjabiName: formData.punjabiName.trim(),
        category: formData.category,
        subCategory: formData.subCategory.trim(),
        openingBalance: opBal,
        openingBalanceType: formData.balanceType,
        balanceType: formData.balanceType,
        currentBalance: opBal,
        description: formData.description.trim(),
        isActive: true,
        createdAt: new Date().toISOString().split('T')[0],
      };

      const updated = [...accounts, newAccount];
      handleSaveAccounts(updated);
      toast({ title: 'Account Created', description: `Account ${newAccount.code} - ${newAccount.name} added to Chart of Accounts.` });
    }

    setIsAddOpen(false);
    setFormData({
      code: '',
      name: '',
      punjabiName: '',
      category: 'Asset',
      subCategory: 'Current Assets',
      openingBalance: '',
      balanceType: 'Dr',
      description: '',
    });
  };

  const handleEditClick = (acc: AccountHead) => {
    if (isChartLocked) return;
    setEditingAccount(acc);
    setFormData({
      code: acc.code,
      name: acc.name,
      punjabiName: acc.punjabiName || '',
      category: acc.category,
      subCategory: acc.subCategory,
      openingBalance: String(acc.openingBalance),
      balanceType: acc.openingBalanceType || acc.balanceType,
      description: acc.description || '',
    });
    setIsAddOpen(true);
  };

  const handleExportCSV = () => {
    const headers = ['Account Code', 'Account Title', 'Punjabi Title', 'Category', 'Sub-Group', 'Opening Balance', 'Balance Type', 'Current Balance', 'Status'];
    const rows = filteredAccounts.map(a => [
      `"${a.code}"`,
      `"${a.name}"`,
      `"${a.punjabiName || ''}"`,
      `"${a.category}"`,
      `"${a.subCategory}"`,
      a.openingBalance,
      `"${a.balanceType}"`,
      a.currentBalance,
      `"${a.isActive ? 'Active' : 'Inactive'}"`,
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `SGPC_Chart_Of_Accounts_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast({ title: 'CSV Exported', description: 'Chart of Accounts downloaded successfully.' });
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-6 text-slate-900 pb-16">
      {/* HEADER */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b pb-5">
        <div>
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-2xl bg-amber-500/20 text-amber-600 flex items-center justify-center font-black shadow-inner">
              ੴ
            </div>
            <div>
              <h1 className="text-2xl md:text-3xl font-black uppercase tracking-tight text-slate-900">
                Chart of Accounts
              </h1>
              <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest">
                ਚਾਰਟ ਆਫ਼ ਅਕਾਊਂਟਸ • SGPC Institutional General Ledger Master
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <Button variant="outline" size="sm" onClick={handleVerifyAndLock} disabled={isChartLocked} className="h-10 px-3 rounded-xl font-black text-xs uppercase tracking-wider border-emerald-400 text-emerald-800 hover:bg-emerald-50">
            <ShieldCheck className="h-4 w-4 mr-2" /> Save & Lock Module
          </Button>
          {isChartLocked ? (
            <Button variant="outline" size="sm" onClick={() => setUnlockDialogOpen(true)} className="h-10 px-3 rounded-xl font-black text-xs uppercase tracking-wider border-amber-400 text-amber-800 hover:bg-amber-50">
              <KeyRound className="h-4 w-4 mr-2" /> Unlock (Admin Required)
            </Button>
          ) : (
            <Button variant="outline" size="sm" onClick={() => setClearDataDialogOpen(true)} className="h-10 px-3 rounded-xl font-black text-xs uppercase tracking-wider border-rose-300 text-rose-700 hover:bg-rose-50">
              <Trash2 className="h-4 w-4 mr-2" /> Delete / Reset Imported Data
            </Button>
          )}
          <Link href="/dashboard/accounts/tally-integration">
            <Button
              variant="outline"
              size="sm"
              className="h-10 px-3.5 rounded-xl font-black text-xs uppercase tracking-wider border-orange-500/50 hover:bg-orange-50 text-orange-800 shadow-sm flex items-center gap-1.5"
            >
              <Building2 className="h-4 w-4 text-orange-600" />
              <span>Import Tally Ledgers</span>
            </Button>
          </Link>
          <Button
            variant="outline"
            size="sm"
            onClick={handleExportCSV}
            className="h-10 px-4 rounded-xl font-black text-xs uppercase tracking-wider border-slate-300 hover:bg-slate-100 shadow-sm"
          >
            <Download className="h-3.5 w-3.5 mr-2" /> Export CSV
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={handlePrint}
            className="h-10 px-4 rounded-xl font-black text-xs uppercase tracking-wider border-slate-300 hover:bg-slate-100 shadow-sm"
          >
            <Printer className="h-3.5 w-3.5 mr-2" /> Print Sheet
          </Button>

          <Dialog open={isAddOpen} onOpenChange={(open) => {
            setIsAddOpen(open);
            if (!open) {
              setEditingAccount(null);
              setFormData({
                code: '',
                name: '',
                punjabiName: '',
                category: 'Asset',
                subCategory: 'Current Assets',
                openingBalance: '',
                balanceType: 'Dr',
                description: '',
              });
            }
          }}>
            <DialogTrigger asChild>
              <Button disabled={isChartLocked} className="h-10 px-5 rounded-xl font-black text-xs uppercase tracking-wider bg-orange-600 hover:bg-orange-500 text-white shadow-md transition-all">
                <Plus className="h-4 w-4 mr-2" /> Add Ledger Head
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[550px] rounded-3xl">
              <DialogHeader>
                <DialogTitle className="text-xl font-black uppercase">
                  {editingAccount ? 'Edit Account Head' : 'Add New Account Head'}
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground font-medium">
                  Define accounting master parameters for SGPC financial general ledger.
                </DialogDescription>
              </DialogHeader>

              <form onSubmit={handleSubmit} className="space-y-4 pt-2">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase tracking-wider text-slate-600">Account Code *</Label>
                    <Input 
                      placeholder="e.g. 1010" 
                      value={formData.code} 
                      onChange={e => setFormData({ ...formData, code: e.target.value })}
                      required
                      className="h-10 rounded-xl font-bold"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase tracking-wider text-slate-600">Category *</Label>
                    <Select 
                      value={formData.category} 
                      onValueChange={(v: AccountCategory) => setFormData({ ...formData, category: v })}
                    >
                      <SelectTrigger className="h-10 rounded-xl font-bold">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Asset">Asset (ਸੰਪਤੀ)</SelectItem>
                        <SelectItem value="Liability">Liability (ਦੇਣਦਾਰੀ)</SelectItem>
                        <SelectItem value="Income">Income (ਆਮਦਨ)</SelectItem>
                        <SelectItem value="Expense">Expense (ਖ਼ਰਚ)</SelectItem>
                        <SelectItem value="Equity">Equity / Capital Fund (ਪੂੰਜੀ)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-[10px] font-black uppercase tracking-wider text-slate-600">Account Title (English) *</Label>
                  <Input 
                    placeholder="e.g. State Bank of India (Main Account)" 
                    value={formData.name} 
                    onChange={e => setFormData({ ...formData, name: e.target.value })}
                    required
                    className="h-10 rounded-xl font-bold"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-[10px] font-black uppercase tracking-wider text-slate-600">Punjabi Account Title (ਗੁਰਮੁਖੀ ਨਾਮ)</Label>
                  <Input 
                    placeholder="e.g. ਸਟੇਟ ਬੈਂਕ ਆਫ਼ ਇੰਡੀਆ (ਮੁੱਖ ਖਾਤਾ)" 
                    value={formData.punjabiName} 
                    onChange={e => setFormData({ ...formData, punjabiName: e.target.value })}
                    className="h-10 rounded-xl font-bold"
                  />
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div className="space-y-1.5 col-span-1">
                    <Label className="text-[10px] font-black uppercase tracking-wider text-slate-600">Sub-Group</Label>
                    <Input 
                      placeholder="e.g. Current Assets" 
                      value={formData.subCategory} 
                      onChange={e => setFormData({ ...formData, subCategory: e.target.value })}
                      className="h-10 rounded-xl font-bold"
                    />
                  </div>
                  <div className="space-y-1.5 col-span-1">
                    <Label className="text-[10px] font-black uppercase tracking-wider text-slate-600">Opening Balance</Label>
                    <Input 
                      type="number"
                      placeholder="0" 
                      value={formData.openingBalance} 
                      onChange={e => setFormData({ ...formData, openingBalance: e.target.value })}
                      className="h-10 rounded-xl font-bold"
                    />
                  </div>
                  <div className="space-y-1.5 col-span-1">
                    <Label className="text-[10px] font-black uppercase tracking-wider text-slate-600">Type</Label>
                    <Select 
                      value={formData.balanceType} 
                      onValueChange={(v: 'Dr' | 'Cr') => setFormData({ ...formData, balanceType: v })}
                    >
                      <SelectTrigger className="h-10 rounded-xl font-bold">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Dr">Debit (Dr)</SelectItem>
                        <SelectItem value="Cr">Credit (Cr)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-[10px] font-black uppercase tracking-wider text-slate-600">Description & Purpose</Label>
                  <Input 
                    placeholder="Details about utilization and authority" 
                    value={formData.description} 
                    onChange={e => setFormData({ ...formData, description: e.target.value })}
                    className="h-10 rounded-xl"
                  />
                </div>

                <DialogFooter className="pt-3">
                  <Button type="button" variant="outline" onClick={() => setIsAddOpen(false)} className="rounded-xl font-bold">
                    Cancel
                  </Button>
                  <Button type="submit" className="rounded-xl font-bold bg-orange-600 hover:bg-orange-500 text-white">
                    {editingAccount ? 'Save Changes' : 'Create Account'}
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* METRIC SUMMARY CARDS */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card className="rounded-2xl border-emerald-500/20 bg-gradient-to-br from-emerald-50 to-white shadow-sm">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-black uppercase tracking-wider text-emerald-700">Total Assets</p>
              <h3 className="text-xl md:text-2xl font-black text-slate-900 mt-1">
                {currencyFormatter.format(metrics.assets)}
              </h3>
              <p className="text-[10px] font-bold text-emerald-600 mt-0.5">Cash, Bank, Lands & Fleet</p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-emerald-500/15 text-emerald-700 flex items-center justify-center">
              <Wallet className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-rose-500/20 bg-gradient-to-br from-rose-50 to-white shadow-sm">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-black uppercase tracking-wider text-rose-700">Liabilities</p>
              <h3 className="text-xl md:text-2xl font-black text-slate-900 mt-1">
                {currencyFormatter.format(metrics.liabilities)}
              </h3>
              <p className="text-[10px] font-bold text-rose-600 mt-0.5">Creditors & Reserves</p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-rose-500/15 text-rose-700 flex items-center justify-center">
              <CreditCard className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-blue-500/20 bg-gradient-to-br from-blue-50 to-white shadow-sm">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-black uppercase tracking-wider text-blue-700">Income YTD</p>
              <h3 className="text-xl md:text-2xl font-black text-slate-900 mt-1">
                {currencyFormatter.format(metrics.income)}
              </h3>
              <p className="text-[10px] font-bold text-blue-600 mt-0.5">Golak, Fees & Offerings</p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-blue-500/15 text-blue-700 flex items-center justify-center">
              <TrendingUp className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-amber-500/20 bg-gradient-to-br from-amber-50 to-white shadow-sm">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-black uppercase tracking-wider text-amber-700">Expenses YTD</p>
              <h3 className="text-xl md:text-2xl font-black text-slate-900 mt-1">
                {currencyFormatter.format(metrics.expenses)}
              </h3>
              <p className="text-[10px] font-bold text-amber-600 mt-0.5">Salaries, Langar & Utilities</p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-amber-500/15 text-amber-700 flex items-center justify-center">
              <TrendingDown className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {isChartLocked && <div className="flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900"><LockKeyhole className="h-4 w-4" /> Chart verified and locked on this device. Unlock it to add, edit, or delete account heads.</div>}

      {/* FILTER & SEARCH BAR */}
      <Card className="rounded-2xl shadow-sm border-slate-200">
        <CardContent className="p-4 space-y-4">
          <div className="flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="relative w-full md:w-96">
              <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search account by title, code, or Punjabi name..."
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                className="pl-9 h-10 rounded-xl font-medium border-slate-200"
              />
            </div>

            <Tabs value={selectedCategory} onValueChange={setSelectedCategory} className="w-full md:w-auto">
              <TabsList className="bg-slate-100 p-1 rounded-xl h-10">
                <TabsTrigger value="ALL" className="text-xs font-bold rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm">All</TabsTrigger>
                <TabsTrigger value="ASSET" className="text-xs font-bold rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm text-emerald-700">Assets</TabsTrigger>
                <TabsTrigger value="LIABILITY" className="text-xs font-bold rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm text-rose-700">Liabilities</TabsTrigger>
                <TabsTrigger value="INCOME" className="text-xs font-bold rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm text-blue-700">Income</TabsTrigger>
                <TabsTrigger value="EXPENSE" className="text-xs font-bold rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm text-amber-700">Expense</TabsTrigger>
                <TabsTrigger value="EQUITY" className="text-xs font-bold rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm">Equity</TabsTrigger>
              </TabsList>
            </Tabs>
          </div>

          {/* ACCOUNTS TABLE */}
          <div className="rounded-xl border overflow-hidden">
            <Table>
              <TableHeader className="bg-slate-50">
                <TableRow>
                  <TableHead className="w-[90px] text-[10px] font-black uppercase">Code</TableHead>
                  <TableHead className="text-[10px] font-black uppercase">Account Title & Gurmukhi</TableHead>
                  <TableHead className="text-[10px] font-black uppercase">Category & Sub-Group</TableHead>
                  <TableHead className="text-[10px] font-black uppercase text-right">Opening Bal</TableHead>
                  <TableHead className="text-[10px] font-black uppercase text-right">Current Balance</TableHead>
                  <TableHead className="w-[100px] text-[10px] font-black uppercase text-center">Status</TableHead>
                  <TableHead className="w-[120px] text-[10px] font-black uppercase text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredAccounts.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="h-32 text-center text-muted-foreground font-bold">
                      No accounts found matching your filter criteria.
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredAccounts.map(account => {
                    const isAsset = account.category === 'Asset';
                    const isLiability = account.category === 'Liability';
                    const isIncome = account.category === 'Income';
                    const isExpense = account.category === 'Expense';

                    return (
                      <TableRow key={account.id} className="hover:bg-slate-50/70 transition-colors">
                        <TableCell className="font-mono font-black text-xs text-slate-800">
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200">
                            {account.code}
                          </span>
                        </TableCell>

                        <TableCell>
                          <div className="flex flex-col">
                            <span className="font-black text-xs text-slate-900">{account.name}</span>
                            {account.punjabiName && (
                              <span className="text-[11px] font-medium text-amber-700">{account.punjabiName}</span>
                            )}
                          </div>
                        </TableCell>

                        <TableCell>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <Badge 
                              variant="outline" 
                              className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-md ${
                                isAsset ? 'bg-emerald-50 text-emerald-700 border-emerald-300' :
                                isLiability ? 'bg-rose-50 text-rose-700 border-rose-300' :
                                isIncome ? 'bg-blue-50 text-blue-700 border-blue-300' :
                                isExpense ? 'bg-amber-50 text-amber-700 border-amber-300' :
                                'bg-purple-50 text-purple-700 border-purple-300'
                              }`}
                            >
                              {account.category}
                            </Badge>
                            <span className="text-[11px] text-muted-foreground font-medium">{account.subCategory}</span>
                          </div>
                        </TableCell>

                        <TableCell className="text-right font-mono text-xs text-slate-600">
                          {currencyFormatter.format(account.openingBalance)} {account.balanceType}
                        </TableCell>

                        <TableCell className="text-right font-mono font-black text-xs text-slate-900">
                          {currencyFormatter.format(account.currentBalance)}
                        </TableCell>

                        <TableCell className="text-center">
                          <Badge variant="secondary" className="bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                            Active
                          </Badge>
                        </TableCell>

                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1">
                            <Link href={`/dashboard/accounts/day-book?account=${account.code}`} title="View in Day Book">
                              <Button variant="ghost" size="icon" className="h-7 w-7 rounded-lg text-slate-500 hover:text-slate-900">
                                <BookOpen className="h-3.5 w-3.5" />
                              </Button>
                            </Link>

                            <Button 
                              variant="ghost" 
                              size="icon" 
                              className="h-7 w-7 rounded-lg text-slate-500 hover:text-slate-900"
                              disabled={isChartLocked}
                              onClick={() => handleEditClick(account)}
                              title="Edit Account Head"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </Button>

                            <Button 
                              variant="ghost" 
                              size="icon" 
                              className="h-7 w-7 rounded-lg text-rose-500 hover:text-rose-700 hover:bg-rose-50"
                              disabled={isChartLocked}
                              onClick={() => handleDeleteSingleAccount(account.id)}
                              title="Delete Account Head"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
      {/* Admin Unlock Authorization Dialog */}
      <Dialog open={unlockDialogOpen} onOpenChange={setUnlockDialogOpen}>
        <DialogContent className="max-w-md rounded-3xl p-6 bg-white shadow-2xl border border-slate-200">
          <DialogHeader>
            <div className="h-12 w-12 rounded-2xl bg-amber-500/10 text-amber-600 flex items-center justify-center mx-auto mb-2">
              <KeyRound className="h-6 w-6" />
            </div>
            <DialogTitle className="text-center text-lg font-black uppercase text-slate-900">
              Admin Unlock Authorization
            </DialogTitle>
            <DialogDescription className="text-center text-xs text-slate-600">
              This module is strictly locked. Enter your branch authorization passkey or clearance phrase to unlock editing, additions, and deletions.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-3">
            {/* Branch identification & key status */}
            <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-2">
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                  <Building2 className="h-3 w-3 text-slate-400" /> Active Branch
                </p>
                <p className="text-xs font-black text-slate-900 truncate mt-0.5">{activeBranchName}</p>
              </div>
              <Badge
                variant="outline"
                className={`text-[9px] font-bold shrink-0 ${
                  hasCustomKey
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                    : 'border-amber-300 bg-amber-50 text-amber-800'
                }`}
              >
                {hasCustomKey ? 'Custom Branch Key Active 🟢' : 'Default Passkey'}
              </Badge>
            </div>

            {/* Input for passkey */}
            <div className="space-y-1.5">
              <Label className="text-xs font-bold text-slate-700">Admin Authorization Passkey / Secret</Label>
              <div className="relative">
                <Input
                  type={showKeyText ? 'text' : 'password'}
                  placeholder="Enter branch authorization key or master passkey..."
                  value={adminPin}
                  onChange={(e) => setAdminPin(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleAdminUnlock();
                  }}
                  className="h-10 pr-10 rounded-xl border-slate-300 font-mono text-sm"
                />
                <button
                  type="button"
                  onClick={() => setShowKeyText(!showKeyText)}
                  className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600"
                  tabIndex={-1}
                >
                  {showKeyText ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <p className="text-[10px] text-slate-500 font-medium">
                Authorized for SGPC Internal Audit &amp; Branch Administration.
              </p>
            </div>

            {/* Option to create / change own branch unlock key */}
            <div className="pt-1">
              <button
                type="button"
                onClick={() => setShowKeyConfig(!showKeyConfig)}
                className="w-full flex items-center justify-between px-3 py-2 rounded-xl border border-indigo-200 bg-indigo-50/60 text-indigo-900 text-xs font-bold hover:bg-indigo-100/60 transition-colors"
              >
                <span className="flex items-center gap-1.5">
                  <Key className="h-3.5 w-3.5 text-indigo-600" />
                  {hasCustomKey ? 'Change Branch Unlock Key' : 'Create Own Branch Unlock Key (Not Predefined)'}
                </span>
                <span className="text-[10px] uppercase font-black text-indigo-600">
                  {showKeyConfig ? 'Close' : 'Set Key'}
                </span>
              </button>

              {showKeyConfig && (
                <div className="mt-2 p-3 rounded-2xl border border-indigo-200 bg-white space-y-2.5 animate-in fade-in-0 slide-in-from-top-1 duration-200">
                  <div>
                    <Label className="text-[11px] font-bold text-slate-700">
                      New Custom Passkey for {activeBranchName}
                    </Label>
                    <p className="text-[10px] text-slate-500">
                      Define a private key for this branch only. No longer dependent on default global passkeys.
                    </p>
                  </div>
                  <div className="flex gap-1.5">
                    <Input
                      type="text"
                      placeholder="e.g. Khalsa2026! or custom PIN"
                      value={newCustomKey}
                      onChange={(e) => setNewCustomKey(e.target.value)}
                      className="h-8 text-xs font-mono rounded-lg border-slate-300"
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setNewCustomKey(generateSuggestedBranchKey(activeBranchName))}
                      className="h-8 px-2 text-[10px] font-bold rounded-lg border-indigo-200 text-indigo-700 hover:bg-indigo-50 shrink-0"
                      title="Generate suggested strong passkey"
                    >
                      <Sparkles className="h-3 w-3 mr-1" /> Suggest
                    </Button>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    disabled={isSavingNewKey || !newCustomKey.trim()}
                    onClick={handleCreateCustomKey}
                    className="w-full h-8 text-xs font-black bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg shadow-xs"
                  >
                    {isSavingNewKey ? 'Saving...' : 'Save & Set This Key for Branch'}
                  </Button>
                </div>
              )}
            </div>
          </div>

          <DialogFooter className="flex sm:justify-between gap-2">
            <Button variant="ghost" onClick={() => setUnlockDialogOpen(false)} className="rounded-xl font-bold">
              Cancel
            </Button>
            <Button onClick={handleAdminUnlock} className="rounded-xl font-black bg-amber-600 hover:bg-amber-700 text-white shadow-md">
              Authorize &amp; Unlock
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete / Reset All Accounts & Tally Data Dialog */}
      <Dialog open={clearDataDialogOpen} onOpenChange={setClearDataDialogOpen}>
        <DialogContent className="max-w-md rounded-3xl p-6 bg-white shadow-2xl border border-slate-200">
          <DialogHeader>
            <div className="h-12 w-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto mb-2">
              <Trash2 className="h-6 w-6" />
            </div>
            <DialogTitle className="text-center text-lg font-black uppercase text-rose-700">
              Delete Chart & Tally Data?
            </DialogTitle>
            <DialogDescription className="text-center text-xs text-slate-600">
              This action will delete all imported Chart of Accounts heads and remove all staged Tally batches until you rebuild or import afresh. Once locked, this cannot be performed without Admin clearance.
            </DialogDescription>
          </DialogHeader>

          <DialogFooter className="flex sm:justify-between gap-2 mt-4">
            <Button variant="ghost" onClick={() => setClearDataDialogOpen(false)} className="rounded-xl font-bold">
              Cancel
            </Button>
            <Button onClick={handleClearAccountsAndTallyData} className="rounded-xl font-black bg-rose-600 hover:bg-rose-700 text-white shadow-md">
              Confirm Delete & Reset
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
