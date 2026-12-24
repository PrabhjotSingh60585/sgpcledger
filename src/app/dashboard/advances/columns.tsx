'use client';

import * as React from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import type { Advance } from '@/lib/types';
import { Badge } from '@/components/ui/badge';
import { Edit, Trash2, Check, X, Lock, Unlock, Undo, Send, FileText, ShieldAlert, ShieldCheck, Printer } from 'lucide-react';
import { printCustomOfficialLetter, numberToWordsINR } from '@/lib/print-letter-service';
import { Button } from '@/components/ui/button';
import { format } from 'date-fns';
import { safeFormat } from '@/lib/date-utils';
import { isSalaryAdvance, canApproveSalaryAdvance, IADESGPC_ADMIN_EMAIL } from '@/lib/salary-advance-rules';
import { Dialog, DialogContent, DialogTrigger } from '@/components/ui/dialog';
import { TransactionControlPanel } from '@/components/accounting/transaction-control-panel';
import { SettleAdvanceDialog } from '@/components/advances/settle-advance-dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { useData } from '@/context/data-context';
import { useToast } from '@/hooks/use-toast';
import { EditAdvanceRequestDialog } from '@/components/advances/edit-advance-request-dialog';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { hasPermission } from '@/lib/permission-presets';
import Image from 'next/image';
import { isPdf, openDocument } from '@/lib/utils';
import { integerDecimalFormatter as currencyFormatter } from '@/lib/indian-number-formatters';


