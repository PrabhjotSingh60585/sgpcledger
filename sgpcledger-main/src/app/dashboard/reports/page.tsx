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
    ArrowUpRight
} from "lucide-react";
import Link from 'next/link';
import { useData } from '@/context/data-context';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';

interface Report {
    title: string;
    description: string;
    format: string;
    href: string;
    icon: any;
    category: 'Salary & Staff' | 'Advances & Finance' | 'Audit & Inventory';
    adminOnly?: boolean;
}

const allReports: Report[] = [
    // Salary Reports
    { title: "Monthly Attendance Bill", description: "Detailed attendance summary for verified institutional payroll.", format: "PDF", href: "/dashboard/reports/attendance-sheet", icon: CalendarDays, category: 'Salary & Staff' },
    { title: "Salary Audit & Matching", description: "Audit trace comparing current cycle to previous month and base contract structures.", format: "PDF / LIVE", href: "/dashboard/reports/salary-audit", icon: ShieldCheck, category: 'Salary & Staff' },
    { title: "Consolidated Salary Bill", description: "Audit-ready salary disbursement summary by group.", format: "PDF", href: "/dashboard/reports/salary-bill", icon: Brush, category: 'Salary & Staff' },
    { title: "Staff Increment Audit", description: "Permanent registry of all base-rate adjustments, pay scales, grades, extra benefits, and career increments.", format: "PDF / EXCEL", href: "/dashboard/reports/increments", icon: TrendingUp, category: 'Salary & Staff' },
    { title: "Leave Audit Journal", description: "Comprehensive breakdown of CL, ML and LWP occurrences.", format: "PDF", href: "/dashboard/reports/leave-data", icon: ClipboardList, category: 'Salary & Staff' },
    { title: "Bank Submission Sheet", description: "Authorized summary for electronic fund transfers.", format: "PDF", href: "/dashboard/reports/approved-salary", icon: CheckCircle, category: 'Salary & Staff' },
    { title: "Employee A/C Directory", description: "Verified bank and IFSC details for staff registry.", format: "PDF", href: "/dashboard/reports/employee-accounts", icon: Landmark, category: 'Salary & Staff' },
    { title: "Institutional Staff List", description: "Categorized employee list with contractual metadata.", format: "PDF", href: "/dashboard/reports/employee-list", icon: Users, category: 'Salary & Staff' },
    
    // Advances & Finance
    { title: "Advance & Expense Summary", description: "The definitive monthly reconciliation document.", format: "PDF / EXCEL", href: "/dashboard/reports/monthly-summary", icon: BookCheck, category: 'Advances & Finance' },
    { title: "Beneficiary Ledger", description: "Chronological transaction history for individual parties.", format: "PDF", href: "/dashboard/reports/ledger", icon: FileText, category: 'Advances & Finance' },
    { title: "Outstanding Advances", description: "Urgent list of unadjusted financial liabilities.", format: "PDF", href: "/dashboard/reports/outstanding-advances", icon: AlertTriangle, category: 'Advances & Finance' },
    { title: "Budget Line Summary", description: "Allotment vs Utilization overview for audit.", format: "PDF", href: "/dashboard/reports/advance-summary", icon: TrendingUp, category: 'Advances & Finance' },
    
    // Audit & Inventory
    { title: "Evidence Archive", description: "Full digital repository of all uploaded expense bills.", format: "PDF", href: "/dashboard/reports/bills", icon: FileImage, category: 'Audit & Inventory' },
    { title: "Grant Portfolio Matrix", description: "Specialized tracking for institutional grant funds.", format: "PDF", href: "/dashboard/reports/budget-summary", icon: PiggyBank, category: 'Audit & Inventory' },
    { title: "Opening Balance Log", description: "Verified start-of-period bank and ledger balances.", format: "PDF", href: "/dashboard/reports/opening-balances", icon: Coins, category: 'Audit & Inventory' },
    { title: "Pending Liabilities", description: "Verified expenses awaiting disbursement clearance.", format: "PDF", href: "/dashboard/reports/pending-payments", icon: Hourglass, category: 'Audit & Inventory' },
    { title: "AI Variance & Forecast", description: "Visual cost analytics, payroll forecasts, and predictive variance models.", format: "PDF / LIVE", href: "/dashboard/reports/variance-forecast", icon: BarChart, category: 'Audit & Inventory' },
];

const reportCategories = ['Salary & Staff', 'Advances & Finance', 'Audit & Inventory'] as const;

