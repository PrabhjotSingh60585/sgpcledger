'use client';

import * as React from 'react';
import Image from 'next/image';
import { useState, useMemo, useEffect } from 'react';
import { useData } from '@/context/data-context';
import { useFirestore } from '@/firebase/provider';
import { useToast } from '@/hooks/use-toast';
import { collection, query, orderBy, onSnapshot, doc, updateDoc } from 'firebase/firestore';
import {
  Building2,
  GraduationCap,
  Scale,
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  Send,
  Search,
  Filter,
  Eye,
  FileText,
  UserCheck,
  Clock,
  CheckCircle2,
  XCircle,
  Download,
  Printer,
  ChevronRight,
  ArrowRight,
  TrendingUp,
  TrendingDown,
  Wallet,
  Calendar,
  Lock,
  Sparkles,
  Info,
  HelpCircle,
  Plus
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { DirectorateNotice, DirectorateQuery } from '@/lib/types';
import {
  submitDirectorateQuery,
  serveDirectorateNotice,
  generateDirectorateNoticePdf,
  generateNoticeReferenceNumber,
  generateQueryReferenceNumber,
} from '@/lib/directorate-notice-service';
import { useLanguage } from '@/context/language-context';
import { inrRoundedFormatter as currencyFormatter } from '@/lib/indian-number-formatters';


interface DirectorateCommandDeckProps {
  portalRole?: 'secretary_education' | 'assistant_director' | 'head_office' | 'superadmin';
  initialDeckTab?: 'matrix' | 'queries' | 'notices';
  taskMode?: boolean;
}

export function DirectorateCommandDeck({
  portalRole = 'secretary_education',
  initialDeckTab = 'matrix',
  taskMode = false,
}: DirectorateCommandDeckProps) {
  const { toast } = useToast();
  const db = useFirestore();
  const { isPunjabi } = useLanguage();

  const {
    currentUser,
    currentUserProfile,
    branches = [],
    allUsers = [],
    safeNonAdminUsers = [],
    students = [],
    classFees = [],
    employees = [],
    expenses = [],
    bills = [],
    advances = [],
    salaries = [],
    fiscalBudgets = [],
    approvalRequests = [],
    studentReceipts = [],
    selectedUserIdForAdmin,
    setSelectedUserIdForAdmin,
  } = useData();

  // Active sub-view within command deck
  const [activeDeckTab, setActiveDeckTab] = useState<'matrix' | 'queries' | 'notices'>(initialDeckTab);

  // Filter states
  const [searchBranchQuery, setSearchBranchQuery] = useState('');
  const [selectedBranchScope, setSelectedBranchScope] = useState<string>('all');

  // Live Firestore state for queries and notices
  const [queriesList, setQueriesList] = useState<DirectorateQuery[]>([]);
  const [noticesList, setNoticesList] = useState<DirectorateNotice[]>([]);
  const [isLoadingRecords, setIsLoadingRecords] = useState(true);

  // Subscribe to live directorate_queries and directorate_notices
  useEffect(() => {
    if (!db) return;
    const unsubQ = onSnapshot(collection(db, 'directorate_queries'), (snap) => {
      const qList: DirectorateQuery[] = [];
      snap.forEach((d) => qList.push(d.data() as DirectorateQuery));
      setQueriesList(qList.sort((a, b) => new Date(b.issuedAt).getTime() - new Date(a.issuedAt).getTime()));
    }, (err) => console.warn('Query snap error:', err));

    const unsubN = onSnapshot(collection(db, 'directorate_notices'), (snap) => {
      const nList: DirectorateNotice[] = [];
      snap.forEach((d) => nList.push(d.data() as DirectorateNotice));
      setNoticesList(nList.sort((a, b) => new Date(b.issuedAt).getTime() - new Date(a.issuedAt).getTime()));
      setIsLoadingRecords(false);
    }, (err) => console.warn('Notice snap error:', err));

    return () => {
      unsubQ();
      unsubN();
    };
  }, [db]);

  // Modals state
  const [inspectBranchModal, setInspectBranchModal] = useState<{
    open: boolean;
    branchId: string;
    branchName: string;
  }>({ open: false, branchId: '', branchName: '' });

  const [raiseQueryModal, setRaiseQueryModal] = useState<{
    open: boolean;
    branchId: string;
    branchName: string;
    sourceTitle?: string;
    sourceAmount?: number;
    sourceId?: string;
  }>({ open: false, branchId: '', branchName: '' });

  const [queryCategory, setQueryCategory] = useState<DirectorateQuery['category']>('Financial Discrepancy');
  const [queryObservation, setQueryObservation] = useState('');
  const [queryDeadlineDays, setQueryDeadlineDays] = useState<number>(3);
  const [queryPriority, setQueryPriority] = useState<DirectorateQuery['priority']>('Urgent');
  const [isSubmittingQuery, setIsSubmittingQuery] = useState(false);

  useEffect(() => {
    setActiveDeckTab(initialDeckTab);
  }, [initialDeckTab]);

  // Notice Modal State
  const [serveNoticeModal, setServeNoticeModal] = useState<{
    open: boolean;
    branchId: string;
    branchName: string;
  }>({ open: false, branchId: '', branchName: '' });

  const [noticeType, setNoticeType] = useState<DirectorateNotice['noticeType']>('Show-Cause Notice');
  const [noticeSubject, setNoticeSubject] = useState('');
  const [noticeAllegation, setNoticeAllegation] = useState('');
  const [noticeDirectives, setNoticeDirectives] = useState('');
  const [noticeComplianceDays, setNoticeComplianceDays] = useState<number>(7);
  const [freezeHeads, setFreezeHeads] = useState<string>('');
  const [isServingNotice, setIsServingNotice] = useState(false);

  // Helper branch maps
  const branchAccounts = useMemo(() => {
    const sourceUsers = allUsers?.length ? allUsers : safeNonAdminUsers;
    return (sourceUsers || []).filter((u: any) =>
      ['branch', 'branch_manager', 'branch_head', 'branch_admin'].includes(
        String(u.role || u.systemRole || '').trim().toLowerCase().replace(/[\s-]+/g, '_')
      )
    );
  }, [allUsers, safeNonAdminUsers]);

  // Branch Master is authoritative; merge it with legacy branch login profiles.
  // This keeps branches visible even before they create financial transactions.
  const allBranchesList = useMemo(() => {
    const list: Array<{ id: string; name: string; code: string; email?: string; aliases?: string[] }> = [];
    const addBranch = (record: any, preferredId?: string) => {
      const identifiers = [preferredId, record?.uid, record?.id, record?.branchId, record?.branchUid, record?.email, record?.contactEmail]
        .filter((value) => typeof value === 'string' && value.trim())
        .map((value) => value.trim());
      if (!identifiers.length) return;
      const existing = list.find((item) => identifiers.includes(item.id) || identifiers.some((id) => item.aliases?.includes(id)));
      if (existing) {
        existing.aliases = Array.from(new Set([...(existing.aliases || []), ...identifiers]));
        existing.name = record?.branchName || record?.name || record?.displayName || existing.name;
        existing.code = record?.branchCode || record?.code || existing.code;
        existing.email = record?.email || record?.contactEmail || existing.email;
        if (preferredId) existing.id = preferredId;
        return;
      }
      list.push({
        id: preferredId || record.uid || record.id || record.branchId || record.email,
        name: record.branchName || record.name || record.displayName || record.email || record.contactEmail || identifiers[0],
        code: record.branchCode || record.code || 'SGPC-SCH',
        email: record.email || record.contactEmail || identifiers.find((value) => value.includes('@')) || '',
        aliases: identifiers,
      });
    };
    branches.forEach((branch: any) => addBranch(branch));
    branchAccounts.forEach((account: any) => addBranch(account, account.uid || account.id));
    return list;
  }, [branchAccounts, branches]);

  const getBranchLabel = (id?: string) => {
    if (!id || id === 'all') return 'Consolidated (All Branches)';
    const found = allBranchesList.find((b) => b.id === id);
    return found ? found.name : id;
  };

  // Branch-wise Analytics Matrix
  const branchMatrixData = useMemo(() => {
    return allBranchesList.map((branch) => {
      const branchIdentifiers = new Set([branch.id, ...(branch.aliases || [])].filter(Boolean).map((value: string) => value.trim().toLowerCase()));
      const belongsToBranch = (record: any) =>
        [record?.branchId, record?.branchUid, record?.branchCode, record?.userId]
          .filter(Boolean)
          .some((value: string) => branchIdentifiers.has(String(value).trim().toLowerCase()));
      const bStudents = (students || []).filter((s: any) => belongsToBranch(s));
      const bClasses = (classFees || []).filter((c: any) => belongsToBranch(c));
      const bTeachers = (employees || []).filter(
        (e: any) => belongsToBranch(e) && (e.facultyType === 'Teaching' || !e.facultyType)
      );

      // Financials use all known branch identifiers (UID, branch email and code).
      const bExpenses = (expenses || []).filter((e: any) => belongsToBranch(e));
      const bSalaries = (salaries || []).filter((s: any) => belongsToBranch(s));
      const bBudgets = (fiscalBudgets || []).filter((fb: any) => belongsToBranch(fb));
      const bReceipts = (studentReceipts || []).filter((sr: any) => belongsToBranch(sr));
      const bApprovals = (approvalRequests || []).filter((ar: any) => belongsToBranch(ar) && ar.status === 'Pending');

      const totalFeesCollected = bReceipts.reduce((sum, r: any) => sum + (Number(r.amount) || Number(r.paidAmount) || 0), 0);
      const totalOperatingExp =
        bExpenses.reduce((sum, e: any) => sum + (Number(e.amount) || 0), 0) +
        bSalaries.reduce((sum, s: any) => sum + (Number(s.netSalary) || Number((s as any).amount) || 0), 0);
      const totalBudgetAllocated = bBudgets.reduce((sum, b: any) => sum + (Number(b.allocatedAmount) || Number((b as any).amount) || 0), 0);
      const netBalance = totalFeesCollected - totalOperatingExp;

      const studentCount = bStudents.length;
      const teacherCount = bTeachers.length;
      const ratio = teacherCount > 0 ? Math.round(studentCount / teacherCount) : studentCount > 0 ? 'N/A' : '0:1';

      // Pending high-value approvals (>= ₹5,000)
      const highValueApprovals = bApprovals.filter((a) => Number(a.amount) >= 5000);
      const pendingApprovalValue = bApprovals.reduce((sum, a) => sum + (Number(a.amount) || 0), 0);

      // Active notices and queries
      const branchQueries = queriesList.filter((q) => q.branchId === branch.id && q.status === 'Pending Reply');
      const branchNotices = noticesList.filter((n) => n.branchId === branch.id && n.status === 'Active');

      return {
        id: branch.id,
        name: branch.name,
        code: branch.code,
        email: branch.email,
        studentCount,
        teacherCount,
        classesCount: bClasses.length,
        ratio,
        totalFeesCollected,
        totalOperatingExp,
        totalBudgetAllocated,
        netBalance,
        pendingApprovalsCount: bApprovals.length,
        pendingApprovalValue,
        highValueCount: highValueApprovals.length,
        activeQueriesCount: branchQueries.length,
        activeNoticesCount: branchNotices.length,
      };
    }).filter((item) => {
      if (!searchBranchQuery) return true;
      const q = searchBranchQuery.toLowerCase();
      return item.name.toLowerCase().includes(q) || item.code.toLowerCase().includes(q);
    });
  }, [allBranchesList, students, classFees, employees, expenses, salaries, fiscalBudgets, studentReceipts, approvalRequests, queriesList, noticesList, searchBranchQuery]);

  // Overall Directorate KPIs
  const overallKPIs = useMemo(() => {
    const totalStudents = students?.length || 0;
    const totalTeachers = (employees || []).filter((e: any) => e.facultyType === 'Teaching' || !e.facultyType).length;
    const totalRevenue = (studentReceipts || []).reduce((sum, r: any) => sum + (Number(r.amount) || Number(r.paidAmount) || 0), 0);
    const totalExpenses =
      (expenses || []).reduce((sum, e: any) => sum + (Number(e.amount) || 0), 0) +
      (salaries || []).reduce((sum, s: any) => sum + (Number(s.netSalary) || Number(s.amount) || 0), 0);
    const pendingSanctionValue = (approvalRequests || [])
      .filter((r) => r.status === 'Pending')
      .reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
    const pendingSanctionsCount = (approvalRequests || []).filter((r) => r.status === 'Pending').length;
    const activeNoticesCount = noticesList.filter((n) => n.status === 'Active').length;
    const pendingQueriesCount = queriesList.filter((q) => q.status === 'Pending Reply').length;

    return {
      totalStudents,
      totalTeachers,
      ratio: totalTeachers > 0 ? `${Math.round(totalStudents / totalTeachers)}:1` : '0:1',
      totalRevenue,
      totalExpenses,
      netSurplus: totalRevenue - totalExpenses,
      pendingSanctionValue,
      pendingSanctionsCount,
      activeNoticesCount,
      pendingQueriesCount,
    };
  }, [students, employees, studentReceipts, expenses, salaries, approvalRequests, noticesList, queriesList]);

  // Handle Raise Query Submit
  const handleExecuteRaiseQuery = async () => {
    if (!queryObservation.trim() || !raiseQueryModal.branchId) {
      toast({
        title: 'Validation Incomplete',
        description: 'Please describe the observation or discrepancy before raising the audit query.',
        variant: 'destructive',
      });
      return;
    }

    setIsSubmittingQuery(true);
    try {
      const deadline = new Date();
      let daysRemaining = queryDeadlineDays;
      while (daysRemaining > 0) {
        deadline.setDate(deadline.getDate() + 1);
        if (queryDeadlineDays !== 3 || (deadline.getDay() !== 0 && deadline.getDay() !== 6)) {
          daysRemaining -= 1;
        }
      }

      await submitDirectorateQuery(db, {
        branchId: raiseQueryModal.branchId,
        branchName: raiseQueryModal.branchName,
        category: queryCategory,
        observation: queryObservation,
        sourceRecordId: raiseQueryModal.sourceId,
        sourceRecordTitle: raiseQueryModal.sourceTitle,
        sourceAmount: raiseQueryModal.sourceAmount,
        deadlineDate: deadline.toISOString().split('T')[0],
        priority: queryPriority,
        issuedByUid: currentUser?.uid || 'EXECUTIVE_OFFICER',
        issuedByName: currentUserProfile?.displayName || currentUser?.email || 'Executive Directorate',
        issuedByRole: portalRole,
      });

      toast({
        title: 'Directorate Query Dispatched',
        description: `Official query served to ${raiseQueryModal.branchName}. Response deadline set to ${queryDeadlineDays} days.`,
      });

      setRaiseQueryModal({ open: false, branchId: '', branchName: '' });
      setQueryObservation('');
      setActiveDeckTab('queries');
    } catch (err: unknown) {
      toast({
        title: 'Query Dispatch Failed',
        description: (err instanceof Error ? err.message : String(err)) || 'Could not record inquiry.',
        variant: 'destructive',
      });
    } finally {
      setIsSubmittingQuery(false);
    }
  };

  // Handle Serve Notice Submit
  const handleExecuteServeNotice = async () => {
    if (!noticeSubject.trim() || !noticeAllegation.trim() || !serveNoticeModal.branchId) {
      toast({
        title: 'Mandatory Fields Missing',
        description: 'Notice subject and observation details are strictly required to issue a Directorate Directive.',
        variant: 'destructive',
      });
      return;
    }

    setIsServingNotice(true);
    try {
      const deadline = new Date();
      deadline.setDate(deadline.getDate() + noticeComplianceDays);

      const freezeArray = freezeHeads
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const notice = await serveDirectorateNotice(db, {
        branchId: serveNoticeModal.branchId,
        branchName: serveNoticeModal.branchName,
        noticeType,
        subject: noticeSubject,
        allegationDetails: noticeAllegation,
        prescribedDirectives: noticeDirectives || 'Immediately submit certified original vouchers and written explanation to the Directorate.',
        complianceDeadlineDays: noticeComplianceDays,
        complianceDeadlineDate: deadline.toISOString().split('T')[0],
        issuedByUid: currentUser?.uid || 'DIRECTORATE_SECRETARY',
        issuedByName: currentUserProfile?.displayName || currentUser?.email || 'Directorate Secretariat',
        issuedByRole: portalRole,
        freezeAccountHeads: freezeArray.length > 0 ? freezeArray : undefined,
      });

      toast({
        title: 'Official Directorate Notice Served',
        description: `Dispatched as ${notice.noticeRefNo} to ${serveNoticeModal.branchName}. Recorded in DAK Outward registry.`,
      });

      // Auto-generate and offer PDF
      try {
        const doc = generateDirectorateNoticePdf(notice);
        doc.save(`${notice.noticeRefNo.replace(/[\/\\]/g, '_')}.pdf`);
      } catch (pdfErr) {
        console.warn('Auto-save PDF skipped:', pdfErr);
      }

      setServeNoticeModal({ open: false, branchId: '', branchName: '' });
      setNoticeSubject('');
      setNoticeAllegation('');
      setNoticeDirectives('');
      setFreezeHeads('');
      setActiveDeckTab('notices');
    } catch (err: unknown) {
      toast({
        title: 'Failed to Serve Notice',
        description: (err instanceof Error ? err.message : String(err)) || 'Could not dispatch notice.',
        variant: 'destructive',
      });
    } finally {
      setIsServingNotice(false);
    }
  };

  // Sub-title based on portal role
  const portalHeading = portalRole === 'assistant_director'
    ? 'Assistant Director Command Desk'
    : portalRole === 'head_office'
    ? 'Head Office Secretariat Command Desk'
    : 'Secretary Education Executive Command Desk';

  const portalHeadingPunjabi = portalRole === 'assistant_director'
    ? 'ਸਹਾਇਕ ਡਾਇਰੈਕਟਰ ਕਮਾਂਡ ਡੈੱਕ'
    : portalRole === 'head_office'
    ? 'ਮੁੱਖ ਦਫ਼ਤਰ ਸਕੱਤਰੇਤ ਕਮਾਂਡ ਡੈੱਕ'
    : 'ਸਕੱਤਰ ਵਿੱਦਿਆ ਐਗਜ਼ੀਕਿਊਟਿਵ ਕਮਾਂਡ ਡੈੱਕ';

  return (
    <div className="space-y-6">
      {/* EXECUTIVE HERO BANNER */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900 text-white p-6 md:p-8 shadow-2xl border border-white/10">
        <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-6">
          <div className="flex flex-col sm:flex-row sm:items-center gap-5">
            <div className="relative shrink-0">
              <div className="h-20 w-20 md:h-24 md:w-24 rounded-2xl overflow-hidden border-2 border-indigo-400/40 shadow-xl bg-slate-900/60 ring-2 ring-emerald-400/30">
                <Image
                  src="/secretary-education.jpg"
                  alt="Secretary Education, SGPC"
                  width={96}
                  height={96}
                  className="w-full h-full object-cover object-top hover:scale-105 transition-transform duration-300"
                  priority
                />
              </div>
              <span className="absolute -bottom-1.5 -right-1.5 h-6 w-6 rounded-full bg-emerald-500 text-slate-950 flex items-center justify-center shadow-md ring-2 ring-slate-900 font-bold" title="Directorate of Education, SGPC">
                <ShieldCheck className="h-3.5 w-3.5" />
              </span>
            </div>
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/20 border border-indigo-400/30 text-indigo-300 text-xs font-black uppercase tracking-widest">
                <ShieldCheck className="h-4 w-4 text-emerald-400" />
                {isPunjabi ? 'ਸ਼੍ਰੋਮਣੀ ਗੁਰਦੁਆਰਾ ਪ੍ਰਬੰਧਕ ਕਮੇਟੀ • ਡਾਇਰੈਕਟੋਰੇਟ ਆਫ਼ ਐਜੂਕੇਸ਼ਨ' : 'SGPC Directorate of Education • Executive Council'}
              </div>
              <h1 className="text-2xl md:text-4xl font-black tracking-tight text-white">
                {isPunjabi ? portalHeadingPunjabi : portalHeading}
              </h1>
              <p className="text-xs md:text-sm text-slate-300 max-w-3xl leading-relaxed">
                {isPunjabi
                  ? 'ਸਾਰੀਆਂ ਸ਼ਾਖਾਵਾਂ ਦੇ ਵਿੱਤੀ ਅਤੇ ਅਕਾਦਮਿਕ ਡਾਟੇ ਦੀ ਇੱਕ ਨਜ਼ਰ \'ਚ ਪੜਤਾਲ, ਆਡਿਟ ਇਤਰਾਜ਼ ਦਰਜ ਕਰਨਾ, ਕਾਰਨ ਦੱਸੋ ਨੋਟਿਸ ਅਤੇ ਅਦਾਇਗੀ ਰੋਕ ਹੁਕਮ ਤਾਮੀਲ ਕਰਨ ਦਾ ਅਧਿਕਾਰਤ ਕੇਂਦਰ।'
                  : 'Central executive intelligence deck to inspect institutional finances and academic vitality at a glance, raise binding clarification queries, and serve legal show-cause notices or disbursement freeze directives across all branches.'}
              </p>
            </div>
          </div>

          {/* Quick Action Button Pill */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              onClick={() => {
                setServeNoticeModal({
                  open: true,
                  branchId: allBranchesList[0]?.id || '',
                  branchName: allBranchesList[0]?.name || 'Target Branch',
                });
              }}
              className="bg-rose-600 hover:bg-rose-700 text-white font-black text-xs rounded-xl h-10 px-4 shadow-lg gap-2"
            >
              <Send className="h-4 w-4" />
              {isPunjabi ? 'ਦਫ਼ਤਰੀ ਨੋਟਿਸ ਤਾਮੀਲ ਕਰੋ' : 'Serve Directorate Notice'}
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                setRaiseQueryModal({
                  open: true,
                  branchId: allBranchesList[0]?.id || '',
                  branchName: allBranchesList[0]?.name || 'Target Branch',
                });
              }}
              className="bg-white/10 hover:bg-white/20 border-white/20 text-white font-bold text-xs rounded-xl h-10 px-4 gap-2"
            >
              <AlertTriangle className="h-4 w-4 text-amber-300" />
              {isPunjabi ? 'ਆਡਿਟ ਸਵਾਲ ਪੁੱਛੋ' : 'Raise Clarification Query'}
            </Button>
          </div>
        </div>

        {/* 6 EXECUTIVE COMMAND AT-A-GLANCE KPI CARDS */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 md:gap-4 mt-6 pt-6 border-t border-white/10">
          <div className="bg-white/5 backdrop-blur-sm p-3.5 rounded-2xl border border-white/5">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Total Revenue (ਆਮਦਨ)</span>
            <p className="text-lg md:text-xl font-black text-emerald-400 mt-1 truncate">
              {currencyFormatter.format(overallKPIs.totalRevenue)}
            </p>
            <span className="text-[10px] text-slate-400">Fees & Collections</span>
          </div>

          <div className="bg-white/5 backdrop-blur-sm p-3.5 rounded-2xl border border-white/5">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Total Expenditure (ਖਰਚ)</span>
            <p className="text-lg md:text-xl font-black text-rose-400 mt-1 truncate">
              {currencyFormatter.format(overallKPIs.totalExpenses)}
            </p>
            <span className="text-[10px] text-slate-400">Salaries & Operating</span>
          </div>

          <div className="bg-white/5 backdrop-blur-sm p-3.5 rounded-2xl border border-white/5">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Net Surplus / Deficit</span>
            <p className={`text-lg md:text-xl font-black mt-1 truncate ${overallKPIs.netSurplus >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
              {currencyFormatter.format(overallKPIs.netSurplus)}
            </p>
            <span className="text-[10px] text-slate-400">Operating Balance</span>
          </div>

          <div className="bg-white/5 backdrop-blur-sm p-3.5 rounded-2xl border border-white/5">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Student Strength</span>
            <p className="text-lg md:text-xl font-black text-sky-400 mt-1">
              {overallKPIs.totalStudents} <span className="text-xs text-slate-400 font-normal">({overallKPIs.ratio})</span>
            </p>
            <span className="text-[10px] text-slate-400">{overallKPIs.totalTeachers} Teaching Staff</span>
          </div>

          <div className="bg-white/5 backdrop-blur-sm p-3.5 rounded-2xl border border-white/5">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Pending Sanctions</span>
            <p className="text-lg md:text-xl font-black text-amber-300 mt-1 truncate">
              {currencyFormatter.format(overallKPIs.pendingSanctionValue)}
            </p>
            <span className="text-[10px] text-slate-400">{overallKPIs.pendingSanctionsCount} Queue Items</span>
          </div>

          <div className="bg-white/5 backdrop-blur-sm p-3.5 rounded-2xl border border-white/5">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Enforcement Actions</span>
            <p className="text-lg md:text-xl font-black text-purple-300 mt-1">
              {overallKPIs.activeNoticesCount} <span className="text-xs text-slate-400">Notices</span> / {overallKPIs.pendingQueriesCount} <span className="text-xs text-slate-400">Q</span>
            </p>
            <span className="text-[10px] text-slate-400">Active Compliance</span>
          </div>
        </div>
      </div>

      {/* WORKSPACE NAVIGATION TABS */}
      <Tabs value={activeDeckTab} onValueChange={(v: any) => setActiveDeckTab(v)} className="space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white/70 dark:bg-slate-900/70 backdrop-blur-md p-2 rounded-2xl border shadow-sm">
          <TabsList className="bg-slate-100 dark:bg-slate-800 p-1 rounded-xl h-auto flex flex-wrap gap-1">
            <TabsTrigger value="matrix" className="gap-2 text-xs font-bold rounded-lg py-2">
              <Scale className="h-4 w-4 text-indigo-600" />
              {isPunjabi ? 'ਸਾਰੀਆਂ ਸ਼ਾਖਾਵਾਂ ਦੀ ਪੜਤਾਲ ਮੈਟ੍ਰਿਕਸ' : 'Branch Vitality Matrix'}
            </TabsTrigger>
            <TabsTrigger value="queries" className="gap-2 text-xs font-bold rounded-lg py-2">
              <AlertTriangle className="h-4 w-4 text-amber-500" />
              {taskMode ? 'Branch Tasks & Deadlines' : isPunjabi ? 'ਡਾਇਰੈਕਟੋਰੇਟ ਆਡਿਟ ਸਵਾਲ' : 'Inquiries & Queries'} ({queriesList.filter((q) => q.status === 'Pending Reply').length})
            </TabsTrigger>
            <TabsTrigger value="notices" className="gap-2 text-xs font-bold rounded-lg py-2">
              <Send className="h-4 w-4 text-rose-500" />
              {isPunjabi ? 'ਦਫ਼ਤਰੀ ਨੋਟਿਸ ਤੇ ਹੁਕਮਨਾਮੇ' : 'Served Notices & Orders'} ({noticesList.length})
            </TabsTrigger>
          </TabsList>

          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="h-3.5 w-3.5 absolute left-3 top-3 text-muted-foreground" />
              <Input
                placeholder={isPunjabi ? 'ਸ਼ਾਖਾ ਜਾਂ ਕੋਡ ਖੋਜੋ...' : 'Search branch or code...'}
                value={searchBranchQuery}
                onChange={(e) => setSearchBranchQuery(e.target.value)}
                className="h-9 pl-9 text-xs w-[180px] sm:w-[220px] rounded-xl"
              />
            </div>
          </div>
        </div>

        {/* ========================================================================= */}
        {/* VIEW 1: SCHOOL-WISE FINANCIAL & ACADEMIC VITALITY MATRIX */}
        {/* ========================================================================= */}
        <TabsContent value="matrix" className="space-y-4">
          <Card className="rounded-2xl border shadow-sm">
            <CardHeader className="pb-3 border-b">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-base font-black uppercase tracking-tight flex items-center gap-2">
                    <Building2 className="h-5 w-5 text-indigo-700" />
                    {isPunjabi ? 'ਸੰਸਥਾਗਤ ਵਿੱਤੀ ਅਤੇ ਅਕਾਦਮਿਕ ਮੁਲਾਂਕਣ ਮੈਟ੍ਰਿਕਸ' : 'Institutional Financial & Academic Evaluation Matrix'}
                  </CardTitle>
                  <CardDescription className="text-xs">
                    {isPunjabi
                      ? 'ਸਾਰੀਆਂ ਸ਼੍ਰੋਮਣੀ ਕਮੇਟੀ ਸੰਸਥਾਵਾਂ ਦਾ ਵਿੱਤੀ ਸੰਤੁਲਨ, ਵਿਦਿਆਰਥੀ-ਅਧਿਆਪਕ ਅਨੁਪਾਤ, ਬਜਟ ਖਰਚ ਅਤੇ ਪੈਂਡਿੰਗ ਮਨਜ਼ੂਰੀਆਂ ਦੀ ਤੁਲਨਾਤਮਕ ਰਿਪੋਰਟ।'
                      : 'Comprehensive comparative inspection of student rolls, faculty load, fee collections, operational burn, and pending Directorate sanctions for all SGPC branches.'}
                  </CardDescription>
                </div>
                <Badge variant="outline" className="font-bold text-xs bg-indigo-50 text-indigo-800 border-indigo-200">
                  {branchMatrixData.length} {isPunjabi ? 'ਸੰਸਥਾਵਾਂ ਸ਼ਾਮਲ' : 'Institutions Listed'}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader className="bg-slate-50 dark:bg-slate-800/50">
                    <TableRow>
                      <TableHead className="text-xs font-bold">Institution / Branch</TableHead>
                      <TableHead className="text-xs font-bold text-center">Students / Faculty</TableHead>
                      <TableHead className="text-xs font-bold text-right">Fee Collections</TableHead>
                      <TableHead className="text-xs font-bold text-right">Operating Burn</TableHead>
                      <TableHead className="text-xs font-bold text-right">Net Operating</TableHead>
                      <TableHead className="text-xs font-bold text-center">Sanctions Queue</TableHead>
                      <TableHead className="text-xs font-bold text-center">Compliance Status</TableHead>
                      <TableHead className="text-xs font-bold text-right">Directorate Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {branchMatrixData.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={8} className="text-center py-8 text-sm text-muted-foreground font-medium">
                          No matching branch records found.
                        </TableCell>
                      </TableRow>
                    ) : (
                      branchMatrixData.map((branch) => (
                        <TableRow key={branch.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                          <TableCell className="font-bold text-xs">
                            <div className="flex flex-col">
                              <span className="text-slate-900 dark:text-slate-100">{branch.name}</span>
                              <span className="text-[10px] text-muted-foreground font-mono">{branch.code}</span>
                            </div>
                          </TableCell>

                          <TableCell className="text-center text-xs">
                            <div className="flex flex-col items-center">
                              <span className="font-black text-slate-800 dark:text-slate-200">
                                {branch.studentCount} Students
                              </span>
                              <span className="text-[10px] text-muted-foreground">
                                {branch.teacherCount} Teachers ({branch.ratio})
                              </span>
                            </div>
                          </TableCell>

                          <TableCell className="text-right text-xs font-black text-emerald-700 dark:text-emerald-400">
                            {currencyFormatter.format(branch.totalFeesCollected)}
                          </TableCell>

                          <TableCell className="text-right text-xs font-black text-rose-700 dark:text-rose-400">
                            {currencyFormatter.format(branch.totalOperatingExp)}
                          </TableCell>

                          <TableCell className="text-right text-xs font-black">
                            <span className={branch.netBalance >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'}>
                              {currencyFormatter.format(branch.netBalance)}
                            </span>
                          </TableCell>

                          <TableCell className="text-center text-xs">
                            {branch.pendingApprovalsCount > 0 ? (
                              <Badge variant="outline" className="bg-amber-50 text-amber-800 border-amber-300 font-bold text-[10px]">
                                {branch.pendingApprovalsCount} ({currencyFormatter.format(branch.pendingApprovalValue)})
                              </Badge>
                            ) : (
                              <span className="text-[10px] text-muted-foreground">Clear</span>
                            )}
                          </TableCell>

                          <TableCell className="text-center text-xs">
                            {branch.activeNoticesCount > 0 ? (
                              <Badge className="bg-rose-600 text-white font-black text-[10px]">
                                {branch.activeNoticesCount} Notice Active
                              </Badge>
                            ) : branch.activeQueriesCount > 0 ? (
                              <Badge className="bg-amber-500 text-white font-black text-[10px]">
                                {branch.activeQueriesCount} Query Pending
                              </Badge>
                            ) : (
                              <Badge variant="outline" className="border-emerald-300 text-emerald-700 font-bold text-[10px]">
                                Compliant
                              </Badge>
                            )}
                          </TableCell>

                          <TableCell className="text-right text-xs">
                            <div className="flex items-center justify-end gap-1.5">
                              {/* Action 1: Deep Inspect */}
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => {
                                  setInspectBranchModal({
                                    open: true,
                                    branchId: branch.id,
                                    branchName: branch.name,
                                  });
                                }}
                                title="Inspect Branch Financials & Academic Records"
                                className="h-8 px-2 text-xs font-bold text-indigo-700 hover:bg-indigo-50"
                              >
                                <Eye className="h-3.5 w-3.5 mr-1" />
                                {isPunjabi ? 'ਜਾਂਚ' : 'Inspect'}
                              </Button>

                              {/* Action 2: Question Branch */}
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  setRaiseQueryModal({
                                    open: true,
                                    branchId: branch.id,
                                    branchName: branch.name,
                                  });
                                }}
                                title="Raise binding audit inquiry / clarification"
                                className="h-8 px-2 text-xs font-bold text-amber-800 border-amber-200 hover:bg-amber-50"
                              >
                                <AlertTriangle className="h-3.5 w-3.5 mr-1" />
                                {isPunjabi ? 'ਸਵਾਲ' : 'Query'}
                              </Button>

                              {/* Action 3: Serve Notice */}
                              <Button
                                size="sm"
                                onClick={() => {
                                  setServeNoticeModal({
                                    open: true,
                                    branchId: branch.id,
                                    branchName: branch.name,
                                  });
                                }}
                                title="Serve Show-Cause Notice or Disbursement Freeze"
                                className="h-8 px-2.5 text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white"
                              >
                                <Send className="h-3.5 w-3.5 mr-1" />
                                {isPunjabi ? 'ਨੋਟਿਸ' : 'Notice'}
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
        </TabsContent>

        {/* ========================================================================= */}
        {/* VIEW 2: ACTIVE INQUIRIES & CLARIFICATION QUERIES */}
        {/* ========================================================================= */}
        <TabsContent value="queries" className="space-y-4">
          <Card className="rounded-2xl border shadow-sm">
            <CardHeader className="pb-3 border-b">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-base font-black uppercase tracking-tight flex items-center gap-2">
                    <AlertTriangle className="h-5 w-5 text-amber-600" />
                    {taskMode ? 'Branch Task Assignment & Deadline Tracker' : isPunjabi ? 'ਡਾਇਰੈਕਟੋਰੇਟ ਆਡਿਟ ਇਤਰਾਜ਼ ਅਤੇ ਸਵਾਲ ਰਜਿਸਟਰ' : 'Directorate Audit Inquiries & Clarifications Ledger'}
                  </CardTitle>
                  <CardDescription className="text-xs">
                    {isPunjabi
                      ? 'ਸ਼ਾਖਾਵਾਂ ਤੋਂ ਮੰਗੇ ਗਏ ਵਿੱਤੀ ਤੇ ਅਕਾਦਮਿਕ ਸਪੱਸ਼ਟੀਕਰਨ, ਸਮਾਂ-ਸੀਮਾ ਅਤੇ ਜਵਾਬਾਂ ਦਾ ਲਾਈਵ ਟਰੈਕਰ।'
                      : taskMode
                        ? 'Assign an official action to any school branch, set a due date, and monitor the branch response in real time.'
                        : 'Formal audit questions and discrepancy inquiries issued by the Directorate with mandatory compliance deadlines.'}
                  </CardDescription>
                </div>
                <Button
                  size="sm"
                  onClick={() => {
                    setRaiseQueryModal({
                      open: true,
                      branchId: allBranchesList[0]?.id || '',
                      branchName: allBranchesList[0]?.name || 'Target Branch',
                    });
                  }}
                  className="bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-xl h-8 gap-1.5"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {taskMode ? 'Create Branch Task' : isPunjabi ? 'ਨਵਾਂ ਸਵਾਲ ਦਰਜ ਕਰੋ' : 'Raise New Query'}
                </Button>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader className="bg-slate-50 dark:bg-slate-800/50">
                    <TableRow>
                      <TableHead className="text-xs font-bold">Query Ref No</TableHead>
                      <TableHead className="text-xs font-bold">Target Branch</TableHead>
                      <TableHead className="text-xs font-bold">Category</TableHead>
                      <TableHead className="text-xs font-bold">Observation & Question</TableHead>
                      <TableHead className="text-xs font-bold text-center">Deadline</TableHead>
                      <TableHead className="text-xs font-bold text-center">Status</TableHead>
                      <TableHead className="text-xs font-bold text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {queriesList.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={7} className="text-center py-8 text-xs text-muted-foreground font-medium">
                          No active audit inquiries recorded. All branch submissions are currently clear.
                        </TableCell>
                      </TableRow>
                    ) : (
                      queriesList.map((q) => (
                        <TableRow key={q.id} className="hover:bg-slate-50">
                          <TableCell className="font-mono text-xs font-bold text-slate-900">
                            {q.referenceNo}
                            <span className="block text-[10px] text-muted-foreground font-sans">
                              {new Date(q.issuedAt).toLocaleDateString('en-GB')}
                            </span>
                          </TableCell>
                          <TableCell className="text-xs font-bold text-slate-800">
                            {q.branchName}
                          </TableCell>
                          <TableCell className="text-xs">
                            <Badge variant="outline" className="font-bold text-[10px] border-amber-300 bg-amber-50 text-amber-800">
                              {q.category}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-xs text-slate-700 max-w-sm">
                            <p className="line-clamp-2">{q.observation}</p>
                            {q.sourceRecordTitle && (
                              <span className="text-[10px] text-muted-foreground">
                                Linked Record: {q.sourceRecordTitle} {q.sourceAmount ? `(${currencyFormatter.format(q.sourceAmount)})` : ''}
                              </span>
                            )}
                          </TableCell>
                          <TableCell className="text-center text-xs font-bold">
                            <span className={new Date(q.deadlineDate) < new Date() ? 'text-rose-600 font-black' : 'text-slate-700'}>
                              {q.deadlineDate}
                            </span>
                          </TableCell>
                          <TableCell className="text-center text-xs">
                            <Badge
                              className={`text-[10px] font-black ${
                                q.status === 'Closed'
                                  ? 'bg-emerald-600 text-white'
                                  : q.status === 'Branch Replied'
                                  ? 'bg-sky-600 text-white'
                                  : 'bg-amber-500 text-white'
                              }`}
                            >
                              {q.status}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right text-xs">
                            <div className="flex items-center justify-end gap-1">
                              {q.status !== 'Closed' && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={async () => {
                                    try {
                                      await updateDoc(doc(db, 'directorate_queries', q.id), {
                                        status: 'Closed',
                                        resolvedAt: new Date().toISOString(),
                                        executiveActionRemarks: 'Satisfied and closed by Directorate review.',
                                      });
                                      toast({ title: 'Query Closed', description: `Inquiry ${q.referenceNo} marked as satisfied.` });
                                    } catch (err: unknown) {
                                      toast({ title: 'Failed to close', description: (err instanceof Error ? err.message : String(err)), variant: 'destructive' });
                                    }
                                  }}
                                  className="h-7 px-2 text-[10px] font-bold text-emerald-700 border-emerald-300 hover:bg-emerald-50"
                                >
                                  Close
                                </Button>
                              )}
                              <Button
                                size="sm"
                                onClick={() => {
                                  setServeNoticeModal({
                                    open: true,
                                    branchId: q.branchId,
                                    branchName: q.branchName,
                                  });
                                  setNoticeSubject(`Show Cause on Unresolved Audit Inquiry ${q.referenceNo}`);
                                  setNoticeAllegation(`The branch has failed to satisfactorily resolve the audit inquiry regarding: ${q.observation}`);
                                }}
                                className="h-7 px-2 text-[10px] font-bold bg-rose-600 hover:bg-rose-700 text-white"
                              >
                                Escalated Notice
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
        </TabsContent>

        {/* ========================================================================= */}
        {/* VIEW 3: SERVED NOTICES & EXECUTIVE DIRECTIVES */}
        {/* ========================================================================= */}
        <TabsContent value="notices" className="space-y-4">
          <Card className="rounded-2xl border shadow-sm">
            <CardHeader className="pb-3 border-b">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-base font-black uppercase tracking-tight flex items-center gap-2">
                    <Send className="h-5 w-5 text-rose-600" />
                    {isPunjabi ? 'ਤਾਮੀਲ ਕੀਤੇ ਗਏ ਦਫ਼ਤਰੀ ਨੋਟਿਸ ਅਤੇ ਹੁਕਮਨਾਮੇ' : 'Served Directorate Notices & Enforcement Orders'}
                  </CardTitle>
                  <CardDescription className="text-xs">
                    {isPunjabi
                      ? 'ਸ਼੍ਰੋਮਣੀ ਕਮੇਟੀ ਡਾਇਰੈਕਟੋਰੇਟ ਵੱਲੋਂ ਜਾਰੀ ਕਾਰਨ ਦੱਸੋ ਨੋਟਿਸ, ਅਦਾਇਗੀ ਰੋਕ ਆਦੇਸ਼ ਅਤੇ ਦਫ਼ਤਰੀ ਹੁਕਮਾਂ ਦਾ ਸਰਕਾਰੀ ਰਜਿਸਟਰ।'
                      : 'Legally documented Show-Cause Notices, Account Head Freezes, and Directorate Directives served under official DAK outward registry.'}
                  </CardDescription>
                </div>
                <Button
                  size="sm"
                  onClick={() => {
                    setServeNoticeModal({
                      open: true,
                      branchId: allBranchesList[0]?.id || '',
                      branchName: allBranchesList[0]?.name || 'Target Branch',
                    });
                  }}
                  className="bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded-xl h-8 gap-1.5"
                >
                  <Send className="h-3.5 w-3.5" />
                  {isPunjabi ? 'ਨਵਾਂ ਨੋਟਿਸ ਤਾਮੀਲ ਕਰੋ' : 'Serve New Notice'}
                </Button>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader className="bg-slate-50 dark:bg-slate-800/50">
                    <TableRow>
                      <TableHead className="text-xs font-bold">Dispatch Ref</TableHead>
                      <TableHead className="text-xs font-bold">Target Institution</TableHead>
                      <TableHead className="text-xs font-bold">Directive Type</TableHead>
                      <TableHead className="text-xs font-bold">Subject & Mandate</TableHead>
                      <TableHead className="text-xs font-bold text-center">Compliance Due</TableHead>
                      <TableHead className="text-xs font-bold text-center">Status</TableHead>
                      <TableHead className="text-xs font-bold text-right">PDF & Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {noticesList.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={7} className="text-center py-8 text-xs text-muted-foreground font-medium">
                          No official enforcement notices on record.
                        </TableCell>
                      </TableRow>
                    ) : (
                      noticesList.map((notice) => (
                        <TableRow key={notice.id} className="hover:bg-slate-50">
                          <TableCell className="font-mono text-xs font-bold text-slate-900">
                            {notice.noticeRefNo}
                            <span className="block text-[10px] text-muted-foreground font-sans">
                              {new Date(notice.issuedAt).toLocaleDateString('en-GB')}
                            </span>
                          </TableCell>
                          <TableCell className="text-xs font-bold text-slate-800">
                            {notice.branchName}
                          </TableCell>
                          <TableCell className="text-xs">
                            <Badge
                              className={`text-[10px] font-black ${
                                notice.noticeType.includes('Freeze')
                                  ? 'bg-rose-700 text-white'
                                  : notice.noticeType.includes('Show-Cause')
                                  ? 'bg-amber-600 text-white'
                                  : 'bg-indigo-600 text-white'
                              }`}
                            >
                              {notice.noticeType}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-xs text-slate-700 max-w-sm">
                            <p className="font-bold text-slate-900">{notice.subject}</p>
                            <p className="text-[11px] text-muted-foreground line-clamp-1">{notice.allegationDetails}</p>
                            {notice.freezeAccountHeads && (
                              <span className="inline-block mt-0.5 text-[10px] text-rose-700 font-bold bg-rose-50 px-1.5 py-0.2 rounded border border-rose-200">
                                Frozen Heads: {notice.freezeAccountHeads.join(', ')}
                              </span>
                            )}
                          </TableCell>
                          <TableCell className="text-center text-xs font-bold text-slate-800">
                            {notice.complianceDeadlineDate}
                            <span className="block text-[10px] text-muted-foreground">
                              ({notice.complianceDeadlineDays} Days)
                            </span>
                          </TableCell>
                          <TableCell className="text-center text-xs">
                            <Badge variant="outline" className="font-bold text-[10px] bg-slate-50 border-slate-300">
                              {notice.status}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right text-xs">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                const doc = generateDirectorateNoticePdf(notice);
                                doc.save(`${notice.noticeRefNo.replace(/[\/\\]/g, '_')}.pdf`);
                              }}
                              className="h-8 px-2.5 text-xs font-bold gap-1.5 text-indigo-700 border-indigo-200 hover:bg-indigo-50"
                            >
                              <Download className="h-3.5 w-3.5" />
                              Official PDF
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* ========================================================================= */}
      {/* DIALOG 1: RAISE CLARIFICATION / QUESTION DATA MODAL */}
      {/* ========================================================================= */}
      <Dialog open={raiseQueryModal.open} onOpenChange={(open) => !open && setRaiseQueryModal({ open: false, branchId: '', branchName: '' })}>
        <DialogContent className="max-w-lg rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-base font-black flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-amber-600" />
              {taskMode ? 'Create Branch Task & Set Deadline' : isPunjabi ? 'ਡਾਇਰੈਕਟੋਰੇਟ ਆਡਿਟ ਇਤਰਾਜ਼ / ਸਵਾਲ ਦਾਇਰ ਕਰੋ' : 'Raise Directorate Clarification & Inquiry'}
            </DialogTitle>
            <DialogDescription className="text-xs">
              {isPunjabi
                ? 'ਚੁਣੀ ਗਈ ਸ਼ਾਖਾ ਤੋਂ ਕਿਸੇ ਵੀ ਵਿੱਤੀ ਖਰਚੇ, ਤਨਖਾਹ, ਫੀਸ ਜਾਂ ਅਕਾਦਮਿਕ ਅੰਕੜੇ ਬਾਰੇ ਲਿਖਤੀ ਸਪੱਸ਼ਟੀਕਰਨ ਮੰਗੋ।'
                : taskMode
                  ? 'Issue a clear action for the selected branch. The system records the responsible branch, priority, and deadline.'
                  : 'Demand an official written explanation and source vouchers from the branch administration.'}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-1">
              <Label className="text-xs font-bold">Target Institution</Label>
              <Select
                value={raiseQueryModal.branchId}
                onValueChange={(val) => {
                  const b = allBranchesList.find((x) => x.id === val);
                  setRaiseQueryModal((prev) => ({
                    ...prev,
                    branchId: val,
                    branchName: b?.name || val,
                  }));
                }}
              >
                <SelectTrigger className="h-9 text-xs rounded-xl font-bold">
                  <SelectValue placeholder="Select Branch" />
                </SelectTrigger>
                <SelectContent>
                  {allBranchesList.map((b) => (
                    <SelectItem key={b.id} value={b.id} className="text-xs font-bold">
                      {b.name} ({b.code}){b.email ? ` · ${b.email}` : ''}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-bold">Inquiry Category</Label>
                <Select value={queryCategory} onValueChange={(val: any) => setQueryCategory(val)}>
                  <SelectTrigger className="h-9 text-xs rounded-xl font-bold">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Financial Discrepancy">Financial Discrepancy</SelectItem>
                    <SelectItem value="Audit Objection">Audit Objection</SelectItem>
                    <SelectItem value="Budget Variance">Budget Overrun</SelectItem>
                    <SelectItem value="Academic Standard">Academic / Ratio Concern</SelectItem>
                    <SelectItem value="Fee Leakage">Fee Default / Collection Gap</SelectItem>
                    <SelectItem value="Staff Attendance">Staff Leave / Attendance</SelectItem>
                    <SelectItem value="Unauthorized Procurement">Procurement &gt; ₹5,000 Ceiling</SelectItem>
                    <SelectItem value="Other">General Administration</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-bold">Compliance Deadline</Label>
                <Select value={String(queryDeadlineDays)} onValueChange={(v) => setQueryDeadlineDays(Number(v))}>
                  <SelectTrigger className="h-9 text-xs rounded-xl font-bold">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="2">48 Hours (Urgent)</SelectItem>
                    <SelectItem value="3">3 Working Days</SelectItem>
                    <SelectItem value="7">7 Days (Standard)</SelectItem>
                    <SelectItem value="15">15 Days (Detailed)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-bold">
                Observation & Questions (ਸਵਾਲ ਅਤੇ ਪੜਤਾਲ ਦੇ ਤੱਥ)
              </Label>
              <Textarea
                rows={4}
                value={queryObservation}
                onChange={(e) => setQueryObservation(e.target.value)}
                placeholder="State the exact voucher number, date, amount discrepancy or academic standard violation that requires clarification from the Principal..."
                className="text-xs rounded-xl"
              />
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setRaiseQueryModal({ open: false, branchId: '', branchName: '' })}
              className="text-xs rounded-xl"
            >
              Cancel
            </Button>
            <Button
              size="sm"
              onClick={handleExecuteRaiseQuery}
              disabled={isSubmittingQuery}
              className="bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-xl gap-2"
            >
              {isSubmittingQuery ? 'Dispatching...' : taskMode ? 'Assign Task to Branch' : 'Dispatch Official Query'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ========================================================================= */}
      {/* DIALOG 2: SERVE OFFICIAL DIRECTORATE NOTICE */}
      {/* ========================================================================= */}
      <Dialog open={serveNoticeModal.open} onOpenChange={(open) => !open && setServeNoticeModal({ open: false, branchId: '', branchName: '' })}>
        <DialogContent className="max-w-xl rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-base font-black flex items-center gap-2 text-rose-700">
              <Send className="h-5 w-5 text-rose-600" />
              {isPunjabi ? 'ਦਫ਼ਤਰੀ ਨੋਟਿਸ / ਹੁਕਮਨਾਮਾ ਤਾਮੀਲ ਕਰੋ' : 'Serve Binding Directorate Notice'}
            </DialogTitle>
            <DialogDescription className="text-xs">
              {isPunjabi
                ? 'ਕਾਰਨ ਦੱਸੋ ਨੋਟਿਸ, ਅਦਾਇਗੀ ਰੋਕ ਆਦੇਸ਼ ਜਾਂ ਦਫ਼ਤਰੀ ਹੁਕਮ ਜਾਰੀ ਕਰੋ। ਇਹ ਡਾਕ ਰਜਿਸਟਰ \'ਚ ਦਰਜ ਹੋਵੇਗਾ।'
                : 'Issues an official administrative directive under Directorate seal, mirrors into DAK Outward, and generates certified PDF.'}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2 max-h-[70vh] overflow-y-auto px-1">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-bold">Target Institution</Label>
                <Select
                  value={serveNoticeModal.branchId}
                  onValueChange={(val) => {
                    const b = allBranchesList.find((x) => x.id === val);
                    setServeNoticeModal((prev) => ({
                      ...prev,
                      branchId: val,
                      branchName: b?.name || val,
                    }));
                  }}
                >
                  <SelectTrigger className="h-9 text-xs rounded-xl font-bold">
                    <SelectValue placeholder="Select Branch" />
                  </SelectTrigger>
                  <SelectContent>
                    {allBranchesList.map((b) => (
                      <SelectItem key={b.id} value={b.id} className="text-xs font-bold">
                        {b.name} ({b.code})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-bold">Notice / Directive Type</Label>
                <Select value={noticeType} onValueChange={(val: any) => setNoticeType(val)}>
                  <SelectTrigger className="h-9 text-xs rounded-xl font-bold">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Show-Cause Notice">Show-Cause Notice (ਕਾਰਨ ਦੱਸੋ)</SelectItem>
                    <SelectItem value="Disbursement Freeze Directive">Disbursement Freeze (ਅਦਾਇਗੀ ਰੋਕ)</SelectItem>
                    <SelectItem value="Financial Audit Summons">Financial Audit Summons (ਪੇਸ਼ੀ ਹੁਕਮ)</SelectItem>
                    <SelectItem value="Academic Improvement Directive">Academic Improvement Directive</SelectItem>
                    <SelectItem value="Executive Directive / Circular">Executive Directive / Circular</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-bold">Notice Subject (ਵਿਸ਼ਾ)</Label>
              <Input
                value={noticeSubject}
                onChange={(e) => setNoticeSubject(e.target.value)}
                placeholder="e.g. Irregularity in Staff Advance Sanction without Directorate Approval"
                className="h-9 text-xs rounded-xl"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-bold">
                1. Discrepancy Findings & Observations (ਤੱਥ ਅਤੇ ਪੜਤਾਲ)
              </Label>
              <Textarea
                rows={3}
                value={noticeAllegation}
                onChange={(e) => setNoticeAllegation(e.target.value)}
                placeholder="Specify the exact voucher references, unverified bills exceeding ₹5,000 ceiling, or student-faculty violations noted during inspection..."
                className="text-xs rounded-xl"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-bold">
                2. Mandatory Action Directives (ਹੁਕਮ ਅਤੇ ਨਿਰਦੇਸ਼)
              </Label>
              <Textarea
                rows={3}
                value={noticeDirectives}
                onChange={(e) => setNoticeDirectives(e.target.value)}
                placeholder="Directives to be executed immediately by the Branch Principal and Accountant..."
                className="text-xs rounded-xl"
              />
            </div>

            {noticeType === 'Disbursement Freeze Directive' && (
              <div className="space-y-1 p-3 bg-rose-50 border border-rose-200 rounded-xl">
                <Label className="text-xs font-black text-rose-800 flex items-center gap-1.5">
                  <Lock className="h-3.5 w-3.5" />
                  Frozen Account Heads (Comma-separated)
                </Label>
                <Input
                  value={freezeHeads}
                  onChange={(e) => setFreezeHeads(e.target.value)}
                  placeholder="e.g. 501-Building Repairs, 509-Contingency, 401-Staff Advances"
                  className="h-8 text-xs bg-white rounded-lg"
                />
                <span className="text-[10px] text-rose-700">
                  Branch managers will be barred from posting payment vouchers against these specific heads until audit discharge.
                </span>
              </div>
            )}

            <div className="space-y-1">
              <Label className="text-xs font-bold">Compliance Period</Label>
              <Select value={String(noticeComplianceDays)} onValueChange={(v) => setNoticeComplianceDays(Number(v))}>
                <SelectTrigger className="h-9 text-xs rounded-xl font-bold">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="3">3 Days (Urgent Show-Cause)</SelectItem>
                  <SelectItem value="7">7 Days (Standard Notice)</SelectItem>
                  <SelectItem value="15">15 Days (Formal Audit Summons)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setServeNoticeModal({ open: false, branchId: '', branchName: '' })}
              className="text-xs rounded-xl"
            >
              Cancel
            </Button>
            <Button
              size="sm"
              onClick={handleExecuteServeNotice}
              disabled={isServingNotice}
              className="bg-rose-600 hover:bg-rose-700 text-white font-black text-xs rounded-xl gap-2 shadow-md"
            >
              {isServingNotice ? 'Issuing Notice...' : 'Serve Notice & Generate PDF'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
