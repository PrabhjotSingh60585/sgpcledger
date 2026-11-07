'use client';

import * as React from 'react';
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { 
    Download, 
    FileDown, 
    FileImage, 
    FileText, 
    BarChart, 
    CalendarDays, 
    CheckCircle, 
    ClipboardList, 
    BookCheck, 
    Hourglass, 
    Landmark, 
    Wallet, 
    PiggyBank, 
    Filter, 
    Brush, 
    Coins, 
    X, 
    Users,
    ClipboardCheck,
    TrendingUp,
    ShieldCheck,
    AlertTriangle,
    ArrowUpRight,
    Search,
    Send,
    Fingerprint,
    GraduationCap,
    Receipt,
    Warehouse,
    Building2,
    Sparkles,
    FileSpreadsheet,
    Scale,
} from "lucide-react";
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useData } from '@/context/data-context';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';

export type ReportCategory = 
    | 'Salary & Staff' 
    | 'Advances & Finance' 
    | 'Surveys & Governance' 
    | 'Academic & Revenue' 
    | 'Audit & Inventory';

interface Report {
    title: string;
    description: string;
    format: string;
    href: string;
    icon: any;
    category: ReportCategory;
    adminOnly?: boolean;
    badge?: string;
}

const allReports: Report[] = [
    // Salary & Staff
    { 
        title: "Monthly Attendance Bill", 
        description: "Live attendance report with an on-screen review, print-ready layout, and formatted PDF export.", 
        format: "PDF / LIVE REVIEW", 
        href: "/dashboard/reports/attendance-sheet", 
        icon: CalendarDays, 
        category: 'Salary & Staff',
        badge: "Live Preview"
    },
    { 
        title: "Biometric Punch & Machine Sync", 
        description: "Hardware time-clock sync logs, SQL/Webhook push records, unmapped punches resolver, and monthly punch matrix.", 
        format: "PDF / LIVE", 
        href: "/dashboard/attendance", 
        icon: Fingerprint, 
        category: 'Salary & Staff',
        badge: "Hardware Sync"
    },
    { 
        title: "Internal Audit Hub", 
        description: "Upload & synthesize 13 Annexure Internal Audit Report spreadsheets into official SGPC PDF & Excel audit registers.", 
        format: "PDF / EXCEL", 
        href: "/dashboard/reports/internal-audit-hub", 
        icon: ShieldCheck, 
        category: 'Salary & Staff',
        badge: "Internal Audit"
    },
    { 
        title: "Pending Salaries & Arrears Schedule", 
        description: "Official SGPC Pending Salary Proforma with direct branch data fetch, arrear multipliers, Excel/PDF exports, and auto-settlement.", 
        format: "PDF / EXCEL", 
        href: "/dashboard/reports/pending-salaries",
        icon: FileSpreadsheet, 
        category: 'Salary & Staff',
        badge: "Pending Proforma"
    },
    { 
        title: "Salary Audit & Matching", 
        description: "Audit trace comparing current cycle to previous month and base contract structures.", 
        format: "PDF / LIVE", 
        href: "/dashboard/reports/salary-audit", 
        icon: ShieldCheck, 
        category: 'Salary & Staff' 
    },
    { 
        title: "Consolidated Salary Bill", 
        description: "Live salary register with staff-group review, editable PDF layout settings, and formatted PDF preview/export.", 
        format: "PDF / LIVE REVIEW", 
        href: "/dashboard/reports/salary-bill", 
        icon: Brush, 
        category: 'Salary & Staff',
        badge: "Live Preview"
    },
    { 
        title: "Staff Dossier & Service Book", 
        description: "Institutional service book audits, verified academic DMC transcripts, appointment orders, and credential seals.", 
        format: "PDF / LIVE", 
        href: "/dashboard/staff-documents", 
        icon: GraduationCap, 
        category: 'Salary & Staff',
        badge: "Dossier Hub"
    },
    { 
        title: "Staff Increment Audit", 
        description: "Permanent registry of all base-rate adjustments, pay scales, grades, extra benefits, and career increments.", 
        format: "PDF / EXCEL", 
        href: "/dashboard/reports/increments", 
        icon: TrendingUp, 
        category: 'Salary & Staff' 
    },
    { 
        title: "Leave Audit Journal", 
        description: "Comprehensive breakdown of Casual (CL), Medical (ML) and LWP occurrences with quota balances.", 
        format: "PDF", 
        href: "/dashboard/reports/leave-data", 
        icon: ClipboardList, 
        category: 'Salary & Staff' 
    },
    { 
        title: "Bank Submission Sheet", 
        description: "Authorized summary formatted for electronic fund transfers (NEFT/RTGS).", 
        format: "PDF", 
        href: "/dashboard/reports/approved-salary", 
        icon: CheckCircle, 
        category: 'Salary & Staff' 
    },
    { 
        title: "Employee A/C Directory", 
        description: "Verified bank and IFSC details for staff registry and direct deposit verification.", 
        format: "PDF", 
        href: "/dashboard/reports/employee-accounts", 
        icon: Landmark, 
        category: 'Salary & Staff' 
    },
    { 
        title: "Institutional Staff List", 
        description: "Categorized employee roster with designations, contractual metadata, and status.", 
        format: "PDF", 
        href: "/dashboard/reports/employee-list", 
        icon: Users, 
        category: 'Salary & Staff' 
    },
    
    // Advances & Finance
    { 
        title: "Advance & Expense Summary", 
        description: "The definitive monthly reconciliation document balancing initial cash, advances, and expenses.", 
        format: "PDF / EXCEL", 
        href: "/dashboard/reports/monthly-summary", 
        icon: BookCheck, 
        category: 'Advances & Finance' 
    },
    { 
        title: "Accounts & Financial Statements", 
        description: "Official Trial Balance (ਕੱਚਾ ਚਿੱਠਾ), Profit & Loss / Income & Expenditure (ਆਮਦਨ-ਖ਼ਰਚ), Balance Sheet, and General Ledger statements.", 
        format: "PDF / EXCEL", 
        href: "/dashboard/accounts/reports", 
        icon: Scale, 
        category: 'Advances & Finance',
        badge: "Financial Statements"
    },
    { 
        title: "General Cash & Day Book Ledger", 
        description: "Chronological double-entry cash and bank voucher audit trail with running balances and sequential numbers.", 
        format: "PDF / EXCEL", 
        href: "/dashboard/accounts", 
        icon: Building2, 
        category: 'Advances & Finance',
        badge: "Double-Entry"
    },
    { 
        title: "Beneficiary Ledger", 
        description: "Chronological transaction history for individual parties, vendors, and beneficiaries.", 
        format: "PDF", 
        href: "/dashboard/reports/ledger", 
        icon: FileText, 
        category: 'Advances & Finance' 
    },
    { 
        title: "Outstanding Advances", 
        description: "Urgent list of unadjusted financial liabilities and overdue petty cash advances.", 
        format: "PDF", 
        href: "/dashboard/reports/outstanding-advances", 
        icon: AlertTriangle, 
        category: 'Advances & Finance' 
    },
    { 
        title: "Budget Line Summary", 
        description: "Head-wise allotment vs actual utilization overview for institutional audits.", 
        format: "PDF", 
        href: "/dashboard/reports/advance-summary", 
        icon: TrendingUp, 
        category: 'Advances & Finance' 
    },
    { 
        title: "Opening Balance Log", 
        description: "Verified start-of-period bank and ledger balances across branch accounts.", 
        format: "PDF", 
        href: "/dashboard/reports/opening-balances", 
        icon: Coins, 
        category: 'Advances & Finance' 
    },
    { 
        title: "Pending Liabilities", 
        description: "Verified expense claims awaiting final disbursement clearance.", 
        format: "PDF", 
        href: "/dashboard/reports/pending-payments", 
        icon: Hourglass, 
        category: 'Advances & Finance' 
    },

    // Surveys & Governance
    { 
        title: "Surveys & Branch Compliance", 
        description: "Google Forms-style questionnaire audit, branch response rates, and infrastructure inspection submissions.", 
        format: "PDF / LIVE", 
        href: "/dashboard/surveys", 
        icon: ClipboardList, 
        category: 'Surveys & Governance',
        badge: "Forms System"
    },
    { 
        title: "Communication & Outward Dispatch Register", 
        description: "Audit trail of Outward Dispatches, postal tracking numbers, original documents, and Head Office duty compliance reports.", 
        format: "PDF / LIVE", 
        href: "/dashboard/dispatch", 
        icon: Send, 
        category: 'Surveys & Governance',
        badge: "Outward Dispatch"
    },
    { 
        title: "User Clearances & 2FA Security", 
        description: "Institutional RBAC permissions matrix, branch clearance levels, Two-Factor Authentication compliance, and active sessions.", 
        format: "PDF / LIVE", 
        href: "/dashboard/user-management", 
        icon: ShieldCheck, 
        category: 'Surveys & Governance',
        badge: "2FA Security"
    },

    // Academic & Revenue
    { 
        title: "Fee Reports Suite & QR Audit Hub", 
        description: "Official 11-in-1 institutional fee audit portal covering SGPC 20-Column Comparative Budget Proforma (2025-26), 16-Column Annual Audit (2024-25), Class Summaries, Student Registers, Paid/Unpaid Defaulters, Head-wise Splits, Discounts, Cheques, Transport, and Multi-Year Arrears with live QR code validation, Excel & PDF exports.", 
        format: "PDF / EXCEL / QR", 
        href: "/dashboard/reports/class-fee-summary", 
        icon: Receipt, 
        category: 'Academic & Revenue',
        badge: "11-in-1 Suite"
    },
    { 
        title: "Grant Portfolio Matrix", 
        description: "Specialized tracking for institutional grant funds, sanctions, and utilization certificates.", 
        format: "PDF", 
        href: "/dashboard/reports/budget-summary", 
        icon: PiggyBank, 
        category: 'Academic & Revenue' 
    },

    // Audit & Inventory
    { 
        title: "Store & Stock Inventory Ledger", 
        description: "Inward/outward material ledger, deadstock classification, departmental consumption, and asset balance registers.", 
        format: "PDF / EXCEL", 
        href: "/dashboard/store", 
        icon: Warehouse, 
        category: 'Audit & Inventory',
        badge: "Stock Matrix"
    },
    { 
        title: "Evidence Archive", 
        description: "Full digital repository of all uploaded expense bills, vendor invoices, and supporting tax challans.", 
        format: "PDF", 
        href: "/dashboard/reports/bills", 
        icon: FileImage, 
        category: 'Audit & Inventory' 
    },
    { 
        title: "GST, TDS & Tax Compliance Register", 
        description: "Statutory purchase register, invoice GST breakdown (CGST/SGST/IGST), vendor TDS deduction register, and reconciliation reports.", 
        format: "PDF / EXCEL", 
        href: "/dashboard/reports/tax-compliance", 
        icon: Receipt, 
        category: 'Audit & Inventory',
        badge: "Tax / TDS"
    },
    { 
        title: "AI Variance & Forecast", 
        description: "Visual cost analytics, payroll forecasts, and predictive expenditure variance models.", 
        format: "PDF / LIVE", 
        href: "/dashboard/reports/variance-forecast", 
        icon: BarChart, 
        category: 'Audit & Inventory'
    },
    // New Additions: Banking, Dak, Assets, Admissions, Concessions, & SGPC Budget
    { 
        title: "Bank Reconciliation Statement (BRS)", 
        description: "Monthly bank vs ledger reconciliation matrix tracking unpresented cheques, uncleared deposits, auto-clearing and bank interest.", 
        format: "PDF / EXCEL", 
        href: "/dashboard/brs", 
        icon: Landmark, 
        category: 'Advances & Finance',
        badge: "BRS Audit"
    },
    { 
        title: "Tally ERP & Ledger Sync Report", 
        description: "Audit verification of XML exported vouchers, Tally ledger mapping status, uncommitted imports, and general ledger synchronization.", 
        format: "PDF / XML / LIVE", 
        href: "/dashboard/reports/tally", 
        icon: FileSpreadsheet, 
        category: 'Advances & Finance',
        badge: "Tally XML"
    },
    { 
        title: "SGPC Comparative Budget Proforma (੬੧ ਮੱਦਾਂ)", 
        description: "Official 13-Column Comparative Budget Proforma covering 61 standardized SGPC income, P/L grant and expenditure heads with bilingual Gurmukhi proforma.", 
        format: "PDF / EXCEL", 
        href: "/dashboard/reports/budget-summary", 
        icon: Coins, 
        category: 'Advances & Finance',
        badge: "SGPC Official"
    },
    { 
        title: "Inward & Outward Dak Diary Register", 
        description: "Chronological official SGPC Dak Master Diary tracking Inward Diary Nos, Outward Dispatches, Speed Post / Courier tracking, and delivery receipts.", 
        format: "PDF / EXCEL", 
        href: "/dashboard/dispatch?tab=diary_register", 
        icon: BookCheck, 
        category: 'Surveys & Governance',
        badge: "Dak Registry"
    },
    { 
        title: "Permission Orders & Staff Duty Rosters", 
        description: "Directorate sanction letters, deputation orders, staff duty allocations, compliance milestones, and verified sign-offs.", 
        format: "PDF / LIVE", 
        href: "/dashboard/communication?tab=permissions_duties", 
        icon: ClipboardCheck, 
        category: 'Surveys & Governance',
        badge: "Duty Orders"
    },
    { 
        title: "Student Admissions & Enrollment Matrix", 
        description: "Class-wise enrollment strength, gender ratio demographics, student admission numbers, parent contact info, and registration verification.", 
        format: "PDF / EXCEL", 
        href: "/dashboard/academics/admissions", 
        icon: GraduationCap, 
        category: 'Academic & Revenue',
        badge: "Admissions"
    },
    { 
        title: "Transport Route & Bus Fee Register", 
        description: "Vehicle route manifests, stop-wise student passenger allocations, transport fee collections, bus passes, and route profitability.", 
        format: "PDF / EXCEL", 
        href: "/dashboard/transport", 
        icon: Building2, 
        category: 'Academic & Revenue',
        badge: "Transport"
    },
    { 
        title: "Fee Concession & Scholarship Audit", 
        description: "Detailed verification of SGPC Dharmi student concessions, staff child discounts, management merit waivers, and sanction authorizations.", 
        format: "PDF / EXCEL", 
        href: "/dashboard/reports/class-fee-summary", 
        icon: Receipt, 
        category: 'Academic & Revenue',
        badge: "Fee Waiver"
    },
    { 
        title: "Fixed Assets Registry & Depreciation Schedule", 
        description: "Institutional fixed assets register with category drill-down (Land, Palki Sahib, IT, Vehicles), QR asset codes, purchase histories, and annual depreciation rates.", 
        format: "PDF / EXCEL / QR", 
        href: "/dashboard/inventory?tab=fixed_assets", 
        icon: Building2, 
        category: 'Audit & Inventory',
        badge: "Asset Register"
    },
    { 
        title: "Central Warehouse Stock Movement & GRN Ledger", 
        description: "Consolidated inward Goods Receipt Notes (GRN) and departmental store issue log, minimum reorder thresholds, and unit valuation.", 
        format: "PDF / EXCEL", 
        href: "/dashboard/inventory?tab=stock_movement", 
        icon: Warehouse, 
        category: 'Audit & Inventory',
        badge: "GRN Ledger"
    },
];

