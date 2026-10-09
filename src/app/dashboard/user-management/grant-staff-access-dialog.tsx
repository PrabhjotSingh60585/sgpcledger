'use client';

import * as React from 'react';
import { KeyRound, Search, ShieldCheck, UserPlus } from 'lucide-react';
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
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import type { Employee } from '@/lib/types';

/**
 * Canonical human-facing Staff ID for a roster record.
 * Mirrors the resolution order used by the staff dossier linker so the ID shown
 * here always matches the ID shown elsewhere in the ledger.
 */
export function getStaffIdLabel(employee: Employee): string {
  return (
    employee.employeeId ||
    (employee.srNo ? `#${employee.srNo}` : employee.biometricId || employee.id)
  );
}

/** Every field the staff search matches against, in one place. */
const SEARCHABLE_FIELDS: Array<(employee: Employee) => string | number | undefined> = [
  (e) => e.name,
  (e) => e.employeeId,
  (e) => e.biometricId,
  (e) => e.srNo,
  (e) => e.designation,
  (e) => e.mobileNumber,
  (e) => e.phoneNumber,
  (e) => e.phone,
];

const MAX_VISIBLE_RESULTS = 60;

type GrantStaffAccessDialogProps = {
  employees: Employee[];
  /** Employee doc IDs that already resolve to a provisioned account. */
  grantedEmployeeIds: Set<string>;
  /** Hands the chosen roster record to the onboarding flow to grant access. */
  onGrantAccess: (employeeId: string) => void;
};

/**
 * Lets an administrator search the entire staff register by name OR Staff ID and
 * then grant that person ledger access. Selection is handed to the onboarding
 * form so the full credential/permission flow (password policy, duty presets,
 * invitation email) is reused rather than duplicated.
 */
export function GrantStaffAccessDialog({
  employees,
  grantedEmployeeIds,
  onGrantAccess,
}: GrantStaffAccessDialogProps) {
  const [open, setOpen] = React.useState(false);
  const [search, setSearch] = React.useState('');

  // Reset the query each time the dialog opens so results never appear stale.
  React.useEffect(() => {
    if (open) setSearch('');
  }, [open]);

  const query = search.trim().toLowerCase();

  const matchedEmployees = React.useMemo(() => {
    if (!query) return employees || [];
    return (employees || []).filter((employee) =>
      SEARCHABLE_FIELDS.some((read) => String(read(employee) ?? '').toLowerCase().includes(query))
    );
  }, [employees, query]);

  const results = React.useMemo(() => {
    // Exact Staff ID matches float to the top so a precise ID lookup is never
    // buried under alphabetical ordering.
    const sorted = [...matchedEmployees].sort((a, b) => {
      if (query) {
        const aExact = String(a.employeeId ?? '').toLowerCase() === query ? 0 : 1;
        const bExact = String(b.employeeId ?? '').toLowerCase() === query ? 0 : 1;
        if (aExact !== bExact) return aExact - bExact;
      }
      return (a.name || '').localeCompare(b.name || '');
    });
    return sorted.slice(0, MAX_VISIBLE_RESULTS);
  }, [matchedEmployees, query]);

  const handleGrant = (employee: Employee) => {
    onGrantAccess(employee.id);
    setOpen(false);
  };



type GrantStaffAccessDialogProps = {
  employees: Employee[];
  /** Employee doc IDs that already resolve to a provisioned account. */
  grantedEmployeeIds: Set<string>;
  /** Hands the chosen roster record to the onboarding flow to grant access. */
  onGrantAccess: (employeeId: string) => void;
};
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className="h-9 rounded-xl font-black text-xs uppercase tracking-wider border-primary/30 text-primary hover:bg-primary/10 gap-1.5 shadow-sm"
          title="Search every staff name, match it to a Staff ID, and grant ledger access"
        >
          <ShieldCheck className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Grant Access</span>
          <span className="sm:hidden">Access</span>
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-2xl rounded-[2rem]">
        <DialogHeader>
          <DialogTitle className="text-xl font-black">Search Staff &amp; Grant Access</DialogTitle>
          <DialogDescription className="text-xs font-medium leading-relaxed">
            Search the entire staff register by <strong>staff name</strong> or{' '}
            <strong>Staff ID</strong>. The matched Staff ID is shown on every result so the
            correct person is provisioned. Selecting a record opens the enrolment form
            pre-filled from that roster entry.
          </DialogDescription>
        </DialogHeader>

        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            autoFocus
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search staff name or Staff ID..."
            className="h-11 pl-9 rounded-xl font-bold text-sm"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <p className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">
            {matchedEmployees.length} Staff {matchedEmployees.length === 1 ? 'Record' : 'Records'} Matched
          </p>
          {matchedEmployees.length > MAX_VISIBLE_RESULTS && (
            <p className="text-[10px] font-bold text-amber-600">
              Showing first {MAX_VISIBLE_RESULTS} — refine your search
            </p>
          )}
        </div>

        <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
          {results.length === 0 ? (
            <p className="rounded-xl border border-dashed p-6 text-center text-xs font-bold text-muted-foreground">
              No staff records match this name or Staff ID.
            </p>
          ) : (
            results.map((employee) => {
              const hasAccess = grantedEmployeeIds.has(employee.id);
              const contact = employee.mobileNumber || employee.phoneNumber || employee.phone;
              return (
                <div
                  key={employee.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border bg-card p-3.5"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-xs font-black uppercase tracking-tight text-foreground">
                        {employee.name}
                      </span>
                      <Badge
                        variant="outline"
                        className="shrink-0 font-mono text-[9px] font-black uppercase px-1.5 py-0"
                        title="Staff ID"
                      >
                        ID: {getStaffIdLabel(employee)}
                      </Badge>
                    </div>
                    <p className="truncate text-[10px] font-semibold text-muted-foreground">
                      {employee.designation || 'Staff Member'}
                      {contact ? ` · ${contact}` : ''}
                    </p>
                    {hasAccess && (
                      <p className="text-[10px] font-black uppercase tracking-wider text-emerald-600">
                        Already has ledger access
                      </p>
                    )}
                  </div>

                  <Button
                    type="button"
                    size="sm"
                    onClick={() => handleGrant(employee)}
                    className={cn(
                      'h-9 shrink-0 rounded-xl font-black text-[10px] uppercase tracking-wider gap-1.5',
                      hasAccess
                        ? 'bg-muted text-muted-foreground hover:bg-muted'
                        : 'bg-primary text-white hover:bg-primary/90'
                    )}
                    title={hasAccess ? 'Reopen enrolment for this staff record' : 'Grant ledger access'}
                  >
                    {hasAccess ? (
                      <>
                        <KeyRound className="h-3.5 w-3.5" />
                        Reopen
                      </>
                    ) : (
                      <>
                        <UserPlus className="h-3.5 w-3.5" />
                        Grant Access
                      </>
                    )}
                  </Button>
                </div>
              );
            })
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

