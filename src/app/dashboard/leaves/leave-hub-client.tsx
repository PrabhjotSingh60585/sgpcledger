'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { sendLeaveStatusNotificationAction, sendHRVerificationAlertAction, sendBranchOverrideAlertAction } from '@/app/actions';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { safeFormatDate, safeParseDate } from '@/lib/safe-date';
import { format, parseISO, isValid, differenceInCalendarDays, startOfMonth, endOfMonth, eachDayOfInterval, isSameDay, getDay, startOfDay, endOfDay, isWithinInterval } from 'date-fns';
import { 
    CalendarDays, 
    BookOpen,
    PlusCircle, 
    CheckCircle2, 
    XCircle, 
    Clock, 
    Search,
    Filter,
    ShieldCheck,
    History,
    AlertCircle,
    UserCheck,
    Trash2,
    ChevronRight,
    Loader2,
    FileText,
    FileSearch,
    FileSpreadsheet,
    Download,
    RefreshCw,
    Users,
    Sparkles,
    Check,
    Layers,
    UserMinus,
    BarChart3,
    Sliders,
    ArrowRight,
    Send,
    Eye,
    MessageSquare,
    Zap
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { RequestLeaveDialog } from './request-leave-dialog';
import { EditLeaveDialog } from './edit-leave-dialog';
import { SetLeaveBalanceDialog } from './set-leave-balance-dialog';
import { AddHistoricalLeaveDialog } from './add-historical-leave-dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { cn, isPdf, openDocument } from '@/lib/utils';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import Image from 'next/image';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import * as XLSX from 'xlsx';
import type { LeaveRequest, Employee } from '@/lib/types';
import { hasPermission } from '@/lib/permission-presets';

export function LeaveHubClient() {
    const { 
        leaveRequests, 
        employees, 
        employeeGroups,
        allUsers,
        currentUser, 
        currentUserProfile, 
        currentUserRole, 
        updateLeaveRequest, 
        deleteLeaveRequest, 
        verifyLeaveRequestByHR,
        approveLeaveRequestFinal,
        overrideLeaveRequestByBranch,
        rejectLeaveRequest,
        saveBiometricAttendance,
        salaries,
        isLoading, 
        getUserName,
        currentBranchId,
        executeSecureAction
    } = useData();

    const { toast } = useToast();
    const [searchQuery, setSearchQuery] = React.useState('');

    const isAdmin = currentUserRole === 'admin';
    const isBranch = currentUserRole === 'branch';
    const isHR = currentUserProfile?.role === 'hr' || 
                 currentUserProfile?.role === 'payroll_officer' || 
                 currentUserProfile?.assignedDuties?.['canManageLeaves'] === true ||
                 currentUserProfile?.assignedDuties?.['canApproveLeaves'] === true ||
                 currentUserProfile?.assignedDuties?.['canVerifyStaffData'] === true;
    const canApprove = isAdmin || isBranch || currentUserProfile?.assignedDuties?.['canApproveLeaves'] === true;

    // Default tab based on role and clearances
    const defaultInitialTab = (isAdmin || isBranch) ? 'stage2-branch' : isHR ? 'stage1-hr' : 'my-requests';
    const [activeTab, setActiveTab] = React.useState<string>(defaultInitialTab);
    const [isGuideOpen, setIsGuideOpen] = React.useState(false);
    const [activeLeaveReport, setActiveLeaveReport] = React.useState<'register' | 'quotas' | 'payroll-lwp' | 'department'>('register');

    // Keep activeTab aligned when clearances load or update
    React.useEffect(() => {
        if (!isAdmin && !isBranch && isHR) {
            setActiveTab(prev => (prev === 'stage2-branch' || prev === 'my-requests') ? 'stage1-hr' : prev);
        }
    }, [isAdmin, isBranch, isHR]);

    // Advanced Filters
    const [statusFilter, setStatusFilter] = React.useState<string>('all');
    const [typeFilter, setTypeFilter] = React.useState<string>('all');
    const [groupFilter, setGroupFilter] = React.useState<string>('all');
    const today = new Date();
    const [selectedMonth, setSelectedMonth] = React.useState<number>(today.getMonth() + 1);
    const [selectedYear, setSelectedYear] = React.useState<number>(today.getFullYear());
    const [filterByMonthYear, setFilterByMonthYear] = React.useState<boolean>(false);

    // Multi-select for Batch Operations
    const [selectedRequestIds, setSelectedRequestIds] = React.useState<Set<string>>(new Set());
    const [isSyncingWithPayroll, setIsSyncingWithPayroll] = React.useState(false);
    const [isBatchProcessing, setIsBatchProcessing] = React.useState(false);

    // Match logged-in staff member to employee database record.
    // Priority is the explicit branch link (linkedEmployeeDocId/employeeId),
    // so the logged-in employee (e.g. Kamaljot Kaur) only resolves to her own dossier.
    const myEmployee = React.useMemo(() => {
        if (!employees || !currentUser) return null;
        const linkedEmployeeId = currentUserProfile?.linkedEmployeeDocId || currentUserProfile?.employeeId;
        if (linkedEmployeeId) {
            const linked = employees.find(e => e.id === linkedEmployeeId);
            if (linked) return linked;
        }
        const userEmail = (currentUser.email || currentUserProfile?.email || '').toLowerCase().trim();
        const userName = (currentUserProfile?.displayName || currentUser.displayName || '').toLowerCase().trim();
        return employees.find(e => {
            if (currentUser.uid && (e as any).userId === currentUser.uid) return true;
            if (currentUserProfile?.employeeId && (e as any).employeeId === currentUserProfile.employeeId) return true;
            const offEmail = (e.officialEmail || '').toLowerCase().trim();
            const perEmail = (e.personalEmail || '').toLowerCase().trim();
            const genEmail = (e.email || '').toLowerCase().trim();
            if (userEmail && (offEmail === userEmail || perEmail === userEmail || genEmail === userEmail)) return true;
            if (userName && e.name && e.name.toLowerCase().trim() === userName) return true;
            return false;
        }) || null;
    }, [employees, currentUser, currentUserProfile]);

    const getEmployeeName = React.useCallback((id: string) => {
        const emp = employees.find(e => e.id === id);
        return emp ? emp.name : 'Unknown Staff';
    }, [employees]);

    const getEmployee = React.useCallback((id: string) => {
        return employees.find(e => e.id === id);
    }, [employees]);

    // Filtered requests with multi-dimensional criteria.
    // Staff self-service (non-admin / non-branch / non-HR) can only ever see
    // their own leave (e.g. Kamaljot Kaur only sees Kamaljot Kaur).
    const isStaffSelfService = !isAdmin && !isBranch && !isHR;
    const filteredRequests = React.useMemo(() => {
        let list = [...(leaveRequests || [])];

        // Branch approvers only see records assigned to their branch. Fail closed if scope is missing.
        if (isBranch) {
            list = currentBranchId
                ? list.filter(request => {
                    const employee = (employees || []).find(item => item.id === request.employeeId);
                    return request.branchId === currentBranchId || employee?.branchId === currentBranchId;
                })
                : [];
        }

        if (isStaffSelfService) {
            const employeeIdentifiers = new Set([
                currentUserProfile?.linkedEmployeeDocId,
                currentUserProfile?.employeeId,
                currentUserProfile?.signupCode,
                myEmployee?.id,
                myEmployee?.employeeId,
                myEmployee?.staffId,
                myEmployee?.biometricId,
            ].map(value => String(value || '').trim().toLowerCase()).filter(Boolean));
            list = list.filter(r => {
                if (r.requestedBy === currentUser?.uid) return true;
                const requestEmployeeId = String(r.employeeId || '').trim().toLowerCase();
                return Boolean(requestEmployeeId && employeeIdentifiers.has(requestEmployeeId));
            });
        }

        if (searchQuery) {
            const q = searchQuery.toLowerCase();
            list = list.filter(r => {
                const emp = getEmployee(r.employeeId);
                return getEmployeeName(r.employeeId).toLowerCase().includes(q) || 
                    r.type.toLowerCase().includes(q) || 
                    r.reason.toLowerCase().includes(q) ||
                    (emp?.biometricId || emp?.id || '').toLowerCase().includes(q) ||
                    (emp?.designation || '').toLowerCase().includes(q);
            });
        }

        if (statusFilter !== 'all') {
            list = list.filter(r => r.status === statusFilter);
        }

        if (typeFilter !== 'all') {
            list = list.filter(r => r.type === typeFilter);
        }

        if (groupFilter !== 'all') {
            list = list.filter(r => {
                const emp = getEmployee(r.employeeId);
                return emp?.groupId === groupFilter;
            });
        }

        if (filterByMonthYear) {
            list = list.filter(r => {
                try {
                    const start = parseISO(r.startDate);
                    return start.getMonth() + 1 === selectedMonth && start.getFullYear() === selectedYear;
                } catch (e) {
                    return true;
                }
            });
        }

        return list.sort((a, b) => {
            const timeA = safeParseDate(a.createdAt)?.getTime() || 0;
            const timeB = safeParseDate(b.createdAt)?.getTime() || 0;
            return timeB - timeA;
        });
    }, [leaveRequests, employees, currentBranchId, isBranch, searchQuery, statusFilter, typeFilter, groupFilter, filterByMonthYear, selectedMonth, selectedYear, getEmployeeName, getEmployee, isStaffSelfService, currentUser, myEmployee, currentUserProfile]);

    // Stage 1: Pending HR Verification
    const stage1Pending = React.useMemo(() => 
        filteredRequests.filter(r => r.status === 'Pending' || r.stage === 'HR_Review'), 
    [filteredRequests]);

    // Stage 2: Pending Branch Final Approval
    const stage2Pending = React.useMemo(() => 
        filteredRequests.filter(r => r.status === 'HR_Verified' || r.stage === 'Branch_Review'), 
    [filteredRequests]);

    // Branch approval is the final stage: only HR-verified requests enter this queue.
    // This keeps the normal workflow intact and prevents accidental bypass of HR verification.
    const branchDeskPending = stage2Pending;

    // My Requests (submitted by me or for my employee profile)
    const myRequests = React.useMemo(() => 
        filteredRequests.filter(r => 
            r.requestedBy === currentUser?.uid || 
            (myEmployee && r.employeeId === myEmployee.id) ||
            (currentUserProfile?.displayName && getEmployeeName(r.employeeId).toLowerCase() === currentUserProfile.displayName.toLowerCase())
        ), 
    [filteredRequests, currentUser, myEmployee, currentUserProfile, getEmployeeName]);

    // Audit History (Final Approved or Rejected)
    const historyRequests = React.useMemo(() => 
        filteredRequests.filter(r => r.status === 'Approved' || r.status === 'Rejected'), 
    [filteredRequests]);

    // Active Leaves Today
    const activeLeavesToday = React.useMemo(() => {
        const todayStr = format(new Date(), 'yyyy-MM-dd');
        const visibleRequests = isStaffSelfService || isBranch ? filteredRequests : (leaveRequests || []);
        return visibleRequests.filter(r => {
            if (r.status !== 'Approved') return false;
            try {
                const s = r.startDate.split('T')[0];
                const e = r.endDate.split('T')[0];
                return todayStr >= s && todayStr <= e;
            } catch (err) {
                return false;
            }
        });
    }, [leaveRequests, filteredRequests, isStaffSelfService, isBranch]);

    // Staff Leave Quota & Balances Aggregates (Annual).
    // Staff self-service only sees their own quota row; roster already holds all details.
    const staffLeaveLedger = React.useMemo(() => {
        const scopedEmployees = isStaffSelfService
            ? (myEmployee ? [myEmployee] : [])
            : isBranch
                ? (currentBranchId ? (employees || []).filter(emp => emp.branchId === currentBranchId) : [])
                : (employees || []);
        return scopedEmployees.map(emp => {
            const empLeaves = (leaveRequests || []).filter(r => r.employeeId === emp.id && r.status === 'Approved');
            
            let clDays = 0;
            let mlDays = 0;
            let lwpDays = 0;
            let odDays = 0;

            empLeaves.forEach(r => {
                try {
                    const start = safeParseDate(r.startDate);
                    const end = safeParseDate(r.endDate);
                    const span = (start && end) ? Math.max(1, differenceInCalendarDays(end, start) + 1) : 1;
                    const days = (r.leaveCount !== undefined && Number(r.leaveCount) > 0)
                        ? Number(r.leaveCount)
                        : (r.daysCount !== undefined && Number(r.daysCount) > 0)
                        ? Number(r.daysCount)
                        : span;

                    if (r.type === 'CL') clDays += days;
                    else if (r.type === 'ML') mlDays += days;
                    else if (r.type === 'LWP') lwpDays += days;
                    else if (r.type === 'OD') odDays += days;
                } catch (e) {
                    const days = (r.leaveCount !== undefined && Number(r.leaveCount) > 0)
                        ? Number(r.leaveCount)
                        : (r.daysCount !== undefined && Number(r.daysCount) > 0)
                        ? Number(r.daysCount)
                        : 1;
                    if (r.type === 'CL') clDays += days;
                    else if (r.type === 'ML') mlDays += days;
                    else if (r.type === 'LWP') lwpDays += days;
                    else if (r.type === 'OD') odDays += days;
                }
            });

            const carriedForward = emp.carriedForwardLeaves ?? 0;
            const allowedCl = (emp.allowedCL ?? 12) + carriedForward;
            const allowedMl = emp.allowedML ?? 10;
            const totalClTaken = Math.max(clDays, emp.usedCL ?? 0);
            const totalMlTaken = Math.max(mlDays, emp.usedML ?? 0);
            const remainingCl = Math.max(0, allowedCl - totalClTaken);
            const remainingMl = Math.max(0, allowedMl - totalMlTaken);
            const totalLeaves = totalClTaken + totalMlTaken + lwpDays + odDays;

            return {
                employee: emp,
                clDays: totalClTaken,
                mlDays: totalMlTaken,
                lwpDays,
                odDays,
                totalLeaves,
                allowedCl,
                allowedMl,
                carriedForward,
                remainingCl,
                remainingMl,
            };
        });
    }, [employees, leaveRequests, isStaffSelfService, isBranch, currentBranchId, myEmployee]);

    // Handle Stage 1 HR Verification & Forwarding
    const handleHRVerification = async (id: string, newType: string, hrRemarks: string) => {
        try {
            const leave = (leaveRequests || []).find(l => l.id === id);
            const emp = leave ? (employees || []).find(e => e.id === leave.employeeId) : null;
            const hrName = currentUserProfile?.displayName || currentUser?.displayName || currentUser?.email || 'HR & Payroll Officer';

            if (newType && leave && newType !== leave.type) {
                await updateLeaveRequest(id, { type: newType });
            }

            await verifyLeaveRequestByHR(id, hrRemarks, hrName);

            // Forward alert email to Branch
            const branchRecipients = (allUsers || [])
                .filter(u => u.role === 'branch' && u.email)
                .map(u => u.email as string);

            if (branchRecipients.length > 0) {
                sendHRVerificationAlertAction({
                    recipientEmails: branchRecipients,
                    staffName: emp?.name || 'Staff Member',
                    staffId: emp?.srNo ? `#${emp.srNo}` : emp?.id,
                    branchName: currentUserProfile?.branchName || 'Institution Branch',
                    requestType: 'Staff Leave Application',
                    hrVerifierName: hrName,
                    hrRemarks: hrRemarks || 'Verified and recommended for final approval.',
                    details: {
                        'Leave Category': newType || leave?.type || 'General',
                        'Duration': `${leave?.startDate} to ${leave?.endDate}`,
                        'Reason': leave?.reason || 'N/A',
                        'Verification Status': 'Stage 1 Complete - Forwarded for Final Approval',
                    },
                    actionUrl: typeof window !== 'undefined' ? `${window.location.origin}/dashboard/leaves` : undefined,
                }).catch(err => console.error('HR verification forward email error:', err));
            }

            toast({
                title: 'Stage 1 Complete: HR Verified & Forwarded',
                description: `Requisition for ${emp?.name || 'staff'} has been forwarded to the Branch for final authorization.`
            });
        } catch (e: any) {
            toast({ variant: 'destructive', title: 'Verification Failed', description: e.message });
        }
    };

    // Handle Stage 2 Branch Final Approval
    const handleFinalApproval = async (id: string, branchRemarks: string) => {
        try {
            const leave = (leaveRequests || []).find(l => l.id === id);
            const emp = leave ? (employees || []).find(e => e.id === leave.employeeId) : null;
            const linkedUser = (allUsers || []).find(u => 
                (emp?.id && u.employeeId === emp.id) || 
                ((emp as any)?.userId && u.uid === (emp as any)?.userId) || 
                (emp?.name && u.name?.trim().toLowerCase() === emp.name?.trim().toLowerCase())
            );
            const targetEmail = emp?.officialEmail || emp?.personalEmail || emp?.email || linkedUser?.email;
            const branchAdminName = currentUserProfile?.displayName || currentUser?.displayName || 'Branch Administration';

            await approveLeaveRequestFinal(id, branchRemarks, branchAdminName);

            if (targetEmail && leave && emp) {
                try {
                    await sendLeaveStatusNotificationAction({
                        employeeName: emp.name,
                        recipientEmail: targetEmail,
                        leaveType: leave.type || 'Leave',
                        startDate: safeFormatDate(leave.startDate, 'dd MMM yyyy'),
                        endDate: safeFormatDate(leave.endDate, 'dd MMM yyyy'),
                        totalDays: leave.daysCount || leave.leaveCount || 1,
                        status: leave.type === 'LWP' ? 'Warning' : 'Approved',
                        remarks: branchRemarks || leave.reason || 'Authorized by branch administration.',
                        approverName: branchAdminName,
                        branchName: currentUserProfile?.branchName || 'Institutional Branch',
                    });
                } catch (emailErr) {
                    console.warn('[Leave Final Approval Email Error]:', emailErr);
                }
            }

            toast({
                title: 'Leave Authorized & Recorded',
                description: `Requisition for ${emp?.name || 'staff'} finalized. Email alert dispatched to staff member.`
            });
        } catch (e: any) {
            toast({ variant: 'destructive', title: 'Approval Failed', description: e.message });
        }
    };

    // Handle Branch Executive Override (when HR is absent or duties are delegated)
    const handleBranchOverride = async (id: string, overrideReason: string) => {
        try {
            const leave = (leaveRequests || []).find(l => l.id === id);
            const emp = leave ? (employees || []).find(e => e.id === leave.employeeId) : null;
            const linkedUser = (allUsers || []).find(u => 
                (emp?.id && u.employeeId === emp.id) || 
                ((emp as any)?.userId && u.uid === (emp as any)?.userId) || 
                (emp?.name && u.name?.trim().toLowerCase() === emp.name?.trim().toLowerCase())
            );
            const targetEmail = emp?.officialEmail || emp?.personalEmail || emp?.email || linkedUser?.email;
            const branchAdminName = currentUserProfile?.displayName || currentUser?.displayName || 'Branch Administration';

            // Find HR Officer or fallback to administrator email
            const hrUser = (allUsers || []).find(u => 
                (u.role === 'user' || u.role === 'hr') && 
                (u.designation?.toLowerCase().includes('hr') || u.subheader?.toLowerCase().includes('hr') || u.email?.toLowerCase().includes('hr'))
            );
            const hrEmail = hrUser?.email || 'babaajapalsingh@gmail.com';

            await executeSecureAction(
                'leaveExecutiveOverride',
                {
                    title: 'Branch Executive Override Authorization',
                    description: `Authorizing Stage 1 leave override for ${emp?.name || 'Staff Member'} (${leave?.type || 'Leave'}).`,
                },
                async () => {
                    await overrideLeaveRequestByBranch(id, overrideReason, branchAdminName);

                    // 1. Notify employee of approval
                    if (targetEmail && leave && emp) {
                        try {
                            await sendLeaveStatusNotificationAction({
                                employeeName: emp.name,
                                recipientEmail: targetEmail,
                                leaveType: leave.type || 'Leave',
                                startDate: safeFormatDate(leave.startDate, 'dd MMM yyyy'),
                                endDate: safeFormatDate(leave.endDate, 'dd MMM yyyy'),
                                totalDays: leave.daysCount || leave.leaveCount || 1,
                                status: 'Approved',
                                remarks: `[Branch Executive Override] ${overrideReason || 'Authorized directly by Branch Administration.'}`,
                                approverName: branchAdminName,
                                branchName: currentUserProfile?.branchName || 'Institutional Branch',
                            });
                        } catch (emailErr) {
                            console.warn('[Leave Override Employee Email Error]:', emailErr);
                        }
                    }

                    // 2. Dispatch automated alert email to HR Officer / Duty Holder
                    try {
                        await sendBranchOverrideAlertAction({
                            staffName: emp?.name || 'Staff Member',
                            staffId: emp?.srNo ? `#${emp.srNo}` : emp?.id,
                            leaveType: leave?.type || 'Staff Leave Application',
                            duration: `${leave?.startDate} to ${leave?.endDate}`,
                            branchName: currentUserProfile?.branchName || 'Institutional Branch',
                            overrideBy: branchAdminName,
                            overrideReason: overrideReason || 'HR duties absent or delegated. Executive override exercised by Branch Administration.',
                            dutyHolderEmail: hrEmail,
                        });
                    } catch (hrErr) {
                        console.warn('[Branch Override HR Alert Email Error]:', hrErr);
                    }

                    toast({
                        title: 'Branch Executive Override Executed ⚡',
                        description: `Leave for ${emp?.name || 'staff'} approved directly. Automated notice dispatched to HR & duty holder.`
                    });
                }
            );
        } catch (e: any) {
            toast({ variant: 'destructive', title: 'Override Action Failed', description: e.message });
        }
    };

    // Handle Rejection at either Stage 1 or Stage 2
    const handleRejection = async (id: string, rejectionReason: string) => {
        try {
            const leave = (leaveRequests || []).find(l => l.id === id);
            const emp = leave ? (employees || []).find(e => e.id === leave.employeeId) : null;
            const linkedUser = (allUsers || []).find(u => 
                (emp?.id && u.employeeId === emp.id) || 
                ((emp as any)?.userId && u.uid === (emp as any)?.userId) || 
                (emp?.name && u.name?.trim().toLowerCase() === emp.name?.trim().toLowerCase())
            );
            const targetEmail = emp?.officialEmail || emp?.personalEmail || emp?.email || linkedUser?.email;
            const rejectedBy = currentUserProfile?.displayName || currentUser?.displayName || 'Institutional Administration';

            await rejectLeaveRequest(id, rejectionReason, rejectedBy);

            if (targetEmail && leave && emp) {
                try {
                    await sendLeaveStatusNotificationAction({
                        employeeName: emp.name,
                        recipientEmail: targetEmail,
                        leaveType: leave.type || 'Leave',
                        startDate: safeFormatDate(leave.startDate, 'dd MMM yyyy'),
                        endDate: safeFormatDate(leave.endDate, 'dd MMM yyyy'),
                        totalDays: leave.daysCount || leave.leaveCount || 1,
                        status: 'Rejected',
                        remarks: rejectionReason || 'Requisition was declined during administrative audit.',
                        approverName: rejectedBy,
                        branchName: currentUserProfile?.branchName || 'Institutional Branch',
                    });
                } catch (emailErr) {
                    console.warn('[Leave Rejection Email Error]:', emailErr);
                }
            }

            toast({
                title: 'Leave Application Declined',
                description: `Application has been marked Rejected. Automated notification sent to ${emp?.name || 'staff'}.`
            });
        } catch (e: any) {
            toast({ variant: 'destructive', title: 'Rejection Action Failed', description: e.message });
        }
    };

    // Bulk Action Handlers
    const handleBulkApproval = async (status: 'Approved' | 'Rejected', type?: 'CL' | 'ML' | 'LWP' | 'OD') => {
        if (selectedRequestIds.size === 0) return;
        setIsBatchProcessing(true);
        try {
            const ids = Array.from(selectedRequestIds);
            for (const id of ids) {
                if (status === 'Approved') {
                    await handleFinalApproval(id, 'Bulk approved by administration.');
                } else {
                    await handleRejection(id, 'Bulk declined by administration.');
                }
            }
            setSelectedRequestIds(new Set());
            toast({ 
                title: `Batch Operation Complete`, 
                description: `Processed ${ids.length} leave requests with email alerts.` 
            });
        } catch (e) {
            toast({ variant: 'destructive', title: 'Batch Processing Failed' });
        } finally {
            setIsBatchProcessing(false);
        }
    };

    // Sync Approved Leaves to Biometric Attendance & Payroll
    const handleSyncLeavesToAttendance = async () => {
        setIsSyncingWithPayroll(true);
        try {
            const approvedInMonth = (leaveRequests || []).filter(r => {
                if (r.status !== 'Approved') return false;
                try {
                    const start = parseISO(r.startDate);
                    return start.getMonth() + 1 === selectedMonth && start.getFullYear() === selectedYear;
                } catch (e) {
                    return false;
                }
            });

            // Group by employee
            const empLeavesMap: Record<string, { cl: number; ml: number; lwp: number }> = {};
            (employees || []).forEach(e => {
                empLeavesMap[e.id] = { cl: 0, ml: 0, lwp: 0 };
            });

            approvedInMonth.forEach(r => {
                if (!empLeavesMap[r.employeeId]) {
                    empLeavesMap[r.employeeId] = { cl: 0, ml: 0, lwp: 0 };
                }
                const start = safeParseDate(r.startDate);
                const end = safeParseDate(r.endDate);
                const span = (start && end) ? Math.max(1, differenceInCalendarDays(end, start) + 1) : 1;
                const days = (r.leaveCount !== undefined && Number(r.leaveCount) > 0)
                    ? Number(r.leaveCount)
                    : (r.daysCount !== undefined && Number(r.daysCount) > 0)
                    ? Number(r.daysCount)
                    : span;

                if (r.type === 'CL') empLeavesMap[r.employeeId].cl += days;
                else if (r.type === 'ML') empLeavesMap[r.employeeId].ml += days;
                else if (r.type === 'LWP') empLeavesMap[r.employeeId].lwp += days;
            });

            let syncedCount = 0;
            for (const [employeeId, stats] of Object.entries(empLeavesMap)) {
                if (stats.cl > 0 || stats.ml > 0 || stats.lwp > 0) {
                    await saveBiometricAttendance(employeeId, selectedMonth, selectedYear, stats.cl, stats.ml, stats.lwp, 0);
                    syncedCount++;
                }
            }

            toast({
                title: "Leaves Synced to Payroll",
                description: `Successfully synchronized leave deductions for ${syncedCount} staff members for ${format(new Date(selectedYear, selectedMonth - 1), 'MMMM yyyy')}.`
            });
        } catch (e: any) {
            toast({ variant: 'destructive', title: "Sync Failed", description: e?.message || "Could not sync leaves to attendance." });
        } finally {
            setIsSyncingWithPayroll(false);
        }
    };

    // Export to Excel
    const handleExportExcel = () => {
        const rows = filteredRequests.map((r, i) => {
            const emp = getEmployee(r.employeeId);
            return {
                'Sr.No': i + 1,
                'Staff Member': emp?.name || 'Unknown',
                'Staff ID / Biometric ID': emp?.biometricId || emp?.id || '',
                'Designation': emp?.designation || '',
                'From Date': safeFormatDate(r.startDate, 'yyyy-MM-dd', ''),
                'To Date': safeFormatDate(r.endDate, 'yyyy-MM-dd', ''),
                'Leave Classification': r.type,
                'Status': r.status,
                'Workflow Stage': r.stage || 'N/A',
                'HR Remarks': r.hrRemarks || '',
                'Reason / Justification': r.reason,
                'Requested By': getUserName(r.requestedBy),
                'Logged Date': safeFormatDate(r.createdAt, 'yyyy-MM-dd HH:mm', '')
            };
        });

        const worksheet = XLSX.utils.json_to_sheet(rows);
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, "Leave Register");
        XLSX.writeFile(workbook, `Leave_Register_${format(new Date(), 'yyyy-MM-dd')}.xlsx`);
    };

    // Export to PDF
    const handleExportPdf = () => {
        const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
        doc.setFontSize(16);
        doc.setFont('helvetica', 'bold');
        doc.text("SGPC INSTITUTIONAL LEAVE REGISTER", 40, 40);
        doc.setFontSize(10);
        doc.setFont('helvetica', 'normal');
        doc.text(`Generated on: ${format(new Date(), 'dd MMM yyyy HH:mm')} | Total Records: ${filteredRequests.length}`, 40, 58);

        const tableHead = [['SR', 'STAFF MEMBER', 'DESIGNATION', 'PERIOD', 'TYPE', 'STATUS', 'STAGE', 'REASON', 'APPLIED BY']];
        const tableBody = filteredRequests.map((r, idx) => {
            const emp = getEmployee(r.employeeId);
            const periodStr = `${safeFormatDate(r.startDate, 'dd MMM')} - ${safeFormatDate(r.endDate, 'dd MMM yy')}`;
            return [
                idx + 1,
                emp?.name || 'Unknown',
                emp?.designation || '',
                periodStr,
                r.type,
                r.status,
                r.stage || 'N/A',
                r.reason,
                getUserName(r.requestedBy)
            ];
        });

        (doc as any).autoTable({
            head: tableHead,
            body: tableBody,
            startY: 75,
            theme: 'grid',
            styles: { fontSize: 8, cellPadding: 4 },
            headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold' }
        });

        doc.save(`Leave_Registry_${format(new Date(), 'yyyy-MM-dd')}.pdf`);
    };

    // Export Staff Quota Ledger to Excel
    const handleExportQuotaExcel = () => {
        const rows = staffLeaveLedger.map((item, idx) => {
            const groupName = item.employee.groupId 
                ? (employeeGroups.find(g => g.id === item.employee.groupId)?.name || 'Default') 
                : 'General';
            return {
                'Sr.No': idx + 1,
                'Staff Member': item.employee.name,
                'Staff ID / Biometric ID': item.employee.biometricId || item.employee.srNo || '',
                'Designation': item.employee.designation || '',
                'Department / Group': groupName,
                'CL Quota Allowed': item.allowedCl,
                'CL Carried Forward': item.carriedForward,
                'CL Taken': item.clDays,
                'CL Balance Remaining': item.remainingCl,
                'ML Quota Allowed': item.allowedMl,
                'ML Taken': item.mlDays,
                'ML Balance Remaining': item.remainingMl,
                'LWP (Unpaid Days)': item.lwpDays,
                'OD Days': item.odDays,
                'Total Absences': item.totalLeaves,
            };
        });
        const worksheet = XLSX.utils.json_to_sheet(rows);
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, "Staff Leave Quota");
        XLSX.writeFile(workbook, `Staff_Leave_Quota_Ledger_${format(new Date(), 'yyyy-MM-dd')}.xlsx`);
    };

    // Calendar view data
    const calendarDays = React.useMemo(() => {
        try {
            const start = startOfMonth(new Date(selectedYear, selectedMonth - 1, 1));
            const end = endOfMonth(start);
            return eachDayOfInterval({ start, end });
        } catch (e) {
            return [];
        }
    }, [selectedYear, selectedMonth]);

    const getLeavesForDate = React.useCallback((date: Date) => {
        // Staff must only see their own leave in the calendar; branch users see
        // records scoped to their assigned branch; HR/admin retain their authorized view.
        const visibleRequests = isStaffSelfService
            ? filteredRequests
            : isBranch
                ? (currentBranchId ? (leaveRequests || []).filter(request => {
                    const employee = (employees || []).find(item => item.id === request.employeeId);
                    return request.branchId === currentBranchId || employee?.branchId === currentBranchId;
                }) : [])
                : (leaveRequests || []);
        return visibleRequests.filter(r => {
            if (r.status !== 'Approved') return false;
            try {
                const s = startOfDay(parseISO(r.startDate));
                const e = endOfDay(parseISO(r.endDate));
                return isWithinInterval(date, { start: s, end: e });
            } catch (err) {
                return false;
            }
        });
    }, [leaveRequests, isBranch, isStaffSelfService, filteredRequests, currentBranchId, employees]);

    const toggleSelectAll = () => {
        if (selectedRequestIds.size === filteredRequests.length) {
            setSelectedRequestIds(new Set());
        } else {
            setSelectedRequestIds(new Set(filteredRequests.map(r => r.id)));
        }
    };

    const toggleSelectRequest = (id: string) => {
        const next = new Set(selectedRequestIds);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        setSelectedRequestIds(next);
    };

    const resetFilters = () => {
        setSearchQuery('');
        setStatusFilter('all');
        setTypeFilter('all');
        setGroupFilter('all');
        setFilterByMonthYear(false);
    };

    const leaveReportDataset = React.useMemo(() => {
        const calcDays = (r: LeaveRequest) => {
            if (r.leaveCount !== undefined && Number(r.leaveCount) > 0) return Number(r.leaveCount);
            if (r.daysCount !== undefined && Number(r.daysCount) > 0) return Number(r.daysCount);
            const start = safeParseDate(r.startDate);
            const end = safeParseDate(r.endDate);
            return (start && end) ? Math.max(1, differenceInCalendarDays(end, start) + 1) : 1;
        };

        if (activeLeaveReport === 'quotas') {
            return {
                title: 'Staff Leave Quota & Balance Ledger',
                subtitle: 'Annual Casual Leave (CL), Medical Leave (ML), LWP, and On-Duty (OD) entitlement vs utilization.',
                headers: ['Sr.No', 'Staff Member', 'Staff ID', 'Designation', 'Department', 'CL Quota', 'CL C/F', 'CL Taken', 'CL Balance', 'ML Quota', 'ML Taken', 'ML Balance', 'LWP Days', 'OD Days', 'Total Absences'],
                rows: staffLeaveLedger.map((item, idx) => {
                    const groupName = item.employee.groupId
                        ? (employeeGroups.find(g => g.id === item.employee.groupId)?.name || 'Default')
                        : 'General';
                    return [
                        idx + 1,
                        item.employee.name,
                        item.employee.biometricId || item.employee.srNo || item.employee.id,
                        item.employee.designation || '—',
                        groupName,
                        item.allowedCl,
                        item.carriedForward,
                        item.clDays,
                        item.remainingCl,
                        item.allowedMl,
                        item.mlDays,
                        item.remainingMl,
                        item.lwpDays,
                        item.odDays,
                        item.totalLeaves,
                    ];
                }),
            };
        }

        if (activeLeaveReport === 'payroll-lwp') {
            const monthName = format(new Date(selectedYear, selectedMonth - 1, 1), 'MMMM yyyy');
            const byEmp = new Map<string, { cl: number; ml: number; lwp: number; od: number; count: number }>();
            (leaveRequests || []).forEach((r) => {
                if (r.status !== 'Approved') return;
                const d = safeParseDate(r.startDate);
                if (!d || d.getMonth() + 1 !== selectedMonth || d.getFullYear() !== selectedYear) return;
                const cur = byEmp.get(r.employeeId) || { cl: 0, ml: 0, lwp: 0, od: 0, count: 0 };
                const days = calcDays(r);
                cur.count += 1;
                if (r.type === 'CL') cur.cl += days;
                else if (r.type === 'ML') cur.ml += days;
                else if (r.type === 'LWP') cur.lwp += days;
                else if (r.type === 'OD') cur.od += days;
                byEmp.set(r.employeeId, cur);
            });
            const relevantEmps = (employees || []).filter((e) => !isStaffSelfService || e.id === myEmployee?.id);
            const rows = relevantEmps
                .map((emp) => {
                    const s = byEmp.get(emp.id) || { cl: 0, ml: 0, lwp: 0, od: 0, count: 0 };
                    const total = s.cl + s.ml + s.lwp + s.od;
                    if (total === 0) return null;
                    return [
                        emp.name,
                        emp.biometricId || emp.srNo || emp.id,
                        emp.designation || '—',
                        s.count,
                        s.cl,
                        s.ml,
                        s.lwp,
                        s.od,
                        total,
                        s.lwp > 0 ? `${s.lwp} LWP Deduction` : 'Full Pay',
                    ];
                })
                .filter((r): r is (string | number)[] => Boolean(r))
                .map((r, idx) => [idx + 1, ...r]);
            return {
                title: `Monthly Payroll LWP & Leave Deduction Summary (${monthName})`,
                subtitle: `Approved leaves synced for salary deduction and payroll reconciliation in ${monthName}.`,
                headers: ['Sr.No', 'Staff Member', 'Staff ID', 'Designation', 'Approved Req.', 'CL Days', 'ML Days', 'LWP (Unpaid)', 'OD Days', 'Total Days', 'Payroll Impact'],
                rows,
            };
        }

        if (activeLeaveReport === 'department') {
            const deptMap = new Map<string, { staffIds: Set<string>; apps: number; approved: number; pending: number; cl: number; ml: number; lwp: number; od: number }>();
            (employees || []).forEach((e) => {
                const gName = e.groupId ? (employeeGroups.find(g => g.id === e.groupId)?.name || 'General') : 'General';
                if (!deptMap.has(gName)) deptMap.set(gName, { staffIds: new Set(), apps: 0, approved: 0, pending: 0, cl: 0, ml: 0, lwp: 0, od: 0 });
                deptMap.get(gName)!.staffIds.add(e.id);
            });
            filteredRequests.forEach((r) => {
                const emp = getEmployee(r.employeeId);
                const gName = emp?.groupId ? (employeeGroups.find(g => g.id === emp.groupId)?.name || 'General') : 'General';
                if (!deptMap.has(gName)) deptMap.set(gName, { staffIds: new Set(), apps: 0, approved: 0, pending: 0, cl: 0, ml: 0, lwp: 0, od: 0 });
                const bucket = deptMap.get(gName)!;
                bucket.apps += 1;
                if (r.status === 'Approved') {
                    bucket.approved += 1;
                    const d = calcDays(r);
                    if (r.type === 'CL') bucket.cl += d;
                    else if (r.type === 'ML') bucket.ml += d;
                    else if (r.type === 'LWP') bucket.lwp += d;
                    else if (r.type === 'OD') bucket.od += d;
                } else if (r.status === 'Pending') {
                    bucket.pending += 1;
                }
            });
            const rows = Array.from(deptMap.entries()).map(([dept, d], idx) => [
                idx + 1,
                dept,
                d.staffIds.size,
                d.apps,
                d.approved,
                d.pending,
                d.cl,
                d.ml,
                d.lwp,
                d.od,
                d.cl + d.ml + d.lwp + d.od,
            ]);
            return {
                title: 'Department / Group Absence & Utilization Summary',
                subtitle: 'Department-wise staff coverage, leave volume, and approved absence days.',
                headers: ['Sr.No', 'Department / Group', 'Staff Strength', 'Applications', 'Approved', 'Pending', 'CL Days', 'ML Days', 'LWP Days', 'OD Days', 'Total Approved Days'],
                rows,
            };
        }

        // Default: register
        return {
            title: 'Leave Register & Audit Report',
            subtitle: 'Complete audit trail of leave applications matching current search, status, type, and month filters.',
            headers: ['Sr.No', 'Staff Member', 'Staff ID', 'Designation', 'Period', 'Days', 'Type', 'Stage', 'Status', 'HR Remarks', 'Reason'],
            rows: filteredRequests.map((r, idx) => {
                const emp = getEmployee(r.employeeId);
                const period = `${safeFormatDate(r.startDate, 'dd MMM yy')} – ${safeFormatDate(r.endDate, 'dd MMM yy')}`;
                return [
                    idx + 1,
                    emp?.name || 'Unknown',
                    emp?.biometricId || emp?.id || '—',
                    emp?.designation || '—',
                    period,
                    calcDays(r),
                    r.type,
                    r.stage || 'N/A',
                    r.status,
                    r.hrRemarks || '—',
                    r.reason || '—',
                ];
            }),
        };
    }, [activeLeaveReport, filteredRequests, staffLeaveLedger, employeeGroups, employees, leaveRequests, selectedMonth, selectedYear, isStaffSelfService, myEmployee, getEmployee]);

    const handleExportActiveLeaveReportExcel = () => {
        const sheetRows = leaveReportDataset.rows.map((row) => {
            const obj: Record<string, string | number> = {};
            leaveReportDataset.headers.forEach((h, i) => {
                obj[h] = row[i] ?? '';
            });
            return obj;
        });
        const ws = XLSX.utils.json_to_sheet(sheetRows);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'Leave Report');
        XLSX.writeFile(wb, `${leaveReportDataset.title.replace(/[^a-z0-9]+/gi, '_')}_${format(new Date(), 'yyyy-MM-dd')}.xlsx`);
    };

    const handleExportActiveLeaveReportPdf = () => {
        const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
        doc.setFillColor(15, 23, 42);
        doc.rect(0, 0, doc.internal.pageSize.getWidth(), 68, 'F');
        doc.setTextColor(255, 255, 255);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(15);
        doc.text(`SGPC LEDGER · ${leaveReportDataset.title.toUpperCase()}`, 36, 30);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9);
        doc.text(`${leaveReportDataset.subtitle} | Generated: ${format(new Date(), 'dd MMM yyyy HH:mm')} | Records: ${leaveReportDataset.rows.length}`, 36, 50);

        (doc as any).autoTable({
            head: [leaveReportDataset.headers],
            body: leaveReportDataset.rows,
            startY: 84,
            theme: 'grid',
            styles: { fontSize: 7.5, cellPadding: 4, textColor: [30, 41, 59] },
            headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold' },
            alternateRowStyles: { fillColor: [248, 250, 252] },
        });
        doc.save(`${leaveReportDataset.title.replace(/[^a-z0-9]+/gi, '_')}_${format(new Date(), 'yyyy-MM-dd')}.pdf`);
    };

    const leaveGuide = React.useMemo(() => {
        const guideBySlide: Record<string, { title: string; steps: string[] }> = {
            'stage1-hr': { title: 'HR verification', steps: ['Open Stage 1: HR Review and search for the employee or request.', 'Open the request to review dates, leave type, balance, and attachments.', 'Record a clear verification remark and verify the application.', 'The verified request moves to the branch approver for the final decision.'] },
            'stage2-branch': { title: 'Branch final approval', steps: ['Open Stage 2: Branch Approval and review the HR verified request.', 'Confirm the dates, staffing impact, supporting documents, and HR remarks.', 'Approve or reject with a recorded decision reason.', 'Approved leave is available to attendance and payroll reporting.'] },
            'my-requests': { title: 'Leave applications', steps: ['Choose Request Leave and select the leave category and dates.', 'Add a reason and attach supporting documents when required.', 'Submit the request and return to My Requests to track progress.', 'Review approval remarks and your updated leave balance after the decision.'] },
            history: { title: 'Leave history', steps: ['Use search and filters to locate an application.', 'Review the final status, approver remarks, dates, and employee record.', 'Export the filtered leave history to Excel or PDF for reporting.', 'Keep supporting documents with the original request for audit reference.'] },
            'staff-balances': { title: 'Staff leave balances', steps: ['Search for an employee and review their leave quota and used days.', 'Compare the balance with approved leave history before making adjustments.', 'Use Set Leave Balance or Import Balances when you have the required permission.', 'Add historical leave records when reconciling a prior period, then verify the updated ledger.'] },
            calendar: { title: 'Leave calendar', steps: ['Choose the month and year to inspect team absences.', 'Review approved leave alongside pending requests and staff coverage.', 'Select a calendar entry to open its application details.', 'Use the date range and department filters to plan staffing.'] },
            reports: { title: 'Leave Reports & Analytics', steps: ['Select one of the 4 institutional reports: Register, Quotas, Monthly Payroll LWP, or Department Summary.', 'Inspect the live on-screen preview table and leave-type utilization breakdown.', 'Use Download PDF or Export Excel (.xlsx) for audit submission or payroll review.'] },
        };
        return guideBySlide[activeTab] || guideBySlide['my-requests'];
    }, [activeTab]);

    const exportLeaveGuidePdf = () => {
        const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
        const left = 48;
        const width = doc.internal.pageSize.getWidth() - 96;
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(19);
        doc.text('SGPC Ledger · Leave Management Guide', left, 56);
        doc.setFontSize(14);
        doc.text(leaveGuide.title, left, 86);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(10);
        let y = 116;
        leaveGuide.steps.forEach((step, index) => {
            const lines = doc.splitTextToSize(`${index + 1}.  ${step}`, width - 24);
            if (y + lines.length * 15 > doc.internal.pageSize.getHeight() - 56) { doc.addPage(); y = 56; }
            doc.setFont('helvetica', 'bold');
            doc.text(String(index + 1).padStart(2, '0'), left, y);
            doc.setFont('helvetica', 'normal');
            doc.text(lines, left + 24, y);
            y += lines.length * 15 + 18;
        });
        doc.setFontSize(8);
        doc.text(`Prepared ${format(new Date(), 'dd MMM yyyy')}`, left, doc.internal.pageSize.getHeight() - 28);
        doc.save(`Leave_Guide_${activeTab}.pdf`);
    };

    return (
        <div className="space-y-8 animate-in fade-in duration-500 w-full max-w-none text-slate-900 pb-20">
            {/* Executive Header */}
            <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950 p-6 md:p-8 text-white shadow-xl border border-slate-800/80">
                <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
                    <div className="space-y-2">
                        <div className="flex items-center gap-2 text-emerald-300 font-black uppercase tracking-[0.2em] text-[10px]">
                            <CalendarDays className="h-3.5 w-3.5" />
                            {isStaffSelfService ? 'PERSONAL STAFF SELF-SERVICE' : isBranch ? 'BRANCH FINAL APPROVAL DESK' : isHR ? 'HR & PAYROLL VERIFICATION' : 'INSTITUTIONAL LEAVE MANAGEMENT DESK'}
                        </div>
                        <h1 className="text-2xl font-black tracking-tight md:text-4xl text-white flex flex-wrap items-center gap-3">
                            <span>{isStaffSelfService ? 'My Leave Desk' : isBranch ? 'Branch Leave Desk' : isHR ? 'HR Leave Verification' : 'Leave Management Desk'}</span>
                            <Badge className="bg-emerald-500/20 text-emerald-200 border border-emerald-400/30 text-[10px] font-black uppercase px-2.5 py-0.5 rounded-lg">
                                Multi-Stage Workflow & Reports
                            </Badge>
                        </h1>
                        <p className="text-slate-300 font-medium text-xs md:text-sm max-w-2xl">
                            {isStaffSelfService 
                                ? 'Apply for leave, check your personal balance and track each approval decision.'
                                : isBranch
                                    ? 'Review HR-verified requests for your assigned branch, make the final decision and monitor branch absences.'
                                    : isHR
                                        ? 'Verify requests, review evidence and forward eligible applications to the branch approver.'
                                        : 'Manage staff leave approvals, quota ledgers, payroll LWP sync, and institutional audit reports.'}
                        </p>
                    </div>
                    
                    <div className="flex flex-wrap items-center gap-2">
                        {(isAdmin || isHR) && (
                            <>
                                <SetLeaveBalanceDialog />
                                <SetLeaveBalanceDialog
                                    initialTab="import"
                                    triggerButton={
                                        <Button 
                                            variant="outline" 
                                            size="sm"
                                            className="rounded-xl font-bold h-9 px-3.5 border-emerald-400/40 text-emerald-100 bg-emerald-500/15 hover:bg-emerald-500/25 shadow-sm gap-1.5 text-xs"
                                        >
                                            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-300" />
                                            Import Balances
                                        </Button>
                                    }
                                />
                                <AddHistoricalLeaveDialog />
                                <Button 
                                    variant="outline" 
                                    size="sm"
                                    className="rounded-xl font-bold h-9 px-3.5 border-blue-400/40 text-blue-100 bg-blue-500/15 hover:bg-blue-500/25 shadow-sm gap-2 text-xs"
                                    onClick={handleSyncLeavesToAttendance}
                                    disabled={isSyncingWithPayroll}
                                >
                                    {isSyncingWithPayroll ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5 text-blue-300" />}
                                    Sync to Payroll
                                </Button>
                            </>
                        )}
                        <Button 
                            variant="outline" 
                            size="sm"
                            className="rounded-xl font-bold h-9 px-3.5 border-amber-400/40 text-amber-100 bg-amber-500/15 hover:bg-amber-500/25 shadow-sm gap-1.5 text-xs"
                            onClick={() => setActiveTab('reports')}
                        >
                            <BarChart3 className="h-3.5 w-3.5 text-amber-300" />
                            Leave Reports
                        </Button>
                        <Button 
                            variant="outline" 
                            size="sm"
                            className="rounded-xl font-bold h-9 px-3.5 border-white/20 text-white bg-white/10 hover:bg-white/20 shadow-sm gap-1.5 text-xs"
                            onClick={handleExportExcel}
                        >
                            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-300" />
                            Export XLSX
                        </Button>
                        <Button 
                            variant="outline" 
                            size="sm"
                            className="rounded-xl font-bold h-9 px-3.5 border-white/20 text-white bg-white/10 hover:bg-white/20 shadow-sm gap-1.5 text-xs"
                            onClick={handleExportPdf}
                        >
                            <Download className="h-3.5 w-3.5" />
                            PDF Report
                        </Button>
                        <Dialog open={isGuideOpen} onOpenChange={setIsGuideOpen}>
                            <DialogTrigger asChild><Button variant="outline" size="sm" className="h-9 gap-1.5 rounded-xl border-violet-400/40 bg-violet-500/15 px-3.5 text-xs font-bold text-violet-100 hover:bg-violet-500/25"><BookOpen className="h-3.5 w-3.5" /> Guide</Button></DialogTrigger>
                            <DialogContent className="max-w-xl rounded-3xl">
                                <DialogHeader><DialogTitle>{leaveGuide.title}</DialogTitle><DialogDescription>Guide for the currently selected leave management slide. This button remains available across the leave workspace.</DialogDescription></DialogHeader>
                                <ol className="space-y-3 py-2">{leaveGuide.steps.map((step, index) => <li key={step} className="flex gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm leading-relaxed text-slate-700"><span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-violet-100 text-xs font-black text-violet-800">{index + 1}</span><span>{step}</span></li>)}</ol>
                                <DialogFooter><Button variant="outline" onClick={() => exportLeaveGuidePdf()} className="gap-2"><Download className="h-4 w-4" />Download this guide as PDF</Button></DialogFooter>
                            </DialogContent>
                        </Dialog>
                        {!isBranch && <RequestLeaveDialog />}
                    </div>
                </div>
            </div>

            {/* Role-specific guidance: keep each portal focused on its actual duties. */}
            <div className="rounded-2xl border border-slate-200 bg-white dark:bg-slate-900 dark:border-slate-800 px-4 py-3 shadow-sm">
                <div className="flex items-start gap-3">
                    <div className="mt-0.5 rounded-xl bg-primary/10 p-2 text-primary">
                        {isStaffSelfService ? <Users className="h-4 w-4" /> : isHR ? <FileSearch className="h-4 w-4" /> : <ShieldCheck className="h-4 w-4" />}
                    </div>
                    <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                            {isStaffSelfService ? 'Your leave workspace' : isHR && !isBranch && !isAdmin ? 'HR verification desk' : isBranch ? 'Branch final-approval desk' : 'Leave administration'}
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                            {isStaffSelfService
                                ? 'Apply for leave, attach supporting documents, and track your own balance and application status. Your calendar is limited to your own leave records.'
                                : isBranch
                                    ? 'Review only HR-verified requests before final approval or rejection. Requests awaiting HR verification remain in the HR queue.'
                                    : isHR && !isAdmin
                                        ? 'Verify applications and supporting evidence, record remarks, and forward requests for branch authorization. Final branch approval remains a separate step.'
                                        : 'Use the approval queues for pending work. Maintain balances and historical records only when your assigned permissions allow it.'}
                        </p>
                    </div>
                </div>
            </div>

            {/* KPI Metrics */}
            {isStaffSelfService ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                    <Card className="rounded-[2rem] border-none shadow-xl bg-gradient-to-br from-emerald-600 to-teal-700 text-white overflow-hidden">
                        <CardHeader className="pb-2">
                            <CardTitle className="text-[10px] font-black uppercase tracking-widest text-white/80">Casual Leaves (CL)</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <div className="flex items-baseline gap-2">
                                <span className="text-3xl font-black tracking-tighter text-white font-mono">{staffLeaveLedger[0]?.remainingCl ?? 0}</span>
                                <span className="text-xs font-bold text-white/70">Remaining / {staffLeaveLedger[0]?.allowedCl ?? 12}</span>
                            </div>
                            <p className="text-[10px] font-bold text-emerald-200 mt-1 uppercase">
                                Taken: {staffLeaveLedger[0]?.clDays ?? 0} days {staffLeaveLedger[0]?.carriedForward ? `(+${staffLeaveLedger[0].carriedForward} c/f)` : ''}
                            </p>
                        </CardContent>
                    </Card>

                    <Card className="rounded-[2rem] border-none shadow-xl bg-gradient-to-br from-blue-600 to-indigo-700 text-white overflow-hidden">
                        <CardHeader className="pb-2">
                            <CardTitle className="text-[10px] font-black uppercase tracking-widest text-white/80">Medical Leaves (ML)</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <div className="flex items-baseline gap-2">
                                <span className="text-3xl font-black tracking-tighter text-white font-mono">{staffLeaveLedger[0]?.remainingMl ?? 0}</span>
                                <span className="text-xs font-bold text-white/70">Remaining / {staffLeaveLedger[0]?.allowedMl ?? 10}</span>
                            </div>
                            <p className="text-[10px] font-bold text-blue-200 mt-1 uppercase">
                                Taken: {staffLeaveLedger[0]?.mlDays ?? 0} days this session
                            </p>
                        </CardContent>
                    </Card>

                    <Card className="rounded-[2rem] border-none shadow-xl bg-gradient-to-br from-amber-500 to-orange-600 text-white overflow-hidden">
                        <CardHeader className="pb-2">
                            <CardTitle className="text-[10px] font-black uppercase tracking-widest text-white/80">In Pipeline</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <div className="text-3xl font-black tracking-tighter text-white font-mono">
                                {myRequests.filter(r => r.status === 'Pending' || r.status === 'HR_Verified').length}
                            </div>
                            <p className="text-[10px] font-bold text-white/80 mt-1 uppercase">Awaiting Authorization</p>
                        </CardContent>
                    </Card>

                    <Card className="rounded-[2rem] border-none shadow-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 overflow-hidden">
                        <CardHeader className="pb-2">
                            <CardTitle className="text-[10px] font-black uppercase tracking-widest text-rose-600">Unpaid Leaves (LWP)</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <div className="text-3xl font-black tracking-tighter text-rose-700 font-mono">
                                {staffLeaveLedger[0]?.lwpDays ?? 0} <span className="text-xs font-bold text-muted-foreground">days</span>
                            </div>
                            <p className="text-[10px] font-bold text-muted-foreground mt-1 uppercase">Loss of Pay Deductions</p>
                        </CardContent>
                    </Card>

                    <Card className="rounded-[2rem] border-none shadow-xl bg-slate-900 text-white overflow-hidden">
                        <CardHeader className="pb-2">
                            <CardTitle className="text-[10px] font-black uppercase tracking-widest text-amber-400">Total Leaves Taken</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <div className="text-3xl font-black tracking-tighter text-amber-400 font-mono">
                                {staffLeaveLedger[0]?.totalLeaves ?? myRequests.filter(r => r.status === 'Approved').length}
                            </div>
                            <p className="text-[10px] font-bold text-white/40 mt-1 uppercase">Approved absence days</p>
                        </CardContent>
                    </Card>
                </div>
            ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                    {(!isBranch || isAdmin) && (
                        <Card className="rounded-[2rem] border-none shadow-xl bg-amber-500 text-white overflow-hidden">
                            <CardHeader className="pb-2">
                                <CardTitle className="text-[10px] font-black uppercase tracking-widest text-white/80">Stage 1: HR Review</CardTitle>
                            </CardHeader>
                            <CardContent>
                                <div className="text-3xl font-black tracking-tighter text-white font-mono">{stage1Pending.length}</div>
                                <p className="text-[10px] font-bold text-white/80 mt-1 uppercase">Pending HR Verification</p>
                            </CardContent>
                        </Card>
                    )}

                    <Card className="rounded-[2rem] border-none shadow-xl bg-blue-600 text-white overflow-hidden">
                        <CardHeader className="pb-2">
                            <CardTitle className="text-[10px] font-black uppercase tracking-widest text-white/80">Stage 2: Branch Approval</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <div className="text-3xl font-black tracking-tighter text-white font-mono">{stage2Pending.length}</div>
                            <p className="text-[10px] font-bold text-white/80 mt-1 uppercase">Pending Branch Final Signoff</p>
                        </CardContent>
                    </Card>

                    <Card className="rounded-[2rem] border-none shadow-xl bg-white dark:bg-slate-900 overflow-hidden">
                        <CardHeader className="pb-2">
                            <CardTitle className="text-[10px] font-black uppercase tracking-widest text-green-600">Casual Leaves (CL)</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <div className="text-3xl font-black tracking-tighter text-green-700 font-mono">
                                {(leaveRequests || []).filter(r => r.status === 'Approved' && r.type === 'CL').length}
                            </div>
                            <p className="text-[10px] font-bold text-muted-foreground mt-1 uppercase">Authorized paid days</p>
                        </CardContent>
                    </Card>

                    <Card className="rounded-[2rem] border-none shadow-xl bg-white dark:bg-slate-900 overflow-hidden">
                        <CardHeader className="pb-2">
                            <CardTitle className="text-[10px] font-black uppercase tracking-widest text-blue-600">Medical Leaves (ML)</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <div className="text-3xl font-black tracking-tighter text-blue-700 font-mono">
                                {(leaveRequests || []).filter(r => r.status === 'Approved' && r.type === 'ML').length}
                            </div>
                            <p className="text-[10px] font-bold text-muted-foreground mt-1 uppercase">Medical certified</p>
                        </CardContent>
                    </Card>

                    <Card className="rounded-[2rem] border-none shadow-xl bg-slate-900 text-white overflow-hidden">
                        <CardHeader className="pb-2">
                            <CardTitle className="text-[10px] font-black uppercase tracking-widest text-amber-400">On Leave Today</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <div className="text-3xl font-black tracking-tighter text-amber-400 font-mono">{activeLeavesToday.length}</div>
                            <p className="text-[10px] font-bold text-white/40 mt-1 uppercase">Active absences today</p>
                        </CardContent>
                    </Card>
                </div>
            )}

            {/* Filter Controls Bar */}
            <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/80 dark:bg-slate-900/80 p-3.5 backdrop-blur-md shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[280px]">
                        <div className="relative flex-1 min-w-[200px] max-w-sm">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                            <Input 
                                placeholder="Search staff name, ID or reason..." 
                                className="pl-9 h-9 rounded-xl bg-slate-100/80 dark:bg-slate-800/80 border-none font-bold text-xs"
                                value={searchQuery}
                                onChange={e => setSearchQuery(e.target.value)}
                            />
                        </div>

                        <Select value={statusFilter} onValueChange={setStatusFilter}>
                            <SelectTrigger className="h-9 w-40 rounded-xl bg-slate-100/80 dark:bg-slate-800/80 border-none font-bold text-xs">
                                <SelectValue placeholder="Status" />
                            </SelectTrigger>
                            <SelectContent className="rounded-xl shadow-xl">
                                <SelectItem value="all" className="font-bold">All Statuses</SelectItem>
                                <SelectItem value="Pending" className="font-bold text-amber-600">Pending (Stage 1)</SelectItem>
                                <SelectItem value="HR_Verified" className="font-bold text-blue-600">HR Verified (Stage 2)</SelectItem>
                                <SelectItem value="Approved" className="font-bold text-green-600">Approved</SelectItem>
                                <SelectItem value="Rejected" className="font-bold text-red-600">Rejected</SelectItem>
                            </SelectContent>
                        </Select>

                        <Select value={typeFilter} onValueChange={setTypeFilter}>
                            <SelectTrigger className="h-9 w-36 rounded-xl bg-slate-100/80 dark:bg-slate-800/80 border-none font-bold text-xs">
                                <SelectValue placeholder="Classification" />
                            </SelectTrigger>
                            <SelectContent className="rounded-xl shadow-xl">
                                <SelectItem value="all" className="font-bold">All Categories</SelectItem>
                                <SelectItem value="CL" className="font-bold text-green-700">Casual (CL)</SelectItem>
                                <SelectItem value="ML" className="font-bold text-blue-700">Medical (ML)</SelectItem>
                                <SelectItem value="LWP" className="font-bold text-red-700">LWP (Unpaid)</SelectItem>
                                <SelectItem value="OD" className="font-bold text-purple-700">On Duty (OD)</SelectItem>
                                <SelectItem value="Unassigned" className="font-bold text-slate-500">Unassigned</SelectItem>
                            </SelectContent>
                        </Select>

                        {employeeGroups && employeeGroups.length > 0 && (
                            <Select value={groupFilter} onValueChange={setGroupFilter}>
                                <SelectTrigger className="h-9 w-36 rounded-xl bg-slate-100/80 dark:bg-slate-800/80 border-none font-bold text-xs">
                                    <SelectValue placeholder="Department" />
                                </SelectTrigger>
                                <SelectContent className="rounded-xl shadow-xl">
                                    <SelectItem value="all" className="font-bold">All Departments</SelectItem>
                                    {employeeGroups.map(g => (
                                        <SelectItem key={g.id} value={g.id} className="font-bold">{g.name}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        )}
                    </div>

                    <div className="flex items-center gap-2">
                        <Select value={String(selectedMonth)} onValueChange={v => setSelectedMonth(Number(v))}>
                            <SelectTrigger className="h-9 w-28 rounded-xl bg-slate-100/80 dark:bg-slate-800/80 border-none font-bold text-xs">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent className="rounded-xl shadow-xl">
                                {Array.from({ length: 12 }).map((_, i) => (
                                    <SelectItem key={i + 1} value={String(i + 1)} className="font-bold">
                                        {format(new Date(2026, i, 1), 'MMMM')}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>

                        <Select value={String(selectedYear)} onValueChange={v => setSelectedYear(Number(v))}>
                            <SelectTrigger className="h-9 w-24 rounded-xl bg-slate-100/80 dark:bg-slate-800/80 border-none font-bold text-xs">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent className="rounded-xl shadow-xl">
                                {[2025, 2026, 2027].map(y => (
                                    <SelectItem key={y} value={String(y)} className="font-bold">{y}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>

                        <Button 
                            variant="ghost" 
                            size="sm" 
                            className="h-9 rounded-xl text-xs font-bold text-muted-foreground hover:bg-muted/50 px-2.5"
                            onClick={resetFilters}
                        >
                            Reset
                        </Button>
                    </div>
                </div>
            </div>

            {/* Sticky Bulk Operations Banner */}
            {selectedRequestIds.size > 0 && (
                <div className="sticky top-4 z-30 bg-slate-900 text-white p-4 rounded-[2rem] shadow-2xl border border-slate-700 flex flex-wrap items-center justify-between gap-4 animate-in slide-in-from-top duration-300">
                    <div className="flex items-center gap-3">
                        <Badge className="bg-primary text-white font-black text-xs px-3 py-1">
                            {selectedRequestIds.size} Selected
                        </Badge>
                        <span className="text-xs font-bold text-slate-300">Choose batch action for selected requisitions:</span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <Button 
                            size="sm" 
                            className="rounded-xl font-black text-xs bg-green-600 hover:bg-green-700 text-white"
                            onClick={() => handleBulkApproval('Approved', 'CL')}
                            disabled={isBatchProcessing}
                        >
                            Final Approve Selected
                        </Button>
                        <Button 
                            size="sm" 
                            variant="outline" 
                            className="rounded-xl font-black text-xs text-red-400 border-red-800 hover:bg-red-950"
                            onClick={() => handleBulkApproval('Rejected')}
                            disabled={isBatchProcessing}
                        >
                            Reject Selected
                        </Button>
                        <Button 
                            size="sm" 
                            variant="ghost" 
                            className="rounded-xl font-bold text-xs text-slate-400 hover:bg-slate-800"
                            onClick={() => setSelectedRequestIds(new Set())}
                        >
                            Deselect All
                        </Button>
                    </div>
                </div>
            )}

            {/* Navigation Tabs */}
            <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full space-y-6">
                <div className="w-full overflow-x-auto no-scrollbar py-1">
                    <TabsList className="h-12 w-full bg-slate-100/90 dark:bg-slate-800/90 p-1.5 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between gap-1.5 backdrop-blur-md shadow-sm">
                        {(isHR || isAdmin) && !isBranch && (
                            <TabsTrigger 
                                value="stage1-hr" 
                                className="flex-1 min-w-[130px] flex items-center justify-center gap-2 h-9 px-3 rounded-xl text-xs font-black transition-all data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-amber-600 data-[state=active]:shadow-sm"
                            >
                                <UserCheck className="h-3.5 w-3.5 text-amber-500" />
                                <span>Stage 1: HR Review</span>
                                {stage1Pending.length > 0 && (
                                    <Badge variant="destructive" className="ml-1 h-5 px-1.5 font-black text-[10px] bg-amber-500 text-white animate-pulse">
                                        {stage1Pending.length}
                                    </Badge>
                                )}
                            </TabsTrigger>
                        )}
                        {(isAdmin || isBranch) && (
                            <TabsTrigger 
                                value="stage2-branch" 
                                className="flex-1 min-w-[130px] flex items-center justify-center gap-2 h-9 px-3 rounded-xl text-xs font-black transition-all data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-blue-600 data-[state=active]:shadow-sm"
                            >
                                <ShieldCheck className="h-3.5 w-3.5 text-blue-600" />
                                <span>Stage 2: Branch Approval</span>
                                {stage2Pending.length > 0 && (
                                    <Badge variant="destructive" className="ml-1 h-5 px-1.5 font-black text-[10px] bg-blue-600 text-white animate-pulse">
                                        {stage2Pending.length}
                                    </Badge>
                                )}
                            </TabsTrigger>
                        )}
                        {!isBranch && <TabsTrigger
                            value="my-requests" 
                            className="flex-1 min-w-[130px] flex items-center justify-center gap-2 h-9 px-3 rounded-xl text-xs font-black transition-all data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-primary data-[state=active]:shadow-sm"
                        >
                            <Clock className="h-3.5 w-3.5" />
                            <span>{isStaffSelfService ? 'My Applications' : 'My Requests'} ({myRequests.length})</span>
                        </TabsTrigger>}
                        <TabsTrigger 
                            value="staff-balances" 
                            className="flex-1 min-w-[130px] flex items-center justify-center gap-2 h-9 px-3 rounded-xl text-xs font-black transition-all data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-primary data-[state=active]:shadow-sm"
                        >
                            <Users className="h-3.5 w-3.5" />
                            <span>{isStaffSelfService ? 'My Quota & Balances' : 'Staff Quotas & Ledger'}</span>
                        </TabsTrigger>
                        <TabsTrigger 
                            value="history" 
                            className="flex-1 min-w-[130px] flex items-center justify-center gap-2 h-9 px-3 rounded-xl text-xs font-black transition-all data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-primary data-[state=active]:shadow-sm"
                        >
                            <History className="h-3.5 w-3.5" />
                            <span>{isStaffSelfService ? 'Past Approvals' : 'Audit History'} ({historyRequests.length})</span>
                        </TabsTrigger>
                        <TabsTrigger 
                            value="calendar" 
                            className="flex-1 min-w-[130px] flex items-center justify-center gap-2 h-9 px-3 rounded-xl text-xs font-black transition-all data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-primary data-[state=active]:shadow-sm"
                        >
                            <CalendarDays className="h-3.5 w-3.5" />
                            <span>Absence Calendar</span>
                        </TabsTrigger>
                        <TabsTrigger 
                            value="reports" 
                            className="flex-1 min-w-[130px] flex items-center justify-center gap-2 h-9 px-3 rounded-xl text-xs font-black transition-all data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-emerald-700 data-[state=active]:shadow-sm"
                        >
                            <BarChart3 className="h-3.5 w-3.5 text-emerald-600" />
                            <span>Leave Reports</span>
                        </TabsTrigger>
                    </TabsList>
                </div>

                <div className="pt-2">
                    {/* Stage 1: HR Verification Queue */}
                    {(isHR || isAdmin) && !isBranch && (
                        <TabsContent value="stage1-hr" className="m-0 focus-visible:ring-0">
                            <Card className="rounded-[3rem] border-none shadow-2xl overflow-hidden bg-white">
                                <CardHeader className="bg-amber-50/50 border-b py-6 px-10 flex flex-row items-center justify-between">
                                    <div>
                                        <CardTitle className="text-xl font-black text-amber-900 flex items-center gap-2">
                                            <UserCheck className="h-5 w-5 text-amber-600" />
                                            Stage 1: HR &amp; Payroll Officer Verification Desk
                                        </CardTitle>
                                        <CardDescription className="font-medium text-amber-700">
                                            Audit supporting evidence, classify leave category (CL/ML/LWP), attach HR remarks, and forward to the Branch Admin for final authorization.
                                        </CardDescription>
                                    </div>
                                    <div className="text-xs font-black text-amber-800 uppercase tracking-widest bg-amber-100 px-3 py-1.5 rounded-xl">
                                        {stage1Pending.length} Requisitions Awaiting HR Audit
                                    </div>
                                </CardHeader>
                                <CardContent className="p-0">
                                    <MultiTierLeaveTable 
                                        data={stage1Pending} 
                                        employees={employees} 
                                        stageMode="hr"
                                        onHRVerify={handleHRVerification}
                                        onFinalApprove={handleFinalApproval}
                                        onBranchOverride={handleBranchOverride}
                                        onReject={handleRejection}
                                        deleteRequest={deleteLeaveRequest} 
                                        getUserName={getUserName}
                                        selectedIds={selectedRequestIds}
                                        onToggleSelect={toggleSelectRequest}
                                        onToggleSelectAll={toggleSelectAll}
                                        canApprove={canApprove}
                                        isBranchAdmin={isAdmin || isBranch}
                                    />
                                </CardContent>
                            </Card>
                        </TabsContent>
                    )}

                    {/* Stage 2: Branch Final Authorization Queue */}
                    {(isAdmin || isBranch) && (
                        <TabsContent value="stage2-branch" className="m-0 focus-visible:ring-0">
                            <Card className="rounded-[3rem] border-none shadow-2xl overflow-hidden bg-white">
                                <CardHeader className="bg-blue-50/50 border-b py-6 px-10 flex flex-row items-center justify-between">
                                    <div>
                                        <CardTitle className="text-xl font-black text-blue-900 flex items-center gap-2">
                                            <ShieldCheck className="h-5 w-5 text-blue-600" />
                                            Stage 2: Branch Admin / Principal Approval Desk
                                        </CardTitle>
                                        <CardDescription className="font-medium text-blue-700">
                                            Requisitions verified by the HR &amp; Payroll Officer. Grant final institutional sanction to update registry and alert the staff member.
                                        </CardDescription>
                                    </div>
                                    <div className="text-xs font-black text-blue-800 uppercase tracking-widest bg-blue-100 px-3 py-1.5 rounded-xl">
                                        {branchDeskPending.length} Pending Branch Actions
                                    </div>
                                </CardHeader>
                                <CardContent className="p-0">
                                    <MultiTierLeaveTable 
                                        data={branchDeskPending}
                                        employees={employees} 
                                        stageMode="admin"
                                        onHRVerify={handleHRVerification}
                                        onFinalApprove={handleFinalApproval}
                                        onBranchOverride={handleBranchOverride}
                                        onReject={handleRejection}
                                        deleteRequest={deleteLeaveRequest} 
                                        getUserName={getUserName}
                                        selectedIds={selectedRequestIds}
                                        onToggleSelect={toggleSelectRequest}
                                        onToggleSelectAll={toggleSelectAll}
                                        canApprove={canApprove}
                                        isBranchAdmin={isAdmin || isBranch}
                                    />
                                </CardContent>
                            </Card>
                        </TabsContent>
                    )}

                    {/* My Requests Tab */}
                    {!isBranch && <TabsContent value="my-requests" className="m-0 focus-visible:ring-0">
                        <Card className="rounded-[3rem] border-none shadow-2xl overflow-hidden bg-white">
                            <CardHeader className="bg-muted/30 border-b py-6 px-10">
                                <CardTitle className="text-xl font-black text-slate-900 flex items-center gap-2">
                                    <Clock className="h-5 w-5 text-primary" />
                                    My Leave Applications &amp; Pipeline Timeline
                                </CardTitle>
                                <CardDescription className="font-medium">
                                    Real-time tracking: Application Submission &rarr; HR Verification &rarr; Institutional Admin Decision.
                                </CardDescription>
                            </CardHeader>
                            <CardContent className="p-0">
                                <MultiTierLeaveTable 
                                    data={myRequests} 
                                    employees={employees} 
                                    stageMode="my-requests"
                                    onHRVerify={handleHRVerification}
                                    onFinalApprove={handleFinalApproval}
                                    onReject={handleRejection}
                                    deleteRequest={deleteLeaveRequest} 
                                    getUserName={getUserName}
                                    selectedIds={selectedRequestIds}
                                    onToggleSelect={toggleSelectRequest}
                                    onToggleSelectAll={toggleSelectAll}
                                    canApprove={canApprove}
                                />
                            </CardContent>
                        </Card>
                    </TabsContent>}

                    {/* Audit History Tab */}
                    <TabsContent value="history" className="m-0 focus-visible:ring-0">
                        <Card className="rounded-[3rem] border-none shadow-2xl overflow-hidden bg-white">
                            <CardHeader className="bg-muted/30 border-b py-6 px-10 flex flex-row items-center justify-between">
                                <div>
                                    <CardTitle className="text-xl font-black text-slate-900">Assessed Leave Registry</CardTitle>
                                    <CardDescription className="font-medium">Historical audit trail of all classified and finalized leave cycles.</CardDescription>
                                </div>
                                <div className="text-xs font-black text-muted-foreground uppercase">
                                    {historyRequests.length} Archived Records
                                </div>
                            </CardHeader>
                            <CardContent className="p-0">
                                <MultiTierLeaveTable 
                                    data={historyRequests} 
                                    employees={employees} 
                                    stageMode="history"
                                    onHRVerify={handleHRVerification}
                                    onFinalApprove={handleFinalApproval}
                                    onReject={handleRejection}
                                    deleteRequest={deleteLeaveRequest} 
                                    getUserName={getUserName}
                                    selectedIds={selectedRequestIds}
                                    onToggleSelect={toggleSelectRequest}
                                    onToggleSelectAll={toggleSelectAll}
                                    canApprove={canApprove}
                                />
                            </CardContent>
                        </Card>
                    </TabsContent>

                    {/* Staff Balances Tab */}
                    <TabsContent value="staff-balances" className="m-0 focus-visible:ring-0">
                        <div className="space-y-6">
                            {/* Balance Dashboard KPIs */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                                <Card className="rounded-[2rem] border-none shadow-xl bg-white dark:bg-slate-900 overflow-hidden">
                                    <CardHeader className="pb-2">
                                        <CardTitle className="text-[10px] font-black uppercase tracking-widest text-green-600">Total CL Liability</CardTitle>
                                    </CardHeader>
                                    <CardContent>
                                        <div className="flex items-end justify-between">
                                            <div>
                                                <div className="text-3xl font-black tracking-tighter text-slate-900 dark:text-white font-mono">
                                                    {staffLeaveLedger.reduce((acc, item) => acc + item.remainingCl, 0)} <span className="text-sm text-muted-foreground font-bold">days</span>
                                                </div>
                                                <p className="text-[10px] font-bold text-muted-foreground mt-1 uppercase">Institutional CL Balance</p>
                                            </div>
                                            <div className="text-right">
                                                <div className="text-xs font-black text-green-600">Taken: {staffLeaveLedger.reduce((acc, item) => acc + item.clDays, 0)}</div>
                                            </div>
                                        </div>
                                    </CardContent>
                                </Card>

                                <Card className="rounded-[2rem] border-none shadow-xl bg-white dark:bg-slate-900 overflow-hidden">
                                    <CardHeader className="pb-2">
                                        <CardTitle className="text-[10px] font-black uppercase tracking-widest text-blue-600">Total ML Liability</CardTitle>
                                    </CardHeader>
                                    <CardContent>
                                        <div className="flex items-end justify-between">
                                            <div>
                                                <div className="text-3xl font-black tracking-tighter text-slate-900 dark:text-white font-mono">
                                                    {staffLeaveLedger.reduce((acc, item) => acc + item.remainingMl, 0)} <span className="text-sm text-muted-foreground font-bold">days</span>
                                                </div>
                                                <p className="text-[10px] font-bold text-muted-foreground mt-1 uppercase">Institutional ML Balance</p>
                                            </div>
                                            <div className="text-right">
                                                <div className="text-xs font-black text-blue-600">Taken: {staffLeaveLedger.reduce((acc, item) => acc + item.mlDays, 0)}</div>
                                            </div>
                                        </div>
                                    </CardContent>
                                </Card>

                                <Card className="rounded-[2rem] border-none shadow-xl bg-red-600 text-white overflow-hidden">
                                    <CardHeader className="pb-2">
                                        <CardTitle className="text-[10px] font-black uppercase tracking-widest text-white/80">Total LWP Taken</CardTitle>
                                    </CardHeader>
                                    <CardContent>
                                        <div className="text-3xl font-black tracking-tighter text-white font-mono">
                                            {staffLeaveLedger.reduce((acc, item) => acc + item.lwpDays, 0)} <span className="text-sm text-white/70 font-bold">days</span>
                                        </div>
                                        <p className="text-[10px] font-bold text-white/80 mt-1 uppercase">Unpaid Leaves Total</p>
                                    </CardContent>
                                </Card>

                                <Card className="rounded-[2rem] border-none shadow-xl bg-purple-600 text-white overflow-hidden">
                                    <CardHeader className="pb-2">
                                        <CardTitle className="text-[10px] font-black uppercase tracking-widest text-white/80">Total OD Taken</CardTitle>
                                    </CardHeader>
                                    <CardContent>
                                        <div className="text-3xl font-black tracking-tighter text-white font-mono">
                                            {staffLeaveLedger.reduce((acc, item) => acc + item.odDays, 0)} <span className="text-sm text-white/70 font-bold">days</span>
                                        </div>
                                        <p className="text-[10px] font-bold text-white/80 mt-1 uppercase">On Duty Absences</p>
                                    </CardContent>
                                </Card>
                            </div>

                        <Card className="rounded-[3rem] border-none shadow-2xl overflow-hidden bg-white">
                            <CardHeader className="bg-muted/30 border-b py-6 px-10 flex flex-row items-center justify-between flex-wrap gap-4">
                                <div>
                                    <CardTitle className="text-xl font-black text-slate-900">Institutional Leave Quota &amp; Balances</CardTitle>
                                    <CardDescription className="font-medium">Annual employee allocations (CL/ML), carried forward balances, and active leaves taken.</CardDescription>
                                </div>
                                <Button 
                                    variant="outline" 
                                    size="sm"
                                    onClick={handleExportQuotaExcel}
                                    className="rounded-2xl font-bold h-10 px-4 border-emerald-200 text-emerald-700 bg-emerald-50/50 hover:bg-emerald-100 shadow-sm gap-2"
                                >
                                    <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
                                    Export Quota Ledger (XLSX)
                                </Button>
                            </CardHeader>
                            <CardContent className="p-0">
                                <Table>
                                    <TableHeader className="bg-muted/50 border-none">
                                        <TableRow className="border-none text-[10px] font-black uppercase tracking-widest">
                                            <TableHead className="pl-10 py-4">Staff Member</TableHead>
                                            <TableHead>Department / Group</TableHead>
                                            <TableHead className="text-center text-green-700">CL Taken</TableHead>
                                            <TableHead className="text-center text-green-700">CL Balance</TableHead>
                                            <TableHead className="text-center text-blue-700">ML Taken</TableHead>
                                            <TableHead className="text-center text-blue-700">ML Balance</TableHead>
                                            <TableHead className="text-center text-red-700">LWP (Unpaid)</TableHead>
                                            <TableHead className="text-center text-purple-700">OD Days</TableHead>
                                            <TableHead className="text-center font-black">Total Leaves</TableHead>
                                            <TableHead className="text-right pr-10">{isStaffSelfService ? 'Action' : 'Manage & Grant'}</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {staffLeaveLedger.map((item) => (
                                            <TableRow key={item.employee.id} className="border-muted/50 hover:bg-muted/5 transition-colors">
                                                <TableCell className="pl-10 py-5">
                                                    <div className="font-black text-sm text-slate-900">{item.employee.name}</div>
                                                    <div className="text-[10px] font-bold text-muted-foreground uppercase">{item.employee.designation}</div>
                                                </TableCell>
                                                <TableCell className="text-xs font-bold text-slate-600">
                                                    {item.employee.groupId ? (employeeGroups.find(g => g.id === item.employee.groupId)?.name || 'Default') : 'General'}
                                                </TableCell>
                                                <TableCell className="text-center font-mono font-bold text-green-700">
                                                    <Badge variant="outline" className="bg-green-50 border-green-200 text-green-800 font-bold">
                                                        {item.clDays} d
                                                    </Badge>
                                                </TableCell>
                                                <TableCell className="text-center font-mono">
                                                    <div className="flex flex-col items-center min-w-[90px] gap-1 mx-auto max-w-[120px]">
                                                        <div className="flex items-center justify-between w-full text-[11px] font-mono font-bold text-green-800">
                                                            <span>{item.remainingCl} left</span>
                                                            <span className="text-[9px] text-muted-foreground font-medium">/{item.allowedCl}</span>
                                                        </div>
                                                        <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                                                            <div 
                                                                className={cn(
                                                                    "h-full rounded-full transition-all duration-300",
                                                                    (item.remainingCl / (item.allowedCl || 1)) > 0.4 ? "bg-emerald-500" :
                                                                    (item.remainingCl / (item.allowedCl || 1)) > 0.15 ? "bg-amber-500" : "bg-red-500"
                                                                )}
                                                                style={{ width: `${Math.min(100, Math.max(0, (item.remainingCl / (item.allowedCl || 1)) * 100))}%` }}
                                                            />
                                                        </div>
                                                        {item.carriedForward > 0 && (
                                                            <span className="text-[8px] font-bold text-purple-600">(+{item.carriedForward} c/f)</span>
                                                        )}
                                                    </div>
                                                </TableCell>
                                                <TableCell className="text-center font-mono font-bold text-blue-700">
                                                    <Badge variant="outline" className="bg-blue-50 border-blue-200 text-blue-800 font-bold">
                                                        {item.mlDays} d
                                                    </Badge>
                                                </TableCell>
                                                <TableCell className="text-center font-mono">
                                                    <div className="flex flex-col items-center min-w-[90px] gap-1 mx-auto max-w-[120px]">
                                                        <div className="flex items-center justify-between w-full text-[11px] font-mono font-bold text-blue-800">
                                                            <span>{item.remainingMl} left</span>
                                                            <span className="text-[9px] text-muted-foreground font-medium">/{item.allowedMl}</span>
                                                        </div>
                                                        <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                                                            <div 
                                                                className={cn(
                                                                    "h-full rounded-full transition-all duration-300",
                                                                    (item.remainingMl / (item.allowedMl || 1)) > 0.4 ? "bg-blue-500" :
                                                                    (item.remainingMl / (item.allowedMl || 1)) > 0.15 ? "bg-amber-500" : "bg-red-500"
                                                                )}
                                                                style={{ width: `${Math.min(100, Math.max(0, (item.remainingMl / (item.allowedMl || 1)) * 100))}%` }}
                                                            />
                                                        </div>
                                                    </div>
                                                </TableCell>
                                                <TableCell className="text-center font-mono font-bold text-red-600">
                                                    {item.lwpDays > 0 ? (
                                                        <Badge variant="destructive" className="font-bold">
                                                            {item.lwpDays} d
                                                        </Badge>
                                                    ) : (
                                                        <span className="opacity-30">0</span>
                                                    )}
                                                </TableCell>
                                                <TableCell className="text-center font-mono font-bold text-purple-700">
                                                    {item.odDays} d
                                                </TableCell>
                                                <TableCell className="text-center font-mono font-black text-slate-900">
                                                    {item.totalLeaves} days
                                                </TableCell>
                                                <TableCell className="text-right pr-10">
                                                    <div className="flex items-center justify-end gap-1.5">
                                                        {!isStaffSelfService && (
                                                            <>
                                                                <SetLeaveBalanceDialog
                                                                    initialEmployeeId={item.employee.id}
                                                                    triggerButton={
                                                                        <Button size="sm" variant="outline" className="rounded-xl h-8 px-2 text-[10px] font-bold border-indigo-200 text-indigo-700 bg-indigo-50/50 hover:bg-indigo-100 gap-1">
                                                                            <Sliders className="h-3 w-3" /> Quota
                                                                        </Button>
                                                                    }
                                                                />
                                                                <AddHistoricalLeaveDialog
                                                                    initialEmployeeId={item.employee.id}
                                                                    triggerButton={
                                                                        <Button size="sm" variant="outline" className="rounded-xl h-8 px-2 text-[10px] font-bold border-amber-200 text-amber-800 bg-amber-50/50 hover:bg-amber-100 gap-1">
                                                                            <History className="h-3 w-3" /> Past
                                                                        </Button>
                                                                    }
                                                                />
                                                            </>
                                                        )}
                                                        <RequestLeaveDialog 
                                                            triggerButton={
                                                                <Button size="sm" className="rounded-xl h-8 px-3 text-xs font-bold bg-primary text-white hover:bg-primary/90 gap-1">
                                                                    <PlusCircle className="h-3.5 w-3.5" /> Apply
                                                                </Button>
                                                            }
                                                        />
                                                    </div>
                                                </TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            </CardContent>
                        </Card>
                        </div>
                    </TabsContent>

                    {/* Interactive Absence Calendar View */}
                    <TabsContent value="calendar" className="m-0 focus-visible:ring-0">
                        <Card className="rounded-[3rem] border-none shadow-2xl overflow-hidden bg-white p-8 space-y-6">
                            <div className="flex flex-wrap items-center justify-between gap-4 border-b pb-6">
                                <div>
                                    <div className="flex items-center gap-2 text-[10px] font-black uppercase text-muted-foreground tracking-widest">
                                        <CalendarDays className="h-3.5 w-3.5 text-primary" />
                                        <span>INSTITUTIONAL ATTENDANCE TIMELINE</span>
                                    </div>
                                    <h3 className="text-2xl font-black tracking-tight text-slate-900 mt-1">
                                        {format(new Date(selectedYear, selectedMonth - 1, 1), 'MMMM yyyy')} Absence Calendar
                                    </h3>
                                    <p className="text-xs font-medium text-muted-foreground mt-0.5">
                                        Overview of staff on approved leave across all departments for {format(new Date(selectedYear, selectedMonth - 1, 1), 'MMMM yyyy')}.
                                    </p>
                                </div>
                                <div className="flex items-center gap-2 flex-wrap">
                                    <Badge className="bg-emerald-100 text-emerald-800 border-none font-bold text-xs px-3 py-1">CL = Casual</Badge>
                                    <Badge className="bg-blue-100 text-blue-800 border-none font-bold text-xs px-3 py-1">ML = Medical</Badge>
                                    <Badge className="bg-red-100 text-red-800 border-none font-bold text-xs px-3 py-1">LWP = Unpaid</Badge>
                                    <Badge className="bg-purple-100 text-purple-800 border-none font-bold text-xs px-3 py-1">OD = On Duty</Badge>
                                </div>
                            </div>

                            {/* Calendar Grid */}
                            <div className="grid grid-cols-7 gap-2">
                                {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((dayName, idx) => (
                                    <div key={dayName} className={cn("text-center py-2 text-xs font-black uppercase tracking-wider rounded-xl", idx === 0 ? "text-red-500 bg-red-50/50" : "text-slate-600 bg-slate-50")}>
                                        {dayName}
                                    </div>
                                ))}

                                {/* Leading blank cells for day offset */}
                                {calendarDays.length > 0 && Array.from({ length: getDay(calendarDays[0]) }).map((_, i) => (
                                    <div key={`blank-${i}`} className="min-h-[110px] rounded-2xl bg-muted/10 border border-dashed border-muted/30 p-2 opacity-30" />
                                ))}

                                {calendarDays.map((date: Date) => {
                                    const leavesOnDay = getLeavesForDate(date);
                                    const isCurrentDay = isSameDay(date, new Date());
                                    const isSunday = getDay(date) === 0;

                                    return (
                                        <div 
                                            key={date.toISOString()} 
                                            className={cn(
                                                "min-h-[110px] rounded-2xl border p-2.5 flex flex-col justify-between transition-all",
                                                isCurrentDay ? "border-primary bg-primary/5 ring-2 ring-primary/20 shadow-md" : 
                                                isSunday ? "bg-red-50/20 border-red-100" :
                                                "bg-white border-slate-100 hover:border-slate-300 hover:shadow-sm"
                                            )}
                                        >
                                            <div className="flex items-center justify-between">
                                                <span className={cn(
                                                    "text-xs font-black rounded-full h-6 w-6 flex items-center justify-center font-mono",
                                                    isCurrentDay ? "bg-primary text-white" : 
                                                    isSunday ? "text-red-500" : "text-slate-700"
                                                )}>
                                                    {format(date, 'd')}
                                                </span>
                                                {leavesOnDay.length > 0 && (
                                                    <Badge className="h-4 px-1 text-[9px] font-black bg-amber-500 text-white border-none">
                                                        {leavesOnDay.length} {leavesOnDay.length === 1 ? 'leave' : 'leaves'}
                                                    </Badge>
                                                )}
                                            </div>

                                            <div className="mt-2 space-y-1 overflow-y-auto max-h-[70px]">
                                                {leavesOnDay.map((lr) => {
                                                    const emp = getEmployee(lr.employeeId);
                                                    const badgeColor = 
                                                        lr.type === 'CL' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' :
                                                        lr.type === 'ML' ? 'bg-blue-50 text-blue-700 border-blue-200' :
                                                        lr.type === 'LWP' ? 'bg-red-50 text-red-700 border-red-200' :
                                                        'bg-purple-50 text-purple-700 border-purple-200';

                                                    return (
                                                        <div 
                                                            key={lr.id} 
                                                            className={cn("text-[9px] font-bold px-1.5 py-0.5 rounded-lg border truncate flex items-center justify-between gap-1", badgeColor)}
                                                            title={`${emp?.name || 'Staff'}: ${lr.type} (${lr.reason || 'No reason specified'})`}
                                                        >
                                                            <span className="truncate">{emp?.name || 'Staff'}</span>
                                                            <span className="shrink-0 font-mono font-black">{lr.type}</span>
                                                        </div>
                                                    );
                                                })}
                                                {leavesOnDay.length === 0 && (
                                                    <div className="text-[9px] text-muted-foreground/30 font-medium italic text-center pt-2">
                                                        No absences
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </Card>
                    </TabsContent>

                    {/* Leave Reports & Analytics Center */}
                    <TabsContent value="reports" className="m-0 focus-visible:ring-0 space-y-6">
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                            {[
                                { id: 'register' as const, title: 'Leave Register & Audit', desc: 'Complete filtered leave application log with HR & branch remarks.', icon: FileText, accent: 'border-l-slate-900' },
                                { id: 'quotas' as const, title: 'Staff Quota & Balances', desc: 'CL, ML, LWP, and OD entitlements vs used & remaining balance.', icon: Users, accent: 'border-l-emerald-600' },
                                { id: 'payroll-lwp' as const, title: 'Monthly Payroll LWP', desc: `Approved leave & unpaid LWP deduction summary for ${format(new Date(selectedYear, selectedMonth - 1, 1), 'MMM yyyy')}.`, icon: BarChart3, accent: 'border-l-rose-600' },
                                { id: 'department' as const, title: 'Department Utilization', desc: 'Department-wise staff strength, requests, and absence days.', icon: Layers, accent: 'border-l-indigo-600' },
                            ].map((item) => {
                                const Icon = item.icon;
                                const isActive = activeLeaveReport === item.id;
                                return (
                                    <button
                                        key={item.id}
                                        type="button"
                                        onClick={() => setActiveLeaveReport(item.id)}
                                        className={cn(
                                            'text-left rounded-2xl border border-l-4 p-4 transition-all bg-white dark:bg-slate-900 shadow-xs hover:shadow-md',
                                            item.accent,
                                            isActive ? 'ring-2 ring-emerald-500 border-emerald-500' : 'border-slate-200 dark:border-slate-800'
                                        )}
                                    >
                                        <div className="flex items-center justify-between mb-1.5">
                                            <span className="text-xs font-black text-slate-900 dark:text-white">{item.title}</span>
                                            <Icon className="h-4 w-4 text-slate-500" />
                                        </div>
                                        <p className="text-[11px] text-slate-500 leading-relaxed">{item.desc}</p>
                                    </button>
                                );
                            })}
                        </div>

                        <Card className="rounded-3xl border border-slate-200/90 dark:border-slate-800 shadow-xl overflow-hidden bg-white dark:bg-slate-900">
                            <CardHeader className="p-6 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/70 flex flex-col md:flex-row md:items-center justify-between gap-4">
                                <div>
                                    <div className="flex items-center gap-2 mb-1">
                                        <Badge className="bg-slate-900 text-emerald-300 text-[9px] font-black uppercase tracking-widest border-none">
                                            Institutional Leave Report
                                        </Badge>
                                        <Badge variant="outline" className="text-[10px] font-bold">
                                            {leaveReportDataset.rows.length} Record{leaveReportDataset.rows.length === 1 ? '' : 's'}
                                        </Badge>
                                    </div>
                                    <CardTitle className="text-lg font-black text-slate-900 dark:text-white">
                                        {leaveReportDataset.title}
                                    </CardTitle>
                                    <CardDescription className="text-xs mt-0.5">
                                        {leaveReportDataset.subtitle}
                                    </CardDescription>
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        onClick={() => window.print()}
                                        className="h-9 px-3 rounded-xl font-bold text-xs gap-1.5"
                                    >
                                        <FileText className="h-3.5 w-3.5" /> Print
                                    </Button>
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        onClick={handleExportActiveLeaveReportExcel}
                                        className="h-9 px-3 rounded-xl font-bold text-xs border-emerald-300 text-emerald-800 bg-emerald-50 hover:bg-emerald-100 gap-1.5"
                                    >
                                        <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" /> Export Excel
                                    </Button>
                                    <Button
                                        type="button"
                                        size="sm"
                                        onClick={handleExportActiveLeaveReportPdf}
                                        className="h-9 px-3.5 rounded-xl font-bold text-xs bg-slate-900 hover:bg-slate-800 text-white gap-1.5"
                                    >
                                        <Download className="h-3.5 w-3.5" /> Download PDF
                                    </Button>
                                </div>
                            </CardHeader>
                            <CardContent className="p-0 overflow-x-auto max-h-[560px] overflow-y-auto">
                                <Table>
                                    <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 border-b">
                                        <TableRow className="border-none">
                                            {leaveReportDataset.headers.map((h, i) => (
                                                <TableHead key={i} className="text-[10px] font-black uppercase tracking-wider text-slate-700 dark:text-slate-200 py-3 whitespace-nowrap">
                                                    {h}
                                                </TableHead>
                                            ))}
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {leaveReportDataset.rows.length > 0 ? (
                                            leaveReportDataset.rows.map((row, rIdx) => (
                                                <TableRow key={rIdx} className={cn('hover:bg-emerald-50/40 border-b border-slate-100 dark:border-slate-800', rIdx % 2 === 1 && 'bg-slate-50/40 dark:bg-slate-900/40')}>
                                                    {row.map((cell, cIdx) => {
                                                        const str = String(cell ?? '');
                                                        const isStatusBadge = ['Approved', 'Pending', 'Rejected', 'Full Pay'].includes(str);
                                                        return (
                                                            <TableCell key={cIdx} className="text-xs py-2.5 whitespace-nowrap font-medium">
                                                                {isStatusBadge ? (
                                                                    <Badge className={cn(
                                                                        'text-[9px] font-black uppercase border-none',
                                                                        str === 'Approved' || str === 'Full Pay' ? 'bg-emerald-100 text-emerald-800' :
                                                                        str === 'Pending' ? 'bg-amber-100 text-amber-800' :
                                                                        'bg-rose-100 text-rose-800'
                                                                    )}>
                                                                        {str}
                                                                    </Badge>
                                                                ) : typeof cell === 'number' ? (
                                                                    <span className="font-mono tabular-nums font-bold">{cell}</span>
                                                                ) : (
                                                                    <span>{str || '—'}</span>
                                                                )}
                                                            </TableCell>
                                                        );
                                                    })}
                                                </TableRow>
                                            ))
                                        ) : (
                                            <TableRow>
                                                <TableCell colSpan={leaveReportDataset.headers.length} className="h-40 text-center text-xs text-slate-500">
                                                    No records found for this report and filter selection.
                                                </TableCell>
                                            </TableRow>
                                        )}
                                    </TableBody>
                                </Table>
                            </CardContent>
                        </Card>
                    </TabsContent>
                </div>
            </Tabs>
        </div>
    );
}

// Multi-Tier Leave Table Component
function MultiTierLeaveTable({ 
    data, 
    employees, 
    stageMode,
    onHRVerify,
    onFinalApprove,
    onBranchOverride,
    onReject,
    deleteRequest, 
    getUserName,
    selectedIds,
    onToggleSelect,
    onToggleSelectAll,
    canApprove,
    isBranchAdmin
}: { 
    data: LeaveRequest[], 
    employees: Employee[], 
    stageMode: 'hr' | 'admin' | 'my-requests' | 'history',
    onHRVerify: (id: string, type: string, hrRemarks: string) => Promise<void>,
    onFinalApprove: (id: string, branchRemarks: string) => Promise<void>,
    onBranchOverride?: (id: string, reason: string) => Promise<void>,
    onReject: (id: string, reason: string) => Promise<void>,
    deleteRequest: (id: string) => Promise<void>, 
    getUserName: (uid: string) => string,
    selectedIds: Set<string>,
    onToggleSelect: (id: string) => void,
    onToggleSelectAll: () => void,
    canApprove: boolean,
    isBranchAdmin?: boolean
}) {
    if (data.length === 0) {
        return (
            <div className="h-64 flex flex-col items-center justify-center text-muted-foreground opacity-50 p-20 text-center">
                <AlertCircle className="h-12 w-12 mb-4 text-slate-400" />
                <p className="font-black uppercase text-xs tracking-widest leading-relaxed">
                    {stageMode === 'hr' ? 'No requisitions currently awaiting HR verification.' :
                     stageMode === 'admin' ? 'No verified applications awaiting final administration approval.' :
                     stageMode === 'my-requests' ? 'You have no active leave submissions.' :
                     'No matching records found in registry.'}
                </p>
            </div>
        );
    }

    const allSelected = data.length > 0 && selectedIds.size === data.length;

    return (
        <Table>
            <TableHeader className="bg-muted/50 border-none">
                <TableRow className="border-none text-[10px] font-black uppercase tracking-widest py-4">
                    {canApprove && stageMode !== 'my-requests' && (
                        <TableHead className="w-10 pl-6">
                            <Checkbox 
                                checked={allSelected} 
                                onCheckedChange={onToggleSelectAll} 
                            />
                        </TableHead>
                    )}
                    <TableHead className={cn("text-[10px] font-black uppercase tracking-widest py-4", (!canApprove || stageMode === 'my-requests') && "pl-10")}>Staff Member</TableHead>
                    <TableHead className="text-[10px] font-black uppercase tracking-widest">Duration &amp; Days</TableHead>
                    <TableHead className="text-[10px] font-black uppercase tracking-widest">Classification</TableHead>
                    <TableHead className="text-[10px] font-black uppercase tracking-widest">Audit Trail &amp; Verification</TableHead>
                    <TableHead className="text-[10px] font-black uppercase tracking-widest text-center">Workflow Pipeline</TableHead>
                    <TableHead className="text-right pr-10 text-[10px] font-black uppercase tracking-widest">Audit Actions</TableHead>
                </TableRow>
            </TableHeader>
            <TableBody>
                {data.map((r) => {
                    const emp = employees.find(e => e.id === r.employeeId);
                    const isChecked = selectedIds.has(r.id);

                    let daysCount = 1;
                    let periodSpanDays = 1;
                    try {
                        const start = safeParseDate(r.startDate);
                        const end = safeParseDate(r.endDate);
                        periodSpanDays = (start && end) ? Math.max(1, differenceInCalendarDays(end, start) + 1) : 1;
                        daysCount = (r.leaveCount !== undefined && Number(r.leaveCount) > 0)
                            ? Number(r.leaveCount)
                            : (r.daysCount !== undefined && Number(r.daysCount) > 0)
                            ? Number(r.daysCount)
                            : periodSpanDays;
                    } catch (e) {
                        daysCount = (r.leaveCount !== undefined && Number(r.leaveCount) > 0)
                            ? Number(r.leaveCount)
                            : (r.daysCount !== undefined && Number(r.daysCount) > 0)
                            ? Number(r.daysCount)
                            : 1;
                    }
                    
                    return (
                        <TableRow key={r.id} className={cn("border-muted/50 hover:bg-muted/5 transition-colors", isChecked && "bg-primary/5")}>
                            {canApprove && stageMode !== 'my-requests' && (
                                <TableCell className="pl-6">
                                    <Checkbox 
                                        checked={isChecked} 
                                        onCheckedChange={() => onToggleSelect(r.id)} 
                                    />
                                </TableCell>
                            )}
                            <TableCell className={cn("py-5", (!canApprove || stageMode === 'my-requests') && "pl-10")}>
                                <div className="flex items-center gap-2">
                                    <span className="font-black text-sm uppercase tracking-tight text-slate-900">{r.staffSnapshot?.name || emp?.name || 'Unknown Staff'}</span>
                                    {r.isHistorical && (
                                        <Badge variant="outline" className="bg-amber-50 text-amber-800 border-amber-300 text-[8px] font-black uppercase px-1.5 py-0.5 rounded-md">
                                            🏛️ Legacy / Past
                                        </Badge>
                                    )}
                                </div>
                                <div className="text-[9px] font-bold text-muted-foreground uppercase">
                                    {r.staffSnapshot?.designation || emp?.designation} • ID: {r.staffSnapshot?.staffId || emp?.biometricId || emp?.employeeId || emp?.id?.slice(0, 6)}
                                    {r.staffSnapshot?.srNo !== undefined && ` • Staff No. ${r.staffSnapshot.srNo}`}
                                    {r.academicYear && ` • Session: ${r.academicYear}`}
                                </div>
                                {r.salarySnapshot && (
                                    <div className="mt-1 rounded-lg border border-emerald-200 bg-emerald-50 p-2 text-left">
                                        <p className="text-[9px] font-black uppercase text-emerald-800">
                                            Approved salary • {Number(r.salarySnapshot.year) && Number(r.salarySnapshot.month)
                                                ? safeFormatDate(new Date(Number(r.salarySnapshot.year), Number(r.salarySnapshot.month) - 1, 1), 'MMM yyyy')
                                                : 'Current Session'}
                                        </p>
                                        <p className="mt-1 text-[9px] font-medium text-slate-700">
                                            {r.salarySnapshot.payableDays !== undefined && r.salarySnapshot.totalDays !== undefined &&
                                                `Payable days: ${r.salarySnapshot.payableDays}/${r.salarySnapshot.totalDays} • `}
                                            Base ₹{Number(r.salarySnapshot.baseAmount ?? r.salarySnapshot.basicSalary ?? 0).toLocaleString('en-IN')}
                                            {' • HRA ₹'}{Number(r.salarySnapshot.hra ?? 0).toLocaleString('en-IN')}
                                            {' • DA ₹'}{Number(r.salarySnapshot.da ?? 0).toLocaleString('en-IN')}
                                            {' • Medical ₹'}{Number(r.salarySnapshot.medicalAllowance ?? 0).toLocaleString('en-IN')}
                                            {' • Other earnings ₹'}{Number(r.salarySnapshot.otherAllowances ?? 0).toLocaleString('en-IN')}
                                        </p>
                                        {(r.salarySnapshot.earnings || []).map((earning, index) => (
                                            <p key={`earning-${index}`} className="text-[9px] text-slate-700">
                                                {earning.name}: ₹{Number(earning.amount).toLocaleString('en-IN')}
                                            </p>
                                        ))}
                                        <p className="mt-1 text-[9px] font-bold text-slate-700">
                                            Gross ₹{Number(r.salarySnapshot.grossSalary ?? 0).toLocaleString('en-IN')}
                                        </p>
                                        <p className="text-[9px] text-slate-700">
                                            EPF ₹{Number(r.salarySnapshot.epfDeduction ?? 0).toLocaleString('en-IN')}
                                            {' • ESI ₹'}{Number(r.salarySnapshot.esiDeduction ?? 0).toLocaleString('en-IN')}
                                            {' • TDS ₹'}{Number(r.salarySnapshot.tdsDeduction ?? 0).toLocaleString('en-IN')}
                                            {' • Tax ₹'}{Number(r.salarySnapshot.professionalTax ?? 0).toLocaleString('en-IN')}
                                            {' • Advance ₹'}{Number(r.salarySnapshot.advanceDeduction ?? 0).toLocaleString('en-IN')}
                                            {' • Recovery ₹'}{Number(r.salarySnapshot.recovery ?? 0).toLocaleString('en-IN')}
                                            {' • Other deductions ₹'}{Number(r.salarySnapshot.otherDeductions ?? 0).toLocaleString('en-IN')}
                                        </p>
                                        {(r.salarySnapshot.deductions || []).map((deduction, index) => (
                                            <p key={`deduction-${index}`} className="text-[9px] text-slate-700">
                                                {deduction.name}: ₹{Number(deduction.amount).toLocaleString('en-IN')}
                                            </p>
                                        ))}
                                        <p className="text-[9px] text-slate-700">
                                            Employer EPF ₹{Number(r.salarySnapshot.employerEpf ?? 0).toLocaleString('en-IN')}
                                            {' • Employer ESI ₹'}{Number(r.salarySnapshot.employerEsi ?? 0).toLocaleString('en-IN')}
                                        </p>
                                        <p className="mt-1 text-[10px] font-black text-emerald-800">
                                            Total deductions ₹{Number(r.salarySnapshot.totalDeductions ?? 0).toLocaleString('en-IN')}
                                            {' • Net payable ₹'}{Number(r.salarySnapshot.netPayable).toLocaleString('en-IN')}
                                        </p>
                                    </div>
                                )}
                            </TableCell>
                            <TableCell className="font-bold text-xs">
                                <div className="flex items-center gap-1 text-slate-900">
                                    <span>{safeFormatDate(r.startDate, 'dd MMM')}</span>
                                    <ChevronRight className="h-3 w-3 opacity-30" />
                                    <span>{safeFormatDate(r.endDate, 'dd MMM, yy')}</span>
                                </div>
                                <div className="flex items-center gap-1.5 mt-0.5">
                                    <span className="text-[9px] font-black uppercase text-primary tracking-tight">({daysCount} {daysCount === 1 ? 'Day' : 'Days'})</span>
                                    {r.leaveCount !== undefined && periodSpanDays !== daysCount && (
                                        <span className="text-[8px] font-bold text-muted-foreground uppercase">({periodSpanDays}d span)</span>
                                    )}
                                </div>
                            </TableCell>
                            <TableCell>
                                <Badge variant="outline" className={cn(
                                    "font-black text-[10px] uppercase h-6 px-3 border-2 shadow-inner",
                                    r.type === 'CL' ? "border-green-200 text-green-700 bg-green-50" :
                                    r.type === 'ML' ? "border-blue-200 text-blue-700 bg-blue-50" :
                                    r.type === 'LWP' ? "border-red-200 text-red-700 bg-red-50" :
                                    r.type === 'OD' ? "border-purple-200 text-purple-700 bg-purple-50" :
                                    "border-slate-200 text-slate-500 bg-slate-50"
                                )}>
                                    {r.type}
                                </Badge>
                            </TableCell>
                            <TableCell className="max-w-[260px]">
                                <div className="space-y-1">
                                    <div className="flex items-center gap-2">
                                        <p className="text-xs font-medium text-slate-600 italic truncate" title={r.reason}>"{r.reason}"</p>
                                        {r.proofs && r.proofs.length > 0 && (
                                            <Popover>
                                                <PopoverTrigger asChild>
                                                    <Button variant="ghost" size="sm" className="h-6 w-6 rounded-lg bg-primary/5 hover:bg-primary/10 text-primary border p-0 shrink-0">
                                                        <FileSearch className="h-3 w-3" />
                                                    </Button>
                                                </PopoverTrigger>
                                                <PopoverContent className="w-80 rounded-[2rem] shadow-2xl border-primary/10 p-6 bg-white">
                                                    <div className="space-y-4">
                                                        <div className="space-y-1">
                                                            <h4 className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Evidence Journal</h4>
                                                            <p className="text-xs font-bold text-primary">{emp?.name}'s Attachments</p>
                                                        </div>
                                                        <div className="grid grid-cols-3 gap-2">
                                                            {r.proofs.map((p: any, i: number) => {
                                                                const pdf = isPdf(p.dataUrl, p.fileName, p.fileType);
                                                                return (
                                                                    <button key={i} className="relative group rounded-xl overflow-hidden border bg-muted aspect-square shadow-sm" onClick={() => openDocument(p.dataUrl)}>
                                                                        {pdf ? (
                                                                            <div className="w-full h-full flex flex-col items-center justify-center">
                                                                                <FileText className="h-6 w-6 text-primary/40" />
                                                                                <span className="text-[7px] font-black uppercase mt-1 px-1 truncate w-full text-center">PDF</span>
                                                                            </div>
                                                                        ) : (
                                                                            <Image src={p.dataUrl} alt="Doc" fill className="object-cover group-hover:scale-110 transition-transform duration-500" />
                                                                        )}
                                                                    </button>
                                                                );
                                                            })}
                                                        </div>
                                                    </div>
                                                </PopoverContent>
                                            </Popover>
                                        )}
                                    </div>
                                    {r.hrRemarks && (
                                        <div className="text-[10px] font-bold text-amber-800 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200">
                                            HR Note: {r.hrRemarks}
                                        </div>
                                    )}
                                    {r.rejectionReason && (
                                        <div className="text-[10px] font-bold text-red-700 bg-red-50 px-2 py-0.5 rounded-md border border-red-200">
                                            Declined Reason: {r.rejectionReason}
                                        </div>
                                    )}
                                </div>
                            </TableCell>
                            <TableCell className="text-center">
                                {r.status === 'Approved' ? (
                                    <div className="flex flex-col items-center gap-0.5">
                                        <Badge className={cn("text-white font-black text-[9px] uppercase px-2 py-0.5", r.isOverriddenByBranch ? "bg-amber-600 shadow-sm" : "bg-green-600")}>
                                            {r.isOverriddenByBranch ? '⚡ Branch Override' : '✓ Approved (Final)'}
                                        </Badge>
                                        {r.branchOverrideBy && (
                                            <span className="text-[8px] font-bold text-amber-700 dark:text-amber-400">by {r.branchOverrideBy}</span>
                                        )}
                                    </div>
                                ) : r.status === 'Rejected' ? (
                                    <Badge variant="destructive" className="font-black text-[9px] uppercase px-2 py-0.5">
                                        ✕ Declined
                                    </Badge>
                                ) : r.status === 'HR_Verified' || r.stage === 'Branch_Review' ? (
                                    <Badge className="bg-blue-600 text-white font-black text-[9px] uppercase px-2 py-0.5 animate-pulse">
                                        Stage 2: Pending Branch
                                    </Badge>
                                ) : (
                                    <Badge className="bg-amber-500 text-white font-black text-[9px] uppercase px-2 py-0.5">
                                        Stage 1: Pending HR
                                    </Badge>
                                )}
                            </TableCell>
                            <TableCell className="text-right pr-10">
                                <div className="flex items-center justify-end gap-2">
                                    {/* Stage 1 Actions */}
                                    {(stageMode === 'hr' || (isBranchAdmin && (r.status === 'Pending' || r.stage === 'HR_Review'))) && (
                                        <>
                                            {stageMode === 'hr' && <HRVerifyDialog leave={r} emp={emp} onVerify={onHRVerify} />}
                                            {isBranchAdmin && onBranchOverride && (
                                                <BranchOverrideDialog leave={r} emp={emp} onOverride={onBranchOverride} />
                                            )}
                                            <RejectDialog leave={r} emp={emp} onReject={onReject} />
                                        </>
                                    )}

                                    {/* Stage 2 Actions */}
                                    {(stageMode === 'admin' || (canApprove && (r.status === 'HR_Verified' || r.stage === 'Branch_Review'))) && (
                                        <>
                                            <BranchApproveDialog leave={r} emp={emp} onApprove={onFinalApprove} />
                                            <RejectDialog leave={r} emp={emp} onReject={onReject} />
                                        </>
                                    )}

                                    {/* History / My-Requests View */}
                                    {stageMode === 'history' && canApprove && (
                                        <EditLeaveDialog leave={r} />
                                    )}

                                    {canApprove && (
                                        <AlertDialog>
                                            <AlertDialogTrigger asChild>
                                                <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full text-destructive hover:bg-destructive/10">
                                                    <Trash2 className="h-4 w-4" />
                                                </Button>
                                            </AlertDialogTrigger>
                                            <AlertDialogContent className="rounded-3xl border-none shadow-2xl text-slate-900">
                                                <AlertDialogHeader>
                                                    <AlertDialogTitle className="text-xl font-black">Archive Request?</AlertDialogTitle>
                                                    <AlertDialogDescription className="font-medium text-sm">This will permanently remove this leave record from the registry.</AlertDialogDescription>
                                                </AlertDialogHeader>
                                                <AlertDialogFooter>
                                                    <AlertDialogCancel className="rounded-2xl font-bold">Cancel</AlertDialogCancel>
                                                    <AlertDialogAction onClick={() => deleteRequest(r.id)} className="rounded-2xl font-black bg-destructive text-white border-none shadow-lg px-8">Delete Permanently</AlertDialogAction>
                                                </AlertDialogFooter>
                                            </AlertDialogContent>
                                        </AlertDialog>
                                    )}
                                </div>
                            </TableCell>
                        </TableRow>
                    );
                })}
            </TableBody>
        </Table>
    );
}

// Stage 1 HR Verification Dialog
function HRVerifyDialog({ 
    leave, 
    emp, 
    onVerify 
}: { 
    leave: LeaveRequest; 
    emp?: Employee; 
    onVerify: (id: string, type: string, hrRemarks: string) => Promise<void>; 
}) {
    const [open, setOpen] = React.useState(false);
    const [selectedType, setSelectedType] = React.useState<string>(leave.type !== 'Unassigned' ? leave.type : 'CL');
    const [hrRemarks, setHrRemarks] = React.useState('');
    const [isSubmitting, setIsSubmitting] = React.useState(false);

    const handleConfirm = async () => {
        setIsSubmitting(true);
        try {
            await onVerify(leave.id, selectedType, hrRemarks);
            setOpen(false);
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                <Button size="sm" className="h-8 rounded-xl font-black text-[9px] uppercase shadow-md bg-amber-500 hover:bg-amber-600 text-white gap-1.5">
                    <UserCheck className="h-3.5 w-3.5" /> Verify &amp; Forward
                </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-md rounded-[2.5rem] border-none shadow-2xl p-0 text-slate-900">
                <DialogHeader className="p-6 bg-amber-500 text-white rounded-t-[2.5rem]">
                    <DialogTitle className="text-xl font-black text-white">Stage 1: HR &amp; Payroll Verification</DialogTitle>
                    <DialogDescription className="text-white/80 font-medium text-xs">
                        Audit details for {emp?.name || 'Staff Member'} and forward to Branch Admin.
                    </DialogDescription>
                </DialogHeader>
                <div className="p-6 space-y-4">
                    <div className="space-y-1.5">
                        <Label className="text-xs font-black uppercase text-slate-500">Classify Leave Category</Label>
                        <Select value={selectedType} onValueChange={setSelectedType}>
                            <SelectTrigger className="h-11 rounded-2xl bg-muted/50 border-none font-bold">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent className="rounded-2xl shadow-2xl">
                                <SelectItem value="CL" className="font-bold text-green-700">Casual Leave (CL)</SelectItem>
                                <SelectItem value="ML" className="font-bold text-blue-700">Medical Leave (ML)</SelectItem>
                                <SelectItem value="LWP" className="font-bold text-red-700">Leave Without Pay (LWP)</SelectItem>
                                <SelectItem value="OD" className="font-bold text-purple-700">On Duty (OD)</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>

                    <div className="space-y-1.5">
                        <Label className="text-xs font-black uppercase text-slate-500">HR Verification Remarks</Label>
                        <Textarea 
                            placeholder="e.g., Medical certificate verified. CL quota checked and recommended." 
                            value={hrRemarks} 
                            onChange={e => setHrRemarks(e.target.value)}
                            className="min-h-[80px] rounded-2xl bg-muted/50 border-none font-medium resize-none p-3"
                        />
                    </div>
                </div>
                <DialogFooter className="p-6 border-t gap-2">
                    <Button variant="ghost" className="rounded-xl font-bold" onClick={() => setOpen(false)}>Cancel</Button>
                    <Button className="rounded-xl font-black bg-amber-500 hover:bg-amber-600 text-white gap-2" onClick={handleConfirm} disabled={isSubmitting}>
                        {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                        Verify &amp; Forward to Branch
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

// Stage 1 Branch Executive Override Dialog
function BranchOverrideDialog({
    leave,
    emp,
    onOverride
}: {
    leave: LeaveRequest;
    emp?: Employee;
    onOverride: (id: string, reason: string) => Promise<void>;
}) {
    const [open, setOpen] = React.useState(false);
    const [reason, setReason] = React.useState('HR duties absent or delegated. Authorized directly under Branch Executive Override.');
    const [isSubmitting, setIsSubmitting] = React.useState(false);

    const handleConfirm = async () => {
        setIsSubmitting(true);
        try {
            await onOverride(leave.id, reason);
            setOpen(false);
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                <Button 
                    size="sm" 
                    variant="outline" 
                    className="h-8 rounded-xl font-black text-[10px] uppercase tracking-wider border-amber-500/40 text-amber-800 bg-amber-50/60 hover:bg-amber-100/80 gap-1.5 shadow-sm"
                    title="Branch Executive Override (HR Absent / Delegated)"
                >
                    <Zap className="h-3.5 w-3.5 text-amber-600 fill-amber-500" />
                    Branch Override
                </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[480px] rounded-[2.5rem] p-6 border-none shadow-2xl bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">
                <DialogHeader className="space-y-2">
                    <div className="flex items-center gap-2">
                        <div className="h-9 w-9 rounded-xl bg-amber-500/10 text-amber-600 flex items-center justify-center">
                            <Zap className="h-5 w-5 fill-amber-500" />
                        </div>
                        <DialogTitle className="text-lg font-black uppercase tracking-tight">
                            Branch Executive Override
                        </DialogTitle>
                    </div>
                    <DialogDescription className="text-xs text-muted-foreground leading-relaxed">
                        Authorize this leave application directly without waiting for Stage 1 HR verification. An automated notification email will be dispatched to the HR Officer and duty holder records.
                    </DialogDescription>
                </DialogHeader>

                <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-xs space-y-1.5 mt-2">
                    <div className="flex justify-between">
                        <span className="font-bold text-muted-foreground">Staff Member:</span>
                        <span className="font-black text-slate-900 dark:text-white">{emp?.name || 'Staff'} {emp?.srNo ? `(#${emp.srNo})` : ''}</span>
                    </div>
                    <div className="flex justify-between">
                        <span className="font-bold text-muted-foreground">Leave Duration:</span>
                        <span className="font-mono font-bold text-slate-900 dark:text-white">{leave.startDate} to {leave.endDate}</span>
                    </div>
                    <div className="flex justify-between">
                        <span className="font-bold text-muted-foreground">Current Stage:</span>
                        <Badge className="bg-amber-500 text-white text-[9px] uppercase font-black">Stage 1: Pending HR</Badge>
                    </div>
                </div>

                <div className="space-y-2 pt-3">
                    <Label className="text-xs font-black uppercase text-muted-foreground">
                        Override Justification / Remarks
                    </Label>
                    <Textarea 
                        rows={3} 
                        value={reason} 
                        onChange={e => setReason(e.target.value)} 
                        className="rounded-xl text-xs font-medium resize-none border-slate-200"
                        placeholder="State reason for overriding HR verification..."
                    />
                </div>

                <DialogFooter className="pt-4 flex gap-2">
                    <Button variant="ghost" onClick={() => setOpen(false)} className="rounded-xl text-xs font-bold">
                        Cancel
                    </Button>
                    <Button 
                        onClick={handleConfirm} 
                        disabled={isSubmitting} 
                        className="rounded-xl font-black text-xs uppercase tracking-wider bg-amber-600 hover:bg-amber-700 text-white gap-2 shadow-md"
                    >
                        {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Zap className="h-4 w-4 fill-current" />}
                        Execute Branch Override &amp; Dispatch Alert
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

// Stage 2 Branch Final Approval Dialog
function BranchApproveDialog({ 
    leave, 
    emp, 
    onApprove 
}: { 
    leave: LeaveRequest; 
    emp?: Employee; 
    onApprove: (id: string, branchRemarks: string) => Promise<void>; 
}) {
    const [open, setOpen] = React.useState(false);
    const [branchRemarks, setBranchRemarks] = React.useState('');
    const [isSubmitting, setIsSubmitting] = React.useState(false);

    const handleConfirm = async () => {
        setIsSubmitting(true);
        try {
            await onApprove(leave.id, branchRemarks);
            setOpen(false);
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                <Button size="sm" className="h-8 rounded-xl font-black text-[9px] uppercase shadow-md bg-green-600 hover:bg-green-700 text-white gap-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Final Authorize
                </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-md rounded-[2.5rem] border-none shadow-2xl p-0 text-slate-900">
                <DialogHeader className="p-6 bg-green-600 text-white rounded-t-[2.5rem]">
                    <DialogTitle className="text-xl font-black text-white">Stage 2: Final Institutional Sanction</DialogTitle>
                    <DialogDescription className="text-white/80 font-medium text-xs">
                        Authorize leave for {emp?.name || 'Staff Member'}. Automated email notification will be dispatched.
                    </DialogDescription>
                </DialogHeader>
                <div className="p-6 space-y-4">
                    {leave.hrRemarks && (
                        <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900">
                            <p className="text-[10px] font-black uppercase tracking-wider">HR Officer Remarks</p>
                            <p className="text-xs font-medium mt-0.5">"{leave.hrRemarks}"</p>
                            {leave.hrVerifiedBy && (
                                <p className="text-[9px] font-bold text-amber-700 mt-1">Verified by: {leave.hrVerifiedBy}</p>
                            )}
                        </div>
                    )}

                    <div className="space-y-1.5">
                        <Label className="text-xs font-black uppercase text-slate-500">Branch Approval Remarks (Optional)</Label>
                        <Textarea 
                            placeholder="e.g., Authorized by Branch / Management." 
                            value={branchRemarks} 
                            onChange={e => setBranchRemarks(e.target.value)}
                            className="min-h-[80px] rounded-2xl bg-muted/50 border-none font-medium resize-none p-3"
                        />
                    </div>
                </div>
                <DialogFooter className="p-6 border-t gap-2">
                    <Button variant="ghost" className="rounded-xl font-bold" onClick={() => setOpen(false)}>Cancel</Button>
                    <Button className="rounded-xl font-black bg-green-600 hover:bg-green-700 text-white gap-2" onClick={handleConfirm} disabled={isSubmitting}>
                        {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                        Grant Sanction &amp; Alert Staff
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

// Decline / Rejection Dialog
function RejectDialog({ 
    leave, 
    emp, 
    onReject 
}: { 
    leave: LeaveRequest; 
    emp?: Employee; 
    onReject: (id: string, reason: string) => Promise<void>; 
}) {
    const [open, setOpen] = React.useState(false);
    const [reason, setReason] = React.useState('');
    const [isSubmitting, setIsSubmitting] = React.useState(false);

    const handleConfirm = async () => {
        if (!reason.trim()) {
            return;
        }
        setIsSubmitting(true);
        try {
            await onReject(leave.id, reason);
            setOpen(false);
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                <Button size="sm" variant="ghost" className="h-8 rounded-xl font-black text-[9px] uppercase text-red-600 hover:bg-red-50 gap-1">
                    <XCircle className="h-3.5 w-3.5" /> Decline
                </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-md rounded-[2.5rem] border-none shadow-2xl p-0 text-slate-900">
                <DialogHeader className="p-6 bg-red-600 text-white rounded-t-[2.5rem]">
                    <DialogTitle className="text-xl font-black text-white">Decline Leave Requisition</DialogTitle>
                    <DialogDescription className="text-white/80 font-medium text-xs">
                        Specify reason for rejection. This will be emailed to {emp?.name || 'the staff member'}.
                    </DialogDescription>
                </DialogHeader>
                <div className="p-6 space-y-4">
                    <div className="space-y-1.5">
                        <Label className="text-xs font-black uppercase text-slate-500">Reason for Declining*</Label>
                        <Textarea 
                            placeholder="e.g., Critical institutional events scheduled on requested dates. Please reschedule." 
                            value={reason} 
                            onChange={e => setReason(e.target.value)}
                            className="min-h-[100px] rounded-2xl bg-muted/50 border-none font-medium resize-none p-3"
                        />
                    </div>
                </div>
                <DialogFooter className="p-6 border-t gap-2">
                    <Button variant="ghost" className="rounded-xl font-bold" onClick={() => setOpen(false)}>Cancel</Button>
                    <Button className="rounded-xl font-black bg-red-600 hover:bg-red-700 text-white gap-2" onClick={handleConfirm} disabled={isSubmitting || !reason.trim()}>
                        {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <XCircle className="h-4 w-4" />}
                        Decline &amp; Send Notice
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
