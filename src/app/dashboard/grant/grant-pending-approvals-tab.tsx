'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableFooter } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ShieldAlert, CheckCircle2, Clock, XCircle, ArrowUpRight, MessageSquare, Building2, Eye } from 'lucide-react';
import { ApprovalRequest, Party, PurchasePermission } from '@/lib/types';
import { format } from 'date-fns';
import Link from 'next/link';

const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 0,
});

export function GrantPendingApprovalsTab({
  grants,
}: {
  grants: Party[];
}) {
  const { approvalRequests, purchasePermissions, branches, processApprovalAction, currentUserRole, currentUserProfile } = useData();

  const [statusFilter, setStatusFilter] = React.useState<string>('All');
  const [selectedGrantFilter, setSelectedGrantFilter] = React.useState<string>('All');

  // Identify all approval requests linked to grants or purchase permissions
  const grantApprovalRequests = React.useMemo(() => {
    const list = approvalRequests || [];
    return list.filter(r => {
      const isGrantModule = r.module === 'Grant';
      const isProcurementWithGrant = r.module === 'Procurement' && r.grantId;
      const matchesPermission = purchasePermissions.some(p => p.linkedApprovalRequestId === r.id || p.id === r.referenceId);
      return isGrantModule || isProcurementWithGrant || matchesPermission || r.referenceTitle?.toLowerCase().includes('grant');
    });
  }, [approvalRequests, purchasePermissions]);

  const filteredRequests = React.useMemo(() => {
    return grantApprovalRequests.filter(r => {
      const matchStatus = statusFilter === 'All' || r.status === statusFilter;
      const matchGrant = selectedGrantFilter === 'All' || r.grantId === selectedGrantFilter;
      return matchStatus && matchGrant;
    });
  }, [grantApprovalRequests, statusFilter, selectedGrantFilter]);

  const canApprove = currentUserRole === 'admin' || currentUserRole === 'executive' || (currentUserProfile as any)?.role === 'admin';

  return (
    <div className="space-y-6">
      <Card className="rounded-[2.5rem] border-none shadow-xl bg-white/70 dark:bg-slate-900/70 backdrop-blur-md">
        <CardHeader className="bg-muted/30 border-b py-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <CardTitle className="text-xl font-black text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-amber-600" />
              Pending Grant Permissions & Executive Approvals
            </CardTitle>
            <CardDescription className="text-sm font-medium">
              Every purchase or expenditure request remains <b>Pending Approval</b> until the authorized decision is recorded in the official approval workflow. Requisition or receipt never increases expenditure prematurely.
            </CardDescription>
          </div>

          <div className="flex items-center gap-3">
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-[140px] rounded-xl h-9 text-xs">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="All" className="text-xs">All Statuses</SelectItem>
                <SelectItem value="Pending" className="text-xs">Pending</SelectItem>
                <SelectItem value="Approved" className="text-xs">Approved</SelectItem>
                <SelectItem value="Rejected" className="text-xs">Rejected</SelectItem>
              </SelectContent>
            </Select>

            <Select value={selectedGrantFilter} onValueChange={setSelectedGrantFilter}>
              <SelectTrigger className="w-[200px] rounded-xl h-9 text-xs">
                <SelectValue placeholder="Filter Grant" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="All" className="text-xs">All Grants</SelectItem>
                {grants.map(g => (
                  <SelectItem key={g.id} value={g.id} className="text-xs">
                    {g.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          <Table>
            <TableHeader className="bg-muted/50">
              <TableRow>
                <TableHead className="pl-6 text-[10px] font-black uppercase">Request ID & Date</TableHead>
                <TableHead className="text-[10px] font-black uppercase">Grant Corpus</TableHead>
                <TableHead className="text-[10px] font-black uppercase">Branch & Requester</TableHead>
                <TableHead className="text-[10px] font-black uppercase">Purpose / Title</TableHead>
                <TableHead className="text-right text-[10px] font-black uppercase">Requested Amount</TableHead>
                <TableHead className="text-center text-[10px] font-black uppercase">Approval Stage</TableHead>
                <TableHead className="text-right pr-6 text-[10px] font-black uppercase">Workflow Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredRequests.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-12 text-muted-foreground italic">
                    No grant approval requests currently match the selected criteria.
                  </TableCell>
                </TableRow>
              ) : (
                filteredRequests.map(req => {
                  const grant = grants.find(g => g.id === req.grantId);
                  const branch = branches.find(b => b.id === req.branchId);

                  return (
                    <TableRow key={req.id} className="hover:bg-muted/10 border-b">
                      <TableCell className="pl-6">
                        <div className="font-mono font-bold text-xs text-foreground">{req.id}</div>
                        <div className="text-[10px] text-muted-foreground">{req.createdAt?.slice(0, 10)}</div>
                      </TableCell>
                      <TableCell>
                        <div className="font-bold text-xs text-foreground">{grant?.name || req.grantName || 'Grant Scheme'}</div>
                        <div className="text-[10px] text-muted-foreground">Sanction: {grant?.sanctionRef || 'SGPC'}</div>
                      </TableCell>
                      <TableCell>
                        <div className="text-xs font-semibold text-foreground">{branch?.name || req.branchId}</div>
                        <div className="text-[10px] text-muted-foreground">{req.requestedByName || req.requestedBy}</div>
                      </TableCell>
                      <TableCell>
                        <div className="text-xs font-medium text-foreground max-w-[260px] truncate">
                          {req.referenceTitle}
                        </div>
                        <div className="text-[10px] text-muted-foreground">Module: {req.module}</div>
                      </TableCell>
                      <TableCell className="text-right font-mono font-black text-sm text-foreground">
                        {currencyFormatter.format(req.amount)}
                      </TableCell>
                      <TableCell className="text-center">
                        <Badge
                          className={
                            req.status === 'Approved'
                              ? 'bg-emerald-100 text-emerald-800'
                              : req.status === 'Rejected'
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-amber-100 text-amber-800'
                          }
                        >
                          {req.status}
                        </Badge>
                        <div className="text-[9px] text-muted-foreground mt-0.5">
                          Step {req.currentStepIndex + 1}
                        </div>
                      </TableCell>
                      <TableCell className="text-right pr-6">
                        <Link href="/dashboard/workflows">
                          <Button size="sm" variant="outline" className="h-7 text-xs font-bold gap-1 rounded-lg">
                            <Eye className="w-3 h-3" />
                            Review in Workflows
                          </Button>
                        </Link>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
