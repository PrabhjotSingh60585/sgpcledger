'use client';

import * as React from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { useData } from '@/context/data-context';
import { firebaseConfig } from '@/firebase/config';
import { auth } from '@/firebase';
import {
  Trash2,
  ExternalLink,
  ShieldAlert,
  Loader2,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Server,
  Database,
  Users,
  Search,
} from 'lucide-react';
import { ScrollArea } from '@/components/ui/scroll-area';

export function BackendAccountManagerDialog({
  open: externalOpen,
  onOpenChange: setExternalOpen,
}: {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
} = {}) {
  const [internalOpen, setInternalOpen] = React.useState(false);
  const isControlled = externalOpen !== undefined;
  const open = isControlled ? externalOpen : internalOpen;
  const setOpen = isControlled ? setExternalOpen! : setInternalOpen;

  const { allUsers, currentUserRole, cleanupOrphanedAuthUsers } = useData();
  const { toast } = useToast();

  const [targetEmail, setTargetEmail] = React.useState('');
  const [isDeleting, setIsDeleting] = React.useState(false);
  const [deleteResult, setDeleteResult] = React.useState<{
    success: boolean;
    message: string;
  } | null>(null);

  const [isCleaningOrphans, setIsCleaningOrphans] = React.useState(false);
  const [orphanResult, setOrphanResult] = React.useState<{
    success: boolean;
    message: string;
    deletedCount?: number;
    deletedUsers?: Array<{ uid: string; email?: string }>;
  } | null>(null);

  const projectId = firebaseConfig.projectId || 'studio-2642813347-1f8c4';
  const firebaseAuthConsoleUrl = `https://console.firebase.google.com/project/${projectId}/authentication/users`;
  const firestoreConsoleUrl = `https://console.firebase.google.com/project/${projectId}/firestore`;

  const handleDeleteByEmail = async (emailToDelete?: string) => {
    const email = (emailToDelete || targetEmail).trim().toLowerCase();
    if (!email) {
      toast({
        variant: 'destructive',
        title: 'Email Required',
        description: 'Please enter the email address to delete from Firebase Auth backend.',
      });
      return;
    }

    setIsDeleting(true);
    setDeleteResult(null);

    try {
      const accessToken = await auth.currentUser?.getIdToken();
      const res = await fetch('/api/auth/delete-user', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        },
        body: JSON.stringify({ email }),
      });
      let data: any = null;
      try {
        const contentType = res.headers.get('content-type') || '';
        if (contentType.includes('application/json')) {
          data = await res.json();
        } else {
          const txt = await res.text();
          data = { success: false, error: txt.slice(0, 120) || 'Server returned non-JSON response' };
        }
      } catch {
        data = { success: false, error: 'Could not parse response from server' };
      }

      if (res.ok && data?.success) {
        setDeleteResult({
          success: true,
          message: data.message || `Account with email "${email}" has been permanently deleted from Firebase Auth.`,
        });
        toast({
          title: 'Account Deleted from Backend 🟢',
          description: `User "${email}" was wiped from Firebase Auth. You can now re-invite or re-create this email without conflict.`,
        });
        setTargetEmail('');
      } else {
        setDeleteResult({
          success: false,
          message: data.error || 'Failed to delete account from Firebase Auth backend.',
        });
        toast({
          variant: 'destructive',
          title: 'Deletion Failed',
          description: data.error || 'Could not delete user from Firebase Auth backend.',
        });
      }
    } catch (err: any) {
      setDeleteResult({
        success: false,
        message: err?.message || 'Network error occurred while contacting deletion backend.',
      });
      toast({
        variant: 'destructive',
        title: 'Backend Error',
        description: err?.message || 'Failed to contact backend deletion route.',
      });
    } finally {
      setIsDeleting(false);
    }
  };

  const handlePurgeAllOrphans = async () => {
    setIsCleaningOrphans(true);
    setOrphanResult(null);

    try {
      const res = await cleanupOrphanedAuthUsers();
      if (res.success) {
        setOrphanResult({
          success: true,
          message: res.message || `Cleaned up ${res.deletedCount || 0} orphaned accounts.`,
          deletedCount: res.deletedCount,
        });
        toast({
          title: 'Orphaned Accounts Purged 🟢',
          description: res.message || 'All orphaned Firebase Auth accounts have been removed.',
        });
      } else {
        setOrphanResult({
          success: false,
          message: res.error || 'Failed to purge orphaned accounts.',
        });
        toast({
          variant: 'destructive',
          title: 'Purge Incomplete',
          description: res.error || 'Could not purge orphaned accounts.',
        });
      }
    } catch (err: any) {
      setOrphanResult({
        success: false,
        message: err?.message || 'Error occurred during orphan purge.',
      });
      toast({
        variant: 'destructive',
        title: 'Purge Failed',
        description: err?.message || 'Error during backend cleanup.',
      });
    } finally {
      setIsCleaningOrphans(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {!isControlled && (
        <DialogTrigger asChild>
          <Button
            variant="outline"
            size="sm"
            className="h-10 rounded-xl font-black text-xs border border-destructive/30 text-destructive hover:bg-destructive/10 gap-1.5 shadow-sm"
            title="Delete accounts from Firebase Authentication backend or manage manually"
          >
            <Trash2 className="h-3.5 w-3.5 text-destructive" />
            <span>Backend Account Deleter</span>
          </Button>
        </DialogTrigger>
      )}

      <DialogContent className="sm:max-w-2xl max-h-[92vh] flex flex-col rounded-[2.5rem] border-none shadow-2xl p-0 overflow-hidden text-slate-900 dark:text-slate-100 bg-background">
        <DialogHeader className="p-6 md:p-8 pb-5 bg-gradient-to-br from-destructive/10 via-amber-500/5 to-transparent border-b shrink-0">
          <div className="flex items-center gap-4">
            <div className="h-14 w-14 rounded-2xl bg-destructive/10 border border-destructive/20 flex items-center justify-center text-destructive shadow-sm shrink-0">
              <Server className="h-7 w-7" />
            </div>
            <div>
              <DialogTitle className="text-2xl font-black tracking-tight text-foreground flex items-center gap-2">
                Firebase Backend Account Deleter & Console
                <Badge className="bg-destructive/20 text-destructive border-none text-[9px] font-black uppercase">
                  Admin Tool
                </Badge>
              </DialogTitle>
              <DialogDescription className="text-xs font-medium text-muted-foreground mt-1">
                Permanently purge accounts from Google Firebase Authentication backend to resolve &quot;email already in use&quot; errors or manage directly in Firebase Console.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <ScrollArea className="flex-1 px-6 md:px-8 py-6">
          <div className="space-y-6">
            {/* Section 1: Direct Delete by Email */}
            <div className="p-6 rounded-[2rem] bg-card border shadow-sm space-y-4">
              <div className="flex items-center gap-3">
                <div className="h-9 w-9 rounded-xl bg-destructive/10 text-destructive flex items-center justify-center font-bold">
                  <Trash2 className="h-4 w-4" />
                </div>
                <div>
                  <h4 className="font-black text-sm uppercase tracking-tight text-foreground">
                    1. Purge Specific Email from Firebase Auth
                  </h4>
                  <p className="text-[11px] text-muted-foreground">
                    If an email fails to invite because it already exists in the backend, enter it below to wipe it completely.
                  </p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-center gap-3 pt-1">
                <div className="relative flex-1 w-full">
                  <Search className="absolute left-3.5 top-3.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    type="email"
                    placeholder="Enter user email (e.g. user@gmail.com)..."
                    value={targetEmail}
                    onChange={(e) => setTargetEmail(e.target.value)}
                    className="h-11 pl-10 rounded-2xl bg-muted/40 font-mono text-xs font-bold"
                  />
                </div>
                <Button
                  type="button"
                  disabled={isDeleting || !targetEmail.trim()}
                  onClick={() => handleDeleteByEmail()}
                  className="h-11 px-6 rounded-2xl font-black uppercase text-xs tracking-wider bg-destructive hover:bg-destructive/90 text-white shadow-md gap-2 active:scale-95 transition-all w-full sm:w-auto shrink-0"
                >
                  {isDeleting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                  {isDeleting ? 'Deleting...' : 'Delete from Backend'}
                </Button>
              </div>

              {deleteResult && (
                <div
                  className={`p-3.5 rounded-2xl border text-xs flex items-start gap-2.5 animate-in fade-in ${
                    deleteResult.success
                      ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-800 dark:text-emerald-300'
                      : 'bg-destructive/10 border-destructive/20 text-destructive'
                  }`}
                >
                  {deleteResult.success ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600" />
                  ) : (
                    <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                  )}
                  <p className="font-semibold">{deleteResult.message}</p>
                </div>
              )}
            </div>

            {/* Section 2: Quick Delete from Current Users List */}
            <div className="p-6 rounded-[2rem] bg-card border shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="h-9 w-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center font-bold">
                    <Users className="h-4 w-4" />
                  </div>
                  <div>
                    <h4 className="font-black text-sm uppercase tracking-tight text-foreground">
                      2. Registered Accounts in Workspace ({allUsers?.length || 0})
                    </h4>
                    <p className="text-[11px] text-muted-foreground">
                      Click &quot;Purge Backend&quot; next to any user to wipe them completely from Firebase Auth.
                    </p>
                  </div>
                </div>
              </div>

              <div className="max-h-48 overflow-y-auto space-y-2 pr-1 divide-y divide-muted/40">
                {(allUsers || []).map((u) => (
                  <div
                    key={u.uid}
                    className="flex items-center justify-between pt-2 pb-1 text-xs gap-3 hover:bg-muted/30 p-2 rounded-xl transition-colors"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-foreground truncate">{u.displayName || u.email}</span>
                        <Badge className="text-[8px] bg-muted font-bold border-none uppercase px-1.5 py-0.5">
                          {u.role || 'user'}
                        </Badge>
                      </div>
                      <p className="font-mono text-[10px] text-muted-foreground truncate">{u.email}</p>
                    </div>

                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      disabled={isDeleting}
                      onClick={() => handleDeleteByEmail(u.email)}
                      className="h-8 rounded-xl font-black text-[9px] uppercase tracking-wider px-3 gap-1 shadow-sm shrink-0"
                    >
                      <Trash2 className="h-3 w-3" />
                      Purge Backend
                    </Button>
                  </div>
                ))}
              </div>
            </div>

            {/* Section 3: Bulk Purge Orphaned Accounts */}
            <div className="p-6 rounded-[2rem] bg-amber-500/10 border border-amber-500/20 space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-3">
                <div className="flex items-center gap-3">
                  <div className="h-9 w-9 rounded-xl bg-amber-500/20 text-amber-700 dark:text-amber-400 flex items-center justify-center font-bold">
                    <RefreshCw className={`h-4 w-4 ${isCleaningOrphans ? 'animate-spin' : ''}`} />
                  </div>
                  <div>
                    <h4 className="font-black text-sm uppercase tracking-tight text-amber-900 dark:text-amber-200">
                      3. Purge All Orphaned Firebase Auth Accounts
                    </h4>
                    <p className="text-[11px] text-amber-800/80 dark:text-amber-300/80">
                      Scans Firebase Auth and deletes accounts that were removed from the ledger app.
                    </p>
                  </div>
                </div>

                <Button
                  type="button"
                  disabled={isCleaningOrphans}
                  onClick={handlePurgeAllOrphans}
                  className="h-10 px-5 rounded-2xl font-black uppercase text-[10px] tracking-wider bg-amber-600 hover:bg-amber-700 text-white shadow-md gap-1.5 active:scale-95"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${isCleaningOrphans ? 'animate-spin' : ''}`} />
                  {isCleaningOrphans ? 'Scanning & Purging...' : 'Run Full Orphan Cleanup'}
                </Button>
              </div>

              {orphanResult && (
                <div
                  className={`p-3 rounded-xl border text-xs font-medium animate-in fade-in ${
                    orphanResult.success
                      ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-900 dark:text-emerald-200'
                      : 'bg-destructive/15 border-destructive/30 text-destructive'
                  }`}
                >
                  {orphanResult.message}
                </div>
              )}
            </div>

            {/* Section 4: Direct Links to Firebase Console */}
            <div className="p-6 rounded-[2rem] bg-slate-900 text-white space-y-4 shadow-xl">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-2xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center text-amber-400 font-bold">
                  <Database className="h-5 w-5" />
                </div>
                <div>
                  <h4 className="font-black text-base uppercase tracking-tight text-white flex items-center gap-2">
                    Official Firebase Console Direct Links
                    <Badge className="bg-amber-500 text-slate-950 text-[9px] font-black uppercase">
                      Cloud Portal
                    </Badge>
                  </h4>
                  <p className="text-xs text-slate-300">
                    Project ID: <code className="font-mono text-amber-400 font-bold">{projectId}</code>
                  </p>
                </div>
              </div>

              <p className="text-xs text-slate-300 leading-relaxed">
                You can also open Google&apos;s official Firebase Console directly in your browser to view all registered users, reset passwords, change verification statuses, or delete accounts manually:
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <a
                  href={firebaseAuthConsoleUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-between p-4 rounded-2xl bg-slate-800 hover:bg-slate-700 border border-slate-700 transition-all text-xs font-bold group"
                >
                  <div className="flex items-center gap-2.5">
                    <Users className="h-4 w-4 text-amber-400" />
                    <span>Firebase Auth Users Console</span>
                  </div>
                  <ExternalLink className="h-4 w-4 text-slate-400 group-hover:text-amber-400 transition-colors" />
                </a>

                <a
                  href={firestoreConsoleUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-between p-4 rounded-2xl bg-slate-800 hover:bg-slate-700 border border-slate-700 transition-all text-xs font-bold group"
                >
                  <div className="flex items-center gap-2.5">
                    <Database className="h-4 w-4 text-sky-400" />
                    <span>Firestore Database Console</span>
                  </div>
                  <ExternalLink className="h-4 w-4 text-slate-400 group-hover:text-sky-400 transition-colors" />
                </a>
              </div>
            </div>
          </div>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}
