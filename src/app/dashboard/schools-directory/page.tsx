'use client';

import * as React from 'react';
import Link from 'next/link';
import { useData } from '@/context/data-context';
import { useAuth } from '@/firebase/provider';
import {
  SgpcSchoolDirectoryItem,
  SGPC_SCHOOLS_DIRECTORY,
  SGPC_DISTRICTS,
  isSchoolPortalActive,
  fetchLiveSchoolsDirectory,
} from '@/lib/sgpc-schools-directory';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Building2,
  Search,
  Filter,
  ShieldCheck,
  Edit,
  Plus,
  RefreshCw,
  CreditCard,
  Lock,
  Phone,
  Mail,
  MapPin,
  ExternalLink,
  RotateCcw,
  CheckCircle2,
  AlertCircle,
  GraduationCap,
  Sparkles,
  ChevronRight,
  School,
  SlidersHorizontal,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

import { useSearchParams } from 'next/navigation';
import { useLanguage } from '@/context/language-context';
import { adminTaskPunjabi } from '@/lib/admin-task-punjabi';
import { resolvePortalId } from '@/lib/portal-registry';
import { ADMIN_SLIDES } from '@/lib/admin-slides';
import { matchesBranchKeys, resolveBranchKeys } from '@/lib/branch-alias-resolver';
import { AdminInstitutionalReadDesk } from '@/components/dashboard/admin-institutional-read-desk';

export default function SchoolsDirectoryManagementPage() {
  const { currentUser, currentUserRole, currentUserProfile, isSuperAdmin } = useData();
  if (!isSuperAdmin && resolvePortalId(currentUserRole, currentUserProfile?.role) === 'auditor') {
    return <AdminDirectory key={currentUser?.uid} />;
  }
  return <SchoolsDirectory />;
}

