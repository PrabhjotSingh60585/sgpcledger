'use client';

import * as React from 'react';
import {
  Link2,
  Search,
  CheckCircle2,
  AlertCircle,
  Building2,
  UserCheck,
  ShieldAlert,
  Loader2,
  ArrowRight,
  RefreshCw,
  Fingerprint,
  Mail,
  User,
  Sparkles,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from '@/components/ui/dialog';
import { Card, CardContent } from '@/components/ui/card';
import { useToast } from '@/hooks/use-toast';
import { useData } from '@/context/data-context';

export function MapExistingStaffAccountsDialog({ trigger }: { trigger?: React.ReactNode }) {
  const [open, setOpen] = React.useState(false);
  const { toast } = useToast();
  const { currentUser, currentUserProfile, currentUserRole, isSuperAdmin, syncAllCloudDataToOffline } = useData();

  // Dialog State
  const [step, setStep] = React.useState<'select_account' | 'enter_code' | 'confirm_mapping'>('select_account');
  const [unmappedUsers, setUnmappedUsers] = React.useState<any[]>([]);
  const [isLoadingUsers, setIsLoadingUsers] = React.useState(false);
  const [searchAccountQuery, setSearchAccountQuery] = React.useState('');

  // Selected Target
  const [selectedUser, setSelectedUser] = React.useState<any | null>(null);

  // Code verification
  const [signupCodeInput, setSignupCodeInput] = React.useState('');
  const [isVerifyingCode, setIsVerifyingCode] = React.useState(false);
  const [verifiedEmployee, setVerifiedEmployee] = React.useState<any | null>(null);
  const [codeVerificationError, setCodeVerificationError] = React.useState<string | null>(null);

  // Mapping in progress
  const [isCommittingMapping, setIsCommittingMapping] = React.useState(false);

  // Fetch unmapped users when dialog opens
  const fetchUnmappedUsers = React.useCallback(async () => {
    if (!currentUser) return;
    setIsLoadingUsers(true);
    try {
      const token = await currentUser.getIdToken();
      const res = await fetch('/api/auth/map-staff-account?action=unmapped-users', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setUnmappedUsers(data.unmappedUsers || []);
      } else {
        toast({
          variant: 'destructive',
          title: 'Error loading unmapped accounts',
          description: data.error || 'Could not fetch unmapped accounts.',
        });
      }
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'Error',
        description: (err instanceof Error ? err.message : String(err)) || 'Failed to connect to directory.',
      });
    } finally {
      setIsLoadingUsers(false);
    }
  }, [currentUser, toast]);

  React.useEffect(() => {
    if (open) {
      setStep('select_account');
      setSelectedUser(null);
      setSignupCodeInput('');
      setVerifiedEmployee(null);
      setCodeVerificationError(null);
      void fetchUnmappedUsers();
    }
  }, [open, fetchUnmappedUsers]);

  // Filtered unmapped list
  const filteredUsers = React.useMemo(() => {
    const q = searchAccountQuery.trim().toLowerCase();
    if (!q) return unmappedUsers;
    return unmappedUsers.filter(
      (u) =>
        (u.name && u.name.toLowerCase().includes(q)) ||
        (u.email && u.email.toLowerCase().includes(q)) ||
        (u.designation && u.designation.toLowerCase().includes(q)) ||
        (u.uid && u.uid.toLowerCase().includes(q))
    );
  }, [unmappedUsers, searchAccountQuery]);

  // Handle Verify Code
  const handleVerifyCode = async () => {
    const cleanCode = signupCodeInput.trim().toUpperCase();
    if (!cleanCode) {
      setCodeVerificationError('Please enter a valid unique staff code (e.g. BAS01).');
      return;
    }

    setIsVerifyingCode(true);
    setCodeVerificationError(null);
    setVerifiedEmployee(null);

    try {
      const token = await currentUser?.getIdToken();
      const res = await fetch(
        `/api/auth/map-staff-account?action=verify-code&code=${encodeURIComponent(cleanCode)}&userId=${encodeURIComponent(selectedUser?.uid || '')}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      const data = await res.json();

      if (res.ok && data.success && data.employee) {
        setVerifiedEmployee(data.employee);
        setStep('confirm_mapping');
      } else {
        setCodeVerificationError(data.error || `Code "${cleanCode}" could not be verified.`);
      }
    } catch (err: unknown) {
      setCodeVerificationError((err instanceof Error ? err.message : String(err)) || 'Error communicating with Staff Dossier registry.');
    } finally {
      setIsVerifyingCode(false);
    }
  };

  // Handle Confirm and Commit Mapping
  const handleConfirmMapping = async () => {
    if (!selectedUser || !verifiedEmployee) return;

    setIsCommittingMapping(true);
    try {
      const token = await currentUser?.getIdToken();
      const res = await fetch('/api/auth/map-staff-account', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          userId: selectedUser.uid,
          signupCode: verifiedEmployee.signupCode,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to complete staff account mapping.');
      }

      toast({
        title: 'Account Mapped Successfully 🟢',
        description: data.message || `${selectedUser.email} is now linked to ${verifiedEmployee.name}.`,
      });

      // Refresh data
      void syncAllCloudDataToOffline();
      setOpen(false);
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'Mapping Failed',
        description: (err instanceof Error ? err.message : String(err)) || 'Could not commit staff account mapping.',
      });
    } finally {
      setIsCommittingMapping(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger || (
          <Button
            variant="outline"
            size="sm"
            className="h-9 rounded-xl font-bold text-xs border-indigo-500/40 text-indigo-700 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 gap-1.5 shadow-sm"
          >
            <Link2 className="h-3.5 w-3.5 text-indigo-600" />
            <span>Map Existing Staff Accounts</span>
          </Button>
        )}
      </DialogTrigger>

      <DialogContent className="max-w-2xl max-h-[90vh] flex flex-col p-0 rounded-[2.5rem] border-none shadow-2xl bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">
        {/* Header */}
        <DialogHeader className="p-6 pb-4 border-b bg-gradient-to-r from-indigo-500/10 via-indigo-500/5 to-transparent">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-indigo-600 rounded-2xl text-white shadow-md">
              <Link2 className="h-5 w-5" />
            </div>
            <div>
              <DialogTitle className="text-xl font-black">
                Map Existing Staff Accounts Using Unique Code
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground mt-0.5">
                Link previously registered staff login accounts directly to their official Staff Dossier / Roster record.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {/* Body content based on step */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* STEP 1: Select Unmapped User */}
          {step === 'select_account' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Search unmapped accounts by email, name, or UID..."
                    value={searchAccountQuery}
                    onChange={(e) => setSearchAccountQuery(e.target.value)}
                    className="pl-9 h-10 rounded-xl text-xs font-semibold"
                  />
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={fetchUnmappedUsers}
                  disabled={isLoadingUsers}
                  className="h-10 rounded-xl font-bold text-xs gap-1.5 shrink-0"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${isLoadingUsers ? 'animate-spin' : ''}`} />
                  <span>Refresh</span>
                </Button>
              </div>

              {isLoadingUsers ? (
                <div className="py-12 flex flex-col items-center justify-center gap-2 text-muted-foreground">
                  <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
                  <span className="text-xs font-bold">Scanning for unmapped staff accounts...</span>
                </div>
              ) : filteredUsers.length === 0 ? (
                <div className="py-12 text-center rounded-2xl border border-dashed p-6 space-y-2">
                  <UserCheck className="h-10 w-10 text-emerald-500 mx-auto" />
                  <p className="font-bold text-sm">No Unmapped Accounts Found</p>
                  <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                    All registered staff accounts in this branch have already been mapped to their official Staff Dossier records!
                  </p>
                </div>
              ) : (
                <div className="space-y-2 max-h-[360px] overflow-y-auto pr-1">
                  <p className="text-[11px] font-black uppercase tracking-wider text-muted-foreground px-1">
                    Select an unmapped staff login account ({filteredUsers.length} found):
                  </p>
                  {filteredUsers.map((u) => (
                    <div
                      key={u.uid}
                      onClick={() => {
                        setSelectedUser(u);
                        setStep('enter_code');
                      }}
                      className="p-3.5 rounded-2xl border bg-slate-50/60 dark:bg-slate-800/40 hover:bg-indigo-50/70 dark:hover:bg-indigo-950/30 hover:border-indigo-300 transition-all cursor-pointer flex items-center justify-between gap-3 group"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="h-10 w-10 rounded-xl bg-indigo-100 dark:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 font-black text-sm flex items-center justify-center shrink-0">
                          {(u.name || u.email || '?').charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <p className="font-bold text-xs truncate group-hover:text-indigo-600 transition-colors">
                            {u.displayName || u.name}
                          </p>
                          <p className="text-[11px] text-muted-foreground truncate">{u.email}</p>
                          <div className="flex items-center gap-2 mt-1">
                            <Badge variant="outline" className="text-[9px] font-bold px-1.5 py-0">
                              {u.designation || 'Staff'}
                            </Badge>
                            {u.branchCode && (
                              <Badge className="bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200 text-[9px] font-black px-1.5 py-0">
                                {u.branchCode}
                              </Badge>
                            )}
                          </div>
                        </div>
                      </div>

                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-8 rounded-xl font-bold text-xs gap-1 text-indigo-600 group-hover:bg-indigo-100 dark:group-hover:bg-indigo-900/50"
                      >
                        <span>Select</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* STEP 2: Enter Unique Staff Code */}
          {step === 'enter_code' && selectedUser && (
            <div className="space-y-5">
              <Card className="rounded-2xl border bg-indigo-50/40 dark:bg-indigo-950/20 border-indigo-200 dark:border-indigo-900/50">
                <CardContent className="p-4 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="h-10 w-10 rounded-xl bg-indigo-600 text-white font-black text-sm flex items-center justify-center shrink-0">
                      {(selectedUser.name || selectedUser.email).charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <span className="text-[10px] font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                        Selected Login Account
                      </span>
                      <p className="font-bold text-xs truncate">{selectedUser.displayName || selectedUser.name}</p>
                      <p className="text-[11px] text-muted-foreground truncate">{selectedUser.email}</p>
                    </div>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setStep('select_account')}
                    className="h-7 text-xs font-bold text-muted-foreground hover:text-foreground"
                  >
                    Change
                  </Button>
                </CardContent>
              </Card>

              <div className="space-y-3">
                <Label className="text-xs font-black uppercase tracking-wider flex items-center gap-2">
                  <Fingerprint className="h-4 w-4 text-indigo-600" />
                  <span>Enter Staff Unique Signup Code</span>
                </Label>
                <div className="relative">
                  <Input
                    placeholder="e.g. BAS01, NAB02, PAT03"
                    value={signupCodeInput}
                    onChange={(e) => {
                      setSignupCodeInput(e.target.value.toUpperCase());
                      setCodeVerificationError(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        void handleVerifyCode();
                      }
                    }}
                    autoFocus
                    className="h-12 rounded-2xl font-black text-sm uppercase tracking-widest pl-4 pr-24 border-indigo-200 focus-visible:ring-indigo-500"
                  />
                  <Button
                    type="button"
                    onClick={handleVerifyCode}
                    disabled={isVerifyingCode || !signupCodeInput.trim()}
                    className="absolute right-1.5 top-1.5 h-9 rounded-xl font-black text-xs bg-indigo-600 hover:bg-indigo-700 text-white shadow-md gap-1.5"
                  >
                    {isVerifyingCode ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                    <span>Verify Code</span>
                  </Button>
                </div>
                <p className="text-[11px] text-muted-foreground leading-relaxed">
                  Enter the unique branch-prefixed signup code generated for this staff member in Staff Dossier / Roster. The system will automatically retrieve their official dossier record.
                </p>

                {codeVerificationError && (
                  <div className="p-3.5 rounded-xl bg-destructive/10 border border-destructive/30 text-destructive text-xs font-bold flex items-start gap-2.5 animate-in fade-in">
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>{codeVerificationError}</span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* STEP 3: Confirmation Screen */}
          {step === 'confirm_mapping' && selectedUser && verifiedEmployee && (
            <div className="space-y-5 animate-in fade-in">
              <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 text-xs text-amber-900 dark:text-amber-200 space-y-1">
                <p className="font-black flex items-center gap-1.5">
                  <ShieldAlert className="h-4 w-4 text-amber-600" />
                  Confirmation & Verification
                </p>
                <p className="leading-relaxed">
                  Review the account and staff dossier details below. Once confirmed, this login account will be permanently bound to this staff member&apos;s dossier, inheriting branch assignments and configured permissions.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Login Account Box */}
                <div className="p-4 rounded-2xl border bg-slate-50 dark:bg-slate-800/40 space-y-2.5">
                  <div className="flex items-center gap-2 text-indigo-600 font-black text-[10px] uppercase tracking-wider">
                    <Mail className="h-3.5 w-3.5" />
                    Login User Account
                  </div>
                  <div>
                    <span className="text-[10px] text-muted-foreground">User Name</span>
                    <p className="font-bold text-xs">{selectedUser.displayName || selectedUser.name}</p>
                  </div>
                  <div>
                    <span className="text-[10px] text-muted-foreground">Email Address</span>
                    <p className="font-bold text-xs">{selectedUser.email}</p>
                  </div>
                  <div>
                    <span className="text-[10px] text-muted-foreground">Current Designation</span>
                    <p className="font-bold text-xs">{selectedUser.designation || 'Staff'}</p>
                  </div>
                </div>

                {/* Staff Dossier Box */}
                <div className="p-4 rounded-2xl border bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800 space-y-2.5">
                  <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400 font-black text-[10px] uppercase tracking-wider">
                    <UserCheck className="h-3.5 w-3.5" />
                    Matched Staff Dossier
                  </div>
                  <div>
                    <span className="text-[10px] text-muted-foreground">Official Staff Name</span>
                    <p className="font-black text-xs text-emerald-900 dark:text-emerald-200">{verifiedEmployee.name}</p>
                  </div>
                  <div>
                    <span className="text-[10px] text-muted-foreground">Unique Signup Code</span>
                    <p className="font-black text-xs text-emerald-700 dark:text-emerald-400">{verifiedEmployee.signupCode}</p>
                  </div>
                  <div>
                    <span className="text-[10px] text-muted-foreground">Designation & Staff ID</span>
                    <p className="font-bold text-xs">
                      {verifiedEmployee.designation} · {verifiedEmployee.employeeId}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <DialogFooter className="p-6 border-t bg-slate-50 dark:bg-slate-900/80 flex items-center justify-between">
          {step === 'select_account' ? (
            <Button variant="ghost" onClick={() => setOpen(false)} className="rounded-xl font-bold text-xs">
              Close
            </Button>
          ) : step === 'enter_code' ? (
            <>
              <Button variant="ghost" onClick={() => setStep('select_account')} className="rounded-xl font-bold text-xs">
                Back to Accounts
              </Button>
              <Button
                onClick={handleVerifyCode}
                disabled={isVerifyingCode || !signupCodeInput.trim()}
                className="font-bold text-xs bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl shadow-md gap-1.5"
              >
                {isVerifyingCode ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ArrowRight className="h-3.5 w-3.5" />}
                <span>Verify Code</span>
              </Button>
            </>
          ) : (
            <>
              <Button
                variant="ghost"
                onClick={() => setStep('enter_code')}
                disabled={isCommittingMapping}
                className="rounded-xl font-bold text-xs"
              >
                Back
              </Button>
              <Button
                onClick={handleConfirmMapping}
                disabled={isCommittingMapping}
                className="font-black text-xs bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl shadow-lg gap-2 px-5"
              >
                {isCommittingMapping ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" />
                )}
                <span>Confirm & Link Account</span>
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
