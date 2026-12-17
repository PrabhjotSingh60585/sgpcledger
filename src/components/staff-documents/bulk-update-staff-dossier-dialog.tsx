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
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useToast } from '@/hooks/use-toast';
import { useData } from '@/context/data-context';
import * as XLSX from 'xlsx';
import {
  Upload,
  FileDown,
  GraduationCap,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Sparkles,
  Layers,
  Save,
  Check,
  UserCheck
} from 'lucide-react';
import type { Employee } from '@/lib/types';

interface MatchedDossierUpdate {
  employeeId?: string;
  matchedName: string;
  mobile: string;
  highestQualification?: string;
  qualificationDetails?: string;
  subjects?: string;
  experienceYears?: string;
  bloodGroup?: string;
  aadhaarNumber?: string;
  panNumber?: string;
  epfUan?: string;
  esiNumber?: string;
  bankName?: string;
  accountNumber?: string;
  ifscCode?: string;
  permanentAddress?: string;
  emergencyPhone?: string;
  isMatched: boolean;
  statusMessage: string;
}

export function BulkUpdateStaffDossierDialog({ trigger }: { trigger?: React.ReactNode }) {
  const { employees, updateEmployee, currentBranchId } = useData();
  const { toast } = useToast();

  const [open, setOpen] = React.useState(false);
  const [file, setFile] = React.useState<File | null>(null);
  const [matchedUpdates, setMatchedUpdates] = React.useState<MatchedDossierUpdate[]>([]);
  const [isProcessing, setIsProcessing] = React.useState(false);
  const [progressStatus, setProgressStatus] = React.useState('');
  const [updatedCount, setUpdatedCount] = React.useState<number | null>(null);

  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const handleExportRosterTemplate = () => {
    const headers = [
      'Employee Name*',
      'Mobile Number*',
      'Designation',
      'Highest Qualification',
      'Specialization / Subjects',
      'Experience (Years)',
      'Blood Group',
      'Aadhaar Number',
      'PAN Number',
      'EPF UAN',
      'ESIC Number',
      'Bank Name',
      'Account Number',
      'IFSC Code',
      'Permanent Address',
      'Emergency Contact'
    ];

    const branchEmployees = (employees || []).filter(
      (e) => !currentBranchId || e.branchId === currentBranchId
    );

    const rows: any[][] = [headers];

    if (branchEmployees.length > 0) {
      branchEmployees.forEach((emp) => {
        rows.push([
          emp.name,
          emp.phoneNumber || emp.phone || emp.mobileNumber || '',
          emp.designation || '',
          emp.highestQualification || '',
          (emp as any).subjects || emp.qualificationDetails || '',
          (emp as any).experienceYears || (emp as any).totalExperienceYears || '',
          emp.bloodGroup || '',
          emp.aadhaarNumber || '',
          emp.panNumber || '',
          emp.epfUan || '',
          emp.esiNumber || '',
          emp.bankName || '',
          emp.accountNumber || '',
          emp.ifscCode || '',
          emp.permanentAddress || '',
          emp.emergencyPhone || emp.emergencyContact || ''
        ]);
      });
    } else {
      // Default sample row
      rows.push([
        'Harpreet Singh',
        '9876543210',
        'Senior Lecturer',
        'M.Sc. Mathematics, B.Ed',
        'Mathematics, Statistics',
        '7',
        'B+',
        '123456789012',
        'ABCDE1234F',
        '100987654321',
        '12345678901234567',
        'State Bank of India',
        '30987654321',
        'SBIN0001234',
        'Golden Temple Complex, Amritsar',
        '9876543299'
      ]);
    }

    const ws = XLSX.utils.aoa_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Staff_Dossiers');
    XLSX.writeFile(wb, 'SGPC_Staff_Dossier_Update_Template.xlsx');

    toast({
      title: 'Dossier Template Exported',
      description: `Generated spreadsheet with ${Math.max(1, branchEmployees.length)} personnel record(s).`,
    });
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (!selectedFile) return;

    setFile(selectedFile);
    setUpdatedCount(null);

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
            description: 'No dossier rows were detected in the uploaded file.',
          });
          return;
        }

        const staffList = employees || [];

        const updates: MatchedDossierUpdate[] = rawJson.map((row) => {
          const mappedRow: Record<string, string> = {};
          Object.keys(row).forEach((k) => {
            const cleanKey = k.toLowerCase().replace('*', '').replace(/\s+/g, '').replace(/[^a-z]/g, '');
            mappedRow[cleanKey] = String(row[k] || '').trim();
          });

          const name = mappedRow.employeename || mappedRow.name || '';
          const mobile = mappedRow.mobilenumber || mappedRow.mobile || mappedRow.phone || mappedRow.phonenumber || '';

          // Find match in current roster
          const cleanSearchMobile = mobile.replace(/[^0-9]/g, '').slice(-10);
          const cleanSearchName = name.toLowerCase().trim();

          const matchedEmp = staffList.find((emp) => {
            const empMobile = (emp.phoneNumber || emp.phone || emp.mobileNumber || '').replace(/[^0-9]/g, '').slice(-10);
            if (cleanSearchMobile && empMobile && cleanSearchMobile === empMobile) return true;
            return emp.name.toLowerCase().trim() === cleanSearchName;
          });

          const isMatched = !!matchedEmp;
          const statusMessage = isMatched
            ? `Matched to roster: ${matchedEmp.name} (${matchedEmp.designation})`
            : 'No matching personnel found in roster';

          return {
            employeeId: matchedEmp?.id,
            matchedName: matchedEmp ? matchedEmp.name : name,
            mobile: mobile || (matchedEmp?.phoneNumber || ''),
            highestQualification: mappedRow.highestqualification || mappedRow.qualification,
            qualificationDetails: mappedRow.specializationsubjects || mappedRow.qualificationdetails || mappedRow.subjects,
            subjects: mappedRow.specializationsubjects || mappedRow.subjects,
            experienceYears: mappedRow.experienceyears || mappedRow.experience,
            bloodGroup: mappedRow.bloodgroup,
            aadhaarNumber: mappedRow.aadhaarnumber || mappedRow.aadhaar,
            panNumber: mappedRow.pannumber || mappedRow.pan,
            epfUan: mappedRow.epfuan || mappedRow.uan,
            esiNumber: mappedRow.esicnumber || mappedRow.esi || mappedRow.esic,
            bankName: mappedRow.bankname,
            accountNumber: mappedRow.accountnumber,
            ifscCode: mappedRow.ifsccode,
            permanentAddress: mappedRow.permanentaddress || mappedRow.address,
            emergencyPhone: mappedRow.emergencycontact || mappedRow.emergencyphone,
            isMatched,
            statusMessage,
          };
        });

        setMatchedUpdates(updates);
        toast({
          title: 'Spreadsheet Loaded',
          description: `Identified ${updates.filter((u) => u.isMatched).length} matching personnel out of ${updates.length} rows.`,
        });
      } catch (err: unknown) {
        toast({
          variant: 'destructive',
          title: 'Error Parsing File',
          description: (err instanceof Error ? err.message : String(err)) || 'Unable to parse Excel document.',
        });
      }
    };

    reader.readAsArrayBuffer(selectedFile);
  };

  const handleApplyUpdates = async () => {
    const validMatches = matchedUpdates.filter((u) => u.isMatched && u.employeeId);
    if (validMatches.length === 0) {
      toast({
        variant: 'destructive',
        title: 'No Matched Records',
        description: 'None of the rows in the uploaded spreadsheet matched existing roster employees.',
      });
      return;
    }

    setIsProcessing(true);
    let success = 0;

    for (let i = 0; i < validMatches.length; i++) {
      const updateItem = validMatches[i];
      setProgressStatus(`Updating ${i + 1} of ${validMatches.length}: ${updateItem.matchedName}...`);

      const payload: Partial<Employee> = {};
      if (updateItem.highestQualification) payload.highestQualification = updateItem.highestQualification;
      if (updateItem.qualificationDetails) payload.qualificationDetails = updateItem.qualificationDetails;
      if (updateItem.bloodGroup) payload.bloodGroup = updateItem.bloodGroup;
      if (updateItem.aadhaarNumber) payload.aadhaarNumber = updateItem.aadhaarNumber;
      if (updateItem.panNumber) payload.panNumber = updateItem.panNumber;
      if (updateItem.epfUan) payload.epfUan = updateItem.epfUan;
      if (updateItem.esiNumber) payload.esiNumber = updateItem.esiNumber;
      if (updateItem.bankName) payload.bankName = updateItem.bankName;
      if (updateItem.accountNumber) payload.accountNumber = updateItem.accountNumber;
      if (updateItem.ifscCode) payload.ifscCode = updateItem.ifscCode;
      if (updateItem.permanentAddress) payload.permanentAddress = updateItem.permanentAddress;
      if (updateItem.emergencyPhone) payload.emergencyPhone = updateItem.emergencyPhone;

      try {
        await updateEmployee(updateItem.employeeId!, payload as any);
        success++;
      } catch (_) {}
    }

    setIsProcessing(false);
    setProgressStatus('');
    setUpdatedCount(success);

    toast({
      title: 'Dossier Bulk Update Finished',
      description: `Successfully synchronized and updated dossier records for ${success} staff member(s).`,
    });
  };

  const resetDialog = () => {
    setFile(null);
    setMatchedUpdates([]);
    setUpdatedCount(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const matchedCount = matchedUpdates.filter((u) => u.isMatched).length;
  const unmatchedCount = matchedUpdates.filter((u) => !u.isMatched).length;

  return (
    <Dialog open={open} onOpenChange={(v) => { setOpen(v); if (!v) resetDialog(); }}>
      <DialogTrigger asChild>
        {trigger || (
          <Button
            size="sm"
            variant="outline"
            className="h-11 rounded-2xl font-black text-xs uppercase tracking-wider border-primary/30 text-primary hover:bg-primary/10 shadow-sm gap-2"
          >
            <Layers className="h-4 w-4" />
            <span>Bulk Staff Data Update</span>
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="rounded-[2.5rem] border-none shadow-2xl p-8 max-w-4xl bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">
        <DialogHeader className="space-y-3 border-b pb-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="h-12 w-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center">
                <GraduationCap className="h-6 w-6" />
              </div>
              <div>
                <DialogTitle className="text-2xl font-black tracking-tight">
                  Staff Dossier Bulk Synchronization
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground font-medium mt-0.5">
                  Update personnel academic qualifications, subjects, service experience, and identity numbers in batch.
                </DialogDescription>
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleExportRosterTemplate}
              className="rounded-xl font-bold text-xs gap-2 border-primary/20 hover:bg-primary/5 text-primary"
            >
              <FileDown className="h-4 w-4" />
              <span>Export Roster Template</span>
            </Button>
          </div>
        </DialogHeader>

        {updatedCount !== null ? (
          <div className="py-8 space-y-6 text-center animate-in fade-in">
            <div className="h-20 w-20 rounded-full bg-emerald-500/15 text-emerald-600 flex items-center justify-center mx-auto shadow-inner">
              <CheckCircle2 className="h-10 w-10" />
            </div>
            <div className="space-y-1">
              <h3 className="text-2xl font-black">Dossiers Successfully Synchronized</h3>
              <p className="text-sm text-muted-foreground">
                Updated personal, academic, and service records for {updatedCount} personnel in the institutional roster.
              </p>
            </div>
            <Button
              onClick={() => { setOpen(false); resetDialog(); }}
              className="h-12 px-8 rounded-2xl font-black text-xs uppercase tracking-wider bg-primary text-white shadow-lg"
            >
              Close Hub
            </Button>
          </div>
        ) : (
          <div className="space-y-6 py-4">
            {/* Upload Area */}
            <div className="p-6 rounded-3xl border-2 border-dashed border-primary/20 bg-primary/5 hover:bg-primary/10 transition-colors text-center space-y-3">
              <input
                type="file"
                ref={fileInputRef}
                accept=".xlsx, .xls, .csv"
                onChange={handleFileChange}
                className="hidden"
                id="bulk-dossier-file-input"
              />
              <label
                htmlFor="bulk-dossier-file-input"
                className="cursor-pointer flex flex-col items-center justify-center gap-2"
              >
                <div className="h-12 w-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center">
                  <Upload className="h-6 w-6" />
                </div>
                <div>
                  <p className="font-black text-sm text-foreground">
                    {file ? file.name : 'Select completed Dossier Update Excel (.xlsx) file'}
                  </p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Matches staff automatically by Name and Mobile Number
                  </p>
                </div>
              </label>
            </div>

            {/* Matched Preview */}
            {matchedUpdates.length > 0 && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-black uppercase tracking-wider">Matching Roster Matrix</span>
                    <Badge className="bg-emerald-500/15 text-emerald-700 border-none font-black text-[10px]">
                      {matchedCount} Matched
                    </Badge>
                    {unmatchedCount > 0 && (
                      <Badge className="bg-destructive/15 text-destructive border-none font-black text-[10px]">
                        {unmatchedCount} Unmatched
                      </Badge>
                    )}
                  </div>
                  <span className="text-[11px] text-muted-foreground font-medium">
                    Total: {matchedUpdates.length} Records in File
                  </span>
                </div>

                <ScrollArea className="h-60 rounded-2xl border bg-muted/20">
                  <Table>
                    <TableHeader className="bg-muted/40 sticky top-0 z-10">
                      <TableRow>
                        <TableHead className="text-[10px] font-black uppercase">Staff Personnel</TableHead>
                        <TableHead className="text-[10px] font-black uppercase">Mobile</TableHead>
                        <TableHead className="text-[10px] font-black uppercase">Qualification</TableHead>
                        <TableHead className="text-[10px] font-black uppercase">Subjects</TableHead>
                        <TableHead className="text-right text-[10px] font-black uppercase">Roster Match</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {matchedUpdates.map((u, i) => (
                        <TableRow key={i} className="text-xs">
                          <TableCell className="font-black text-foreground">{u.matchedName}</TableCell>
                          <TableCell className="font-mono text-muted-foreground">{u.mobile || '—'}</TableCell>
                          <TableCell className="font-medium text-slate-700 dark:text-slate-300">
                            {u.highestQualification || '—'}
                          </TableCell>
                          <TableCell className="text-muted-foreground">{u.subjects || '—'}</TableCell>
                          <TableCell className="text-right">
                            {u.isMatched ? (
                              <Badge className="bg-emerald-500/15 text-emerald-700 border-emerald-500/30 text-[9px] font-black">
                                Match Verified
                              </Badge>
                            ) : (
                              <Badge variant="destructive" className="text-[9px] font-black">
                                No Match
                              </Badge>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </ScrollArea>
              </div>
            )}

            {isProcessing && (
              <div className="p-4 rounded-2xl bg-primary/10 border border-primary/20 flex items-center gap-3 animate-pulse">
                <RefreshCw className="h-5 w-5 text-primary animate-spin" />
                <span className="text-xs font-black text-primary">{progressStatus || 'Updating dossiers...'}</span>
              </div>
            )}
          </div>
        )}

        {updatedCount === null && (
          <DialogFooter className="border-t pt-4 flex items-center justify-between">
            <Button
              type="button"
              variant="ghost"
              disabled={isProcessing}
              onClick={() => { setOpen(false); resetDialog(); }}
              className="rounded-xl font-bold text-xs"
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={isProcessing || matchedCount === 0}
              onClick={handleApplyUpdates}
              className="h-12 px-8 rounded-2xl font-black text-xs uppercase tracking-wider bg-primary hover:bg-primary/90 text-white shadow-lg gap-2 active:scale-95 transition-all"
            >
              {isProcessing ? (
                <>
                  <RefreshCw className="h-4 w-4 animate-spin" />
                  <span>Committing Dossier Updates...</span>
                </>
              ) : (
                <>
                  <Save className="h-4 w-4" />
                  <span>Commit Batch Updates ({matchedCount} Personnel)</span>
                </>
              )}
            </Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}
