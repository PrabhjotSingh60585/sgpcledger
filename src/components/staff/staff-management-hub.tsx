'use client';

import * as React from 'react';
import Link from 'next/link';
import { useSearchParams, useRouter } from 'next/navigation';
import { useData } from '@/context/data-context';
import { useToast } from '@/hooks/use-toast';
import {
  Users,
  GraduationCap,
  Briefcase,
  CalendarDays,
  FileCheck2,
  Clock,
  ShieldCheck,
  Search,
  Filter,
  Download,
  Plus,
  ArrowRight,
  TrendingUp,
  FileText,
  UserCheck,
  Building2,
  AlertCircle,
  CheckCircle2,
  Layers,
  Settings,
  Target,
  BarChart3,
  BookOpen,
  Award,
  Trash2,
  Edit,
  ExternalLink,
  ChevronRight,
  UserPlus,
  RefreshCw,
  Printer,
  SlidersHorizontal,
  Loader2,
} from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Checkbox } from '@/components/ui/checkbox';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Switch } from '@/components/ui/switch';
import {
  DropdownMenu,
  DropdownMenuItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { MoreVertical, CheckCircle, UserMinus, LogOut } from 'lucide-react';
import { Textarea } from '@/components/ui/textarea';
import { Progress } from '@/components/ui/progress';
import { StaffDossierDialog } from '@/components/staff-documents/staff-dossier-dialog';
import { AddStaffDossierDialog } from '@/components/staff-documents/add-staff-dossier-dialog';
import { StaffVerificationDashboard } from '@/components/verification/staff-verification-dashboard';
import { StaffBeneficiariesTab } from '@/components/staff/staff-beneficiaries-tab';
import { useHrRecords } from '@/hooks/use-hr-records';
import {
  buildDutyRecord,
  buildTaskRecord,
  buildServiceEntryRecord,
  evaluateEmployeeDeletion,
  evaluateServiceBookCertification,
  serviceEntryVerificationLabel,
} from '@/lib/hr/hr-record-integrity';
import type {
  Employee,
  NonTeachingDuty,
  HrTask,
  EmployeeServiceBookEntry,
  ServiceBookEntryType,
} from '@/lib/types';
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import '@/lib/pdf/autotable-compat';

const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

export function StaffManagementHub() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const tabParam = searchParams.get('tab') || 'overview';
  const filterParam = searchParams.get('filter') || 'all';

  const [activeTab, setActiveTab] = React.useState<string>(tabParam);
  const [activeDirectoryFilter, setActiveDirectoryFilter] = React.useState<string>(filterParam);

  const {
    employees = [],
    branches = [],
    classFees = [],
    staffDocuments = [],
    leaveRequests = [],
    salaries = [],
    currentUser,
    currentUserProfile,
    currentUserRole,
    addEmployeesBatch,
    updateEmployee,
    deleteEmployee,
  } = useData();
  const [hubStatusEmp, setHubStatusEmp] = React.useState<Employee | null>(null);
  const [hubNewStatus, setHubNewStatus] = React.useState<'Active' | 'Inactive' | 'Resigned' | 'Service Completed' | 'Terminated'>('Active');
  const [hubCompletionDate, setHubCompletionDate] = React.useState('');
  const [hubStatusRemarks, setHubStatusRemarks] = React.useState('');
  const [hubEmpToDelete, setHubEmpToDelete] = React.useState<Employee | null>(null);
  const [classAssignmentEmployee, setClassAssignmentEmployee] = React.useState<Employee | null>(null);
  const [selectedTeachingClasses, setSelectedTeachingClasses] = React.useState<string[]>([]);
  const [isSavingTeachingClasses, setIsSavingTeachingClasses] = React.useState(false);

  const teachingClassOptions = React.useMemo(() => Array.from(new Set(
    (classFees || [])
      .filter(item => !classAssignmentEmployee?.branchId || item.branchId === classAssignmentEmployee.branchId)
      .map(item => String(item.name || item.className || '').trim())
      .filter(Boolean)
  )).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })), [classFees, classAssignmentEmployee?.branchId]);

  const openTeachingClassAssignment = (employee: Employee) => {
    setClassAssignmentEmployee(employee);
    setSelectedTeachingClasses(employee.teachingClasses || []);
  };

  const saveTeachingClassAssignment = async () => {
    if (!classAssignmentEmployee) return;
    setIsSavingTeachingClasses(true);
    try {
      await updateEmployee(classAssignmentEmployee.id, { teachingClasses: selectedTeachingClasses });
      toast({ title: 'Teaching classes saved', description: `${classAssignmentEmployee.name} is assigned to ${selectedTeachingClasses.length} class(es).` });
      setClassAssignmentEmployee(null);
    } catch (error: unknown) {
      toast({ variant: 'destructive', title: 'Class assignment failed', description: (error instanceof Error ? error.message : String(error)) || 'Could not save class assignments.' });
    } finally { setIsSavingTeachingClasses(false); }
  };

  const handleHubUpdateStatus = async () => {
    if (!hubStatusEmp) return;
    try {
      await updateEmployee(hubStatusEmp.id, {
        status: hubNewStatus,
        serviceCompletionDate: hubCompletionDate ? new Date(hubCompletionDate).toISOString() : undefined,
        statusRemarks: hubStatusRemarks.trim() || undefined,
      });
      toast({
        title: "Staff Status Updated",
        description: `${hubStatusEmp.name} status is now ${hubNewStatus}.`,
      });
      setHubStatusEmp(null);
    } catch (e: unknown) {
      toast({
        variant: "destructive",
        title: "Update Failed",
        description: (e instanceof Error ? e.message : String(e)) || "Could not update staff status",
      });
    }
  };

  const handleHubDeleteEmployee = async () => {
    if (!hubEmpToDelete) return;
    const decision = evaluateEmployeeDeletion(hubEmpToDelete.id, getEmployeeRecordLinks(hubEmpToDelete));
    if (!decision.allowed) {
      toast({ variant: 'destructive', title: 'Deletion blocked', description: decision.message });
      return;
    }
    try {
      await deleteEmployee(hubEmpToDelete.id);
      toast({
        title: "Staff Record Deleted",
        description: `Record for ${hubEmpToDelete.name} has been deleted.`,
      });
      setHubEmpToDelete(null);
    } catch (e: unknown) {
      toast({
        variant: "destructive",
        title: "Delete Failed",
        description: (e instanceof Error ? e.message : String(e)) || "Could not delete staff record",
      });
    }
  };

  const { toast } = useToast();

  React.useEffect(() => {
    if (tabParam) {
      setActiveTab(tabParam);
    }
  }, [tabParam]);

  const handleTabChange = (val: string) => {
    setActiveTab(val);
    const params = new URLSearchParams(searchParams.toString());
    params.set('tab', val);
    router.replace(`/dashboard/staff-documents?${params.toString()}`);
  };

  // Branch filter
  const isExecutiveOrAdmin = ['executive', 'superadmin', 'admin'].includes(currentUserRole);
  const profileBranchRefs = [
    currentUserProfile?.branchId,
    currentUserProfile?.branchCode,
    currentUserProfile?.branchName,
  ].map((value) => String(value || '').trim().toLowerCase()).filter(Boolean);
  const matchingProfileBranch = (branches || []).find((branch: any) =>
    [branch.id, branch.branchId, branch.branchCode, branch.branchName, branch.name]
      .some((value) => profileBranchRefs.includes(String(value || '').trim().toLowerCase()))
  );
  // Staff records are saved with the canonical branch root ID. Resolve legacy
  // profile branch codes/names to that branch ID before applying the roster filter.
  const defaultBranch = matchingProfileBranch?.id || currentUserProfile?.branchId || (branches && branches[0]?.id) || 'main_branch';
  const [selectedBranchId, setSelectedBranchId] = React.useState<string>(isExecutiveOrAdmin ? 'ALL' : defaultBranch);

  React.useEffect(() => {
    const canonicalBranchId = matchingProfileBranch?.id;
    if (
      !isExecutiveOrAdmin &&
      canonicalBranchId &&
      selectedBranchId !== canonicalBranchId &&
      profileBranchRefs.includes(String(selectedBranchId).trim().toLowerCase())
    ) {
      setSelectedBranchId(canonicalBranchId);
    }
  }, [isExecutiveOrAdmin, matchingProfileBranch?.id, profileBranchRefs.join('|'), selectedBranchId]);

  // Scoped employees
  const branchEmployees = React.useMemo(() => {
    return (employees || []).filter(e => {
      if (selectedBranchId === 'ALL') return true;
      return e.branchId === selectedBranchId;
    });
  }, [employees, selectedBranchId]);

  // Comprehensive Teaching / Faculty evaluator
  const isTeachingStaff = React.useCallback((e: any): boolean => {
    if (!e) return false;
    const rawType = String(e.facultyType || e.employeeCategory || e.category || e.staffCategory || '').trim().toLowerCase();
    if (rawType === 'teaching') return true;
    if (rawType === 'non-teaching' || rawType === 'administrative' || rawType === 'support' || rawType === 'driver') return false;
    if (e.isTeacher === true) return true;
    if (e.isTeacher === false) return false;
    if (e.isDriver === true) return false;
    if (Array.isArray(e.subjects) && e.subjects.length > 0) return true;
    if (e.primarySubject && String(e.primarySubject).trim()) return true;
    const des = String(e.designation || e.schoolDesignation || '').trim();
    if (/teacher|lecturer|professor|instructor|headmaster|principal|educator|faculty/i.test(des)) return true;
    return false;
  }, []);

  // Derived Metrics
  const totalStaffCount = branchEmployees.length;
  const teachingStaff = React.useMemo(() => {
    return branchEmployees.filter(isTeachingStaff);
  }, [branchEmployees, isTeachingStaff]);

  const nonTeachingStaff = React.useMemo(() => {
    return branchEmployees.filter(e => !isTeachingStaff(e));
  }, [branchEmployees, isTeachingStaff]);

  const activeEmployees = React.useMemo(() => {
    return branchEmployees.filter(e => !e.status || String(e.status).toLowerCase() === 'active');
  }, [branchEmployees]);

  const inactiveEmployees = React.useMemo(() => {
    return branchEmployees.filter(e => ['inactive', 'suspended'].includes(String(e.status).toLowerCase()));
  }, [branchEmployees]);

  const todayStr = new Date().toISOString().split('T')[0];
  const onLeaveStaff = React.useMemo(() => {
    const leaveIds = new Set<string>();
    (leaveRequests || []).forEach((lr: any) => {
      if (lr.status === 'Approved' || lr.status === 'Sanctioned') {
        if (lr.startDate <= todayStr && lr.endDate >= todayStr) {
          leaveIds.add(lr.employeeId);
        }
      }
    });
    return branchEmployees.filter(e => leaveIds.has(e.id));
  }, [leaveRequests, branchEmployees, todayStr]);

  const pendingVerificationDocs = React.useMemo(() => {
    return (staffDocuments || []).filter(d => d.status === 'Pending');
  }, [staffDocuments]);

  const incompleteProfiles = React.useMemo(() => {
    return branchEmployees.filter(e => !e.staffId || !e.aadhaarNumber || !e.panNumber || !e.accountNumber);
  }, [branchEmployees]);

  const branchLeaveRequests = React.useMemo(() => {
    const employeeIds = new Set(branchEmployees.map(employee => employee.id));
    return (leaveRequests || []).filter((request: any) => employeeIds.has(request.employeeId));
  }, [leaveRequests, branchEmployees]);
  const leavePipeline = React.useMemo(() => ({
    pending: branchLeaveRequests.filter((request: any) => request.status === 'Pending').length,
    hrVerified: branchLeaveRequests.filter((request: any) => request.status === 'HR_Verified').length,
    approvedThisMonth: branchLeaveRequests.filter((request: any) => {
      if (!['Approved', 'Sanctioned'].includes(request.status)) return false;
      const date = new Date(request.approvedAt || request.createdAt || request.startDate);
      const now = new Date();
      return date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth();
    }).length,
  }), [branchLeaveRequests]);
  const salaryPipeline = React.useMemo(() => {
    const employeeIds = new Set(branchEmployees.map(employee => employee.id));
    const branchSalaries = (salaries || []).filter((salary: any) => employeeIds.has(salary.employeeId));
    return {
      submitted: branchSalaries.filter((salary: any) => salary.status === 'submitted').length,
      draft: branchSalaries.filter((salary: any) => salary.status === 'draft').length,
      approved: branchSalaries.filter((salary: any) => salary.status === 'approved').length,
    };
  }, [salaries, branchEmployees]);

  // Directory Search and Multi-Filtering State
  const [directorySearch, setDirectorySearch] = React.useState('');
  const voiceSearch = searchParams.get('search');
  React.useEffect(() => { if (voiceSearch) setDirectorySearch(voiceSearch); }, [voiceSearch]);
  const [filterDepartment, setFilterDepartment] = React.useState('ALL');
  const [filterDesignation, setFilterDesignation] = React.useState('ALL');
  const [filterCategory, setFilterCategory] = React.useState('ALL');
  const [filterStatus, setFilterStatus] = React.useState('ALL');

  // Distinct Departments & Designations
  const departmentsList = React.useMemo(() => {
    const set = new Set<string>();
    branchEmployees.forEach(e => { if (e.department) set.add(e.department); });
    return Array.from(set).sort();
  }, [branchEmployees]);

  const departmentDistribution = React.useMemo(() => departmentsList
    .map(department => ({ department, count: branchEmployees.filter(employee => employee.department === department).length }))
    .sort((a, b) => b.count - a.count), [departmentsList, branchEmployees]);

  const designationsList = React.useMemo(() => {
    const set = new Set<string>();
    branchEmployees.forEach(e => { if (e.designation) set.add(e.designation); });
    return Array.from(set).sort();
  }, [branchEmployees]);

  // Filtered Directory Rows
  const filteredEmployees = React.useMemo(() => {
    return branchEmployees.filter(e => {
      // Metric card fast filters
      if (activeDirectoryFilter === 'teaching') {
        if (!teachingStaff.some(t => t.id === e.id)) return false;
      } else if (activeDirectoryFilter === 'non-teaching') {
        if (teachingStaff.some(t => t.id === e.id)) return false;
      } else if (activeDirectoryFilter === 'active') {
        if (e.status && String(e.status).toLowerCase() !== 'active') return false;
      } else if (activeDirectoryFilter === 'inactive') {
        if (!e.status || !['inactive', 'suspended'].includes(String(e.status).toLowerCase())) return false;
      } else if (activeDirectoryFilter === 'leave') {
        if (!onLeaveStaff.some(l => l.id === e.id)) return false;
      } else if (activeDirectoryFilter === 'incomplete') {
        if (e.staffId && e.aadhaarNumber && e.panNumber && e.accountNumber) return false;
      }

      // Explicit Dropdown Filters
      if (filterDepartment !== 'ALL' && e.department !== filterDepartment) return false;
      if (filterDesignation !== 'ALL' && e.designation !== filterDesignation) return false;
      if (filterCategory !== 'ALL') {
        const isTeaching = teachingStaff.some(t => t.id === e.id);
        if (filterCategory === 'Teaching' && !isTeaching) return false;
        if (filterCategory === 'Non-Teaching' && isTeaching) return false;
      }
      if (filterStatus !== 'ALL') {
        const status = e.status || 'Active';
        if (filterStatus.toLowerCase() !== status.toLowerCase()) return false;
      }

      // Text Search
      if (directorySearch.trim()) {
        const q = directorySearch.toLowerCase();
        const matchesName = (e.name || '').toLowerCase().includes(q);
        const matchesId = (e.staffId || e.employeeId || e.id || '').toLowerCase().includes(q);
        const matchesDept = (e.department || '').toLowerCase().includes(q);
        const matchesDesig = (e.designation || '').toLowerCase().includes(q);
        const matchesPhone = (e.phoneNumber || '').toLowerCase().includes(q);
        if (!matchesName && !matchesId && !matchesDept && !matchesDesig && !matchesPhone) return false;
      }

      return true;
    });
  }, [branchEmployees, activeDirectoryFilter, filterDepartment, filterDesignation, filterCategory, filterStatus, directorySearch, teachingStaff, onLeaveStaff]);

  // Selected Employee for Dossier Dialog
  const [selectedDossierEmp, setSelectedDossierEmp] = React.useState<Employee | null>(null);
  const openedVoiceEmployee = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (!voiceSearch || directorySearch !== voiceSearch || openedVoiceEmployee.current === voiceSearch) return;
    const exact = filteredEmployees.filter(employee => [employee.name, employee.staffId, employee.employeeId].some(value => String(value || '').toLowerCase() === voiceSearch.toLowerCase()));
    if (filteredEmployees.length === 1 && exact.length === 1) { openedVoiceEmployee.current = voiceSearch; setSelectedDossierEmp(exact[0]); }
  }, [voiceSearch, directorySearch, filteredEmployees]);

  // ---------------------------------------------------------------------------
  // 3. Non-Teaching Duties State & Handlers
  // ---------------------------------------------------------------------------
  // Duties, tasks and service entries are stored in the branch-scoped HR
  // collections, so they survive a reload and a restart.
  const hrScopeBranchIds = React.useMemo(
    () => (selectedBranchId === 'ALL'
      ? (branches || []).map((branch: any) => String(branch?.id || '').trim()).filter(Boolean)
      : [selectedBranchId]),
    [selectedBranchId, branches],
  );
  const {
    duties,
    tasks,
    serviceEntries: serviceBookEntries,
    loading: hrRecordsLoading,
    error: hrRecordsError,
    newRecordId,
    saveRecord,
    updateRecord,
  } = useHrRecords(hrScopeBranchIds);
  const hrActor = React.useMemo(() => ({
    uid: (currentUserProfile as any)?.uid || currentUser?.uid || '',
    name: (currentUserProfile as any)?.name || (currentUserProfile as any)?.displayName || currentUser?.displayName || '',
    role: currentUserRole,
  }), [currentUserProfile, currentUser, currentUserRole]);
  const getEmployeeRecordLinks = React.useCallback((employee: Employee | null) => {
    const id = String(employee?.id || '');
    const name = String(employee?.name || '');
    if (!id) return null;
    const matches = (record: any) => Boolean(id) && (record?.employeeId === id || (Boolean(name) && record?.employeeId === name));
    return {
      salaries: (salaries || []).filter(matches).length,
      leaveApplications: (leaveRequests || []).filter(matches).length,
      documents: (staffDocuments || []).filter(matches).length,
      duties: duties.filter((duty) => duty.employeeId === id).length,
      tasks: tasks.filter((task) => (task.assignedEmployeeIds || []).includes(id)).length,
      serviceEntries: serviceBookEntries.filter((entry) => entry.employeeId === id).length,
    };
  }, [salaries, leaveRequests, staffDocuments, duties, tasks, serviceBookEntries]);
  const hubDeleteDecision = React.useMemo(
    () => evaluateEmployeeDeletion(hubEmpToDelete?.id || '', getEmployeeRecordLinks(hubEmpToDelete)),
    [hubEmpToDelete, getEmployeeRecordLinks],
  );

  const [isAddDutyOpen, setIsAddDutyOpen] = React.useState(false);
  const [allowTeachingForDuty, setAllowTeachingForDuty] = React.useState(false);
  const [dutyCategoryFilter, setDutyCategoryFilter] = React.useState<'ALL' | 'NON_TEACHING' | 'TEACHING'>('ALL');
  const [newDutyForm, setNewDutyForm] = React.useState({
    employeeId: '',
    dutyTitle: '',
    department: 'Administration',
    description: '',
    frequency: 'daily' as NonTeachingDuty['frequency'],
    dueDate: '',
    assignedOfficerName: 'Principal',
  });

  const dutyEligibleStaff = React.useMemo(() => {
    if (allowTeachingForDuty) return branchEmployees;
    return nonTeachingStaff;
  }, [allowTeachingForDuty, branchEmployees, nonTeachingStaff]);

  const handleCreateDuty = async () => {
    const recordId = newRecordId('duty');
    if (!recordId) {
      toast({ variant: 'destructive', title: 'Duty not saved', description: 'HR storage is not available. Check the connection and try again.' });
      return;
    }
    const result = buildDutyRecord(newDutyForm, {
      id: recordId,
      actor: hrActor,
      employees: branchEmployees,
      now: new Date().toISOString(),
    });
    if (!result.ok) {
      toast({ variant: 'destructive', title: 'Duty not saved', description: result.errors.join(' ') });
      return;
    }
    try {
      await saveRecord('duty', result.payload);
      setIsAddDutyOpen(false);
      setNewDutyForm({ employeeId: '', dutyTitle: '', department: 'Administration', description: '', frequency: 'daily', dueDate: '', assignedOfficerName: 'Principal' });
      toast({ title: 'Duty Assigned', description: `Assigned "${result.payload.dutyTitle}" to ${result.payload.employeeName}.` });
    } catch (error: unknown) {
      toast({ variant: 'destructive', title: 'Duty not saved', description: (error instanceof Error ? error.message : String(error)) || 'The duty record could not be saved.' });
    }
  };

  // ---------------------------------------------------------------------------
  // 4. Tasks & Allocations State
  // ---------------------------------------------------------------------------

  const [isAddTaskOpen, setIsAddTaskOpen] = React.useState(false);
  const [allowTeachingForTask, setAllowTeachingForTask] = React.useState(false);
  const [taskCategoryFilter, setTaskCategoryFilter] = React.useState<'ALL' | 'NON_TEACHING' | 'TEACHING'>('ALL');
  const [newTaskForm, setNewTaskForm] = React.useState({
    title: '',
    description: '',
    employeeId: '',
    department: 'General Administration',
    priority: 'medium' as HrTask['priority'],
    dueDate: '',
  });

  const taskEligibleStaff = React.useMemo(() => {
    if (allowTeachingForTask) return branchEmployees;
    return nonTeachingStaff;
  }, [allowTeachingForTask, branchEmployees, nonTeachingStaff]);

  const handleCreateTask = async () => {
    const recordId = newRecordId('task');
    if (!recordId) {
      toast({ variant: 'destructive', title: 'Task not saved', description: 'HR storage is not available. Check the connection and try again.' });
      return;
    }
    const result = buildTaskRecord(newTaskForm, {
      id: recordId,
      actor: hrActor,
      employees: branchEmployees,
      now: new Date().toISOString(),
    });
    if (!result.ok) {
      toast({ variant: 'destructive', title: 'Task not saved', description: result.errors.join(' ') });
      return;
    }
    try {
      await saveRecord('task', result.payload);
      setIsAddTaskOpen(false);
      setNewTaskForm({ title: '', description: '', employeeId: '', department: 'General Administration', priority: 'medium', dueDate: '' });
      toast({ title: 'Task Created', description: `Task "${result.payload.title}" allocated to ${result.payload.assignedEmployeeNames[0]}.` });
    } catch (error: unknown) {
      toast({ variant: 'destructive', title: 'Task not saved', description: (error instanceof Error ? error.message : String(error)) || 'The task record could not be saved.' });
    }
  };

  // ---------------------------------------------------------------------------
