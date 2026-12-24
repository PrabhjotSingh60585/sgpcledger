'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Separator } from '@/components/ui/separator';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useToast } from '@/hooks/use-toast';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  UserPlus,
  Users,
  KeyRound,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Search,
  Sparkles,
  RefreshCw,
  Copy,
  Send,
  Mail,
  Sliders,
  Check,
  Building2,
  Briefcase,
  Phone,
  LayoutGrid,
  Wallet,
  Receipt,
  Package,
  Scale,
  ArrowRight,
  ShieldAlert,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import {
  PREDEFINED_PERMISSION_PRESETS,
  DUTY_CATEGORIES,
  getPresetById,
  getDutySummary,
} from '@/lib/permission-presets';
import { sendEmailInvitationAction } from '@/app/actions';
import { provisionUserAccount } from '@/lib/user-provisioning';
import { validatePasswordPolicy } from '@/lib/password-policy';
import { PasswordPolicyChecklist } from '@/components/auth/password-policy-checklist';
import { cn } from '@/lib/utils';
import type { Employee } from '@/lib/types';

function generateSecureTempPassword(): string {
  const upperChars = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lowerChars = 'abcdefghijkmnopqrstuvwxyz';
  const symbols = '!@#$%&*';

  let upper = '';
  for (let i = 0; i < 3; i++) {
    upper += upperChars.charAt(Math.floor(Math.random() * upperChars.length));
  }
  let lower = '';
  for (let i = 0; i < 3; i++) {
    lower += lowerChars.charAt(Math.floor(Math.random() * lowerChars.length));
  }
  const sym = symbols.charAt(Math.floor(Math.random() * symbols.length));
  const randNum = Math.floor(1000 + Math.random() * 9000);

  return `Sgpc${sym}${randNum}${lower}${upper}`;
}

function cleanStringForEmail(name: string): string {
  return (name || '')
    .toLowerCase()
    .replace(/^(mr\.|mrs\.|ms\.|dr\.|sardar|s\.|bhai|bibi|prof\.)\s+/i, '')
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 15);
}

const CATEGORY_ICONS: Record<string, React.ElementType> = {
  LayoutGrid,
  Wallet,
  Receipt,
  ShieldCheck,
  Package,
  Mail,
  Users,
  Scale,
};

interface OnboardUserTabProps {
  onSuccess?: () => void;
  onNavigateTab?: (tab: string) => void;
}