const AdvanceLedgerActions = ({ row, onViewInSummary, handleDelete: handleDeleteProp }: { row: { original: Advance }, onViewInSummary: (advance: Advance) => void, handleDelete: (advance: Advance) => void }) => {
    const { toast } = useToast();
    const { deleteAdvance, updateAdvance, currentUserRole, currentUserProfile, currentUser, parties, canApproveSalaryAdvances } = useData();
    const advance = row.original;
    const balance = (advance.approvedAmount || advance.amount) - (advance.adjustedAmount || 0);
    const isSettled = balance <= 0;
    const effectiveRole = currentUserRole || currentUserProfile?.role || 'user';
    const isAdmin = effectiveRole === 'admin';
    const isBranch = effectiveRole === 'branch';
    const canManageAdvances = hasPermission('canManageAdvances', effectiveRole, currentUserProfile?.assignedDuties);

    const handleDelete = React.useCallback(async () => {
        handleDeleteProp(advance);
    }, [handleDeleteProp, advance]);

    const handleUpdateStatus = React.useCallback((status: 'Draft' | 'IN_SUMMARY' | 'Approved' | 'Rejected') => {
        if (status === 'Approved' && isSalaryAdvance(advance, parties)) {
            const auth = canApproveSalaryAdvance(currentUser, currentUserProfile);
            if (!auth.allowed) {
                toast({
                    variant: 'destructive',
                    title: 'Approval Denied',
                    description: auth.reason || `Salary advances can only be approved by Central Admin (${IADESGPC_ADMIN_EMAIL}).`
                });
                return;
            }
        }
        updateAdvance(advance.id, advance.userId, { status });
        toast({ title: 'Status Updated', description: `Advance status has been updated to ${status}.`});
    }, [updateAdvance, advance, parties, currentUser, currentUserProfile, toast]);

    const handleLock = React.useCallback((isLocked: boolean) => {
        updateAdvance(advance.id, advance.userId, { isLocked: isLocked });
        toast({ title: isLocked ? 'Locked' : 'Unlocked', description: `Advance has been ${isLocked ? 'locked' : 'unlocked'}.`});
    }, [updateAdvance, advance.id, advance.userId, toast]);

    const handleRevertToInSummary = React.useCallback(() => {
        updateAdvance(advance.id, advance.userId, { status: 'IN_SUMMARY' });
        toast({ title: 'Reverted', description: 'Advance has been reverted to IN_SUMMARY status.'});
    }, [updateAdvance, advance.id, advance.userId, toast]);


    // Allow branch and authorized users to view/delete advance even if locked
    const isLockedNonAdmin = advance.isLocked && !isAdmin;

    return (
        <div className='flex items-center justify-end gap-2'>
            {advance.isLocked && (
                <Badge variant="outline" className="border-amber-300 bg-amber-50 text-amber-700 text-[10px] font-bold px-1.5 py-0.5 flex items-center gap-1">
                    <Lock className="h-3 w-3" /> Locked
                </Badge>
            )}
            <Button
                size="sm"
                variant="outline"
                onClick={() => {
                    printCustomOfficialLetter({
                        title: 'Institutional Grant & Advance Release Sanction',
                        subtitle: `Sanction Order for ${advance.budget || 'Institutional Advance'} (Ref: ${advance.id.slice(0, 8).toUpperCase()})`,
                        refNo: `SGPC Ledger/ADV/${advance.id.slice(0, 8).toUpperCase()}`,
                        date: safeFormat(advance.date, 'dd MMMM yyyy', format(new Date(), 'dd MMMM yyyy')),
                        recipient: `${(advance as any).recipientName || (advance as any).employeeName || 'Beneficiary Officer / Department'}\nDesignation: Institutional Advance Holder\nUnit: SGPC Ledger Central Directorate`,
                        budgetHead: advance.budget || 'Approved Advance Head',
                        paymentMode: (advance as any).paymentMode || 'Direct Bank Disbursement',
                        amount: advance.amount,
                        amountInWords: numberToWordsINR(advance.amount),
                        statusBadge: advance.status,
                        content: `Sanction is hereby accorded for the release of financial advance/grant detailed below in accordance with SGPC Ledger Financial Regulations. The recipient must submit original bills and complete utilization certificate within the stipulated audit period.`,
                        signatoryName: 'Secretary / Central Accounts Officer',
                        signatoryRole: 'Directorate of Finance & Audits, SGPC Ledger Sri Amritsar',
                        notes: [
                            'All disbursements must be strictly utilized for approved purpose only.',
                            'Adjustment voucher with stamped receipts must be submitted within 30 days.',
                            'Unspent balance if any must be refunded to the central treasury promptly.'
                        ]
                    });
                }}
                className="h-8 rounded-xl border-amber-200 bg-amber-50/70 hover:bg-amber-100 text-amber-800 font-bold text-xs gap-1 px-2.5 shadow-sm"
                title="Print Advance Sanction Letter"
            >
                <Printer className="h-3.5 w-3.5 text-amber-600" />
                <span>Letter</span>
            </Button>
            {!isSettled && advance.status === 'Approved' && !advance.isLocked && !isAdmin && canManageAdvances && <SettleAdvanceDialog advance={advance} />}
            {advance.status === 'Approved' && (
                <Dialog>
                    <DialogTrigger asChild>
                        <Button size="sm" variant="outline" className="h-8 rounded-xl text-xs font-bold border-indigo-200 text-indigo-700 hover:bg-indigo-50">
                            <ShieldCheck className="h-3.5 w-3.5 mr-1 text-indigo-600" /> Control
                        </Button>
                    </DialogTrigger>
                    <DialogContent className="max-w-2xl p-0 border-none bg-transparent">
                        <TransactionControlPanel
                            sourceId={advance.id}
                            sourceModule="advance"
                            branchId={advance.branchId || 'main'}
                            authorizedAmount={Number(advance.amount || 0)}
                            status={advance.status}
                            subtitle={`Advance: ${advance.purpose || advance.description || 'Staff Advance'}`}
                            paymentReference={(advance as any).paymentReference}
                            tallyVoucherReference={(advance as any).tallyVoucherReference}
                        />
                    </DialogContent>
                </Dialog>
            )}
            {advance.status === 'Draft' && !isAdmin && canManageAdvances && (
                <>
                    <Button variant="outline" size="sm" onClick={() => onViewInSummary(advance)}>
                        <Send className="mr-2 h-4 w-4" /> View in Summary
                    </Button>
                    <EditAdvanceRequestDialog advance={advance} />
                </>
            )}
             {advance.status === 'IN_SUMMARY' && !isAdmin && canManageAdvances && (
                <Button variant="outline" size="sm" onClick={() => handleUpdateStatus('Draft')}>
                    <Undo className="mr-2 h-4 w-4" /> Revert to Draft
                </Button>
            )}
            {(advance.status === 'Draft' || advance.status === 'IN_SUMMARY') && !isAdmin && canManageAdvances && (
                 <AlertDialog>
                    <AlertDialogTrigger asChild>
                        <Button variant="destructive" size="icon" className="h-8 w-8">
                            <Trash2 className="h-4 w-4" />
                        </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                        <AlertDialogHeader>
                            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                            <AlertDialogDescription>
                            This will permanently delete this advance record.
                            </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                            <AlertDialogCancel>Cancel</AlertDialogCancel>
                            <AlertDialogAction onClick={handleDelete}>Delete</AlertDialogAction>
                        </AlertDialogFooter>
                    </AlertDialogContent>
                </AlertDialog>
            )}
             {isAdmin && advance.isLocked && (
                <Button variant="outline" size="sm" onClick={() => handleLock(false)}>
                    <Unlock className="mr-2 h-4 w-4" /> Unlock
                </Button>
            )}
            {!isAdmin && advance.status === 'Approved' && !advance.isLocked && (
                <AlertDialog>
                    <AlertDialogTrigger asChild>
                         <Button variant="outline" size="sm"><Lock className="mr-2 h-4 w-4" /> Lock</Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                        <AlertDialogHeader>
                            <AlertDialogTitle>Are you sure you want to lock this advance?</AlertDialogTitle>
                            <AlertDialogDescription>
                                Locking this advance will prevent any further edits, settlements, or deletions. This action cannot be undone.
                            </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                            <AlertDialogCancel>Cancel</AlertDialogCancel>
                            <AlertDialogAction onClick={() => handleLock(true)}>Confirm Lock</AlertDialogAction>
                        </AlertDialogFooter>
                    </AlertDialogContent>
                </AlertDialog>
            )}
            {isAdmin && advance.status === 'Approved' && !advance.isLocked && (
                <AlertDialog>
                    <AlertDialogTrigger asChild>
                         <Button variant="outline" size="sm"><Undo className="mr-2 h-4 w-4" /> Revert</Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                        <AlertDialogHeader>
                            <AlertDialogTitle>Revert to In Summary?</AlertDialogTitle>
                            <AlertDialogDescription>
                                This will move the advance back to the summary for review. Are you sure?
                            </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                            <AlertDialogCancel>Cancel</AlertDialogCancel>
                            <AlertDialogAction onClick={handleRevertToInSummary}>Revert to In Summary</AlertDialogAction>
                        </AlertDialogFooter>
                    </AlertDialogContent>
                </AlertDialog>
            )}
            {(isAdmin || canManageAdvances) && (
                 <AlertDialog>
                    <AlertDialogTrigger asChild>
                        <Button variant="destructive" size="icon" className="h-8 w-8" title="Delete Advance">
                            <Trash2 className="h-4 w-4" />
                        </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                        <AlertDialogHeader>
                            <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
                            <AlertDialogDescription>
                                This action cannot be undone. This will permanently delete this advance item of {currencyFormatter.format(advance.amount)} for &apos;{advance.budget}&apos;.
                            </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                            <AlertDialogCancel>Cancel</AlertDialogCancel>
                            <AlertDialogAction onClick={handleDelete}>Continue</AlertDialogAction>
                        </AlertDialogFooter>
                    </AlertDialogContent>
                </AlertDialog>
            )}
        </div>
    );
};
AdvanceLedgerActions.displayName = 'AdvanceLedgerActions';