const reportCategories: ReportCategory[] = [
    'Salary & Staff', 
    'Advances & Finance', 
    'Surveys & Governance', 
    'Academic & Revenue', 
    'Audit & Inventory'
];

const ReportCard = ({ report, header, userId }: { report: Report; header: string, userId?: string }) => {
    let reportHref = report.href === "#" ? "#" : `${report.href}?header=${encodeURIComponent(header)}`;
    if (userId) {
        reportHref += `&userId=${userId}`;
    }
    const isDisabled = report.href === "#";
    
    return (
        <Card className="group hover:shadow-2xl transition-all duration-300 rounded-[2.5rem] border-primary/10 hover:border-primary/30 overflow-hidden bg-white/70 dark:bg-slate-900/70 backdrop-blur-md border-2 flex flex-col justify-between">
            <CardHeader className="pb-4 space-y-3">
                <div className="flex items-center justify-between mb-2">
                    <div className="h-12 w-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center group-hover:bg-primary group-hover:text-white group-hover:scale-105 transition-all duration-300 shadow-sm">
                        <report.icon className="h-6 w-6" />
                    </div>
                    <div className="flex items-center gap-1.5">
                        {report.badge && (
                            <Badge variant="outline" className="text-[9px] font-black uppercase px-2 h-5 border-primary/20 text-primary bg-primary/5">
                                {report.badge}
                            </Badge>
                        )}
                        <Badge variant="secondary" className="text-[10px] font-black uppercase px-2.5 h-5 bg-muted/60 border-none">
                            {report.format}
                        </Badge>
                    </div>
                </div>
                <CardTitle className="text-base font-black tracking-tight group-hover:text-primary transition-colors uppercase leading-snug">
                    {report.title}
                </CardTitle>
                <CardDescription className="text-xs font-medium leading-relaxed line-clamp-3 h-12">
                    {report.description}
                </CardDescription>
            </CardHeader>
            <CardContent className="pt-2">
                 <Button 
                    variant="ghost" 
                    className="w-full h-11 rounded-2xl font-black text-[10px] uppercase justify-between group-hover:bg-primary/10 border-2 border-dashed border-primary/20 transition-all" 
                    asChild={!isDisabled} 
                    disabled={isDisabled}
                 >
                    {isDisabled ? (
                        <span>Audit Log Empty</span>
                    ) : (
                        <Link href={reportHref} className="flex w-full items-center justify-between px-2">
                           <span>Initialize Report Output</span>
                           <ArrowUpRight className="h-4 w-4" />
                        </Link>
                    )}
                </Button>
            </CardContent>
        </Card>
    );
};