export function OnboardUserTab({ onSuccess, onNavigateTab }: OnboardUserTabProps) {
  const {
    employees = [],
    allUsers = [],
    currentUser,
    currentUserRole,
    currentUserProfile,
    roles = [],
    safeNonAdminUsers = [],
    addTeamMember,
    linkEmployeeToUser,
  } = useData();
  const { toast } = useToast();

  const isSuperAdmin = currentUserRole === 'superadmin';
  const isAdmin = currentUserRole === 'admin';
  const isBranch = currentUserRole === 'branch';
  const allowedTargetRole: 'branch' | 'user' | 'admin' = isSuperAdmin ? 'admin' : isAdmin ? 'branch' : 'user';

  React.useEffect(() => {
    setTargetRole(allowedTargetRole);
    setSecondaryRole('none');
  }, [allowedTargetRole]);

  // Mode: 'staff' (from staff database) vs 'manual' (administrative/direct entry)
  const [creationMode, setCreationMode] = React.useState<'staff' | 'manual'>(currentUserRole === 'admin' ? 'manual' : 'staff');

  // Staff Search and Filter state
  const [staffSearchQuery, setStaffSearchQuery] = React.useState('');
  const [filterUnonboardedOnly, setFilterUnonboardedOnly] = React.useState(true);
  const [categoryFilter, setCategoryFilter] = React.useState<string>('all');
  const [departmentFilter, setDepartmentFilter] = React.useState<string>('all');
  const [designationFilter, setDesignationFilter] = React.useState<string>('all');
  const [statusFilter, setStatusFilter] = React.useState<string>('all');
  const [selectedEmployeeId, setSelectedEmployeeId] = React.useState<string>('');

  // Form Fields
  const [name, setName] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [phone, setPhone] = React.useState('');
  const [targetRole, setTargetRole] = React.useState<'user' | 'branch' | 'admin'>(currentUserRole === 'admin' ? 'branch' : 'user');
  const [secondaryRole, setSecondaryRole] = React.useState<'none' | 'admin' | 'branch' | 'user' | 'superadmin'>('none');
  const [designationId, setDesignationId] = React.useState<string>('');
  const [customDesignation, setCustomDesignation] = React.useState<string>('');
  const [temporaryPassword, setTemporaryPassword] = React.useState<string>(generateSecureTempPassword());
  const [mustChangePassword, setMustChangePassword] = React.useState<boolean>(true);
  const [autoDispatchGmail, setAutoDispatchGmail] = React.useState<boolean>(true);
  const [targetBranchId, setTargetBranchId] = React.useState<string>('');

  // Duty Permissions & Preset State
  const [selectedPresetId, setSelectedPresetId] = React.useState<string>('general_staff');
  const [customDuties, setCustomDuties] = React.useState<Record<string, boolean>>(() => {
    const preset = getPresetById('general_staff');
    return preset ? { ...preset.duties } : {};
  });
  const [showDutyCustomizer, setShowDutyCustomizer] = React.useState<boolean>(false);

  // Submission & Result Handover State
  const [isSubmitting, setIsSubmitting] = React.useState<boolean>(false);
  const [createdResult, setCreatedResult] = React.useState<{
    uid: string;
    name: string;
    email: string;
    role: string;
    designation: string;
    temporaryPassword: string;
    presetName: string;
    employeeName?: string;
    emailDispatched?: boolean;
    emailError?: string;
  } | null>(null);

  const [copiedKey, setCopiedKey] = React.useState<boolean>(false);
  const [copiedAll, setCopiedAll] = React.useState<boolean>(false);
  const [isResendingGmail, setIsResendingGmail] = React.useState<boolean>(false);

  // Map of existing user emails and linked employee IDs for instant status checking
  const existingUserEmails = React.useMemo(() => {
    const set = new Set<string>();
    (allUsers || []).forEach((u) => {
      if (u.email) set.add(u.email.toLowerCase().trim());
    });
    return set;
  }, [allUsers]);

  const linkedEmployeeIds = React.useMemo(() => {
    const set = new Set<string>();
    (allUsers || []).forEach((u) => {
      if (u.employeeId) set.add(u.employeeId);
    });
    (employees || []).forEach((e: any) => {
      if (e.userId || e.hasUserAccount) set.add(e.id);
    });
    return set;
  }, [allUsers, employees]);

  const dynamicCategories = React.useMemo(() => {
    const set = new Set<string>();
    (employees || []).forEach((e: any) => {
      const cat = e.staffCategory || e.category;
      if (cat && String(cat).trim()) set.add(String(cat).trim());
    });
    return Array.from(set).sort();
  }, [employees]);

  const dynamicDepartments = React.useMemo(() => {
    const set = new Set<string>();
    (employees || []).forEach((e: any) => {
      if (e.department && String(e.department).trim()) set.add(String(e.department).trim());
    });
    return Array.from(set).sort();
  }, [employees]);

  const dynamicDesignations = React.useMemo(() => {
    const set = new Set<string>();
    (employees || []).forEach((e: any) => {
      if (e.designation && String(e.designation).trim()) set.add(String(e.designation).trim());
    });
    return Array.from(set).sort();
  }, [employees]);

  // Filtered employees list for the picker
  const filteredEmployees = React.useMemo(() => {
    return (employees || []).filter((emp: any) => {
      const isLinked = linkedEmployeeIds.has(emp.id) || (emp.email && existingUserEmails.has(emp.email.toLowerCase().trim()));
      if (filterUnonboardedOnly && isLinked) return false;

      // Category filter
      if (categoryFilter !== 'all') {
        const cat = (emp.staffCategory || emp.category || '').toLowerCase();
        if (cat !== categoryFilter.toLowerCase()) return false;
      }

      // Department filter
      if (departmentFilter !== 'all') {
        const dept = (emp.department || '').toLowerCase();
        if (dept !== departmentFilter.toLowerCase()) return false;
      }

      // Designation filter
      if (designationFilter !== 'all') {
        const desig = (emp.designation || '').toLowerCase();
        if (desig !== designationFilter.toLowerCase()) return false;
      }

      // Status filter
      if (statusFilter !== 'all') {
        const s = (emp.status || 'Active').toLowerCase();
        if (s !== statusFilter.toLowerCase()) return false;
      }

      if (!staffSearchQuery.trim()) return true;
      const q = staffSearchQuery.toLowerCase();
      const matchName = emp.name?.toLowerCase().includes(q);
      const matchDesig = emp.designation?.toLowerCase().includes(q);
      const matchPhone = emp.mobileNumber?.includes(q) || emp.phoneNumber?.includes(q) || emp.phone?.includes(q);
      const matchSr = String(emp.srNo || '').includes(q);
      return Boolean(matchName || matchDesig || matchPhone || matchSr);
    });
  }, [employees, linkedEmployeeIds, existingUserEmails, filterUnonboardedOnly, categoryFilter, departmentFilter, designationFilter, statusFilter, staffSearchQuery]);

  const totalStaffCount = employees?.length || 0;
  const unonboardedStaffCount = React.useMemo(() => {
    return (employees || []).filter((e) => !linkedEmployeeIds.has(e.id) && !(e.email && existingUserEmails.has(e.email.toLowerCase().trim()))).length;
  }, [employees, linkedEmployeeIds, existingUserEmails]);

  // Guess best preset for an employee based on their designation
  const guessPresetFromDesignation = (desig: string): string => {
    const d = (desig || '').toLowerCase();
    if (d.includes('auditor') || d.includes('inspect') || d.includes('principal') || d.includes('headmaster') || d.includes('director')) return 'auditor_compliance';
    if (d.includes('account') || d.includes('cashier') || d.includes('bursar') || d.includes('clerk')) return 'payroll_hr';
    if (d.includes('salary') || d.includes('hr') || d.includes('payroll')) return 'payroll_hr';
    if (d.includes('store') || d.includes('stock') || d.includes('inventory') || d.includes('custodian')) return 'procurement_store';
    return 'general_staff';
  };

  // When a staff member is selected
  const handleSelectEmployee = (emp: Employee) => {
    setSelectedEmployeeId(emp.id);
    setName(emp.name || '');

    // Phone
    const phoneNum = emp.mobileNumber || emp.phoneNumber || emp.phone || '';
    setPhone(phoneNum);

    // Email
    if (emp.email && emp.email.includes('@')) {
      setEmail(emp.email.trim());
    } else {
      const cleanName = cleanStringForEmail(emp.name);
      setEmail(`${cleanName || 'staff'}@sgpcledger.org`);
    }

    // Role
    setTargetRole('user');
    setSecondaryRole('none');

    // Branch ID if assigned
    if ((emp as any).branchId) {
      setTargetBranchId((emp as any).branchId);
    }

    // Designation matching
    const matchingRole = (roles || []).find(
      (r) => r.name.toLowerCase().trim() === (emp.designation || '').toLowerCase().trim()
    );
    if (matchingRole) {
      setDesignationId(matchingRole.id);
      setCustomDesignation('');
    } else {
      setDesignationId('custom');
      setCustomDesignation(emp.designation || 'Staff Member');
    }

    // Suggested preset
    const suggestedPreset = guessPresetFromDesignation(emp.designation || '');
    handleSelectPreset(suggestedPreset);
  };

  // Handle Preset selection
  const handleSelectPreset = (presetId: string) => {
    setSelectedPresetId(presetId);
    const preset = getPresetById(presetId);
    if (preset) {
      setCustomDuties({ ...preset.duties });
    }
  };

  // Handle individual duty toggle
  const handleDutyToggle = (dutyId: string, checked: boolean) => {
    setCustomDuties((prev) => ({
      ...prev,
      [dutyId]: checked,
    }));
    setSelectedPresetId('custom');
  };

  // Regenerate Password
  const handleRegeneratePassword = () => {
    const newPass = generateSecureTempPassword();
    setTemporaryPassword(newPass);
    toast({
      title: 'New Secure Access Key Generated',
      description: 'Temporary password refreshed to comply with institutional security standard.',
    });
  };

  // Password Validation
  const passwordValidation = React.useMemo(() => {
    return validatePasswordPolicy(temporaryPassword);
  }, [temporaryPassword]);

  // Duty Summary
  const dutySummary = React.useMemo(() => {
    return getDutySummary(customDuties);
  }, [customDuties]);

  // Selected designation name
  const effectiveDesignation = React.useMemo(() => {
    if (designationId === 'custom') return customDesignation || 'Staff Member';
    const r = (roles || []).find((role) => role.id === designationId);
    return r?.name || customDesignation || (targetRole === 'branch' ? 'Branch Administrator' : 'Staff Member');
  }, [designationId, customDesignation, roles, targetRole]);

  // Form Reset
  const handleResetForm = () => {
    setSelectedEmployeeId('');
    setName('');
    setEmail('');
    setPhone('');
    setTargetRole('user');
    setSecondaryRole('none');
    setDesignationId('');
    setCustomDesignation('');
    setTemporaryPassword(generateSecureTempPassword());
    setMustChangePassword(true);
    setAutoDispatchGmail(true);
    handleSelectPreset('general_staff');
    setShowDutyCustomizer(false);
    setCreatedResult(null);
    setCopiedKey(false);
    setCopiedAll(false);
  };

  // Submit Handler
  const handleOnboardSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!currentUser || !currentUserProfile) {
      toast({ variant: 'destructive', title: 'Authentication Required', description: 'Please sign in to provision accounts.' });
      return;
    }

    if ((!isSuperAdmin && !isAdmin && !isBranch) || (!isSuperAdmin && targetRole !== allowedTargetRole) || secondaryRole !== 'none') {
      toast({
        variant: 'destructive',
        title: 'Onboarding Restricted',
        description: isSuperAdmin
          ? 'Invalid secondary role selection.'
          : isAdmin
            ? 'Institutional Admin can onboard Branch and Staff accounts.'
            : 'Branch accounts can onboard standard Staff users only.',
      });
      return;
    }

    if (!name.trim()) {
      toast({ variant: 'destructive', title: 'Missing Staff Name', description: 'Please enter or select a staff member name.' });
      return;
    }

    if (!email.trim() || !email.includes('@')) {
      toast({ variant: 'destructive', title: 'Invalid Email Address', description: 'Please enter a valid official email address.' });
      return;
    }

    if (!passwordValidation.isValid) {
      toast({
        variant: 'destructive',
        title: 'Password Policy Requirement',
        description: 'Temporary password must satisfy all institutional security criteria (12+ chars, uppercase, lowercase, numbers, symbols).',
      });
      return;
    }

    // Enforce branch selection when Admin creates a staff member
    if (isAdmin && targetRole === 'user' && !targetBranchId) {
      toast({
        variant: 'destructive',
        title: 'Target Branch Required',
        description: 'Please select a registered branch desk for this staff member.',
      });
      return;
    }

    setIsSubmitting(true);
    try {
      // Admin creates Branch accounts only; Branch creates standard Staff accounts only.
      const effectiveBranchId =
        targetRole === 'branch'
          ? ''
          : isAdmin
            ? targetBranchId
            : (currentUserProfile?.branchId || currentUser.uid);

      const resolvedAdminId = isAdmin
        ? currentUser.uid
        : (currentUserProfile?.adminId || '');

      const portalUrl =
        typeof window !== 'undefined'
          ? `${window.location.origin}/login`
          : 'https://www.sgpcledger.org/login';

      // Auto-match existing staff dossier if none was explicitly selected
      let effectiveEmployeeId = selectedEmployeeId || undefined;
      const cleanEmail = email.toLowerCase().trim();
      const cleanName = name.trim().toLowerCase();

      if (!effectiveEmployeeId && targetRole === 'user') {
        const candidateMatch = (employees || []).find((emp) => {
          if (emp.branchId && effectiveBranchId && emp.branchId !== effectiveBranchId) return false;
          const empEmails = [emp.email, emp.officialEmail, emp.personalEmail]
            .filter(Boolean)
            .map((e) => String(e).toLowerCase().trim());
          if (empEmails.includes(cleanEmail)) return true;
          if (emp.name && emp.name.toLowerCase().trim() === cleanName) return true;
          return false;
        });
        if (candidateMatch) {
          effectiveEmployeeId = candidateMatch.id;
        }
      }

      const result = await provisionUserAccount({
        name: name.trim(),
        email: cleanEmail,
        phone: phone.trim() || undefined,
        temporaryPassword: temporaryPassword,
        role: targetRole,
        secondaryRole: secondaryRole,
        designation: effectiveDesignation,
        branchId: effectiveBranchId,
        branchCode: isBranch ? currentUserProfile?.branchCode : undefined,
        adminId: resolvedAdminId,
        assignedPresetId: selectedPresetId,
        assignedDuties: customDuties,
        isInviteMode: mustChangePassword,
        inviterId: currentUser.uid,
        inviterName: currentUserProfile?.displayName || 'Institutional Administration',
        portalUrl: portalUrl,
        autoDispatchGmail: autoDispatchGmail,
        employeeId: effectiveEmployeeId,
        allUsers: allUsers,
      });

      if (!result.success) {
        throw new Error(result.error || 'Failed to onboard user on backend');
      }

      const createdUid = result.user?.uid;
      if (createdUid) {
        const finalBranch = targetRole === 'branch'
          ? createdUid
          : (result.user?.branchId || effectiveBranchId || 'main_branch');

        const verificationStatus = effectiveEmployeeId ? 'verified' : (targetRole === 'user' ? 'pending_verification' : undefined);
        const verificationRemarks = effectiveEmployeeId
          ? 'Linked directly with Staff Dossier record.'
          : (targetRole === 'user' ? 'No matching Staff Dossier record found during onboarding. Flagged for verification.' : undefined);

        // Also register in local team members context
        try {
          await addTeamMember({
            id: createdUid,
            name: name.trim(),
            email: cleanEmail,
            role: effectiveDesignation,
            branchId: finalBranch,
            branchCode: isBranch ? currentUserProfile?.branchCode : undefined,
            assignedPresetId: selectedPresetId,
            assignedDuties: customDuties,
            mustChangePassword: mustChangePassword,
            isTemporaryPassword: mustChangePassword,
            adminId: resolvedAdminId || undefined,
            inviteStatus: mustChangePassword ? 'pending' : 'active',
            invitedAt: new Date().toISOString(),
            inviteExpiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
            status: 'active' as const,
            employeeId: effectiveEmployeeId,
            linkedEmployeeDocId: effectiveEmployeeId,
            verificationStatus,
            verificationRemarks,
          });
        } catch (_) {}

        // If employee was matched, ensure full bidirectional link is executed
        if (effectiveEmployeeId && linkEmployeeToUser) {
          try {
            await linkEmployeeToUser(effectiveEmployeeId, createdUid);
          } catch (syncErr) {
            console.warn('[Staff Mapping Synchronization Warning]:', syncErr);
          }
        }
      }

      const presetObj = getPresetById(selectedPresetId);
      const matchedEmployee = (employees || []).find((e) => e.id === (effectiveEmployeeId || selectedEmployeeId));

      setCreatedResult({
        uid: createdUid || '',
        name: name.trim(),
        email: email.toLowerCase().trim(),
        role: targetRole,
        designation: effectiveDesignation,
        temporaryPassword: temporaryPassword,
        presetName: presetObj?.name || 'Custom Clearance Matrix',
        employeeName: matchedEmployee?.name,
        emailDispatched: result.emailDispatch?.sent || false,
        emailError: result.emailDispatch?.error || undefined,
      });

      toast({
        title: 'Staff Onboarded Successfully 🌟',
        description: `Account provisioned for ${name.trim()} (${email.toLowerCase().trim()}).`,
      });

      if (onSuccess) onSuccess();
    } catch (err: unknown) {
      console.error('Onboarding failed:', err);
      toast({
        variant: 'destructive',
        title: 'Onboarding Error',
        description: (err instanceof Error ? err.message : String(err)) || 'Could not provision account. Please check network and try again.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Copy Single Key
  const handleCopyKey = () => {
    if (!createdResult) return;
    navigator.clipboard.writeText(createdResult.temporaryPassword);
    setCopiedKey(true);
    setTimeout(() => setCopiedKey(false), 2500);
    toast({ title: 'Access Key Copied to Clipboard 📋' });
  };

  // Copy Full Credential Dossier (Formatted for WhatsApp / SMS / Email)
  const handleCopyFullCredentials = () => {
    if (!createdResult) return;
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://www.sgpcledger.org';
    const text = `🏢 SGPC Ledger INSTITUTIONAL LEDGER - STAFF ACCESS CREDENTIALS\n\nDear ${createdResult.name},\nYour account has been provisioned on the SGPC Ledger portal.\n\n🔗 Login Portal: ${origin}/login\n📧 Login ID (Email): ${createdResult.email}\n🔑 Temporary Access Key: ${createdResult.temporaryPassword}\n🎖️ Designation: ${createdResult.designation}\n🛡️ Assigned Clearance: ${createdResult.presetName}\n\n⚠️ You will be prompted to set your permanent secure password upon your initial sign-in.`;

    navigator.clipboard.writeText(text);
    setCopiedAll(true);
    setTimeout(() => setCopiedAll(false), 3000);
    toast({
      title: 'Full Credentials Package Copied! 📋',
      description: 'Ready to paste into WhatsApp, SMS, or official memo.',
    });
  };

  // Resend Gmail SMTP Action
  const handleResendGmail = async () => {
    if (!createdResult) return;
    setIsResendingGmail(true);
    try {
      const portalUrl = typeof window !== 'undefined' ? `${window.location.origin}/login` : 'https://www.sgpcledger.org/login';
      const res = await sendEmailInvitationAction({
        recipientEmail: createdResult.email,
        recipientName: createdResult.name,
        designation: createdResult.designation,
        branchName: currentUserProfile?.branchName || 'SGPC Ledger Institutional Administration',
        role: createdResult.role as any,
        temporaryPassword: createdResult.temporaryPassword,
        presetName: createdResult.presetName,
        inviterName: currentUserProfile?.displayName || 'Administration',
        portalUrl: portalUrl,
      });

      if (res.success && !res.simulated) {
        toast({
          title: 'Live Invitation Dispatched! ✉️',
          description: `Delivered to ${createdResult.email} via institutional Gmail gateway.`,
        });
        setCreatedResult((prev) => (prev ? { ...prev, emailDispatched: true } : null));
      } else {
        toast({
          title: 'Email Simulated / Notice',
          description: res.error || 'SMTP gateway in simulated mode. Credentials copied.',
        });
      }
    } catch (err: unknown) {
      const rawMessage = (err instanceof Error ? err.message : String(err)) || '';
      const description = rawMessage.includes('Server Components render') || rawMessage.includes('digest property')
        ? 'The invitation service failed on the cloud server. Check Gmail SMTP secrets in the cloud deployment and try again.'
        : rawMessage || 'Could not send email. Please copy credentials manually.';
      toast({
        variant: 'destructive',
        title: 'Dispatch Failed',
        description,
      });
    } finally {
      setIsResendingGmail(false);
    }
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      {/* SUCCESS HANDOVER CARD */}
      {createdResult ? (
        <Card className="rounded-[3rem] border-2 border-emerald-500/30 bg-emerald-500/[0.03] dark:bg-emerald-950/20 shadow-2xl overflow-hidden">
          <CardHeader className="p-8 pb-6 border-b border-emerald-500/20 bg-emerald-500/10">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="h-14 w-14 rounded-2xl bg-emerald-500 text-white flex items-center justify-center shadow-lg shadow-emerald-500/30 shrink-0">
                  <CheckCircle2 className="h-8 w-8" />
                </div>
                <div>
                  <Badge className="bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-none font-black text-[10px] uppercase tracking-widest mb-1">
                    Account Successfully Provisioned
                  </Badge>
                  <CardTitle className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-slate-100 uppercase tracking-tight">
                    {createdResult.name}
                  </CardTitle>
                  <CardDescription className="text-xs font-bold text-slate-600 dark:text-slate-400">
                    {createdResult.designation} • {createdResult.email}
                  </CardDescription>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  onClick={handleResetForm}
                  className="rounded-xl font-black text-xs bg-slate-900 text-white hover:bg-slate-800 shadow-md gap-2"
                >
                  <UserPlus className="h-4 w-4" />
                  Onboard Another Staff
                </Button>
                {onNavigateTab && (
                  <Button
                    variant="outline"
                    onClick={() => onNavigateTab('members')}
                    className="rounded-xl font-black text-xs border-emerald-500/30 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-500/10 gap-1.5"
                  >
                    View Directory <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                )}
              </div>
            </div>
          </CardHeader>

          <CardContent className="p-8 space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {/* Temporary Password Box */}
              <div className="p-5 rounded-2xl bg-amber-500/10 border border-amber-500/30 space-y-1 relative">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black uppercase tracking-wider text-amber-700 dark:text-amber-300">
                    Temporary Access Key
                  </span>
                  <KeyRound className="h-4 w-4 text-amber-500" />
                </div>
                <p className="text-lg font-mono font-black text-amber-900 dark:text-amber-100 tracking-wider">
                  {createdResult.temporaryPassword}
                </p>
                <p className="text-[10px] text-muted-foreground font-medium">Required on initial login</p>
              </div>

              {/* Clearance Preset */}
              <div className="p-5 rounded-2xl bg-card border space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">
                    Assigned Duty Clearance
                  </span>
                  <ShieldCheck className="h-4 w-4 text-primary" />
                </div>
                <p className="text-base font-black text-foreground">{createdResult.presetName}</p>
                <p className="text-[10px] text-muted-foreground font-medium">Active security permissions</p>
              </div>

              {/* Institutional Role */}
              <div className="p-5 rounded-2xl bg-card border space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">
                    System Account Scope
                  </span>
                  <Briefcase className="h-4 w-4 text-primary" />
                </div>
                <p className="text-base font-black text-foreground uppercase">{createdResult.role}</p>
                <p className="text-[10px] text-muted-foreground font-medium">Standard authenticated user</p>
              </div>

              {/* Email Gateway Status */}
              <div className="p-5 rounded-2xl bg-card border space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">
                    Invitation Status
                  </span>
                  <Mail className="h-4 w-4 text-emerald-500" />
                </div>
                <p className="text-base font-black text-emerald-600 dark:text-emerald-400">
                  {createdResult.emailDispatched ? 'Email Dispatched ✉️' : 'Key Ready for Sharing'}
                </p>
                <p className="text-[10px] text-muted-foreground font-medium truncate">
                  {createdResult.emailDispatched ? 'Sent via live Gmail gateway' : 'Copy and send via WhatsApp/SMS'}
                </p>
              </div>
            </div>

            {/* Action Bar for Credential Delivery */}
            <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border shadow-md flex flex-wrap items-center justify-between gap-4">
              <div>
                <h4 className="font-black text-sm text-foreground uppercase tracking-tight">
                  Handover & Dispatch Credentials
                </h4>
                <p className="text-xs text-muted-foreground font-medium">
                  Share the access credentials with the staff member securely.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  onClick={handleCopyKey}
                  variant="outline"
                  size="sm"
                  className="rounded-xl font-black text-xs gap-1.5 h-10 border shadow-sm"
                >
                  {copiedKey ? <Check className="h-4 w-4 text-emerald-600" /> : <KeyRound className="h-4 w-4 text-amber-500" />}
                  {copiedKey ? 'Key Copied!' : 'Copy Key Only'}
                </Button>

                <Button
                  onClick={handleCopyFullCredentials}
                  size="sm"
                  className="rounded-xl font-black text-xs gap-1.5 h-10 bg-primary text-white hover:bg-primary/90 shadow-md active:scale-95"
                >
                  {copiedAll ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                  {copiedAll ? 'Full Dossier Copied!' : 'Copy WhatsApp/SMS Memo'}
                </Button>

                <Button
                  onClick={handleResendGmail}
                  disabled={isResendingGmail}
                  variant="outline"
                  size="sm"
                  className="rounded-xl font-black text-xs gap-1.5 h-10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/10 shadow-sm"
                >
                  <Send className={cn('h-3.5 w-3.5', isResendingGmail && 'animate-spin')} />
                  {isResendingGmail ? 'Sending...' : 'Send via Gmail SMTP'}
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {/* MAIN ONBOARDING FORM */}
      <form onSubmit={handleOnboardSubmit} className="space-y-8">
        {/* TOP BANNER & MODE SELECTOR */}
        <Card className="rounded-[2.5rem] border shadow-xl bg-white/70 dark:bg-slate-900/70 backdrop-blur-md overflow-hidden">
          <CardHeader className="p-8 pb-6 border-b bg-muted/20">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-primary font-black uppercase tracking-[0.2em] text-[10px]">
                  <UserPlus className="h-4 w-4" />
                  Staff Onboarding & Access Provisioning
                </div>
                <CardTitle className="text-2xl sm:text-3xl font-black tracking-tight text-foreground">
                  {isAdmin ? 'Onboard Branch User' : 'Onboard Staff to System'}
                </CardTitle>
                <CardDescription className="text-xs sm:text-sm font-medium text-muted-foreground max-w-2xl">
                  {isAdmin
                    ? 'Create a Branch account only. Staff accounts are onboarded by the relevant Branch user.'
                    : 'Select an employee from your staff database or enter account credentials to provision their ledger account and configure duty clearances.'}
                </CardDescription>
              </div>

              {/* Staff statistics are only relevant to Branch onboarding. */}
              {!isAdmin && <div className="flex items-center gap-3 bg-muted/40 p-2 rounded-2xl border shrink-0">
                <div className="text-center px-3 border-r">
                  <span className="text-[9px] font-black uppercase text-muted-foreground block">Total Staff</span>
                  <span className="text-base font-black text-foreground">{totalStaffCount}</span>
                </div>
                <div className="text-center px-3 border-r">
                  <span className="text-[9px] font-black uppercase text-emerald-600 block">Onboarded</span>
                  <span className="text-base font-black text-emerald-600">{totalStaffCount - unonboardedStaffCount}</span>
                </div>
                <div className="text-center px-3">
                  <span className="text-[9px] font-black uppercase text-amber-600 block">Un-onboarded</span>
                  <span className="text-base font-black text-amber-600">{unonboardedStaffCount}</span>
                </div>
              </div>}
            </div>

            {/* Branch creates staff from the staff roster; Admin creates Branch accounts manually. */}
            {!isAdmin && <div className="flex items-center gap-2 pt-6">
              <Button
                type="button"
                variant={creationMode === 'staff' ? 'default' : 'outline'}
                onClick={() => setCreationMode('staff')}
                className={cn(
                  'rounded-xl font-black text-xs gap-2 h-11 px-5 transition-all',
                  creationMode === 'staff' ? 'shadow-lg shadow-primary/20 scale-[1.02]' : 'border-muted-foreground/20'
                )}
              >
                <Users className="h-4 w-4" />
                Select from Staff Database (Recommended)
              </Button>

              <Button
                type="button"
                variant={creationMode === 'manual' ? 'default' : 'outline'}
                onClick={() => {
                  setCreationMode('manual');
                  setSelectedEmployeeId('');
                }}
                className={cn(
                  'rounded-xl font-black text-xs gap-2 h-11 px-5 transition-all',
                  creationMode === 'manual' ? 'shadow-lg shadow-primary/20 scale-[1.02]' : 'border-muted-foreground/20'
                )}
              >
                <UserPlus className="h-4 w-4" />
                Manual Entry (Auditor / Administrative)
              </Button>
            </div>}
          </CardHeader>

          {/* STAFF DATABASE PICKER (IF MODE = 'staff') */}
          {creationMode === 'staff' && (
            <CardContent className="p-8 border-b bg-slate-50/50 dark:bg-slate-950/20 space-y-6">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <h3 className="text-sm font-black uppercase tracking-wider text-foreground flex items-center gap-2">
                    <Users className="h-4 w-4 text-primary" />
                    Select Staff Member to Provision
                  </h3>
                  <p className="text-xs text-muted-foreground font-medium">
                    Choose an employee record from the institutional salary and staff register.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  {/* Search Bar */}
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      placeholder="Search by name, ID, phone..."
                      value={staffSearchQuery}
                      onChange={(e) => setStaffSearchQuery(e.target.value)}
                      className="h-10 pl-9 w-60 rounded-xl bg-white dark:bg-slate-900 border font-bold text-xs shadow-inner"
                    />
                  </div>

                  {/* Filter Un-onboarded Toggle */}
                  <Button
                    type="button"
                    variant={filterUnonboardedOnly ? 'secondary' : 'outline'}
                    size="sm"
                    onClick={() => setFilterUnonboardedOnly(!filterUnonboardedOnly)}
                    className="h-10 rounded-xl font-bold text-xs gap-1.5"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                    {filterUnonboardedOnly ? 'Showing Un-onboarded Only' : 'Showing All Staff'}
                  </Button>
                </div>
              </div>

              {/* Multi-Filter Bar: Category, Department, Designation, Status */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 bg-white dark:bg-slate-900 p-2.5 rounded-2xl border shadow-xs">
                {/* Category Filter */}
                <div className="space-y-1">
                  <span className="text-[10px] font-black uppercase text-muted-foreground tracking-wider block">Category:</span>
                  <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                    <SelectTrigger className="h-8 rounded-xl text-xs font-bold bg-slate-50 dark:bg-slate-800 border-none">
                      <SelectValue placeholder="All Categories" />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl">
                      <SelectItem value="all" className="font-bold">All Categories</SelectItem>
                      {dynamicCategories.map((c) => (
                        <SelectItem key={c} value={c}>{c}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Department Filter */}
                <div className="space-y-1">
                  <span className="text-[10px] font-black uppercase text-muted-foreground tracking-wider block">Department:</span>
                  <Select value={departmentFilter} onValueChange={setDepartmentFilter}>
                    <SelectTrigger className="h-8 rounded-xl text-xs font-bold bg-slate-50 dark:bg-slate-800 border-none">
                      <SelectValue placeholder="All Departments" />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl">
                      <SelectItem value="all" className="font-bold">All Departments</SelectItem>
                      {dynamicDepartments.map((d) => (
                        <SelectItem key={d} value={d}>{d}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Designation Filter */}
                <div className="space-y-1">
                  <span className="text-[10px] font-black uppercase text-muted-foreground tracking-wider block">Designation:</span>
                  <Select value={designationFilter} onValueChange={setDesignationFilter}>
                    <SelectTrigger className="h-8 rounded-xl text-xs font-bold bg-slate-50 dark:bg-slate-800 border-none">
                      <SelectValue placeholder="All Designations" />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl">
                      <SelectItem value="all" className="font-bold">All Designations</SelectItem>
                      {dynamicDesignations.map((d) => (
                        <SelectItem key={d} value={d}>{d}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Status Filter */}
                <div className="space-y-1">
                  <span className="text-[10px] font-black uppercase text-muted-foreground tracking-wider block">Status:</span>
                  <Select value={statusFilter} onValueChange={setStatusFilter}>
                    <SelectTrigger className="h-8 rounded-xl text-xs font-bold bg-slate-50 dark:bg-slate-800 border-none">
                      <SelectValue placeholder="All Statuses" />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl">
                      <SelectItem value="all" className="font-bold">All Statuses</SelectItem>
                      <SelectItem value="active" className="font-bold">Active Staff</SelectItem>
                      <SelectItem value="inactive" className="font-bold">Inactive Staff</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Staff Grid / Scrollable Cards */}
              <ScrollArea className="h-64 rounded-2xl border bg-white dark:bg-slate-900 p-3 shadow-inner">
                {filteredEmployees.length === 0 ? (
                  <div className="text-center py-12 space-y-2">
                    <Users className="h-8 w-8 text-muted-foreground mx-auto opacity-40" />
                    <p className="font-black text-sm text-foreground">No Matching Staff Records Found</p>
                    <p className="text-xs text-muted-foreground">
                      {filterUnonboardedOnly
                        ? 'All matching employees have already been provisioned! Click "Showing All Staff" to view existing.'
                        : 'Try adjusting your search query or switch to manual entry.'}
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {filteredEmployees.map((emp) => {
                      const isSelected = selectedEmployeeId === emp.id;
                      const isAlreadyLinked = linkedEmployeeIds.has(emp.id) || (emp.email && existingUserEmails.has(emp.email.toLowerCase().trim()));

                      return (
                        <div
                          key={emp.id}
                          onClick={() => handleSelectEmployee(emp)}
                          className={cn(
                            'p-3.5 rounded-2xl border text-left cursor-pointer transition-all flex flex-col justify-between gap-2 group hover:border-primary/50',
                            isSelected
                              ? 'bg-primary/10 border-primary ring-2 ring-primary/20 shadow-md'
                              : 'bg-card hover:bg-muted/40'
                          )}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="space-y-0.5">
                              <div className="flex items-center gap-1.5">
                                <span className="font-black text-xs uppercase tracking-tight text-foreground group-hover:text-primary transition-colors">
                                  {emp.name}
                                </span>
                                {emp.srNo && (
                                  <Badge variant="outline" className="text-[8px] font-mono px-1 py-0 h-4">
                                    #{emp.srNo}
                                  </Badge>
                                )}
                              </div>
                              <p className="text-[10px] text-muted-foreground font-semibold truncate">
                                {emp.designation || 'Staff'}
                              </p>
                            </div>

                            {isAlreadyLinked ? (
                              <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[8px] font-black uppercase border-none px-1.5 py-0">
                                Onboarded
                              </Badge>
                            ) : (
                              <Badge variant="outline" className="text-amber-700 dark:text-amber-400 border-amber-500/30 text-[8px] font-black uppercase px-1.5 py-0">
                                Ready
                              </Badge>
                            )}
                          </div>

                          <div className="flex items-center justify-between text-[10px] text-muted-foreground pt-1 border-t border-muted">
                            <span className="font-mono truncate max-w-[140px]">
                              {emp.email || emp.mobileNumber || emp.phone || 'No direct contact'}
                            </span>
                            <span className="font-bold text-primary group-hover:underline text-[9px] uppercase">
                              {isSelected ? 'Selected ✓' : 'Select'}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </ScrollArea>
            </CardContent>
          )}

          {/* IDENTITY & ACCOUNT CREDENTIALS SECTION */}
          <CardContent className="p-8 space-y-8">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {/* Full Name */}
              <div className="space-y-2">
                <Label className="text-xs font-black uppercase text-foreground tracking-wider flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5 text-primary" />
                  Staff Full Name *
                </Label>
                <Input
                  required
                  placeholder="e.g. Gurpreet Singh"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="h-11 rounded-xl bg-muted/30 border font-bold text-xs shadow-inner"
                />
              </div>

              {/* Official Email */}
              <div className="space-y-2">
                <Label className="text-xs font-black uppercase text-foreground tracking-wider flex items-center gap-1.5">
                  <Mail className="h-3.5 w-3.5 text-primary" />
                  Official Login Email *
                </Label>
                <Input
                  required
                  type="email"
                  placeholder="e.g. gurpreet.singh@sgpcledger.org"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="h-11 rounded-xl bg-muted/30 border font-bold text-xs shadow-inner font-mono"
                />
              </div>

              {/* Contact Phone */}
              <div className="space-y-2">
                <Label className="text-xs font-black uppercase text-foreground tracking-wider flex items-center gap-1.5">
                  <Phone className="h-3.5 w-3.5 text-primary" />
                  Mobile Number (Optional)
                </Label>
                <Input
                  placeholder="e.g. 9876543210"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="h-11 rounded-xl bg-muted/30 border font-bold text-xs shadow-inner font-mono"
                />
              </div>

              {/* Fixed role: the creator cannot select a broader account scope. */}
              <div className="space-y-2">
                <Label className="text-xs font-black uppercase text-foreground tracking-wider flex items-center gap-1.5">
                  <Briefcase className="h-3.5 w-3.5 text-primary" />
                  Account Type
                </Label>
                <div className="h-11 rounded-xl border bg-muted/30 px-3 flex items-center gap-2 text-xs font-black">
                  <ShieldCheck className="h-4 w-4 text-primary" />
                  {isAdmin ? 'Branch User — Admin onboarding' : 'Staff User — Branch onboarding'}
                </div>
              </div>

              {/* Staff users created by a Branch remain scoped to that Branch. */}
              {false && isAdmin && targetRole === 'user' && (
                <div className="space-y-2">
                  <Label className="text-xs font-black uppercase text-foreground tracking-wider flex items-center gap-1.5">
                    <Building2 className="h-3.5 w-3.5 text-primary" />
                    Assign to Registered Branch Desk / Branch ID*
                  </Label>
                  <Select
                    value={targetBranchId}
                    onValueChange={(val) => setTargetBranchId(val)}
                  >
                    <SelectTrigger className="h-11 rounded-xl bg-muted/30 border font-bold text-xs">
                      <SelectValue placeholder="Select target branch desk..." />
                    </SelectTrigger>
                    <SelectContent className="rounded-2xl shadow-2xl">
                      {(safeNonAdminUsers || []).map((b) => (
                        <SelectItem key={b.uid} value={b.uid} className="font-bold">
                          {b.displayName || b.subheader || b.email} (ID: {b.uid.slice(0, 8)}...)
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              {/* Designation Selector */}
              <div className="space-y-2">
                <Label className="text-xs font-black uppercase text-foreground tracking-wider flex items-center gap-1.5">
                  <Briefcase className="h-3.5 w-3.5 text-primary" />
                  Institutional Designation
                </Label>
                <Select
                  value={designationId}
                  onValueChange={(val) => setDesignationId(val)}
                >
                  <SelectTrigger className="h-11 rounded-xl bg-muted/30 border font-bold text-xs">
                    <SelectValue placeholder="Select Designation..." />
                  </SelectTrigger>
                  <SelectContent className="rounded-2xl shadow-2xl">
                    {(roles || []).map((r) => (
                      <SelectItem key={r.id} value={r.id} className="font-bold">
                        {r.name}
                      </SelectItem>
                    ))}
                    <SelectItem value="custom" className="font-bold text-primary">
                      + Custom Designation
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {/* Custom Designation text if chosen */}
              {designationId === 'custom' && (
                <div className="space-y-2">
                  <Label className="text-xs font-black uppercase text-foreground tracking-wider">
                    Specify Custom Designation
                  </Label>
                  <Input
                    placeholder="e.g. Senior Accounts Clerk"
                    value={customDesignation}
                    onChange={(e) => setCustomDesignation(e.target.value)}
                    className="h-11 rounded-xl bg-muted/30 border font-bold text-xs shadow-inner"
                  />
                </div>
              )}
            </div>

            <Separator />

            {/* SECURITY & TEMPORARY ACCESS KEYS */}
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-black uppercase tracking-wider text-foreground flex items-center gap-2">
                    <KeyRound className="h-4 w-4 text-amber-500" />
                    Security & Initial Access Key
                  </h3>
                  <p className="text-xs text-muted-foreground font-medium">
                    Generate a high-entropy compliant temporary access key for the initial login handover.
                  </p>
                </div>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleRegeneratePassword}
                  className="rounded-xl font-bold text-xs gap-1.5 border-amber-500/30 text-amber-700 dark:text-amber-300 hover:bg-amber-500/10 self-start sm:self-auto"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Regenerate Secure Key
                </Button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
                <div className="space-y-2">
                  <div className="relative">
                    <Input
                      required
                      value={temporaryPassword}
                      onChange={(e) => setTemporaryPassword(e.target.value)}
                      className="h-12 pl-4 pr-10 rounded-xl bg-amber-500/10 border-amber-500/30 font-mono font-black text-sm tracking-wider text-amber-900 dark:text-amber-100"
                    />
                    <KeyRound className="absolute right-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-amber-500" />
                  </div>
                  <PasswordPolicyChecklist password={temporaryPassword} />
                </div>

                <div className="p-4 rounded-2xl bg-muted/30 border space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="space-y-0.5">
                      <Label className="text-xs font-bold text-foreground cursor-pointer" htmlFor="switch-must-change">
                        Force Password Reset on Initial Sign-In
                      </Label>
                      <p className="text-[10px] text-muted-foreground font-medium">
                        Prompts user to configure their permanent private password upon first sign-in.
                      </p>
                    </div>
                    <Switch
                      id="switch-must-change"
                      checked={mustChangePassword}
                      onCheckedChange={setMustChangePassword}
                      className="data-[state=checked]:bg-primary"
                    />
                  </div>

                  <Separator />

                  <div className="flex items-center justify-between">
                    <div className="space-y-0.5">
                      <Label className="text-xs font-bold text-foreground cursor-pointer" htmlFor="switch-auto-gmail">
                        Dispatch Live Invitation via Gmail SMTP
                      </Label>
                      <p className="text-[10px] text-muted-foreground font-medium">
                        Sends credentials directly to staff member email via configured institutional SMTP gateway.
                      </p>
                    </div>
                    <Switch
                      id="switch-auto-gmail"
                      checked={autoDispatchGmail}
                      onCheckedChange={setAutoDispatchGmail}
                      className="data-[state=checked]:bg-emerald-600"
                    />
                  </div>
                </div>
              </div>
            </div>

            <Separator />

            {/* DUTY CLEARANCES & PERMISSION PRESETS */}
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-black uppercase tracking-wider text-foreground flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-primary" />
                    Duty Clearances & Permission Presets
                  </h3>
                  <p className="text-xs text-muted-foreground font-medium">
                    Assign role templates or customize granular ledger module clearances.
                  </p>
                </div>

                <Badge className="bg-primary/10 text-primary border-none font-black text-[10px] uppercase px-3 py-1 self-start sm:self-auto">
                  {dutySummary.activeCount} of {dutySummary.totalCount} Clearances Active
                </Badge>
              </div>

              {/* Preset Cards Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                {PREDEFINED_PERMISSION_PRESETS.map((preset) => {
                  const isSelected = selectedPresetId === preset.id;
                  return (
                    <div
                      key={preset.id}
                      onClick={() => handleSelectPreset(preset.id)}
                      className={cn(
                        'p-4 rounded-2xl border text-left cursor-pointer transition-all space-y-1.5 relative group',
                        isSelected
                          ? 'bg-primary/10 border-primary ring-2 ring-primary/20 shadow-md'
                          : 'bg-card hover:bg-muted/40'
                      )}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-black text-xs uppercase tracking-tight text-foreground group-hover:text-primary transition-colors">
                          {preset.name}
                        </span>
                        {isSelected && <CheckCircle2 className="h-4 w-4 text-primary shrink-0" />}
                      </div>
                      <p className="text-[10px] text-muted-foreground font-medium line-clamp-2">
                        {preset.tagline}
                      </p>
                    </div>
                  );
                })}
              </div>

              {/* Expandable Granular Duty Customizer */}
              <div className="rounded-2xl border bg-muted/20 overflow-hidden">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setShowDutyCustomizer(!showDutyCustomizer)}
                  className="w-full h-12 px-6 flex items-center justify-between font-black text-xs uppercase tracking-wider text-foreground hover:bg-muted/40"
                >
                  <span className="flex items-center gap-2">
                    <Sliders className="h-3.5 w-3.5 text-primary" />
                    {showDutyCustomizer ? 'Hide Granular Duty Matrix' : 'Customize Individual Duty Permissions (Advanced)'}
                  </span>
                  {showDutyCustomizer ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                </Button>

                {showDutyCustomizer && (
                  <div className="p-6 pt-2 border-t space-y-6 bg-white dark:bg-slate-900">
                    {DUTY_CATEGORIES.map((category) => {
                      const IconComp = CATEGORY_ICONS[category.iconName] || LayoutGrid;
                      const catActiveCount = category.items.filter((it) => customDuties[it.id] === true).length;

                      return (
                        <div key={category.id} className="space-y-3">
                          <div className="flex items-center justify-between text-primary">
                            <div className="flex items-center gap-2.5">
                              <div className="p-1.5 rounded-lg bg-primary/10">
                                <IconComp className="h-3.5 w-3.5" />
                              </div>
                              <h4 className="text-xs font-black uppercase tracking-wider">{category.label}</h4>
                            </div>
                            <Badge variant="secondary" className="text-[9px] font-bold">
                              {catActiveCount} / {category.items.length} Active
                            </Badge>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pl-4">
                            {category.items.map((item) => (
                              <div
                                key={item.id}
                                className="flex items-center justify-between p-2.5 rounded-xl hover:bg-muted/30 transition-colors border border-transparent hover:border-muted"
                              >
                                <div className="pr-2">
                                  <Label
                                    htmlFor={`duty-custom-${item.id}`}
                                    className="text-xs font-bold cursor-pointer block text-foreground"
                                  >
                                    {item.label}
                                  </Label>
                                  {item.description && (
                                    <p className="text-[9px] text-muted-foreground">{item.description}</p>
                                  )}
                                </div>
                                <Switch
                                  id={`duty-custom-${item.id}`}
                                  checked={customDuties[item.id] === true}
                                  onCheckedChange={(checked) => handleDutyToggle(item.id, checked)}
                                  className="data-[state=checked]:bg-primary shrink-0"
                                />
                              </div>
                            ))}
                          </div>
                          <Separator className="opacity-40" />
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </CardContent>

          {/* SUBMIT BUTTON FOOTER */}
          <CardFooter className="p-8 border-t bg-muted/20 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="text-xs text-muted-foreground font-medium">
              Staff user account will be verified and provisioned in Firebase Auth & Institutional User Profile.
            </div>

            <div className="flex items-center gap-3 w-full sm:w-auto">
              <Button
                type="button"
                variant="outline"
                onClick={handleResetForm}
                disabled={isSubmitting}
                className="rounded-xl font-bold text-xs h-12 px-6"
              >
                Reset
              </Button>

              <Button
                type="submit"
                disabled={isSubmitting || !name.trim() || !email.trim() || !passwordValidation.isValid}
                className="w-full sm:w-auto rounded-xl font-black text-xs uppercase tracking-wider h-12 px-8 bg-primary hover:bg-primary/90 text-white shadow-xl shadow-primary/20 gap-2 active:scale-95 transition-all"
              >
                {isSubmitting ? (
                  <>
                    <RefreshCw className="h-4 w-4 animate-spin" />
                    Provisioning Account...
                  </>
                ) : (
                  <>
                    <UserPlus className="h-4 w-4" />
                    Provision & Onboard User
                  </>
                )}
              </Button>
            </div>
          </CardFooter>
        </Card>
      </form>
    </div>
  );
}
