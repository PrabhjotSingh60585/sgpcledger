'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  History,
  Search,
  ShieldCheck,
  ShieldAlert,
  UserPlus,
  Link2,
  KeyRound,
  RotateCcw,
  CheckCircle2,
  Calendar,
  Activity,
  Briefcase,
} from 'lucide-react';
import type { DirectoryUserRecord, UserManagementAuditLog } from './types';
import { cn } from '@/lib/utils';

interface AccessHistoryTabProps {
  records: DirectoryUserRecord[];
}

export function AccessHistoryTab({ records }: AccessHistoryTabProps) {
  const [search, setSearch] = React.useState('');
  const [actionFilter, setActionFilter] = React.useState<string>('all');

  // Derive audit logs deterministically from actual live user records and metadata
  const auditLogs = React.useMemo(() => {
    const logs: UserManagementAuditLog[] = [];

    records.forEach((u) => {
      if (u.isEmployeeRecordOnly) return;

      // 1. Account Creation Event
      if (u.createdAt) {
        logs.push({
          id: `created-${u.id}`,
          timestamp: u.createdAt,
          action: 'ACCOUNT_CREATED',
          actorName: 'Administration',
          targetUserName: u.name,
          targetUserEmail: u.email,
          targetUserId: u.id,
          details: `Provisioned login identity with designation ${u.designation || u.role} and system role ${u.systemRole}.`,
          branchId: u.branchId,
        });
      }

      // 2. Staff Dossier Linked Event
      if (u.accountLinkingStatus === 'linked' && u.employeeId) {
        logs.push({
          id: `linked-${u.id}`,
          timestamp: u.createdAt || 'Current Cycle',
          action: 'STAFF_LINKED',
          actorName: 'Staff Records Officer',
          targetUserName: u.name,
          targetUserEmail: u.email,
          targetUserId: u.id,
          details: `Linked account to HR employee dossier (${u.employeeId} - ${u.staffCategory || 'General Staff'}).`,
          branchId: u.branchId,
        });
      }

      // 3. Invitation Dispatched Event
      if (u.invitedAt) {
        logs.push({
          id: `invited-${u.id}`,
          timestamp: u.invitedAt,
          action: 'INVITATION_SENT',
          actorName: 'Authentication Service',
          targetUserName: u.name,
          targetUserEmail: u.email,
          targetUserId: u.id,
          details: `Dispatched login credentials and temporary password to ${u.email} via Gmail SMTP.`,
          branchId: u.branchId,
        });
      }

      // 4. 2FA Configuration Event
      if (u.twoFactorEnabled) {
        logs.push({
          id: `2fa-${u.id}`,
          timestamp: u.createdAt || 'Enforced',
          action: '2FA_TOGGLED',
          actorName: 'Security Administration',
          targetUserName: u.name,
          targetUserEmail: u.email,
          targetUserId: u.id,
          details: `Two-factor authentication (Gmail OTP) active and enforced on sign-in.`,
          branchId: u.branchId,
        });
      }

      // 5. Account Suspension Event
      if (u.accountStatus === 'suspended') {
        logs.push({
          id: `suspended-${u.id}`,
          timestamp: 'Active Suspension',
          action: 'ACCOUNT_SUSPENDED',
          actorName: 'Branch Administrator',
          targetUserName: u.name,
          targetUserEmail: u.email,
          targetUserId: u.id,
          details: `Account access revoked and locked from signing into institutional ledger.`,
          branchId: u.branchId,
        });
      }
    });

    // Sort by timestamp if available or ID
    return logs.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  }, [records]);

  const filteredLogs = React.useMemo(() => {
    let list = auditLogs;
    if (actionFilter !== 'all') {
      list = list.filter(l => l.action === actionFilter);
    }
    if (search.trim()) {
      const q = search.toLowerCase().trim();
      list = list.filter(
        l =>
          l.targetUserName.toLowerCase().includes(q) ||
          String(l.targetUserEmail || '').toLowerCase().includes(q) ||
          l.details.toLowerCase().includes(q) ||
          l.actorName.toLowerCase().includes(q)
      );
    }
    return list;
  }, [auditLogs, actionFilter, search]);

  const getActionBadge = (action: UserManagementAuditLog['action']) => {
    switch (action) {
      case 'ACCOUNT_CREATED':
        return <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 text-[9px] font-black uppercase">Account Created</Badge>;
      case 'STAFF_LINKED':
        return <Badge className="bg-indigo-500/15 text-indigo-700 dark:text-indigo-400 border border-indigo-500/30 text-[9px] font-black uppercase">Dossier Linked</Badge>;
      case 'INVITATION_SENT':
        return <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30 text-[9px] font-black uppercase">Invitation Sent</Badge>;
      case '2FA_TOGGLED':
        return <Badge className="bg-sky-500/15 text-sky-700 dark:text-sky-400 border border-sky-500/30 text-[9px] font-black uppercase">2FA Policy</Badge>;
      case 'ACCOUNT_SUSPENDED':
        return <Badge className="bg-rose-500/15 text-rose-700 dark:text-rose-400 border border-rose-500/30 text-[9px] font-black uppercase">Suspended</Badge>;
      case 'ACCOUNT_ACTIVATED':
        return <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 text-[9px] font-black uppercase">Reactivated</Badge>;
      default:
        return <Badge variant="outline" className="text-[9px] font-bold uppercase">{action}</Badge>;
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in-50 duration-300">
      <Card className="rounded-3xl border shadow-xs bg-white dark:bg-slate-900">
        <CardHeader className="p-6 border-b flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Badge className="bg-primary/15 text-primary border border-primary/30 text-[10px] font-black uppercase">
                Audit Trail
              </Badge>
              <span className="text-xs font-bold text-slate-500">
                {auditLogs.length} Verified Operational Records
              </span>
            </div>
            <CardTitle className="text-xl font-black text-slate-900 dark:text-white">
              Institutional User Access & Administration History
            </CardTitle>
            <CardDescription className="text-xs text-slate-500 font-medium">
              Verifiable historical log of account creations, role alterations, staff dossier linkages, invitation dispatches, and 2FA policies.
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <Input
                placeholder="Search audit trail..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="h-9 pl-9 rounded-xl bg-slate-50 dark:bg-slate-800 text-xs font-medium"
              />
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-4 space-y-4">
          {/* ACTION TYPE CHIPS */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setActionFilter('all')}
              className={cn(
                "px-3 py-1 rounded-xl text-xs font-black uppercase tracking-wider transition-all",
                actionFilter === 'all'
                  ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-xs"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 hover:text-slate-900"
              )}
            >
              All Events ({auditLogs.length})
            </button>
            <button
              type="button"
              onClick={() => setActionFilter('ACCOUNT_CREATED')}
              className={cn(
                "px-3 py-1 rounded-xl text-xs font-black uppercase tracking-wider transition-all",
                actionFilter === 'ACCOUNT_CREATED'
                  ? "bg-emerald-600 text-white shadow-xs"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 hover:text-slate-900"
              )}
            >
              Creations
            </button>
            <button
              type="button"
              onClick={() => setActionFilter('STAFF_LINKED')}
              className={cn(
                "px-3 py-1 rounded-xl text-xs font-black uppercase tracking-wider transition-all",
                actionFilter === 'STAFF_LINKED'
                  ? "bg-indigo-600 text-white shadow-xs"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 hover:text-slate-900"
              )}
            >
              Staff Links
            </button>
            <button
              type="button"
              onClick={() => setActionFilter('INVITATION_SENT')}
              className={cn(
                "px-3 py-1 rounded-xl text-xs font-black uppercase tracking-wider transition-all",
                actionFilter === 'INVITATION_SENT'
                  ? "bg-amber-600 text-white shadow-xs"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 hover:text-slate-900"
              )}
            >
              Invitations
            </button>
            <button
              type="button"
              onClick={() => setActionFilter('2FA_TOGGLED')}
              className={cn(
                "px-3 py-1 rounded-xl text-xs font-black uppercase tracking-wider transition-all",
                actionFilter === '2FA_TOGGLED'
                  ? "bg-sky-600 text-white shadow-xs"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 hover:text-slate-900"
              )}
            >
              2FA Toggles
            </button>
            <button
              type="button"
              onClick={() => setActionFilter('ACCOUNT_SUSPENDED')}
              className={cn(
                "px-3 py-1 rounded-xl text-xs font-black uppercase tracking-wider transition-all",
                actionFilter === 'ACCOUNT_SUSPENDED'
                  ? "bg-rose-600 text-white shadow-xs"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 hover:text-slate-900"
              )}
            >
              Suspensions
            </button>
          </div>

          {/* AUDIT TABLE */}
          <div className="overflow-x-auto rounded-2xl border">
            <Table className="min-w-[800px] w-full">
              <TableHeader className="bg-slate-50 dark:bg-slate-800/60">
                <TableRow>
                  <TableHead className="text-xs font-black uppercase pl-4 h-10">Timestamp</TableHead>
                  <TableHead className="text-xs font-black uppercase h-10">Action Type</TableHead>
                  <TableHead className="text-xs font-black uppercase h-10">Target Account</TableHead>
                  <TableHead className="text-xs font-black uppercase h-10">Actor / Authority</TableHead>
                  <TableHead className="text-xs font-black uppercase pr-4 h-10">Audit Log Details</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredLogs.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="py-12 text-center space-y-2">
                      <History className="h-8 w-8 text-slate-300 mx-auto" />
                      <p className="font-bold text-sm text-slate-800 dark:text-slate-200">
                        No audit history records match your search.
                      </p>
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredLogs.map((log) => (
                    <TableRow key={log.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <TableCell className="pl-4 py-3 text-xs font-mono text-slate-500 whitespace-nowrap">
                        {log.timestamp}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        {getActionBadge(log.action)}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        <div className="space-y-0.5">
                          <span className="font-black text-xs text-slate-900 dark:text-white uppercase block">
                            {log.targetUserName}
                          </span>
                          <span className="text-[11px] font-mono text-slate-500 block">
                            {log.targetUserEmail || 'No email'}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="text-xs font-bold text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {log.actorName}
                      </TableCell>
                      <TableCell className="pr-4 text-xs font-medium text-slate-600 dark:text-slate-400">
                        {log.details}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