// 6. Service Book Chronology State
  // ---------------------------------------------------------------------------
  const [selectedServiceBookEmpId, setSelectedServiceBookEmpId] = React.useState<string>(
    branchEmployees[0]?.id || ''
  );


  const [isAddServiceBookOpen, setIsAddServiceBookOpen] = React.useState(false);
  const [newServiceEntryForm, setNewServiceEntryForm] = React.useState({
    entryType: 'Promotion' as ServiceBookEntryType,
    entryDate: todayStr,
    title: '',
    description: '',
    orderNumber: '',
    newDesignation: '',
    newBasicPay: '',
    authorizedBy: 'Secretary, SGPC',
  });

  const handleCreateServiceBookEntry = async () => {
    const recordId = newRecordId('serviceEntry');
    if (!recordId) {
      toast({ variant: 'destructive', title: 'Service entry not saved', description: 'HR storage is not available. Check the connection and try again.' });
      return;
    }
    const result = buildServiceEntryRecord(
      { ...newServiceEntryForm, employeeId: selectedServiceBookEmpId },
      { id: recordId, actor: hrActor, employees: branchEmployees, now: new Date().toISOString() },
    );
    if (!result.ok) {
      toast({ variant: 'destructive', title: 'Service entry not saved', description: result.errors.join(' ') });
      return;
    }
    try {
      await saveRecord('serviceEntry', result.payload);
      setIsAddServiceBookOpen(false);
      setNewServiceEntryForm({ entryType: 'Promotion', entryDate: todayStr, title: '', description: '', orderNumber: '', newDesignation: '', newBasicPay: '', authorizedBy: 'Secretary, SGPC' });
      toast({ title: 'Service entry saved', description: `"${result.payload.title}" is saved as pending verification.` });
    } catch (error: unknown) {
      toast({ variant: 'destructive', title: 'Service entry not saved', description: (error instanceof Error ? error.message : String(error)) || 'The service entry could not be saved.' });
    }
  };

  // Export Service Book PDF
  const handleExportServiceBookPdf = () => {
    const emp = branchEmployees.find(e => e.id === selectedServiceBookEmpId) || branchEmployees[0];
    if (!emp) return;

    const doc = new jsPDF();
    doc.setFillColor(15, 23, 42); // slate-900
    doc.rect(0, 0, 210, 24, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(14);
    doc.setFont('helvetica', 'bold');
    doc.text('SHIROMANI GURDWARA PARBANDHAK COMMITTEE, AMRITSAR', 105, 12, { align: 'center' });
    doc.setFontSize(10);
    doc.text('OFFICIAL EMPLOYEE SERVICE BOOK & CHRONOLOGY RECORD', 105, 18, { align: 'center' });

    doc.setTextColor(15, 23, 42);
    doc.setFontSize(11);
    doc.text(`Employee Name: ${emp.name}`, 14, 34);
    doc.text(`Staff ID: ${emp.staffId || emp.employeeId || 'N/A'}`, 14, 40);
    doc.text(`Designation: ${emp.designation || 'Staff'}`, 120, 34);
    doc.text(`Department: ${emp.department || 'General'}`, 120, 40);
    doc.text(`Joining Date: ${emp.joiningDate ? emp.joiningDate.split('T')[0] : 'N/A'}`, 14, 46);
    doc.text(`Branch / Institution: ${emp.branchId || selectedBranchId}`, 120, 46);

    const empEntries = serviceBookEntries.filter(e => e.employeeId === emp.id);
    const tableData = empEntries.map((e, i) => [
      i + 1,
      e.entryDate,
      e.entryType,
      e.title,
      e.description,
      e.orderNumber || '-',
      e.authorizedBy || 'Not recorded',
      serviceEntryVerificationLabel(e as any),
    ]);

    (doc as any).autoTable({
      startY: 52,
      head: [['#', 'Date', 'Event Type', 'Subject / Title', 'Particulars & Remarks', 'Order Ref', 'Sanctioning Authority', 'Verification']],
      body: tableData,
      theme: 'grid',
      headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 8 },
      bodyStyles: { fontSize: 7.5 },
      columnStyles: { 0: { cellWidth: 10 }, 1: { cellWidth: 20 }, 2: { cellWidth: 25 }, 3: { cellWidth: 35 }, 4: { cellWidth: 50 } },
    });

    const certification = evaluateServiceBookCertification(empEntries as any[]);
    const finalY = (doc as any).lastAutoTable.finalY + 12;
    doc.setFontSize(8);
    doc.text(certification.statement, 14, finalY, { maxWidth: 180 });
    doc.text(`${certification.verified} of ${certification.total} entries verified`, 14, finalY + 6);
    if (certification.certified) {
      doc.text('Head of Institution / Principal', 150, finalY + 14);
    }
    doc.save(`SGPC_Service_Book_${emp.name.replace(/\s+/g, '_')}.pdf`);
    toast({ title: 'Service Book Downloaded', description: 'Generated official PDF service ledger.' });
  };

  // Export Staff Directory to Excel
  const handleExportDirectoryExcel = () => {
    const rows = filteredEmployees.map((e, idx) => ({
      'S.No': idx + 1,
      'Staff ID': e.staffId || e.employeeId || e.id,
      'Employee Name': e.name,
      'Designation': e.designation || 'Staff',
      'Department': e.department || 'General',
      'Category': teachingStaff.some(t => t.id === e.id) ? 'Teaching' : 'Non-Teaching',
      'Branch': e.branchId,
      'Contact Phone': e.phoneNumber || '-',
      'Email': e.email || '-',
      'Status': e.status || 'Active',
      'Joining Date': e.joiningDate ? e.joiningDate.split('T')[0] : '-',
      'Basic Salary': e.amount || 0,
    }));

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Staff Directory');
    XLSX.writeFile(wb, `SGPC_Staff_Directory_${todayStr}.xlsx`);
    toast({ title: 'Directory Exported', description: `Exported ${rows.length} personnel records to Excel.` });
  };

  return (
    <div className="mx-auto w-full max-w-[1800px] space-y-6 p-4 pb-14 md:p-8">
      {/* Executive Staff Management Header */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-slate-950 via-slate-900 to-indigo-950 p-6 md:p-8 text-white shadow-2xl border border-slate-800">
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2.5 text-indigo-300">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-500/20 text-indigo-300">
                <Users className="h-5 w-5" />
              </span>
              <span className="text-xs font-black uppercase tracking-[0.25em]">Central Human Resources & Workforce</span>
              <Badge className="bg-indigo-500/20 text-indigo-200 border-indigo-400/30 text-[10px] font-black uppercase">
                Staff Management ERP
              </Badge>
            </div>
            <h1 className="text-2xl md:text-4xl font-black tracking-tight text-white">
              Institutional Staff & Workforce Administration
            </h1>
            <p className="max-w-3xl text-xs md:text-sm text-slate-300 leading-relaxed">
              Manage staff dossiers, verification, duty allocations, and digital service books.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <AddStaffDossierDialog
              trigger={
                <Button className="rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs h-10 px-4 shadow-lg shadow-indigo-900/40">
                  <UserPlus className="mr-2 h-4 w-4" /> Onboard New Staff
                </Button>
              }
            />
            <Button
              variant="outline"
              onClick={handleExportDirectoryExcel}
              className="rounded-2xl border-white/20 bg-white/10 text-white hover:bg-white/20 text-xs font-bold h-10 px-4"
            >
              <Download className="mr-2 h-4 w-4" /> Export Roster (Excel)
            </Button>
          </div>
        </div>
      </div>

      {(hrRecordsError || hrRecordsLoading || !newRecordId('duty')) && (
        <div className={`rounded-2xl border p-3 text-[11px] font-semibold ${hrRecordsError ? 'border-rose-200 bg-rose-50 text-rose-800' : 'border-slate-200 bg-slate-50 text-slate-600'}`}>
          {hrRecordsError
            ? `Duty, task and service book records could not be loaded. ${hrRecordsError}`
            : hrRecordsLoading
              ? 'Loading saved duty, task and service book records…'
              : 'HR storage is not available. Duties, tasks and service entries cannot be saved right now.'}
        </div>
      )}
      {/* Main Staff Management Tabs */}
      <Tabs value={activeTab} onValueChange={handleTabChange} className="space-y-6">
        <div className="w-full overflow-x-auto no-scrollbar py-1">
          <TabsList className="h-12 w-full bg-slate-100/90 dark:bg-slate-800/90 p-1.5 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-start gap-1 backdrop-blur-md shadow-sm min-w-[1100px]">
            <TabsTrigger
              value="overview"
              className="flex-1 flex items-center justify-center gap-1.5 h-9 px-3 rounded-xl text-xs font-black transition-all data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-indigo-600 data-[state=active]:shadow-sm"
            >
              <BarChart3 className="h-3.5 w-3.5" />
              <span>HR Overview</span>
            </TabsTrigger>

            <TabsTrigger
              value="directory"
              className="flex-1 flex items-center justify-center gap-1.5 h-9 px-3 rounded-xl text-xs font-black transition-all data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-indigo-600 data-[state=active]:shadow-sm"
            >
              <Users className="h-3.5 w-3.5 text-indigo-500" />
              <span>Staff Directory</span>
              <span className="ml-1 text-[10px] font-bold opacity-75">({totalStaffCount})</span>
            </TabsTrigger>

            <TabsTrigger
              value="non-teaching-duties"
              className="flex-1 flex items-center justify-center gap-1.5 h-9 px-3 rounded-xl text-xs font-black transition-all data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-emerald-600 data-[state=active]:shadow-sm"
            >
              <Briefcase className="h-3.5 w-3.5 text-emerald-500" />
              <span>Non-Teaching Duties</span>
            </TabsTrigger>

            <TabsTrigger
              value="tasks"
              className="flex-1 flex items-center justify-center gap-1.5 h-9 px-3 rounded-xl text-xs font-black transition-all data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-blue-600 data-[state=active]:shadow-sm"
            >
              <Target className="h-3.5 w-3.5 text-blue-500" />
              <span>Task Allocations</span>
            </TabsTrigger>



            <TabsTrigger
              value="service-book"
              className="flex-1 flex items-center justify-center gap-1.5 h-9 px-3 rounded-xl text-xs font-black transition-all data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-purple-600 data-[state=active]:shadow-sm"
            >
              <BookOpen className="h-3.5 w-3.5 text-purple-500" />
              <span>Service Book</span>
            </TabsTrigger>

            <TabsTrigger
              value="verification"
              className="flex-1 flex items-center justify-center gap-1.5 h-9 px-3 rounded-xl text-xs font-black transition-all data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-emerald-600 data-[state=active]:shadow-sm"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
              <span>Verification Desk</span>
              {pendingVerificationDocs.length > 0 && (
                <span className="ml-1 rounded-full bg-amber-500 px-1.5 py-0.2 text-[9px] font-black text-white">
                  {pendingVerificationDocs.length}
                </span>
              )}
            </TabsTrigger>



            <TabsTrigger
              value="beneficiaries"
              className="flex-1 flex items-center justify-center gap-1.5 h-9 px-3 rounded-xl text-xs font-black transition-all data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-indigo-600 data-[state=active]:shadow-sm"
            >
              <UserCheck className="h-3.5 w-3.5 text-indigo-500" />
              <span>Staff Beneficiaries</span>
            </TabsTrigger>

            <TabsTrigger
              value="reports"
              className="flex-1 flex items-center justify-center gap-1.5 h-9 px-3 rounded-xl text-xs font-black transition-all data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-slate-800 data-[state=active]:shadow-sm"
            >
              <FileText className="h-3.5 w-3.5" />
              <span>Workforce Reports</span>
            </TabsTrigger>


          </TabsList>
        </div>

        {/* 1. HR OVERVIEW TAB */}
        <TabsContent value="overview" className="space-y-6 m-0">
          {/* Top Interactive Metric Cards (Clicking opens filtered directory) */}
          <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-7 gap-3">
            <Card
              onClick={() => { setActiveDirectoryFilter('all'); handleTabChange('directory'); }}
              className="rounded-2xl border-slate-200 p-3 shadow-2xs hover:shadow-md cursor-pointer transition-all hover:-translate-y-0.5"
            >
              <p className="text-[10px] font-black uppercase text-slate-500">Total Staff</p>
              <p className="text-2xl font-black text-slate-900 mt-1">{totalStaffCount}</p>
              <p className="text-[10px] text-indigo-600 font-bold mt-0.5">Staff Records</p>
            </Card>

            <Card
              onClick={() => { setActiveDirectoryFilter('teaching'); handleTabChange('directory'); }}
              className="rounded-2xl border-indigo-200 bg-indigo-50/40 p-3 shadow-2xs hover:shadow-md cursor-pointer transition-all hover:-translate-y-0.5"
            >
              <p className="text-[10px] font-black uppercase text-indigo-700">Teaching</p>
              <p className="text-2xl font-black text-indigo-950 mt-1">{teachingStaff.length}</p>
              <p className="text-[10px] text-indigo-600 font-bold mt-0.5">Faculty Roster</p>
            </Card>

            <Card
              onClick={() => { setActiveDirectoryFilter('non-teaching'); handleTabChange('directory'); }}
              className="rounded-2xl border-slate-200 p-3 shadow-2xs hover:shadow-md cursor-pointer transition-all hover:-translate-y-0.5"
            >
              <p className="text-[10px] font-black uppercase text-slate-500">Non-Teaching</p>
              <p className="text-2xl font-black text-slate-900 mt-1">{nonTeachingStaff.length}</p>
              <p className="text-[10px] text-slate-500 font-bold mt-0.5">Admin & Support</p>
            </Card>

            <Card
              onClick={() => { setActiveDirectoryFilter('active'); handleTabChange('directory'); }}
              className="rounded-2xl border-emerald-200 bg-emerald-50/40 p-3 shadow-2xs hover:shadow-md cursor-pointer transition-all hover:-translate-y-0.5"
            >
              <p className="text-[10px] font-black uppercase text-emerald-700">Active</p>
              <p className="text-2xl font-black text-emerald-950 mt-1">{activeEmployees.length}</p>
              <p className="text-[10px] text-emerald-600 font-bold mt-0.5">On Duty Roster</p>
            </Card>

            <Card
              onClick={() => { setActiveDirectoryFilter('leave'); handleTabChange('directory'); }}
              className="rounded-2xl border-amber-200 bg-amber-50/40 p-3 shadow-2xs hover:shadow-md cursor-pointer transition-all hover:-translate-y-0.5"
            >
              <p className="text-[10px] font-black uppercase text-amber-700">On Leave</p>
              <p className="text-2xl font-black text-amber-950 mt-1">{onLeaveStaff.length}</p>
              <p className="text-[10px] text-amber-600 font-bold mt-0.5">Approved Absences</p>
            </Card>



            <Card
              onClick={() => handleTabChange('verification')}
              className="rounded-2xl border-rose-200 bg-rose-50/40 p-3 shadow-2xs hover:shadow-md cursor-pointer transition-all hover:-translate-y-0.5"
            >
              <p className="text-[10px] font-black uppercase text-rose-700">Pending Docs</p>
              <p className="text-2xl font-black text-rose-950 mt-1">{pendingVerificationDocs.length}</p>
              <p className="text-[10px] text-rose-600 font-bold mt-0.5">Verification Desk</p>
            </Card>

            <Card
              onClick={() => { setActiveDirectoryFilter('incomplete'); handleTabChange('directory'); }}
              className="rounded-2xl border-slate-200 p-3 shadow-2xs hover:shadow-md cursor-pointer transition-all hover:-translate-y-0.5"
            >
              <p className="text-[10px] font-black uppercase text-slate-500">Incomplete</p>
              <p className="text-2xl font-black text-slate-900 mt-1">{incompleteProfiles.length}</p>
              <p className="text-[10px] text-slate-500 font-bold mt-0.5">Profile Gaps</p>
            </Card>
            <Card
              onClick={() => handleTabChange('reports')}
              className="rounded-2xl border-blue-200 bg-blue-50/40 p-3 shadow-2xs hover:shadow-md cursor-pointer transition-all hover:-translate-y-0.5"
            >
              <p className="text-[10px] font-black uppercase text-blue-700">Payroll Queue</p>
              <p className="text-2xl font-black text-blue-950 mt-1">{salaryPipeline.submitted}</p>
              <p className="text-[10px] text-blue-600 font-bold mt-0.5">Submitted for review</p>
            </Card>
          </div>

          {/* Department Distribution & Visual Analytics */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <Card className="rounded-3xl border-slate-200 shadow-sm p-6 col-span-1 lg:col-span-2 space-y-4">
              <div className="flex items-center justify-between border-b pb-3">
                <div>
                  <h3 className="text-base font-black text-slate-900">Workforce Distribution by Department</h3>
                  <p className="text-xs text-slate-500">Active personnel allocation across institutional faculties</p>
                </div>
                <Badge variant="outline" className="text-xs font-bold bg-slate-50">
                  {departmentsList.length} Departments
                </Badge>
              </div>

              <div className="space-y-3 pt-2">
                {departmentDistribution.slice(0, 8).map(({ department: dept, count }) => {
                  const pct = totalStaffCount > 0 ? Math.round((count / totalStaffCount) * 100) : 0;
                  return (
                    <div key={dept} className="space-y-1.5">
                      <div className="flex justify-between text-xs font-bold text-slate-700">
                        <span>{dept}</span>
                        <span>{count} staff ({pct}%)</span>
                      </div>
                      <Progress value={pct} className="h-2 rounded-full" />
                    </div>
                  );
                })}
              </div>
            </Card>

            {/* Quick Actions & Compliance Summary */}
            <Card className="rounded-3xl border-slate-200 shadow-sm p-6 space-y-4">
              <h3 className="text-base font-black text-slate-900 border-b pb-3">Quick HR Operations</h3>
              <div className="space-y-2.5">
                <Button
                  onClick={() => handleTabChange('directory')}
                  className="w-full justify-start rounded-xl font-bold text-xs h-10 bg-slate-50 hover:bg-slate-100 text-slate-800 border"
                >
                  <Users className="mr-2 h-4 w-4 text-indigo-600" /> Open Full Staff Directory
                </Button>
                <Button
                  onClick={() => handleTabChange('non-teaching-duties')}
                  className="w-full justify-start rounded-xl font-bold text-xs h-10 bg-slate-50 hover:bg-slate-100 text-slate-800 border"
                >
                  <Briefcase className="mr-2 h-4 w-4 text-emerald-600" /> Assign Non-Teaching Duties
                </Button>
                <Button
                  onClick={() => handleTabChange('tasks')}
                  className="w-full justify-start rounded-xl font-bold text-xs h-10 bg-slate-50 hover:bg-slate-100 text-slate-800 border"
                >
                  <Target className="mr-2 h-4 w-4 text-blue-600" /> Allocate Administrative Task
                </Button>
                <Button
                  onClick={() => handleTabChange('service-book')}
                  className="w-full justify-start rounded-xl font-bold text-xs h-10 bg-slate-50 hover:bg-slate-100 text-slate-800 border"
                >
                  <BookOpen className="mr-2 h-4 w-4 text-purple-600" /> Print Official Service Book
                </Button>

              </div>
            </Card>

            <Card className="rounded-3xl border-slate-200 shadow-sm p-5 space-y-4">
              <div className="border-b pb-3">
                <h3 className="text-base font-black text-slate-900">People &amp; Payroll Snapshot</h3>
                <p className="mt-1 text-xs text-slate-500">Live counts from this staff roster</p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { label: 'Active staff', value: activeEmployees.length, color: 'text-emerald-700' },
                  { label: 'Inactive', value: inactiveEmployees.length, color: 'text-slate-700' },
                  { label: 'Salary drafts', value: salaryPipeline.draft, color: 'text-amber-700' },
                  { label: 'Payroll approved', value: salaryPipeline.approved, color: 'text-indigo-700' },
                ].map(item => (
                  <div key={item.label} className="rounded-xl bg-slate-50 p-3">
                    <p className="text-[10px] font-bold text-slate-500">{item.label}</p>
                    <p className={`mt-1 text-xl font-black ${item.color}`}>{item.value}</p>
                  </div>
                ))}
              </div>
              <div className="space-y-2 border-t pt-3">
                <p className="text-xs font-black text-slate-800">Leave review pipeline</p>
                <div className="flex flex-wrap gap-2 text-[10px] font-bold">
                  <Badge variant="outline">Pending {leavePipeline.pending}</Badge>
                  <Badge variant="outline">HR verified {leavePipeline.hrVerified}</Badge>
                  <Badge variant="outline">Approved this month {leavePipeline.approvedThisMonth}</Badge>
                </div>
                <Button size="sm" variant="outline" className="w-full rounded-xl" onClick={() => router.push('/dashboard/leaves')}>
                  Review leave requests <ArrowRight className="ml-2 h-3.5 w-3.5" />
                </Button>
              </div>
            </Card>
          </div>
        </TabsContent>

        {/* 2. STAFF DIRECTORY TAB */}
        <TabsContent value="directory" className="space-y-6 m-0">
          <Card className="rounded-3xl border-slate-200 shadow-sm overflow-hidden bg-white">
            <CardHeader className="border-b p-5 md:p-6 bg-slate-50/50">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <CardTitle className="text-lg md:text-xl font-black text-slate-900">
                    Institutional Staff Directory & Dossiers
                  </CardTitle>
                  <CardDescription className="text-xs text-slate-500">
                    Showing {filteredEmployees.length} of {branchEmployees.length} total staff records
                  </CardDescription>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {activeDirectoryFilter !== 'all' && (
                    <Badge variant="secondary" className="gap-1 font-bold text-xs px-2.5 py-1">
                      Filter: {activeDirectoryFilter}
                      <button onClick={() => setActiveDirectoryFilter('all')} className="ml-1 hover:text-rose-600">×</button>
                    </Badge>
                  )}
                  <Button size="sm" onClick={handleExportDirectoryExcel} variant="outline" className="h-9 rounded-xl font-bold text-xs">
                    <Download className="mr-1.5 h-3.5 w-3.5" /> Export Excel
                  </Button>
                </div>
              </div>

              {/* Multi-Filter Bar */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 pt-4">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                  <Input
                    placeholder="Search name, ID, phone..."
                    value={directorySearch}
                    onChange={e => setDirectorySearch(e.target.value)}
                    className="pl-8 h-9 rounded-xl text-xs"
                  />
                </div>

                <Select value={filterCategory} onValueChange={setFilterCategory}>
                  <SelectTrigger className="h-9 rounded-xl text-xs font-bold">
                    <SelectValue placeholder="Category" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">All Categories</SelectItem>
                    <SelectItem value="Teaching">Teaching Faculty</SelectItem>
                    <SelectItem value="Non-Teaching">Non-Teaching Staff</SelectItem>
                  </SelectContent>
                </Select>

                <Select value={filterDepartment} onValueChange={setFilterDepartment}>
                  <SelectTrigger className="h-9 rounded-xl text-xs font-bold">
                    <SelectValue placeholder="Department" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">All Departments</SelectItem>
                    {departmentsList.map(dept => (
                      <SelectItem key={dept} value={dept}>{dept}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Select value={filterDesignation} onValueChange={setFilterDesignation}>
                  <SelectTrigger className="h-9 rounded-xl text-xs font-bold">
                    <SelectValue placeholder="Designation" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">All Designations</SelectItem>
                    {designationsList.map(desig => (
                      <SelectItem key={desig} value={desig}>{desig}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Select value={filterStatus} onValueChange={setFilterStatus}>
                  <SelectTrigger className="h-9 rounded-xl text-xs font-bold">
                    <SelectValue placeholder="Status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">All Statuses</SelectItem>
                    <SelectItem value="Active" className="text-emerald-700 font-bold">Active</SelectItem>
                    <SelectItem value="Inactive" className="text-slate-700 font-bold">Inactive (Deactivated)</SelectItem>
                    <SelectItem value="Resigned" className="text-amber-700 font-bold">Resigned</SelectItem>
                    <SelectItem value="Service Completed" className="text-blue-700 font-bold">Service Completed</SelectItem>
                    <SelectItem value="Suspended" className="text-rose-700 font-bold">Suspended / Terminated</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </CardHeader>

            <CardContent className="p-0 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-slate-50/80 text-[11px] font-black uppercase text-slate-600">
                    <TableHead className="pl-6">Employee Details</TableHead>
                    <TableHead>Staff ID</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead>Designation & Department</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Academic Scheduling (Contextual)</TableHead>
                    <TableHead className="text-right pr-6">Dossier Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredEmployees.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="h-40 text-center text-xs text-slate-500 font-medium">
                        No employee records found matching current search and filter criteria.
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredEmployees.map(emp => {
                      const isTeaching = teachingStaff.some(t => t.id === emp.id);
                      const isClassInCharge = (classFees || []).some(item => (item.inChargeStaffIds || []).some(id => [emp.id, emp.userId, emp.employeeId, emp.staffId].filter(Boolean).includes(id)));
                      const hasTimetableRole = isTeaching || isClassInCharge;
                      return (
                        <TableRow key={emp.id} className="hover:bg-slate-50/60 transition-colors">
                          <TableCell className="pl-6 py-3.5">
                            <div className="flex items-center gap-3">
                              <div className="h-9 w-9 rounded-xl bg-slate-900 text-white font-black text-xs flex items-center justify-center shrink-0">
                                {emp.name.charAt(0)}
                              </div>
                              <div>
                                <p className="font-black text-xs text-slate-900">{emp.name}</p>
                                <p className="text-[11px] text-slate-500">{emp.email || emp.phoneNumber || 'No contact specified'}</p>
                              </div>
                            </div>
                          </TableCell>

                          <TableCell className="font-mono text-xs font-bold text-slate-700">
                            {emp.staffId || emp.employeeId || emp.id}
                          </TableCell>

                          <TableCell>
                            <Badge variant="outline" className={`text-[10px] font-black uppercase px-2 py-0.5 ${isTeaching ? 'bg-indigo-50 text-indigo-700 border-indigo-200' : 'bg-slate-100 text-slate-700 border-slate-200'}`}>
                              {isTeaching ? 'Teaching' : 'Non-Teaching'}
                            </Badge>
                          </TableCell>

                          <TableCell>
                            <p className="text-xs font-bold text-slate-900">{emp.designation || 'Staff Member'}</p>
                            <p className="text-[11px] text-slate-500">{emp.department || 'General'}</p>
                          </TableCell>

                          <TableCell>
                            <div className="flex flex-col gap-0.5">
                              <Badge className={`text-[10px] font-bold w-fit ${
                                (!emp.status || emp.status === 'Active') ? 'bg-emerald-500 text-white' :
                                emp.status === 'Resigned' ? 'bg-amber-500 text-white' :
                                emp.status === 'Service Completed' ? 'bg-blue-600 text-white' :
                                emp.status === 'Terminated' ? 'bg-rose-600 text-white' :
                                'bg-slate-400 text-white'
                              }`}>
                                {emp.status || 'Active'}
                              </Badge>
                              {emp.serviceCompletionDate && (
                                <span className="text-[10px] text-blue-700 font-bold">
                                  End: {new Date(emp.serviceCompletionDate).toLocaleDateString()}
                                </span>
                              )}
                            </div>
                          </TableCell>

                          {/* Contextual Academic Management Shortcut */}
                          <TableCell>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => openTeachingClassAssignment(emp)}
                                className="h-7 rounded-lg border-indigo-200 bg-indigo-50 px-2 text-[10px] font-bold text-indigo-700 hover:bg-indigo-100"
                                title="Choose which Class Management classes this staff member teaches"
                              >
                                <Layers className="mr-1 h-3 w-3" />Classes ({emp.teachingClasses?.length || 0})
                              </Button>
                              {hasTimetableRole ? <>
                                <Link
                                  href={`/dashboard/academics?tab=workload&teacherId=${encodeURIComponent(emp.id)}`}
                                  className="inline-flex items-center gap-1 text-[10px] font-bold text-indigo-600 hover:text-indigo-800 bg-indigo-50 hover:bg-indigo-100 px-2 py-1 rounded-lg transition-colors"
                                >
                                  <Target className="h-3 w-3" /> Workload
                                </Link>
                                <Link
                                  href={`/dashboard/academics?tab=timetable-editor&teacherId=${encodeURIComponent(emp.id)}`}
                                  className="inline-flex items-center gap-1 text-[10px] font-bold text-blue-600 hover:text-blue-800 bg-blue-50 hover:bg-blue-100 px-2 py-1 rounded-lg transition-colors"
                                >
                                  <CalendarDays className="h-3 w-3" /> Timetable
                                </Link>
                              </> : <span className="text-[11px] text-slate-400 italic">Non-teaching staff</span>}
                            </div>
                          </TableCell>

                          <TableCell className="text-right pr-6">
                            <div className="flex items-center justify-end gap-1.5">
                              <StaffDossierDialog
                                employee={emp}
                                trigger={
                                  <Button size="sm" variant="outline" className="h-8 rounded-xl font-bold text-xs gap-1.5 shadow-2xs">
                                    <FileText className="h-3.5 w-3.5 text-indigo-600" /> Open Dossier
                                  </Button>
                                }
                              />

                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    className="h-8 w-8 p-0 rounded-xl hover:bg-slate-100 text-slate-600"
                                    title="Lifecycle Actions"
                                  >
                                    <MoreVertical className="h-4 w-4" />
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end" className="w-56 p-2 rounded-2xl shadow-2xl border-slate-200 bg-white">
                                  <DropdownMenuLabel className="text-[10px] font-black uppercase text-slate-400 px-2 py-1">
                                    Lifecycle & Status
                                  </DropdownMenuLabel>
                                  <DropdownMenuItem
                                    onClick={() => {
                                      setHubStatusEmp(emp);
                                      setHubNewStatus('Active');
                                      setHubCompletionDate('');
                                      setHubStatusRemarks('');
                                    }}
                                    className="text-xs font-bold text-emerald-700 flex items-center gap-2 cursor-pointer rounded-xl"
                                  >
                                    <CheckCircle className="h-3.5 w-3.5" />
                                    <span>Activate (Set Active)</span>
                                  </DropdownMenuItem>
                                  <DropdownMenuItem
                                    onClick={() => {
                                      setHubStatusEmp(emp);
                                      setHubNewStatus('Inactive');
                                      setHubCompletionDate(emp.serviceCompletionDate ? emp.serviceCompletionDate.split('T')[0] : '');
                                      setHubStatusRemarks(emp.statusRemarks || '');
                                    }}
                                    className="text-xs font-bold text-slate-700 flex items-center gap-2 cursor-pointer rounded-xl"
                                  >
                                    <UserMinus className="h-3.5 w-3.5" />
                                    <span>Deactivate Staff</span>
                                  </DropdownMenuItem>
                                  <DropdownMenuItem
                                    onClick={() => {
                                      setHubStatusEmp(emp);
                                      setHubNewStatus('Resigned');
                                      setHubCompletionDate(emp.serviceCompletionDate ? emp.serviceCompletionDate.split('T')[0] : new Date().toISOString().split('T')[0]);
                                      setHubStatusRemarks(emp.statusRemarks || 'Resigned');
                                    }}
                                    className="text-xs font-bold text-amber-700 flex items-center gap-2 cursor-pointer rounded-xl"
                                  >
                                    <LogOut className="h-3.5 w-3.5" />
                                    <span>Mark Resigned</span>
                                  </DropdownMenuItem>
                                  <DropdownMenuItem
                                    onClick={() => {
                                      setHubStatusEmp(emp);
                                      setHubNewStatus('Service Completed');
                                      setHubCompletionDate(emp.serviceCompletionDate ? emp.serviceCompletionDate.split('T')[0] : (emp.contractEndDate ? emp.contractEndDate.split('T')[0] : new Date().toISOString().split('T')[0]));
                                      setHubStatusRemarks(emp.statusRemarks || 'Service Completed');
                                    }}
                                    className="text-xs font-bold text-blue-700 flex items-center gap-2 cursor-pointer rounded-xl"
                                  >
                                    <Award className="h-3.5 w-3.5" />
                                    <span>Service Completed</span>
                                  </DropdownMenuItem>
                                  <DropdownMenuSeparator className="my-1" />
                                  <DropdownMenuItem
                                    onClick={() => setHubEmpToDelete(emp)}
                                    className="text-xs font-bold text-rose-600 flex items-center gap-2 cursor-pointer rounded-xl hover:bg-rose-50"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                    <span>Delete Record</span>
                                  </DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* 3. NON-TEACHING DUTIES TAB */}
        <TabsContent value="non-teaching-duties" className="space-y-6 m-0">
          <Card className="rounded-3xl border-slate-200 shadow-sm overflow-hidden bg-white">
            <CardHeader className="border-b p-5 md:p-6 bg-slate-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <CardTitle className="text-lg md:text-xl font-black text-slate-900">
                  Non-Teaching Duties & Administrative Responsibilities
                </CardTitle>
                <CardDescription className="text-xs text-slate-500">
                  Track institutional responsibilities assigned to non-teaching personnel (separate from academic periods)
                </CardDescription>
                {/* Category Quick Filter */}
                <div className="flex flex-wrap items-center gap-1.5 mt-3">
                  <button
                    type="button"
                    onClick={() => setDutyCategoryFilter('ALL')}
                    className={`px-3 py-1 rounded-xl text-xs font-bold transition-all ${
                      dutyCategoryFilter === 'ALL'
                        ? 'bg-emerald-600 text-white shadow-sm'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    All Duties ({duties.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setDutyCategoryFilter('NON_TEACHING')}
                    className={`px-3 py-1 rounded-xl text-xs font-bold transition-all ${
                      dutyCategoryFilter === 'NON_TEACHING'
                        ? 'bg-emerald-600 text-white shadow-sm'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    Non-Teaching Staff
                  </button>
                  <button
                    type="button"
                    onClick={() => setDutyCategoryFilter('TEACHING')}
                    className={`px-3 py-1 rounded-xl text-xs font-bold transition-all ${
                      dutyCategoryFilter === 'TEACHING'
                        ? 'bg-amber-600 text-white shadow-sm'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    Teaching Faculty Assigned
                  </button>
                </div>
              </div>
              <Dialog open={isAddDutyOpen} onOpenChange={setIsAddDutyOpen}>
                <DialogTrigger asChild>
                  <Button className="rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs h-10 px-4">
                    <Plus className="mr-1.5 h-4 w-4" /> Assign New Duty
                  </Button>
                </DialogTrigger>
                <DialogContent className="max-w-md rounded-3xl p-6">
                  <DialogHeader>
                    <DialogTitle className="text-lg font-black">Assign Institutional Duty</DialogTitle>
                    <DialogDescription className="text-xs">Allocate non-teaching responsibility to staff.</DialogDescription>
                  </DialogHeader>
                  <div className="space-y-3 py-2 text-xs">
                    {/* Toggle: Option to allocate non-teaching duty to teaching faculty */}
                    <div className="flex items-center justify-between p-3 rounded-2xl bg-slate-50 border border-slate-200">
                      <div>
                        <Label className="text-xs font-bold text-slate-900 block cursor-pointer">
                          Allow Allocating to Teaching Faculty
                        </Label>
                        <span className="text-[10px] text-muted-foreground block mt-0.5">
                          {allowTeachingForDuty ? 'Active: Showing All Staff (Teaching & Non-Teaching)' : 'Default: Non-Teaching Staff Only'}
                        </span>
                      </div>
                      <Switch checked={allowTeachingForDuty} onCheckedChange={setAllowTeachingForDuty} />
                    </div>

                    <div className="space-y-1">
                      <Label>Employee ({dutyEligibleStaff.length} available)</Label>
                      <Select value={newDutyForm.employeeId} onValueChange={v => setNewDutyForm(p => ({ ...p, employeeId: v }))}>
                        <SelectTrigger className="h-9 rounded-xl font-bold">
                          <SelectValue placeholder="Select staff member" />
                        </SelectTrigger>
                        <SelectContent className="max-h-56">
                          {dutyEligibleStaff.map(e => (
                            <SelectItem key={e.id} value={e.id}>
                              {e.name} ({e.designation || 'Staff'}) {isTeachingStaff(e) ? '• Teaching Faculty' : '• Non-Teaching'}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1">
                      <Label>Duty Title</Label>
                      <Input
                        value={newDutyForm.dutyTitle}
                        onChange={e => setNewDutyForm(p => ({ ...p, dutyTitle: e.target.value }))}
                        placeholder="e.g. Morning Assembly Gate Protocol"
                        className="h-9 rounded-xl"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <Label>Frequency</Label>
                        <Select value={newDutyForm.frequency} onValueChange={(v: any) => setNewDutyForm(p => ({ ...p, frequency: v }))}>
                          <SelectTrigger className="h-9 rounded-xl font-bold"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="daily">Daily</SelectItem>
                            <SelectItem value="weekly">Weekly</SelectItem>
                            <SelectItem value="monthly">Monthly</SelectItem>
                            <SelectItem value="as_needed">As Needed</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1">
                        <Label>Due / Review Date</Label>
                        <Input
                          type="date"
                          value={newDutyForm.dueDate}
                          onChange={e => setNewDutyForm(p => ({ ...p, dueDate: e.target.value }))}
                          className="h-9 rounded-xl"
                        />
                      </div>
                    </div>
                    <div className="space-y-1">
                      <Label>Duty Description & Instructions</Label>
                      <Textarea
                        value={newDutyForm.description}
                        onChange={e => setNewDutyForm(p => ({ ...p, description: e.target.value }))}
                        rows={3}
                        className="rounded-xl text-xs"
                      />
                    </div>
                  </div>
                  <DialogFooter>
                    <Button variant="outline" onClick={() => setIsAddDutyOpen(false)}>Cancel</Button>
                    <Button onClick={handleCreateDuty} className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold">Assign Duty</Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-slate-50/80 text-[11px] font-black uppercase text-slate-600">
                    <TableHead className="pl-6">Officer & Duty</TableHead>
                    <TableHead>Department</TableHead>
                    <TableHead>Frequency</TableHead>
                    <TableHead>Due Date</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right pr-6">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {duties
                    .filter(d => {
                      if (dutyCategoryFilter === 'ALL') return true;
                      const emp = branchEmployees.find(e => e.id === d.employeeId || e.name === d.employeeName);
                      const isTeaching = emp ? isTeachingStaff(emp) : false;
                      return dutyCategoryFilter === 'TEACHING' ? isTeaching : !isTeaching;
                    })
                    .map(d => {
                      const assignedEmp = branchEmployees.find(e => e.id === d.employeeId || e.name === d.employeeName);
                      const isTeaching = assignedEmp ? isTeachingStaff(assignedEmp) : false;

                      return (
                        <TableRow key={d.id} className="hover:bg-slate-50/60">
                          <TableCell className="pl-6 py-3.5">
                            <p className="font-black text-xs text-slate-900">{d.dutyTitle}</p>
                            <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                              <span className="text-[11px] text-slate-500 font-medium">
                                Assigned: {d.employeeName} · Assigned by {d.assignedOfficerName}
                              </span>
                              {isTeaching ? (
                                <Badge variant="outline" className="border-amber-300 text-amber-800 bg-amber-50 text-[9px] font-bold">
                                  Teaching Faculty
                                </Badge>
                              ) : (
                                <Badge variant="secondary" className="text-[9px] font-bold text-slate-600">
                                  Non-Teaching Staff
                                </Badge>
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="text-xs font-bold text-slate-700">{d.department}</TableCell>
                          <TableCell>
                            <Badge variant="outline" className="text-[10px] uppercase font-bold">
                              {d.frequency}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-xs text-slate-600 font-mono">{d.dueDate || 'Ongoing'}</TableCell>
                          <TableCell>
                            <Badge className={`text-[10px] font-bold ${d.status === 'completed' ? 'bg-emerald-500 text-white' : 'bg-amber-500 text-white'}`}>
                              {d.status}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right pr-6">
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={async () => {
                                const nextStatus = d.status === 'completed' ? 'pending' : 'completed';
                                try {
                                  await updateRecord('duty', d.id, { status: nextStatus, updatedAt: new Date().toISOString() });
                                  toast({ title: 'Duty Status Updated', description: `${d.dutyTitle} is now ${nextStatus}.` });
                                } catch (error: unknown) {
                                  toast({ variant: 'destructive', title: 'Duty status not saved', description: (error instanceof Error ? error.message : String(error)) || 'Try again.' });
                                }
                              }}
                              className="h-8 text-xs font-bold"
                            >
                              {d.status === 'completed' ? 'Reopen' : 'Mark Completed'}
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* 4. TASK ALLOCATIONS TAB */}
        <TabsContent value="tasks" className="space-y-6 m-0">
          <Card className="rounded-3xl border-slate-200 shadow-sm overflow-hidden bg-white">
            <CardHeader className="border-b p-5 md:p-6 bg-slate-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <CardTitle className="text-lg md:text-xl font-black text-slate-900">
                  Duty & Administrative Task Allocations
                </CardTitle>
                <CardDescription className="text-xs text-slate-500">
                  Allocate and monitor institutional projects, audits and departmental tasks
                </CardDescription>
                {/* Category Quick Filter */}
                <div className="flex flex-wrap items-center gap-1.5 mt-3">
                  <button
                    type="button"
                    onClick={() => setTaskCategoryFilter('ALL')}
                    className={`px-3 py-1 rounded-xl text-xs font-bold transition-all ${
                      taskCategoryFilter === 'ALL'
                        ? 'bg-blue-600 text-white shadow-sm'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    All Tasks ({tasks.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setTaskCategoryFilter('NON_TEACHING')}
                    className={`px-3 py-1 rounded-xl text-xs font-bold transition-all ${
                      taskCategoryFilter === 'NON_TEACHING'
                        ? 'bg-blue-600 text-white shadow-sm'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    Non-Teaching Staff
                  </button>
                  <button
                    type="button"
                    onClick={() => setTaskCategoryFilter('TEACHING')}
                    className={`px-3 py-1 rounded-xl text-xs font-bold transition-all ${
                      taskCategoryFilter === 'TEACHING'
                        ? 'bg-amber-600 text-white shadow-sm'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    Teaching Faculty Assigned
                  </button>
                </div>
              </div>
              <Dialog open={isAddTaskOpen} onOpenChange={setIsAddTaskOpen}>
                <DialogTrigger asChild>
                  <Button className="rounded-2xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs h-10 px-4">
                    <Plus className="mr-1.5 h-4 w-4" /> Create New Task
                  </Button>
                </DialogTrigger>
                <DialogContent className="max-w-md rounded-3xl p-6">
                  <DialogHeader>
                    <DialogTitle className="text-lg font-black">Allocate Administrative Task</DialogTitle>
                    <DialogDescription className="text-xs">Assign administrative responsibility with progress tracking.</DialogDescription>
                  </DialogHeader>
                  <div className="space-y-3 py-2 text-xs">
                    {/* Toggle: Option to allocate task to teaching faculty */}
                    <div className="flex items-center justify-between p-3 rounded-2xl bg-slate-50 border border-slate-200">
                      <div>
                        <Label className="text-xs font-bold text-slate-900 block cursor-pointer">
                          Allow Allocating to Teaching Faculty
                        </Label>
                        <span className="text-[10px] text-muted-foreground block mt-0.5">
                          {allowTeachingForTask ? 'Active: Showing All Staff (Teaching & Non-Teaching)' : 'Default: Non-Teaching Staff Only'}
                        </span>
                      </div>
                      <Switch checked={allowTeachingForTask} onCheckedChange={setAllowTeachingForTask} />
                    </div>

                    <div className="space-y-1">
                      <Label>Task Title</Label>
                      <Input
                        value={newTaskForm.title}
                        onChange={e => setNewTaskForm(p => ({ ...p, title: e.target.value }))}
                        placeholder="e.g. Annual Audit Voucher Verification"
                        className="h-9 rounded-xl"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label>Assignee ({taskEligibleStaff.length} available)</Label>
                      <Select value={newTaskForm.employeeId} onValueChange={v => setNewTaskForm(p => ({ ...p, employeeId: v }))}>
                        <SelectTrigger className="h-9 rounded-xl font-bold"><SelectValue placeholder="Select staff member" /></SelectTrigger>
                        <SelectContent className="max-h-56">
                          {taskEligibleStaff.map(e => (
                            <SelectItem key={e.id} value={e.id}>
                              {e.name} ({e.designation || 'Staff'}) {isTeachingStaff(e) ? '• Teaching Faculty' : '• Non-Teaching'}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <Label>Priority</Label>
                        <Select value={newTaskForm.priority} onValueChange={(v: any) => setNewTaskForm(p => ({ ...p, priority: v }))}>
                          <SelectTrigger className="h-9 rounded-xl font-bold"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="low">Low</SelectItem>
                            <SelectItem value="medium">Medium</SelectItem>
                            <SelectItem value="high">High</SelectItem>
                            <SelectItem value="urgent">Urgent</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1">
                        <Label>Due Date</Label>
                        <Input
                          type="date"
                          value={newTaskForm.dueDate}
                          onChange={e => setNewTaskForm(p => ({ ...p, dueDate: e.target.value }))}
                          className="h-9 rounded-xl"
                        />
                      </div>
                    </div>
                    <div className="space-y-1">
                      <Label>Instructions</Label>
                      <Textarea
                        value={newTaskForm.description}
                        onChange={e => setNewTaskForm(p => ({ ...p, description: e.target.value }))}
                        rows={3}
                        className="rounded-xl text-xs"
                      />
                    </div>
                  </div>
                  <DialogFooter>
                    <Button variant="outline" onClick={() => setIsAddTaskOpen(false)}>Cancel</Button>
                    <Button onClick={handleCreateTask} className="bg-blue-600 hover:bg-blue-700 text-white font-bold">Allocate Task</Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-slate-50/80 text-[11px] font-black uppercase text-slate-600">
                    <TableHead className="pl-6">Task & Instructions</TableHead>
                    <TableHead>Assignee</TableHead>
                    <TableHead>Priority</TableHead>
                    <TableHead>Progress</TableHead>
                    <TableHead>Due Date</TableHead>
                    <TableHead className="text-right pr-6">Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {tasks
                    .filter(t => {
                      if (taskCategoryFilter === 'ALL') return true;
                      const hasTeaching = t.assignedEmployeeIds.some(id => {
                        const emp = branchEmployees.find(e => e.id === id);
                        return emp ? isTeachingStaff(emp) : false;
                      });
                      return taskCategoryFilter === 'TEACHING' ? hasTeaching : !hasTeaching;
                    })
                    .map(t => {
                      const hasTeaching = t.assignedEmployeeIds.some(id => {
                        const emp = branchEmployees.find(e => e.id === id);
                        return emp ? isTeachingStaff(emp) : false;
                      });

                      return (
                        <TableRow key={t.id} className="hover:bg-slate-50/60">
                          <TableCell className="pl-6 py-3.5">
                            <p className="font-black text-xs text-slate-900">{t.title}</p>
                            <p className="text-[11px] text-slate-500 line-clamp-1">{t.description}</p>
                          </TableCell>
                          <TableCell className="text-xs font-bold text-slate-700">
                            <div>{t.assignedEmployeeNames.join(', ')}</div>
                            <div className="mt-1">
                              {hasTeaching ? (
                                <Badge variant="outline" className="border-amber-300 text-amber-800 bg-amber-50 text-[9px] font-bold">
                                  Teaching Faculty Assigned
                                </Badge>
                              ) : (
                                <Badge variant="secondary" className="text-[9px] font-bold text-slate-600">
                                  Non-Teaching Staff
                                </Badge>
                              )}
                            </div>
                          </TableCell>
                          <TableCell>
                            <Badge className={`text-[10px] font-black uppercase ${t.priority === 'urgent' || t.priority === 'high' ? 'bg-rose-500 text-white' : 'bg-slate-200 text-slate-800'}`}>
                              {t.priority}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <div className="w-28 space-y-1">
                              <div className="flex justify-between text-[10px] font-bold">
                                <span>{t.progressPercent}%</span>
                              </div>
                              <Progress value={t.progressPercent} className="h-1.5" />
                            </div>
                          </TableCell>
                          <TableCell className="text-xs font-mono text-slate-600">{t.dueDate}</TableCell>
                          <TableCell className="text-right pr-6">
                            <Badge className={`text-[10px] font-bold ${t.status === 'completed' ? 'bg-emerald-500 text-white' : 'bg-blue-500 text-white'}`}>
                              {t.status}
                            </Badge>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* 5. RECRUITMENT & VACANCIES TAB */}


        {/* 6. EMPLOYEE SERVICE BOOK TAB */}
        <TabsContent value="service-book" className="space-y-6 m-0">
          <Card className="rounded-3xl border-slate-200 shadow-sm overflow-hidden bg-white">
            <CardHeader className="border-b p-5 md:p-6 bg-slate-50/50 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <CardTitle className="text-lg md:text-xl font-black text-slate-900">
                  Digital Employee Service Book & Career History
                </CardTitle>
                <CardDescription className="text-xs text-slate-500">
                  Authoritative chronological record of appointments, transfers, promotions and increments
                </CardDescription>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button onClick={handleExportServiceBookPdf} variant="outline" className="h-9 rounded-xl font-bold text-xs">
                  <Printer className="mr-1.5 h-3.5 w-3.5" /> Print Service Book (PDF)
                </Button>
                <Dialog open={isAddServiceBookOpen} onOpenChange={setIsAddServiceBookOpen}>
                  <DialogTrigger asChild>
                    <Button className="h-9 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs">
                      <Plus className="mr-1.5 h-3.5 w-3.5" /> Add Service Entry
                    </Button>
                  </DialogTrigger>
                  <DialogContent className="max-w-md rounded-3xl p-6">
                    <DialogHeader>
                      <DialogTitle className="text-lg font-black">Record Service Book Entry</DialogTitle>
                      <DialogDescription className="text-xs">Add permanent career event to employee ledger.</DialogDescription>
                    </DialogHeader>
                    <div className="space-y-3 py-2 text-xs">
                      <div className="space-y-1">
                        <Label>Event Type</Label>
                        <Select value={newServiceEntryForm.entryType} onValueChange={(v: any) => setNewServiceEntryForm(p => ({ ...p, entryType: v }))}>
                          <SelectTrigger className="h-9 rounded-xl font-bold"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="Promotion">Promotion</SelectItem>
                            <SelectItem value="Annual Increment">Annual Increment</SelectItem>
                            <SelectItem value="Special Pay Increment">Special Pay Increment</SelectItem>
                            <SelectItem value="Department Transfer">Department Transfer</SelectItem>
                            <SelectItem value="Branch Transfer">Branch Transfer</SelectItem>
                            <SelectItem value="Commendation / Award">Commendation / Award</SelectItem>
                            <SelectItem value="Disciplinary Action">Disciplinary Action</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div className="space-y-1">
                          <Label>Event Date</Label>
                          <Input
                            type="date"
                            value={newServiceEntryForm.entryDate}
                            onChange={e => setNewServiceEntryForm(p => ({ ...p, entryDate: e.target.value }))}
                            className="h-9 rounded-xl"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label>Order / Sanction No.</Label>
                          <Input
                            value={newServiceEntryForm.orderNumber}
                            onChange={e => setNewServiceEntryForm(p => ({ ...p, orderNumber: e.target.value }))}
                            placeholder="SGPC/EDU/2026/..."
                            className="h-9 rounded-xl"
                          />
                        </div>
                      </div>
                      <div className="space-y-1">
                        <Label>Subject / Title</Label>
                        <Input
                          value={newServiceEntryForm.title}
                          onChange={e => setNewServiceEntryForm(p => ({ ...p, title: e.target.value }))}
                          placeholder="e.g. Promotion to Senior Lecturer"
                          className="h-9 rounded-xl"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label>Description & Details</Label>
                        <Textarea
                          value={newServiceEntryForm.description}
                          onChange={e => setNewServiceEntryForm(p => ({ ...p, description: e.target.value }))}
                          rows={3}
                          className="rounded-xl text-xs"
                        />
                      </div>
                    </div>
                    <DialogFooter>
                      <Button variant="outline" onClick={() => setIsAddServiceBookOpen(false)}>Cancel</Button>
                      <Button onClick={handleCreateServiceBookEntry} className="bg-purple-600 hover:bg-purple-700 text-white font-bold">Save Entry</Button>
                    </DialogFooter>
                  </DialogContent>
                </Dialog>
              </div>
            </CardHeader>

            <CardContent className="p-6 space-y-6">
              {/* Employee Selection */}
              <div className="flex items-center gap-3 max-w-sm">
                <Label className="text-xs font-bold shrink-0">Select Staff Member:</Label>
                <Select value={selectedServiceBookEmpId} onValueChange={setSelectedServiceBookEmpId}>
                  <SelectTrigger className="h-9 rounded-xl font-bold text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {branchEmployees.map(e => (
                      <SelectItem key={e.id} value={e.id}>{e.name} ({e.staffId || e.id})</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Service History Timeline */}
              <div className="relative border-l-2 border-indigo-200 ml-4 space-y-6 py-2">
                {serviceBookEntries
                  .filter(entry => entry.employeeId === selectedServiceBookEmpId || !entry.employeeId)
                  .map(entry => (
                    <div key={entry.id} className="relative pl-6">
                      <div className="absolute -left-2.5 top-1 h-5 w-5 rounded-full border-2 border-white bg-indigo-600 shadow-xs" />
                      <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/50 space-y-1.5">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <Badge variant="outline" className="text-[10px] uppercase font-black bg-indigo-50 text-indigo-700 border-indigo-200">
                              {entry.entryType}
                            </Badge>
                            <span className={`text-[10px] font-bold ${entry.verificationStatus === 'verified' ? 'text-emerald-700' : 'text-amber-700'}`}>
                              {serviceEntryVerificationLabel(entry as any)}
                            </span>
                          </div>
                          <span className="text-xs font-mono font-bold text-slate-500">{entry.entryDate}</span>
                        </div>
                        <h4 className="text-sm font-black text-slate-900">{entry.title}</h4>
                        <p className="text-xs text-slate-600 leading-relaxed">{entry.description}</p>
                        <div className="pt-1 flex items-center justify-between text-[11px] text-slate-500 font-medium">
                          <span>Sanction: {entry.orderNumber || 'SGPC Secretariat Order'}</span>
                          <span>Authorized by: {entry.authorizedBy || 'Not recorded'}</span>
                        </div>
                      </div>
                    </div>
                  ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* 7. VERIFICATION DESK TAB */}
        <TabsContent value="verification" className="space-y-6 m-0">
          <StaffVerificationDashboard />
        </TabsContent>

        {/* 7B. STAFF BENEFICIARIES TAB */}
        <TabsContent value="beneficiaries" className="space-y-6 m-0">
          <StaffBeneficiariesTab branchId={selectedBranchId} />
        </TabsContent>

        {/* 8. PERFORMANCE & TRAINING TAB */}


        {/* 9. WORKFORCE REPORTS TAB */}
        <TabsContent value="reports" className="space-y-6 m-0">
          <Card className="rounded-3xl border-slate-200 shadow-sm p-6 space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <div>
                <h3 className="text-base font-black text-slate-900">Workforce & HR Reports Centre</h3>
                <p className="text-xs text-slate-500">Generate executive workforce rosters, category breakdowns and compliance reports</p>
              </div>
              <Button onClick={handleExportDirectoryExcel} className="rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs h-9">
                <Download className="mr-1.5 h-3.5 w-3.5" /> Full Staff Register (.xlsx)
              </Button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
              <div className="p-4 rounded-2xl border bg-slate-50 space-y-2">
                <h4 className="text-xs font-black text-slate-900">Faculty Workload & Roster</h4>
                <p className="text-[11px] text-slate-500">Export teaching staff period allocations and curriculum coverage.</p>
                <Button size="sm" variant="outline" onClick={() => router.push('/dashboard/academics?tab=workload')} className="text-xs font-bold">
                  Open Academic Workload →
                </Button>
              </div>

              <div className="p-4 rounded-2xl border bg-slate-50 space-y-2">
                <h4 className="text-xs font-black text-slate-900">Staff Service Books</h4>
                <p className="text-[11px] text-slate-500">Generate printable PDF service ledgers with promotion and increment history.</p>
                <Button size="sm" variant="outline" onClick={() => handleTabChange('service-book')} className="text-xs font-bold">
                  Open Service Books →
                </Button>
              </div>

              <div className="p-4 rounded-2xl border bg-slate-50 space-y-2">
                <h4 className="text-xs font-black text-slate-900">Document Compliance</h4>
                <p className="text-[11px] text-slate-500">Verify missing 10th DMC, appointment letters and police clearances.</p>
                <Button size="sm" variant="outline" onClick={() => handleTabChange('verification')} className="text-xs font-bold">
                  Open Verification Desk →
                </Button>
              </div>
            </div>
          </Card>
        </TabsContent>


      </Tabs>

      <Dialog open={classAssignmentEmployee !== null} onOpenChange={(open) => { if (!open) setClassAssignmentEmployee(null); }}>
        <DialogContent className="max-h-[85vh] overflow-y-auto rounded-3xl sm:max-w-xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg font-black">
              <Layers className="h-5 w-5 text-indigo-600" /> Teaching Class Assignment
            </DialogTitle>
            <DialogDescription>
              Select the classes {classAssignmentEmployee?.name} teaches. Classes come from Class Management; this assignment controls which faculty appear in that class’s timetable palette.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            {teachingClassOptions.length ? teachingClassOptions.map(className => (
              <label key={className} className="flex cursor-pointer items-center gap-3 rounded-xl border border-slate-200 px-3 py-2.5 hover:bg-indigo-50/50">
                <Checkbox
                  checked={selectedTeachingClasses.includes(className)}
                  onCheckedChange={checked => setSelectedTeachingClasses(current => checked === true
                    ? [...new Set([...current, className])]
                    : current.filter(item => item !== className))}
                />
                <span className="text-sm font-semibold text-slate-800">{className}</span>
                <span className="ml-auto text-[10px] text-slate-400">
                  {(classFees || []).filter(item => (item.name || item.className) === className).length} section(s)
                </span>
              </label>
            )) : <p className="rounded-xl border border-dashed p-6 text-center text-sm text-slate-500">No classes found for this staff member’s branch in Class Management.</p>}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setClassAssignmentEmployee(null)}>Cancel</Button>
            <Button type="button" onClick={saveTeachingClassAssignment} disabled={isSavingTeachingClasses || teachingClassOptions.length === 0}>
              {isSavingTeachingClasses ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}Save class assignment
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Staff Lifecycle Status & Service Completion Date Dialog */}
      <Dialog open={!!hubStatusEmp} onOpenChange={(open) => { if (!open) setHubStatusEmp(null); }}>
        <DialogContent className="max-w-md rounded-3xl p-6 bg-white text-slate-900 border-none shadow-2xl">
          <DialogHeader>
            <DialogTitle className="text-lg font-black flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-indigo-600" />
              <span>Update Staff Lifecycle Status</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500 font-semibold">
              Manage separation, resignation, service completion date, or deactivate {hubStatusEmp?.name}.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <span className="text-[10px] font-black uppercase text-slate-500">Lifecycle Status</span>
              <Select value={hubNewStatus} onValueChange={(val: any) => setHubNewStatus(val)}>
                <SelectTrigger className="h-10 rounded-xl bg-slate-50 font-bold border-slate-200">
                  <SelectValue placeholder="Select Status" />
                </SelectTrigger>
                <SelectContent className="rounded-xl">
                  <SelectItem value="Active" className="font-bold text-emerald-700">Active</SelectItem>
                  <SelectItem value="Inactive" className="font-bold text-slate-700">Inactive (Deactivated)</SelectItem>
                  <SelectItem value="Resigned" className="font-bold text-amber-700">Resigned</SelectItem>
                  <SelectItem value="Service Completed" className="font-bold text-blue-700">Service Completed</SelectItem>
                  <SelectItem value="Terminated" className="font-bold text-rose-700">Terminated</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {(hubNewStatus === 'Service Completed' || hubNewStatus === 'Resigned' || hubNewStatus === 'Inactive') && (
              <div className="space-y-1.5">
                <span className="text-[10px] font-black uppercase text-indigo-700">Service Completion / Relieving Date</span>
                <Input
                  type="date"
                  value={hubCompletionDate}
                  onChange={(e) => setHubCompletionDate(e.target.value)}
                  className="h-10 rounded-xl bg-slate-50 font-bold border-indigo-200"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <span className="text-[10px] font-black uppercase text-slate-500">Remarks / Reason</span>
              <Input
                value={hubStatusRemarks}
                onChange={(e) => setHubStatusRemarks(e.target.value)}
                placeholder="e.g. Tenure completed, Relieved on NOC"
                className="h-10 rounded-xl bg-slate-50 font-bold border-slate-200"
              />
            </div>
          </div>

          <DialogFooter className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setHubStatusEmp(null)} className="rounded-xl font-bold">
              Cancel
            </Button>
            <Button onClick={handleHubUpdateStatus} className="rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold">
              Save Status
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Alert */}
      <AlertDialog open={!!hubEmpToDelete} onOpenChange={(open) => { if (!open) setHubEmpToDelete(null); }}>
        <AlertDialogContent className="rounded-3xl p-6 bg-white text-slate-900 border-none shadow-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-lg font-black text-rose-600 flex items-center gap-2">
              <Trash2 className="h-5 w-5" />
              <span>Delete Staff Record?</span>
            </AlertDialogTitle>
            <AlertDialogDescription className="text-xs text-slate-600 font-medium">
            Permanent deletion of <strong className="text-slate-900">{hubEmpToDelete?.name}</strong> is checked against linked salary, attendance, leave, advance, service, duty, task and document records before it runs.
          </AlertDialogDescription>
          <div className={`rounded-2xl border p-3 text-[11px] font-semibold ${hubDeleteDecision.allowed ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-rose-200 bg-rose-50 text-rose-800'}`}>
            <p>{hubDeleteDecision.message}</p>
            {hubDeleteDecision.blockers.length > 0 && (
              <ul className="mt-2 list-disc pl-4 space-y-0.5">
                {hubDeleteDecision.blockers.map((blocker) => (
                  <li key={blocker.key}>{blocker.label}: {blocker.count}</li>
                ))}
              </ul>
            )}
          </div>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex flex-wrap justify-end gap-2 pt-4">
            <AlertDialogCancel className="rounded-xl font-bold">
              Cancel
            </AlertDialogCancel>
            {!hubDeleteDecision.allowed && (
              <Button
                type="button"
                variant="outline"
                className="rounded-xl border-amber-300 font-bold text-amber-800"
                onClick={() => {
                  const employee = hubEmpToDelete;
                  setHubEmpToDelete(null);
                  if (employee) {
                    setHubStatusEmp(employee);
                    setHubNewStatus('Inactive');
                    setHubCompletionDate(new Date().toISOString().split('T')[0]);
                    setHubStatusRemarks('Archived instead of permanent deletion');
                  }
                }}
              >
                Archive instead
              </Button>
            )}
            <AlertDialogAction
              onClick={handleHubDeleteEmployee}
              disabled={!hubDeleteDecision.allowed}
              className="rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold disabled:opacity-50"
            >
              Confirm Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
