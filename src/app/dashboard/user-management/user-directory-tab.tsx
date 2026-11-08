'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Search,
  Filter,
  X,
  RotateCcw,
  Users,
  ShieldCheck,
  ShieldAlert,
  KeyRound,
  Link2,
  Unlink,
  CheckCircle2,
  AlertTriangle,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  MoreHorizontal,
  Eye,
  Edit,
  Lock,
  UserCheck,
  UserX,
  Building2,
  Briefcase,
  Layers,
  ExternalLink,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import type { DirectoryUserRecord, DirectoryFilters } from './types';
import type { Employee, Branch } from '@/lib/types';
import Link from 'next/link';

interface UserDirectoryTabProps {
  records: DirectoryUserRecord[];
  employees: Employee[];
  branches: Branch[];
  initialFilters?: Partial<DirectoryFilters>;
  onSelectUserForProfile: (user: DirectoryUserRecord) => void;
  onToggle2FA?: (memberId: string, enabled: boolean) => Promise<void> | void;
  onToggleStatus?: (memberId: string, currentStatus: string) => Promise<void> | void;
  onOpenEditUser?: (user: DirectoryUserRecord) => void;
  onOpenEditPassword?: (user: DirectoryUserRecord) => void;
  onOpenLinkDossier?: (user: DirectoryUserRecord) => void;
  currentUserRole?: string;
}

