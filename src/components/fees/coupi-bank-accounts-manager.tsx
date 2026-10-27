'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/firebase/provider';
import {
  Landmark,
  Building2,
  CheckCircle2,
  AlertCircle,
  Plus,
  RefreshCw,
  Trash2,
  Edit2,
  Radio,
  ShieldCheck,
  Check,
  Power,
  Zap,
  Activity,
  Smartphone,
  Mail,
  Lock,
} from 'lucide-react';
import type { CoupiReceivingAccount } from '@/lib/coupi-server';

interface CoupiBankAccountsManagerProps {
  branchId?: string;
  isSuperAdmin?: boolean;
}

export function CoupiBankAccountsManager({ branchId, isSuperAdmin = true }: CoupiBankAccountsManagerProps) {
  const { toast } = useToast();
  const auth = useAuth();

  const [accounts, setAccounts] = React.useState<CoupiReceivingAccount[]>([]);
  const [observers, setObservers] = React.useState<any>(null);
  const [gatewayConfigured, setGatewayConfigured] = React.useState<boolean>(true);
  const [testMode, setTestMode] = React.useState<boolean>(true);
  const [merchantId, setMerchantId] = React.useState<string>('');
  const [isLoading, setIsLoading] = React.useState<boolean>(true);

  // Dialogs
  const [isAddOpen, setIsAddOpen] = React.useState<boolean>(false);
  const [isEditOpen, setIsEditOpen] = React.useState<boolean>(false);
  const [selectedAccount, setSelectedAccount] = React.useState<CoupiReceivingAccount | null>(null);

  // Form states
  const [formUpiId, setFormUpiId] = React.useState('');
  const [formPayeeName, setFormPayeeName] = React.useState('');
  const [formBankName, setFormBankName] = React.useState('');
  const [formAccountNumber, setFormAccountNumber] = React.useState('');
  const [formIfscCode, setFormIfscCode] = React.useState('');
  const [formBranchName, setFormBranchName] = React.useState('');
  const [formAccountType, setFormAccountType] = React.useState<'TRUST' | 'CURRENT' | 'SAVINGS'>('TRUST');
  const [formAccountPurpose, setFormAccountPurpose] = React.useState<'Management Account' | 'FDR' | 'Daily Expenses'>('Management Account');
  const [formIsActive, setFormIsActive] = React.useState(true);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  // Operation action trackers
  const [verifyingId, setVerifyingId] = React.useState<string | null>(null);
  const [activatingId, setActivatingId] = React.useState<string | null>(null);
  const [deletingId, setDeletingId] = React.useState<string | null>(null);

  const getAuthToken = React.useCallback(async () => {
    try {
      if (auth?.currentUser) {
        return await auth.currentUser.getIdToken();
      }
    } catch {}
    return '';
  }, [auth]);

  // Load Accounts & Observers
  const loadData = React.useCallback(async () => {
    setIsLoading(true);
    try {
      const token = await getAuthToken();
      const res = await fetch(`/api/coupi/accounts?branchId=${branchId || ''}`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }

      const data = await res.json();
      if (data.success) {
        setAccounts(data.accounts || []);
        setObservers(data.observers || null);
        setGatewayConfigured(data.configured);
        setTestMode(data.testMode ?? true);
        setMerchantId(data.merchantId || '');
      } else {
        toast({
          variant: 'destructive',
          title: 'Account Load Error',
          description: data.error || 'Failed to load receiving accounts',
        });
      }
    } catch (e: any) {
      console.warn('Could not load accounts:', e);
      toast({
        variant: 'destructive',
        title: 'Connection Notice',
        description: 'Unable to reach account service. Please check network.',
      });
    } finally {
      setIsLoading(false);
    }
  }, [branchId, getAuthToken, toast]);

  React.useEffect(() => {
    loadData();
  }, [loadData]);

  // Open Edit Modal
  const openEditModal = (acc: CoupiReceivingAccount) => {
    setSelectedAccount(acc);
    setFormUpiId(acc.upiId || '');
    setFormPayeeName(acc.payeeName || '');
    setFormBankName(acc.bankName || '');
    setFormAccountNumber(''); // Keep empty so user only types if replacing
    setFormIfscCode(acc.ifscCode || '');
    setFormBranchName(acc.branchName || '');
    setFormAccountType((acc.accountType as any) || 'TRUST');
    setFormAccountPurpose((acc.accountPurpose as any) || 'Management Account');
    setFormIsActive(acc.isActive);
    setIsEditOpen(true);
  };

  // Submit Add
  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formPayeeName.trim()) {
      toast({ variant: 'destructive', title: 'Validation Error', description: 'Account Holder / Payee Name is required.' });
      return;
    }

    const cleanUpi = formUpiId.trim();
    const cleanAcc = formAccountNumber.trim();
    const cleanIfsc = formIfscCode.trim().toUpperCase();

    if (!cleanUpi && !cleanAcc) {
      toast({
        variant: 'destructive',
        title: 'Validation Error',
        description: 'Please provide either Trust Bank Account details (Account Number & IFSC) or a UPI VPA.',
      });
      return;
    }

    if (cleanAcc && !cleanIfsc) {
      toast({
        variant: 'destructive',
        title: 'Validation Error',
        description: 'IFSC code is required for bank account transfer.',
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const token = await getAuthToken();
      const res = await fetch('/api/coupi/accounts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: 'create',
          branchId,
          accountData: {
            upiId: cleanUpi || undefined,
            payeeName: formPayeeName.trim(),
            bankName: formBankName.trim() || undefined,
            accountNumber: cleanAcc || undefined,
            ifscCode: cleanIfsc || undefined,
            branchName: formBranchName.trim() || undefined,
            accountType: formAccountType,
            accountPurpose: formAccountPurpose,
            branchIdentifier: branchId || 'CENTRAL',
            isActive: formIsActive,
          },
        }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        toast({ title: 'Account Registered', description: data.message });
        setIsAddOpen(false);
        setFormUpiId('');
        setFormPayeeName('');
        setFormBankName('');
        setFormAccountNumber('');
        setFormIfscCode('');
        setFormBranchName('');
        loadData();
      } else {
        toast({ variant: 'destructive', title: 'Registration Failed', description: data.error || 'Server error' });
      }
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Network Error', description: err.message });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Submit Edit
  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAccount) return;

    if (!formPayeeName.trim()) {
      toast({ variant: 'destructive', title: 'Validation Error', description: 'Account Holder / Payee Name is required.' });
      return;
    }

    setIsSubmitting(true);
    try {
      const token = await getAuthToken();
      const res = await fetch('/api/coupi/accounts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: 'update',
          accountId: selectedAccount.id,
          branchId,
          accountData: {
            upiId: formUpiId.trim() || null,
            payeeName: formPayeeName.trim(),
            bankName: formBankName.trim() || undefined,
            accountNumber: formAccountNumber.trim() || undefined,
            ifscCode: formIfscCode.trim() ? formIfscCode.trim().toUpperCase() : undefined,
            branchName: formBranchName.trim() || undefined,
            accountType: formAccountType,
            accountPurpose: formAccountPurpose,
            branchIdentifier: branchId || 'CENTRAL',
          },
        }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        toast({ title: 'Account Updated', description: data.message });
        setIsEditOpen(false);
        loadData();
      } else {
        toast({ variant: 'destructive', title: 'Update Failed', description: data.error || 'Server error' });
      }
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Network Error', description: err.message });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Activate Primary Account
  const handleActivate = async (accountId: string) => {
    setActivatingId(accountId);
    try {
      const token = await getAuthToken();
      const res = await fetch('/api/coupi/accounts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: 'activate',
          accountId,
          branchId,
        }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        toast({ title: 'Default Account Activated', description: data.message });
        loadData();
      } else {
        toast({ variant: 'destructive', title: 'Activation Failed', description: data.error || 'Server error' });
      }
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Network Error', description: err.message });
    } finally {
      setActivatingId(null);
    }
  };

  // Verify Account
  const handleVerify = async (accountId: string) => {
    setVerifyingId(accountId);
    try {
      const token = await getAuthToken();
      const res = await fetch('/api/coupi/accounts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: 'verify',
          accountId,
          branchId,
        }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        toast({ title: 'Account Verified', description: data.message });
        loadData();
      } else {
        toast({ variant: 'destructive', title: 'Verification Notice', description: data.error || 'Could not verify' });
      }
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Network Error', description: err.message });
    } finally {
      setVerifyingId(null);
    }
  };

  // Delete Account
  const handleDelete = async (accountId: string, identifier?: string | null) => {
    const confirmName = identifier || 'this account';
    if (!confirm(`Are you sure you want to remove ${confirmName}?`)) return;

    setDeletingId(accountId);
    try {
      const token = await getAuthToken();
      const res = await fetch('/api/coupi/accounts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: 'delete',
          accountId,
          branchId,
        }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        toast({ title: 'Account Removed', description: data.message });
        loadData();
      } else {
        toast({ variant: 'destructive', title: 'Deletion Failed', description: data.error || 'Server error' });
      }
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Network Error', description: err.message });
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 bg-slate-900 text-white rounded-2xl border border-slate-800">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-emerald-500/20 text-emerald-400 shrink-0">
            <Building2 className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-black text-sm">Institutional Receiving Accounts</span>
              <Badge className="bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-[9px] uppercase font-black">
                Trust &amp; Direct Bank
              </Badge>
            </div>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Receives student fee payments directly into school trust accounts via NEFT/IMPS/RTGS or UPI.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button
            size="sm"
            variant="outline"
            onClick={loadData}
            disabled={isLoading}
            className="h-9 rounded-xl border-slate-700 bg-slate-800 text-white hover:bg-slate-700 text-xs font-bold gap-1"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Sync</span>
          </Button>
          <Button
            size="sm"
            onClick={() => {
              setFormUpiId('');
              setFormPayeeName('');
              setFormBankName('');
              setFormAccountNumber('');
              setFormIfscCode('');
              setFormBranchName('');
              setFormAccountType('TRUST');
              setFormAccountPurpose('Management Account');
              setFormIsActive(accounts.length === 0);
              setIsAddOpen(true);
            }}
            className="h-9 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black gap-1 shadow-md"
          >
            <Plus className="h-4 w-4" />
            <span>Add Bank Account</span>
          </Button>
        </div>
      </div>

      {/* Account List */}
      {isLoading ? (
        <div className="py-8 text-center text-xs text-muted-foreground flex items-center justify-center gap-2">
          <RefreshCw className="h-4 w-4 animate-spin text-emerald-600" />
          <span>Loading receiving accounts...</span>
        </div>
      ) : accounts.length === 0 ? (
        <Card className="p-8 text-center border-dashed rounded-3xl bg-slate-50/50 dark:bg-slate-900/50 space-y-3">
          <div className="mx-auto w-12 h-12 rounded-2xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
            <Landmark className="h-6 w-6" />
          </div>
          <div>
            <h4 className="text-sm font-black text-slate-900 dark:text-slate-100">No Receiving Accounts Configured</h4>
            <p className="text-xs text-muted-foreground max-w-md mx-auto mt-1">
              Add your official school Trust Bank Account (Punjab &amp; Sind Bank, SBI, etc.) or UPI VPA to accept online fee payments directly.
            </p>
          </div>
          <Button
            onClick={() => {
              setFormUpiId('');
              setFormPayeeName('');
              setFormBankName('');
              setFormAccountNumber('');
              setFormIfscCode('');
              setFormBranchName('');
              setFormAccountType('TRUST');
              setFormIsActive(true);
              setIsAddOpen(true);
            }}
            className="rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs gap-1.5 shadow-md"
          >
            <Plus className="h-4 w-4" />
            <span>Add First Bank Account</span>
          </Button>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-3">
          {accounts.map(acc => {
            const isSelectedPrimary = acc.isActive;
            const isTrust = acc.accountType === 'TRUST' || acc.isTrustAccount || !acc.upiId;

            return (
              <div
                key={acc.id}
                className={`p-4 rounded-2xl border transition-all ${
                  isSelectedPrimary
                    ? 'bg-emerald-50/40 dark:bg-emerald-950/20 border-emerald-500/40 shadow-sm'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300'
                }`}
              >
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <div className="flex items-center gap-1.5 font-mono text-sm font-black text-slate-900 dark:text-slate-100">
                        {isTrust ? (
                          <Landmark className="h-4 w-4 text-sky-600 shrink-0" />
                        ) : (
                          <Smartphone className="h-4 w-4 text-emerald-600 shrink-0" />
                        )}
                        <span>
                          {acc.upiId || `${acc.bankName || 'Trust Bank'} (${acc.accountNumber || 'Direct Transfer'})`}
                        </span>
                      </div>

                      {isTrust ? (
                        <Badge className="bg-sky-600 text-white font-black text-[9px] uppercase px-1.5 py-0.5">
                          🏛️ Trust Account
                        </Badge>
                      ) : (
                        <Badge className="bg-emerald-700 text-white font-black text-[9px] uppercase px-1.5 py-0.5">
                          UPI VPA
                        </Badge>
                      )}

                      {isSelectedPrimary ? (
                        <Badge className="bg-emerald-600 text-white font-black text-[9px] uppercase px-2 py-0.5 gap-1">
                          <Check className="h-3 w-3" />
                          Default Active Account
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="text-slate-500 font-bold text-[9px] uppercase">
                          Secondary
                        </Badge>
                      )}

                      <Badge
                        variant="outline"
                        className={
                          acc.verificationStatus === 'VERIFIED'
                            ? 'border-emerald-500/40 text-emerald-700 bg-emerald-500/10 font-bold text-[9px]'
                            : 'border-amber-500/40 text-amber-700 bg-amber-500/10 font-bold text-[9px]'
                        }
                      >
                        {acc.verificationStatus === 'VERIFIED' ? '✓ Verified' : 'Pending Verification'}
                      </Badge>
                    </div>

                    <div className="flex items-center gap-3 text-xs text-muted-foreground flex-wrap pt-1">
                      <span>
                        <strong>Payee / Trust:</strong> {acc.payeeName}
                      </span>
                      {acc.bankName && (
                        <span>
                          <strong>Bank:</strong> {acc.bankName}
                        </span>
                      )}
                      {acc.accountNumber && (
                        <span>
                          <strong>A/C:</strong> {acc.accountNumber}
                        </span>
                      )}
                      {acc.ifscCode && (
                        <span>
                          <strong>IFSC:</strong> {acc.ifscCode}
                        </span>
                      )}
                      {acc.branchName && (
                        <span>
                          <strong>Branch:</strong> {acc.branchName}
                        </span>
                      )}
                    </div>

                    {acc.lastVerifiedAt && (
                      <p className="text-[10px] text-slate-400">
                        Status verified: {new Date(acc.lastVerifiedAt).toLocaleString()}
                      </p>
                    )}
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-1.5 shrink-0 self-end md:self-center">
                    {!isSelectedPrimary && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleActivate(acc.id)}
                        disabled={activatingId === acc.id}
                        className="h-8 rounded-xl border-emerald-500/30 text-emerald-700 hover:bg-emerald-50 text-[11px] font-bold gap-1"
                      >
                        {activatingId === acc.id ? <RefreshCw className="h-3 w-3 animate-spin" /> : <Radio className="h-3 w-3" />}
                        <span>Set Default</span>
                      </Button>
                    )}

                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => handleVerify(acc.id)}
                      disabled={verifyingId === acc.id}
                      title="Verify account status"
                      className="h-8 w-8 p-0 rounded-xl text-slate-600 hover:text-slate-900"
                    >
                      <Activity className={`h-3.5 w-3.5 ${verifyingId === acc.id ? 'animate-spin text-emerald-600' : ''}`} />
                    </Button>

                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => openEditModal(acc)}
                      title="Edit Account Details"
                      className="h-8 w-8 p-0 rounded-xl text-slate-600 hover:text-slate-900"
                    >
                      <Edit2 className="h-3.5 w-3.5" />
                    </Button>

                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => handleDelete(acc.id, acc.upiId || acc.payeeName)}
                      disabled={deletingId === acc.id || isSelectedPrimary}
                      title={isSelectedPrimary ? 'Cannot delete active default account' : 'Delete Account'}
                      className="h-8 w-8 p-0 rounded-xl text-rose-500 hover:text-rose-700 hover:bg-rose-50 disabled:opacity-30"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ADD ACCOUNT DIALOG */}
      <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
        <DialogContent className="sm:max-w-[500px] rounded-3xl">
          <form onSubmit={handleAddSubmit}>
            <DialogHeader>
              <div className="flex items-center gap-2 mb-1">
                <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-600">
                  <Landmark className="h-5 w-5" />
                </div>
                <div>
                  <DialogTitle className="text-base font-black">Register Institutional Bank Account</DialogTitle>
                  <DialogDescription className="text-xs">
                    Configure official Trust or Bank accounts that receive student fee deposits.
                  </DialogDescription>
                </div>
              </div>
            </DialogHeader>

            <div className="space-y-3.5 py-4 text-xs">
                <div className="space-y-1">
                  <Label className="text-[10px] font-black uppercase text-slate-500">Institutional Account Purpose *</Label>
                  <Select value={formAccountPurpose} onValueChange={(v: any) => setFormAccountPurpose(v)}>
                    <SelectTrigger className="h-10 rounded-xl text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Management Account">Management Account — fee collection eligible</SelectItem>
                      <SelectItem value="FDR">FDR — not for fee collection</SelectItem>
                      <SelectItem value="Daily Expenses">Daily Expenses — not for fee collection</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-[10px] font-black uppercase text-slate-500">Account Type *</Label>
                  <Select value={formAccountType} onValueChange={(v: any) => setFormAccountType(v)}>
                    <SelectTrigger className="h-10 rounded-xl text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="TRUST">Trust Account (Educational / Gurdwara)</SelectItem>
                      <SelectItem value="CURRENT">Current Account</SelectItem>
                      <SelectItem value="SAVINGS">Savings Account</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <Label className="text-[10px] font-black uppercase text-slate-500">Bank Name *</Label>
                  <Input
                    required
                    value={formBankName}
                    onChange={e => setFormBankName(e.target.value)}
                    placeholder="e.g. Punjab &amp; Sind Bank, SBI"
                    className="h-10 rounded-xl text-xs"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <Label className="text-[10px] font-black uppercase text-slate-500">Account Holder / Trust Name *</Label>
                <Input
                  required
                  value={formPayeeName}
                  onChange={e => setFormPayeeName(e.target.value)}
                  placeholder="e.g. Sri Guru Harkrishan Public School Trust"
                  className="h-10 rounded-xl text-xs"
                />
                <p className="text-[10px] text-muted-foreground">Official beneficiary name registered with the bank.</p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-[10px] font-black uppercase text-slate-500">Bank Account Number *</Label>
                  <Input
                    value={formAccountNumber}
                    onChange={e => setFormAccountNumber(e.target.value.replace(/\s+/g, ''))}
                    placeholder="e.g. 04811000012345"
                    className="h-10 rounded-xl font-mono text-xs"
                  />
                  <p className="text-[9px] text-muted-foreground">Displayed to parents for NEFT/IMPS transfers.</p>
                </div>

                <div className="space-y-1">
                  <Label className="text-[10px] font-black uppercase text-slate-500">IFSC Code *</Label>
                  <Input
                    value={formIfscCode}
                    onChange={e => setFormIfscCode(e.target.value.toUpperCase())}
                    placeholder="e.g. PSIB0000481"
                    maxLength={11}
                    className="h-10 rounded-xl font-mono text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-[10px] font-black uppercase text-slate-500">Branch Name (Optional)</Label>
                  <Input
                    value={formBranchName}
                    onChange={e => setFormBranchName(e.target.value)}
                    placeholder="e.g. Amritsar Main Branch"
                    className="h-10 rounded-xl text-xs"
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-[10px] font-black uppercase text-slate-500">UPI ID / VPA (Optional)</Label>
                  <Input
                    value={formUpiId}
                    onChange={e => setFormUpiId(e.target.value)}
                    placeholder="e.g. school@sbi (optional)"
                    className="h-10 rounded-xl font-mono text-xs"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <div>
                  <p className="font-bold text-slate-900 dark:text-slate-100">Set as Primary Active Account</p>
                  <p className="text-[10px] text-muted-foreground">Routes student online payments and bank transfer info to this account</p>
                </div>
                <input
                  type="checkbox"
                  checked={formIsActive}
                  onChange={e => setFormIsActive(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                />
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsAddOpen(false)}
                className="rounded-xl text-xs font-bold"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isSubmitting}
                className="rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs"
              >
                {isSubmitting ? 'Saving Account...' : 'Save Bank Account'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* EDIT ACCOUNT DIALOG */}
      <Dialog open={isEditOpen} onOpenChange={setIsEditOpen}>
        <DialogContent className="sm:max-w-[500px] rounded-3xl">
          <form onSubmit={handleEditSubmit}>
            <DialogHeader>
              <DialogTitle className="text-base font-black">Edit Receiving Account</DialogTitle>
              <DialogDescription className="text-xs">
                Update institutional bank or UPI account details.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-3.5 py-4 text-xs">
                <div className="space-y-1">
                  <Label className="text-[10px] font-black uppercase text-slate-500">Institutional Account Purpose *</Label>
                  <Select value={formAccountPurpose} onValueChange={(v: any) => setFormAccountPurpose(v)}>
                    <SelectTrigger className="h-10 rounded-xl text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Management Account">Management Account — fee collection eligible</SelectItem>
                      <SelectItem value="FDR">FDR — not for fee collection</SelectItem>
                      <SelectItem value="Daily Expenses">Daily Expenses — not for fee collection</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-[10px] font-black uppercase text-slate-500">Account Type</Label>
                  <Select value={formAccountType} onValueChange={(v: any) => setFormAccountType(v)}>
                    <SelectTrigger className="h-10 rounded-xl text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="TRUST">Trust Account (Educational / Gurdwara)</SelectItem>
                      <SelectItem value="CURRENT">Current Account</SelectItem>
                      <SelectItem value="SAVINGS">Savings Account</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <Label className="text-[10px] font-black uppercase text-slate-500">Bank Name</Label>
                  <Input
                    value={formBankName}
                    onChange={e => setFormBankName(e.target.value)}
                    placeholder="e.g. Punjab &amp; Sind Bank"
                    className="h-10 rounded-xl text-xs"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <Label className="text-[10px] font-black uppercase text-slate-500">Account Holder / Trust Name *</Label>
                <Input
                  required
                  value={formPayeeName}
                  onChange={e => setFormPayeeName(e.target.value)}
                  className="h-10 rounded-xl text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-[10px] font-black uppercase text-slate-500">Account Number</Label>
                  <Input
                    value={formAccountNumber}
                    onChange={e => setFormAccountNumber(e.target.value.replace(/\s+/g, ''))}
                    placeholder="Leave blank to keep existing"
                    className="h-10 rounded-xl font-mono text-xs"
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-[10px] font-black uppercase text-slate-500">IFSC Code</Label>
                  <Input
                    value={formIfscCode}
                    onChange={e => setFormIfscCode(e.target.value.toUpperCase())}
                    maxLength={11}
                    className="h-10 rounded-xl font-mono text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-[10px] font-black uppercase text-slate-500">Branch Name</Label>
                  <Input
                    value={formBranchName}
                    onChange={e => setFormBranchName(e.target.value)}
                    className="h-10 rounded-xl text-xs"
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-[10px] font-black uppercase text-slate-500">UPI ID / VPA (Optional)</Label>
                  <Input
                    value={formUpiId}
                    onChange={e => setFormUpiId(e.target.value)}
                    placeholder="Optional UPI handle"
                    className="h-10 rounded-xl font-mono text-xs"
                  />
                </div>
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsEditOpen(false)}
                className="rounded-xl text-xs font-bold"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isSubmitting}
                className="rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs"
              >
                {isSubmitting ? 'Updating...' : 'Save Changes'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