export default function ReportsPage() {
  const { currentUser, currentUserRole, allUsers, selectedUserIdForAdmin, safeNonAdminUsers, setSelectedUserIdForAdmin } = useData();
  const isAdmin = currentUserRole === 'admin';
  const searchParams = useSearchParams();
  const requestedCategory = searchParams.get('category');
  const selectedFilterCategory = reportCategories.includes(requestedCategory as ReportCategory) ? requestedCategory as ReportCategory : 'All';
  const [searchQuery, setSearchQuery] = React.useState<string>('');
  
  const selectedUser = React.useMemo(() => {
      if (isAdmin && selectedUserIdForAdmin) {
          return allUsers.find(u => u.uid === selectedUserIdForAdmin);
      }
      return currentUser;
  }, [selectedUserIdForAdmin, isAdmin, currentUser, allUsers]);

  const reportHeader = selectedUser?.displayName || 'Report';
  const reports = isAdmin ? allReports : allReports.filter(r => !r.adminOnly);

  const filteredReports = React.useMemo(() => {
    return reports.filter(r => {
        const matchesCategory = selectedFilterCategory === 'All' || r.category === selectedFilterCategory;
        const q = searchQuery.toLowerCase().trim();
        const matchesQuery = !q || (
            r.title.toLowerCase().includes(q) ||
            r.description.toLowerCase().includes(q) ||
            r.category.toLowerCase().includes(q)
        );
        return matchesCategory && matchesQuery;
    });
  }, [reports, selectedFilterCategory, searchQuery]);

  return (
    <div className="space-y-10 animate-in fade-in duration-500 max-w-[1600px] mx-auto text-slate-900 dark:text-slate-100 pb-16">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-6 border-b border-slate-200/80 dark:border-slate-800 pb-6">
        <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-primary font-black uppercase tracking-[0.2em] text-[10px]">
                <ClipboardCheck className="h-3.5 w-3.5" />
                SGPC LEDGER · INSTITUTIONAL REPORTING
            </div>
            <h1 className="text-3xl md:text-5xl font-black tracking-tight text-foreground">
                Report Centre
            </h1>
            <p className="text-muted-foreground font-medium text-xs md:text-sm max-w-2xl">
                Access institutional reports through five focused categories. Select a category to view only its relevant reports.
            </p>
        </div>
        
        {isAdmin && (
            <div className="flex items-center gap-4 bg-white/80 dark:bg-slate-900/80 p-3 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm backdrop-blur-md">
                <div className="grid gap-1 px-1">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground tracking-widest ml-1">Branch Focus</Label>
                    <div className="flex items-center gap-2">
                        <Select
                            value={selectedUserIdForAdmin || 'all-users'}
                            onValueChange={(val) => setSelectedUserIdForAdmin(val === 'all-users' ? null : val)}
                        >
                            <SelectTrigger className="w-[220px] border-none bg-slate-100/80 dark:bg-slate-800/80 rounded-xl font-bold h-9 text-xs text-foreground">
                                <SelectValue placeholder="Select Branch" />
                            </SelectTrigger>
                            <SelectContent className="rounded-xl shadow-2xl border-primary/10">
                                <SelectItem value="all-users" className="font-bold italic text-primary">Consolidated View (All Branches)</SelectItem>
                                {safeNonAdminUsers.map(user => (
                                    <SelectItem key={user.uid} value={user.uid}>{user.displayName || user.email}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                        {selectedUserIdForAdmin && (
                            <Button variant="ghost" size="icon" className="h-8 w-8 rounded-xl" onClick={() => setSelectedUserIdForAdmin(null)}>
                                <X className="h-3.5 w-3.5" />
                            </Button>
                        )}
                    </div>
                </div>
            </div>
        )}
      </div>

      {/* Search only: category selection is now handled by individual Report Centre sidebar slides. */}
      <div className="flex justify-end bg-white/80 dark:bg-slate-900/80 p-3.5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm backdrop-blur-md">
        <div className="relative w-full md:w-80">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            placeholder="Search reports by title or keyword..."
            className="pl-9 h-9 rounded-xl bg-slate-100/80 dark:bg-slate-800/80 border-none font-bold text-xs"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
          />
        </div>
      </div>

      {/* Reports Display by Category */}
      <div className="grid gap-12">
        {(selectedFilterCategory === 'All' ? reportCategories : [selectedFilterCategory]).map(category => {
            const categoryReports = filteredReports.filter(r => r.category === category);
            if (categoryReports.length === 0) return null;

            return (
                <div key={category} className="space-y-5 animate-in slide-in-from-bottom-2 duration-300">
                    <div className="flex items-center gap-4">
                        <div className="flex items-center gap-2">
                            <h2 className="text-xs font-black uppercase tracking-[0.3em] text-primary whitespace-nowrap">
                                {category}
                            </h2>
                            <Badge variant="outline" className="text-[10px] font-black h-5 px-2 border-primary/20 text-primary">
                                {categoryReports.length} {categoryReports.length === 1 ? 'Report' : 'Reports'}
                            </Badge>
                        </div>
                        <div className="h-0.5 w-full bg-slate-200/80 dark:bg-slate-800 rounded-full" />
                    </div>
                    <div
                        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-4 xl:gap-5 w-full items-stretch"
                        role="region"
                        aria-label={`${category} reports`}
                    >
                        {categoryReports.map(report => (
                            <div key={report.title} className="min-w-0 h-full">
                                <ReportCard
                                    report={report}
                                    header={reportHeader}
                                    userId={selectedUserIdForAdmin || undefined}
                                />
                            </div>
                        ))}
                    </div>
                </div>
            );
        })}

        {filteredReports.length === 0 && (
            <div className="text-center py-16 border-2 border-dashed rounded-3xl space-y-3 bg-muted/10">
                <FileText className="h-12 w-12 text-muted-foreground/40 mx-auto" />
                <div className="space-y-1">
                    <h4 className="text-sm font-black uppercase text-foreground">No Matching Reports Found</h4>
                    <p className="text-xs text-muted-foreground">
                        Try adjusting your search query or choose another category from the Report Centre sidebar.
                    </p>
                </div>
                <Button 
                    variant="outline" 
                    size="sm" 
                    className="rounded-xl font-bold text-xs"
                    onClick={() => setSearchQuery('')}
                >
                    Reset Filters
                </Button>
            </div>
        )}
      </div>
    </div>
  );
}