const UserNameCell = React.memo(({ userId }: { userId: string }) => {
    const { getUserName } = useData();
    return <>{getUserName(userId)}</>;
});
UserNameCell.displayName = 'UserNameCell';

const BranchNameCell = React.memo(({ branchId }: { branchId: string }) => {
    const { branches = [] } = useData();
    const branch = branches.find((item: any) => item.id === branchId || item.branchId === branchId);
    return <div><div className="font-semibold">{branch?.name || branch?.branchName || 'Branch'}</div><div className="font-mono text-[10px] text-muted-foreground">{branchId || 'No branch ID'}</div></div>;
});
BranchNameCell.displayName = 'BranchNameCell';

const AmountCell = React.memo(({ row }: { row: { original: Advance }}) => {
    const advance = row.original;
    const { parties, currentUserRole } = useData();
    const isAdmin = currentUserRole === 'admin';

    const budgetHead = advance.budgetHeadId ? parties.find(p => p.id === advance.budgetHeadId) : null;
    
    const balance = budgetHead 
        ? (budgetHead.preapprovedAmount || 0) - (budgetHead.utilizedAmount || 0) 
        : null;

    const content = (
        <>
            <p>{currencyFormatter.format(advance.amount)}</p>
            {balance !== null && (
                <p className='text-xs text-muted-foreground'>
                    Bal: {currencyFormatter.format(balance)}
                </p>
            )}
        </>
    );

    if (isAdmin) {
        return (
            <div className='text-right'>
                <EditAdvanceRequestDialog advance={advance} />
            </div>
        );
    }

    return (
        <div className='text-right'>
            {content}
        </div>
    );
});
AmountCell.displayName = 'AmountCell';

