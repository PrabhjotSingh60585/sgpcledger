'use client';

import * as React from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useToast } from '@/hooks/use-toast';
import { useData } from '@/context/data-context';
import * as XLSX from 'xlsx';
import {
  Upload,
  FileDown,
  Users,
  CheckCircle2,
  AlertCircle,
  Mail,
  RefreshCw,
  Sparkles,
  ShieldCheck,
  Send,
  UserPlus
} from 'lucide-react';
import { provisionUserAccount } from '@/lib/user-provisioning';
import { PREDEFINED_PERMISSION_PRESETS, getPresetById } from '@/lib/permission-presets';

export interface ParsedUserRow {
  srNo?: number;
  name: string;
  email: string;
  role: 'user' | 'branch' | 'admin';
  designation: string;
  phone?: string;
  presetId?: string;
  isValid: boolean;
  error?: string;
}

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

export function BulkUploadUsersDialog({ trigger }: { trigger?: React.ReactNode }) {
  const { allUsers, currentUser, currentUserRole, currentUserProfile, currentBranchId, addTeamMember } = useData();
  const isAdmin = currentUserRole === 'admin';
  const { toast } = useToast();

  const [open, setOpen] = React.useState(false);
  const [file, setFile] = React.useState<File | null>(null);
  const [parsedRows, setParsedRows] = React.useState<ParsedUserRow[]>([]);
  const [isProcessing, setIsProcessing] = React.useState(false);
  const [autoSendInvitations, setAutoSendInvitations] = React.useState(true);
  const [progressStatus, setProgressStatus] = React.useState<string>('');
  const [processedSummary, setProcessedSummary] = React.useState<{
    successCount: number;
    emailSentCount: number;
    failedCount: number;
  } | null>(null);

  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const handleDownloadTemplate = () => {
    const headers = [
      'Full Name*',
      'Email Address*',
      'Role* (user / branch)',
      'Designation*',
      'Phone Number',
      'Preset Clearance ID (optional: general_staff, branch_accountant, store_keeper, etc.)'
    ];

    const sampleRows = [
      headers,
      [
        'Harpreet Singh',
        'harpreet.accounts@sgpcbranch.org',
        'user',
        'Senior Accountant',
        '9876543210',
        'branch_accountant'
      ],
      [
        'Gurdeep Kaur',
        'gurdeep.store@sgpcbranch.org',
        'user',
        'Store Incharge',
        '9876543211',
        'store_keeper'
      ],
      [
        'Jaswinder Singh',
        'jaswinder.manager@sgpcbranch.org',
        'branch',
        'Branch Incharge',
        '9876543212',
        'branch_manager'
      ]
    ];

    const ws = XLSX.utils.aoa_to_sheet(sampleRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Users');
    XLSX.writeFile(wb, 'SGPC_Bulk_User_Onboarding_Template.xlsx');

    toast({
      title: 'Template Downloaded',
      description: 'Fill in personnel details and upload back to onboard.',
    });
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (!selectedFile) return;

    setFile(selectedFile);
    setProcessedSummary(null);

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const data = evt.target?.result;
        if (!data) return;

        const workbook = XLSX.read(data, { type: 'array' });
        const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
        const rawJson: any[] = XLSX.utils.sheet_to_json(firstSheet);

        if (!Array.isArray(rawJson) || rawJson.length === 0) {
          toast({
            variant: 'destructive',
            title: 'Empty Spreadsheet',
            description: 'The uploaded file does not contain any user data rows.',
          });
          return;
        }

        const existingEmails = new Set(
          (allUsers || []).map((u) => (u.email || '').toLowerCase().trim()).filter(Boolean)
        );

        const rows: ParsedUserRow[] = rawJson.map((row, idx) => {
          const mappedRow: Record<string, string> = {};
          Object.keys(row).forEach((k) => {
            const cleanKey = k.toLowerCase().replace('*', '').replace(/\s+/g, '').replace(/[^a-z]/g, '');
            mappedRow[cleanKey] = String(row[k] || '').trim();
          });

          const name = mappedRow.fullname || mappedRow.name || mappedRow.identityname || '';
          const email = (mappedRow.emailaddress || mappedRow.email || '').toLowerCase().trim();
          const rawRole = (mappedRow.role || 'user').toLowerCase();
          const role: 'user' | 'branch' | 'admin' = rawRole === 'branch' ? 'branch' : rawRole === 'admin' ? 'admin' : 'user';
          const designation = mappedRow.designation || (role === 'branch' ? 'Branch Incharge' : 'Staff Member');
          const phone = mappedRow.phonenumber || mappedRow.phone || mappedRow.mobile || '';
          const presetId = mappedRow.presetclearanceid || mappedRow.presetid || mappedRow.preset || 'general_staff';

          // Validation
          let isValid = true;
          let error = '';

          if (!name) {
            isValid = false;
            error = 'Missing full name';
          } else if (!email || !email.includes('@')) {
            isValid = false;
            error = 'Invalid email address';
          } else if (existingEmails.has(email)) {
            isValid = false;
            error = 'Email already registered in system';
          }

          return {
            srNo: idx + 1,
            name,
            email,
            role,
            designation,
            phone: phone || undefined,
            presetId,
            isValid,
            error: error || undefined,
          };
        });

        setParsedRows(rows);
        toast({
          title: 'Spreadsheet Parsed',
          description: `Loaded ${rows.length} rows (${rows.filter((r) => r.isValid).length} valid).`,
        });
      } catch (err: unknown) {
        toast({
          variant: 'destructive',
          title: 'Parse Failed',
          description: (err instanceof Error ? err.message : String(err)) || 'Could not parse Excel spreadsheet.',
        });
      }
    };

    reader.readAsArrayBuffer(selectedFile);
  };

  const handleBulkOnboard = async () => {
    const validRows = parsedRows.filter((r) => r.isValid);
    if (validRows.length === 0) {
      toast({
        variant: 'destructive',
        title: 'No Valid Records',
        description: 'Please fix the highlighted errors before importing.',
      });
      return;
    }

    if (!currentUser) {
      toast({
        variant: 'destructive',
        title: 'Authentication Required',
        description: 'You must be signed in to execute bulk onboarding.',
      });
      return;
    }

    setIsProcessing(true);
    let successCount = 0;
    let emailSentCount = 0;
    let failedCount = 0;

    const portalUrl = typeof window !== 'undefined' ? `${window.location.origin}/login` : 'https://www.sgpcledger.org/login';

    const resolvedAdminId = isAdmin
      ? currentUser.uid
      : (currentUserProfile?.adminId || '');

    const resolvedBranchId = isAdmin
      ? (currentBranchId || 'main_branch')
      : (currentUserProfile?.branchId || currentUser.uid);

    for (let i = 0; i < validRows.length; i++) {
      const row = validRows[i];
      const tempPass = generateSecureTempPassword();
      const presetObj = getPresetById(row.presetId || 'general_staff');
      const duties = presetObj?.duties || {};
      const isBranchRow = row.role === 'branch';
      const targetBranchId = isBranchRow ? '' : resolvedBranchId;

      setProgressStatus(`Provisioning ${i + 1} of ${validRows.length}: ${row.name}...`);

      try {
        const result = await provisionUserAccount({
          name: row.name,
          email: row.email,
          phone: row.phone,
          temporaryPassword: tempPass,
          role: row.role,
          designation: row.designation,
          branchId: targetBranchId,
          branchCode: !isAdmin ? currentUserProfile?.branchCode : undefined,
          adminId: resolvedAdminId,
          assignedPresetId: row.presetId || 'general_staff',
          assignedDuties: duties,
          isInviteMode: true,
          inviterId: currentUser.uid,
          inviterName: currentUserProfile?.displayName || 'Institutional Administration',
          portalUrl: portalUrl,
          autoDispatchGmail: autoSendInvitations,
          allUsers: allUsers,
        });

        if (result.success) {
          successCount++;
          if (result.emailDispatch?.sent) {
            emailSentCount++;
          }

          // Register in local team members context
          const uid = result.user?.uid;
          if (uid && addTeamMember) {
            const finalBranch = isBranchRow ? uid : (result.user?.branchId || targetBranchId);
            try {
              await addTeamMember({
                id: uid,
                name: row.name,
                email: row.email,
                role: row.designation,
                branchId: finalBranch,
                branchCode: !isAdmin ? currentUserProfile?.branchCode : undefined,
                assignedPresetId: row.presetId || 'general_staff',
                assignedDuties: duties,
                mustChangePassword: true,
                isTemporaryPassword: true,
                adminId: resolvedAdminId || undefined,
                inviteStatus: 'pending',
                invitedAt: new Date().toISOString(),
                inviteExpiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
                status: 'active',
              });
            } catch (_) {}
          }
        } else {
          failedCount++;
        }
      } catch (err) {
        failedCount++;
      }
    }

    setIsProcessing(false);
    setProgressStatus('');
    setProcessedSummary({
      successCount,
      emailSentCount,
      failedCount,
    });

    toast({
      title: 'Bulk Onboarding Completed',
      description: `Successfully created ${successCount} accounts (${emailSentCount} invitation emails sent via SMTP).`,
    });
  };

  const resetForm = () => {
    setFile(null);
    setParsedRows([]);
    setProcessedSummary(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const validCount = parsedRows.filter((r) => r.isValid).length;
  const invalidCount = parsedRows.filter((r) => !r.isValid).length;

  return (
    <Dialog open={open} onOpenChange={(v) => { setOpen(v); if (!v) resetForm(); }}>
      <DialogTrigger asChild>
        {trigger || (
          <Button
            size="sm"
            variant="outline"
            className="h-10 rounded-xl font-black text-xs uppercase tracking-wider border-primary/30 text-primary hover:bg-primary/10 gap-1.5 shadow-sm"
          >
            <UserPlus className="h-4 w-4" />
            <span>Bulk Upload Users</span>
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="rounded-[2.5rem] border-none shadow-2xl p-8 max-w-4xl bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">
        <DialogHeader className="space-y-3 border-b pb-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="h-12 w-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center">
                <Users className="h-6 w-6" />
              </div>
              <div>
                <DialogTitle className="text-2xl font-black tracking-tight">
                  Bulk User Provisioning & Invitation Hub
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground font-medium mt-0.5">
                  Import institutional users in batch and dispatch live Gmail/SMTP invitation credentials in one click.
                </DialogDescription>
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleDownloadTemplate}
              className="rounded-xl font-bold text-xs gap-2 border-primary/20 hover:bg-primary/5 text-primary"
            >
              <FileDown className="h-4 w-4" />
              <span>Download Excel Template</span>
            </Button>
          </div>
        </DialogHeader>

        {processedSummary ? (
          <div className="py-8 space-y-6 text-center animate-in fade-in">
            <div className="h-20 w-20 rounded-full bg-emerald-500/15 text-emerald-600 flex items-center justify-center mx-auto shadow-inner">
              <CheckCircle2 className="h-10 w-10" />
            </div>
            <div className="space-y-1">
              <h3 className="text-2xl font-black">Batch Onboarding Processed</h3>
              <p className="text-sm text-muted-foreground">
                All valid user accounts have been staged and credentialed.
              </p>
            </div>

            <div className="grid grid-cols-3 gap-4 max-w-lg mx-auto pt-2">
              <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/20">
                <span className="text-[10px] font-black uppercase tracking-wider text-emerald-700">Accounts Created</span>
                <p className="text-3xl font-black text-emerald-800 mt-1">{processedSummary.successCount}</p>
              </div>
              <div className="p-4 rounded-2xl bg-primary/10 border border-primary/20">
                <span className="text-[10px] font-black uppercase tracking-wider text-primary">Invitations Sent</span>
                <p className="text-3xl font-black text-primary mt-1">{processedSummary.emailSentCount}</p>
              </div>
              <div className="p-4 rounded-2xl bg-muted/40 border">
                <span className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">Failed / Skipped</span>
                <p className="text-3xl font-black text-muted-foreground mt-1">{processedSummary.failedCount}</p>
              </div>
            </div>

            <Button
              onClick={() => { setOpen(false); resetForm(); }}
              className="h-12 px-8 rounded-2xl font-black text-xs uppercase tracking-wider bg-primary text-white shadow-lg"
            >
              Close & View Directory
            </Button>
          </div>
        ) : (
          <div className="space-y-6 py-4">
            {/* Upload Box */}
            <div className="p-6 rounded-3xl border-2 border-dashed border-primary/20 bg-primary/5 hover:bg-primary/10 transition-colors text-center space-y-3">
              <input
                type="file"
                ref={fileInputRef}
                accept=".xlsx, .xls, .csv"
                onChange={handleFileChange}
                className="hidden"
                id="bulk-user-file-input"
              />
              <label
                htmlFor="bulk-user-file-input"
                className="cursor-pointer flex flex-col items-center justify-center gap-2"
              >
                <div className="h-12 w-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center">
                  <Upload className="h-6 w-6" />
                </div>
                <div>
                  <p className="font-black text-sm text-foreground">
                    {file ? file.name : 'Click to select Excel (.xlsx) or CSV file'}
                  </p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Structured with Full Name, Email, Role, Designation, and Phone
                  </p>
                </div>
              </label>
            </div>

            {/* Parsed Rows Preview Table */}
            {parsedRows.length > 0 && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-black uppercase tracking-wider">Preview User Batch</span>
                    <Badge className="bg-emerald-500/15 text-emerald-700 border-none font-black text-[10px]">
                      {validCount} Valid
                    </Badge>
                    {invalidCount > 0 && (
                      <Badge className="bg-destructive/15 text-destructive border-none font-black text-[10px]">
                        {invalidCount} Errors
                      </Badge>
                    )}
                  </div>
                  <span className="text-[11px] text-muted-foreground font-medium">
                    Total: {parsedRows.length} Records
                  </span>
                </div>

                <ScrollArea className="h-60 rounded-2xl border bg-muted/20">
                  <Table>
                    <TableHeader className="bg-muted/40 sticky top-0 z-10">
                      <TableRow>
                        <TableHead className="w-12 text-[10px] font-black uppercase">#</TableHead>
                        <TableHead className="text-[10px] font-black uppercase">Name</TableHead>
                        <TableHead className="text-[10px] font-black uppercase">Email</TableHead>
                        <TableHead className="text-[10px] font-black uppercase">Role</TableHead>
                        <TableHead className="text-[10px] font-black uppercase">Designation</TableHead>
                        <TableHead className="text-right text-[10px] font-black uppercase">Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {parsedRows.map((r, i) => (
                        <TableRow key={i} className="text-xs">
                          <TableCell className="font-bold text-muted-foreground">{r.srNo || i + 1}</TableCell>
                          <TableCell className="font-black text-foreground">{r.name}</TableCell>
                          <TableCell className="font-mono text-muted-foreground">{r.email}</TableCell>
                          <TableCell>
                            <Badge variant="outline" className="text-[9px] font-black uppercase">
                              {r.role}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-muted-foreground font-medium">{r.designation}</TableCell>
                          <TableCell className="text-right">
                            {r.isValid ? (
                              <Badge className="bg-emerald-500/15 text-emerald-700 border-emerald-500/30 text-[9px] font-black">
                                Ready
                              </Badge>
                            ) : (
                              <Badge variant="destructive" className="text-[9px] font-black" title={r.error}>
                                {r.error || 'Invalid'}
                              </Badge>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </ScrollArea>

                {/* 1-Click Dispatch Toggle */}
                <div className="p-4 rounded-2xl bg-muted/40 border flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <Checkbox
                      id="auto-send-invites"
                      checked={autoSendInvitations}
                      onCheckedChange={(checked) => setAutoSendInvitations(!!checked)}
                      className="rounded-lg data-[state=checked]:bg-emerald-600 data-[state=checked]:border-emerald-600"
                    />
                    <div>
                      <Label htmlFor="auto-send-invites" className="text-xs font-black cursor-pointer flex items-center gap-1.5">
                        <Mail className="h-3.5 w-3.5 text-emerald-600" />
                        Send invitation credentials to all valid users immediately (1-Click SMTP)
                      </Label>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        Automatically emails the temporary password and portal sign-in link using the Gmail gateway.
                      </p>
                    </div>
                  </div>
                  <Badge className="bg-emerald-500/15 text-emerald-700 border-emerald-500/30 text-[10px] font-black uppercase">
                    SMTP Active
                  </Badge>
                </div>
              </div>
            )}

            {isProcessing && (
              <div className="p-4 rounded-2xl bg-primary/10 border border-primary/20 flex items-center gap-3 animate-pulse">
                <RefreshCw className="h-5 w-5 text-primary animate-spin" />
                <span className="text-xs font-black text-primary">{progressStatus || 'Processing batch...'}</span>
              </div>
            )}
          </div>
        )}

        {!processedSummary && (
          <DialogFooter className="border-t pt-4 flex items-center justify-between">
            <Button
              type="button"
              variant="ghost"
              disabled={isProcessing}
              onClick={() => { setOpen(false); resetForm(); }}
              className="rounded-xl font-bold text-xs"
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={isProcessing || validCount === 0}
              onClick={handleBulkOnboard}
              className="h-12 px-8 rounded-2xl font-black text-xs uppercase tracking-wider bg-primary hover:bg-primary/90 text-white shadow-lg gap-2 active:scale-95 transition-all"
            >
              {isProcessing ? (
                <>
                  <RefreshCw className="h-4 w-4 animate-spin" />
                  <span>Provisioning Users...</span>
                </>
              ) : (
                <>
                  <Send className="h-4 w-4" />
                  <span>Execute Bulk Provisioning ({validCount} Accounts)</span>
                </>
              )}
            </Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}
