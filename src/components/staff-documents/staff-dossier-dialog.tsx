'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  User,
  FileText,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  Clock,
  Eye,
  Printer,
  RefreshCw,
  Briefcase,
  GraduationCap,
  Building2,
  Landmark,
  CreditCard,
  CalendarDays,
  TrendingUp,
  Edit3,
  Save,
  FileCheck,
  PlusCircle,
  DollarSign,
  Award,
  Target,
  Sparkles,
  BookOpen
} from 'lucide-react';
import type { Employee, StaffDocument } from '@/lib/types';
import { useData } from '@/context/data-context';
import { useToast } from '@/hooks/use-toast';
import { UploadStaffDocumentDialog } from './upload-staff-document-dialog';
import { StaffDocumentPreviewDialog } from './staff-document-preview-dialog';
import { AddStaffDossierDialog } from './add-staff-dossier-dialog';
import { RequestProfileUpdateDialog } from './request-profile-update-dialog';
import { AddIncrementDialog } from '@/components/salary/increment-management-dialogs';
import { DesignationSelect } from '@/components/common/designation-select';
import { ContractTypeSelect } from '@/components/common/contract-type-select';
import { EightyNineDayCard } from '@/components/salary/eighty-nine-day-card';
import { calculate89DayEndDate, format89DayShortDate } from '@/lib/eighty-nine-days';
import { format, parseISO, isValid, differenceInYears, differenceInCalendarDays } from 'date-fns';

interface StaffDossierDialogProps {
  employee: Employee;
  trigger?: React.ReactNode;
  defaultTab?: 'service-book' | 'salary-desk' | 'increments' | 'leaves' | 'documents';
}

const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

const SGPC_ESSENTIAL_DOCS = [
  { name: '10th DMC (DOB Proof)', type: 'DMC / Academic Transcript', icon: GraduationCap },
  { name: 'Duty Joining Report', type: 'Joining Report / Joining Letter', icon: FileCheck },
  { name: 'SGPC Appointment Letter', type: 'Appointment / Offer Letter', icon: FileText },
  { name: 'Degree / Diploma Certificates', type: 'Degree / Diploma Certificate', icon: Award },
  { name: 'Identity Proof (Aadhaar Card)', type: 'Identity Proof (Aadhaar / Voter ID)', icon: User },
  { name: 'PAN Card', type: 'PAN Card', icon: CreditCard },
  { name: 'Bank Passbook / Cheque', type: 'Bank Passbook / Cancelled Cheque', icon: Landmark },
  { name: 'Experience / Relieving', type: 'Experience / Relieving Certificate', icon: Briefcase },
  { name: 'Police / Medical Verification', type: 'Police Verification / Medical Clearance', icon: ShieldCheck },
];