const AdvanceRequestActions = React.memo(({ row }: { row: { original: Advance }}) => {
    const advance = row.original;
    const { updateAdvance, deleteAdvance, currentUser, currentUserProfile, parties } = useData();
    const { toast } = useToast();

    const isSalAdv = isSalaryAdvance(advance, parties);
    const auth = canApproveSalaryAdvance(currentUser, currentUserProfile);

    const handleApprove = React.useCallback(() => {
        if (isSalAdv && !auth.allowed) {
            toast({
                variant: 'destructive',
                title: 'Approval Denied',
                description: auth.reason || `Salary advances can only be approved by Central Admin (${IADESGPC_ADMIN_EMAIL}).`,
            });
            return;
        }
        updateAdvance(advance.id, advance.userId, { status: 'Approved', approvedAmount: advance.amount });
        toast({ 
            title: isSalAdv ? 'Salary Advance Sanctioned' : 'Approved', 
            description: isSalAdv ? `Salary Advance sanctioned by Admin (${IADESGPC_ADMIN_EMAIL}).` : 'Advance has been approved.' 
        });
    }, [advance, updateAdvance, isSalAdv, auth, toast]);

    const handleReject = React.useCallback(async () => {
        try {
            await updateAdvance(advance.id, advance.userId, {
                status: 'Rejected',
                rejectedAt: new Date().toISOString(),
                rejectedBy: currentUser?.uid || '',
                rejectionReason: 'Rejected by Auditor/Admin during review.',
            });
            toast({ variant: 'destructive', title: 'Rejected', description: 'Advance request marked Rejected; audit history preserved.' });
        } catch (err: unknown) {
            toast({ variant: 'destructive', title: 'Rejection Failed', description: (err instanceof Error ? err.message : String(err)) || 'Could not reject advance request.' });
        }
    }, [advance, updateAdvance, currentUser?.uid, toast]);

    return (
        <div className="flex items-center justify-end gap-2">
            {isSalAdv && !auth.allowed ? (
                <Badge variant="outline" className="border-amber-400 bg-amber-50 text-amber-900 text-xs font-bold px-2.5 py-1.5 flex items-center gap-1.5 shadow-sm">
                    <ShieldAlert className="h-3.5 w-3.5 text-amber-600" />
                    <span>Requires Admin ({IADESGPC_ADMIN_EMAIL})</span>
                </Badge>
            ) : (
                <Button 
                    variant={isSalAdv ? "default" : "outline"} 
                    size="sm" 
                    onClick={handleApprove}
                    className={isSalAdv ? "bg-emerald-600 hover:bg-emerald-700 text-white font-bold" : ""}
                >
                    <Check className="mr-2 h-4 w-4" /> {isSalAdv ? "Sanction Advance" : "Approve"}
                </Button>
            )}
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="destructive" size="sm">
                  <X className="mr-2 h-4 w-4" /> Reject
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Are you sure you want to reject this advance?</AlertDialogTitle>
                  <AlertDialogDescription>
                    This will permanently delete this advance request. This action cannot be undone.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction onClick={handleReject}>Reject</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
        </div>
    );
});
AdvanceRequestActions.displayName = 'AdvanceRequestActions';


const baseLedgerColumns: ColumnDef<Advance>[] = [
    {
        accessorKey: 'date',
        header: 'Date',
        cell: ({ row }) => safeFormat(row.original.date, 'dd/MM/yyyy', '—'),
    },
    {
        accessorKey: 'budget',
        header: 'Budget / Purpose'
    },
    {
        accessorKey: 'amount',
        header: 'Amount',
        cell: ({ row }) => currencyFormatter.format(row.original.approvedAmount || row.original.amount)
    },
    {
        accessorKey: 'adjustedAmount',
        header: 'Adjusted',
        cell: ({ row }) => currencyFormatter.format(row.original.adjustedAmount || 0)
    },
    {
        id: 'balance',
        header: 'Balance',
        cell: ({ row }) => {
            const balance = (row.original.approvedAmount || row.original.amount) - (row.original.adjustedAmount || 0);
            return <span className={balance > 0 ? 'font-medium text-amber-600' : ''}>{currencyFormatter.format(balance)}</span>;
        }
    },
    {
        accessorKey: 'status',
        header: 'Status',
        cell: ({ row }) => {
          const status = row.original.status;
          let variant: 'default' | 'secondary' | 'destructive' | 'outline' = 'secondary';
          if (status === 'Approved') variant = 'default';
          if (status === 'Draft') variant = 'outline';
          if (status === 'IN_SUMMARY' || status === 'Pending') variant = 'secondary';
          if (status === 'Rejected') variant = 'destructive';
          
          return <Badge variant={variant}>{status}</Badge>;
        },
    },
]

