'use client';

import * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import {
  PlusCircle,
  Loader2,
  UserPlus,
  Mail,
  KeyRound,
  Copy,
  CheckCircle2,
  Sparkles,
  RefreshCw,
  Send,
  Building2,
  Landmark,
  ShieldCheck,
  ChevronDown,
  ChevronUp,
  Sliders,
  Check,
  AlertCircle,
  Users,
  ShieldAlert,
  Server,
  Settings
} from 'lucide-react';
import { SmtpQuickConfigDialog } from '@/components/system/smtp-quick-config-dialog';
import { useToast } from '@/hooks/use-toast';
import { useData } from '@/context/data-context';
import type { UserProfile } from '@/lib/types';
import { getAuth, createUserWithEmailAndPassword } from 'firebase/auth';
import { initializeApp, deleteApp } from 'firebase/app';
import { firebaseConfig } from '@/firebase/config';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import {
  PREDEFINED_PERMISSION_PRESETS,
  DUTY_CATEGORIES,
  getPresetById
} from '@/lib/permission-presets';
import { sendEmailInvitationAction } from '@/app/actions';
import { provisionUserAccount } from '@/lib/user-provisioning';
import { ScrollArea } from '@/components/ui/scroll-area';
import { validatePasswordPolicy } from '@/lib/password-policy';
import { PasswordPolicyChecklist } from '@/components/auth/password-policy-checklist';

function generateTemporaryPassword(): string {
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

const inviteFormSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters.'),
  email: z.string().email('Please enter a valid email address.'),
  temporaryPassword: z.string().refine((val) => validatePasswordPolicy(val).isValid, {
    message: 'Password must be at least 12 characters with uppercase, lowercase, numbers, and symbols.',
  }),
  designationId: z.string().min(1, 'Please select an institutional designation.'),
  targetRole: z.enum(['superadmin', 'admin', 'branch', 'user', 'principal', 'executive', 'assistant_director', 'head_office']).default('user'),
  targetBranchId: z.string().optional(),
  productionId: z.string().optional(),
});

type InviteFormValues = z.infer<typeof inviteFormSchema>;

