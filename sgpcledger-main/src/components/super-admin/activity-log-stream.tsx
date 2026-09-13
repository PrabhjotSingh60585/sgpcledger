'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { useFirestore } from '@/firebase/provider';
import { useData } from '@/context/data-context';
import { collection, query, orderBy, limit, onSnapshot } from 'firebase/firestore';
import {
  Activity,
  ScrollText,
  Search,
  Filter,
  Download,
  ShieldCheck,
  Banknote,
  Receipt,
  ShoppingCart,
  Users,
  Lock,
  Mail,
  Sliders,
  CheckCircle2,
  AlertTriangle,
  Clock,
  ExternalLink,
  Code2,
  Copy,
  Check,
  RefreshCw
} from 'lucide-react';
import { cn } from '@/lib/utils';

export interface AuditLogEntry {
  id: string;
  action: string;
  category: 'FINANCIAL' | 'PAYROLL_HR' | 'PROCUREMENT' | 'SECURITY' | 'ROOT_ENGINE';
  actorName: string;
  actorEmail: string;
  branchName?: string;
  branchId?: string;
  timestamp: string;
  severity: 'info' | 'warning' | 'critical' | 'success';
  summary: string;
  metadata?: Record<string, any>;
}

export function ActivityLogStream() {
  const db = useFirestore();
  const {
    allUsers,
    salaries,
    advances,
    leaveRequests,
    bills,
    purchaseOrders,
    staffDocuments,
  } = useData();

  const [liveLogs, setLiveLogs] = React.useState<AuditLogEntry[]>([]);
  const [categoryFilter, setCategoryFilter] = React.useState<string>('all');
  const [severityFilter, setSeverityFilter] = React.useState<string>('all');
  const [searchQuery, setSearchQuery] = React.useState<string>('');
  const [selectedEntry, setSelectedEntry] = React.useState<AuditLogEntry | null>(null);
  const [hasCopied, setHasCopied] = React.useState(false);
  const [isRefreshing, setIsRefreshing] = React.useState(false);

  // 1. Subscribe to live Firestore system_logs
  React.useEffect(() => {
    if (!db) return;
    try {
      const q = query(collection(db, 'system_logs'), orderBy('timestamp', 'desc'), limit(150));
      const unsubscribe = onSnapshot(q, (snapshot) => {
        const fetched: AuditLogEntry[] = [];
        snapshot.forEach((doc) => {
          const d = doc.data();
          fetched.push({
            id: doc.id,
            action: d.action || 'SYSTEM_ACTION',
            category: d.category || 'ROOT_ENGINE',
            actorName: d.actorName || d.actor || 'System',
            actorEmail: d.actorEmail || d.actor || 'system@sgpcledger.local',
            branchName: d.branchName || 'SGPC Central',
            branchId: d.branchId || 'central',
            timestamp: d.timestamp || new Date().toISOString(),
            severity: d.severity || 'info',
            summary: d.details || d.summary || 'System transaction recorded.',
            metadata: d.metadata || d,
          });
        });
        setLiveLogs(fetched);
      }, (err) => {
        console.warn('System logs subscription notice:', err.message);
      });
      return () => unsubscribe();
    } catch (_) {}
  }, [db]);

  // 2. Synthesize unified live activity stream from application collections
  const synthesizedLogs = React.useMemo(() => {
    const combined: AuditLogEntry[] = [...liveLogs];

    // Salaries activity
    (salaries || []).slice(0, 30).forEach((s) => {
      combined.push({
        id: `sal_${s.id}`,
        action: `SALARY_${String(s.status).toUpperCase()}`,
        category: 'PAYROLL_HR',
        actorName: s.createdBy || 'Payroll Officer',
        actorEmail: s.createdBy || 'payroll@sgpc.org',
        branchName: s.branchId || 'Regional Branch',
        branchId: s.branchId,
        timestamp: (s as any).createdAt || (s as any).approvedAt || new Date().toISOString(),
        severity: s.status === 'approved' ? 'success' : s.status === 'submitted' ? 'warning' : 'info',
        summary: `Payroll record for month of ${s.month}/${s.year} marked as ${String(s.status).toUpperCase()} (Net: ₹${(s.netSalary || 0).toLocaleString()}).`,
        metadata: {
          salaryId: s.id,
          status: s.status,
          month: s.month,
          year: s.year,
          grossSalary: s.grossSalary,
          netSalary: s.netSalary,
        },
      });
    });

    // Advances activity
    (advances || []).slice(0, 30).forEach((a) => {
      combined.push({
        id: `adv_${a.id}`,
        action: `ADVANCE_${String(a.status || 'DRAFT').toUpperCase()}`,
        category: 'FINANCIAL',
        actorName: a.userId || 'Staff Member',
        actorEmail: a.userId || 'staff@sgpc.org',
        branchName: a.branchId || 'Branch Treasury',
        branchId: a.branchId,
        timestamp: a.date || new Date().toISOString(),
        severity: a.status === 'Approved' ? 'success' : a.status === 'IN_SUMMARY' ? 'warning' : 'info',
        summary: `Requisition instrument of ₹${(a.approvedAmount || a.amount || 0).toLocaleString()} for ${a.description || 'Institutional expenditure'}.`,
        metadata: {
          advanceId: a.id,
          amount: a.amount,
          approvedAmount: a.approvedAmount,
          status: a.status,
          partyId: a.partyId,
        },
      });
    });

    // Leave requests activity
    (leaveRequests || []).slice(0, 25).forEach((l) => {
      combined.push({
        id: `leave_${l.id}`,
        action: `LEAVE_${String(l.status).toUpperCase()}`,
        category: 'PAYROLL_HR',
        actorName: l.requestedBy || 'Staff Applicant',
        actorEmail: l.requestedBy || 'staff@sgpc.org',
        branchName: l.branchId || 'Branch Establishment',
        branchId: l.branchId,
        timestamp: l.createdAt || new Date().toISOString(),
        severity: l.status === 'Approved' ? 'success' : l.status === 'Rejected' ? 'critical' : 'info',
        summary: `${l.type || 'Casual'} leave application from ${l.startDate} to ${l.endDate} (${l.daysCount || l.leaveCount || 1} days) - ${String(l.status).toUpperCase()}.`,
        metadata: {
          leaveId: l.id,
          type: l.type,
          startDate: l.startDate,
          endDate: l.endDate,
          reason: l.reason,
          status: l.status,
        },
      });
    });

    // Operational bills activity
    (bills || []).slice(0, 20).forEach((b) => {
      combined.push({
        id: `bill_${b.id}`,
        action: `BILL_${String(b.status || 'LOGGED').toUpperCase()}`,
        category: 'PROCUREMENT',
        actorName: (b as any).vendorName || (b as any).createdBy || 'Procurement Desk',
        actorEmail: (b as any).createdBy || 'procurement@sgpc.org',
        branchName: (b as any).branchId || 'Branch Office',
        branchId: (b as any).branchId,
        timestamp: (b as any).date || (b as any).createdAt || new Date().toISOString(),
        severity: (b.status as string) === 'Passed' || (b.status as string) === 'Approved' ? 'success' : 'info',
        summary: `Operational bill #${(b as any).invoiceNo || (b as any).billNumber || b.id.slice(0, 6)} totaling ₹${((b as any).amount || 0).toLocaleString()} - ${String(b.status || 'Recorded').toUpperCase()}.`,
        metadata: {
          billId: b.id,
          amount: (b as any).amount,
          status: b.status,
        },
      });
    });

    // User permissions and credentials
    (allUsers || []).slice(0, 20).forEach((u) => {
      combined.push({
        id: `usr_${u.uid}`,
        action: u.role === 'branch' ? 'BRANCH_IDENTITY_SYNC' : 'USER_IDENTITY_AUDIT',
        category: 'SECURITY',
        actorName: u.displayName || u.email || 'User Account',
        actorEmail: u.email || '',
        branchName: u.branchId || 'Institution',
        branchId: u.branchId,
        timestamp: (u as any).updatedAt || (u as any).createdAt || (u as any).invitedAt || new Date().toISOString(),
        severity: u.role === 'superadmin' ? 'warning' : 'info',
        summary: `Account identity profile verified with active clearance role: ${(u.role || 'user').toUpperCase()} (2FA: ${u.twoFactorEnabled ? 'ON' : 'OFF'}).`,
        metadata: {
          uid: u.uid,
          email: u.email,
          role: u.role,
          designation: u.designation,
          twoFactorEnabled: u.twoFactorEnabled,
        },
      });
    });

    // Sort descending by timestamp
    return combined.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  }, [liveLogs, salaries, advances, leaveRequests, purchaseOrders, allUsers]);

  // Filtered entries
  const filteredEntries = React.useMemo(() => {
    let list = synthesizedLogs;

    if (categoryFilter !== 'all') {
      list = list.filter((e) => e.category === categoryFilter);
    }

    if (severityFilter !== 'all') {
      list = list.filter((e) => e.severity === severityFilter);
    }

    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      list = list.filter(
        (e) =>
          e.action.toLowerCase().includes(q) ||
          e.summary.toLowerCase().includes(q) ||
          e.actorName.toLowerCase().includes(q) ||
          e.actorEmail.toLowerCase().includes(q) ||
          (e.branchName && e.branchName.toLowerCase().includes(q))
      );
    }

    return list;
  }, [synthesizedLogs, categoryFilter, severityFilter, searchQuery]);

  const handleExportCSV = () => {
    const headers = ['Timestamp', 'Category', 'Action', 'Severity', 'Actor', 'Email', 'Branch', 'Summary'];
    const rows = filteredEntries.map((e) => [
      `"${new Date(e.timestamp).toISOString()}"`,
      `"${e.category}"`,
      `"${e.action}"`,
      `"${e.severity}"`,
      `"${e.actorName.replace(/"/g, '""')}"`,
      `"${e.actorEmail}"`,
      `"${(e.branchName || '').replace(/"/g, '""')}"`,
      `"${e.summary.replace(/"/g, '""')}"`,
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `SGPC_SuperAdmin_Audit_Trail_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleCopyJson = () => {
    if (!selectedEntry) return;
    navigator.clipboard.writeText(JSON.stringify(selectedEntry, null, 2));
    setHasCopied(true);
    setTimeout(() => setHasCopied(false), 2000);
  };

  const getCategoryIcon = (category: AuditLogEntry['category']) => {
    switch (category) {
      case 'FINANCIAL':
        return <Banknote className="h-4 w-4 text-emerald-500" />;
      case 'PAYROLL_HR':
        return <Receipt className="h-4 w-4 text-purple-500" />;
      case 'PROCUREMENT':
        return <ShoppingCart className="h-4 w-4 text-amber-500" />;
      case 'SECURITY':
        return <Lock className="h-4 w-4 text-rose-500" />;
      case 'ROOT_ENGINE':
      default:
        return <Sliders className="h-4 w-4 text-primary" />;
    }
  };

  const getSeverityBadge = (severity: AuditLogEntry['severity']) => {
    switch (severity) {
      case 'critical':
        return <Badge className="bg-rose-500/15 text-rose-600 border-rose-500/20 text-[9px] font-black">CRITICAL</Badge>;
      case 'warning':
        return <Badge className="bg-amber-500/15 text-amber-600 border-amber-500/20 text-[9px] font-black">ALERT</Badge>;
      case 'success':
        return <Badge className="bg-emerald-500/15 text-emerald-600 border-emerald-500/20 text-[9px] font-black">SANCTIONED</Badge>;
      case 'info':
      default:
        return <Badge className="bg-blue-500/15 text-blue-600 border-blue-500/20 text-[9px] font-black">RECORDED</Badge>;
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="rounded-3xl border-2 border-primary/20 bg-gradient-to-r from-slate-900 via-slate-950 to-slate-900 text-white p-6 shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-2xl bg-amber-400/20 text-amber-300 flex items-center justify-center shadow-inner">
              <ScrollText className="h-5 w-5" />
            </div>
            <h2 className="text-xl font-black tracking-tight text-white">
              Institutional Real-Time Activity Trail
            </h2>
            <Badge className="bg-amber-400 text-slate-950 text-[10px] font-black">
              LIVE SLIDE
            </Badge>
          </div>
          <p className="text-xs text-white/70 max-w-2xl">
            Unified transaction stream logging every operational, financial, payroll, and identity event across all SGPC branches in one view.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            size="sm"
            onClick={handleExportCSV}
            className="rounded-xl border-white/20 bg-white/10 hover:bg-white/20 text-white font-bold text-xs h-10 gap-1.5 shadow-sm"
          >
            <Download className="h-3.5 w-3.5" />
            Export Audit CSV
          </Button>
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/5 border border-white/10 text-xs font-mono font-bold text-emerald-400">
            <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
            {filteredEntries.length} Events Live
          </div>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-muted/30 p-3 rounded-2xl border">
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <div className="relative w-full sm:w-72">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              placeholder="Search actions, emails, branches..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9 h-10 rounded-xl text-xs font-bold bg-white dark:bg-slate-900 border"
            />
          </div>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0">
          <Select value={categoryFilter} onValueChange={setCategoryFilter}>
            <SelectTrigger className="w-[160px] h-10 rounded-xl text-xs font-bold bg-white dark:bg-slate-900 border">
              <SelectValue placeholder="Category" />
            </SelectTrigger>
            <SelectContent className="rounded-xl">
              <SelectItem value="all" className="text-xs font-bold">All Categories</SelectItem>
              <SelectItem value="FINANCIAL" className="text-xs font-bold">Treasury & Advances</SelectItem>
              <SelectItem value="PAYROLL_HR" className="text-xs font-bold">Payroll & Leaves</SelectItem>
              <SelectItem value="PROCUREMENT" className="text-xs font-bold">Procurement & POs</SelectItem>
              <SelectItem value="SECURITY" className="text-xs font-bold">Security & 2FA</SelectItem>
              <SelectItem value="ROOT_ENGINE" className="text-xs font-bold">Root Engine Rules</SelectItem>
            </SelectContent>
          </Select>

          <Select value={severityFilter} onValueChange={setSeverityFilter}>
            <SelectTrigger className="w-[140px] h-10 rounded-xl text-xs font-bold bg-white dark:bg-slate-900 border">
              <SelectValue placeholder="Severity" />
            </SelectTrigger>
            <SelectContent className="rounded-xl">
              <SelectItem value="all" className="text-xs font-bold">All Statuses</SelectItem>
              <SelectItem value="success" className="text-xs font-bold">Sanctioned</SelectItem>
              <SelectItem value="warning" className="text-xs font-bold">Alerts</SelectItem>
              <SelectItem value="critical" className="text-xs font-bold">Critical</SelectItem>
              <SelectItem value="info" className="text-xs font-bold">Recorded</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Real-time Activity Feed */}
      <Card className="rounded-3xl border shadow-sm overflow-hidden">
        <CardContent className="p-0">
          {filteredEntries.length === 0 ? (
            <div className="p-16 text-center text-muted-foreground space-y-2">
              <Activity className="h-8 w-8 mx-auto opacity-25" />
              <p className="text-sm font-bold">No system activities match your current search.</p>
              <p className="text-xs">Adjust filter settings or search query above.</p>
            </div>
          ) : (
            <div className="divide-y divide-border/60 max-h-[640px] overflow-y-auto">
              {filteredEntries.map((entry) => (
                <div
                  key={entry.id}
                  onClick={() => setSelectedEntry(entry)}
                  className="p-4 sm:px-6 hover:bg-muted/40 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer group"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="h-9 w-9 rounded-xl bg-muted/60 flex items-center justify-center shrink-0 mt-0.5 group-hover:scale-105 transition-transform">
                      {getCategoryIcon(entry.category)}
                    </div>
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-mono font-black text-foreground">
                          {entry.action}
                        </span>
                        {getSeverityBadge(entry.severity)}
                        <span className="text-[10px] text-muted-foreground font-medium flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {new Date(entry.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })} • {new Date(entry.timestamp).toLocaleDateString()}
                        </span>
                      </div>
                      <p className="text-xs text-foreground/90 font-medium line-clamp-1">
                        {entry.summary}
                      </p>
                      <div className="flex items-center gap-3 text-[10px] text-muted-foreground">
                        <span className="font-bold text-slate-700 dark:text-slate-300">
                          By: {entry.actorName} ({entry.actorEmail})
                        </span>
                        {entry.branchName && (
                          <span className="font-medium bg-muted px-1.5 py-0.5 rounded">
                            {entry.branchName}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-8 text-xs font-bold opacity-70 group-hover:opacity-100 gap-1 rounded-lg"
                    >
                      <Code2 className="h-3.5 w-3.5" />
                      <span>Inspect</span>
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* DEEP JSON INSPECTOR MODAL */}
      <Dialog open={Boolean(selectedEntry)} onOpenChange={(open) => !open && setSelectedEntry(null)}>
        <DialogContent className="max-w-2xl rounded-3xl p-6 bg-white dark:bg-slate-900 border shadow-2xl">
          <DialogHeader className="space-y-2 border-b pb-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Code2 className="h-5 w-5 text-primary" />
                <DialogTitle className="text-base font-black">
                  Transaction Payload Inspector
                </DialogTitle>
              </div>
              {selectedEntry && getSeverityBadge(selectedEntry.severity)}
            </div>
            <DialogDescription className="text-xs font-mono">
              Event ID: {selectedEntry?.id}
            </DialogDescription>
          </DialogHeader>

          {selectedEntry && (
            <div className="space-y-4 pt-2">
              <div className="grid grid-cols-2 gap-3 text-xs p-3 rounded-2xl bg-muted/40">
                <div>
                  <span className="text-muted-foreground font-medium">Action:</span>
                  <p className="font-mono font-black">{selectedEntry.action}</p>
                </div>
                <div>
                  <span className="text-muted-foreground font-medium">Category:</span>
                  <p className="font-mono font-bold">{selectedEntry.category}</p>
                </div>
                <div>
                  <span className="text-muted-foreground font-medium">Actor:</span>
                  <p className="font-bold">{selectedEntry.actorName} ({selectedEntry.actorEmail})</p>
                </div>
                <div>
                  <span className="text-muted-foreground font-medium">Timestamp:</span>
                  <p className="font-mono">{new Date(selectedEntry.timestamp).toISOString()}</p>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-black uppercase tracking-wider text-muted-foreground">
                    Raw JSON Event Payload
                  </Label>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={handleCopyJson}
                    className="h-7 text-[11px] font-bold gap-1 text-primary"
                  >
                    {hasCopied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                    {hasCopied ? 'Copied' : 'Copy JSON'}
                  </Button>
                </div>
                <pre className="p-4 rounded-2xl bg-slate-950 text-slate-100 font-mono text-[11px] leading-relaxed overflow-x-auto max-h-72 border border-white/10 shadow-inner">
                  {JSON.stringify(selectedEntry.metadata || selectedEntry, null, 2)}
                </pre>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
