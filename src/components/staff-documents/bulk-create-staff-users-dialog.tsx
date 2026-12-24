'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Checkbox } from '@/components/ui/checkbox';
import { Textarea } from '@/components/ui/textarea';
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useToast } from '@/hooks/use-toast';
import {
  Users,
  UserPlus,
  KeyRound,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Download,
  Search,
  Filter,
  Copy,
  Check,
  Sparkles,
  Loader2,
  ArrowRight,
  ExternalLink,
  Lock,
  Mail,
  Upload,
  FileSpreadsheet,
  FileText,
  Building2,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { initializeApp, deleteApp } from 'firebase/app';
import { getAuth, createUserWithEmailAndPassword } from 'firebase/auth';
import { firebaseConfig } from '@/firebase/config';
import { PREDEFINED_PERMISSION_PRESETS, getPresetById } from '@/lib/permission-presets';
import type { Employee, UserProfile } from '@/lib/types';
import { sendEmailInvitationAction } from '@/app/actions';
import { provisionUserAccount } from '@/lib/user-provisioning';
import * as XLSX from 'xlsx';
import { useRouter } from 'next/navigation';
import { cn } from '@/lib/utils';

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

export interface UserImportRow {
  id: string;
  name: string;
  email: string;
  role: 'admin' | 'branch' | 'user';
  designation: string;
  presetId: string;
  selected: boolean;
  source: 'dossier' | 'csv' | 'manual';
  existingUserId?: string;
  hasExistingUser: boolean;
}

interface CreationResult {
  name: string;
  email: string;
  designation: string;
  role: string;
  tempPassword: string;
  status: 'Created' | 'Linked Existing' | 'Failed';
  emailDispatched: boolean;
  message?: string;
}

export function BulkCreateStaffUsersDialog({ trigger }: { trigger?: React.ReactNode }) {
  const {
    employees = [],
    allUsers = [],
    currentUser,
    currentUserProfile,
    currentBranchId: branchRootId,
    updateUserProfile,
  } = useData();
  const { toast } = useToast();
  const router = useRouter();

  const [open, setOpen] = React.useState(false);
  const [inputMode, setInputMode] = React.useState<'dossier' | 'csv' | 'manual'>('dossier');
  const [searchQuery, setSearchQuery] = React.useState('');
  const [filterType, setFilterType] = React.useState<'all' | 'unprovisioned' | 'provisioned'>('unprovisioned');

  // Batch Options
  const [emailDomain, setEmailDomain] = React.useState('sgpcledger.org');
  const [passwordStrategy, setPasswordStrategy] = React.useState<'unique' | 'same'>('unique');
  const [commonTempPassword, setCommonTempPassword] = React.useState('Sgpc@2026#Staff');
  const [defaultPresetId, setDefaultPresetId] = React.useState('general_staff');
  const [defaultRole, setDefaultRole] = React.useState<'user' | 'branch' | 'admin'>('user');
  const [forcePasswordReset, setForcePasswordReset] = React.useState(true);
  const [autoDispatchGmail, setAutoDispatchGmail] = React.useState(true);

  // Manual Paste Input
  const [manualText, setManualText] = React.useState('');

  // Rows state
  const [rows, setRows] = React.useState<UserImportRow[]>([]);
  const [copiedKey, setCopiedKey] = React.useState<string | null>(null);

  // Execution & Results state
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [currentProgress, setCurrentProgress] = React.useState({ current: 0, total: 0, name: '', emailStatus: '' });
  const [results, setResults] = React.useState<CreationResult[]>([]);
  const [viewStep, setViewStep] = React.useState<'configure' | 'results'>('configure');

  // Initialize dossier rows when dialog opens
  const syncDossierRows = React.useCallback(() => {
    const initialRows: UserImportRow[] = employees.map((emp) => {
      const existingUser = allUsers.find(
        (u) =>
          u.employeeId === emp.id ||
          (u.email && (u.email.toLowerCase() === emp.personalEmail?.toLowerCase() || u.email.toLowerCase() === emp.officialEmail?.toLowerCase())) ||
          (u.displayName && u.displayName.toLowerCase().trim() === emp.name.toLowerCase().trim())
      );

      let emailCandidate = emp.officialEmail || emp.personalEmail || '';
      if (!emailCandidate) {
        const cleanName = cleanStringForEmail(emp.name) || 'staff';
        emailCandidate = `${cleanName}@${emailDomain}`;
      }

      return {
        id: emp.id,
        name: emp.name,
        email: emailCandidate,
        role: defaultRole,
        designation: emp.designation || 'Staff Member',
        presetId: defaultPresetId,
        hasExistingUser: Boolean(existingUser),
        existingUserId: existingUser?.uid,
        selected: !existingUser,
        source: 'dossier',
      };
    });

    setRows(initialRows);
  }, [employees, allUsers, emailDomain, defaultRole, defaultPresetId]);

  React.useEffect(() => {
    if (open && inputMode === 'dossier') {
      syncDossierRows();
    }
  }, [open, inputMode, syncDossierRows]);

  // Handle CSV / Excel File Upload
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const data = evt.target?.result;
        const workbook = XLSX.read(data, { type: 'binary' });
        const firstSheet = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[firstSheet];
        const json: any[] = XLSX.utils.sheet_to_json(worksheet);

        if (!json || json.length === 0) {
          toast({ variant: 'destructive', title: 'Empty File', description: 'No records found in the uploaded file.' });
          return;
        }

        const parsedRows: UserImportRow[] = json.map((row, idx) => {
          const name = row['Name'] || row['name'] || row['Staff Name'] || row['Full Name'] || `User ${idx + 1}`;
          let email = row['Email'] || row['email'] || row['Gmail'] || row['Login Email'] || '';
          if (!email) {
            email = `${cleanStringForEmail(name)}@${emailDomain}`;
          }

          const rawRole = (row['Role'] || row['role'] || 'user').toLowerCase();
          const role: 'admin' | 'branch' | 'user' = rawRole === 'admin' ? 'admin' : rawRole === 'branch' ? 'branch' : 'user';
          const designation = row['Designation'] || row['designation'] || row['Title'] || (role === 'branch' ? 'Branch Manager' : 'Staff');
          const presetId = row['Preset'] || row['preset'] || defaultPresetId;

          const existingUser = allUsers.find((u) => u.email?.toLowerCase() === email.toLowerCase());

          return {
            id: `csv-${Date.now()}-${idx}`,
            name,
            email,
            role,
            designation,
            presetId,
            selected: !existingUser,
            hasExistingUser: Boolean(existingUser),
            existingUserId: existingUser?.uid,
            source: 'csv',
          };
        });

        setRows(parsedRows);
        toast({
          title: 'File Parsed Successfully! 🟢',
          description: `Loaded ${parsedRows.length} user records from ${file.name}.`,
        });
      } catch (err: unknown) {
        toast({
          variant: 'destructive',
          title: 'Parsing Error',
          description: (err instanceof Error ? err.message : String(err)) || 'Could not parse Excel/CSV spreadsheet.',
        });
      }
    };
    reader.readAsBinaryString(file);
    e.target.value = '';
  };

  // Handle Manual Text Parse
  const handleParseManualText = () => {
    const lines = manualText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    if (lines.length === 0) {
      toast({ variant: 'destructive', title: 'No text entered', description: 'Please paste user lines into the box.' });
      return;
    }

    const parsed: UserImportRow[] = lines.map((line, idx) => {
      const parts = line.split(/[,;\t|]/).map((p) => p.trim());
      const name = parts[0] || `User ${idx + 1}`;
      const email = parts[1] || `${cleanStringForEmail(name)}@${emailDomain}`;
      const rawRole = (parts[2] || defaultRole).toLowerCase();
      const role: 'admin' | 'branch' | 'user' = rawRole === 'admin' ? 'admin' : rawRole === 'branch' ? 'branch' : 'user';
      const designation = parts[3] || (role === 'branch' ? 'Branch Manager' : 'Staff');

      const existingUser = allUsers.find((u) => u.email?.toLowerCase() === email.toLowerCase());

      return {
        id: `manual-${Date.now()}-${idx}`,
        name,
        email,
        role,
        designation,
        presetId: defaultPresetId,
        selected: !existingUser,
        hasExistingUser: Boolean(existingUser),
        existingUserId: existingUser?.uid,
        source: 'manual',
      };
    });

    setRows(parsed);
    toast({
      title: 'Parsed Multi-Line Entries',
      description: `Loaded ${parsed.length} users. Configure permissions and execute below.`,
    });
  };

  // Download Sample CSV Template
  const handleDownloadSampleTemplate = () => {
    const sampleData = [
      {
        'Name': 'Harpreet Singh',
        'Email': 'harpreet.singh@gmail.com',
        'Role': 'user',
        'Designation': 'Payroll & HR Officer',
        'Preset': 'payroll_hr',
      },
      {
        'Name': 'Gurpreet Kaur',
        'Email': 'gurpreet.kaur@gmail.com',
        'Role': 'user',
        'Designation': 'Cashier & Counter Clerk',
        'Preset': 'cashier_counter',
      },
      {
        'Name': 'Jaswant Singh',
        'Email': 'jaswant.singh@gmail.com',
        'Role': 'admin',
        'Designation': 'Head Office Auditor',
        'Preset': 'auditor_finance',
      },
    ];

    const ws = XLSX.utils.json_to_sheet(sampleData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Sample_Users');
    XLSX.writeFile(wb, 'SGPC_Bulk_User_Import_Sample.csv');
  };

  // Row updates
  const handleToggleRow = (id: string, checked: boolean) => {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, selected: checked } : r)));
  };

  const handleSelectAll = (checked: boolean) => {
    setRows((prev) => prev.map((r) => ({ ...r, selected: checked })));
  };

  const handleRowEmailChange = (id: string, newEmail: string) => {
    setRows((prev) =>
      prev.map((r) => {
        if (r.id === id) {
          const exists = allUsers.find((u) => u.email?.toLowerCase() === newEmail.trim().toLowerCase());
          return {
            ...r,
            email: newEmail,
            hasExistingUser: Boolean(exists),
            existingUserId: exists?.uid,
          };
        }
        return r;
      })
    );
  };

  const handleRowRoleChange = (id: string, newRole: 'admin' | 'branch' | 'user') => {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, role: newRole } : r)));
  };

  const handleRowPresetChange = (id: string, newPreset: string) => {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, presetId: newPreset } : r)));
  };

  // Execute Bulk Provisioning
  const handleExecuteBulkProvisioning = async () => {
    const selectedRows = rows.filter((r) => r.selected);
    if (selectedRows.length === 0) {
      toast({
        variant: 'destructive',
        title: 'No Users Selected',
        description: 'Please check at least one user to provision.',
      });
      return;
    }

    setIsSubmitting(true);
    const creationResults: CreationResult[] = [];
    const portalUrl = typeof window !== 'undefined' ? `${window.location.origin}/login` : 'https://www.sgpcledger.org/login';
    const branchLabel = currentUserProfile?.subheader || currentUserProfile?.displayName || 'SGPC Ledger Institutional Branch';

    for (let i = 0; i < selectedRows.length; i++) {
      const row = selectedRows[i];
      const targetEmail = row.email.trim();
      const tempPassword = passwordStrategy === 'unique' ? generateSecureTempPassword() : commonTempPassword;
      const presetObj = getPresetById(row.presetId) || getPresetById(defaultPresetId);

      setCurrentProgress({
        current: i + 1,
        total: selectedRows.length,
        name: row.name,
        emailStatus: autoDispatchGmail ? 'Dispatching Gmail invitation...' : 'Provisioning backend...',
      });

      try {
        const result = await provisionUserAccount({
          name: row.name,
          email: targetEmail,
          temporaryPassword: tempPassword,
          role: row.role,
          designation: row.designation || 'Staff',
          branchId: branchRootId || currentUserProfile?.branchId || 'main_branch',
          branchCode: currentUserProfile?.branchCode,
          assignedPresetId: row.presetId,
          assignedDuties: presetObj?.duties || {},
          isInviteMode: forcePasswordReset,
          inviterId: currentUser?.uid,
          inviterName: currentUserProfile?.displayName || 'Administration',
          portalUrl,
          autoDispatchGmail: autoDispatchGmail,
          allUsers: allUsers,
        });

        if (!result.success) {
          throw new Error(result.error || 'Creation failed on server backend');
        }

        const emailSent = Boolean(result.emailDispatch?.sent);
        const status = result.isExistingUser ? 'Linked Existing' : 'Created';

        creationResults.push({
          name: row.name,
          email: targetEmail,
          designation: row.designation,
          role: row.role,
          tempPassword: tempPassword,
          status,
          emailDispatched: emailSent,
        });
      } catch (err: unknown) {
        creationResults.push({
          name: row.name,
          email: targetEmail,
          designation: row.designation,
          role: row.role,
          tempPassword: tempPassword,
          status: 'Failed',
          emailDispatched: false,
          message: (err instanceof Error ? err.message : String(err)) || 'Creation error',
        });
      }
    }

    setIsSubmitting(false);
    setResults(creationResults);
    setViewStep('results');

    const createdCount = creationResults.filter((r) => r.status === 'Created').length;
    toast({
      title: 'Bulk Provisioning Completed! 🟢',
      description: `Provisioned ${createdCount} user accounts. Permanent password reset enforced on first login.`,
    });
  };

  // Download Credentials Spreadsheet
  const handleDownloadExcel = () => {
    if (results.length === 0) return;

    const exportData = results.map((r, idx) => ({
      'Sr No': idx + 1,
      'Staff Name': r.name,
      'Operational Role': r.role.toUpperCase(),
      'Designation': r.designation,
      'Login Email': r.email,
      'Temporary Password': r.tempPassword,
      'Status': r.status,
      'Gmail Invitation Dispatched': r.emailDispatched ? 'YES (Delivered to Inbox)' : 'NO / Offline',
      'Must Reset Password': forcePasswordReset ? 'YES (On First Sign-In)' : 'NO',
      'Portal URL': typeof window !== 'undefined' ? `${window.location.origin}/login` : 'https://www.sgpcledger.org/login',
      'Notes': r.message || 'Account active. Use temporary password on portal to configure permanent password.',
    }));

    const ws = XLSX.utils.json_to_sheet(exportData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Staff_Credentials');

    const colWidths = [
      { wch: 6 },
      { wch: 25 },
      { wch: 18 },
      { wch: 22 },
      { wch: 30 },
      { wch: 22 },
      { wch: 15 },
      { wch: 28 },
      { wch: 25 },
      { wch: 35 },
      { wch: 40 },
    ];
    ws['!cols'] = colWidths;

    XLSX.writeFile(wb, `SGPC_User_Credentials_Matrix_${new Date().toISOString().slice(0, 10)}.xlsx`);
    toast({
      title: 'Credentials Downloaded',
      description: 'Saved login credentials sheet.',
    });
  };

  const handleCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(id);
    setTimeout(() => setCopiedKey(null), 2000);
    toast({ title: 'Copied', description: 'Temporary password copied to clipboard.' });
  };

  const filteredRows = rows.filter((r) => {
    if (filterType === 'unprovisioned' && r.hasExistingUser) return false;
    if (filterType === 'provisioned' && !r.hasExistingUser) return false;
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      return r.name.toLowerCase().includes(q) || r.email.toLowerCase().includes(q) || r.designation.toLowerCase().includes(q);
    }
    return true;
  });

  const selectedCount = rows.filter((r) => r.selected).length;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger ? (
          trigger
        ) : (
          <Button className="h-10 rounded-2xl font-black bg-primary hover:bg-primary/90 text-white shadow-md gap-2 text-xs uppercase tracking-wider active:scale-95 transition-all">
            <UserPlus className="h-4 w-4" />
            Bulk User Creation & Permissions
          </Button>
        )}
      </DialogTrigger>

      <DialogContent className="max-w-5xl max-h-[92vh] flex flex-col p-6 overflow-hidden rounded-[2.5rem] bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border-none shadow-2xl">
        <DialogHeader className="border-b pb-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="h-11 w-11 rounded-2xl bg-amber-500/15 border border-amber-500/25 flex items-center justify-center text-amber-600 dark:text-amber-400 shadow-sm">
                <Users className="h-6 w-6" />
              </div>
              <div>
                <DialogTitle className="text-xl font-black tracking-tight uppercase">
                  Bulk User Creation & Permission Provisioning
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground mt-0.5">
                  Batch provision real Gmail accounts with secure temporary passwords, automatic email invitations, and forced reset.
                </DialogDescription>
              </div>
            </div>
            {viewStep === 'results' && (
              <Badge className="bg-emerald-600 text-white font-bold text-xs gap-1 py-1 px-3 rounded-full">
                <CheckCircle2 className="h-3.5 w-3.5" /> Provisioning Complete
              </Badge>
            )}
          </div>
        </DialogHeader>

        {viewStep === 'configure' ? (
          <div className="flex-1 overflow-y-auto space-y-5 py-2 pr-1 custom-scrollbar">
            {/* Input Source Selector */}
            <div className="flex items-center justify-between bg-muted/40 p-2 rounded-2xl border">
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant={inputMode === 'dossier' ? 'default' : 'ghost'}
                  onClick={() => setInputMode('dossier')}
                  className="rounded-xl font-black text-xs uppercase tracking-wider h-8"
                >
                  <Users className="h-3.5 w-3.5 mr-1.5" />
                  Staff Directory ({employees.length})
                </Button>
                <Button
                  size="sm"
                  variant={inputMode === 'csv' ? 'default' : 'ghost'}
                  onClick={() => setInputMode('csv')}
                  className="rounded-xl font-black text-xs uppercase tracking-wider h-8"
                >
                  <Upload className="h-3.5 w-3.5 mr-1.5" />
                  Upload CSV / Excel
                </Button>
                <Button
                  size="sm"
                  variant={inputMode === 'manual' ? 'default' : 'ghost'}
                  onClick={() => setInputMode('manual')}
                  className="rounded-xl font-black text-xs uppercase tracking-wider h-8"
                >
                  <FileText className="h-3.5 w-3.5 mr-1.5" />
                  Quick Multi-Line Paste
                </Button>
              </div>

              {inputMode === 'csv' && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleDownloadSampleTemplate}
                  className="h-8 rounded-xl text-[10px] font-black uppercase tracking-wider gap-1"
                >
                  <Download className="h-3.5 w-3.5" />
                  Sample CSV
                </Button>
              )}
            </div>

            {/* CSV Upload Dropzone */}
            {inputMode === 'csv' && (
              <div className="p-6 rounded-2xl border-2 border-dashed border-primary/30 bg-primary/5 flex flex-col items-center justify-center text-center space-y-3">
                <FileSpreadsheet className="h-10 w-10 text-primary animate-pulse" />
                <div>
                  <h4 className="font-black text-sm uppercase text-slate-900 dark:text-white">
                    Upload Staff Spreadsheet (.xlsx, .xls, .csv)
                  </h4>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Columns supported: <code className="font-bold">Name, Email, Role (admin/branch/user), Designation, Preset</code>
                  </p>
                </div>
                <label className="cursor-pointer">
                  <span className="h-9 px-5 rounded-xl bg-primary text-white font-black text-xs uppercase tracking-wider inline-flex items-center gap-2 shadow-md hover:bg-primary/90">
                    <Upload className="h-4 w-4" /> Browse & Upload File
                  </span>
                  <input type="file" accept=".xlsx,.xls,.csv" onChange={handleFileUpload} className="hidden" />
                </label>
              </div>
            )}

            {/* Manual Paste Textarea */}
            {inputMode === 'manual' && (
              <div className="p-4 rounded-2xl bg-muted/40 border space-y-3">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-black uppercase tracking-wider text-slate-900 dark:text-white">
                    Paste User Rows (1 per line)
                  </Label>
                  <span className="text-[10px] text-muted-foreground font-mono">
                    Format: Name, Email, Role, Designation
                  </span>
                </div>
                <Textarea
                  value={manualText}
                  onChange={(e) => setManualText(e.target.value)}
                  placeholder={`Harpreet Singh, harpreet@gmail.com, branch, Branch Manager\nGurpreet Kaur, gurpreet@gmail.com, user, Cashier\nJaswant Singh, jaswant@gmail.com, admin, Auditor`}
                  rows={4}
                  className="font-mono text-xs rounded-xl bg-white dark:bg-slate-950"
                />
                <Button
                  size="sm"
                  onClick={handleParseManualText}
                  className="h-8 rounded-xl font-black text-xs uppercase tracking-wider bg-primary text-white"
                >
                  Parse & Load Table
                </Button>
              </div>
            )}

            {/* Batch Options Card */}
            <div className="p-4 rounded-2xl bg-muted/30 border space-y-4">
              <div className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-200 flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-amber-500" />
                Batch Configuration & Security Defaults
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
                <div className="space-y-1">
                  <Label className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">
                    Temporary Password Strategy
                  </Label>
                  <Select value={passwordStrategy} onValueChange={(v: any) => setPasswordStrategy(v)}>
                    <SelectTrigger className="h-9 text-xs rounded-xl bg-white dark:bg-slate-950 font-bold">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="unique" className="text-xs font-bold">Unique Random Key per User</SelectItem>
                      <SelectItem value="same" className="text-xs font-bold">Common Key (All)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <Label className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">
                    {passwordStrategy === 'same' ? 'Default Temporary Key' : 'Key Generator Format'}
                  </Label>
                  <Input
                    value={commonTempPassword}
                    onChange={(e) => setCommonTempPassword(e.target.value)}
                    disabled={passwordStrategy === 'unique'}
                    className="h-9 text-xs font-mono font-bold rounded-xl bg-white dark:bg-slate-950"
                    placeholder="Sgpc@2026#Staff"
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">
                    Default Permission Preset
                  </Label>
                  <Select value={defaultPresetId} onValueChange={setDefaultPresetId}>
                    <SelectTrigger className="h-9 text-xs rounded-xl bg-white dark:bg-slate-950 font-bold">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {PREDEFINED_PERMISSION_PRESETS.map((p) => (
                        <SelectItem key={p.id} value={p.id} className="text-xs font-bold">
                          {p.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <Label className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">
                    Default Role Level
                  </Label>
                  <Select value={defaultRole} onValueChange={(v: any) => setDefaultRole(v)}>
                    <SelectTrigger className="h-9 text-xs rounded-xl bg-white dark:bg-slate-950 font-bold">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="user" className="text-xs font-bold">Staff Member (Counter)</SelectItem>
                      <SelectItem value="branch" className="text-xs font-bold">Branch Manager</SelectItem>
                      <SelectItem value="admin" className="text-xs font-bold">Central Administrator</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Toggles */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t">
                <div className="flex items-center justify-between p-2 rounded-xl bg-white/60 dark:bg-slate-950/60 border">
                  <div className="flex items-center gap-2">
                    <Mail className="h-4 w-4 text-primary" />
                    <div>
                      <span className="text-xs font-bold block">Auto-Dispatch Gmail Invitation</span>
                      <span className="text-[10px] text-muted-foreground block">
                        Deliver temporary password to user&apos;s real Gmail ID immediately
                      </span>
                    </div>
                  </div>
                  <Switch checked={autoDispatchGmail} onCheckedChange={setAutoDispatchGmail} />
                </div>

                <div className="flex items-center justify-between p-2 rounded-xl bg-white/60 dark:bg-slate-950/60 border">
                  <div className="flex items-center gap-2">
                    <Lock className="h-4 w-4 text-amber-500" />
                    <div>
                      <span className="text-xs font-bold block">Mandatory First-Time Reset</span>
                      <span className="text-[10px] text-muted-foreground block">
                        Forces user to create permanent 12+ char password on first sign-in
                      </span>
                    </div>
                  </div>
                  <Switch checked={forcePasswordReset} onCheckedChange={setForcePasswordReset} />
                </div>
              </div>
            </div>

            {/* Filter & Selection Bar */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
              <div className="relative flex-1 w-full">
                <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  placeholder="Search by name, email, or designation..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-9 h-9 text-xs rounded-xl"
                />
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto justify-between sm:justify-end">
                <Select value={filterType} onValueChange={(v: any) => setFilterType(v)}>
                  <SelectTrigger className="w-44 h-9 text-xs rounded-xl">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="unprovisioned" className="text-xs font-bold">Unprovisioned Only</SelectItem>
                    <SelectItem value="provisioned" className="text-xs font-bold">Already Provisioned</SelectItem>
                    <SelectItem value="all" className="text-xs font-bold">All Rows ({rows.length})</SelectItem>
                  </SelectContent>
                </Select>

                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => handleSelectAll(selectedCount !== rows.length)}
                  className="h-9 text-xs font-bold rounded-xl"
                >
                  {selectedCount === rows.length ? 'Deselect All' : 'Select All'}
                </Button>
              </div>
            </div>

            {/* Interactive Rows Table */}
            <div className="border rounded-2xl overflow-hidden bg-white dark:bg-slate-950">
              <div className="max-h-[320px] overflow-y-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-muted/50 sticky top-0 z-10 border-b text-[10px] font-black uppercase tracking-wider text-muted-foreground">
                    <tr>
                      <th className="p-3 w-10 text-center">
                        <Checkbox
                          checked={selectedCount > 0 && selectedCount === filteredRows.length}
                          onCheckedChange={(c) => handleSelectAll(Boolean(c))}
                        />
                      </th>
                      <th className="p-3">User Name</th>
                      <th className="p-3">Login Email</th>
                      <th className="p-3">Role Level</th>
                      <th className="p-3">Permission Preset</th>
                      <th className="p-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {filteredRows.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="p-8 text-center text-muted-foreground">
                          No matching records found. Upload a CSV or select from the Staff Directory.
                        </td>
                      </tr>
                    ) : (
                      filteredRows.map((row) => (
                        <tr key={row.id} className={cn("hover:bg-muted/30 transition-colors", row.selected && "bg-primary/5")}>
                          <td className="p-3 text-center">
                            <Checkbox
                              checked={row.selected}
                              onCheckedChange={(c) => handleToggleRow(row.id, Boolean(c))}
                            />
                          </td>
                          <td className="p-3 font-bold text-slate-900 dark:text-white">
                            <div>{row.name}</div>
                            <div className="text-[10px] text-muted-foreground font-normal">{row.designation}</div>
                          </td>
                          <td className="p-3">
                            <Input
                              value={row.email}
                              onChange={(e) => handleRowEmailChange(row.id, e.target.value)}
                              className="h-8 text-xs font-medium rounded-lg bg-background w-56"
                            />
                          </td>
                          <td className="p-3">
                            <Select value={row.role} onValueChange={(v: any) => handleRowRoleChange(row.id, v)}>
                              <SelectTrigger className="h-8 text-xs rounded-lg w-28 font-bold">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="user" className="text-xs font-bold">Staff</SelectItem>
                                <SelectItem value="branch" className="text-xs font-bold">Branch</SelectItem>
                                <SelectItem value="admin" className="text-xs font-bold">Admin</SelectItem>
                              </SelectContent>
                            </Select>
                          </td>
                          <td className="p-3">
                            <Select value={row.presetId} onValueChange={(v) => handleRowPresetChange(row.id, v)}>
                              <SelectTrigger className="h-8 text-xs rounded-lg w-40 font-bold">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {PREDEFINED_PERMISSION_PRESETS.map((p) => (
                                  <SelectItem key={p.id} value={p.id} className="text-xs font-bold">
                                    {p.name}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </td>
                          <td className="p-3">
                            {row.hasExistingUser ? (
                              <Badge variant="outline" className="text-[9px] font-bold text-sky-600 bg-sky-50 dark:bg-sky-950/40 border-sky-300">
                                Existing Account
                              </Badge>
                            ) : (
                              <Badge className="text-[9px] font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                                Ready to Provision
                              </Badge>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        ) : (
          /* Results Matrix View */
          <div className="flex-1 overflow-y-auto space-y-5 py-2 pr-1 custom-scrollbar">
            <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-950 dark:text-emerald-200 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="h-6 w-6 text-emerald-600 shrink-0" />
                <div>
                  <h4 className="font-black text-sm uppercase">Batch Provisioning Finished</h4>
                  <p className="text-xs font-medium opacity-90">
                    {results.filter((r) => r.status === 'Created').length} accounts created. Excel sheet ready for download.
                  </p>
                </div>
              </div>
              <Button
                onClick={handleDownloadExcel}
                className="h-10 px-4 rounded-xl font-black text-xs uppercase tracking-wider bg-emerald-600 hover:bg-emerald-700 text-white gap-2 shadow-md"
              >
                <Download className="h-4 w-4" /> Download Excel Sheet
              </Button>
            </div>

            <div className="border rounded-2xl overflow-hidden bg-white dark:bg-slate-950">
              <div className="max-h-[360px] overflow-y-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-muted/50 sticky top-0 z-10 border-b text-[10px] font-black uppercase tracking-wider text-muted-foreground">
                    <tr>
                      <th className="p-3">Staff Name</th>
                      <th className="p-3">Email Address</th>
                      <th className="p-3">Role</th>
                      <th className="p-3">Temporary Password</th>
                      <th className="p-3">Gmail Dispatch</th>
                      <th className="p-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {results.map((r, idx) => (
                      <tr key={idx} className="hover:bg-muted/20">
                        <td className="p-3 font-bold text-slate-900 dark:text-white">
                          {r.name}
                          <div className="text-[10px] text-muted-foreground">{r.designation}</div>
                        </td>
                        <td className="p-3 font-mono text-xs">{r.email}</td>
                        <td className="p-3">
                          <Badge variant="outline" className="text-[9px] font-bold uppercase">
                            {r.role}
                          </Badge>
                        </td>
                        <td className="p-3">
                          <div className="flex items-center gap-1.5 font-mono text-xs font-bold text-amber-700 dark:text-amber-400">
                            <span>{r.tempPassword}</span>
                            <Button
                              size="icon"
                              variant="ghost"
                              onClick={() => handleCopy(r.tempPassword, `res-${idx}`)}
                              className="h-6 w-6 rounded-md hover:bg-amber-500/10"
                            >
                              {copiedKey === `res-${idx}` ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                            </Button>
                          </div>
                        </td>
                        <td className="p-3">
                          {r.emailDispatched ? (
                            <Badge className="bg-emerald-500 text-white font-black text-[9px] uppercase px-2 py-0.5">
                              Delivered 🟢
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="text-[9px] text-muted-foreground">
                              Manual / Skipped
                            </Badge>
                          )}
                        </td>
                        <td className="p-3">
                          <Badge
                            className={cn(
                              "text-[9px] font-black uppercase px-2 py-0.5",
                              r.status === 'Created' ? 'bg-emerald-600 text-white' : r.status === 'Linked Existing' ? 'bg-sky-600 text-white' : 'bg-destructive text-white'
                            )}
                          >
                            {r.status}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        <DialogFooter className="border-t pt-4 flex flex-col sm:flex-row items-center justify-between gap-3">
          {viewStep === 'configure' ? (
            <>
              <div className="text-xs text-muted-foreground font-medium">
                Selected <strong className="text-foreground">{selectedCount}</strong> of <strong>{rows.length}</strong> records to provision.
              </div>
              <div className="flex items-center gap-2">
                <Button variant="outline" onClick={() => setOpen(false)} className="rounded-xl font-bold h-10 text-xs">
                  Cancel
                </Button>
                <Button
                  onClick={handleExecuteBulkProvisioning}
                  disabled={isSubmitting || selectedCount === 0}
                  className="h-10 px-6 rounded-xl font-black text-xs uppercase tracking-wider bg-primary hover:bg-primary/90 text-white shadow-lg gap-2 active:scale-95 transition-all"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Provisioning {currentProgress.current} of {currentProgress.total}...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" />
                      <span>Execute Bulk Provisioning ({selectedCount})</span>
                    </>
                  )}
                </Button>
              </div>
            </>
          ) : (
            <>
              <Button
                variant="outline"
                onClick={() => setViewStep('configure')}
                className="rounded-xl font-bold h-10 text-xs uppercase"
              >
                Provision More Users
              </Button>
              <Button
                onClick={() => {
                  setOpen(false);
                  setViewStep('configure');
                }}
                className="h-10 px-6 rounded-xl font-black text-xs uppercase tracking-wider bg-primary text-white"
              >
                Done & View User Matrix
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
