'use client';

import type { ColumnDef } from '@tanstack/react-table';
import type { PurchaseOrder } from '@/lib/types';
import { useData } from '@/context/data-context';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { format } from 'date-fns';
import { Edit, Trash2, Check, Send, X, FileSearch, User, Users, ShieldAlert, ChevronRight, Copy, KeyRound, Lock, Unlock, Printer, ShieldCheck } from 'lucide-react';
import { Dialog, DialogContent, DialogTrigger } from '@/components/ui/dialog';
import { TransactionControlPanel } from '@/components/accounting/transaction-control-panel';
import { printPurchaseOrderLetter } from '@/lib/print-letter-service';
import { 
  AlertDialog, 
  AlertDialogAction, 
  AlertDialogCancel, 
  AlertDialogContent, 
  AlertDialogDescription, 
  AlertDialogFooter, 
  AlertDialogHeader, 
  AlertDialogTitle, 
  AlertDialogTrigger 
} from '@/components/ui/alert-dialog';
import { EditPurchaseOrderDialog } from './edit-po-dialog';
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover';
import Image from 'next/image';
import { CreatePurchaseEntryDialog } from './create-purchase-entry-dialog';
import { AssignBudgetDialog } from './assign-budget-dialog';
import { AssignCommitteeDialog } from './assign-committee-dialog';
import { CommitteeBillUploadDialog } from './committee-bill-upload-dialog';
import { BranchTaxEntryDialog } from './branch-tax-entry-dialog';
import { OcrBillFormDialog } from './ocr-bill-form-dialog';
import { StoreReceiptDialog } from './store-receipt-dialog';
import { BranchDossierReviewDialog } from './branch-dossier-review-dialog';
import { generatePurchaseDossierPdf } from '@/lib/purchase-dossier-pdf';
import { sendPurchaseOrderStatusNotificationAction } from '@/app/actions';
import { ReceiveStoreItemsDialog } from './receive-store-items-dialog';
import { BillReviewDialog } from './bill-review-dialog';
import { FinalApprovalDialog } from './final-approval-dialog';
import { RecordPaymentDialog } from './record-payment-dialog';
import { openDocument } from '@/lib/utils';
import { cn } from '@/lib/utils';
import { hasPermission } from '@/lib/permission-presets';

const UserNameCell = ({ userId }: { userId: string }) => {
    const { getUserName } = useData();
    return <>{getUserName(userId)}</>;
};

