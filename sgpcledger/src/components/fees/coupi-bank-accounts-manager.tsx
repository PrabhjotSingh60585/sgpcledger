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
  const [formAccountType, setFormAccountType] = React.useState<'CURRENT' | 'SAVINGS'>('CURRENT');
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
          title: 'COUPI Error',
          description: data.error || 'Failed to load receiving accounts',
        });
      }
    } catch (e: any) {
      console.warn('Could not load COUPI accounts:', e);
      toast({
        variant: 'destructive',
        title: 'Connection Notice',
        description: 'COUPI PG gateway is currently unreachable. Please check Gateway API URL.',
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
    setFormUpiId(acc.upiId);
    setFormPayeeName(acc.payeeName);
    setFormBankName(acc.bankName || '');
    setFormAccountNumber(''); // Keep empty so user only types if replacing
    setFormIfscCode(acc.ifscCode || '');
    setFormAccountType(acc.accountType || 'CURRENT');
    setFormIsActive(acc.isActive);
    setIsEditOpen(true);
  };

  // Submit Add
  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formUpiId.trim()) {
      toast({ variant: 'destructive', title: 'Validation Error', description: 'Receiving UPI ID / VPA is required.' });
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
            upiId: formUpiId.trim(),
            payeeName: formPayeeName.trim() || 'SGPC Treasury',
            bankName: formBankName.trim() || undefined,
            accountNumber: formAccountNumber.trim() || undefined,
            ifscCode: formIfscCode.trim() ? formIfscCode.trim().toUpperCase() : undefined,
            accountType: formAccountType,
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
            upiId: formUpiId.trim(),
            payeeName: formPayeeName.trim(),
            bankName: formBankName.trim() || undefined,
            accountNumber: formAccountNumber.trim() || undefined,
            ifscCode: formIfscCode.trim() ? formIfscCode.trim().toUpperCase() : undefined,
            accountType: formAccountType,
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
        toast({ title: 'Primary Account Changed', description: data.message });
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

  // Toggle Account Active / Inactive
  const handleToggle = async (accountId: string) => {
    try {
      const token = await getAuthToken();
      const res = await fetch('/api/coupi/accounts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: 'toggle',
          accountId,
          branchId,
        }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        toast({ title: 'Status Toggled', description: data.message });
        loadData();
      } else {
        toast({ variant: 'destructive', title: 'Action Failed', description: data.error });
      }
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Network Error', description: err.message });
    }
  };

  // Verify Account Connectivity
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
        toast({ title: 'Verification Succeeded', description: data.message });
        loadData();
      } else {
        toast({ variant: 'destructive', title: 'Verification Failed', description: data.error });
      }
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Network Error', description: err.message });
    } finally {
      setVerifyingId(null);
    }
  };

  // Delete Account
  const handleDelete = async (accountId: string, upiId: string) => {
    if (!confirm(`Are you sure you want to delete receiving account "${upiId}"?`)) return;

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
        toast({ title: 'Account Deleted', description: data.message });
        loadData();
      } else {
        toast({ variant: 'destructive', title: 'Deletion Blocked', description: data.error });
      }
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Network Error', description: err.message });
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl bg-gradient-to-r from-emerald-950/40 via-teal-950/20 to-slate-900/60 border border-emerald-500/20 backdrop-blur-sm">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-emerald-600/20 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
            <Landmark className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-black text-slate-900 dark:text-slate-100">
                COUPI Receiving Bank & UPI Accounts
              </h3>
              <Badge variant="outline" className="border-emerald-500/30 text-emerald-600 bg-emerald-500/10 text-[9px] font-black uppercase">
                {testMode ? 'Sandbox' : 'Live Production'}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              Receives student fee payments directly into institutional treasury without merchant admin dependency.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={loadData}
            disabled={isLoading}
            className="h-9 rounded-xl border-slate-200 dark:border-slate-800 text-xs font-bold gap-1.5"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Sync Engine</span>
          </Button>

          <Button
            size="sm"
            onClick={() => setIsAddOpen(true)}
            disabled={!gatewayConfigured}
            className="h-9 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs gap-1.5 shadow-sm"
          >
            <Plus className="h-4 w-4" />
            <span>Add Bank Account</span>
          </Button>
        </div>
      </div>

      {/* Linked Credit Observers Health Bar */}
      {observers?.observers && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="flex items-center justify-between p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs shadow-sm">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-lg bg-blue-500/10 text-blue-500">
                <Mail className="h-4 w-4" />
              </div>
              <div>
                <p className="font-bold text-slate-800 dark:text-slate-200">Gmail IMAP Credit Observer</p>
                <p className="text-[10px] text-muted-foreground">RFC 2177 Push Sockets &lt;400ms</p>
              </div>
            </div>
            <Badge
              variant="outline"
              className={
                observers.observers.gmail?.isLoggedIn || observers.observers.gmail?.status === 'CONNECTED'
                  ? 'border-emerald-500 text-emerald-600 bg-emerald-500/10 font-black text-[9px]'
                  : 'border-amber-500 text-amber-600 bg-amber-500/10 font-black text-[9px]'
              }
            >
              {observers.observers.gmail?.isLoggedIn || observers.observers.gmail?.status === 'CONNECTED' ? '● Online' : '○ Standby'}
            </Badge>
          </div>

          <div className="flex items-center justify-between p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs shadow-sm">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-lg bg-purple-500/10 text-purple-500">
                <Smartphone className="h-4 w-4" />
              </div>
              <div>
                <p className="font-bold text-slate-800 dark:text-slate-200">Android SMS Observer Mesh</p>
                <p className="text-[10px] text-muted-foreground">
                  {observers.observers.android?.totalDevices || 0} Paired Android Terminal(s)
                </p>
              </div>
            </div>
            <Badge
              variant="outline"
              className={
                (observers.observers.android?.totalDevices || 0) > 0
                  ? 'border-emerald-500 text-emerald-600 bg-emerald-500/10 font-black text-[9px]'
                  : 'border-slate-400 text-slate-500 bg-slate-50 font-black text-[9px]'
              }
            >
              {(observers.observers.android?.totalDevices || 0) > 0 ? '● Active' : '○ None Paired'}
            </Badge>
          </div>
        </div>
      )}

      {/* Accounts List / Cards */}
      {isLoading ? (
        <div className="p-8 text-center text-xs text-muted-foreground">
          <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2 text-emerald-600" />
          Synchronizing receiving accounts with COUPI payment core...
        </div>
      ) : accounts.length === 0 ? (
        <Card className="rounded-2xl border-dashed border-2 border-slate-200 dark:border-slate-800 p-8 text-center">
          <Landmark className="h-8 w-8 text-slate-400 mx-auto mb-2" />
          <h4 className="text-sm font-bold text-slate-800 dark:text-slate-200">No Receiving Accounts Configured</h4>
          <p className="text-xs text-muted-foreground max-w-md mx-auto mt-1 mb-4">
            Add an authorized institutional bank account or UPI VPA to start accepting online student fee payments directly.
          </p>
          <Button
            size="sm"
            onClick={() => setIsAddOpen(true)}
            className="rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs"
          >
            <Plus className="h-4 w-4 mr-1" />
            Add First Bank Account
          </Button>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-3">
          {accounts.map(acc => {
            const isSelectedPrimary = acc.isActive;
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
                      <span className="font-mono text-sm font-black text-slate-900 dark:text-slate-100">
                        {acc.upiId}
                      </span>
                      {isSelectedPrimary ? (
                        <Badge className="bg-emerald-600 text-white font-black text-[9px] uppercase px-2 py-0.5 gap-1">
                          <Check className="h-3 w-3" />
                          Default Active Receiving Account
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="text-slate-500 font-bold text-[9px] uppercase">
                          Standby Secondary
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
                        {acc.verificationStatus === 'VERIFIED' ? '✓ Gateway Verified' : 'Pending Verification'}
                      </Badge>

                      {acc.isSlotBusy && (
                        <Badge variant="outline" className="border-rose-500 text-rose-600 bg-rose-50 font-bold text-[9px] animate-pulse">
                          Slot In-Use
                        </Badge>
                      )}
                    </div>

                    <div className="flex items-center gap-3 text-xs text-muted-foreground flex-wrap">
                      <span>
                        <strong>Payee:</strong> {acc.payeeName}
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
                      <span>
                        <strong>Type:</strong> {acc.accountType}
                      </span>
                    </div>

                    {acc.lastVerifiedAt && (
                      <p className="text-[10px] text-slate-400">
                        Last ping verified: {new Date(acc.lastVerifiedAt).toLocaleString()}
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
                      title="Test connection and verify account"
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
                      onClick={() => handleDelete(acc.id, acc.upiId)}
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
        <DialogContent className="sm:max-w-[480px] rounded-3xl">
          <form onSubmit={handleAddSubmit}>
            <DialogHeader>
              <div className="flex items-center gap-2 mb-1">
                <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-600">
                  <Landmark className="h-5 w-5" />
                </div>
                <div>
                  <DialogTitle className="text-base font-black">Register Receiving Bank Account</DialogTitle>
                  <DialogDescription className="text-xs">
                    Adds the account directly into the authoritative COUPI PG engine.
                  </DialogDescription>
                </div>
              </div>
            </DialogHeader>

            <div className="space-y-3.5 py-4 text-xs">
              <div className="space-y-1">
                <Label className="text-[10px] font-black uppercase text-slate-500">Receiving UPI ID / VPA *</Label>
                <Input
                  required
                  value={formUpiId}
                  onChange={e => setFormUpiId(e.target.value)}
                  placeholder="e.g. sgpc.treasury@sbi or 9876543210@upi"
                  className="h-10 rounded-xl font-mono text-xs"
                />
                <p className="text-[10px] text-muted-foreground">The authoritative UPI handle that collects fee transfers.</p>
              </div>

              <div className="space-y-1">
                <Label className="text-[10px] font-black uppercase text-slate-500">Account Holder / Payee Name *</Label>
                <Input
                  required
                  value={formPayeeName}
                  onChange={e => setFormPayeeName(e.target.value)}
                  placeholder="e.g. SGPC Central School Treasury"
                  className="h-10 rounded-xl text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-[10px] font-black uppercase text-slate-500">Bank Name (Optional)</Label>
                  <Input
                    value={formBankName}
                    onChange={e => setFormBankName(e.target.value)}
                    placeholder="e.g. State Bank of India"
                    className="h-10 rounded-xl text-xs"
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-[10px] font-black uppercase text-slate-500">Account Type</Label>
                  <Select value={formAccountType} onValueChange={(v: any) => setFormAccountType(v)}>
                    <SelectTrigger className="h-10 rounded-xl text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="CURRENT">Current Account</SelectItem>
                      <SelectItem value="SAVINGS">Savings Account</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-[10px] font-black uppercase text-slate-500">Bank Account Number (Optional)</Label>
                  <Input
                    type="password"
                    value={formAccountNumber}
                    onChange={e => setFormAccountNumber(e.target.value)}
                    placeholder="••••••••••••"
                    className="h-10 rounded-xl font-mono text-xs"
                  />
                  <p className="text-[9px] text-muted-foreground">Masked upon saving.</p>
                </div>

                <div className="space-y-1">
                  <Label className="text-[10px] font-black uppercase text-slate-500">IFSC Code (Optional)</Label>
                  <Input
                    value={formIfscCode}
                    onChange={e => setFormIfscCode(e.target.value.toUpperCase())}
                    placeholder="e.g. SBIN0001234"
                    maxLength={11}
                    className="h-10 rounded-xl font-mono text-xs"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <div>
                  <p className="font-bold text-slate-900 dark:text-slate-100">Set as Primary Active VPA</p>
                  <p className="text-[10px] text-muted-foreground">Automatically routes student checkout sessions to this account</p>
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
                {isSubmitting ? 'Registering with Gateway...' : 'Save & Register in COUPI'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* EDIT ACCOUNT DIALOG */}
      <Dialog open={isEditOpen} onOpenChange={setIsEditOpen}>
        <DialogContent className="sm:max-w-[480px] rounded-3xl">
          <form onSubmit={handleEditSubmit}>
            <DialogHeader>
              <DialogTitle className="text-base font-black">Edit Receiving Account</DialogTitle>
              <DialogDescription className="text-xs">
                Update account details stored inside COUPI PG.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-3.5 py-4 text-xs">
              <div className="space-y-1">
                <Label className="text-[10px] font-black uppercase text-slate-500">Receiving UPI ID / VPA *</Label>
                <Input
                  required
                  value={formUpiId}
                  onChange={e => setFormUpiId(e.target.value)}
                  className="h-10 rounded-xl font-mono text-xs"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-[10px] font-black uppercase text-slate-500">Account Holder / Payee Name *</Label>
                <Input
                  required
                  value={formPayeeName}
                  onChange={e => setFormPayeeName(e.target.value)}
                  className="h-10 rounded-xl text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-[10px] font-black uppercase text-slate-500">Bank Name</Label>
                  <Input
                    value={formBankName}
                    onChange={e => setFormBankName(e.target.value)}
                    className="h-10 rounded-xl text-xs"
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-[10px] font-black uppercase text-slate-500">Account Type</Label>
                  <Select value={formAccountType} onValueChange={(v: any) => setFormAccountType(v)}>
                    <SelectTrigger className="h-10 rounded-xl text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="CURRENT">Current Account</SelectItem>
                      <SelectItem value="SAVINGS">Savings Account</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-[10px] font-black uppercase text-slate-500">New Account Number</Label>
                  <Input
                    type="password"
                    value={formAccountNumber}
                    onChange={e => setFormAccountNumber(e.target.value)}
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
