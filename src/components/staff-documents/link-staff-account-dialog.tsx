'use client';

import * as React from 'react';
import { Link2, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import type { Branch, Employee, UserProfile } from '@/lib/types';

type LinkStaffAccountDialogProps = {
  employee: Employee;
  users: UserProfile[];
  branches: Branch[];
  onLink: (employeeId: string, userId: string) => Promise<void>;
};

export function LinkStaffAccountDialog({
  employee,
  users,
  branches,
  onLink,
}: LinkStaffAccountDialogProps) {
  const [open, setOpen] = React.useState(false);
  const [search, setSearch] = React.useState('');
  const [isSaving, setIsSaving] = React.useState(false);
  const { toast } = useToast();

  const canonicalBranchId = React.useCallback(
    (branchId?: string) => {
      if (!branchId) return '';
      return branches.find((branch) => branch.id === branchId || branch.branchId === branchId)?.id || branchId;
    },
    [branches]
  );

  const employeeBranchId = canonicalBranchId(employee.branchId);
  const query = search.trim().toLowerCase();
  const candidates = users
    .filter((candidate) => {
      if (!candidate.uid || !['user', 'staff'].includes(candidate.role || '')) return false;
      const linkedEmployeeId = candidate.linkedEmployeeDocId || candidate.employeeId;
      const isAlreadyLinkedToThisEmployee =
        candidate.uid === employee.userId || linkedEmployeeId === employee.id;
      if (candidate.employeeId && candidate.employeeId !== employee.id && !isAlreadyLinkedToThisEmployee) {
        return false;
      }
      if (candidate.linkedEmployeeDocId && candidate.linkedEmployeeDocId !== employee.id && !isAlreadyLinkedToThisEmployee) {
        return false;
      }
      if (!isAlreadyLinkedToThisEmployee && employeeBranchId) {
        const accountBranchIds = [candidate.branchId, candidate.branchCode]
          .filter((id): id is string => Boolean(id))
          .map(canonicalBranchId);
        if (!accountBranchIds.includes(employeeBranchId)) return false;
      }
      if (!query) return true;
      return [
        candidate.uid,
        candidate.email,
        candidate.displayName,
        candidate.name,
        candidate.designation,
      ].some((value) => String(value || '').toLowerCase().includes(query));
    })
    .sort((a, b) => (a.displayName || a.name || a.email || a.uid).localeCompare(b.displayName || b.name || b.email || b.uid));

  const handleLink = async (user: UserProfile) => {
    setIsSaving(true);
    try {
      await onLink(employee.id, user.uid);
      toast({
        title: 'Staff account linked',
        description: `${user.displayName || user.name || user.email || user.uid} is now linked to ${employee.name}'s dossier.`,
      });
      setOpen(false);
      setSearch('');
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Could not link staff account',
        description: error instanceof Error ? error.message : 'The account-to-dossier link could not be saved.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const linkedUser = users.find((user) => user.uid === employee.userId);
  const linkedUserId = linkedUser?.uid || employee.userId;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className="h-8 rounded-xl border-primary/30 px-2.5 text-[10px] font-bold text-primary"
          title={linkedUserId ? `Linked User ID: ${linkedUserId}` : 'Match an existing user account to this staff dossier'}
        >
          <Link2 className="mr-1.5 h-3.5 w-3.5" />
          {linkedUserId ? `User ID: ${linkedUserId.slice(0, 8)}…` : 'Match User ID'}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-xl rounded-2xl">
        <DialogHeader>
          <DialogTitle>Match user account to staff dossier</DialogTitle>
          <DialogDescription>
            {employee.name} · Search by user ID, email, or account name. Only staff accounts in this branch are listed.
          </DialogDescription>
        </DialogHeader>
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            autoFocus
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Enter user ID, email, or name"
            className="pl-9"
          />
        </div>
        <div className="max-h-72 space-y-2 overflow-y-auto">
          {candidates.length ? (
            candidates.map((candidate) => {
              const isLinked =
                candidate.uid === employee.userId ||
                candidate.linkedEmployeeDocId === employee.id ||
                candidate.employeeId === employee.id;
              return (
                <Button
                  key={candidate.uid}
                  type="button"
                  variant="outline"
                  disabled={isSaving || isLinked}
                  onClick={() => void handleLink(candidate)}
                  className="h-auto w-full justify-between gap-3 whitespace-normal p-3 text-left"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-xs font-bold">
                      {candidate.displayName || candidate.name || 'Unnamed user'}
                    </span>
                    <span className="block truncate text-[10px] text-muted-foreground">
                      User ID: {candidate.uid} · {candidate.email || 'No email'}
                    </span>
                  </span>
                  {isLinked && <span className="shrink-0 text-[9px] font-bold text-emerald-600">LINKED</span>}
                </Button>
              );
            })
          ) : (
            <p className="rounded-lg border border-dashed p-4 text-center text-xs text-muted-foreground">
              No unlinked staff accounts match this branch and search.
            </p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