export const adminLedgerColumns: ColumnDef<Advance>[] = [
    {
        accessorKey: 'branchId',
        header: 'Branch / ID',
        cell: ({ row }) => <BranchNameCell branchId={row.original.branchId} />,
    },
    {
        accessorKey: 'userId',
        header: 'User',
        cell: ({ row }) => <UserNameCell userId={row.original.userId} />,
    },
    ...baseLedgerColumns,
    {
        id: 'actions',
        header: () => <div className="text-right">Actions</div>,
        cell: ({ row }) => <AdvanceLedgerActions row={row} handleDelete={() => {}} onViewInSummary={() => {}} />,
    }
];

export const userAdvanceLedgerColumns = ({ handleDelete, onViewInSummary }: { handleDelete: (advance: Advance) => void; onViewInSummary: (advance: Advance) => void; }): ColumnDef<Advance>[] => [
    ...baseLedgerColumns,
    {
        id: 'actions',
        header: () => <div className="text-right">Actions</div>,
        cell: ({ row }) => <AdvanceLedgerActions row={row} handleDelete={handleDelete} onViewInSummary={onViewInSummary} />,
    }
];


export const adminAdvanceRequestColumns: ColumnDef<Advance>[] = [
    {
        accessorKey: 'branchId',
        header: 'Branch / ID',
        cell: ({ row }) => <BranchNameCell branchId={row.original.branchId} />,
    },
    {
        accessorKey: 'userId',
        header: 'User',
        cell: ({ row }) => <UserNameCell userId={row.original.userId} />,
    },
    {
        accessorKey: 'date',
        header: 'Date',
        cell: ({ row }) => safeFormat(row.original.date, 'dd/MM/yyyy', '—'),
    },
    {
        accessorKey: 'budget',
        header: 'Budget / Description',
        cell: ({ row }) => {
            const isSalAdv = isSalaryAdvance(row.original);
            return (
                <div>
                    <div className="flex items-center gap-2">
                        <p className="font-medium">{row.original.budget}</p>
                        {isSalAdv && (
                            <Badge className="bg-purple-100 text-purple-800 border-purple-200 text-[10px] font-bold px-1.5 py-0">
                                Salary Adv.
                            </Badge>
                        )}
                    </div>
                    <p className="text-xs text-muted-foreground">{row.original.description}</p>
                </div>
            );
        }
    },
    {
        accessorKey: 'amount',
        header: () => <div className="text-right">Amount / Budget Balance</div>,
        cell: AmountCell,
    },
    {
      id: 'proofs',
      header: 'Proofs',
      cell: ({ row }) => {
        const proofs = row.original.proofs;
        if (!proofs || proofs.length === 0) {
          return <Badge variant="secondary">0 proofs</Badge>;
        }
        return (
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" size="sm">{proofs.length} proof(s)</Button>
            </PopoverTrigger>
            <PopoverContent className="w-80">
              <div className="grid gap-4">
                <div className="space-y-2">
                  <h4 className="font-medium leading-none">Attached Proofs</h4>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {proofs.map((proof, index) => {
                    const pdf = isPdf(proof.dataUrl, proof.fileName, proof.fileType);
                    return (
                      <button 
                        key={index} 
                        className="relative group block aspect-square bg-muted rounded-md overflow-hidden border"
                        onClick={(e) => {
                          e.stopPropagation();
                          openDocument(proof.dataUrl);
                        }}
                      >
                        {pdf ? (
                            <div className="w-full h-full flex flex-col items-center justify-center p-1">
                                <FileText className="h-10 w-10 text-primary/40" />
                                <span className="text-[8px] mt-1 font-medium px-1 text-center truncate w-full">PDF</span>
                            </div>
                        ) : (
                            <Image src={proof.dataUrl} alt={`Proof ${index + 1}`} fill className="object-cover" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </PopoverContent>
          </Popover>
        );
      },
    },
    {
        accessorKey: 'status',
        header: 'Status',
        cell: ({ row }) => {
          const status = row.original.status;
          let variant: 'default' | 'secondary' | 'destructive' | 'outline' = 'secondary';
          if (status === 'Approved') variant = 'default';
          if (status === 'Draft') variant = 'outline';
          if (status === 'IN_SUMMARY' || status === 'Pending') variant = 'secondary';
          if (status === 'Rejected') variant = 'destructive';
          
          return <Badge variant={variant}>{status}</Badge>;
        },
    },
    {
        id: 'actions',
        header: () => <div className="text-right">Actions</div>,
        cell: ({ row }) => <AdvanceRequestActions row={row} />,
    }
];
