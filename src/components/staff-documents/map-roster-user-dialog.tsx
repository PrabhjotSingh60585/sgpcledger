'use client';

import * as React from 'react';
import { Link2, Search, Loader2, UserCheck } from 'lucide-react';
import { useData } from '@/context/data-context';
import { hasPermission } from '@/lib/permission-presets';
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';

/**
 * Staff Roster Matrix — top-level "Map User ID" popup.
 *
 * Lists directory account user IDs so an administrator can map a login to a
 * roster staff dossier. The mapping (via linkEmployeeToUser) grants the staff
 * account access to its own dossier data and makes the staff entry the
 * automatic selection when that login requests leave.
 */
export function MapRosterUserDialog() {
  const { employees, allUsers, branches, linkEmployeeToUser, currentUserRole, currentUserProfile } = useData();
  const { toast } = useToast();

  const [open, setOpen] = React.useState(false);
  const [search, setSearch] = React.useState('');
  const [selectedEmployeeId, setSelectedEmployeeId] = React.useState('');
  const [isSaving, setIsSaving] = React.useState(false);

  const canManage = hasPermission('canManageEmployees', currentUserRole, currentUserProfile?.assignedDuties);

  const sortedEmployees = React.useMemo(
    () => [...(employees || [])].sort((a, b) => (a.srNo || 999) - (b.srNo || 999)),
    [employees]
  );

  const selectedEmployee = React.useMemo(
    () => (employees || []).find((employee) => employee.id === selectedEmployeeId) || null,
    [employees, selectedEmployeeId]
  );

  const canonicalBranchId = React.useCallback(
    (branchId?: string) => {
      if (!branchId) return '';
      return branches.find((branch) => branch.id === branchId || branch.branchId === branchId)?.id || branchId;
    },
    [branches]
  );

  const query = search.trim().toLowerCase();

  const candidates = React.useMemo(() => {
    if (!selectedEmployee) return [];
    const employeeBranchId = canonicalBranchId(selectedEmployee.branchId);
    return (allUsers || [])
      .filter((candidate) => {
        if (!candidate.uid || !['user', 'staff'].includes(candidate.role || '')) return false;
        const linkedEmployeeId = candidate.linkedEmployeeDocId || candidate.employeeId;
        const isAlreadyLinkedToThisEmployee =
          candidate.uid === selectedEmployee.userId || linkedEmployeeId === selectedEmployee.id;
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
      .sort((a, b) =>
        (a.displayName || a.name || a.email || a.uid).localeCompare(b.displayName || b.name || b.email || b.uid)
      );
  }, [allUsers, selectedEmployee, canonicalBranchId, query]);

  const handleLink = async (candidateUid: string, candidateName: string) => {
    if (!selectedEmployee) return;
    setIsSaving(true);
    try {
      await linkEmployeeToUser(selectedEmployee.id, candidateUid);
      toast({
        title: 'Directory user ID mapped to staff roster',
        description: `${candidateName} now has dossier access as ${selectedEmployee.name}. This login will be auto-selected when requesting leave.`,
      });
      setOpen(false);
      setSearch('');
      setSelectedEmployeeId('');
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Could not map user ID',
        description: error instanceof Error ? error.message : 'The roster-to-directory mapping could not be saved.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  if (!canManage) return null;

  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        setOpen(value);
        if (!value) {
          setSearch('');
          setSelectedEmployeeId('');
        }
      }}
    >
      <DialogTrigger asChild>
        <Button
          variant="outline"
          className="h-10 rounded-2xl font-black text-xs gap-2 border-primary/30 text-primary hover:bg-primary/10"
          title="Map a directory login User ID to a staff roster dossier"
        >
          <Link2 className="h-4 w-4" />
          <span>Map User ID</span>
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-2xl rounded-3xl">
        <DialogHeader>
          <DialogTitle className="text-xl font-black">Map Directory User ID to Staff Roster</DialogTitle>
          <DialogDescription className="text-xs font-medium leading-relaxed">
            Pick a staff member from the roster, then choose a directory user ID to grant dossier data access. Once
            mapped, that staff member is automatically selected when leave is requested from their own login ID.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="space-y-1.5">
            <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">
              1 · Roster Staff Member
            </p>
            <Select
              value={selectedEmployeeId}
              onValueChange={(value) => {
                setSelectedEmployeeId(value);
                setSearch('');
              }}
            >
              <SelectTrigger className="h-11 rounded-xl font-bold bg-muted/50 border-none">
                <SelectValue placeholder="Select staff from roster..." />
              </SelectTrigger>
              <SelectContent className="max-h-64 rounded-xl">
                {sortedEmployees.length ? (
                  sortedEmployees.map((employee) => (
                    <SelectItem key={employee.id} value={employee.id} className="font-bold">
                      {employee.srNo !== undefined ? `${employee.srNo}. ` : ''}
                      {employee.name}
                      {employee.designation ? ` (${employee.designation})` : ''}
                    </SelectItem>
                  ))
                ) : (
                  <SelectItem value="none" disabled>
                    No roster entries available
                  </SelectItem>
                )}
              </SelectContent>
            </Select>
            {selectedEmployee && (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-primary/20 bg-primary/5 px-3 py-2">
                <div className="min-w-0">
                  <p className="text-[9px] font-black uppercase tracking-widest text-primary">Mapped Login</p>
                  <p className="truncate text-[11px] font-bold">
                    {selectedEmployee.userId ? `User ID: ${selectedEmployee.userId}` : 'Not mapped yet'}
                  </p>
                </div>
                {selectedEmployee.userId ? (
                  <Badge className="shrink-0 bg-emerald-500/15 text-emerald-700 border-none font-black text-[9px]">
                    LINKED
                  </Badge>
                ) : (
                  <Badge className="shrink-0 bg-amber-500/15 text-amber-700 border-none font-black text-[9px]">
                    UNMAPPED
                  </Badge>
                )}
              </div>
            )}
          </div>

          {selectedEmployee ? (
            <>
              <div className="space-y-1.5">
                <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                  2 · Directory User ID
                </p>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    autoFocus
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Search by user ID, email, or name"
                    className="pl-9 rounded-xl font-bold"
                  />
                </div>
              </div>
              <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                {candidates.length ? (
                  candidates.map((candidate) => {
                    const linkedEmployeeId = candidate.linkedEmployeeDocId || candidate.employeeId;
                    const isLinkedToSelected =
                      candidate.uid === selectedEmployee.userId ||
                      linkedEmployeeId === selectedEmployee.id ||
                      candidate.employeeId === selectedEmployee.id;
                    const isLinkedElsewhere = Boolean(linkedEmployeeId) && !isLinkedToSelected;
                    return (
                      <Button
                        key={candidate.uid}
                        type="button"
                        variant="outline"
                        disabled={isSaving || isLinkedToSelected}
                        onClick={() =>
                          void handleLink(
                            candidate.uid,
                            candidate.displayName || candidate.name || candidate.email || candidate.uid
                          )
                        }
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
                        {isLinkedToSelected ? (
                          <span className="shrink-0 flex items-center gap-1 text-[9px] font-black text-emerald-600">
                            <UserCheck className="h-3 w-3" /> MAPPED
                          </span>
                        ) : isLinkedElsewhere ? (
                          <span className="shrink-0 text-[9px] font-black text-amber-600">REASSIGN</span>
                        ) : (
                          <span className="shrink-0 text-[9px] font-black text-primary">MAP →</span>
                        )}
                      </Button>
                    );
                  })
                ) : (
                  <p className="rounded-lg border border-dashed p-4 text-center text-xs text-muted-foreground">
                    No directory accounts match this branch and search.
                  </p>
                )}
              </div>
            </>
          ) : (
            <p className="rounded-lg border border-dashed p-4 text-center text-xs text-muted-foreground">
              Select a staff member above to list directory user IDs available for mapping.
            </p>
          )}
        </div>

        {isSaving && (
          <p className="flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-primary">
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Saving roster mapping...
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}