export const getPurchaseOrderColumns = (): ColumnDef<PurchaseOrder>[] => {

  const ActionsCell = ({ row }: { row: { original: PurchaseOrder } }) => {
    const { updatePurchaseOrder, deletePurchaseOrder, currentUserRole, currentUser, currentUserProfile, executeSecureAction, allUsers, branches } = useData();
    const po = row.original;
    const isBranch = currentUserRole === 'branch';
    const isAdmin = currentUserRole === 'admin';
    const can = (duty: string) => hasPermission(duty, currentUserRole, currentUserProfile?.assignedDuties);

    const canCreatePO = can('canCreatePurchaseOrders') || po.createdBy === currentUser?.uid;
    const canApprovePO = can('canApprovePurchaseOrders');
    const canCommittee = can('canAccessPurchaseCommittee');
    const canStore = can('canAccessStoreReceipt');
    const canBillReview = can('canAccessBillReview');
    const canPayment = can('canRecordPayments');

    const poNumber = `PO-${po.id.slice(0, 8).toUpperCase()}`;
    const totalAmount = po.items?.reduce((sum, item) => sum + (item.estimatedAmount || 0), 0) || 0;
    const branchName = (branches || []).find((branch: any) => branch.id === po.branchId)?.name || po.branchId || 'Branch';

    const notifyPOStatus = async (status: string, remarks?: string) => {
        const profiles = (allUsers || []) as any[];
        const creator = profiles.find((profile) => profile.uid === po.createdBy || profile.id === po.createdBy);
        const branchRecipients = profiles.filter((profile) =>
            String(profile.role || '').toLowerCase() === 'branch' &&
            (profile.branchId === po.branchId || profile.branchCode === po.branchId)
        );
        const auditorRecipients = profiles.filter((profile) =>
            ['admin', 'auditor', 'executive', 'superadmin'].includes(String(profile.role || '').toLowerCase())
        );
        const recipients = [creator, ...branchRecipients, ...auditorRecipients]
            .map((profile) => profile?.email || profile?.officialEmail)
            .filter((email): email is string => typeof email === 'string' && email.includes('@'));
        try {
            const result = await sendPurchaseOrderStatusNotificationAction({
                recipientEmails: recipients,
                poNumber,
                purpose: po.purpose || 'Institutional purchase request',
                totalAmount,
                status,
                branchName,
                actorName: currentUserProfile?.name || currentUser?.email || 'SGPC Ledger user',
                remarks,
            });
            if (!result.success) console.warn('[PO Status Notification]:', result.errors);
        } catch (error) {
            console.warn('[PO Status Notification]:', error);
        }
    };

    const handleSubmit = () => {
        updatePurchaseOrder(po.id, po.branchId, { status: 'Submitted' })
            .then(() => notifyPOStatus('Submitted to Auditor for Review'))
            .catch((error: any) => console.error('[PO Submit]:', error));
    };

    const handleForwardToBranch = () => {
        updatePurchaseOrder(po.id, po.branchId, { status: 'With Branch Manager' })
            .then(() => notifyPOStatus('Auditor reviewed; forwarded to Branch for approval'))
            .catch((error: any) => console.error('[PO Forward to Branch]:', error));
    };

    const handleApprove = () => {
        executeSecureAction(
            'procurementPOApproval',
            {
                title: 'Purchase Order Approval Authorization',
                description: `Authorizing Purchase Order #${po.id.slice(0, 8)} (${po.purpose}) for ₹${totalAmount.toLocaleString('en-IN')}.`,
            },
            () => {
                updatePurchaseOrder(po.id, po.branchId, { status: 'Approved by Branch' })
                    .then(async () => {
                        await notifyPOStatus('Approved by Branch; forwarded for procurement / final review');
                    })
                    .catch((error: any) => console.error('[PO Branch Approval]:', error));
            }
        );
    };

    const handleReject = (status: 'Rejected by Branch' | 'Rejected by Admin', remarks: string) => {
        updatePurchaseOrder(po.id, po.branchId, { status })
            .then(() => notifyPOStatus(status, remarks))
            .catch((error: any) => console.error('[PO Rejection]:', error));
    };

    const handleDelete = () => {
        deletePurchaseOrder(po.id, po.branchId);
    }

    const isLockedByAdmin = po.status === 'Approved' || po.status === 'Paid' || Boolean((po as any).adminApproved) || Boolean((po as any).isLocked);

    if (isAdmin) {
        return (
            <div className="text-right flex items-center justify-end gap-2">
                <Button
                    size="sm"
                    variant="outline"
                    onClick={() => printPurchaseOrderLetter(po, { branchName })}
                    className="h-8 rounded-xl font-black text-[10px] border-indigo-200 bg-indigo-50/70 hover:bg-indigo-100 text-indigo-700 shadow-sm"
                    title="Print Official PO Sanction Letter"
                >
                    <Printer className="h-3.5 w-3.5 mr-1 text-indigo-600" /> Print Letter
                </Button>
                {po.status === 'Submitted' && (
                    <Button variant="outline" size="sm" onClick={handleForwardToBranch} className="h-8 rounded-xl font-bold border-blue-200 text-blue-700 hover:bg-blue-50">
                        <Send className="h-4 w-4 mr-2" /> Forward to Branch
                    </Button>
                )}
                {po.status !== 'Paid' && po.status !== 'Rejected by Branch' && po.status !== 'Rejected by Admin' && (
                    <AlertDialog>
                        <AlertDialogTrigger asChild>
                            <Button variant="destructive" size="sm" className="h-8 rounded-xl font-bold bg-red-600 hover:bg-red-700 shadow-md">
                                <ShieldAlert className="h-4 w-4 mr-2" /> Reject Process
                            </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent className="rounded-3xl border-none shadow-2xl">
                            <AlertDialogHeader>
                                <AlertDialogTitle className="text-xl font-black uppercase tracking-tight">System Termination</AlertDialogTitle>
                                <AlertDialogDescription className="font-medium text-sm text-slate-600">
                                    You are about to halt this institutional procurement. The branch will be notified that order &quot;<b>{po.purpose}</b>&quot; failed management audit.
                                </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                                <AlertDialogCancel className="rounded-2xl font-bold">Cancel</AlertDialogCancel>
                                <AlertDialogAction onClick={() => handleReject('Rejected by Admin', 'Rejected during Auditor / Admin review. Please contact the approving authority for details.')} className="rounded-2xl font-black bg-red-600 text-white shadow-lg">Execute Rejection</AlertDialogAction>
                            </AlertDialogFooter>
                        </AlertDialogContent>
                    </AlertDialog>
                )}
                {isLockedByAdmin ? (
                    <Badge variant="outline" className="gap-1 border-amber-300 bg-amber-50 text-[9px] font-black uppercase text-amber-800 px-3 h-6">
                        <Lock className="h-3 w-3" /> Locked (Approved)
                    </Badge>
                ) : (
                    <AlertDialog>
                        <AlertDialogTrigger asChild>
                            <Button variant="ghost" size="icon" title="Purge Requisition" className='h-8 w-8 rounded-full text-destructive hover:bg-destructive/10'>
                                <Trash2 className="h-4 w-4" />
                            </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent className="rounded-3xl border-none shadow-2xl text-slate-900">
                            <AlertDialogHeader>
                                <AlertDialogTitle className="text-xl font-black uppercase tracking-tight">Purge Requisition?</AlertDialogTitle>
                                <AlertDialogDescription className="font-medium text-sm text-slate-600 leading-relaxed">
                                    Permanently erase purchase order &quot;{po.purpose}&quot; ({poNumber}). This record has not been approved and can be cleared from system records.
                                </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                                <AlertDialogCancel className="rounded-2xl font-bold">Cancel</AlertDialogCancel>
                                <AlertDialogAction onClick={handleDelete} className="rounded-2xl font-black bg-destructive text-white shadow-lg">Confirm Purge</AlertDialogAction>
                            </AlertDialogFooter>
                        </AlertDialogContent>
                    </AlertDialog>
                )}
                <Badge variant="outline" className="text-[9px] font-black uppercase border-primary/20 text-primary bg-primary/5 px-3 h-6 shadow-inner tracking-widest">Auditor Access</Badge>
            </div>
        )
    }
    
    return (
      <div className="text-right flex items-center justify-end gap-2">
        <Button
            size="sm"
            variant="outline"
            onClick={() => printPurchaseOrderLetter(po, { branchName })}
            className="h-8 rounded-xl font-black text-[10px] border-indigo-200 bg-indigo-50/70 hover:bg-indigo-100 text-indigo-700 shadow-sm"
            title="Print Official PO Sanction Letter"
        >
            <Printer className="h-3.5 w-3.5 mr-1 text-indigo-600" /> Letter
        </Button>
        {po.status === 'Draft' && canCreatePO && (
            <>
                <Button variant="outline" size="sm" onClick={handleSubmit} className="rounded-xl font-black h-8 text-[10px] uppercase border-primary/20 text-primary hover:bg-primary/5 transition-all active:scale-95"><Send className='h-3.5 w-3.5 mr-1.5'/>Submit</Button>
                <EditPurchaseOrderDialog po={po} />
            </>
        )}
        {(isBranch || canApprovePO) && (po.status === 'With Branch Manager' || po.status === 'Submitted') && (
             <>
                <AssignCommitteeDialog po={po} />
                 <AlertDialog>
                    <AlertDialogTrigger asChild>
                        <Button variant="destructive" size="sm" className="rounded-xl font-black h-8 text-[10px] uppercase shadow-md"><X className="h-3.5 w-3.5 mr-1.5" />Deny</Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent className="rounded-3xl border-none shadow-2xl">
                        <AlertDialogHeader>
                            <AlertDialogTitle className="text-xl font-black uppercase tracking-tight">Reject Requisition?</AlertDialogTitle>
                            <AlertDialogDescription className="font-medium text-slate-600">This will terminate the cycle for &quot;{po.purpose}&quot; and notify the requester.</AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                            <AlertDialogCancel className="rounded-2xl font-bold">Cancel</AlertDialogCancel>
                            <AlertDialogAction onClick={() => handleReject('Rejected by Branch', 'Rejected by the Branch approval authority. Please review the request and remarks.')} className="rounded-2xl font-black bg-destructive text-white shadow-lg">Terminate PO</AlertDialogAction>
                        </AlertDialogFooter>
                    </AlertDialogContent>
                </AlertDialog>
            </>
        )}
        {(isBranch || canApprovePO) && po.status === 'Approved by Branch' && (
            <AssignCommitteeDialog po={po} />
        )}
        {po.status === 'With Purchase Committee' && (
            <>
                {(isBranch) && <AssignCommitteeDialog po={po} />}
                <CommitteeBillUploadDialog po={po} />
            </>
        )}
        {po.status === 'Pending Branch Tax Entry' && (
            <>
                {(isBranch || canBillReview) && <BranchTaxEntryDialog po={po} />}
                {(isBranch || canBillReview) && <OcrBillFormDialog po={po} />}
            </>
        )}
        {po.status === 'With Store' && (
            <StoreReceiptDialog po={po} />
        )}
        {(po.status === 'Pending Final Branch Verification' || po.status === 'Pending Bill Review') && (
            <BranchDossierReviewDialog po={po} />
        )}
        {(isBranch || canApprovePO) && po.status === 'Awaiting Final Approval' && (
            <FinalApprovalDialog po={po} />
        )}
        {po.status === 'Approved' && canPayment && (
            <RecordPaymentDialog po={po} />
        )}
        {(po.status === 'Approved' || po.status === 'Paid') && (
            <Dialog>
                <DialogTrigger asChild>
                    <Button size="sm" variant="outline" className="h-7 px-2 text-[10px] font-bold border-indigo-200 text-indigo-700 hover:bg-indigo-50">
                        <ShieldCheck className="h-3 w-3 mr-1 text-indigo-600" /> Control
                    </Button>
                </DialogTrigger>
                <DialogContent className="max-w-2xl p-0 border-none bg-transparent">
                    <TransactionControlPanel
                        sourceId={po.id}
                        sourceModule="purchase"
                        branchId={po.branchId || 'main'}
                        authorizedAmount={totalAmount}
                        status={po.status}
                        subtitle={`PO: ${po.purpose || poNumber}`}
                        paymentReference={po.paymentDetails?.transactionRef}
                        tallyVoucherReference={(po as any).tallyVoucherReference}
                    />
                </DialogContent>
            </Dialog>
        )}
        {po.status === 'Paid' && (
            <div className="flex items-center gap-1.5">
                <Badge variant="outline" className="bg-green-600 text-white border-none font-black text-[9px] uppercase px-3 h-6 shadow-lg tracking-widest">Settled</Badge>
                {po.compiledDossier?.dossierPdfUrl && (
                    <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => openDocument(po.compiledDossier!.dossierPdfUrl!)}
                        className="h-7 px-2 text-[10px] font-bold text-purple-700 hover:bg-purple-50"
                        title="Download Consolidated Single PDF Dossier"
                    >
                        PDF Dossier
                    </Button>
                )}
            </div>
        )}
        
        {/* Branch Delete Right: Can delete ANY PO till approved by admin. Admin approval locks data. */}
        {isLockedByAdmin ? (
            <Badge variant="outline" className="gap-1 border-amber-300 bg-amber-50 text-[9px] font-black uppercase text-amber-800 px-2.5 py-1">
                <Lock className="h-3 w-3" /> Locked
            </Badge>
        ) : (
            (isBranch || canCreatePO || canApprovePO) && (
                <AlertDialog>
                    <AlertDialogTrigger asChild>
                        <Button 
                            variant="ghost" 
                            size="icon" 
                            title="Delete Purchase Order" 
                            className='h-8 w-8 rounded-full text-destructive hover:bg-destructive/10 transition-colors'
                        >
                            <Trash2 className="h-4 w-4" />
                        </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent className="rounded-3xl border-none shadow-2xl text-slate-900">
                        <AlertDialogHeader>
                            <AlertDialogTitle className="text-xl font-black uppercase tracking-tight">Purge Audit Record?</AlertDialogTitle>
                            <AlertDialogDescription className="font-medium text-sm text-slate-600 leading-relaxed">
                                Permanently erase purchase order &quot;{po.purpose}&quot; ({poNumber}). This requisition is not yet approved by admin and can be safely deleted.
                            </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                            <AlertDialogCancel className="rounded-2xl font-bold">Cancel</AlertDialogCancel>
                            <AlertDialogAction onClick={handleDelete} className="rounded-2xl font-black bg-destructive text-white shadow-lg">Confirm Purge</AlertDialogAction>
                        </AlertDialogFooter>
                    </AlertDialogContent>
                </AlertDialog>
            )
        )}
      </div>
    );
  };

  return [
    {
      accessorKey: 'createdAt',
      header: 'Date',
      cell: ({ row }) => <span className="font-bold text-xs text-slate-500">{format(new Date(row.original.createdAt), 'dd/MM/yyyy')}</span>,
    },
    {
      accessorKey: 'physicalVerificationKey',
      header: 'Security Key',
      cell: ({ row }) => {
        const key = row.original.physicalVerificationKey;
        if (!key) {
          return (
            <span className="text-[10px] font-mono text-muted-foreground/60 italic">
              Legacy (No Key)
            </span>
          );
        }
        return (
          <div className="flex items-center gap-1.5 font-mono">
            <span className="font-mono text-xs font-black tracking-widest bg-amber-500/10 text-amber-800 dark:text-amber-300 border border-amber-500/30 px-2 py-0.5 rounded-lg shadow-sm">
              {key}
            </span>
            <button
              type="button"
              className="h-6 w-6 inline-flex items-center justify-center rounded-md text-slate-400 hover:text-slate-800 hover:bg-slate-100 transition-colors"
              onClick={(e) => {
                e.stopPropagation();
                if (typeof navigator !== 'undefined' && navigator.clipboard) {
                  navigator.clipboard.writeText(key);
                }
              }}
              title="Copy 8-digit Security Key"
            >
              <Copy className="h-3 w-3" />
            </button>
          </div>
        );
      },
    },
    {
      accessorKey: 'purpose',
      header: 'Audit Purpose',
      cell: ({ row }) => <span className="font-black uppercase text-[11px] tracking-tight text-slate-800">{row.original.purpose}</span>
    },
    {
      accessorKey: 'branchId',
      header: 'Hub',
      cell: ({ row }) => <Badge variant="secondary" className="text-[9px] font-black uppercase tracking-tighter bg-muted/50 border-none px-2 h-5"><UserNameCell userId={row.original.branchId} /></Badge>,
    },
    {
        id: 'assignedTo',
        header: 'Committee',
        cell: ({ row }) => {
            const userIds = row.original.assignedToUserIds;
            if (!userIds || userIds.length === 0) return <span className="text-muted-foreground text-[9px] italic font-black uppercase opacity-30 tracking-widest">Unassigned</span>;
            
            return (
                <div className="flex flex-wrap gap-1">
                    {userIds.slice(0, 2).map(id => (
                        <Badge key={id} variant="outline" className="text-[8px] py-0 px-1.5 font-black uppercase border-primary/10 text-primary/60 bg-white">
                            <UserNameCell userId={id} />
                        </Badge>
                    ))}
                    {userIds.length > 2 && <span className="text-[8px] font-black opacity-30">+{userIds.length - 2}</span>}
                </div>
            );
        }
    },
    {
      id: 'items',
      header: 'Manifest',
      cell: ({ row }) => <span className="text-[10px] font-black uppercase tracking-tighter bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded-full border border-indigo-100 shadow-inner">{row.original.items.length} SKUs</span>,
    },
    {
        id: 'documents',
        header: 'Archive',
        cell: ({ row }) => {
            const docs = row.original.documents;
            if (!docs || docs.length === 0) {
              return <Badge variant="secondary" className="text-[9px] font-black uppercase opacity-20 bg-transparent border-none">0 Artifacts</Badge>;
            }
            return (
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="ghost" size="sm" className="h-8 rounded-xl bg-primary/5 hover:bg-primary/10 text-primary font-black text-[10px] gap-2 px-3 shadow-inner">
                    <FileSearch className="h-3.5 w-3.5" />
                    {docs.length}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-80 rounded-[2.5rem] shadow-2xl border-primary/10 p-6 bg-white">
                  <div className="grid gap-4">
                    <div className="space-y-1">
                      <h4 className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground">Audit Evidence Repository</h4>
                      <p className="text-xs font-bold text-primary truncate">{row.original.purpose}</p>
                    </div>
                    <div className="grid grid-cols-3 gap-3 mt-2">
                      {docs.map((doc, index) => (
                        <button key={index} className="relative group rounded-2xl overflow-hidden border-2 border-primary/5 bg-muted aspect-square shadow-md" onClick={() => openDocument(doc.url)}>
                            <Image src={doc.url} alt={doc.fileName} fill className="object-cover group-hover:scale-110 transition-transform duration-700" />
                            <div className="absolute inset-0 bg-slate-900/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity backdrop-blur-sm">
                                <FileSearch className="h-5 w-5 text-white" />
                            </div>
                        </button>
                      ))}
                    </div>
                  </div>
                </PopoverContent>
              </Popover>
            );
        }
    },
    {
      accessorKey: 'status',
      header: 'Matrix Status',
      cell: ({ row }) => {
        const status = row.original.status;
        let variant: "default" | "secondary" | "destructive" | "outline" = "secondary";
        if (['Approved by Branch', 'With Purchase Committee', 'Approved', 'Paid'].includes(status)) variant = "default";
        if (status.startsWith('With') || status === 'Submitted' || status.includes('Awaiting')) variant = "outline";
        if (status === 'Rejected by Branch' || status === 'Rejected by Admin') variant = "destructive";
        
        return (
            <div className='flex items-center gap-1.5'>
                <div className={cn("h-1.5 w-1.5 rounded-full shadow-sm", status === 'Paid' ? "bg-green-500" : "bg-primary animate-pulse")} />
                <Badge variant={variant} className="text-[9px] uppercase font-black tracking-tighter border-none bg-transparent p-0">{status}</Badge>
            </div>
        );
      },
    },
    {
      id: 'actions',
      header: () => <div className="text-right pr-6">Bench Actions</div>,
      cell: ActionsCell,
    },
  ];
};