const ReportCard = ({ report, header, userId }: { report: Report; header: string, userId?: string }) => {
    let reportHref = report.href === "#" ? "#" : `${report.href}?header=${encodeURIComponent(header)}`;
    if (userId) {
        reportHref += `&userId=${userId}`;
    }
    const isDisabled = report.href === "#";
    
    return (
        <Card className="group hover:shadow-2xl transition-all duration-500 rounded-[2.5rem] border-primary/5 hover:border-primary/20 overflow-hidden bg-white/50 backdrop-blur-sm border-2">
            <CardHeader className="pb-4">
                <div className="flex items-center justify-between mb-4">
                    <div className="h-12 w-12 rounded-2xl bg-primary/5 text-primary flex items-center justify-center group-hover:bg-primary group-hover:text-white group-hover:rotate-6 transition-all duration-500 shadow-sm">
                        <report.icon className="h-6 w-6" />
                    </div>
                    <Badge variant="secondary" className="text-[10px] font-black uppercase px-3 h-5 bg-muted/50 border-none">{report.format}</Badge>
                </div>
                <CardTitle className="text-lg font-black tracking-tight group-hover:text-primary transition-colors uppercase">{report.title}</CardTitle>
                <CardDescription className="text-xs font-medium leading-relaxed line-clamp-2 h-10 mt-1">{report.description}</CardDescription>
            </CardHeader>
            <CardContent className="pt-2">
                 <Button variant="ghost" className="w-full h-11 rounded-2xl font-black text-[10px] uppercase justify-between group-hover:bg-primary/5 border-2 border-dashed border-primary/10" asChild={!isDisabled} disabled={isDisabled}>
                    {isDisabled ? (
                        <span>Audit Log Empty</span>
                    ) : (
                        <Link href={reportHref} className="flex w-full items-center justify-between px-2">
                           Initialize Verified Output
                           <ArrowUpRight className="h-4 w-4" />
                        </Link>
                    )}
                </Button>
            </CardContent>
        </Card>
    )
}

export default function ReportsPage() {
  const { currentUser, currentUserRole, allUsers, selectedUserIdForAdmin, safeNonAdminUsers, setSelectedUserIdForAdmin } = useData();
  const isAdmin = currentUserRole === 'admin';
  
  const selectedUser = React.useMemo(() => {
      if (isAdmin && selectedUserIdForAdmin) {
          return allUsers.find(u => u.uid === selectedUserIdForAdmin);
      }
      return currentUser;
  }, [selectedUserIdForAdmin, isAdmin, currentUser, allUsers]);

  const reportHeader = selectedUser?.displayName || 'Report';
  const reports = isAdmin ? allReports : allReports.filter(r => !r.adminOnly);

  return (
    <div className="space-y-12 animate-in fade-in duration-700 max-w-[1600px] mx-auto text-slate-900">
      <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-8">
        <div className="space-y-1">
            <div className="flex items-center gap-2 text-primary font-black uppercase tracking-[0.2em] text-[10px]">
                <ClipboardCheck className="h-3 w-3" />
                Institutional Audit Center
            </div>
            <h1 className="text-4xl font-black tracking-tighter md:text-5xl lg:text-6xl text-slate-900 dark:text-slate-50">
                Audit Registry
            </h1>
            <p className="text-muted-foreground font-medium text-lg max-w-2xl">Generate high-accuracy authorized statements and comparative performance analytics.</p>
        </div>
        
        {isAdmin && (
            <div className="flex items-center gap-4 bg-white dark:bg-slate-900 p-4 rounded-[2.5rem] border shadow-xl">
                <div className="grid gap-1.5 px-2">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground tracking-widest ml-1">Branch Focus</Label>
                    <div className="flex items-center gap-2">
                        <Select
                            value={selectedUserIdForAdmin || 'all-users'}
                            onValueChange={(val) => setSelectedUserIdForAdmin(val === 'all-users' ? null : val)}
                        >
                            <SelectTrigger className="w-[240px] border-none bg-muted/50 rounded-2xl font-bold h-10 text-slate-900">
                                <SelectValue placeholder="Select Branch" />
                            </SelectTrigger>
                            <SelectContent className="rounded-2xl shadow-2xl border-primary/10">
                                <SelectItem value="all-users" className="font-bold italic text-primary">Consolidated View (All)</SelectItem>
                                {safeNonAdminUsers.map(user => (
                                    <SelectItem key={user.uid} value={user.uid}>{user.displayName || user.email}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                        {selectedUserIdForAdmin && (
                            <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full" onClick={() => setSelectedUserIdForAdmin(null)}>
                                <X className="h-4 w-4" />
                            </Button>
                        )}
                    </div>
                </div>
            </div>
        )}
      </div>

      <div className="grid gap-16">
        {reportCategories.map(category => {
            const categoryReports = reports.filter(r => r.category === category);
            if (categoryReports.length === 0) return null;

            return (
                <div key={category} className="space-y-8 animate-in slide-in-from-bottom-2 duration-500">
                    <div className="flex items-center gap-6">
                        <h2 className="text-xs font-black uppercase tracking-[0.4em] text-primary whitespace-nowrap">{category}</h2>
                        <div className="h-0.5 w-full bg-primary/10 rounded-full" />
                    </div>
                    <div className="grid gap-8 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                        {categoryReports.map(report => (
                            <ReportCard key={report.title} report={report} header={reportHeader} userId={selectedUserIdForAdmin || undefined} />
                        ))}
                    </div>
                </div>
            );
        })}
      </div>
    </div>
  );
}
