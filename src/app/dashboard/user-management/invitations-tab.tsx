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
  Mail,
  Send,
  RefreshCw,
  Copy,
  CheckCircle2,
  AlertCircle,
  Search,
  KeyRound,
  ExternalLink,
  ShieldAlert,
  Loader2,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import type { DirectoryUserRecord } from './types';
import { sendEmailInvitationAction } from '@/app/actions';
import { format } from 'date-fns';

interface InvitationsTabProps {
  records: DirectoryUserRecord[];
  currentUserProfile?: any;
  onRefreshDirectory?: () => void;
}

export function InvitationsTab({
  records,
  currentUserProfile,
  onRefreshDirectory,
}: InvitationsTabProps) {
  const { toast } = useToast();
  const [search, setSearch] = React.useState('');
  const [sendingId, setSendingId] = React.useState<string | null>(null);
  const [copiedId, setCopiedId] = React.useState<string | null>(null);
  const [isBulkSending, setIsBulkSending] = React.useState(false);
  const [bulkProgress, setBulkProgress] = React.useState('');

  // Filter queue of pending first login / invitation accounts
  const pendingQueue = React.useMemo(() => {
    return records.filter(
      r => !r.isEmployeeRecordOnly && (r.mustChangePassword || r.isTemporaryPassword || r.inviteStatus === 'pending')
    );
  }, [records]);

  const filteredQueue = React.useMemo(() => {
    if (!search.trim()) return pendingQueue;
    const q = search.toLowerCase().trim();
    return pendingQueue.filter(
      r =>
        String(r.name || '').toLowerCase().includes(q) ||
        String(r.email || '').toLowerCase().includes(q) ||
        String(r.role || '').toLowerCase().includes(q) ||
        String(r.employeeId || '').toLowerCase().includes(q)
    );
  }, [pendingQueue, search]);

  const handleSendInvite = async (userItem: DirectoryUserRecord) => {
    setSendingId(userItem.id);
    try {
      const portalUrl = typeof window !== 'undefined' ? `${window.location.origin}/login` : 'https://www.sgpcledger.org/login';
      const branchLabel = currentUserProfile?.subheader || currentUserProfile?.displayName || 'SGPC Ledger Institutional Branch';

      const res = await sendEmailInvitationAction({
        recipientEmail: userItem.email,
        recipientName: userItem.name,
        designation: userItem.role,
        branchName: branchLabel,
        role: userItem.systemRole || 'user',
        temporaryPassword: userItem.temporaryPassword || 'SGPC-TEMP-KEY',
        presetName: userItem.role,
        inviterName: currentUserProfile?.displayName || 'Administration',
        portalUrl: portalUrl,
        senderGmailAccessToken: currentUserProfile?.gmailAccessToken,
        appGmailUser: currentUserProfile?.appGmailUser || currentUserProfile?.gmailEmail,
      });

      if (res.success && !res.simulated) {
        toast({
          title: 'Invitation Dispatched! 🟢',
          description: `Login credentials dispatched to ${userItem.email} from ${res.sender || 'SMTP Gateway'}.`,
        });
      } else if (res.success && res.simulated) {
        toast({
          title: 'Simulated Dispatch',
          description: `Gmail SMTP gateway not configured with app password. Credentials can be copied directly below.`,
        });
      } else {
        toast({
          variant: 'destructive',
          title: 'Dispatch Failed',
          description: res.error || `Could not deliver email to ${userItem.email}.`,
        });
      }
    } catch (e: unknown) {
      toast({
        variant: 'destructive',
        title: 'Dispatch Notice',
        description: (e instanceof Error ? e.message : String(e)) || 'Error occurred while contacting mail gateway.',
      });
    } finally {
      setSendingId(null);
    }
  };

  const handleCopyCredentials = (userItem: DirectoryUserRecord) => {
    const loginUrl = typeof window !== 'undefined' ? `${window.location.origin}/login` : 'https://www.sgpcledger.org/login';
    const text = `Official Invitation: SGPC Ledger Workspace

Dear ${userItem.name},

You have been onboarded to the SGPC Ledger Institutional Financial Ledger as:
• Designation: ${userItem.role}
• Registered Email: ${userItem.email}

Login Credentials:
• Portal Link: ${loginUrl}
• Temporary Access Password: ${userItem.temporaryPassword || '(Provided upon setup)'}

IMPORTANT SECURITY NOTICE:
Upon your first sign-in, you will be prompted to choose your permanent private password.

Issued By: ${currentUserProfile?.displayName || 'Administration'}`;

    if (navigator.clipboard) {
      navigator.clipboard.writeText(text);
      setCopiedId(userItem.id);
      toast({
        title: 'Credentials Copied to Clipboard ✓',
        description: `Invitation instructions for ${userItem.name} ready to share.`,
      });
      setTimeout(() => setCopiedId(null), 3000);
    }
  };

  const handleBulkDispatch = async () => {
    if (pendingQueue.length === 0) return;
    setIsBulkSending(true);
    let sentCount = 0;
    let failCount = 0;

    const portalUrl = typeof window !== 'undefined' ? `${window.location.origin}/login` : 'https://www.sgpcledger.org/login';
    const branchLabel = currentUserProfile?.subheader || currentUserProfile?.displayName || 'SGPC Ledger Institutional Branch';

    for (let i = 0; i < pendingQueue.length; i++) {
      const u = pendingQueue[i];
      setBulkProgress(`Sending ${i + 1} of ${pendingQueue.length}: ${u.name}...`);

      try {
        const res = await sendEmailInvitationAction({
          recipientEmail: u.email,
          recipientName: u.name,
          designation: u.role,
          branchName: branchLabel,
          role: u.systemRole || 'user',
          temporaryPassword: u.temporaryPassword || 'SGPC-TEMP-KEY',
          presetName: u.role,
          inviterName: currentUserProfile?.displayName || 'Administration',
          portalUrl: portalUrl,
          senderGmailAccessToken: currentUserProfile?.gmailAccessToken,
          appGmailUser: currentUserProfile?.appGmailUser || currentUserProfile?.gmailEmail,
        });

        if (res.success) {
          sentCount++;
        } else {
          failCount++;
        }
      } catch (_) {
        failCount++;
      }
    }

    setIsBulkSending(false);
    setBulkProgress('');

    toast({
      title: 'Bulk Dispatch Finished',
      description: `Dispatched credentials to ${sentCount} account(s) (${failCount} failed).`,
    });
  };

  return (
    <div className="space-y-6 animate-in fade-in-50 duration-300">
      {/* HEADER CARD */}
      <Card className="rounded-3xl border shadow-xs bg-white dark:bg-slate-900">
        <CardHeader className="p-6 border-b flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30 text-[10px] font-black uppercase">
                Activation Queue
              </Badge>
              <span className="text-xs font-bold text-slate-500">
                {pendingQueue.length} Staff Awaiting First Sign-in
              </span>
            </div>
            <CardTitle className="text-xl font-black text-slate-900 dark:text-white">
              Invitations & Account Activation Centre
            </CardTitle>
            <CardDescription className="text-xs text-slate-500 font-medium">
              Monitor newly provisioned accounts requiring initial password activation and dispatch official credentials via Gmail SMTP.
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              type="button"
              disabled={isBulkSending || pendingQueue.length === 0}
              onClick={handleBulkDispatch}
              className="h-10 rounded-2xl font-black text-xs gap-2 bg-gradient-to-r from-amber-600 to-rose-600 hover:from-amber-700 hover:to-rose-700 text-white shadow-md active:scale-95 transition-all"
            >
              {isBulkSending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              <span>{isBulkSending ? bulkProgress : `Dispatch All (${pendingQueue.length}) Invitations`}</span>
            </Button>
          </div>
        </CardHeader>

        <CardContent className="p-4 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="relative flex-1 max-w-sm">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <Input
                placeholder="Search pending queue..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="h-9 pl-9 rounded-xl bg-slate-50 dark:bg-slate-800 text-xs font-medium"
              />
            </div>
            <span className="text-xs text-slate-500 font-bold">
              Showing {filteredQueue.length} of {pendingQueue.length} pending
            </span>
          </div>

          <div className="overflow-x-auto rounded-2xl border">
            <Table className="min-w-[750px] w-full">
              <TableHeader className="bg-slate-50 dark:bg-slate-800/60">
                <TableRow>
                  <TableHead className="text-xs font-black uppercase pl-4 h-10">Staff / User</TableHead>
                  <TableHead className="text-xs font-black uppercase h-10">Designation / Role</TableHead>
                  <TableHead className="text-xs font-black uppercase h-10">Activation Status</TableHead>
                  <TableHead className="text-xs font-black uppercase h-10">Temp Password</TableHead>
                  <TableHead className="text-xs font-black uppercase h-10">Last Attempt</TableHead>
                  <TableHead className="text-xs font-black uppercase pr-4 text-right h-10">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredQueue.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="py-12 text-center space-y-2">
                      <CheckCircle2 className="h-8 w-8 text-emerald-500 mx-auto" />
                      <p className="font-bold text-sm text-slate-800 dark:text-slate-200">
                        No pending activations found in queue.
                      </p>
                      <p className="text-xs text-slate-500">
                        All provisioned staff accounts have completed permanent password activation.
                      </p>
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredQueue.map((item) => (
                    <TableRow key={item.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <TableCell className="pl-4 py-3">
                        <div className="space-y-0.5">
                          <span className="font-black text-xs text-slate-900 dark:text-white uppercase block">
                            {item.name}
                          </span>
                          <span className="text-[11px] font-mono text-slate-500 block">
                            {item.email}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="space-y-0.5">
                          <span className="font-bold text-xs text-slate-800 dark:text-slate-200 block">
                            {item.designation || item.role}
                          </span>
                          <Badge variant="outline" className="text-[9px] font-bold uppercase px-1.5 py-0">
                            {item.systemRole}
                          </Badge>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30 text-[9px] font-black uppercase gap-1">
                          <KeyRound className="h-3 w-3 animate-pulse" /> Pending First Login
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <span className="font-mono text-xs font-black bg-slate-100 dark:bg-slate-800 px-2 py-1 rounded-lg border">
                          {item.temporaryPassword || '(Provided upon setup)'}
                        </span>
                      </TableCell>
                      <TableCell className="text-xs text-slate-500 font-mono">
                        {item.invitedAt ? item.invitedAt : 'Not dispatched yet'}
                      </TableCell>
                      <TableCell className="pr-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => handleCopyCredentials(item)}
                            className="h-8 px-2.5 rounded-xl font-bold text-xs gap-1 border-slate-300"
                          >
                            <Copy className="h-3.5 w-3.5" />
                            <span>{copiedId === item.id ? 'Copied ✓' : 'Copy Key'}</span>
                          </Button>

                          <Button
                            type="button"
                            size="sm"
                            disabled={sendingId === item.id}
                            onClick={() => handleSendInvite(item)}
                            className="h-8 px-2.5 rounded-xl font-bold text-xs gap-1 bg-amber-600 hover:bg-amber-700 text-white"
                          >
                            {sendingId === item.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                            <span>Resend Invite</span>
                          </Button>
                        </div>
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