export function StaffDossierDialog({ employee, trigger, defaultTab = 'service-book' }: StaffDossierDialogProps) {
  const {
    employees,
    salaries,
    salaryStructures,
    leaveRequests,
    staffDocuments,
    updateEmployee,
    currentUserProfile,
    getGroupName,
    getShiftName,
  } = useData();

  const { toast } = useToast();
  const [open, setOpen] = React.useState(false);
  const [activeTab, setActiveTab] = React.useState<string>(defaultTab);
  const [isEditing, setIsEditing] = React.useState(false);
  const [isSaving, setIsSaving] = React.useState(false);
  const [isSyncing, setIsSyncing] = React.useState(false);

  // Selected document preview
  const [selectedDoc, setSelectedDoc] = React.useState<StaffDocument | null>(null);
  const [previewOpen, setPreviewOpen] = React.useState(false);

  // Fresh live employee reference from context
  const currentEmp = React.useMemo(() => {
    return employees.find(e => e.id === employee.id) || employee;
  }, [employees, employee]);

  // Form state for in-dossier editing
  const [editFormData, setEditFormData] = React.useState({
    staffId: currentEmp.staffId || currentEmp.employeeId || '',
    fatherOrHusbandName: currentEmp.fatherOrHusbandName || '',
    motherName: currentEmp.motherName || '',
    gender: currentEmp.gender || 'Male',
    bloodGroup: currentEmp.bloodGroup || '',
    maritalStatus: currentEmp.maritalStatus || 'Married',
    amritdhariStatus: currentEmp.amritdhariStatus || 'Non-Amritdhari',
    aadhaarNumber: currentEmp.aadhaarNumber || '',
    panNumber: currentEmp.panNumber || '',
    epfUan: currentEmp.epfUan || '',
    esiNumber: currentEmp.esiNumber || '',
    bankName: currentEmp.bankName || '',
    bankBranch: currentEmp.bankBranch || '',
    accountNumber: currentEmp.accountNumber || '',
    ifscCode: currentEmp.ifscCode || '',
    permanentAddress: currentEmp.permanentAddress || '',
    emergencyContact: currentEmp.emergencyContact || '',
    emergencyPhone: currentEmp.emergencyPhone || '',
    highestQualification: currentEmp.highestQualification || '',
    qualificationDetails: currentEmp.qualificationDetails || '',
    joiningDate: currentEmp.joiningDate ? currentEmp.joiningDate.split('T')[0] : (currentEmp.appointmentDate ? currentEmp.appointmentDate.split('T')[0] : ''),
    confirmationDate: currentEmp.confirmationDate ? currentEmp.confirmationDate.split('T')[0] : '',
    retirementDate: currentEmp.retirementDate ? currentEmp.retirementDate.split('T')[0] : '',
    appointmentOrderNo: currentEmp.appointmentOrderNo || '',
    appointmentOrderDate: currentEmp.appointmentOrderDate ? currentEmp.appointmentOrderDate.split('T')[0] : '',
    contractStartDate: currentEmp.contractStartDate ? currentEmp.contractStartDate.split('T')[0] : '',
    contractEndDate: currentEmp.contractEndDate ? currentEmp.contractEndDate.split('T')[0] : '',
    designation: currentEmp.designation || '',
    contractType: currentEmp.contractType || 'Regular',
    amount: currentEmp.amount ?? 0,
    payScaleName: currentEmp.payScaleName || '',
    grade: currentEmp.grade || '',
    salaryStructureId: currentEmp.salaryStructureId || 'none',
    groupId: currentEmp.groupId || 'none',
    biometricId: currentEmp.biometricId || '',
    phoneNumber: currentEmp.phoneNumber || '',
    allowedCL: currentEmp.allowedCL ?? 12,
    allowedML: currentEmp.allowedML ?? 10,
    allowedOtherLeaves: currentEmp.allowedOtherLeaves ?? 0,
    description: currentEmp.description || '',
    status: currentEmp.status || 'Active',
    serviceCompletionDate: currentEmp.serviceCompletionDate ? currentEmp.serviceCompletionDate.split('T')[0] : '',
    statusRemarks: currentEmp.statusRemarks || '',
  });

  // Sync state when currentEmp changes or modal opens
  React.useEffect(() => {
    if (open) {
      setEditFormData({
        staffId: currentEmp.staffId || currentEmp.employeeId || '',
        fatherOrHusbandName: currentEmp.fatherOrHusbandName || '',
        motherName: currentEmp.motherName || '',
        gender: currentEmp.gender || 'Male',
        bloodGroup: currentEmp.bloodGroup || '',
        maritalStatus: currentEmp.maritalStatus || 'Married',
        amritdhariStatus: currentEmp.amritdhariStatus || 'Non-Amritdhari',
        aadhaarNumber: currentEmp.aadhaarNumber || '',
        panNumber: currentEmp.panNumber || '',
        epfUan: currentEmp.epfUan || '',
        esiNumber: currentEmp.esiNumber || '',
        bankName: currentEmp.bankName || '',
        bankBranch: currentEmp.bankBranch || '',
        accountNumber: currentEmp.accountNumber || '',
        ifscCode: currentEmp.ifscCode || '',
        permanentAddress: currentEmp.permanentAddress || '',
        emergencyContact: currentEmp.emergencyContact || '',
        emergencyPhone: currentEmp.emergencyPhone || '',
        highestQualification: currentEmp.highestQualification || '',
        qualificationDetails: currentEmp.qualificationDetails || '',
        joiningDate: currentEmp.joiningDate ? currentEmp.joiningDate.split('T')[0] : (currentEmp.appointmentDate ? currentEmp.appointmentDate.split('T')[0] : ''),
        confirmationDate: currentEmp.confirmationDate ? currentEmp.confirmationDate.split('T')[0] : '',
        retirementDate: currentEmp.retirementDate ? currentEmp.retirementDate.split('T')[0] : '',
        appointmentOrderNo: currentEmp.appointmentOrderNo || '',
        appointmentOrderDate: currentEmp.appointmentOrderDate ? currentEmp.appointmentOrderDate.split('T')[0] : '',
        contractStartDate: currentEmp.contractStartDate ? currentEmp.contractStartDate.split('T')[0] : '',
        contractEndDate: currentEmp.contractEndDate ? currentEmp.contractEndDate.split('T')[0] : '',
        designation: currentEmp.designation || '',
        contractType: currentEmp.contractType || 'Regular',
        amount: currentEmp.amount ?? 0,
        payScaleName: currentEmp.payScaleName || '',
        grade: currentEmp.grade || '',
        salaryStructureId: currentEmp.salaryStructureId || 'none',
        groupId: currentEmp.groupId || 'none',
        biometricId: currentEmp.biometricId || '',
        phoneNumber: currentEmp.phoneNumber || '',
        allowedCL: currentEmp.allowedCL ?? 12,
        allowedML: currentEmp.allowedML ?? 10,
        allowedOtherLeaves: currentEmp.allowedOtherLeaves ?? 0,
        description: currentEmp.description || '',
        status: currentEmp.status || 'Active',
        serviceCompletionDate: currentEmp.serviceCompletionDate ? currentEmp.serviceCompletionDate.split('T')[0] : '',
        statusRemarks: currentEmp.statusRemarks || '',
      });
      setIsEditing(false);
    }
  }, [open, currentEmp]);

  // Documents matching this employee
  const employeeDocs = React.useMemo(() => {
    if (!staffDocuments) return [];
    return staffDocuments.filter(
      (d) =>
        d.employeeId === currentEmp.id ||
        (d.staffName && d.staffName.toLowerCase() === currentEmp.name.toLowerCase())
    );
  }, [staffDocuments, currentEmp]);

  // Salary desk history for this employee
  const employeeSalaries = React.useMemo(() => {
    if (!salaries) return [];
    return salaries
      .filter((s) => s.employeeId === currentEmp.id)
      .sort((a, b) => {
        if (b.year !== a.year) return b.year - a.year;
        return b.month - a.month;
      });
  }, [salaries, currentEmp]);

  // Latest salary record from Salary Desk
  const latestSalary = employeeSalaries[0] || null;

  // Active salary structure
  const activeStructure = React.useMemo(() => {
    if (!salaryStructures || !currentEmp.salaryStructureId) return null;
    return salaryStructures.find((s) => s.id === currentEmp.salaryStructureId) || null;
  }, [salaryStructures, currentEmp]);

  // Leave records
  const employeeLeaves = React.useMemo(() => {
    if (!leaveRequests) return [];
    return leaveRequests
      .filter((l) => l.employeeId === currentEmp.id)
      .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
  }, [leaveRequests, currentEmp]);

  const approvedLeavesCount = React.useMemo(() => {
    let cl = 0;
    let ml = 0;
    let lwp = 0;
    let od = 0;

    employeeLeaves
      .filter((l) => l.status === 'Approved')
      .forEach((l) => {
        let days = 1;
        try {
          if (l.leaveCount !== undefined && Number(l.leaveCount) > 0) {
            days = Number(l.leaveCount);
          } else if (l.daysCount !== undefined && Number(l.daysCount) > 0) {
            days = Number(l.daysCount);
          } else if (l.startDate && l.endDate) {
            const start = parseISO(l.startDate);
            const end = parseISO(l.endDate);
            if (isValid(start) && isValid(end)) {
              days = Math.max(1, differenceInCalendarDays(end, start) + 1);
            }
          }
        } catch (_) {}

        if (l.type === 'CL') cl += days;
        else if (l.type === 'ML') ml += days;
        else if (l.type === 'LWP') lwp += days;
        else if (l.type === 'OD') od += days;
      });

    const carriedForward = currentEmp.carriedForwardLeaves ?? 0;
    const allowedCl = (currentEmp.allowedCL ?? 12) + carriedForward;
    const allowedMl = currentEmp.allowedML ?? 10;
    const remainingCl = Math.max(0, allowedCl - cl);
    const remainingMl = Math.max(0, allowedMl - ml);

    return { cl, ml, lwp, od, total: cl + ml + lwp + od, carriedForward, allowedCl, allowedMl, remainingCl, remainingMl };
  }, [employeeLeaves, currentEmp]);

  // Age calculation
  const employeeAge = React.useMemo(() => {
    if (!currentEmp.dateOfBirth) return null;
    try {
      const dob = parseISO(currentEmp.dateOfBirth);
      return isValid(dob) ? differenceInYears(new Date(), dob) : null;
    } catch {
      return null;
    }
  }, [currentEmp.dateOfBirth]);

  const formatDateStr = (dateStr?: string) => {
    if (!dateStr) return 'N/A';
    try {
      const d = parseISO(dateStr);
      return isValid(d) ? format(d, 'dd MMM yyyy') : dateStr;
    } catch {
      return dateStr;
    }
  };

  // Synchronize / Fetch from Salary Desk
  const handleFetchFromSalaryDesk = async () => {
    setIsSyncing(true);
    try {
      if (!latestSalary && !activeStructure) {
        toast({
          title: "No Salary Desk Records",
          description: "No payroll entries or custom structures found yet for this employee on the Salary Desk.",
        });
        setIsSyncing(false);
        return;
      }

      const updates: Partial<Employee> = {};
      let changesCount = 0;

      if (latestSalary) {
        if (latestSalary.baseAmount && latestSalary.baseAmount !== currentEmp.amount) {
          updates.amount = latestSalary.baseAmount;
          changesCount++;
        }
      }

      if (Object.keys(updates).length > 0) {
        await updateEmployee(currentEmp.id, updates);
        toast({
          title: "Synchronized with Salary Desk",
          description: `Updated ${changesCount} financial attribute(s) from the latest processed Salary Desk payroll.`,
        });
      } else {
        toast({
          title: "Dossier In Perfect Sync",
          description: "Dossier is already aligned with the latest figures on the Salary Desk.",
        });
      }
    } catch (e: any) {
      toast({
        variant: "destructive",
        title: "Sync Error",
        description: e.message || "Failed to fetch from Salary Desk.",
      });
    } finally {
      setIsSyncing(false);
    }
  };

  // Save in-place dossier edits
  const handleSaveDossier = async () => {
    setIsSaving(true);
    try {
      const updates: Partial<Employee> = {
        staffId: editFormData.staffId.trim() || undefined,
        employeeId: editFormData.staffId.trim() || currentEmp.employeeId || undefined,
        fatherOrHusbandName: editFormData.fatherOrHusbandName.trim() || undefined,
        motherName: editFormData.motherName.trim() || undefined,
        gender: editFormData.gender as any,
        bloodGroup: editFormData.bloodGroup.trim() || undefined,
        maritalStatus: editFormData.maritalStatus as any,
        amritdhariStatus: editFormData.amritdhariStatus as any,
        aadhaarNumber: editFormData.aadhaarNumber.trim() || undefined,
        panNumber: editFormData.panNumber.trim() || undefined,
        epfUan: editFormData.epfUan.trim() || undefined,
        esiNumber: editFormData.esiNumber.trim() || undefined,
        bankName: editFormData.bankName.trim() || undefined,
        bankBranch: editFormData.bankBranch.trim() || undefined,
        accountNumber: editFormData.accountNumber.trim() || undefined,
        ifscCode: editFormData.ifscCode.trim() || undefined,
        permanentAddress: editFormData.permanentAddress.trim() || undefined,
        emergencyContact: editFormData.emergencyContact.trim() || undefined,
        emergencyPhone: editFormData.emergencyPhone.trim() || undefined,
        highestQualification: editFormData.highestQualification.trim() || undefined,
        qualificationDetails: editFormData.qualificationDetails.trim() || undefined,
        joiningDate: editFormData.joiningDate ? new Date(editFormData.joiningDate).toISOString() : undefined,
        confirmationDate: editFormData.confirmationDate ? new Date(editFormData.confirmationDate).toISOString() : undefined,
        retirementDate: editFormData.retirementDate ? new Date(editFormData.retirementDate).toISOString() : undefined,
        appointmentOrderNo: editFormData.appointmentOrderNo.trim() || undefined,
        appointmentOrderDate: editFormData.appointmentOrderDate ? new Date(editFormData.appointmentOrderDate).toISOString() : undefined,
        contractStartDate: editFormData.contractStartDate ? new Date(editFormData.contractStartDate).toISOString() : undefined,
        contractEndDate: editFormData.contractEndDate ? new Date(editFormData.contractEndDate).toISOString() : undefined,
        designation: editFormData.designation.trim() || currentEmp.designation,
        contractType: editFormData.contractType as any,
        calculationSource: currentEmp.calculationSource || 'Basic Salary',
        amount: Number(editFormData.amount) > 0 ? Number(editFormData.amount) : currentEmp.amount,
        payScaleName: editFormData.payScaleName.trim() || undefined,
        grade: editFormData.grade.trim() || undefined,
        salaryStructureId: editFormData.salaryStructureId === 'none' ? (currentEmp.salaryStructureId || undefined) : editFormData.salaryStructureId,
        groupId: editFormData.groupId === 'none' ? (currentEmp.groupId || undefined) : editFormData.groupId,
        biometricId: editFormData.biometricId.trim() || undefined,
        phoneNumber: editFormData.phoneNumber.trim() || undefined,
        allowedCL: Number(editFormData.allowedCL) > 0 ? Number(editFormData.allowedCL) : (currentEmp.allowedCL ?? 12),
        allowedML: Number(editFormData.allowedML) > 0 ? Number(editFormData.allowedML) : (currentEmp.allowedML ?? 10),
        allowedOtherLeaves: Number(editFormData.allowedOtherLeaves) >= 0 ? Number(editFormData.allowedOtherLeaves) : (currentEmp.allowedOtherLeaves ?? 0),
        description: editFormData.description.trim() || undefined,
        status: editFormData.status,
        serviceCompletionDate: editFormData.serviceCompletionDate ? new Date(editFormData.serviceCompletionDate).toISOString() : undefined,
        statusRemarks: editFormData.statusRemarks.trim() || undefined,
      };

      await updateEmployee(currentEmp.id, updates);
      toast({
        title: "SGPC Dossier Updated",
        description: `Service book attributes for ${currentEmp.name} have been preserved.`,
      });
      setIsEditing(false);
    } catch (e: any) {
      toast({
        variant: "destructive",
        title: "Save Failed",
        description: e.message || "Failed to update employee dossier.",
      });
    } finally {
      setIsSaving(false);
    }
  };

  // Official Print View
  const handlePrintDossier = () => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      toast({
        variant: "destructive",
        title: "Popup Blocked",
        description: "Please allow popups to generate the printable SGPC Service Dossier.",
      });
      return;
    }

    const branchName = currentUserProfile?.branchId || "SGPC Institution";
    const todayStr = format(new Date(), 'dd MMMM yyyy');

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>SGPC Staff Dossier - ${currentEmp.name}</title>
        <style>
          @page { size: A4; margin: 12mm 15mm; }
          body { font-family: 'Segoe UI', Arial, sans-serif; font-size: 11pt; color: #1e293b; line-height: 1.4; margin: 0; padding: 0; }
          .header { text-align: center; border-bottom: 2px solid #0f172a; padding-bottom: 10px; margin-bottom: 15px; position: relative; }
          .inst-punjabi { font-size: 15pt; font-weight: 900; color: #0f172a; }
          .inst-eng { font-size: 13pt; font-weight: 800; text-transform: uppercase; color: #1e3a8a; letter-spacing: 0.5px; }
          .doc-title { font-size: 11pt; font-weight: 900; text-transform: uppercase; background: #0f172a; color: white; display: inline-block; padding: 3px 18px; border-radius: 4px; margin-top: 6px; letter-spacing: 1px; }
          .meta-bar { display: flex; justify-content: space-between; font-size: 9pt; font-weight: bold; margin-top: 6px; color: #64748b; }
          
          .photo-box { position: absolute; right: 0; top: 0; width: 90px; height: 110px; border: 1.5px dashed #94a3b8; display: flex; align-items: center; justify-content: center; text-align: center; font-size: 8pt; color: #94a3b8; font-weight: bold; padding: 4px; }
          
          .section-title { font-size: 10pt; font-weight: 900; text-transform: uppercase; background: #f1f5f9; border-left: 4px solid #1e3a8a; padding: 4px 8px; margin: 12px 0 6px 0; color: #0f172a; }
          
          table { width: 100%; border-collapse: collapse; margin-bottom: 8px; font-size: 9.5pt; }
          th, td { border: 1px solid #cbd5e1; padding: 5px 8px; text-align: left; vertical-align: middle; }
          th { background-color: #f8fafc; font-weight: 800; color: #334155; width: 22%; }
          td.val { font-weight: 600; color: #0f172a; width: 28%; }
          
          .signatures { display: flex; justify-content: space-between; margin-top: 45px; padding-top: 10px; }
          .sig-box { text-align: center; width: 30%; border-top: 1px solid #0f172a; font-size: 9pt; font-weight: bold; padding-top: 5px; }
          
          @media print {
            body { print-color-adjust: exact; -webkit-print-color-adjust: exact; }
          }
        </style>
      </head>
      <body>
        <div class="header">
          <div class="photo-box">
            ${currentEmp.photoUrl 
              ? `<img src="${currentEmp.photoUrl}" style="width:100%; height:100%; object-fit:cover; border-radius:3px;" />` 
              : 'Affix Staff<br>Passport<br>Photograph'}
          </div>
          <div class="inst-punjabi">ਸ਼੍ਰੋਮਣੀ ਗੁਰਦੁਆਰਾ ਪ੍ਰਬੰਧਕ ਕਮੇਟੀ, ਸ੍ਰੀ ਅੰਮ੍ਰਿਤਸਰ</div>
          <div class="inst-eng">${branchName}</div>
          <div class="doc-title">Official Staff Service Book & Personnel Dossier</div>
          <div class="meta-bar">
            <span>Registry Sr. No: <b>${currentEmp.srNo || 'N/A'}</b></span>
            <span>Staff Signup Code: <b style="font-family:monospace; color:#1e3a8a; font-size:10.5pt;">${currentEmp.signupCode || 'N/A'}</b></span>
            <span>Biometric ID: <b>${currentEmp.biometricId || 'N/A'}</b></span>
            <span>Date of Generation: <b>${todayStr}</b></span>
          </div>
        </div>

        <div class="section-title">1. Personal & Identity Particulars (ਕਰਮਚਾਰੀ ਨਿੱਜੀ ਵੇਰਵਾ)</div>
        <table>
          <tr>
            <th>Employee Full Name</th>
            <td class="val"><b>${currentEmp.title ? currentEmp.title + ' ' : ''}${currentEmp.name}</b></td>
            <th>Father's / Husband's Name</th>
            <td class="val">${currentEmp.fatherOrHusbandName || 'N/A'}</td>
          </tr>
          <tr>
            <th>Mother's Name</th>
            <td class="val">${currentEmp.motherName || 'N/A'}</td>
            <th>Spouse Name</th>
            <td class="val">${currentEmp.spouseName || 'N/A'}</td>
          </tr>
          <tr>
            <th>Date of Birth / Age</th>
            <td class="val">${formatDateStr(currentEmp.dateOfBirth)} ${employeeAge ? `(${employeeAge} Years)` : ''}</td>
            <th>Gender / Blood Group</th>
            <td class="val">${currentEmp.gender || 'Male'} / ${currentEmp.bloodGroup || 'N/A'}</td>
          </tr>
          <tr>
            <th>Social Category / Differently Abled</th>
            <td class="val">${currentEmp.socialCategory || 'General'} / ${currentEmp.differentlyAbled || 'No'}</td>
            <th>Marital / Amritdhari Status</th>
            <td class="val">${currentEmp.maritalStatus || 'Married'} / <b>${currentEmp.amritdhariStatus || 'Non-Amritdhari'}</b></td>
          </tr>
          <tr>
            <th>Aadhaar Number (UID)</th>
            <td class="val">${currentEmp.aadhaarNumber ? currentEmp.aadhaarNumber.replace(/(\d{4})/g, '$1 ').trim() : 'N/A'}</td>
            <th>Income Tax PAN</th>
            <td class="val"><b>${currentEmp.panNumber || 'N/A'}</b></td>
          </tr>
          <tr>
            <th>Primary / Alternate Mobile</th>
            <td class="val">${currentEmp.phoneNumber || 'N/A'} ${currentEmp.alternateMobile ? `/ ${currentEmp.alternateMobile}` : ''}</td>
            <th>Email (Personal / Official)</th>
            <td class="val">${currentEmp.personalEmail || currentEmp.officialEmail || 'N/A'}</td>
          </tr>
          <tr>
            <th>Current Address</th>
            <td colspan="3" class="val">${currentEmp.currentAddress || currentEmp.permanentAddress || 'As per institutional staff register'}</td>
          </tr>
          <tr>
            <th>Permanent Address</th>
            <td colspan="3" class="val">${currentEmp.permanentAddress || 'As per institutional staff register'}</td>
          </tr>
        </table>

        <div class="section-title">2. Institutional Service & Appointment Record (ਸੇਵਾ ਰਿਕਾਰਡ)</div>
        <table>
          <tr>
            <th>Current Designation</th>
            <td class="val"><b>${currentEmp.designation}</b></td>
            <th>Faculty / Appt Type</th>
            <td class="val"><b>${currentEmp.facultyType || 'Teaching'}</b> (${currentEmp.contractType || 'Regular'})</td>
          </tr>
          <tr>
            <th>${(currentEmp.facultyType === 'Driver' || currentEmp.isDriver) ? 'Assigned Vehicle / Van' : currentEmp.facultyType === 'Teaching' ? 'Assigned Subjects' : 'Staff Role / Wing'}</th>
            <td colspan="3" class="val">
              ${(currentEmp.facultyType === 'Driver' || currentEmp.isDriver)
                ? `<b>Registration: ${currentEmp.assignedVehicleRegistration || 'Assigned Driver'}</b>${currentEmp.assignedVehicleModel ? ` | Model: ${currentEmp.assignedVehicleModel}` : ''}${currentEmp.drivingLicenseNumber ? ` | DL No: ${currentEmp.drivingLicenseNumber}` : ''}${currentEmp.assignedRoute ? ` | Route: ${currentEmp.assignedRoute}` : ''}`
                : currentEmp.facultyType === 'Teaching'
                ? `<b>Primary: ${currentEmp.primarySubject || 'N/A'}</b>${currentEmp.subjects && currentEmp.subjects.length > 0 ? ` | All: ${currentEmp.subjects.join(', ')}` : ''}`
                : `<b>${currentEmp.facultyType || 'Non-Teaching'} Staff Member</b>`
              }
            </td>
          </tr>
          <tr>
            <th>Contract Category</th>
            <td class="val"><b>${currentEmp.contractType || 'Regular'}</b></td>
            <th>Service Status</th>
            <td class="val">${currentEmp.status || 'Active'}</td>
          </tr>
          <tr>
            <th>Appointment Order No & Date</th>
            <td class="val">${currentEmp.appointmentOrderNo || 'N/A'} ${currentEmp.appointmentOrderDate ? `dt. ${formatDateStr(currentEmp.appointmentOrderDate)}` : ''}</td>
            <th>Duty Joining Date</th>
            <td class="val">${formatDateStr(currentEmp.joiningDate || currentEmp.appointmentDate)}</td>
          </tr>
          <tr>
            <th>Confirmation Date</th>
            <td class="val">${formatDateStr(currentEmp.confirmationDate)}</td>
            <th>Superannuation / Retirement</th>
            <td class="val">${formatDateStr(currentEmp.retirementDate)}</td>
          </tr>
          <tr>
            <th>Assigned Shift & Hours</th>
            <td class="val">${getShiftName(currentEmp.shiftId)}</td>
            <th>Machine Attendance ID</th>
            <td class="val"><b>${currentEmp.biometricId || 'N/A'}</b></td>
          </tr>
        </table>

        <div class="section-title">3. Salary Desk & Financial Compliance (ਤਨਖਾਹ ਅਤੇ ਬੈਂਕਿੰਗ ਰਿਕਾਰਡ)</div>
        <table>
          <tr>
            <th>Audit Calculation Source</th>
            <td class="val">${currentEmp.calculationSource || 'Basic Salary'}</td>
            <th>Sanctioned Basic Pay / Rate</th>
            <td class="val"><b>${currencyFormatter.format(currentEmp.amount || 0)}</b> / month</td>
          </tr>
          <tr>
            <th>Pay Scale Title</th>
            <td class="val">${currentEmp.payScaleName || 'Not Assigned'}</td>
            <th>Pay Grade / Matrix Level</th>
            <td class="val">${currentEmp.grade || 'Standard'}</td>
          </tr>
          <tr>
            <th>EPF UAN (Universal Account)</th>
            <td class="val"><b>${currentEmp.epfUan || 'N/A'}</b></td>
            <th>ESIC IP Number</th>
            <td class="val">${currentEmp.esiNumber || 'N/A'}</td>
          </tr>
          <tr>
            <th>Bank & Branch Name</th>
            <td class="val">${currentEmp.bankName || 'State Bank of India'} ${currentEmp.bankBranch ? `(${currentEmp.bankBranch})` : ''}</td>
            <th>Bank Account & IFSC Code</th>
            <td class="val">A/C: <b>${currentEmp.accountNumber || 'N/A'}</b><br>IFSC: <b>${currentEmp.ifscCode || 'N/A'}</b></td>
          </tr>
          ${latestSalary ? `
          <tr>
            <th>Latest Disbursed Payroll</th>
            <td colspan="3" class="val">
              Disbursed for <b>${latestSalary.month}/${latestSalary.year}</b>: Gross Salary: <b>${currencyFormatter.format(latestSalary.grossSalary || 0)}</b> | Total Deductions: <b>${currencyFormatter.format((latestSalary.grossSalary || 0) - (latestSalary.netSalary || 0))}</b> | Net Payable: <b>${currencyFormatter.format(latestSalary.netSalary || 0)}</b> (Payable Days: ${latestSalary.payableDays}/${latestSalary.totalDays})
            </td>
          </tr>` : ''}
        </table>

        <div class="section-title">4. Educational Qualifications & Document Compliance Dossier</div>
        <table>
          <tr>
            <th>Highest Qualification</th>
            <td class="val">${currentEmp.highestQualification || 'N/A'}</td>
            <th>Details / Specialization</th>
            <td class="val">${currentEmp.qualificationDetails || 'N/A'}</td>
          </tr>
          <tr>
            <th>Verified Documents on File</th>
            <td colspan="3" class="val">
              ${employeeDocs.length > 0 
                ? employeeDocs.map(d => `${d.documentType} (${d.status})`).join('; ')
                : 'Pending physical document submission in institutional file.'}
            </td>
          </tr>
        </table>

        <div class="signatures">
          <div class="sig-box">
            Signature of Staff Member<br>
            (ਕਰਮਚਾਰੀ ਦੇ ਦਸਤਖਤ)
          </div>
          <div class="sig-box">
            Verified by Accountant / Superintendent<br>
            (ਲੇਖਾਕਾਰ / ਦਫ਼ਤਰ ਸੁਪਰਡੈਂਟ)
          </div>
          <div class="sig-box">
            Principal / Secretary SGPC<br>
            (ਪ੍ਰਿੰਸੀਪਲ / ਸਕੱਤਰ, ਸ਼੍ਰੋ.ਗੁ.ਪ੍ਰ.ਕ.)
          </div>
        </div>
      </body>
      </html>
    `);

    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => {
      printWindow.print();
    }, 400);
  };

  return (
    <>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild>
          {trigger || (
            <Button
              variant="outline"
              size="sm"
              className="h-8 rounded-xl font-bold text-xs gap-1.5 shadow-sm hover:border-primary hover:text-primary"
            >
              <FileText className="h-3.5 w-3.5 text-primary" />
              <span>SGPC Dossier</span>
            </Button>
          )}
        </DialogTrigger>

        <DialogContent className="max-w-5xl max-h-[92vh] flex flex-col overflow-hidden rounded-[2.5rem] border-none shadow-2xl p-0 text-slate-900 bg-white">
          {/* Header */}
          <DialogHeader className="p-6 md:p-8 pb-4 bg-primary/5 shrink-0 border-b border-border/40">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="bg-primary/10 text-primary font-black uppercase text-[10px] tracking-widest px-2.5 py-0.5 rounded-full flex items-center gap-1.5">
                    <ShieldCheck className="h-3.5 w-3.5" /> SGPC Institutional Service Book
                  </span>
                  <Badge variant="outline" className="font-black text-[10px] uppercase border-primary/20 bg-white text-slate-700">
                    Index #{currentEmp.srNo || 'N/A'}
                  </Badge>
                  <Badge
                    className={`text-[9px] font-black uppercase ${
                      (currentEmp.status || 'Active') === 'Active'
                        ? 'bg-emerald-500/15 text-emerald-700 border-emerald-500/30'
                        : currentEmp.status === 'Resigned'
                        ? 'bg-amber-500/15 text-amber-700 border-amber-500/30'
                        : currentEmp.status === 'Service Completed'
                        ? 'bg-blue-500/15 text-blue-700 border-blue-500/30'
                        : currentEmp.status === 'Terminated'
                        ? 'bg-red-500/15 text-red-700 border-red-500/30'
                        : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {currentEmp.status || 'Active'}
                  </Badge>
                  {currentEmp.serviceCompletionDate && (
                    <Badge variant="outline" className="text-[9px] font-bold border-blue-200 bg-blue-50 text-blue-700">
                      Completed: {new Date(currentEmp.serviceCompletionDate).toLocaleDateString()}
                    </Badge>
                  )}
                  {currentEmp.amritdhariStatus === 'Amritdhari' && (
                    <Badge className="bg-indigo-500/15 text-indigo-700 border-indigo-500/30 text-[9px] font-black uppercase">
                      Amritdhari
                    </Badge>
                  )}
                </div>

                <DialogTitle className="text-2xl md:text-3xl font-black tracking-tight text-slate-900 flex items-center gap-3">
                  <span>{currentEmp.title ? currentEmp.title + ' ' : ''}{currentEmp.name}</span>
                  {currentEmp.fatherOrHusbandName && (
                    <span className="text-xs font-semibold text-muted-foreground">
                      (s/o or w/o {currentEmp.fatherOrHusbandName})
                    </span>
                  )}
                </DialogTitle>

                <DialogDescription className="text-xs font-semibold text-slate-600 flex items-center gap-2 flex-wrap">
                  <span className="font-bold text-slate-800">{currentEmp.designation}</span>
                  <span>•</span>
                  <span>{getGroupName(currentEmp.groupId)}</span>
                  <span>•</span>
                  <Badge variant="outline" className="text-[9px] font-bold uppercase py-0 px-1.5 bg-white">
                    {currentEmp.contractType || 'Regular'}
                  </Badge>
                  {currentEmp.signupCode && (
                    <Badge variant="outline" className="text-[9px] font-mono font-black uppercase py-0 px-2 bg-indigo-50 border-indigo-300 text-indigo-700">
                      Signup Code: {currentEmp.signupCode}
                    </Badge>
                  )}
                  {currentEmp.biometricId && (
                    <span className="text-[11px] text-muted-foreground font-mono">
                      [Bio ID: {currentEmp.biometricId}]
                    </span>
                  )}
                </DialogDescription>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center gap-2 flex-wrap">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handlePrintDossier}
                  className="rounded-xl font-bold text-xs gap-1.5 border-slate-300 hover:bg-slate-100 shadow-sm h-9 px-3.5 text-slate-800"
                >
                  <Printer className="h-4 w-4 text-slate-600" />
                  <span>Print Service Book</span>
                </Button>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleFetchFromSalaryDesk}
                  disabled={isSyncing}
                  className="rounded-xl font-bold text-xs gap-1.5 border-primary/30 bg-primary/5 text-primary hover:bg-primary/10 shadow-sm h-9 px-3.5"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                  <span>Sync Salary Desk</span>
                </Button>

                {isEditing ? (
                  <div className="flex items-center gap-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setIsEditing(false)}
                      className="rounded-xl font-bold text-xs h-9 px-3"
                    >
                      Cancel
                    </Button>
                    <Button
                      size="sm"
                      onClick={handleSaveDossier}
                      disabled={isSaving}
                      className="rounded-xl font-black text-xs gap-1.5 bg-primary text-white shadow-md h-9 px-4"
                    >
                      <Save className="h-3.5 w-3.5" />
                      <span>{isSaving ? 'Saving...' : 'Save Dossier'}</span>
                    </Button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <RequestProfileUpdateDialog employee={currentEmp} />
                    <AddStaffDossierDialog
                      employeeToEdit={currentEmp}
                      trigger={
                        <Button
                          size="sm"
                          className="rounded-xl font-black text-xs gap-1.5 bg-slate-900 hover:bg-slate-800 text-white shadow-md h-9 px-4"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          <span>Edit Full Profile</span>
                        </Button>
                      }
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Quick Metrics Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3">
              <div className="p-2.5 rounded-2xl bg-white border shadow-sm flex items-center gap-3">
                <div className="h-9 w-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                  <DollarSign className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-[9px] font-black uppercase text-muted-foreground">Sanctioned Base</p>
                  <p className="text-xs font-black text-slate-900 truncate">
                    {currencyFormatter.format(currentEmp.amount || 0)}
                  </p>
                </div>
              </div>

              <div className="p-2.5 rounded-2xl bg-white border shadow-sm flex items-center gap-3">
                <div className="h-9 w-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                  <Briefcase className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-[9px] font-black uppercase text-muted-foreground">Pay Scale / Grade</p>
                  <p className="text-xs font-black text-slate-900 truncate" title={currentEmp.payScaleName || 'Standard'}>
                    {currentEmp.payScaleName || currentEmp.grade || 'Standard'}
                  </p>
                </div>
              </div>

              <div className="p-2.5 rounded-2xl bg-white border shadow-sm flex items-center gap-3">
                <div className="h-9 w-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                  <Landmark className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-[9px] font-black uppercase text-muted-foreground">Latest Disbursed</p>
                  <p className="text-xs font-black text-slate-900 truncate">
                    {latestSalary ? currencyFormatter.format(latestSalary.netSalary) : 'Pending Desk'}
                  </p>
                </div>
              </div>

              <div className="p-2.5 rounded-2xl bg-white border shadow-sm flex items-center gap-3">
                <div className="h-9 w-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                  <TrendingUp className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-[9px] font-black uppercase text-muted-foreground">Increments Sanctioned</p>
                  <p className="text-xs font-black text-slate-900 truncate">
                    {(currentEmp.increments || []).length} Recorded
                  </p>
                </div>
              </div>
            </div>
          </DialogHeader>

          {/* Contextual Academic Management Bridge for Teaching Staff */}
          {(currentEmp.facultyType === 'Teaching' || currentEmp.employeeCategory === 'Teaching' || currentEmp.category === 'Teaching' || currentEmp.isTeacher || /teacher|lecturer|professor|instructor|educator|faculty/i.test(currentEmp.designation || '')) && (
            <div className="mx-6 md:mx-8 mt-3 mb-1 p-3 rounded-2xl border border-indigo-200 bg-gradient-to-r from-indigo-50/90 via-white to-blue-50/90 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5 shadow-2xs">
              <div className="flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                  <GraduationCap className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-xs font-black text-indigo-950 flex items-center gap-1.5">
                    Teaching Faculty Academic Management
                    <Badge variant="outline" className="bg-indigo-100 text-indigo-800 border-indigo-300 text-[9px] font-black py-0">
                      Live Academic Link
                    </Badge>
                  </p>
                  <p className="text-[10px] text-slate-500 font-medium">Authoritative academic workload, timetable allocations and relief logs in Academic Management</p>
                </div>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <Link
                  href={`/dashboard/academics?tab=workload&teacherId=${encodeURIComponent(currentEmp.id)}`}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-700 hover:text-indigo-900 bg-white border border-indigo-200 hover:bg-indigo-50 px-2.5 py-1 rounded-xl transition-all shadow-2xs"
                >
                  <Target className="h-3 w-3" /> Workload
                </Link>
                <Link
                  href={`/dashboard/academics?tab=mapping&teacherId=${encodeURIComponent(currentEmp.id)}`}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-700 hover:text-indigo-900 bg-white border border-indigo-200 hover:bg-indigo-50 px-2.5 py-1 rounded-xl transition-all shadow-2xs"
                >
                  <BookOpen className="h-3 w-3" /> Mapped Subjects
                </Link>
                <Link
                  href={`/dashboard/academics?tab=timetable-editor&teacherId=${encodeURIComponent(currentEmp.id)}`}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-700 hover:text-blue-900 bg-white border border-blue-200 hover:bg-blue-50 px-2.5 py-1 rounded-xl transition-all shadow-2xs"
                >
                  <CalendarDays className="h-3 w-3" /> Timetable
                </Link>
                <Link
                  href={`/dashboard/academics?tab=substitution&teacherId=${encodeURIComponent(currentEmp.id)}`}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700 hover:text-amber-900 bg-white border border-amber-200 hover:bg-amber-50 px-2.5 py-1 rounded-xl transition-all shadow-2xs"
                >
                  <Sparkles className="h-3 w-3" /> Substitutions
                </Link>
              </div>
            </div>
          )}

          {/* Navigation Tabs */}
          <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 flex flex-col overflow-hidden">
            <div className="px-6 md:px-8 border-b bg-muted/20">
              <TabsList className="h-12 bg-transparent gap-2 p-0">
                <TabsTrigger
                  value="service-book"
                  className="rounded-t-xl data-[state=active]:bg-white data-[state=active]:shadow-sm font-bold text-xs gap-1.5 h-10 px-4 border-b-2 data-[state=active]:border-primary"
                >
                  <User className="h-3.5 w-3.5" />
                  <span>SGPC Service Book</span>
                </TabsTrigger>

                <TabsTrigger
                  value="salary-desk"
                  className="rounded-t-xl data-[state=active]:bg-white data-[state=active]:shadow-sm font-bold text-xs gap-1.5 h-10 px-4 border-b-2 data-[state=active]:border-primary"
                >
                  <Landmark className="h-3.5 w-3.5 text-indigo-600" />
                  <span>Salary Desk Live Feed</span>
                  {latestSalary && (
                    <Badge variant="outline" className="text-[8px] bg-emerald-50 text-emerald-700 border-emerald-200 py-0 px-1 ml-1 font-black">
                      Live
                    </Badge>
                  )}
                </TabsTrigger>

                <TabsTrigger
                  value="increments"
                  className="rounded-t-xl data-[state=active]:bg-white data-[state=active]:shadow-sm font-bold text-xs gap-1.5 h-10 px-4 border-b-2 data-[state=active]:border-primary"
                >
                  <TrendingUp className="h-3.5 w-3.5 text-amber-600" />
                  <span>Increments ({(currentEmp.increments || []).length})</span>
                </TabsTrigger>

                <TabsTrigger
                  value="leaves"
                  className="rounded-t-xl data-[state=active]:bg-white data-[state=active]:shadow-sm font-bold text-xs gap-1.5 h-10 px-4 border-b-2 data-[state=active]:border-primary"
                >
                  <CalendarDays className="h-3.5 w-3.5 text-blue-600" />
                  <span>Leave Ledger</span>
                </TabsTrigger>

                <TabsTrigger
                  value="documents"
                  className="rounded-t-xl data-[state=active]:bg-white data-[state=active]:shadow-sm font-bold text-xs gap-1.5 h-10 px-4 border-b-2 data-[state=active]:border-primary"
                >
                  <FileText className="h-3.5 w-3.5 text-emerald-600" />
                  <span>Credentials ({employeeDocs.length})</span>
                </TabsTrigger>
              </TabsList>
            </div>

            {/* Tab Contents Area */}
            <div className="flex-1 overflow-y-auto p-6 md:p-8 space-y-6">
              {/* TAB 1: SGPC Service Book & Identity */}
              <TabsContent value="service-book" className="space-y-6 m-0">
                {isEditing ? (
                  <div className="space-y-6 bg-slate-50/50 p-6 rounded-3xl border">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-black uppercase tracking-widest text-primary flex items-center gap-2">
                        <Edit3 className="h-4 w-4" /> Editing Service Book Particulars
                      </h4>
                      <span className="text-[10px] text-muted-foreground font-semibold">Changes sync with Salary Desk</span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      <div className="space-y-1.5">
                        <Label className="text-[10px] font-black uppercase text-primary">Staff ID / Employee Code</Label>
                        <Input
                          value={editFormData.staffId}
                          onChange={(e) => setEditFormData({ ...editFormData, staffId: e.target.value })}
                          placeholder="e.g. STF-0012 or EMP-104"
                          className="h-10 rounded-xl bg-white font-mono font-bold border"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-[10px] font-black uppercase text-primary">Designation / Role*</Label>
                        <DesignationSelect
                          value={editFormData.designation}
                          onValueChange={(val) => setEditFormData({ ...editFormData, designation: val })}
                          className="h-10 rounded-xl bg-white font-bold border"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-[10px] font-black uppercase text-primary">Contract Category*</Label>
                        <ContractTypeSelect
                          value={editFormData.contractType}
                          onValueChange={(val) => {
                            const newForm = { ...editFormData, contractType: val };
                            if (val === '89 Days') {
                              const start = editFormData.contractStartDate || editFormData.joiningDate || new Date().toISOString().split('T')[0];
                              newForm.contractStartDate = start;
                              newForm.contractEndDate = calculate89DayEndDate(start);
                            }
                            setEditFormData(newForm);
                          }}
                          className="h-10 rounded-xl bg-white font-bold border"
                        />
                      </div>

                      {editFormData.contractType === '89 Days' && (
                        <>
                          <div className="space-y-1.5">
                            <Label className="text-[10px] font-black uppercase text-primary flex items-center justify-between">
                              <span>89-Day Start Date</span>
                              <button
                                type="button"
                                onClick={() => {
                                  if (editFormData.contractStartDate) {
                                    const end = calculate89DayEndDate(editFormData.contractStartDate);
                                    setEditFormData({ ...editFormData, contractEndDate: end });
                                  }
                                }}
                                className="text-[9px] font-bold text-amber-600 underline"
                              >
                                Auto-Calc 89d
                              </button>
                            </Label>
                            <Input
                              type="date"
                              value={editFormData.contractStartDate}
                              onChange={(e) => {
                                const newStart = e.target.value;
                                const autoEnd = newStart ? calculate89DayEndDate(newStart) : editFormData.contractEndDate;
                                setEditFormData({ ...editFormData, contractStartDate: newStart, contractEndDate: autoEnd });
                              }}
                              className="h-10 rounded-xl bg-white font-bold"
                            />
                          </div>

                          <div className="space-y-1.5">
                            <Label className="text-[10px] font-black uppercase text-primary">89th Day End Date</Label>
                            <Input
                              type="date"
                              value={editFormData.contractEndDate}
                              onChange={(e) => setEditFormData({ ...editFormData, contractEndDate: e.target.value })}
                              className="h-10 rounded-xl bg-white font-bold"
                            />
                          </div>

                          <div className="col-span-1 md:col-span-2 lg:col-span-3">
                            <EightyNineDayCard
                              startDate={editFormData.contractStartDate}
                              endDate={editFormData.contractEndDate}
                              onApplyDates={(start, end) => {
                                setEditFormData({ ...editFormData, contractStartDate: start, contractEndDate: end });
                              }}
                            />
                          </div>
                        </>
                      )}

                      <div className="space-y-1.5">
                        <Label className="text-[10px] font-black uppercase text-muted-foreground">Father's / Husband's Name*</Label>
                        <Input
                          value={editFormData.fatherOrHusbandName}
                          onChange={(e) => setEditFormData({ ...editFormData, fatherOrHusbandName: e.target.value })}
                          placeholder="e.g. S. Harbhajan Singh"
                          className="h-10 rounded-xl bg-white font-bold"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-[10px] font-black uppercase text-muted-foreground">Mother's Name</Label>
                        <Input
                          value={editFormData.motherName}
                          onChange={(e) => setEditFormData({ ...editFormData, motherName: e.target.value })}
                          placeholder="e.g. Gurdeep Kaur"
                          className="h-10 rounded-xl bg-white font-bold"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-[10px] font-black uppercase text-muted-foreground">Gender</Label>
                        <Select
                          value={editFormData.gender}
                          onValueChange={(val: any) => setEditFormData({ ...editFormData, gender: val })}
                        >
                          <SelectTrigger className="h-10 rounded-xl bg-white font-bold"><SelectValue /></SelectTrigger>
                          <SelectContent className="rounded-xl">
                            <SelectItem value="Male" className="font-bold">Male</SelectItem>
                            <SelectItem value="Female" className="font-bold">Female</SelectItem>
                            <SelectItem value="Other" className="font-bold">Other</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-[10px] font-black uppercase text-muted-foreground">Blood Group</Label>
                        <Input
                          value={editFormData.bloodGroup}
                          onChange={(e) => setEditFormData({ ...editFormData, bloodGroup: e.target.value })}
                          placeholder="e.g. B+ / O+"
                          className="h-10 rounded-xl bg-white font-bold"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-[10px] font-black uppercase text-muted-foreground">Marital Status</Label>
                        <Select
                          value={editFormData.maritalStatus}
                          onValueChange={(val: any) => setEditFormData({ ...editFormData, maritalStatus: val })}
                        >
                          <SelectTrigger className="h-10 rounded-xl bg-white font-bold"><SelectValue /></SelectTrigger>
                          <SelectContent className="rounded-xl">
                            <SelectItem value="Married" className="font-bold">Married</SelectItem>
                            <SelectItem value="Single" className="font-bold">Single</SelectItem>
                            <SelectItem value="Widowed" className="font-bold">Widowed</SelectItem>
                            <SelectItem value="Divorced" className="font-bold">Divorced</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-[10px] font-black uppercase text-indigo-700">Amritdhari Status (SGPC Norm)</Label>
                        <Select
                          value={editFormData.amritdhariStatus}
                          onValueChange={(val: any) => setEditFormData({ ...editFormData, amritdhariStatus: val })}
                        >
                          <SelectTrigger className="h-10 rounded-xl bg-white font-bold border-indigo-200"><SelectValue /></SelectTrigger>
                          <SelectContent className="rounded-xl">
                            <SelectItem value="Amritdhari" className="font-bold text-indigo-700">Amritdhari (ਅੰਮ੍ਰਿਤਧਾਰੀ)</SelectItem>
                            <SelectItem value="Non-Amritdhari" className="font-bold">Non-Amritdhari</SelectItem>
                            <SelectItem value="Sehajdhari" className="font-bold">Sehajdhari</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-[10px] font-black uppercase text-muted-foreground">Aadhaar Card (12 Digits)</Label>
                        <Input
                          value={editFormData.aadhaarNumber}
                          onChange={(e) => setEditFormData({ ...editFormData, aadhaarNumber: e.target.value })}
                          placeholder="XXXX XXXX XXXX"
                          className="h-10 rounded-xl bg-white font-mono font-bold"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-[10px] font-black uppercase text-muted-foreground">PAN Number (10 Chars)</Label>
                        <Input
                          value={editFormData.panNumber}
                          onChange={(e) => setEditFormData({ ...editFormData, panNumber: e.target.value.toUpperCase() })}
                          placeholder="ABCDE1234F"
                          className="h-10 rounded-xl bg-white font-mono font-bold uppercase"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-[10px] font-black uppercase text-muted-foreground">Duty Joining Date</Label>
                        <Input
                          type="date"
                          value={editFormData.joiningDate}
                          onChange={(e) => setEditFormData({ ...editFormData, joiningDate: e.target.value })}
                          className="h-10 rounded-xl bg-white font-bold"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-[10px] font-black uppercase text-muted-foreground">SGPC Appointment Order No.</Label>
                        <Input
                          value={editFormData.appointmentOrderNo}
                          onChange={(e) => setEditFormData({ ...editFormData, appointmentOrderNo: e.target.value })}
                          placeholder="e.g. SGPC/ED/2024/782"
                          className="h-10 rounded-xl bg-white font-bold"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-[10px] font-black uppercase text-muted-foreground">Confirmation Date</Label>
                        <Input
                          type="date"
                          value={editFormData.confirmationDate}
                          onChange={(e) => setEditFormData({ ...editFormData, confirmationDate: e.target.value })}
                          className="h-10 rounded-xl bg-white font-bold"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-[10px] font-black uppercase text-muted-foreground">Superannuation / Retirement Date</Label>
                        <Input
                          type="date"
                          value={editFormData.retirementDate}
                          onChange={(e) => setEditFormData({ ...editFormData, retirementDate: e.target.value })}
                          className="h-10 rounded-xl bg-white font-bold"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-[10px] font-black uppercase text-indigo-700">Service Lifecycle Status</Label>
                        <Select
                          value={editFormData.status}
                          onValueChange={(val: any) => setEditFormData({ ...editFormData, status: val })}
                        >
                          <SelectTrigger className="h-10 rounded-xl bg-white font-bold border-indigo-200">
                            <SelectValue placeholder="Select Status" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="Active" className="font-bold text-emerald-700">Active</SelectItem>
                            <SelectItem value="Inactive" className="font-bold text-slate-700">Inactive (Deactivated)</SelectItem>
                            <SelectItem value="Resigned" className="font-bold text-amber-700">Resigned</SelectItem>
                            <SelectItem value="Service Completed" className="font-bold text-blue-700">Service Completed</SelectItem>
                            <SelectItem value="Terminated" className="font-bold text-rose-700">Terminated</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-[10px] font-black uppercase text-indigo-700">Service Completion Date</Label>
                        <Input
                          type="date"
                          value={editFormData.serviceCompletionDate}
                          onChange={(e) => setEditFormData({ ...editFormData, serviceCompletionDate: e.target.value })}
                          className="h-10 rounded-xl bg-white font-bold border-indigo-200"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-[10px] font-black uppercase text-muted-foreground">Separation / Status Remarks</Label>
                        <Input
                          value={editFormData.statusRemarks}
                          onChange={(e) => setEditFormData({ ...editFormData, statusRemarks: e.target.value })}
                          placeholder="e.g. Tenure completed, Relieved on request, NOC issued"
                          className="h-10 rounded-xl bg-white font-bold"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-[10px] font-black uppercase text-muted-foreground">Highest Academic Qualification</Label>
                        <Input
                          value={editFormData.highestQualification}
                          onChange={(e) => setEditFormData({ ...editFormData, highestQualification: e.target.value })}
                          placeholder="e.g. M.A., B.Ed / Ph.D"
                          className="h-10 rounded-xl bg-white font-bold"
                        />
                      </div>

                      <div className="space-y-1.5 md:col-span-2">
                        <Label className="text-[10px] font-black uppercase text-muted-foreground">Specialization & University</Label>
                        <Input
                          value={editFormData.qualificationDetails}
                          onChange={(e) => setEditFormData({ ...editFormData, qualificationDetails: e.target.value })}
                          placeholder="e.g. Punjabi Literature, Guru Nanak Dev University (2018)"
                          className="h-10 rounded-xl bg-white font-bold"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-[10px] font-black uppercase text-muted-foreground">Emergency Contact Name</Label>
                        <Input
                          value={editFormData.emergencyContact}
                          onChange={(e) => setEditFormData({ ...editFormData, emergencyContact: e.target.value })}
                          placeholder="Contact person"
                          className="h-10 rounded-xl bg-white font-bold"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-[10px] font-black uppercase text-muted-foreground">Emergency Phone Number</Label>
                        <Input
                          value={editFormData.emergencyPhone}
                          onChange={(e) => setEditFormData({ ...editFormData, emergencyPhone: e.target.value })}
                          placeholder="Alternate phone"
                          className="h-10 rounded-xl bg-white font-bold"
                        />
                      </div>

                      <div className="space-y-1.5 md:col-span-3">
                        <Label className="text-[10px] font-black uppercase text-muted-foreground">Permanent Residential Address</Label>
                        <Textarea
                          value={editFormData.permanentAddress}
                          onChange={(e) => setEditFormData({ ...editFormData, permanentAddress: e.target.value })}
                          placeholder="Village/City, Post Office, Tehsil, District, State, PIN..."
                          className="rounded-2xl bg-white resize-none font-medium text-xs"
                          rows={3}
                        />
                      </div>
                    </div>
                  </div>
                ) : (
                  <>
                    {/* 89-Day Contract Annual Service Ledger Card */}
                    {currentEmp.contractType === '89 Days' && (
                      <EightyNineDayCard
                        employee={currentEmp}
                        startDate={currentEmp.contractStartDate}
                        endDate={currentEmp.contractEndDate}
                      />
                    )}

                    {/* View Mode: Structured Particulars */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      {/* Personal & Demographic Card */}
                      <Card className="rounded-3xl border shadow-sm overflow-hidden">
                        <CardHeader className="bg-muted/30 pb-3 border-b">
                          <CardTitle className="text-sm font-black uppercase tracking-wider text-slate-900 flex items-center gap-2">
                            <User className="h-4 w-4 text-primary" /> Personal & Demographic
                          </CardTitle>
                        </CardHeader>
                        <CardContent className="p-5 space-y-3 text-xs">
                          <div className="flex justify-between py-1 border-b border-dashed">
                            <span className="text-muted-foreground font-semibold">Father's / Husband's Name</span>
                            <span className="font-bold text-slate-900">{currentEmp.fatherOrHusbandName || 'Not Recorded'}</span>
                          </div>

                          <div className="flex justify-between py-1 border-b border-dashed">
                            <span className="text-muted-foreground font-semibold">Mother's Name</span>
                            <span className="font-bold text-slate-900">{currentEmp.motherName || 'Not Recorded'}</span>
                          </div>

                          <div className="flex justify-between py-1 border-b border-dashed">
                            <span className="text-muted-foreground font-semibold">Date of Birth & Age</span>
                            <span className="font-bold text-slate-900">
                              {formatDateStr(currentEmp.dateOfBirth)} {employeeAge ? `(${employeeAge} yrs)` : ''}
                            </span>
                          </div>

                          <div className="flex justify-between py-1 border-b border-dashed">
                            <span className="text-muted-foreground font-semibold">Gender / Blood Group</span>
                            <span className="font-bold text-slate-900">
                              {currentEmp.gender || 'Male'} • {currentEmp.bloodGroup || 'N/A'}
                            </span>
                          </div>

                          <div className="flex justify-between py-1 border-b border-dashed">
                            <span className="text-muted-foreground font-semibold">Marital Status</span>
                            <span className="font-bold text-slate-900">{currentEmp.maritalStatus || 'Married'}</span>
                          </div>

                          <div className="flex justify-between py-1 border-b border-dashed">
                            <span className="text-muted-foreground font-semibold">Amritdhari Status (SGPC)</span>
                            <span className="font-bold text-indigo-700">
                              {currentEmp.amritdhariStatus || 'Non-Amritdhari'}
                            </span>
                          </div>

                          <div className="flex justify-between py-1 border-b border-dashed">
                            <span className="text-muted-foreground font-semibold">Aadhaar (UID) Number</span>
                            <span className="font-mono font-bold text-slate-900">
                              {currentEmp.aadhaarNumber ? currentEmp.aadhaarNumber.replace(/(\d{4})/g, '$1 ').trim() : 'Not Provided'}
                            </span>
                          </div>

                          <div className="flex justify-between py-1 border-b border-dashed">
                            <span className="text-muted-foreground font-semibold">Permanent PAN Card</span>
                            <span className="font-mono font-bold text-slate-900 uppercase">
                              {currentEmp.panNumber || 'Not Provided'}
                            </span>
                          </div>

                          <div className="flex justify-between py-1 border-b border-dashed">
                            <span className="text-muted-foreground font-semibold">Primary Mobile</span>
                            <span className="font-bold text-slate-900">{currentEmp.phoneNumber || 'N/A'}</span>
                          </div>

                          <div className="flex justify-between py-1 border-b border-dashed">
                            <span className="text-muted-foreground font-semibold">Emergency Contact</span>
                            <span className="font-bold text-slate-900">
                              {currentEmp.emergencyContact || 'N/A'} {currentEmp.emergencyPhone ? `(${currentEmp.emergencyPhone})` : ''}
                            </span>
                          </div>

                          <div className="pt-1">
                            <span className="text-muted-foreground font-semibold block text-[11px] mb-1">Permanent Residential Address:</span>
                            <p className="font-medium text-slate-800 bg-muted/20 p-2.5 rounded-xl text-[11px]">
                              {currentEmp.permanentAddress || 'Address on physical file'}
                            </p>
                          </div>
                        </CardContent>
                      </Card>

                      {/* Official Service & Academic Record Card */}
                      <div className="space-y-6">
                        <Card className="rounded-3xl border shadow-sm overflow-hidden">
                          <CardHeader className="bg-muted/30 pb-3 border-b">
                            <CardTitle className="text-sm font-black uppercase tracking-wider text-slate-900 flex items-center gap-2">
                              <Building2 className="h-4 w-4 text-indigo-600" /> Institutional Service Record
                            </CardTitle>
                          </CardHeader>
                          <CardContent className="p-5 space-y-3 text-xs">
                            <div className="flex justify-between py-1 border-b border-dashed">
                              <span className="text-muted-foreground font-semibold">Staff Index & ID</span>
                              <span className="font-bold text-slate-900">
                                {currentEmp.staffId || currentEmp.employeeId ? `${currentEmp.staffId || currentEmp.employeeId} • ` : ''}
                                Sr. #{currentEmp.srNo || 'N/A'} (Biometric: {currentEmp.biometricId || 'N/A'})
                              </span>
                            </div>

                            <div className="flex justify-between py-1 border-b border-dashed">
                              <span className="text-muted-foreground font-semibold">Contract Category</span>
                              <Badge variant="outline" className="font-bold uppercase text-[10px] bg-white">
                                {currentEmp.contractType || 'Regular'}
                              </Badge>
                            </div>

                            <div className="flex justify-between py-1 border-b border-dashed">
                              <span className="text-muted-foreground font-semibold">Appointment Order</span>
                              <span className="font-bold text-slate-900">
                                {currentEmp.appointmentOrderNo || 'N/A'} {currentEmp.appointmentOrderDate ? `(${formatDateStr(currentEmp.appointmentOrderDate)})` : ''}
                              </span>
                            </div>

                            <div className="flex justify-between py-1 border-b border-dashed">
                              <span className="text-muted-foreground font-semibold">Duty Joining Date</span>
                              <span className="font-bold text-slate-900">
                                {formatDateStr(currentEmp.joiningDate || currentEmp.appointmentDate)}
                              </span>
                            </div>

                            <div className="flex justify-between py-1 border-b border-dashed">
                              <span className="text-muted-foreground font-semibold">Confirmation Date</span>
                              <span className="font-bold text-slate-900">{formatDateStr(currentEmp.confirmationDate)}</span>
                            </div>

                            <div className="flex justify-between py-1 border-b border-dashed">
                              <span className="text-muted-foreground font-semibold">Superannuation / Retirement</span>
                              <span className="font-bold text-slate-900">{formatDateStr(currentEmp.retirementDate)}</span>
                            </div>

                            <div className="flex justify-between py-1">
                              <span className="text-muted-foreground font-semibold">Assigned Shift</span>
                              <span className="font-bold text-slate-900">{getShiftName(currentEmp.shiftId)}</span>
                            </div>
                          </CardContent>
                        </Card>

                        <Card className="rounded-3xl border shadow-sm overflow-hidden">
                          <CardHeader className="bg-muted/30 pb-3 border-b">
                            <CardTitle className="text-sm font-black uppercase tracking-wider text-slate-900 flex items-center gap-2">
                              <GraduationCap className="h-4 w-4 text-emerald-600" /> Academic & Professional Record
                            </CardTitle>
                          </CardHeader>
                          <CardContent className="p-5 space-y-2 text-xs">
                            <div className="flex justify-between py-1 border-b border-dashed">
                              <span className="text-muted-foreground font-semibold">Highest Qualification</span>
                              <span className="font-bold text-slate-900">{currentEmp.highestQualification || 'Not Specified'}</span>
                            </div>
                            <div className="pt-1">
                              <span className="text-muted-foreground font-semibold block text-[11px] mb-1">Details / University:</span>
                              <p className="font-medium text-slate-800 bg-emerald-50/50 border border-emerald-100 p-2.5 rounded-xl text-[11px]">
                                {currentEmp.qualificationDetails || 'Recorded on physical certificate files.'}
                              </p>
                            </div>
                          </CardContent>
                        </Card>
                      </div>
                    </div>
                  </>
                )}
              </TabsContent>

              {/* TAB 2: Salary Desk & Financial Integration */}
              <TabsContent value="salary-desk" className="space-y-6 m-0">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-indigo-50/50 p-6 rounded-3xl border border-indigo-100">
                  <div className="space-y-1">
                    <h3 className="text-lg font-black tracking-tight text-indigo-950 flex items-center gap-2">
                      <Landmark className="h-5 w-5 text-indigo-600" /> Salary Desk Bi-Directional Feed
                    </h3>
                    <p className="text-xs font-semibold text-indigo-700">
                      Live data synchronized with active payroll bills, EPF/ESI statutory contributions, and banking accounts.
                    </p>
                  </div>
                  <Button
                    onClick={handleFetchFromSalaryDesk}
                    disabled={isSyncing}
                    className="rounded-2xl font-black uppercase text-xs tracking-wider bg-indigo-600 hover:bg-indigo-700 text-white shadow-lg h-10 px-5 gap-2"
                  >
                    <RefreshCw className={`h-4 w-4 ${isSyncing ? 'animate-spin' : ''}`} />
                    <span>{isSyncing ? 'Synchronizing...' : 'Fetch Latest from Salary Desk'}</span>
                  </Button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* Master Configuration */}
                  <Card className="rounded-3xl border shadow-sm">
                    <CardHeader className="bg-muted/30 pb-3 border-b">
                      <CardTitle className="text-sm font-black uppercase tracking-wider text-slate-900 flex items-center gap-2">
                        <CreditCard className="h-4 w-4 text-primary" /> Active Banking & Statutory Matrix
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="p-5 space-y-3 text-xs">
                      <div className="flex justify-between py-1 border-b border-dashed">
                        <span className="text-muted-foreground font-semibold">Bank Name</span>
                        <span className="font-bold text-slate-900">{currentEmp.bankName || 'State Bank of India'}</span>
                      </div>

                      <div className="flex justify-between py-1 border-b border-dashed">
                        <span className="text-muted-foreground font-semibold">Bank Branch</span>
                        <span className="font-bold text-slate-900">{currentEmp.bankBranch || 'Main Branch'}</span>
                      </div>

                      <div className="flex justify-between py-1 border-b border-dashed">
                        <span className="text-muted-foreground font-semibold">Account Number</span>
                        <span className="font-mono font-bold text-slate-900">{currentEmp.accountNumber || 'Not Configured'}</span>
                      </div>

                      <div className="flex justify-between py-1 border-b border-dashed">
                        <span className="text-muted-foreground font-semibold">IFSC Code</span>
                        <span className="font-mono font-bold text-slate-900 uppercase">{currentEmp.ifscCode || 'Not Configured'}</span>
                      </div>

                      <div className="flex justify-between py-1 border-b border-dashed">
                        <span className="text-muted-foreground font-semibold">EPF UAN (Universal Account No)</span>
                        <span className="font-mono font-bold text-emerald-700">{currentEmp.epfUan || 'Not Assigned'}</span>
                      </div>

                      <div className="flex justify-between py-1 border-b border-dashed">
                        <span className="text-muted-foreground font-semibold">ESIC Insurance IP No</span>
                        <span className="font-mono font-bold text-slate-900">{currentEmp.esiNumber || 'Not Assigned'}</span>
                      </div>

                      <div className="flex justify-between py-1 border-b border-dashed">
                        <span className="text-muted-foreground font-semibold">Assigned Structure Rule</span>
                        <span className="font-bold text-slate-900">{activeStructure?.name || 'Flat Basic (No Custom Structure)'}</span>
                      </div>

                      <div className="flex justify-between py-1">
                        <span className="text-muted-foreground font-semibold">Calculation Basis</span>
                        <Badge variant="outline" className="font-bold text-[10px] bg-white">
                          {currentEmp.calculationSource || 'Basic Salary'}
                        </Badge>
                      </div>
                    </CardContent>
                  </Card>

                  {/* Latest Payroll Record on Salary Desk */}
                  <Card className="rounded-3xl border shadow-sm">
                    <CardHeader className="bg-muted/30 pb-3 border-b">
                      <div className="flex items-center justify-between">
                        <CardTitle className="text-sm font-black uppercase tracking-wider text-slate-900 flex items-center gap-2">
                          <Landmark className="h-4 w-4 text-emerald-600" /> Latest Processed Salary Bill
                        </CardTitle>
                        {latestSalary && (
                          <div className="flex items-center gap-1.5">
                            {latestSalary.isHistoricalImport ? (
                              <Badge className="bg-amber-100 text-amber-800 border-amber-300 text-[9px] font-black uppercase">
                                Historical Record
                              </Badge>
                            ) : null}
                            <Badge className="bg-primary/10 text-primary border-primary/20 text-[9px] font-black uppercase">
                              {format(new Date(latestSalary.year, (latestSalary.month || 1) - 1, 1), 'MMM yyyy')}
                            </Badge>
                          </div>
                        )}
                      </div>
                    </CardHeader>
                    <CardContent className="p-5 space-y-3 text-xs">
                      {latestSalary ? (
                        <>
                          <div className="flex justify-between py-1 border-b border-dashed">
                            <span className="text-muted-foreground font-semibold">Attendance & Payable Days</span>
                            <span className="font-bold text-slate-900">
                              {latestSalary.payableDays} of {latestSalary.totalDays} days (CL: {latestSalary.cl}, ML: {latestSalary.ml}, LWP: {latestSalary.lwp})
                            </span>
                          </div>

                          <div className="flex justify-between py-1 border-b border-dashed">
                            <span className="text-muted-foreground font-semibold">Basic / Base Rate</span>
                            <span className="font-bold text-slate-900">{currencyFormatter.format(latestSalary.baseAmount || latestSalary.basicSalary || 0)}</span>
                          </div>

                          <div className="flex justify-between py-1 border-b border-dashed">
                            <span className="text-muted-foreground font-semibold">HRA & DA Allowances</span>
                            <span className="font-bold text-slate-900">
                              HRA: {currencyFormatter.format(latestSalary.hra || 0)} • DA: {currencyFormatter.format(latestSalary.da || 0)}
                            </span>
                          </div>

                          <div className="flex justify-between py-1 border-b border-dashed">
                            <span className="text-muted-foreground font-semibold">Gross Salary</span>
                            <span className="font-black text-slate-900">{currencyFormatter.format(latestSalary.grossSalary || 0)}</span>
                          </div>

                          <div className="flex justify-between py-1 border-b border-dashed">
                            <span className="text-muted-foreground font-semibold">EPF (Employee / Employer)</span>
                            <span className="font-bold text-slate-900">
                              Emp: {currencyFormatter.format(latestSalary.epfDeduction || 0)} • Empr: {currencyFormatter.format(latestSalary.employerEpf || 0)}
                            </span>
                          </div>

                          <div className="flex justify-between py-1 border-b border-dashed">
                            <span className="text-muted-foreground font-semibold">ESI (Employee / Employer)</span>
                            <span className="font-bold text-slate-900">
                              Emp: {currencyFormatter.format(latestSalary.esiDeduction || 0)} • Empr: {currencyFormatter.format(latestSalary.employerEsi || 0)}
                            </span>
                          </div>

                          <div className="flex justify-between py-1 border-b border-dashed">
                            <span className="text-muted-foreground font-semibold">TDS / Recovery Deductions</span>
                            <span className="font-bold text-slate-900">
                              {currencyFormatter.format((latestSalary.tdsDeduction || 0) + (latestSalary.recovery || 0))}
                            </span>
                          </div>

                          <div className="flex justify-between py-1 bg-emerald-500/10 p-2 rounded-xl text-emerald-950 font-black">
                            <span className="text-xs">Net Disbursed Take-Home Pay</span>
                            <span className="text-sm font-black text-emerald-700">{currencyFormatter.format(latestSalary.netSalary || 0)}</span>
                          </div>
                        </>
                      ) : (
                        <div className="text-center py-8 space-y-2 text-muted-foreground">
                          <Clock className="h-8 w-8 mx-auto opacity-40" />
                          <p className="font-bold">No Processed Salaries on Record</p>
                          <p className="text-[11px]">Generate a salary bill for this branch to see historical disbursement feeds.</p>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                </div>

                {/* Salary History Table */}
                {employeeSalaries.length > 0 && (
                  <div className="space-y-3 pt-2">
                    <div className="flex items-center justify-between">
                      <h4 className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                        Salary Records & Historical Registry ({employeeSalaries.length})
                      </h4>
                      <div className="flex items-center gap-2">
                        {employeeSalaries.some(s => s.isHistoricalImport) && (
                          <Badge className="bg-amber-500/15 text-amber-800 border-amber-500/30 text-[9px] font-black uppercase">
                            Historical Records Present
                          </Badge>
                        )}
                      </div>
                    </div>
                    <div className="border rounded-2xl overflow-hidden bg-white shadow-sm max-h-[360px] overflow-y-auto">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-muted/50 text-[10px] font-black uppercase text-muted-foreground border-b sticky top-0 bg-slate-50 z-10">
                          <tr>
                            <th className="py-2.5 px-4">Period</th>
                            <th className="py-2.5 px-3">Days</th>
                            <th className="py-2.5 px-3">Basic Pay</th>
                            <th className="py-2.5 px-3">Gross</th>
                            <th className="py-2.5 px-3">EPF + ESI</th>
                            <th className="py-2.5 px-3">Net Disbursed</th>
                            <th className="py-2.5 px-3 text-right">Record Type & Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y">
                          {employeeSalaries.map((sal) => {
                            const isHistorical = sal.isHistoricalImport || sal.approvalStatus?.includes('Historical');
                            return (
                              <tr key={sal.id} className="hover:bg-muted/20 transition-colors">
                                <td className="py-2 px-4 font-bold text-slate-900">
                                  {format(new Date(sal.year, (sal.month || 1) - 1, 1), 'MMM yyyy')}
                                </td>
                                <td className="py-2 px-3 font-semibold">{sal.payableDays}/{sal.totalDays}</td>
                                <td className="py-2 px-3 font-semibold">{currencyFormatter.format(sal.baseAmount || sal.basicSalary || 0)}</td>
                                <td className="py-2 px-3 font-bold">{currencyFormatter.format(sal.grossSalary)}</td>
                                <td className="py-2 px-3">{currencyFormatter.format((sal.epfDeduction || 0) + (sal.esiDeduction || 0))}</td>
                                <td className="py-2 px-3 font-black text-emerald-700">{currencyFormatter.format(sal.netSalary)}</td>
                                <td className="py-2 px-3 text-right space-y-0.5">
                                  {isHistorical ? (
                                    <Badge className="bg-amber-100 text-amber-800 border-amber-300 text-[9px] font-black uppercase">
                                      Approved — Historical Import
                                    </Badge>
                                  ) : (
                                    <Badge variant="outline" className="text-[9px] font-black uppercase">
                                      {sal.status}
                                    </Badge>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </TabsContent>

              {/* TAB 3: Increment & Career Audit Timeline */}
              <TabsContent value="increments" className="space-y-6 m-0">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-base font-black text-slate-900">Career & Increment History</h3>
                    <p className="text-xs text-muted-foreground">Chronological audit of annual increments, promotions, and pay scale revisions.</p>
                  </div>
                  <AddIncrementDialog employee={currentEmp} />
                </div>

                {(currentEmp.increments || []).length === 0 ? (
                  <div className="text-center py-12 border-2 border-dashed rounded-3xl space-y-3 bg-muted/10">
                    <TrendingUp className="h-10 w-10 text-muted-foreground/40 mx-auto" />
                    <p className="text-xs font-black uppercase text-slate-800">No Increments Sanctioned Yet</p>
                    <p className="text-[11px] text-muted-foreground">Sanction an annual increment, DA revision, or promotion to record it here.</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {(currentEmp.increments || []).map((inc, i) => (
                      <Card key={inc.id || i} className="rounded-2xl border shadow-sm p-4">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              <Badge className="bg-amber-500/15 text-amber-800 border-amber-500/30 text-[9px] font-black uppercase">
                                {inc.category || 'Annual Increment'}
                              </Badge>
                              <span className="text-xs font-bold text-slate-900">
                                {currencyFormatter.format(inc.previousAmount)} → {currencyFormatter.format(inc.newAmount)}
                              </span>
                              <Badge variant="outline" className="text-[9px] font-bold">
                                {inc.type === 'increase' ? '+' : '-'}{inc.changeValue}{inc.changeType === 'percentage' ? '%' : ' INR'}
                              </Badge>
                            </div>
                            <p className="text-[11px] text-muted-foreground font-medium">
                              Effective: {formatDateStr(inc.effectiveDate || inc.date)} {inc.orderNumber ? `• Order: ${inc.orderNumber}` : ''}
                            </p>
                            {inc.remarks && (
                              <p className="text-[11px] text-slate-700 bg-muted/30 p-2 rounded-lg font-medium mt-1">
                                {inc.remarks}
                              </p>
                            )}
                          </div>
                          {inc.sanctionedBy && (
                            <div className="text-right text-[10px] text-muted-foreground">
                              Sanctioned by: <b className="text-slate-800">{inc.sanctionedBy}</b>
                            </div>
                          )}
                        </div>
                      </Card>
                    ))}
                  </div>
                )}
              </TabsContent>

              {/* TAB 4: Leave Ledger */}
              <TabsContent value="leaves" className="space-y-6 m-0">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="p-4 rounded-2xl bg-blue-50/50 border border-blue-100">
                    <p className="text-[10px] font-black uppercase text-blue-800">Casual Leave (CL)</p>
                    <p className="text-xl font-black text-blue-950 mt-1">
                      {approvedLeavesCount.cl} / {approvedLeavesCount.allowedCl}
                    </p>
                    <p className="text-[10px] text-blue-700 font-semibold mt-0.5">
                      Remaining: {approvedLeavesCount.remainingCl} days
                      {approvedLeavesCount.carriedForward > 0 && ` (+${approvedLeavesCount.carriedForward} c/f)`}
                    </p>
                  </div>

                  <div className="p-4 rounded-2xl bg-purple-50/50 border border-purple-100">
                    <p className="text-[10px] font-black uppercase text-purple-800">Medical Leave (ML)</p>
                    <p className="text-xl font-black text-purple-950 mt-1">
                      {approvedLeavesCount.ml} / {approvedLeavesCount.allowedMl}
                    </p>
                    <p className="text-[10px] text-purple-700 font-semibold mt-0.5">
                      Remaining: {approvedLeavesCount.remainingMl} days
                    </p>
                  </div>

                  <div className="p-4 rounded-2xl bg-amber-50/50 border border-amber-100">
                    <p className="text-[10px] font-black uppercase text-amber-800">Leave Without Pay (LWP)</p>
                    <p className="text-xl font-black text-amber-950 mt-1">
                      {approvedLeavesCount.lwp} days
                    </p>
                    <p className="text-[10px] text-amber-700 font-semibold mt-0.5">Deducted from payroll</p>
                  </div>
                </div>

                <div className="space-y-3">
                  <h4 className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                    Leave Request Applications ({employeeLeaves.length})
                  </h4>
                  {employeeLeaves.length === 0 ? (
                    <p className="text-xs text-muted-foreground italic">No leave applications submitted.</p>
                  ) : (
                    <div className="space-y-2">
                      {employeeLeaves.map((l) => (
                        <div key={l.id} className="p-3 rounded-xl border bg-white flex items-center justify-between text-xs">
                          <div>
                            <span className="font-bold text-slate-900">{l.type} Leave</span>: {formatDateStr(l.startDate)} to {formatDateStr(l.endDate)}
                            <p className="text-[11px] text-muted-foreground">{l.reason || 'Personal reasons'}</p>
                          </div>
                          <Badge
                            className={`text-[9px] font-black uppercase ${
                              l.status === 'Approved'
                                ? 'bg-emerald-500/15 text-emerald-700'
                                : l.status === 'Rejected'
                                ? 'bg-destructive/15 text-destructive'
                                : 'bg-amber-500/15 text-amber-700'
                            }`}
                          >
                            {l.status}
                          </Badge>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </TabsContent>

              {/* TAB 5: Credentials & Documents */}
              <TabsContent value="documents" className="space-y-6 m-0">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-base font-black text-slate-900">Mandatory Document Dossier Checklist</h3>
                    <p className="text-xs text-muted-foreground">Essential institutional compliance credentials as per SGPC guidelines.</p>
                  </div>
                  <UploadStaffDocumentDialog
                    preselectedEmployeeId={currentEmp.id}
                    trigger={
                      <Button size="sm" className="rounded-xl font-bold text-xs gap-1.5 bg-primary text-white">
                        <PlusCircle className="h-3.5 w-3.5" />
                        <span>Upload File</span>
                      </Button>
                    }
                  />
                </div>

                {/* Institutional Checklist Matrix */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {SGPC_ESSENTIAL_DOCS.map((item) => {
                    const Icon = item.icon;
                    const found = employeeDocs.find((d) => d.documentType === item.type);
                    const isVerified = found?.status === 'Verified';
                    const isPending = found?.status === 'Pending';
                    const isRejected = found?.status === 'Rejected';

                    return (
                      <div
                        key={item.name}
                        className={`p-3 rounded-2xl border text-xs flex items-center justify-between gap-2 ${
                          isVerified
                            ? 'bg-emerald-500/10 border-emerald-500/30'
                            : isPending
                            ? 'bg-amber-500/10 border-amber-500/30'
                            : isRejected
                            ? 'bg-destructive/10 border-destructive/30'
                            : 'bg-muted/30 border-dashed opacity-60'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
                          <span className="font-bold text-[11px] truncate">{item.name}</span>
                        </div>
                        <div>
                          {isVerified ? (
                            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                          ) : isPending ? (
                            <Clock className="h-4 w-4 text-amber-500 shrink-0" />
                          ) : isRejected ? (
                            <XCircle className="h-4 w-4 text-destructive shrink-0" />
                          ) : (
                            <span className="text-[9px] font-bold text-muted-foreground">Missing</span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Uploaded File List */}
                <div className="space-y-3 pt-2">
                  <h4 className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                    Uploaded Files ({employeeDocs.length})
                  </h4>

                  {employeeDocs.length === 0 ? (
                    <div className="text-center py-8 border-2 border-dashed rounded-3xl bg-muted/10 space-y-2">
                      <FileText className="h-8 w-8 text-muted-foreground/40 mx-auto" />
                      <p className="text-xs font-bold text-slate-800">No documents uploaded yet</p>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {employeeDocs.map((doc) => (
                        <div
                          key={doc.id}
                          className="p-3.5 rounded-2xl border bg-white flex items-center justify-between gap-3 shadow-sm hover:bg-muted/20 transition-all"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="h-9 w-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                              <FileText className="h-4 w-4" />
                            </div>
                            <div className="min-w-0">
                              <p className="font-bold text-xs text-slate-900 truncate">{doc.documentTitle}</p>
                              <p className="text-[10px] text-muted-foreground">
                                {doc.documentType} • Uploaded {formatDateStr(doc.uploadedAt)}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <Badge
                              className={`text-[9px] font-black uppercase ${
                                doc.status === 'Verified'
                                  ? 'bg-emerald-500/15 text-emerald-700'
                                  : doc.status === 'Rejected'
                                  ? 'bg-destructive/15 text-destructive'
                                  : 'bg-amber-500/15 text-amber-700'
                              }`}
                            >
                              {doc.status}
                            </Badge>

                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => {
                                setSelectedDoc(doc);
                                setPreviewOpen(true);
                              }}
                              className="rounded-xl font-bold text-xs gap-1 h-8 px-2.5"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              <span>Inspect</span>
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </TabsContent>
            </div>
          </Tabs>
        </DialogContent>
      </Dialog>

      {/* Document Inspector Preview */}
      <StaffDocumentPreviewDialog
        document={selectedDoc}
        open={previewOpen}
        onOpenChange={setPreviewOpen}
      />
    </>
  );
}