function AdminDirectory() {
  const { branches, approvalRequests, selectedUserIdForAdmin, safeNonAdminUsers, isLoading } = useData();
  const { isPunjabi } = useLanguage();
  const params = useSearchParams();
  const [query, setQuery] = React.useState('');
  const slide = ADMIN_SLIDES.find(item => item.id === 'schools-directory')!;
  const tabs = slide.tabs.map(tab => ({ ...tab, key: new URL(tab.href!, 'https://local').searchParams.get('tab') || 'directory' }));
  const active = tabs.find(tab => tab.key === params.get('tab'))?.key || 'directory';
  const keys = selectedUserIdForAdmin ? resolveBranchKeys(selectedUserIdForAdmin, { branches, allUsers: safeNonAdminUsers }) : null;
  const visible = branches.filter(branch =>
    (!keys || matchesBranchKeys(branch, keys, branch.id)) &&
    (!params.get('institution') || params.get('institution') === branch.id) &&
    [branch.branchName, branch.id, branch.branchId, branch.branchCode, branch.city].some(value =>
      String(value || '').toLowerCase().includes(query.trim().toLowerCase())));
  const report = active === 'reporting' || active === 'comparison';
  return <section className="space-y-4">
    <h1 className="text-2xl font-bold">{isPunjabi ? slide.titlePa : slide.titleEn}</h1>
    <nav aria-label={isPunjabi ? slide.titlePa : slide.titleEn} className="flex flex-wrap gap-1 rounded-xl border bg-card p-1">
      {tabs.map(tab => <Link key={tab.key} href={tab.href!} scroll={false}
        aria-current={active === tab.key ? 'page' : undefined}
        className="rounded-lg px-3 py-2 text-sm font-semibold hover:bg-muted aria-[current=page]:bg-primary aria-[current=page]:text-primary-foreground">
        {isPunjabi ? adminTaskPunjabi(tab.titleEn) : tab.titleEn}
      </Link>)}
    </nav>
    {active === 'records' ? <AdminInstitutionalReadDesk /> : <>
      <p className="text-sm text-muted-foreground">Loaded branch profiles · {selectedUserIdForAdmin || 'All authorized institutions'}
        {report && ' · Workflow submissions matched by branch ID. Missing records do not establish compliance.'}
      </p>
      <Input type="search" value={query} onChange={e => setQuery(e.target.value)} aria-label="Search institutions" placeholder="Search institutions by name, city or code" />
      {params.has('institution') && <Button asChild variant="outline"><Link href={'/dashboard/schools-directory?tab=' + active}>Clear institution filter</Link></Button>}
      {isLoading ? <p role="status">Loading institutions…</p> : !visible.length ? <p role="status">No matching institutions loaded.</p> :
        <ul className="divide-y rounded-xl border bg-card text-sm">{visible.map(branch => {
          const id = branch.branchId || branch.id;
          const records = report ? approvalRequests.filter(request => request.branchId === id) : [];
          const latest = records.map(row => row.createdAt).filter(Boolean).sort().pop();
          return <li key={branch.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div>
              <Link href={'/dashboard/schools-directory?tab=profiles&institution=' + encodeURIComponent(branch.id)} className="font-bold hover:underline">{branch.branchName || branch.name || id}</Link>
              <p className="text-muted-foreground">{id} · {branch.city || 'City unknown'}</p>
            </div>
            {active === 'directory' && <Badge variant="secondary">{branch.status || 'Status unknown'}</Badge>}
            {active === 'profiles' && <span>{branch.branchType || 'Type unknown'} · {branch.headOfBranch || branch.principalName || 'Head unrecorded'} · {branch.contactEmail || 'Email unavailable'}</span>}
            {active === 'setup' && <span>Profile completed — {branch.profileCompletedAt || 'Unknown'} · Principal verification — {branch.principalRegistrationStatus || 'Unknown'}</span>}
            {active === 'reporting' && <span>Latest workflow submission — {latest || 'Unavailable'}</span>}
            {active === 'comparison' && <span>{records.length ? records.length + ' submissions · ' + records.filter(row => row.status === 'Approved').length + ' approved' : 'No submissions loaded'}</span>}
          </li>;
        })}</ul>}
    </>}
  </section>;
}

function SchoolsDirectory() {
  const {
    currentUserProfile,
    currentBranchId,
    isSuperAdmin,
    branches,
  } = useData();
  const auth = useAuth();
  const { toast } = useToast();

  const isDeveloper =
    Boolean(isSuperAdmin) ||
    String(currentUserProfile?.role || '') === 'developer' ||
    String(currentUserProfile?.role || '') === 'superadmin' ||
    String(currentUserProfile?.role || '') === 'super_admin';

  const canManageAll = isDeveloper;
  const isBranchUser = !canManageAll && Boolean(currentBranchId || currentUserProfile?.branchId);

  // Directory State
  const [schools, setSchools] = React.useState<SgpcSchoolDirectoryItem[]>(SGPC_SCHOOLS_DIRECTORY);
  const [loading, setLoading] = React.useState<boolean>(true);
  const [searchTerm, setSearchTerm] = React.useState<string>('');
  const [selectedDistrict, setSelectedDistrict] = React.useState<string>('ALL');
  const [selectedStatusFilter, setSelectedStatusFilter] = React.useState<string>('ALL');

  // Dialog State
  const [editingSchool, setEditingSchool] = React.useState<SgpcSchoolDirectoryItem | null>(null);
  const [isEditDialogOpen, setIsEditDialogOpen] = React.useState<boolean>(false);
  const [isAddDialogOpen, setIsAddDialogOpen] = React.useState<boolean>(false);
  const [isResetDialogOpen, setIsResetDialogOpen] = React.useState<boolean>(false);
  const [saving, setSaving] = React.useState<boolean>(false);

  // Form State for Add / Edit
  const [formData, setFormData] = React.useState<{
    id?: string;
    name: string;
    branchId: string;
    hasActiveFeePortal: boolean;
    principal: string;
    email: string;
    mobile: string;
    district: string;
    state: string;
    address: string;
    badge: string;
    affiliation: string;
    portalUrl: string;
  }>({
    name: '',
    branchId: '',
    hasActiveFeePortal: false,
    principal: '',
    email: '',
    mobile: '',
    district: 'Amritsar',
    state: 'Punjab',
    address: '',
    badge: 'Senior Secondary',
    affiliation: '',
    portalUrl: '',
  });

  // Load live schools directory
  const loadDirectory = React.useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchLiveSchoolsDirectory();
      setSchools(data);
    } catch (err) {
      console.error('Error fetching directory:', err);
      toast({
        title: 'Network Notice',
        description: 'Loaded default directory baseline.',
        variant: 'default',
      });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  React.useEffect(() => {
    loadDirectory();
  }, [loadDirectory]);

  // Open Edit Dialog
  const handleOpenEdit = (school: SgpcSchoolDirectoryItem) => {
    setEditingSchool(school);
    setFormData({
      id: school.id,
      name: school.name || '',
      branchId: school.branchId || '',
      hasActiveFeePortal: Boolean(school.hasActiveFeePortal),
      principal: school.principal || '',
      email: school.email || '',
      mobile: school.mobile || '',
      district: school.district || 'Amritsar',
      state: school.state || 'Punjab',
      address: school.address || '',
      badge: school.badge || 'Senior Secondary',
      affiliation: school.affiliation || '',
      portalUrl: school.portalUrl || '',
    });
    setIsEditDialogOpen(true);
  };

  // Open Add Dialog
  const handleOpenAdd = () => {
    setEditingSchool(null);
    setFormData({
      name: '',
      branchId: '',
      hasActiveFeePortal: false,
      principal: '',
      email: '',
      mobile: '',
      district: 'Amritsar',
      state: 'Punjab',
      address: '',
      badge: 'Senior Secondary',
      affiliation: '',
      portalUrl: '',
    });
    setIsAddDialogOpen(true);
  };

  // Save Edit
  const handleSaveEdit = async () => {
    if (!formData.name.trim()) {
      toast({ title: 'School Name Required', description: 'Please enter the institution name.', variant: 'destructive' });
      return;
    }

    setSaving(true);
    try {
      const token = auth?.currentUser ? await auth.currentUser.getIdToken() : '';
      const response = await fetch('/api/schools-directory', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          action: 'update_school',
          school: {
            ...formData,
            hasActiveFeePortal: Boolean(formData.branchId.trim().length > 0 && formData.hasActiveFeePortal),
          },
        }),
      });

      const resData = await response.json();
      if (!response.ok || !resData.success) {
        throw new Error(resData.error || 'Failed to update school record.');
      }

      toast({
        title: 'Directory Updated Successfully',
        description: `Changes to "${formData.name}" have been saved and applied across the public portal.`,
      });

      setIsEditDialogOpen(false);
      loadDirectory();
    } catch (err: unknown) {
      console.error('Save error:', err);
      toast({
        title: 'Update Failed',
        description: (err instanceof Error ? err.message : String(err)) || 'Unable to save school updates.',
        variant: 'destructive',
      });
    } finally {
      setSaving(false);
    }
  };

  // Save New School
  const handleSaveAdd = async () => {
    if (!formData.name.trim()) {
      toast({ title: 'School Name Required', description: 'Please enter the institution name.', variant: 'destructive' });
      return;
    }

    setSaving(true);
    try {
      const token = auth?.currentUser ? await auth.currentUser.getIdToken() : '';
      const response = await fetch('/api/schools-directory', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          action: 'add_school',
          school: {
            ...formData,
            hasActiveFeePortal: Boolean(formData.branchId.trim().length > 0 && formData.hasActiveFeePortal),
          },
        }),
      });

      const resData = await response.json();
      if (!response.ok || !resData.success) {
        throw new Error(resData.error || 'Failed to add institution.');
      }

      toast({
        title: 'New Institution Added',
        description: `"${formData.name}" has been registered in the SGPC directory.`,
      });

      setIsAddDialogOpen(false);
      loadDirectory();
    } catch (err: unknown) {
      console.error('Add error:', err);
      toast({
        title: 'Registration Failed',
        description: (err instanceof Error ? err.message : String(err)) || 'Unable to register school.',
        variant: 'destructive',
      });
    } finally {
      setSaving(false);
    }
  };

  // Reset to Defaults
  const handleResetDefaults = async () => {
    setSaving(true);
    try {
      const token = auth?.currentUser ? await auth.currentUser.getIdToken() : '';
      const response = await fetch('/api/schools-directory', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ action: 'reset_defaults' }),
      });

      const resData = await response.json();
      if (!response.ok || !resData.success) {
        throw new Error(resData.error || 'Failed to reset directory.');
      }

      toast({
        title: 'Directory Reset',
        description: 'Schools directory restored to default SGPC 53 institutions.',
      });

      setIsResetDialogOpen(false);
      loadDirectory();
    } catch (err: unknown) {
      console.error('Reset error:', err);
      toast({
        title: 'Reset Failed',
        description: (err instanceof Error ? err.message : String(err)) || 'Unable to reset directory.',
        variant: 'destructive',
      });
    } finally {
      setSaving(false);
    }
  };

  // Filtered Schools
  const filteredSchools = React.useMemo(() => {
    return schools.filter((school) => {
      // Branch user can see their own branch or all
      const matchesSearch =
        searchTerm === '' ||
        school.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        school.principal.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (school.branchId && school.branchId.toLowerCase().includes(searchTerm.toLowerCase())) ||
        school.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
        school.mobile.toLowerCase().includes(searchTerm.toLowerCase()) ||
        school.district.toLowerCase().includes(searchTerm.toLowerCase());

      const matchesDistrict = selectedDistrict === 'ALL' || school.district === selectedDistrict;

      const hasBranchId = Boolean(school.branchId && school.branchId.trim().length > 0);
      const isPortalActive = isSchoolPortalActive(school);

      let matchesStatus = true;
      if (selectedStatusFilter === 'LINKED') {
        matchesStatus = hasBranchId;
      } else if (selectedStatusFilter === 'UNLINKED') {
        matchesStatus = !hasBranchId;
      } else if (selectedStatusFilter === 'ACTIVE_PORTAL') {
        matchesStatus = isPortalActive;
      }

      return matchesSearch && matchesDistrict && matchesStatus;
    });
  }, [schools, searchTerm, selectedDistrict, selectedStatusFilter]);

  // Metrics
  const totalCount = schools.length;
  const linkedCount = schools.filter((s) => s.branchId && s.branchId.trim().length > 0).length;
  const activePortalCount = schools.filter((s) => isSchoolPortalActive(s)).length;
  const unlinkedCount = totalCount - linkedCount;

  if (isBranchUser) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] p-6 text-center space-y-4">
        <div className="h-16 w-16 rounded-3xl bg-amber-100 text-amber-800 flex items-center justify-center">
          <Building2 className="h-8 w-8" />
        </div>
        <div className="max-w-md space-y-2">
          <h2 className="text-xl font-black text-slate-900">Central Directorate Portal Only</h2>
          <p className="text-sm text-slate-600">
            Schools Directory & Portals is restricted to Head Office and Central Administrators. Branch desk accounts do not have access to this directory.
          </p>
        </div>
        <Button asChild className="rounded-xl font-bold">
          <Link href="/dashboard">Return to Dashboard</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-8 p-4 sm:p-6 lg:p-8 max-w-[1920px] mx-auto">
      
      {/* Top Banner & Header */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#061f49] via-[#092e6b] to-[#041533] border border-amber-500/30 p-6 sm:p-8 shadow-2xl text-white">
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <Badge className="bg-amber-500/20 text-amber-300 border-amber-500/40 text-[10px] tracking-wider uppercase font-bold px-3 py-0.5">
                <Building2 className="w-3.5 h-3.5 mr-1" /> SGPC Educational Directorate
              </Badge>
              {isDeveloper && (
                <Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-500/40 text-[10px] uppercase font-bold px-2.5 py-0.5">
                  Developer Clearance
                </Badge>
              )}
              {isBranchUser && (
                <Badge className="bg-purple-500/20 text-purple-300 border-purple-500/40 text-[10px] uppercase font-bold px-2.5 py-0.5">
                  Branch Desk: {currentBranchId || currentUserProfile?.branchId}
                </Badge>
              )}
            </div>

            <h1 className="text-2xl sm:text-4xl font-black uppercase tracking-tight text-white">
              Educational Institutions <span className="text-amber-400">Directory &amp; Branch Portal Registry</span>
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              Only Developers and Super Admins can update school details, bind official branch IDs, and activate student online fee payment portals.
            </p>
          </div>

          {/* Action Triggers */}
          <div className="flex flex-wrap items-center gap-3">
            <Button
              onClick={loadDirectory}
              variant="outline"
              disabled={loading}
              className="bg-slate-900/60 border-slate-700 text-slate-200 hover:bg-slate-800 text-xs font-bold gap-2 rounded-xl"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </Button>

            {canManageAll && (
              <>
                <Button
                  onClick={handleOpenAdd}
                  className="bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-xs uppercase tracking-wider gap-2 rounded-xl shadow-lg shadow-amber-500/20"
                >
                  <Plus className="w-4 h-4" />
                  Add Institution
                </Button>

                <Button
                  onClick={() => setIsResetDialogOpen(true)}
                  variant="outline"
                  className="border-rose-500/40 text-rose-300 hover:bg-rose-500/10 text-xs font-semibold gap-1.5 rounded-xl"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset Defaults
                </Button>
              </>
            )}

            <Link href="/#schools-directory" target="_blank">
              <Button
                variant="outline"
                className="border-amber-500/40 text-amber-300 hover:bg-amber-500/10 text-xs font-bold gap-1.5 rounded-xl"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Live Homepage
              </Button>
            </Link>
          </div>
        </div>
      </div>

      {/* Real-time KPI Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="rounded-2xl border-slate-200 shadow-sm bg-white">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs uppercase font-bold text-slate-500 tracking-wider">Total Institutions</p>
              <h3 className="text-2xl sm:text-3xl font-black text-slate-900 mt-1">{totalCount}</h3>
              <p className="text-[11px] text-slate-400 mt-0.5">Master directory roster</p>
            </div>
            <div className="h-12 w-12 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center">
              <Building2 className="w-6 h-6" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-slate-200 shadow-sm bg-white">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs uppercase font-bold text-slate-500 tracking-wider">Branch IDs Linked</p>
              <h3 className="text-2xl sm:text-3xl font-black text-emerald-600 mt-1">{linkedCount}</h3>
              <p className="text-[11px] text-slate-400 mt-0.5">Assigned institutional portals</p>
            </div>
            <div className="h-12 w-12 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
              <CheckCircle2 className="w-6 h-6" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-slate-200 shadow-sm bg-white">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs uppercase font-bold text-slate-500 tracking-wider">Online Fee Portals</p>
              <h3 className="text-2xl sm:text-3xl font-black text-amber-600 mt-1">{activePortalCount}</h3>
              <p className="text-[11px] text-slate-400 mt-0.5">Students can pay fees online</p>
            </div>
            <div className="h-12 w-12 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center">
              <CreditCard className="w-6 h-6" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-slate-200 shadow-sm bg-white">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs uppercase font-bold text-slate-500 tracking-wider">Pending Branch ID</p>
              <h3 className="text-2xl sm:text-3xl font-black text-slate-600 mt-1">{unlinkedCount}</h3>
              <p className="text-[11px] text-slate-400 mt-0.5">Require branch registration</p>
            </div>
            <div className="h-12 w-12 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center">
              <Lock className="w-6 h-6" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filter and Search Bar */}
      <Card className="rounded-3xl border-slate-200 shadow-sm bg-white">
        <CardContent className="p-5">
          <div className="flex flex-col lg:flex-row gap-4 items-stretch lg:items-center justify-between">
            {/* Search Input */}
            <div className="relative flex-1">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <Input
                type="text"
                placeholder="Search by school name, principal, branch ID, district, mobile or email..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-10 h-11 rounded-xl border-slate-300 focus:border-amber-500 text-sm"
              />
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {/* District Filter */}
              <div className="w-48">
                <Select value={selectedDistrict} onValueChange={setSelectedDistrict}>
                  <SelectTrigger className="h-11 rounded-xl border-slate-300 text-xs font-semibold">
                    <SelectValue placeholder="All Districts" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">All Districts ({schools.length})</SelectItem>
                    {SGPC_DISTRICTS.map((dist) => (
                      <SelectItem key={dist} value={dist}>
                        {dist} ({schools.filter((s) => s.district === dist).length})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Status Filter */}
              <div className="w-56">
                <Select value={selectedStatusFilter} onValueChange={setSelectedStatusFilter}>
                  <SelectTrigger className="h-11 rounded-xl border-slate-300 text-xs font-semibold">
                    <SelectValue placeholder="All Branch States" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">All Statuses ({schools.length})</SelectItem>
                    <SelectItem value="LINKED">Branch ID Assigned ({linkedCount})</SelectItem>
                    <SelectItem value="UNLINKED">No Branch ID ({unlinkedCount})</SelectItem>
                    <SelectItem value="ACTIVE_PORTAL">Fee Portal Active ({activePortalCount})</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {(searchTerm || selectedDistrict !== 'ALL' || selectedStatusFilter !== 'ALL') && (
                <Button
                  variant="ghost"
                  onClick={() => {
                    setSearchTerm('');
                    setSelectedDistrict('ALL');
                    setSelectedStatusFilter('ALL');
                  }}
                  className="h-11 text-xs text-slate-500 hover:text-slate-900"
                >
                  Reset Filters
                </Button>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Directory Grid */}
      <div className="space-y-4">
        <div className="flex items-center justify-between text-xs text-slate-500 px-1">
          <span>
            Showing <strong className="text-slate-900 font-bold">{filteredSchools.length}</strong> of {totalCount} schools
          </span>
          <span>Click &quot;Edit &amp; Configure Portal&quot; to change details or assign Branch ID</span>
        </div>

        {filteredSchools.length === 0 ? (
          <Card className="rounded-3xl border-dashed border-slate-300 p-12 text-center bg-white">
            <Building2 className="w-12 h-12 text-slate-300 mx-auto mb-3" />
            <h3 className="text-lg font-bold text-slate-800">No institutions found</h3>
            <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1">
              Try adjusting your search keywords or district filters to view available schools.
            </p>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {filteredSchools.map((school) => {
              const hasBranchId = Boolean(school.branchId && school.branchId.trim().length > 0);
              const portalActive = isSchoolPortalActive(school);

              return (
                <Card
                  key={school.id}
                  className="group rounded-3xl border-slate-200 hover:border-amber-400 transition-all duration-200 shadow-sm hover:shadow-xl bg-white flex flex-col justify-between"
                >
                  <CardHeader className="p-5 pb-3 space-y-2">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <Badge className="bg-amber-100 text-amber-900 border-amber-300 text-[10px] font-bold py-0.5">
                        {school.badge || 'Senior Secondary'}
                      </Badge>
                      <Badge variant="outline" className="text-[10px] text-slate-600 font-semibold">
                        <MapPin className="w-3 h-3 mr-1 text-slate-400" /> {school.district}
                      </Badge>
                    </div>

                    <CardTitle className="text-base font-black text-slate-900 line-clamp-2 pt-1 group-hover:text-amber-800 transition-colors">
                      {school.name}
                    </CardTitle>

                    {/* Branch ID & Portal Status Badges */}
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {hasBranchId ? (
                        <Badge className="bg-emerald-50 text-emerald-800 border-emerald-300 font-mono text-[10px] font-bold">
                          Branch ID: {school.branchId}
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="bg-slate-50 text-slate-500 border-slate-200 text-[10px] font-medium">
                          No Branch ID Assigned
                        </Badge>
                      )}

                      {portalActive ? (
                        <Badge className="bg-amber-500/15 text-amber-800 border-amber-400 text-[10px] font-bold">
                          <CreditCard className="w-3 h-3 mr-1 text-amber-600" /> Fee Portal Online
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="bg-slate-100 text-slate-400 border-slate-200 text-[10px]">
                          <Lock className="w-3 h-3 mr-1" /> Fee Portal Inactive
                        </Badge>
                      )}
                    </div>
                  </CardHeader>

                  <CardContent className="p-5 pt-0 space-y-3">
                    <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3 space-y-2 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-400 font-medium">Principal:</span>
                        <span className="font-bold text-slate-800 text-right">{school.principal || 'N/A'}</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-400 font-medium">Phone:</span>
                        <span className="font-mono text-slate-700 font-semibold">{school.mobile || 'N/A'}</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-400 font-medium">Email:</span>
                        <span className="font-mono text-slate-700 text-[11px] truncate max-w-[190px]">{school.email || 'N/A'}</span>
                      </div>
                      <div className="pt-1 text-[11px] text-slate-500 border-t border-slate-200/60 line-clamp-1">
                        {school.address}
                      </div>
                    </div>

                    {/* Operational Action Buttons */}
                    <div className="flex items-center gap-2 pt-2">
                      {canManageAll && (
                        <Button
                          onClick={() => handleOpenEdit(school)}
                          size="sm"
                          className="flex-1 h-9 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold gap-1.5 shadow-sm"
                        >
                          <Edit className="w-3.5 h-3.5 text-amber-400" />
                          Edit &amp; Configure Portal
                        </Button>
                      )}

                      {hasBranchId && (
                        <Link href={`/pay?branch=${encodeURIComponent(school.branchId || '')}`} target="_blank">
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-9 px-3 rounded-xl border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 text-xs font-bold"
                            title="Test Online Fee Payment Portal"
                          >
                            <CreditCard className="w-3.5 h-3.5 text-amber-700" />
                          </Button>
                        </Link>
                      )}

                      <Link href={`/school-enquiry?school=${encodeURIComponent(school.name)}`} target="_blank">
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-9 px-3 rounded-xl border-slate-200 text-slate-600 hover:bg-slate-100 text-xs"
                          title="Open Public Admission Enquiry"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </Button>
                      </Link>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {/* Edit School Dialog */}
      <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl p-6 sm:p-8">
          <DialogHeader className="space-y-2">
            <div className="flex items-center gap-2">
              <Badge className="bg-amber-100 text-amber-900 border-amber-300 font-mono text-[10px]">
                {formData.id || 'SCHOOL RECORD'}
              </Badge>
              <Badge className="bg-emerald-100 text-emerald-800 border-emerald-300 text-[10px] font-bold">
                Admin &amp; Developer Authorized
              </Badge>
            </div>
            <DialogTitle className="text-xl sm:text-2xl font-black text-slate-900">
              Edit Institution &amp; Portal Setup
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Update institutional contact details, bind the registered Branch ID, and control public online fee payment portal availability.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-5 py-4">
            
            {/* School Name */}
            <div className="space-y-2">
              <Label className="text-xs font-bold text-slate-700">School / College Name *</Label>
              <Input
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                placeholder="Official School Name"
                className="rounded-xl border-slate-300 font-bold"
              />
            </div>

            {/* Branch ID & Portal Status Binding (CRITICAL) */}
            <div className="p-4 rounded-2xl bg-amber-50/70 border border-amber-200/90 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <Label className="text-xs font-black text-amber-950 uppercase tracking-wider flex items-center gap-1.5">
                    <Building2 className="w-4 h-4 text-amber-700" />
                    Assigned Branch ID (ਸ਼ਾਖਾ ਆਈ.ਡੀ.)
                  </Label>
                  <p className="text-[11px] text-amber-800/80 mt-0.5">
                    Select a recognized branch or enter the unique branch code. If assigned, fee portal features are enabled.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <Label className="text-[11px] text-slate-600 font-semibold mb-1 block">Manual Branch ID Entry</Label>
                  <Input
                    value={formData.branchId}
                    onChange={(e) => {
                      const val = e.target.value;
                      setFormData({
                        ...formData,
                        branchId: val,
                        hasActiveFeePortal: val.trim().length > 0 ? formData.hasActiveFeePortal : false,
                      });
                    }}
                    placeholder="e.g. BRANCH-MOGA-01 or school email"
                    className="rounded-xl border-amber-300 bg-white font-mono text-xs font-bold"
                  />
                </div>

                <div>
                  <Label className="text-[11px] text-slate-600 font-semibold mb-1 block">Or Match from System Branches</Label>
                  <Select
                    value={formData.branchId}
                    onValueChange={(val) => {
                      setFormData({
                        ...formData,
                        branchId: val,
                        hasActiveFeePortal: true,
                      });
                    }}
                  >
                    <SelectTrigger className="rounded-xl border-amber-300 bg-white text-xs font-semibold">
                      <SelectValue placeholder="Select Registered Branch" />
                    </SelectTrigger>
                    <SelectContent>
                      {branches && branches.length > 0 ? (
                        branches.map((b) => (
                          <SelectItem key={b.id || b.branchId} value={b.branchId || b.id || b.branchCode || ''}>
                            {b.branchName || b.name || b.branchId} ({b.branchId || b.branchCode || b.id})
                          </SelectItem>
                        ))
                      ) : (
                        <SelectItem value="NO_BRANCHES" disabled>
                          No system branches loaded
                        </SelectItem>
                      )}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Online Fee Portal Activation Toggle */}
              <div className="pt-2 flex items-center justify-between border-t border-amber-200/80">
                <div>
                  <span className="text-xs font-bold text-slate-900 block">Online Fee Portal Status</span>
                  <span className="text-[11px] text-slate-500">
                    {formData.branchId.trim().length > 0
                      ? 'Branch ID is assigned. Fee payment gate can be activated.'
                      : 'Requires a valid Branch ID before online fees can be received.'}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="feePortalToggle"
                    checked={formData.hasActiveFeePortal && formData.branchId.trim().length > 0}
                    disabled={!formData.branchId.trim().length}
                    onChange={(e) => setFormData({ ...formData, hasActiveFeePortal: e.target.checked })}
                    className="h-4 w-4 rounded text-amber-600 focus:ring-amber-500 cursor-pointer disabled:cursor-not-allowed"
                  />
                  <label htmlFor="feePortalToggle" className="text-xs font-bold text-slate-800 cursor-pointer">
                    Enable Portal
                  </label>
                </div>
              </div>
            </div>

            {/* Principal & Contact Details */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-slate-700">Principal / Head of Institution</Label>
                <Input
                  value={formData.principal}
                  onChange={(e) => setFormData({ ...formData, principal: e.target.value })}
                  placeholder="e.g. S. Kulwant Singh (Officiating)"
                  className="rounded-xl border-slate-300"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-slate-700">Category / Badge</Label>
                <Select value={formData.badge} onValueChange={(val) => setFormData({ ...formData, badge: val })}>
                  <SelectTrigger className="rounded-xl border-slate-300 text-xs">
                    <SelectValue placeholder="Category" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Senior Secondary">Senior Secondary</SelectItem>
                    <SelectItem value="Collegiate Sr. Sec.">Collegiate Sr. Sec.</SelectItem>
                    <SelectItem value="Girls Collegiate">Girls Collegiate</SelectItem>
                    <SelectItem value="Public School">Public School</SelectItem>
                    <SelectItem value="High School">High School</SelectItem>
                    <SelectItem value="Public High School">Public High School</SelectItem>
                    <SelectItem value="Girls Senior Secondary">Girls Senior Secondary</SelectItem>
                    <SelectItem value="Academy">Academy</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-slate-700">Official Mobile / Phone</Label>
                <Input
                  value={formData.mobile}
                  onChange={(e) => setFormData({ ...formData, mobile: e.target.value })}
                  placeholder="e.g. 98140-12345"
                  className="rounded-xl border-slate-300 font-mono text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-slate-700">Official Email</Label>
                <Input
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  placeholder="e.g. school@yahoo.in"
                  className="rounded-xl border-slate-300 font-mono text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-slate-700">District</Label>
                <Select value={formData.district} onValueChange={(val) => setFormData({ ...formData, district: val })}>
                  <SelectTrigger className="rounded-xl border-slate-300 text-xs">
                    <SelectValue placeholder="District" />
                  </SelectTrigger>
                  <SelectContent>
                    {SGPC_DISTRICTS.map((dist) => (
                      <SelectItem key={dist} value={dist}>
                        {dist}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-slate-700">Board Affiliation</Label>
                <Input
                  value={formData.affiliation}
                  onChange={(e) => setFormData({ ...formData, affiliation: e.target.value })}
                  placeholder="e.g. CBSE / ICSE / PSEB"
                  className="rounded-xl border-slate-300 text-xs"
                />
              </div>
            </div>

            {/* Address */}
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-slate-700">Physical Campus Address</Label>
              <Input
                value={formData.address}
                onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                placeholder="Full postal address"
                className="rounded-xl border-slate-300 text-xs"
              />
            </div>
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              variant="outline"
              onClick={() => setIsEditDialogOpen(false)}
              className="rounded-xl"
            >
              Cancel
            </Button>
            <Button
              onClick={handleSaveEdit}
              disabled={saving}
              className="bg-amber-500 hover:bg-amber-600 text-slate-950 font-black rounded-xl gap-2 shadow-lg shadow-amber-500/20"
            >
              {saving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
              Save Directory Changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Add School Dialog */}
      <Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl p-6 sm:p-8">
          <DialogHeader className="space-y-2">
            <Badge className="bg-amber-100 text-amber-900 border-amber-300 text-[10px] font-bold w-fit">
              NEW INSTITUTION
            </Badge>
            <DialogTitle className="text-xl sm:text-2xl font-black text-slate-900">
              Register New Institution in SGPC Directory
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Add a new constituent school to the official SGPC educational roster.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            <div className="space-y-1.5">
              <Label className="text-xs font-bold text-slate-700">School Name *</Label>
              <Input
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                placeholder="e.g. Guru Gobind Singh Khalsa Collegiate School"
                className="rounded-xl font-bold"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-slate-700">Assigned Branch ID (Optional)</Label>
                <Input
                  value={formData.branchId}
                  onChange={(e) => setFormData({ ...formData, branchId: e.target.value })}
                  placeholder="e.g. BRANCH-054"
                  className="rounded-xl font-mono text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-slate-700">Category Badge</Label>
                <Select value={formData.badge} onValueChange={(val) => setFormData({ ...formData, badge: val })}>
                  <SelectTrigger className="rounded-xl text-xs">
                    <SelectValue placeholder="Category" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Senior Secondary">Senior Secondary</SelectItem>
                    <SelectItem value="Collegiate Sr. Sec.">Collegiate Sr. Sec.</SelectItem>
                    <SelectItem value="Girls Collegiate">Girls Collegiate</SelectItem>
                    <SelectItem value="Public School">Public School</SelectItem>
                    <SelectItem value="High School">High School</SelectItem>
                    <SelectItem value="Public High School">Public High School</SelectItem>
                    <SelectItem value="Girls Senior Secondary">Girls Senior Secondary</SelectItem>
                    <SelectItem value="Academy">Academy</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-slate-700">Principal</Label>
                <Input
                  value={formData.principal}
                  onChange={(e) => setFormData({ ...formData, principal: e.target.value })}
                  placeholder="Principal Name"
                  className="rounded-xl"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-slate-700">District</Label>
                <Select value={formData.district} onValueChange={(val) => setFormData({ ...formData, district: val })}>
                  <SelectTrigger className="rounded-xl text-xs">
                    <SelectValue placeholder="District" />
                  </SelectTrigger>
                  <SelectContent>
                    {SGPC_DISTRICTS.map((dist) => (
                      <SelectItem key={dist} value={dist}>
                        {dist}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-slate-700">Phone</Label>
                <Input
                  value={formData.mobile}
                  onChange={(e) => setFormData({ ...formData, mobile: e.target.value })}
                  placeholder="Phone number"
                  className="rounded-xl font-mono text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-slate-700">Email</Label>
                <Input
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  placeholder="Official Email"
                  className="rounded-xl font-mono text-xs"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-slate-700">Address</Label>
              <Input
                value={formData.address}
                onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                placeholder="Full address"
                className="rounded-xl text-xs"
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setIsAddDialogOpen(false)} className="rounded-xl">
              Cancel
            </Button>
            <Button
              onClick={handleSaveAdd}
              disabled={saving}
              className="bg-amber-500 hover:bg-amber-600 text-slate-950 font-black rounded-xl gap-2 shadow-lg shadow-amber-500/20"
            >
              {saving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
              Register School
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Reset Confirmation Dialog */}
      <Dialog open={isResetDialogOpen} onOpenChange={setIsResetDialogOpen}>
        <DialogContent className="max-w-md rounded-3xl p-6">
          <DialogHeader className="space-y-2">
            <div className="h-12 w-12 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center">
              <RotateCcw className="w-6 h-6" />
            </div>
            <DialogTitle className="text-xl font-black text-slate-900">
              Reset Directory to Standard 53 Baseline?
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-600 leading-relaxed">
              This will restore the SGPC Schools Directory back to the official 53 constituent schools catalog as defined in the master schema. Any newly created custom entries will be reset.
            </DialogDescription>
          </DialogHeader>

          <DialogFooter className="gap-2 sm:gap-0 mt-4">
            <Button variant="outline" onClick={() => setIsResetDialogOpen(false)} className="rounded-xl">
              Cancel
            </Button>
            <Button
              onClick={handleResetDefaults}
              disabled={saving}
              className="bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl gap-2 shadow-lg shadow-rose-600/20"
            >
              {saving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <RotateCcw className="w-4 h-4" />}
              Confirm Reset
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