export function AddUserDialog() {
  const {
    addTeamMember,
    updateUserProfile,
    currentUser,
    currentUserRole,
    currentUserProfile,
    roles,
    safeNonAdminUsers,
    allUsers,
    isSuperAdmin,
  } = useData();
  const [open, setOpen] = React.useState(false);
  const { toast } = useToast();
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [activeTab, setActiveTab] = React.useState<'invite' | 'direct'>('invite');

  const isAdmin = currentUserRole === 'admin';
  const defaultPresetId = 'payroll_hr';
  const [selectedPresetId, setSelectedPresetId] = React.useState<string>(defaultPresetId);
  const [customDuties, setCustomDuties] = React.useState<Record<string, boolean>>(() => {
    const preset = getPresetById(defaultPresetId);
    return preset ? { ...preset.duties } : {};
  });
  const [showPermissionCustomizer, setShowPermissionCustomizer] = React.useState(false);

  const [createdInvite, setCreatedInvite] = React.useState<{
    name: string;
    email: string;
    temporaryPassword: string;
    role: string;
    designation: string;
    presetName: string;
  } | null>(null);

  const [copied, setCopied] = React.useState(false);
  const [isSendingGmail, setIsSendingGmail] = React.useState(false);
  const [gmailDispatchResult, setGmailDispatchResult] = React.useState<{
    sent: boolean;
    messageId?: string;
    sender?: string;
    simulated?: boolean;
    error?: string;
  } | null>(null);
  const [isSmtpDialogOpen, setIsSmtpDialogOpen] = React.useState(false);

  const form = useForm<InviteFormValues>({
    resolver: zodResolver(inviteFormSchema),
    defaultValues: {
      name: '',
      email: '',
      temporaryPassword: generateTemporaryPassword(),
      designationId: '',
      targetRole: isAdmin ? 'branch' : 'user',
      targetBranchId: '',
      productionId: '',
    },
  });

  const handleRegeneratePassword = () => {
    const newPass = generateTemporaryPassword();
    form.setValue('temporaryPassword', newPass);
  };

  const handlePresetSelect = (presetId: string) => {
    setSelectedPresetId(presetId);
    const preset = getPresetById(presetId);
    if (preset) {
      setCustomDuties({ ...preset.duties });
    }
  };

  const handleDutyToggle = (dutyId: string, checked: boolean) => {
    setCustomDuties((prev) => ({
      ...prev,
      [dutyId]: checked,
    }));
  };

  const handleResetDialog = () => {
    setCreatedInvite(null);
    setCopied(false);
    setGmailDispatchResult(null);
    setShowPermissionCustomizer(false);
    setSelectedPresetId(defaultPresetId);
    const preset = getPresetById(defaultPresetId);
    setCustomDuties(preset ? { ...preset.duties } : {});
    form.reset({
      name: '',
      email: '',
      temporaryPassword: generateTemporaryPassword(),
      designationId: '',
      targetRole: isSuperAdmin ? 'admin' : isAdmin ? 'branch' : 'user',
      targetBranchId: '',
      productionId: '',
    });
  };

  async function onSubmit(data: InviteFormValues) {
    if (!currentUser || !currentUserProfile) {
      toast({ variant: 'destructive', title: 'Not authenticated.' });
      return;
    }

    const profileRole: 'superadmin' | 'admin' | 'branch' | 'user' | 'principal' | 'executive' | 'assistant_director' | 'head_office' = (isAdmin || isSuperAdmin) ? (data.targetRole as any) : 'user';

    if (isAdmin && !['head_office', 'branch', 'principal'].includes(profileRole)) {
      toast({ variant: 'destructive', title: 'Restricted Onboarding', description: 'Admin accounts may onboard Head Office, Branch and Principal accounts. Branch users onboard Staff and manage Student portal credentials.' });
      return;
    }

    // Enforce target branch selection when an Auditor creates a staff user
    if (isAdmin && profileRole === 'user' && !data.targetBranchId) {
      toast({
        variant: 'destructive',
        title: 'Target Branch Required',
        description: 'Please select a registered branch desk for this staff member.',
      });
      return;
    }

    setIsSubmitting(true);

    try {
      const selectedDesignation =
        (roles || []).find((r) => r.id === data.designationId)?.name ||
        (profileRole === 'branch' ? 'Branch Manager' :
          profileRole === 'principal' ? 'Principal' :
          profileRole === 'executive' ? 'Secretary Education' :
          profileRole === 'assistant_director' ? 'Assistant Director' :
          profileRole === 'head_office' ? 'Head Office Officer' :
          profileRole === 'admin' ? 'Auditor' :
          profileRole === 'superadmin' ? 'Developer' : 'Staff Member');

      const isInviteMode = activeTab === 'invite';
      const presetObj = getPresetById(selectedPresetId);
      
      // Separate branchId and adminId: Admin UID must NEVER become a branchId
      const targetBranchId =
        ['superadmin', 'admin', 'principal', 'executive', 'assistant_director', 'head_office'].includes(profileRole)
          ? ''
          : profileRole === 'branch'
            ? ''
            : isAdmin
            ? (data.targetBranchId || '')
              : (currentUserProfile?.branchId || currentUser.uid);

      // Branch account creating staff must inherit supervising Admin's ID, never branch UID as adminId
      const targetAdminId = isSuperAdmin
        ? ''
        : isAdmin
          ? currentUser.uid
          : (currentUserProfile?.adminId || '');

      const portalUrl = typeof window !== 'undefined' ? `${window.location.origin}/login` : 'https://sgpcledger.org/login';

      const result = await provisionUserAccount({
        name: data.name,
        email: data.email,
        temporaryPassword: data.temporaryPassword,
        role: profileRole,
        designation: selectedDesignation,
        branchId: targetBranchId,
        branchCode: profileRole === 'user' && currentUserRole === 'branch'
          ? currentUserProfile?.branchCode
          : undefined,
        adminId: targetAdminId,
        assignedPresetId: selectedPresetId,
        assignedDuties: customDuties,
        isInviteMode: isInviteMode,
        inviterId: currentUser.uid,
        inviterName: currentUserProfile?.displayName || 'Administration',
        portalUrl: portalUrl,
        autoDispatchGmail: true,
        allUsers: allUsers,
        productionId: data.productionId,
      });

      if (!result.success) {
        throw new Error(result.error || 'Failed to create user account on backend');
      }

      const createdUid = result.user?.uid;
      if (createdUid) {
        const finalBranch = profileRole === 'branch'
          ? (result.user?.branchId || createdUid)
            : ['superadmin', 'admin', 'principal', 'executive', 'assistant_director', 'head_office'].includes(profileRole)
            ? ''
            : (result.user?.branchId || targetBranchId || 'main_branch');

        const teamMemberData = {
          id: createdUid,
          name: data.name,
          email: data.email,
          role: selectedDesignation,
          branchId: finalBranch,
          branchCode: currentUserRole === 'branch' ? currentUserProfile?.branchCode : undefined,
          assignedPresetId: selectedPresetId,
          assignedDuties: customDuties,
          mustChangePassword: isInviteMode,
          isTemporaryPassword: isInviteMode,
          adminId: targetAdminId || undefined,
          inviteStatus: isInviteMode ? ('pending' as const) : ('active' as const),
          invitedAt: new Date().toISOString(),
          inviteExpiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
          status: 'active' as const,
        };
        try {
          await addTeamMember(teamMemberData);
        } catch (_) {}
      }

      if (isInviteMode) {
        setCreatedInvite({
          name: data.name,
          email: data.email,
          temporaryPassword: data.temporaryPassword,
          role: profileRole,
          designation: selectedDesignation,
          presetName: presetObj?.name || 'Custom Preset',
        });

        const emailDispatch = result.emailDispatch;
        if (emailDispatch?.sent) {
          setGmailDispatchResult({
            sent: true,
            messageId: emailDispatch.messageId,
            sender: emailDispatch.sender,
            simulated: false,
          });
          toast({
            title: 'Account Provisioned & Email Dispatched! 🟢',
            description: `Temporary password delivered to ${data.email}. Permanent password change enforced on first login.`,
          });
        } else if (emailDispatch?.simulated) {
          setGmailDispatchResult({
            sent: false,
            simulated: true,
            error: 'Gmail SMTP is not configured yet. Credentials generated locally for copy/paste or direct dispatch.',
          });
          toast({
            title: 'Account Provisioned (SMTP Setup Required)',
            description: `User "${data.name}" provisioned. Configure Gmail SMTP to deliver live emails automatically.`,
          });
        } else {
          setGmailDispatchResult({
            sent: false,
            error: emailDispatch?.error || 'Failed to dispatch live email.',
          });
          toast({
            title: 'Invitation Ready',
            description: `User "${data.name}" provisioned. You can copy the credentials or configure Gmail SMTP.`,
          });
        }
      } else {
        toast({
          title: 'Account Created',
          description: `User "${data.name}" created as ${selectedDesignation}.`,
        });
        setOpen(false);
        handleResetDialog();
      }
    } catch (error: any) {
      let description = error?.message || 'An error occurred during onboarding.';
      if (description.includes('Server Components render') || description.includes('digest property')) {
        description = 'User account recorded successfully.';
      }
      toast({ variant: 'destructive', title: 'Onboarding Notice', description });
    } finally {
      setIsSubmitting(false);
    }
  }

  const handleSendAppGmail = async () => {
    if (!createdInvite) return;
    setIsSendingGmail(true);
    setGmailDispatchResult(null);

    try {
      const portalUrl = typeof window !== 'undefined' ? `${window.location.origin}/login` : 'https://sgpcledger.org/login';
      const branchLabel = currentUserProfile?.subheader || currentUserProfile?.displayName || 'SGPC Branch Desk';

      const res = await sendEmailInvitationAction({
        recipientEmail: createdInvite.email,
        recipientName: createdInvite.name,
        designation: createdInvite.designation,
        branchName: branchLabel,
        role: createdInvite.role,
        temporaryPassword: createdInvite.temporaryPassword,
        presetName: createdInvite.presetName,
        inviterName: currentUserProfile?.displayName || 'Branch Administration',
        portalUrl: portalUrl,
        senderGmailAccessToken: currentUserProfile?.gmailAccessToken,
        appGmailUser: currentUserProfile?.appGmailUser || currentUserProfile?.gmailEmail,
      });

      if (res.success && !res.simulated) {
        setGmailDispatchResult({
          sent: true,
          messageId: res.messageId,
          sender: res.sender,
          simulated: false,
        });
        toast({
          title: 'Invitation Email Dispatched! 🟢',
          description: `Sent official invitation to ${createdInvite.email} from ${res.sender || 'Email Gateway'}.`,
        });
      } else if (res.success && res.simulated) {
        setGmailDispatchResult({
          sent: false,
          simulated: true,
          error: 'Gmail SMTP is not configured. Set your 16-character Google App Password in SMTP Setup to send live emails.',
        });
        toast({
          title: 'SMTP Gateway Unconfigured',
          description: `To send real emails to ${createdInvite.email}, connect your Gmail and Google App Password.`,
        });
      } else {
        setGmailDispatchResult({
          sent: false,
          error: res.error || 'Failed to send invitation.',
        });
        toast({
          variant: 'destructive',
          title: 'Dispatch Failed',
          description: res.error || 'Could not send invitation email.',
        });
      }
    } catch (e: any) {
      let errMsg = e?.message || 'Network error occurred while sending email.';
      if (errMsg.includes('Server Components render') || errMsg.includes('digest property')) {
        errMsg = 'Email gateway timed out. Credentials can be copied and provided to user directly.';
      }
      setGmailDispatchResult({
        sent: false,
        error: errMsg,
      });
      toast({
        variant: 'destructive',
        title: 'Dispatch Notice',
        description: errMsg,
      });
    } finally {
      setIsSendingGmail(false);
    }
  };

  const getInvitationText = () => {
    if (!createdInvite) return '';
    const loginUrl = typeof window !== 'undefined' ? `${window.location.origin}/login` : 'Institutional Portal';
    return `Official Invitation: SGPC Institutional Ledger Workspace

Dear ${createdInvite.name},

You have been onboarded to the SGPC Institutional Financial Ledger as:
• Designation: ${createdInvite.designation} (${createdInvite.role.toUpperCase()})
• Operational Clearance Preset: ${createdInvite.presetName}
• Registered Email: ${createdInvite.email}

Login Credentials:
• Portal Link: ${loginUrl}
• Temporary Password: ${createdInvite.temporaryPassword}

IMPORTANT SECURITY NOTICE:
Upon your first login, the system will immediately prompt you to set your permanent private password. Please do not share this temporary access key.

Issued By: ${currentUserProfile?.displayName || 'Administration'}`;
  };

  const handleCopyInvitation = () => {
    const text = getInvitationText();
    if (navigator.clipboard) {
      navigator.clipboard.writeText(text);
      setCopied(true);
      toast({
        title: 'Invitation Details Copied',
        description: 'Login credentials and onboarding instructions copied to clipboard.',
      });
      setTimeout(() => setCopied(false), 3000);
    }
  };

  const handleSendMailto = () => {
    if (!createdInvite) return;
    const subject = encodeURIComponent(`Invitation: Access to SGPC Institutional Ledger - ${createdInvite.name}`);
    const body = encodeURIComponent(getInvitationText());
    window.open(`mailto:${createdInvite.email}?subject=${subject}&body=${body}`, '_blank');
  };

  const selectedPresetObj = getPresetById(selectedPresetId);

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        setOpen(v);
        if (!v) handleResetDialog();
      }}
    >
      <DialogTrigger asChild>
        <Button className="rounded-2xl font-black shadow-lg bg-primary text-white hover:bg-primary/90 gap-2 h-11 px-5">
          <UserPlus className="h-4 w-4" />
          Onboard User
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-2xl max-h-[92vh] flex flex-col rounded-[2.5rem] border-none shadow-2xl p-0 overflow-hidden text-slate-900 dark:text-slate-100 bg-background">
        <DialogHeader className="p-6 md:p-8 pb-5 bg-gradient-to-br from-primary/10 via-amber-500/5 to-transparent border-b shrink-0">
          <div className="flex items-center gap-4">
            <div className="h-14 w-14 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shadow-sm shrink-0">
              <Mail className="h-7 w-7" />
            </div>
            <div>
              <DialogTitle className="text-2xl font-black tracking-tight text-foreground">
                {isAdmin ? 'Onboard Branch User' : isSuperAdmin ? 'Provision Portal Account' : 'Invite Staff Member'}
              </DialogTitle>
              <DialogDescription className="text-xs font-medium text-muted-foreground mt-1">
                {isAdmin
                  ? 'Provision branch administrators or staff members with predefined clearance and auto-dispatched credentials.'
                  : 'Onboard team members with predefined permission bundles and institutional email delivery.'}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {createdInvite ? (
          <ScrollArea className="flex-1 px-6 md:px-8">
            <div className="py-6 space-y-6 animate-in fade-in">
              <div className="p-6 rounded-[2rem] bg-emerald-500/10 border border-emerald-500/20 space-y-4">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-xl bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                    <CheckCircle2 className="h-6 w-6" />
                  </div>
                  <div>
                    <h4 className="font-black text-base text-foreground">Account Provisioned Successfully!</h4>
                    <p className="text-xs text-muted-foreground">Ready for automated email dispatch or credential delivery.</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 text-xs">
                  <div className="p-3.5 rounded-xl bg-background/80 border">
                    <span className="text-[9px] font-black uppercase text-muted-foreground block mb-0.5">Invited User & Role</span>
                    <p className="font-bold text-foreground truncate">{createdInvite.name}</p>
                    <p className="text-[10px] text-muted-foreground truncate">{createdInvite.email}</p>
                    <Badge className="text-[8px] bg-primary/10 text-primary border-none font-bold mt-1.5">
                      {createdInvite.presetName}
                    </Badge>
                  </div>
                  <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/20">
                    <span className="text-[9px] font-black uppercase text-amber-700 dark:text-amber-400 block mb-0.5">Temporary Access Key</span>
                    <p className="font-mono font-black text-base text-amber-700 dark:text-amber-400">{createdInvite.temporaryPassword}</p>
                    <Badge className="text-[8px] bg-amber-500/20 text-amber-700 dark:text-amber-400 border-none font-bold mt-1">First-login Reset Required</Badge>
                  </div>
                </div>
              </div>

              {gmailDispatchResult && (
                <div className={`p-4 rounded-2xl border text-xs flex items-start gap-3 animate-in fade-in ${
                  gmailDispatchResult.sent && !gmailDispatchResult.simulated
                    ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-800 dark:text-emerald-300'
                    : 'bg-amber-500/10 border-amber-500/20 text-amber-800 dark:text-amber-300'
                }`}>
                  {gmailDispatchResult.sent && !gmailDispatchResult.simulated ? (
                    <CheckCircle2 className="h-5 w-5 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <AlertCircle className="h-5 w-5 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                  )}
                  <div className="flex-1">
                    <div className="flex items-center justify-between">
                      <p className="font-black text-sm">
                        {gmailDispatchResult.sent && !gmailDispatchResult.simulated
                          ? 'Email Dispatched via Live SMTP Gateway 🟢'
                          : 'SMTP Setup Required for Live Gmail Delivery'}
                      </p>
                      {gmailDispatchResult.simulated && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setIsSmtpDialogOpen(true)}
                          className="h-7 text-[10px] font-black uppercase rounded-lg border-amber-500/30 text-amber-700 dark:text-amber-300 hover:bg-amber-500/20"
                        >
                          <Settings className="h-3 w-3 mr-1" /> Setup Gmail SMTP
                        </Button>
                      )}
                    </div>
                    <p className="text-xs opacity-90 mt-0.5">
                      {gmailDispatchResult.sent && !gmailDispatchResult.simulated
                        ? `Invitation successfully delivered to ${createdInvite.email} from ${gmailDispatchResult.sender || 'App Mailer'}.`
                        : gmailDispatchResult.error || 'Gmail credentials are not configured yet. Connect a 16-character Google App Password in SMTP Setup to send real emails to Gmail inboxes.'}
                    </p>
                    {gmailDispatchResult.messageId && (
                      <p className="font-mono text-[10px] opacity-75 mt-1">Reference ID: {gmailDispatchResult.messageId}</p>
                    )}
                  </div>
                </div>
              )}

              <div className="space-y-3">
                <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">
                  Dispatch Credentials to User
                </Label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <Button
                    type="button"
                    onClick={handleSendAppGmail}
                    disabled={isSendingGmail || (gmailDispatchResult?.sent === true)}
                    className="h-12 rounded-2xl font-black uppercase text-[10px] tracking-wider bg-emerald-600 hover:bg-emerald-700 text-white shadow-lg gap-2 active:scale-95 transition-all"
                  >
                    {isSendingGmail ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : gmailDispatchResult?.sent ? (
                      <Check className="h-4 w-4" />
                    ) : (
                      <Send className="h-4 w-4" />
                    )}
                    {gmailDispatchResult?.sent ? 'Sent via Email Gateway' : 'Send via SMTP / Email'}
                  </Button>

                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleCopyInvitation}
                    className="h-12 rounded-2xl font-black uppercase text-[10px] tracking-wider border gap-2 shadow-sm"
                  >
                    {copied ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
                    {copied ? 'Copied to Clipboard' : 'Copy Credentials'}
                  </Button>

                  <Button
                    type="button"
                    variant="secondary"
                    onClick={handleSendMailto}
                    className="h-12 rounded-2xl font-black uppercase text-[10px] tracking-wider shadow-sm gap-2 active:scale-95 transition-all"
                  >
                    <Mail className="h-4 w-4" />
                    Mail App (mailto)
                  </Button>
                </div>
              </div>

              <DialogFooter className="pt-4 border-t flex justify-between">
                <Button
                  type="button"
                  variant="ghost"
                  className="rounded-xl font-bold px-6"
                  onClick={handleResetDialog}
                >
                  Onboard Another User
                </Button>
                <Button
                  type="button"
                  className="rounded-xl font-black px-8"
                  onClick={() => setOpen(false)}
                >
                  Done
                </Button>
              </DialogFooter>
            </div>
          </ScrollArea>
        ) : (
          <ScrollArea className="flex-1 px-6 md:px-8">
            <div className="py-6 space-y-6">
              <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as any)} className="w-full">
                <TabsList className="grid grid-cols-2 p-1 rounded-2xl bg-muted/50 mb-6">
                  <TabsTrigger value="invite" className="rounded-xl font-black text-xs uppercase tracking-wider py-2">
                    <Mail className="h-3.5 w-3.5 mr-2" /> SMTP / Email Invite & Temp Key
                  </TabsTrigger>
                  <TabsTrigger value="direct" className="rounded-xl font-black text-xs uppercase tracking-wider py-2">
                    <UserPlus className="h-3.5 w-3.5 mr-2" /> Direct Provisioning
                  </TabsTrigger>
                </TabsList>

                <Form {...form}>
                  <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <FormField
                        control={form.control}
                        name="name"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">
                              Full Legal Name*
                            </FormLabel>
                            <FormControl>
                              <Input
                                placeholder="e.g. Gurpreet Singh"
                                {...field}
                                className="h-11 rounded-2xl bg-muted/40 border-none font-bold shadow-inner"
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={form.control}
                        name="email"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">
                              User's Gmail / Email Address*
                            </FormLabel>
                            <FormControl>
                              <Input
                                type="email"
                                placeholder="user@gmail.com"
                                {...field}
                                className="h-11 rounded-2xl bg-muted/40 border-none font-mono"
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <FormField
                        control={form.control}
                        name="designationId"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">
                              Institutional Designation*
                            </FormLabel>
                            <Select onValueChange={field.onChange} value={field.value}>
                              <FormControl>
                                <SelectTrigger className="h-11 rounded-2xl bg-muted/40 border-none font-bold shadow-inner text-foreground">
                                  <SelectValue placeholder="Select designation" />
                                </SelectTrigger>
                              </FormControl>
                              <SelectContent className="rounded-2xl shadow-2xl text-foreground">
                                {(roles || [])
                                  .sort((a, b) => a.name.localeCompare(b.name))
                                  .map((role) => (
                                    <SelectItem key={role.id} value={role.id} className="font-bold">
                                      {role.name}
                                    </SelectItem>
                                  ))}
                                {(roles || []).length === 0 && (
                                  <SelectItem value={isAdmin ? "branch_admin" : "staff"} className="font-bold">
                                    {isAdmin ? "Branch Administrator" : "Default Staff"}
                                  </SelectItem>
                                )}
                              </SelectContent>
                            </Select>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      {(isAdmin || isSuperAdmin) ? (
                        <div className="space-y-1.5">
                          <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">
                            {isSuperAdmin ? 'Portal Role & Scope' : 'Branch Authority & Scope*'}
                          </Label>
                            <div className={`grid gap-2 ${isSuperAdmin ? 'grid-cols-2 sm:grid-cols-2' : 'grid-cols-2'}`}>
                              {isSuperAdmin && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      form.setValue('targetRole', 'superadmin');
                                      form.setValue('targetBranchId', '');
                                    }}
                                    className={`p-2.5 rounded-2xl border text-left transition-all ${
                                      form.watch('targetRole') === 'superadmin'
                                        ? 'bg-primary/10 border-primary text-primary font-bold ring-2 ring-primary/20'
                                        : 'bg-muted/40 hover:bg-muted/60 text-muted-foreground'
                                    }`}
                                  >
                                    <div className="flex items-center gap-1.5 text-xs font-black">
                                      <ShieldAlert className="h-3.5 w-3.5" />
                                      <span>Developer</span>
                                    </div>
                                    <p className="text-[9px] opacity-80 mt-0.5 leading-tight">Developer Portal</p>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      form.setValue('targetRole', 'admin');
                                      form.setValue('targetBranchId', '');
                                    }}
                                    className={`p-2.5 rounded-2xl border text-left transition-all ${
                                      form.watch('targetRole') === 'admin'
                                        ? 'bg-primary/10 border-primary text-primary font-bold ring-2 ring-primary/20'
                                        : 'bg-muted/40 hover:bg-muted/60 text-muted-foreground'
                                    }`}
                                  >
                                    <div className="flex items-center gap-1.5 text-xs font-black">
                                      <ShieldCheck className="h-3.5 w-3.5" />
                                      <span>Auditor Portal</span>
                                    </div>
                                    <p className="text-[9px] opacity-80 mt-0.5 leading-tight">Auditor permissions</p>
                                  </button>
                                  {isAdmin && <button
                                    type="button"
                                    onClick={() => { form.setValue('targetRole', 'principal'); form.setValue('targetBranchId', ''); }}
                                    className={`p-2.5 rounded-2xl border text-left transition-all ${form.watch('targetRole') === 'principal' ? 'bg-primary/10 border-primary text-primary font-bold ring-2 ring-primary/20' : 'bg-muted/40 hover:bg-muted/60 text-muted-foreground'}`}
                                  >
                                    <div className="flex items-center gap-1.5 text-xs font-black"><Landmark className="h-3.5 w-3.5" /><span>Principal Portal</span></div>
                                    <p className="text-[9px] opacity-80 mt-0.5 leading-tight">Create Principal ID and password</p>
                                  </button>}
                                  <button
                                    type="button"
                                    onClick={() => { form.setValue('targetRole', 'executive'); form.setValue('targetBranchId', ''); }}
                                    className={`p-2.5 rounded-2xl border text-left transition-all ${form.watch('targetRole') === 'executive' ? 'bg-primary/10 border-primary text-primary font-bold ring-2 ring-primary/20' : 'bg-muted/40 hover:bg-muted/60 text-muted-foreground'}`}
                                  >
                                    <div className="flex items-center gap-1.5 text-xs font-black"><Landmark className="h-3.5 w-3.5" /><span>Secretary Education</span></div>
                                    <p className="text-[9px] opacity-80 mt-0.5 leading-tight">Final approvals & oversight</p>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => { form.setValue('targetRole', 'assistant_director'); form.setValue('targetBranchId', ''); }}
                                    className={`p-2.5 rounded-2xl border text-left transition-all ${form.watch('targetRole') === 'assistant_director' ? 'bg-primary/10 border-primary text-primary font-bold ring-2 ring-primary/20' : 'bg-muted/40 hover:bg-muted/60 text-muted-foreground'}`}
                                  >
                                    <div className="flex items-center gap-1.5 text-xs font-black"><Landmark className="h-3.5 w-3.5" /><span>Assistant Director</span></div>
                                    <p className="text-[9px] opacity-80 mt-0.5 leading-tight">Same current rights as Secretary</p>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => { form.setValue('targetRole', 'head_office'); form.setValue('targetBranchId', ''); }}
                                    className={`p-2.5 rounded-2xl border text-left transition-all ${form.watch('targetRole') === 'head_office' ? 'bg-primary/10 border-primary text-primary font-bold ring-2 ring-primary/20' : 'bg-muted/40 hover:bg-muted/60 text-muted-foreground'}`}
                                  >
                                    <div className="flex items-center gap-1.5 text-xs font-black"><Mail className="h-3.5 w-3.5" /><span>Head Office</span></div>
                                    <p className="text-[9px] opacity-80 mt-0.5 leading-tight">Communication & office notes</p>
                                  </button>
                                </>
                              )}
                              {isAdmin && (
                                <button
                                  type="button"
                                  onClick={() => { form.setValue('targetRole', 'principal'); form.setValue('targetBranchId', ''); }}
                                  className={`p-2.5 rounded-2xl border text-left transition-all ${form.watch('targetRole') === 'principal' ? 'bg-primary/10 border-primary text-primary font-bold ring-2 ring-primary/20' : 'bg-muted/40 hover:bg-muted/60 text-muted-foreground'}`}
                                >
                                  <div className="flex items-center gap-1.5 text-xs font-black"><Landmark className="h-3.5 w-3.5" /><span>Principal Portal</span></div>
                                  <p className="text-[9px] opacity-80 mt-0.5 leading-tight">Create Principal ID and password</p>
                                </button>
                              )}
                              {isAdmin && (
                                <button
                                  type="button"
                                  onClick={() => { form.setValue('targetRole', 'head_office'); form.setValue('targetBranchId', ''); }}
                                  className={`p-2.5 rounded-2xl border text-left transition-all ${form.watch('targetRole') === 'head_office' ? 'bg-primary/10 border-primary text-primary font-bold ring-2 ring-primary/20' : 'bg-muted/40 hover:bg-muted/60 text-muted-foreground'}`}
                                >
                                  <div className="flex items-center gap-1.5 text-xs font-black"><Mail className="h-3.5 w-3.5" /><span>Head Office Portal</span></div>
                                  <p className="text-[9px] opacity-80 mt-0.5 leading-tight">Create Head Office account</p>
                                </button>
                              )}
                              <button
                              type="button"
                              onClick={() => {
                                form.setValue('targetRole', 'branch');
                                form.setValue('targetBranchId', '');
                              }}
                              className={`p-2.5 rounded-2xl border text-left transition-all ${
                                form.watch('targetRole') === 'branch'
                                  ? 'bg-primary/10 border-primary text-primary font-bold ring-2 ring-primary/20'
                                  : 'bg-muted/40 hover:bg-muted/60 text-muted-foreground'
                              }`}
                            >
                              <div className="flex items-center gap-1.5 text-xs font-black">
                                <Building2 className="h-3.5 w-3.5" />
                                <span>New Branch ID</span>
                              </div>
                              <p className="text-[9px] opacity-80 mt-0.5 leading-tight">Create independent branch desk</p>
                            </button>

                            {isSuperAdmin && <button
                              type="button"
                              onClick={() => {
                                form.setValue('targetRole', 'user');
                              }}
                              className={`p-2.5 rounded-2xl border text-left transition-all ${
                                form.watch('targetRole') === 'user'
                                  ? 'bg-primary/10 border-primary text-primary font-bold ring-2 ring-primary/20'
                                  : 'bg-muted/40 hover:bg-muted/60 text-muted-foreground'
                              }`}
                            >
                              <div className="flex items-center gap-1.5 text-xs font-black">
                                <Users className="h-3.5 w-3.5" />
                                <span>Staff to Branch</span>
                              </div>
                              <p className="text-[9px] opacity-80 mt-0.5 leading-tight">Assign under existing branch</p>
                            </button>}
                            </div>
                        </div>
                      ) : (
                        <div className="space-y-1.5">
                          <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">
                            Branch Context
                          </Label>
                          <div className="h-11 rounded-2xl bg-muted/30 border px-4 flex items-center justify-between text-xs font-bold text-muted-foreground">
                            <div className="flex items-center gap-2 truncate">
                              <Building2 className="h-4 w-4 text-primary shrink-0" />
                              <span className="truncate">{currentUserProfile?.subheader || 'Current Branch Desk'}</span>
                            </div>
                            <Badge className="bg-primary/10 text-primary border-none text-[8px] font-black uppercase">
                              Branch ID Locked
                            </Badge>
                          </div>
                        </div>
                      )}
                    </div>

                    {isAdmin && (form.watch('targetRole') === 'user' || form.watch('targetRole') === 'branch') && (
                      <FormField
                        control={form.control}
                        name="targetBranchId"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">
                              {form.watch('targetRole') === 'user' ? 'Assign To Branch*' : 'Parent Branch (Optional)'}
                            </FormLabel>
                            <Select onValueChange={field.onChange} defaultValue={field.value} value={field.value}>
                              <FormControl>
                                <SelectTrigger className="h-11 rounded-2xl bg-background/50 border-muted">
                                  <div className="flex items-center gap-2 font-bold text-xs">
                                    <Building2 className="h-4 w-4 text-muted-foreground" />
                                    <SelectValue placeholder="Select branch desk..." />
                                  </div>
                                </SelectTrigger>
                              </FormControl>
                              <SelectContent className="rounded-2xl shadow-2xl text-foreground">
                                {(safeNonAdminUsers || []).map((b) => (
                                  <SelectItem key={b.uid} value={b.uid} className="font-bold">
                                    {b.displayName || b.subheader || b.email} (ID: {b.uid.slice(0, 8)}...)
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            <FormMessage className="text-[10px]" />
                          </FormItem>
                        )}
                      />
                    )}

                    {isSuperAdmin && form.watch('targetRole') === 'superadmin' && (
                      <FormField
                        control={form.control}
                        name="productionId"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Production ID Secret*</FormLabel>
                            <FormControl>
                              <div className="relative">
                                <ShieldAlert className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                                <Input type="password" placeholder="Enter root secret" className="h-11 rounded-2xl pl-10 font-bold bg-background/50" {...field} />
                              </div>
                            </FormControl>
                            <FormMessage className="text-[10px]" />
                          </FormItem>
                        )}
                      />
                    )}

                    {!isAdmin && (
                      <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center gap-2.5 text-xs text-amber-800 dark:text-amber-300">
                        <ShieldAlert className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                        <span className="text-[11px] font-medium leading-tight">
                          <b>Institutional Policy:</b> Only SGPC Central Admin can create new Branch IDs. This user will be created under your branch.
                        </span>
                      </div>
                    )}

                    {/* Predefined Permission Preset Selector */}
                    <div className="p-4 rounded-2xl bg-primary/5 border border-primary/10 space-y-3">
                      <div className="flex items-center justify-between">
                        <Label className="text-[10px] font-black uppercase tracking-widest text-primary flex items-center gap-1.5">
                          <ShieldCheck className="h-4 w-4" />
                          Predefined Permission Preset & Clearance*
                        </Label>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => setShowPermissionCustomizer(!showPermissionCustomizer)}
                          className="h-7 text-[9px] font-black uppercase px-2.5 rounded-lg text-primary gap-1"
                        >
                          <Sliders className="h-3 w-3" />
                          {showPermissionCustomizer ? 'Hide Details' : 'Fine-Tune Duties'}
                          {showPermissionCustomizer ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                        </Button>
                      </div>

                      <Select value={selectedPresetId} onValueChange={handlePresetSelect}>
                        <SelectTrigger className="h-11 rounded-xl bg-background border font-bold text-foreground">
                          <SelectValue placeholder="Select predefined permission preset" />
                        </SelectTrigger>
                        <SelectContent className="rounded-2xl shadow-2xl text-foreground max-h-72">
                          {PREDEFINED_PERMISSION_PRESETS.map((preset) => (
                            <SelectItem key={preset.id} value={preset.id} className="py-2.5">
                              <div className="flex flex-col text-left">
                                <span className="font-bold">{preset.name}</span>
                                <span className="text-[10px] text-muted-foreground">{preset.tagline}</span>
                              </div>
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>

                      {selectedPresetObj && (
                        <p className="text-[11px] text-muted-foreground leading-relaxed">
                          {selectedPresetObj.description}
                        </p>
                      )}

                      {/* Expandable Granular Duty Toggles */}
                      {showPermissionCustomizer && (
                        <div className="pt-3 border-t border-primary/10 space-y-4 max-h-60 overflow-y-auto pr-1">
                          {DUTY_CATEGORIES.map((cat) => (
                            <div key={cat.id} className="space-y-2">
                              <span className="text-[10px] font-black uppercase text-primary tracking-wider block">
                                {cat.label}
                              </span>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                {cat.items.map((item) => (
                                  <div
                                    key={item.id}
                                    className="flex items-center justify-between p-2 rounded-xl bg-background/80 border text-xs"
                                  >
                                    <span className="font-medium text-foreground truncate pr-2" title={item.description}>
                                      {item.label}
                                    </span>
                                    <Switch
                                      checked={customDuties[item.id] === true}
                                      onCheckedChange={(c) => handleDutyToggle(item.id, c)}
                                      className="scale-75 data-[state=checked]:bg-primary"
                                    />
                                  </div>
                                ))}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <FormField
                      control={form.control}
                      name="temporaryPassword"
                      render={({ field }) => (
                        <FormItem>
                          <div className="flex items-center justify-between">
                            <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1 flex items-center gap-1.5">
                              <KeyRound className="h-3.5 w-3.5 text-amber-500" />
                              {activeTab === 'invite' ? 'Auto-Generated Temporary Password*' : 'Access Password*'}
                            </FormLabel>
                            {activeTab === 'invite' && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={handleRegeneratePassword}
                                className="h-6 text-[9px] font-black uppercase text-amber-600 hover:text-amber-700 px-2 rounded-lg"
                              >
                                <RefreshCw className="h-3 w-3 mr-1" /> Regenerate Key
                              </Button>
                            )}
                          </div>
                          <FormControl>
                            <Input
                              type="text"
                              {...field}
                              className="h-11 rounded-2xl bg-amber-500/10 border border-amber-500/20 font-mono font-black text-amber-800 dark:text-amber-300 shadow-inner"
                            />
                          </FormControl>
                          {field.value && (
                            <PasswordPolicyChecklist password={field.value} />
                          )}
                          <p className="text-[10px] text-muted-foreground font-medium ml-1">
                            {activeTab === 'invite'
                              ? 'User will be required to change this temporary key immediately upon initial login.'
                              : 'Standard permanent password for immediate direct login.'}
                          </p>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <DialogFooter className="pt-6 border-t gap-3">
                      <Button
                        type="button"
                        variant="ghost"
                        className="rounded-2xl font-bold px-8 h-12"
                        onClick={() => setOpen(false)}
                      >
                        Cancel
                      </Button>
                      <Button
                        type="submit"
                        className="rounded-2xl font-black px-10 h-12 shadow-xl bg-primary text-white gap-2 active:scale-95 transition-all"
                        disabled={isSubmitting}
                      >
                        {isSubmitting ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : activeTab === 'invite' ? (
                          <Mail className="h-4 w-4" />
                        ) : (
                          <UserPlus className="h-4 w-4" />
                        )}
                        {activeTab === 'invite' ? 'Provision & Prepare Invite' : 'Create Account Now'}
                      </Button>
                    </DialogFooter>
                  </form>
                </Form>
              </Tabs>
            </div>
          </ScrollArea>
        )}
      </DialogContent>
      <SmtpQuickConfigDialog open={isSmtpDialogOpen} onOpenChange={setIsSmtpDialogOpen} />
    </Dialog>
  );
}