export function UserDirectoryTab({
  records,
  employees,
  branches,
  initialFilters,
  onSelectUserForProfile,
  onToggle2FA,
  onToggleStatus,
  onOpenEditUser,
  onOpenEditPassword,
  onOpenLinkDossier,
  currentUserRole,
}: UserDirectoryTabProps) {
  // Filter state
  const [filters, setFilters] = React.useState<DirectoryFilters>({
    searchQuery: initialFilters?.searchQuery || '',
    staffCategory: initialFilters?.staffCategory || 'all',
    department: initialFilters?.department || 'all',
    designation: initialFilters?.designation || 'all',
    employmentStatus: initialFilters?.employmentStatus || 'all',
    accountStatus: initialFilters?.accountStatus || 'all',
    accountLinkingStatus: initialFilters?.accountLinkingStatus || 'all',
    systemRole: initialFilters?.systemRole || 'all',
  });

  // Sync if initialFilters changes
  React.useEffect(() => {
    if (initialFilters) {
      setFilters(prev => ({
        ...prev,
        ...initialFilters,
      }));
    }
  }, [initialFilters]);

  // Sort state
  const [sortField, setSortField] = React.useState<'name' | 'designation' | 'joiningDate' | 'accountStatus'>('name');
  const [sortDirection, setSortDirection] = React.useState<'asc' | 'desc'>('asc');

  // Pagination state
  const [pageSize, setPageSize] = React.useState<number>(25);
  const [currentPage, setCurrentPage] = React.useState<number>(1);

  // Dynamic filter options extracted from actual HR employees & directory records
  const dynamicCategories = React.useMemo(() => {
    const set = new Set<string>();
    records.forEach(r => {
      if (r.staffCategory && r.staffCategory.trim()) set.add(r.staffCategory.trim());
    });
    employees.forEach(e => {
      if (e.staffCategory && e.staffCategory.trim()) set.add(e.staffCategory.trim());
    });
    return Array.from(set).sort();
  }, [records, employees]);

  const dynamicDepartments = React.useMemo(() => {
    const set = new Set<string>();
    records.forEach(r => {
      if (r.department && r.department.trim()) set.add(r.department.trim());
    });
    employees.forEach(e => {
      if (e.department && e.department.trim()) set.add(e.department.trim());
    });
    return Array.from(set).sort();
  }, [records, employees]);

  const dynamicDesignations = React.useMemo(() => {
    const set = new Set<string>();
    records.forEach(r => {
      if (r.designation && r.designation.trim()) set.add(r.designation.trim());
    });
    employees.forEach(e => {
      if (e.designation && e.designation.trim()) set.add(e.designation.trim());
    });
    return Array.from(set).sort();
  }, [records, employees]);

  // Reset all filters
  const handleResetFilters = () => {
    setFilters({
      searchQuery: '',
      staffCategory: 'all',
      department: 'all',
      designation: 'all',
      employmentStatus: 'all',
      accountStatus: 'all',
      accountLinkingStatus: 'all',
      systemRole: 'all',
    });
    setCurrentPage(1);
  };

  // Check if any filter is active
  const hasActiveFilters = React.useMemo(() => {
    return (
      Boolean(filters.searchQuery.trim()) ||
      filters.staffCategory !== 'all' ||
      filters.department !== 'all' ||
      filters.designation !== 'all' ||
      filters.employmentStatus !== 'all' ||
      filters.accountStatus !== 'all' ||
      filters.accountLinkingStatus !== 'all' ||
      filters.systemRole !== 'all'
    );
  }, [filters]);

  // Filter application
  const filteredRecords = React.useMemo(() => {
    return records.filter(r => {
      // 1. Text Search across name, email, employeeId, biometricId, phone, designation, department
      if (filters.searchQuery.trim()) {
        const q = filters.searchQuery.toLowerCase().trim();
        const matchesName = String(r.name || '').toLowerCase().includes(q);
        const matchesEmail = String(r.email || '').toLowerCase().includes(q);
        const matchesEmpId = String(r.employeeId || '').toLowerCase().includes(q);
        const matchesBioId = String(r.biometricId || '').toLowerCase().includes(q);
        const matchesPhone = String(r.phone || r.mobileNumber || '').toLowerCase().includes(q);
        const matchesDesig = String(r.designation || r.role || '').toLowerCase().includes(q);
        const matchesDept = String(r.department || '').toLowerCase().includes(q);
        if (!matchesName && !matchesEmail && !matchesEmpId && !matchesBioId && !matchesPhone && !matchesDesig && !matchesDept) {
          return false;
        }
      }

      // 2. Staff Category
      if (filters.staffCategory !== 'all') {
        if (r.staffCategory.toLowerCase() !== filters.staffCategory.toLowerCase()) {
          return false;
        }
      }

      // 3. Department
      if (filters.department !== 'all') {
        if (r.department.toLowerCase() !== filters.department.toLowerCase()) {
          return false;
        }
      }

      // 4. Designation
      if (filters.designation !== 'all') {
        if (r.designation.toLowerCase() !== filters.designation.toLowerCase()) {
          return false;
        }
      }

      // 5. Employment Status
      if (filters.employmentStatus !== 'all') {
        if (r.employmentStatus.toLowerCase() !== filters.employmentStatus.toLowerCase()) {
          return false;
        }
      }

      // 6. Account Status
      if (filters.accountStatus !== 'all') {
        if (r.accountStatus !== filters.accountStatus) {
          return false;
        }
      }

      // 7. Account Linking Status
      if (filters.accountLinkingStatus !== 'all') {
        if (r.accountLinkingStatus !== filters.accountLinkingStatus) {
          return false;
        }
      }

      // 8. System Role
      if (filters.systemRole !== 'all') {
        if (r.systemRole !== filters.systemRole) {
          return false;
        }
      }

      return true;
    });
  }, [records, filters]);

  // Sorting
  const sortedRecords = React.useMemo(() => {
    return [...filteredRecords].sort((a, b) => {
      let cmp = 0;
      if (sortField === 'name') {
        cmp = a.name.localeCompare(b.name);
      } else if (sortField === 'designation') {
        cmp = (a.designation || '').localeCompare(b.designation || '');
      } else if (sortField === 'joiningDate') {
        cmp = (a.joiningDate || '').localeCompare(b.joiningDate || '');
      } else if (sortField === 'accountStatus') {
        cmp = a.accountStatus.localeCompare(b.accountStatus);
      }
      return sortDirection === 'asc' ? cmp : -cmp;
    });
  }, [filteredRecords, sortField, sortDirection]);

  // Pagination
  const totalPages = Math.ceil(sortedRecords.length / pageSize) || 1;
  const paginatedRecords = React.useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return sortedRecords.slice(start, start + pageSize);
  }, [sortedRecords, currentPage, pageSize]);

  // Sorting toggle helper
  const handleSortToggle = (field: 'name' | 'designation' | 'joiningDate' | 'accountStatus') => {
    if (sortField === field) {
      setSortDirection(prev => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  return (
    <div className="space-y-4 animate-in fade-in-50 duration-300">
      {/* ADVANCED MULTI-FILTER CONTROL PANEL */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-3xl p-4 shadow-xs space-y-3">
        {/* Row 1: Search bar, Role, Page Size & Reset */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <Input
              placeholder="Search staff name, email, employee ID, staff ID, phone, department..."
              value={filters.searchQuery}
              onChange={(e) => {
                setFilters(prev => ({ ...prev, searchQuery: e.target.value }));
                setCurrentPage(1);
              }}
              className="h-10 pl-10 pr-8 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border text-xs font-medium w-full shadow-inner"
            />
            {filters.searchQuery && (
              <button
                type="button"
                onClick={() => setFilters(prev => ({ ...prev, searchQuery: '' }))}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {/* System Role */}
            <Select
              value={filters.systemRole}
              onValueChange={(val) => {
                setFilters(prev => ({ ...prev, systemRole: val }));
                setCurrentPage(1);
              }}
            >
              <SelectTrigger className="h-10 rounded-2xl text-xs font-bold w-40 bg-slate-50 dark:bg-slate-800 border">
                <SelectValue placeholder="System Role" />
              </SelectTrigger>
              <SelectContent className="rounded-2xl shadow-xl">
                <SelectItem value="all" className="font-bold">All System Roles</SelectItem>
                <SelectItem value="branch" className="font-bold">Branch Desk</SelectItem>
                <SelectItem value="principal" className="font-bold">Principal Portals</SelectItem>
                <SelectItem value="head_office" className="font-bold">Head Office</SelectItem>
                <SelectItem value="admin" className="font-bold">Auditor / Admin</SelectItem>
                <SelectItem value="user" className="font-bold">Staff Members</SelectItem>
              </SelectContent>
            </Select>

            {/* Page Size */}
            <Select
              value={String(pageSize)}
              onValueChange={(val) => {
                setPageSize(Number(val));
                setCurrentPage(1);
              }}
            >
              <SelectTrigger className="h-10 rounded-2xl text-xs font-bold w-28 bg-slate-50 dark:bg-slate-800 border">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="rounded-2xl shadow-xl">
                <SelectItem value="10" className="font-bold">10 / page</SelectItem>
                <SelectItem value="25" className="font-bold">25 / page</SelectItem>
                <SelectItem value="50" className="font-bold">50 / page</SelectItem>
                <SelectItem value="100" className="font-bold">100 / page</SelectItem>
              </SelectContent>
            </Select>

            {/* Reset All Filters */}
            {hasActiveFilters && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleResetFilters}
                className="h-10 rounded-2xl font-black text-xs gap-1.5 border-rose-300 text-rose-700 dark:text-rose-400 bg-rose-50/50 hover:bg-rose-100"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset All Filters</span>
              </Button>
            )}
          </div>
        </div>

        {/* Row 2: Category, Department, Designation, Employment Status, Account Status, Account Linking */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 pt-1">
          {/* 1. Staff Category */}
          <div className="space-y-1">
            <label className="text-[10px] font-black uppercase text-slate-500 tracking-wider block">Staff Category</label>
            <Select
              value={filters.staffCategory}
              onValueChange={(val) => {
                setFilters(prev => ({ ...prev, staffCategory: val }));
                setCurrentPage(1);
              }}
            >
              <SelectTrigger className="h-9 rounded-xl text-xs font-bold bg-slate-50 dark:bg-slate-800 border">
                <SelectValue placeholder="All Categories" />
              </SelectTrigger>
              <SelectContent className="rounded-xl shadow-xl max-h-60">
                <SelectItem value="all" className="font-bold">All Categories</SelectItem>
                <SelectItem value="Academic Faculty" className="font-bold">Academic Faculty (Teaching)</SelectItem>
                <SelectItem value="Administrative Staff" className="font-bold">Administrative Staff</SelectItem>
                <SelectItem value="Accounts & Finance" className="font-bold">Accounts & Finance</SelectItem>
                <SelectItem value="Store & Inventory" className="font-bold">Store & Inventory</SelectItem>
                <SelectItem value="Transport & Fleet" className="font-bold">Transport & Fleet</SelectItem>
                <SelectItem value="General Staff" className="font-bold">General Staff</SelectItem>
                {dynamicCategories.filter(c => !['Academic Faculty', 'Administrative Staff', 'Accounts & Finance', 'Store & Inventory', 'Transport & Fleet', 'General Staff'].includes(c)).map(cat => (
                  <SelectItem key={cat} value={cat} className="font-bold">{cat}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* 2. Department */}
          <div className="space-y-1">
            <label className="text-[10px] font-black uppercase text-slate-500 tracking-wider block">Department</label>
            <Select
              value={filters.department}
              onValueChange={(val) => {
                setFilters(prev => ({ ...prev, department: val }));
                setCurrentPage(1);
              }}
            >
              <SelectTrigger className="h-9 rounded-xl text-xs font-bold bg-slate-50 dark:bg-slate-800 border">
                <SelectValue placeholder="All Departments" />
              </SelectTrigger>
              <SelectContent className="rounded-xl shadow-xl max-h-60">
                <SelectItem value="all" className="font-bold">All Departments</SelectItem>
                <SelectItem value="Academics" className="font-bold">Academics</SelectItem>
                <SelectItem value="Administration" className="font-bold">Administration</SelectItem>
                <SelectItem value="Accounts" className="font-bold">Accounts</SelectItem>
                <SelectItem value="Finance" className="font-bold">Finance</SelectItem>
                <SelectItem value="Human Resources" className="font-bold">Human Resources</SelectItem>
                <SelectItem value="Library" className="font-bold">Library</SelectItem>
                <SelectItem value="IT" className="font-bold">IT</SelectItem>
                {dynamicDepartments.filter(d => !['Academics', 'Administration', 'Accounts', 'Finance', 'Human Resources', 'Library', 'IT'].includes(d)).map(dept => (
                  <SelectItem key={dept} value={dept} className="font-bold">{dept}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* 3. Designation */}
          <div className="space-y-1">
            <label className="text-[10px] font-black uppercase text-slate-500 tracking-wider block">Designation</label>
            <Select
              value={filters.designation}
              onValueChange={(val) => {
                setFilters(prev => ({ ...prev, designation: val }));
                setCurrentPage(1);
              }}
            >
              <SelectTrigger className="h-9 rounded-xl text-xs font-bold bg-slate-50 dark:bg-slate-800 border">
                <SelectValue placeholder="All Designations" />
              </SelectTrigger>
              <SelectContent className="rounded-xl shadow-xl max-h-60">
                <SelectItem value="all" className="font-bold">All Designations</SelectItem>
                {dynamicDesignations.map(desig => (
                  <SelectItem key={desig} value={desig} className="font-bold">{desig}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* 4. Employment Status */}
          <div className="space-y-1">
            <label className="text-[10px] font-black uppercase text-slate-500 tracking-wider block">Employment Status</label>
            <Select
              value={filters.employmentStatus}
              onValueChange={(val) => {
                setFilters(prev => ({ ...prev, employmentStatus: val }));
                setCurrentPage(1);
              }}
            >
              <SelectTrigger className="h-9 rounded-xl text-xs font-bold bg-slate-50 dark:bg-slate-800 border">
                <SelectValue placeholder="All Employment" />
              </SelectTrigger>
              <SelectContent className="rounded-xl shadow-xl">
                <SelectItem value="all" className="font-bold">All Employment</SelectItem>
                <SelectItem value="Active" className="font-bold">Active Staff</SelectItem>
                <SelectItem value="Inactive" className="font-bold">Inactive Staff</SelectItem>
                <SelectItem value="On Leave" className="font-bold">On Leave</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* 5. Account Status */}
          <div className="space-y-1">
            <label className="text-[10px] font-black uppercase text-slate-500 tracking-wider block">Account Status</label>
            <Select
              value={filters.accountStatus}
              onValueChange={(val) => {
                setFilters(prev => ({ ...prev, accountStatus: val }));
                setCurrentPage(1);
              }}
            >
              <SelectTrigger className="h-9 rounded-xl text-xs font-bold bg-slate-50 dark:bg-slate-800 border">
                <SelectValue placeholder="All Accounts" />
              </SelectTrigger>
              <SelectContent className="rounded-xl shadow-xl">
                <SelectItem value="all" className="font-bold">All Account States</SelectItem>
                <SelectItem value="active" className="font-bold">Active Login Accounts</SelectItem>
                <SelectItem value="pending_first_login" className="font-bold">Pending First Login</SelectItem>
                <SelectItem value="suspended" className="font-bold">Suspended Accounts</SelectItem>
                <SelectItem value="no_account" className="font-bold">No Account Created</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* 6. Account Linking */}
          <div className="space-y-1">
            <label className="text-[10px] font-black uppercase text-slate-500 tracking-wider block">Dossier Linking</label>
            <Select
              value={filters.accountLinkingStatus}
              onValueChange={(val) => {
                setFilters(prev => ({ ...prev, accountLinkingStatus: val }));
                setCurrentPage(1);
              }}
            >
              <SelectTrigger className="h-9 rounded-xl text-xs font-bold bg-slate-50 dark:bg-slate-800 border">
                <SelectValue placeholder="All Linkage" />
              </SelectTrigger>
              <SelectContent className="rounded-xl shadow-xl">
                <SelectItem value="all" className="font-bold">All Linkage States</SelectItem>
                <SelectItem value="linked" className="font-bold">Linked to HR Dossier</SelectItem>
                <SelectItem value="unlinked" className="font-bold">Unlinked User Accounts</SelectItem>
                <SelectItem value="staff_without_account" className="font-bold">Staff Without Accounts</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* ACTIVE FILTER CHIPS & MATCH COUNT */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 mr-1 flex items-center gap-1">
              <Filter className="h-3.5 w-3.5" />
              Matching:
            </span>
            <Badge className="bg-slate-900 text-white dark:bg-white dark:text-slate-900 text-[10px] font-black px-2 py-0.5">
              {filteredRecords.length} Records
            </Badge>

            {filters.staffCategory !== 'all' && (
              <Badge variant="outline" className="text-[10px] font-bold bg-slate-100 gap-1 pl-2 pr-1 py-0.5">
                Category: {filters.staffCategory}
                <X className="h-3 w-3 cursor-pointer hover:text-rose-600" onClick={() => setFilters(p => ({ ...p, staffCategory: 'all' }))} />
              </Badge>
            )}

            {filters.department !== 'all' && (
              <Badge variant="outline" className="text-[10px] font-bold bg-slate-100 gap-1 pl-2 pr-1 py-0.5">
                Dept: {filters.department}
                <X className="h-3 w-3 cursor-pointer hover:text-rose-600" onClick={() => setFilters(p => ({ ...p, department: 'all' }))} />
              </Badge>
            )}

            {filters.designation !== 'all' && (
              <Badge variant="outline" className="text-[10px] font-bold bg-slate-100 gap-1 pl-2 pr-1 py-0.5">
                Desig: {filters.designation}
                <X className="h-3 w-3 cursor-pointer hover:text-rose-600" onClick={() => setFilters(p => ({ ...p, designation: 'all' }))} />
              </Badge>
            )}

            {filters.employmentStatus !== 'all' && (
              <Badge variant="outline" className="text-[10px] font-bold bg-slate-100 gap-1 pl-2 pr-1 py-0.5">
                Staff Status: {filters.employmentStatus}
                <X className="h-3 w-3 cursor-pointer hover:text-rose-600" onClick={() => setFilters(p => ({ ...p, employmentStatus: 'all' }))} />
              </Badge>
            )}

            {filters.accountStatus !== 'all' && (
              <Badge variant="outline" className="text-[10px] font-bold bg-slate-100 gap-1 pl-2 pr-1 py-0.5">
                Account: {filters.accountStatus}
                <X className="h-3 w-3 cursor-pointer hover:text-rose-600" onClick={() => setFilters(p => ({ ...p, accountStatus: 'all' }))} />
              </Badge>
            )}

            {filters.accountLinkingStatus !== 'all' && (
              <Badge variant="outline" className="text-[10px] font-bold bg-slate-100 gap-1 pl-2 pr-1 py-0.5">
                Linkage: {filters.accountLinkingStatus}
                <X className="h-3 w-3 cursor-pointer hover:text-rose-600" onClick={() => setFilters(p => ({ ...p, accountLinkingStatus: 'all' }))} />
              </Badge>
            )}

            {filters.systemRole !== 'all' && (
              <Badge variant="outline" className="text-[10px] font-bold bg-slate-100 gap-1 pl-2 pr-1 py-0.5">
                Role: {filters.systemRole}
                <X className="h-3 w-3 cursor-pointer hover:text-rose-600" onClick={() => setFilters(p => ({ ...p, systemRole: 'all' }))} />
              </Badge>
            )}
          </div>

          <div className="text-xs text-slate-500 font-bold">
            Page {currentPage} of {totalPages}
          </div>
        </div>
      </div>

      {/* USER DIRECTORY TABLE (RESPONSIVE DESKTOP & MOBILE CARDS) */}
      <Card className="rounded-3xl border shadow-xs bg-white dark:bg-slate-900 overflow-hidden">
        <div className="overflow-x-auto">
          <Table className="min-w-[1000px] w-full">
            <TableHeader className="bg-slate-50/80 dark:bg-slate-800/60 border-b">
              <TableRow className="border-none">
                <TableHead 
                  onClick={() => handleSortToggle('name')}
                  className="text-xs font-black uppercase pl-5 h-12 cursor-pointer hover:text-primary transition-colors"
                >
                  <div className="flex items-center gap-1.5">
                    <span>Staff / User Identity</span>
                    <ArrowUpDown className="h-3 w-3" />
                  </div>
                </TableHead>
                <TableHead className="text-xs font-black uppercase h-12">Staff ID / Dossier</TableHead>
                <TableHead className="text-xs font-black uppercase h-12">Staff Category</TableHead>
                <TableHead className="text-xs font-black uppercase h-12">Department</TableHead>
                <TableHead 
                  onClick={() => handleSortToggle('designation')}
                  className="text-xs font-black uppercase h-12 cursor-pointer hover:text-primary transition-colors"
                >
                  <div className="flex items-center gap-1.5">
                    <span>Designation</span>
                    <ArrowUpDown className="h-3 w-3" />
                  </div>
                </TableHead>
                <TableHead className="text-xs font-black uppercase h-12">System Role</TableHead>
                <TableHead 
                  onClick={() => handleSortToggle('accountStatus')}
                  className="text-xs font-black uppercase h-12 cursor-pointer hover:text-primary transition-colors"
                >
                  <div className="flex items-center gap-1.5">
                    <span>Account Status</span>
                    <ArrowUpDown className="h-3 w-3" />
                  </div>
                </TableHead>
                <TableHead className="text-xs font-black uppercase h-12">Dossier Link</TableHead>
                <TableHead className="text-xs font-black uppercase h-12">2FA Security</TableHead>
                <TableHead className="text-xs font-black uppercase h-12 pr-5 text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paginatedRecords.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={10} className="py-16 text-center space-y-3">
                    <Users className="h-10 w-10 text-slate-300 mx-auto" />
                    <p className="font-bold text-sm text-slate-800 dark:text-slate-200">
                      No staff or user accounts match your active filters.
                    </p>
                    <p className="text-xs text-slate-500">
                      Try resetting filters or adjusting your search keywords.
                    </p>
                    {hasActiveFilters && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={handleResetFilters}
                        className="rounded-xl font-bold text-xs mt-2"
                      >
                        Reset All Filters
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ) : (
                paginatedRecords.map((user) => {
                  const isTemp = user.mustChangePassword || user.isTemporaryPassword || user.inviteStatus === 'pending';
                  const isSuspended = user.accountStatus === 'suspended';
                  const isLinked = user.accountLinkingStatus === 'linked';
                  const isStaffOnly = user.isEmployeeRecordOnly;

                  return (
                    <TableRow
                      key={user.id}
                      onClick={() => onSelectUserForProfile(user)}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 cursor-pointer transition-colors"
                    >
                      {/* 1. Staff / User Identity */}
                      <TableCell className="pl-5 py-3.5">
                        <div className="flex items-center gap-3 min-w-[200px]">
                          <div className={cn(
                            "h-9 w-9 rounded-xl flex items-center justify-center font-black text-xs shrink-0 border",
                            user.twoFactorEnabled
                              ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-700 dark:text-emerald-400"
                              : "bg-slate-100 dark:bg-slate-800 border-slate-200 text-slate-700 dark:text-slate-300"
                          )}>
                            {user.name ? user.name.charAt(0).toUpperCase() : '?'}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-black text-xs text-slate-900 dark:text-white uppercase truncate">
                                {user.name}
                              </span>
                              {isTemp && (
                                <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30 text-[8px] font-black uppercase px-1 py-0">
                                  Temp Key
                                </Badge>
                              )}
                              {isStaffOnly && (
                                <Badge variant="outline" className="text-slate-500 border-slate-300 text-[8px] font-black uppercase px-1 py-0">
                                  No Login Account
                                </Badge>
                              )}
                            </div>
                            <span className="text-[11px] font-mono text-slate-500 truncate block">
                              {user.email || 'No email registered'}
                            </span>
                          </div>
                        </div>
                      </TableCell>

                      {/* 2. Staff ID / Dossier */}
                      <TableCell className="text-xs">
                        {user.employeeId ? (
                          <div className="space-y-0.5">
                            <span className="font-mono font-bold text-slate-900 dark:text-white block">
                              {user.employeeId}
                            </span>
                            {user.biometricId && (
                              <span className="text-[10px] text-slate-500 block font-mono">
                                Bio ID: {user.biometricId}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-400 italic text-[11px]">Unassigned</span>
                        )}
                      </TableCell>

                      {/* 3. Staff Category */}
                      <TableCell>
                        <Badge variant="outline" className="font-bold text-[9px] uppercase tracking-wider px-2 py-0.5 bg-slate-50 text-slate-800 dark:bg-slate-800 dark:text-slate-200">
                          {user.staffCategory || 'General Staff'}
                        </Badge>
                      </TableCell>

                      {/* 4. Department */}
                      <TableCell className="text-xs font-bold text-slate-700 dark:text-slate-300">
                        {user.department || 'General'}
                      </TableCell>

                      {/* 5. Designation */}
                      <TableCell className="text-xs font-black text-slate-900 dark:text-white">
                        {user.designation || user.role}
                      </TableCell>

                      {/* 6. System Role */}
                      <TableCell>
                        <Badge variant="secondary" className="font-black text-[9px] uppercase tracking-wider px-2 py-0.5">
                          {user.systemRole}
                        </Badge>
                      </TableCell>

                      {/* 7. Account Status */}
                      <TableCell>
                        {isStaffOnly ? (
                          <Badge variant="outline" className="text-slate-500 border-slate-300 text-[9px] font-black uppercase">
                            No Account
                          </Badge>
                        ) : isSuspended ? (
                          <div className="flex items-center gap-1.5 text-rose-600 dark:text-rose-400 font-black text-[10px] uppercase">
                            <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                            <span>Suspended</span>
                          </div>
                        ) : isTemp ? (
                          <div className="flex items-center gap-1.5 text-amber-700 dark:text-amber-400 font-black text-[10px] uppercase">
                            <KeyRound className="h-3.5 w-3.5 shrink-0 animate-pulse" />
                            <span>Pending First Login</span>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-black text-[10px] uppercase">
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                            <span>Active Login</span>
                          </div>
                        )}
                      </TableCell>

                      {/* 8. Dossier Linkage Status */}
                      <TableCell>
                        {isLinked ? (
                          <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 text-[9px] font-black uppercase gap-1">
                            <Link2 className="h-3 w-3" /> Linked
                          </Badge>
                        ) : isStaffOnly ? (
                          <span className="text-[10px] font-bold text-slate-500">HR Record Only</span>
                        ) : (
                          <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30 text-[9px] font-black uppercase gap-1">
                            <Unlink className="h-3 w-3" /> Unlinked
                          </Badge>
                        )}
                      </TableCell>

                      {/* 9. 2FA Security Switch */}
                      <TableCell onClick={(e) => e.stopPropagation()}>
                        {!isStaffOnly ? (
                          <div className="flex items-center gap-2">
                            {user.twoFactorEnabled ? (
                              <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 text-[9px] font-black uppercase gap-1 shadow-none">
                                <ShieldCheck className="h-3 w-3 text-emerald-600" /> Active
                              </Badge>
                            ) : (
                              <Badge variant="outline" className="text-slate-500 border-slate-300 text-[9px] font-black uppercase gap-1 shadow-none">
                                <ShieldAlert className="h-3 w-3 text-slate-400" /> Disabled
                              </Badge>
                            )}
                            {onToggle2FA && (
                              <Switch
                                checked={user.twoFactorEnabled}
                                onCheckedChange={(checked) => onToggle2FA(user.id, checked)}
                                className="scale-75 origin-left data-[state=checked]:bg-emerald-500"
                                title={user.twoFactorEnabled ? 'Click to disable 2FA' : 'Click to enable 2FA'}
                              />
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-400 text-xs">—</span>
                        )}
                      </TableCell>

                      {/* 10. Actions */}
                      <TableCell className="pr-5 text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => onSelectUserForProfile(user)}
                            className="h-8 px-2 rounded-xl text-xs font-bold gap-1 text-slate-700 hover:text-slate-900"
                            title="View Full User Profile Drawer"
                          >
                            <Eye className="h-3.5 w-3.5 text-primary" />
                            <span className="hidden xl:inline">Profile</span>
                          </Button>

                          {!isStaffOnly && (
                            <Link href={`/dashboard/user-management/permissions/${user.uid}`}>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="h-8 px-2 rounded-xl text-[10px] font-black uppercase tracking-wider border-slate-200 text-slate-700 hover:bg-slate-100 gap-1 shadow-2xs"
                                title="Manage permissions for this account"
                              >
                                <ShieldCheck className="h-3 w-3 text-primary" />
                                <span className="hidden xl:inline">Access</span>
                              </Button>
                            </Link>
                          )}

                          {onOpenEditUser && !isStaffOnly && (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() => onOpenEditUser(user)}
                              className="h-8 w-8 p-0 rounded-xl"
                              title="Edit user details"
                            >
                              <Edit className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>

        {/* PAGINATION TOOLBAR */}
        {sortedRecords.length > 0 && (
          <div className="p-4 border-t bg-slate-50/60 dark:bg-slate-800/40 flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="text-xs font-medium text-slate-500">
              Showing <span className="font-black text-slate-900 dark:text-white">{(currentPage - 1) * pageSize + 1}</span> to{' '}
              <span className="font-black text-slate-900 dark:text-white">
                {Math.min(currentPage * pageSize, sortedRecords.length)}
              </span>{' '}
              of <span className="font-black text-slate-900 dark:text-white">{sortedRecords.length}</span> matching records
            </div>

            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={currentPage <= 1}
                onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                className="h-8 px-2.5 rounded-xl font-bold text-xs gap-1"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span>Prev</span>
              </Button>

              {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                let p = i + 1;
                if (totalPages > 5 && currentPage > 3) {
                  p = Math.min(totalPages - 4 + i, currentPage - 2 + i);
                }
                return (
                  <Button
                    key={p}
                    type="button"
                    variant={currentPage === p ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => setCurrentPage(p)}
                    className="h-8 w-8 p-0 rounded-xl font-black text-xs"
                  >
                    {p}
                  </Button>
                );
              })}

              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={currentPage >= totalPages}
                onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                className="h-8 px-2.5 rounded-xl font-bold text-xs gap-1"
              >
                <span>Next</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
