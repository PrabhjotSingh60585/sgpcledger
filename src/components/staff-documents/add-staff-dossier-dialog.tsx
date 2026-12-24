'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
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
import { Checkbox } from '@/components/ui/checkbox';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  User,
  Camera,
  Upload,
  X,
  Phone,
  Mail,
  MapPin,
  ShieldCheck,
  Briefcase,
  GraduationCap,
  Sparkles,
  AlertTriangle,
  PlusCircle,
  CheckCircle2,
  FileCheck,
  Save,
  Send,
  Building,
  DollarSign,
  Crop,
  Check,
  UserCheck,
  Truck,
  Bus,
  Trash2,
  Plus,
} from 'lucide-react';
import { v4 as uuidv4 } from 'uuid';
import { DesignationSelect } from '@/components/common/designation-select';
import { ContractTypeSelect } from '@/components/common/contract-type-select';
import { EightyNineDayCard } from '@/components/salary/eighty-nine-day-card';
import { calculate89DayEndDate } from '@/lib/eighty-nine-days';
import { DEFAULT_ACADEMIC_SUBJECTS } from '@/lib/academic-subjects';
import { useAuth } from '@/firebase/provider';
import type { Employee, VanDetail } from '@/lib/types';
import Image from 'next/image';

const COMMON_SCHOOL_DESIGNATIONS = [
  'Principal',
  'Vice Principal',
  'Headmaster / Headmistress',
  'PGT - Punjabi',
  'PGT - English',
  'PGT - Mathematics',
  'PGT - Physics',
  'PGT - Chemistry',
  'PGT - Biology',
  'PGT - Computer Science',
  'PGT - Economics',
  'PGT - Commerce',
  'PGT - History',
  'PGT - Political Science',
  'TGT - Science',
  'TGT - Mathematics',
  'TGT - English',
  'TGT - Social Studies',
  'TGT - Punjabi',
  'TGT - Hindi',
  'PRT - Primary Teacher',
  'Nursery Teacher / NTT',
  'DPE / Physical Education Teacher',
  'Art & Craft Teacher',
  'Music Teacher / Vocalist',
  'Librarian',
  'Lab Assistant / Attendant',
  'Accountant / Cashier',
  'Clerk / Office Assistant',
  'Storekeeper',
  'Bus / Van Driver',
  'Security Guard / Peon',
  'Other',
];

interface AddStaffDossierDialogProps {
  employeeToEdit?: Employee | null;
  trigger?: React.ReactNode;
  onSuccess?: (employee: Employee) => void;
  isSelfService?: boolean;
}

export function AddStaffDossierDialog({ employeeToEdit, trigger, onSuccess, isSelfService = false }: AddStaffDossierDialogProps) {
  const { employees, addEmployeesBatch, updateEmployee, employeeGroups, salaryStructures, shifts, roles, vehicles, parties, currentUser, currentUserProfile, currentBranchId } = useData();
  const auth = useAuth();
  const { toast } = useToast();

  const [open, setOpen] = React.useState(false);
  const [isSaving, setIsSaving] = React.useState(false);
  const [isSubmittingReview, setIsSubmittingReview] = React.useState(false);
  const [academicSubjectOptions, setAcademicSubjectOptions] = React.useState<string[]>(DEFAULT_ACADEMIC_SUBJECTS.map(subject => subject.name));
  const [isLoadingAcademicSubjects, setIsLoadingAcademicSubjects] = React.useState(false);
  const subjectBranchId = currentBranchId || currentUserProfile?.branchId || 'main_branch';

  React.useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const loadSubjects = async () => {
      setIsLoadingAcademicSubjects(true);
      try {
        const token = await (auth?.currentUser || currentUser)?.getIdToken?.();
        const response = await fetch(`/api/academics/records?module=subjects&branchId=${encodeURIComponent(subjectBranchId)}`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        const data = await response.json();
        if (!response.ok || !data.success) throw new Error(data.error || 'Unable to load ERP academic subjects.');
        const names: string[] = [...new Set<string>((data.records || []).filter((subject: any) => subject.isActive !== false).map((subject: any) => String(subject.name || '').trim()).filter(Boolean))];
        if (!cancelled) setAcademicSubjectOptions(names.length ? names : DEFAULT_ACADEMIC_SUBJECTS.map(subject => subject.name));
      } catch (error) {
        console.warn('Using the shared academic subject defaults:', error);
      } finally {
        if (!cancelled) setIsLoadingAcademicSubjects(false);
      }
    };
    void loadSubjects();
    return () => { cancelled = true; };
  }, [open, subjectBranchId, auth, currentUser]);

  // Photo state
  const [photoUrl, setPhotoUrl] = React.useState<string>('');
  const [isCropped, setIsCropped] = React.useState<boolean>(false);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  // Listen for global keyboard shortcut event (e.g. Ctrl+K)
  React.useEffect(() => {
    const handleOpenFromShortcut = () => {
      setOpen(true);
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('sgpc-open-staff-profile-update', handleOpenFromShortcut);
    }
    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('sgpc-open-staff-profile-update', handleOpenFromShortcut);
      }
    };
  }, []);

  // Form states
  const [formData, setFormData] = React.useState({
    // Personal Details
    staffId: '',
    salutation: 'Mr.',
    firstName: '',
    middleName: '',
    lastName: '',
    fatherOrHusbandName: '',
    motherName: '',
    spouseName: '',
    gender: 'Male' as 'Male' | 'Female' | 'Other',
    dateOfBirth: '',
    maritalStatus: 'Married' as 'Single' | 'Married' | 'Widowed' | 'Divorced',
    bloodGroup: '',
    nationality: 'Indian',
    socialCategory: 'General' as 'General' | 'SC' | 'ST' | 'OBC' | 'EWS' | 'Other',
    differentlyAbled: 'No' as 'No' | 'Yes',
    amritdhariStatus: 'Non-Amritdhari' as 'Amritdhari' | 'Non-Amritdhari' | 'Sehajdhari',

    // Contact Details
    phoneNumber: '',
    alternateMobile: '',
    contactDate: '',
    personalEmail: '',
    officialEmail: '',
    currentAddress: '',
    permanentAddress: '',
    emergencyContact: '',
    emergencyPhone: '',

    // Identity Details
    aadhaarNumber: '',
    panNumber: '',

    // Service Lifecycle & Status
    status: 'Active' as 'Active' | 'Inactive' | 'Resigned' | 'Service Completed' | 'Terminated',
    serviceCompletionDate: '',
    statusRemarks: '',

    // Employment & Assignment
    facultyType: 'Teaching' as 'Teaching' | 'Non-Teaching' | 'Administrative' | 'Support' | 'Driver',
    appointmentType: 'Regular' as 'Regular' | 'Contract' | 'Adhoc' | 'Part-Time' | '89 Days' | 'Guest' | 'Temporary',
    contractStartDate: new Date().toISOString().split('T')[0],
    contractEndDate: calculate89DayEndDate(new Date()),
    employmentNature: 'Permanent' as 'Permanent' | 'Probation' | 'Temporary' | 'Contractual' | 'Tenure',
    joiningDate: new Date().toISOString().split('T')[0],
    confirmationDate: '',
    retirementDate: '',
    appointmentOrderNo: '',
    appointmentOrderDate: '',
    department: '',
    schoolDesignation: '',
    customDesignation: '',
    subjects: [] as string[],
    primarySubject: '',

    // Driver & Van Assignment
    isDriver: false,
    drivingLicenseNumber: '',
    assignedVehicleId: '',
    assignedVehicleRegistration: '',
    assignedVehicleModel: '',
    assignedRoute: '',

    // Qualification & Experience
    highestQualification: '',
    qualificationDetails: '',
    previousExperience: '',
    remarks: '',

    // Financial & Institutional Defaults
    groupId: 'none',
    shiftId: 'none',
    salaryStructureId: 'none',
    salaryStructureEffectiveDate: '',
    calculationSource: 'Basic Salary' as 'Basic Salary' | 'Daily Wage' | 'Monthly Rent' | 'Gross Salary' | 'Part-time',
    contractorId: 'none',
    amount: 0,
    payScaleName: '',
    grade: '',
    biometricId: '',
    accountNumber: '',
    ifscCode: '',
    bankName: 'State Bank of India',
    bankBranch: '',
    epfUan: '',
    esiNumber: '',
    allowedCL: 12,
    allowedML: 10,
    allowedOtherLeaves: 0,
  });

  const [fleet, setFleet] = React.useState<VanDetail[]>([]);
  const [selectedExistingEmpId, setSelectedExistingEmpId] = React.useState<string>('new');

  const nextSrNo = React.useMemo(() => {
    if (employeeToEdit?.srNo) return employeeToEdit.srNo;
    if (!employees || employees.length === 0) return 1;
    return Math.max(...employees.map(e => e.srNo || 0)) + 1;
  }, [employees, employeeToEdit]);

  const populateFormFromEmployee = React.useCallback((emp: Employee) => {
    setFleet(emp.fleet || []);
    let fName = emp.firstName || '';
    let lName = emp.lastName || '';
    let mName = emp.middleName || '';
    if (!fName && emp.name) {
      const parts = emp.name.split(' ');
      fName = parts[0] || '';
      if (parts.length > 2) {
        mName = parts.slice(1, -1).join(' ');
        lName = parts[parts.length - 1];
      } else if (parts.length === 2) {
        lName = parts[1];
      }
    }

    setFormData({
      staffId: emp.staffId || emp.employeeId || '',
      salutation: (emp.title as any) || 'Mr.',
      firstName: fName,
      middleName: mName,
      lastName: lName,
      fatherOrHusbandName: emp.fatherOrHusbandName || '',
      motherName: emp.motherName || '',
      spouseName: emp.spouseName || '',
      gender: emp.gender || 'Male',
      dateOfBirth: emp.dateOfBirth ? emp.dateOfBirth.split('T')[0] : '',
      maritalStatus: emp.maritalStatus || 'Married',
      bloodGroup: emp.bloodGroup || '',
      nationality: emp.nationality || 'Indian',
      socialCategory: emp.socialCategory || 'General',
      differentlyAbled: emp.differentlyAbled || 'No',
      amritdhariStatus: emp.amritdhariStatus || 'Non-Amritdhari',

      phoneNumber: emp.phoneNumber || emp.phone || emp.mobileNumber || '',
      alternateMobile: emp.alternateMobile || '',
      contactDate: emp.contactDate ? emp.contactDate.split('T')[0] : '',
      personalEmail: emp.personalEmail || emp.email || '',
      officialEmail: emp.officialEmail || '',
      currentAddress: emp.currentAddress || '',
      permanentAddress: emp.permanentAddress || '',
      emergencyContact: emp.emergencyContact || '',
      emergencyPhone: emp.emergencyPhone || '',

      aadhaarNumber: emp.aadhaarNumber || '',
      panNumber: emp.panNumber || '',

      status: (emp.status as any) || 'Active',
      serviceCompletionDate: emp.serviceCompletionDate ? emp.serviceCompletionDate.split('T')[0] : '',
      statusRemarks: emp.statusRemarks || '',
      facultyType: (emp.facultyType as any) || (emp.isDriver || emp.designation?.toLowerCase().includes('driver') ? 'Driver' : (emp.subjects && emp.subjects.length > 0 ? 'Teaching' : (emp.facultyType || 'Teaching'))),
      appointmentType: (emp.appointmentType as any) || (emp.contractType as any) || 'Regular',
      contractStartDate: emp.contractStartDate ? emp.contractStartDate.split('T')[0] : '',
      contractEndDate: emp.contractEndDate ? emp.contractEndDate.split('T')[0] : '',
      employmentNature: emp.employmentNature || 'Permanent',
      joiningDate: emp.joiningDate ? emp.joiningDate.split('T')[0] : (emp.appointmentDate ? emp.appointmentDate.split('T')[0] : ''),
      confirmationDate: emp.confirmationDate ? emp.confirmationDate.split('T')[0] : '',
      retirementDate: emp.retirementDate ? emp.retirementDate.split('T')[0] : '',
      appointmentOrderNo: emp.appointmentOrderNo || '',
      appointmentOrderDate: emp.appointmentOrderDate ? emp.appointmentOrderDate.split('T')[0] : '',
      department: emp.department || '',
      schoolDesignation: emp.designation || '',
      customDesignation: '',
      subjects: Array.isArray(emp.subjects) ? emp.subjects : [],
      primarySubject: emp.primarySubject || (Array.isArray(emp.subjects) && emp.subjects.length > 0 ? emp.subjects[0] : ''),

      isDriver: !!(emp.isDriver || emp.facultyType === 'Driver' || emp.designation?.toLowerCase().includes('driver')),
      drivingLicenseNumber: emp.drivingLicenseNumber || '',
      assignedVehicleId: emp.assignedVehicleId || '',
      assignedVehicleRegistration: emp.assignedVehicleRegistration || '',
      assignedVehicleModel: emp.assignedVehicleModel || '',
      assignedRoute: emp.assignedRoute || '',

      highestQualification: emp.highestQualification || '',
      qualificationDetails: emp.qualificationDetails || '',
      previousExperience: emp.previousExperience || '',
      remarks: emp.remarks || emp.description || '',

      groupId: emp.groupId || 'none',
      shiftId: emp.shiftId || 'none',
      salaryStructureId: emp.salaryStructureId || 'none',
      salaryStructureEffectiveDate: emp.salaryStructureEffectiveDate ? emp.salaryStructureEffectiveDate.split('T')[0] : '',
      calculationSource: (emp.calculationSource as any) || 'Basic Salary',
      contractorId: emp.contractorId || 'none',
      amount: emp.amount || 0,
      payScaleName: emp.payScaleName || '',
      grade: emp.grade || '',
      biometricId: emp.biometricId || '',
      accountNumber: emp.accountNumber || '',
      ifscCode: emp.ifscCode || '',
      bankName: emp.bankName || 'State Bank of India',
      bankBranch: emp.bankBranch || '',
      epfUan: emp.epfUan || '',
      esiNumber: emp.esiNumber || '',
      allowedCL: emp.allowedCL ?? 12,
      allowedML: emp.allowedML ?? 10,
      allowedOtherLeaves: emp.allowedOtherLeaves ?? 0,
    });
    setPhotoUrl(emp.photoUrl || '');
    setIsCropped(!!emp.photoUrl);
  }, []);

  // Sync when editing an existing employee
  React.useEffect(() => {
    if (open) {
      if (employeeToEdit) {
        setSelectedExistingEmpId(employeeToEdit.id);
        populateFormFromEmployee(employeeToEdit);
      } else {
        setSelectedExistingEmpId('new');
        // Reset form for fresh entry
        setFormData({
          staffId: '',
          salutation: 'Mr.',
          firstName: '',
          middleName: '',
          lastName: '',
          fatherOrHusbandName: '',
          motherName: '',
          spouseName: '',
          gender: 'Male',
          dateOfBirth: '',
          maritalStatus: 'Married',
          bloodGroup: '',
          nationality: 'Indian',
          socialCategory: 'General',
          differentlyAbled: 'No',
          amritdhariStatus: 'Non-Amritdhari',
          status: 'Active',
          serviceCompletionDate: '',
          statusRemarks: '',
          contractorId: 'none',

          phoneNumber: '',
          alternateMobile: '',
          contactDate: '',
          personalEmail: '',
          officialEmail: '',
          currentAddress: '',
          permanentAddress: '',
          emergencyContact: '',
          emergencyPhone: '',

          aadhaarNumber: '',
          panNumber: '',

          facultyType: 'Teaching',
          appointmentType: 'Regular',
          contractStartDate: new Date().toISOString().split('T')[0],
          contractEndDate: calculate89DayEndDate(new Date()),
          employmentNature: 'Permanent',
          joiningDate: new Date().toISOString().split('T')[0],
          confirmationDate: '',
          retirementDate: '',
          appointmentOrderNo: '',
          appointmentOrderDate: '',
          department: '',
          schoolDesignation: '',
          customDesignation: '',
          subjects: [],
          primarySubject: '',

          isDriver: false,
          drivingLicenseNumber: '',
          assignedVehicleId: '',
          assignedVehicleRegistration: '',
          assignedVehicleModel: '',
          assignedRoute: '',

          highestQualification: '',
          qualificationDetails: '',
          previousExperience: '',
          remarks: '',

          groupId: 'none',
          shiftId: 'none',
          salaryStructureId: 'none',
          salaryStructureEffectiveDate: '',
          calculationSource: 'Basic Salary',
          amount: 0,
          payScaleName: '',
          grade: '',
          biometricId: '',
          accountNumber: '',
          ifscCode: '',
          bankName: 'State Bank of India',
          bankBranch: '',
          epfUan: '',
          esiNumber: '',
          allowedCL: 12,
          allowedML: 10,
          allowedOtherLeaves: 0,
        });
        setPhotoUrl('');
        setIsCropped(false);
      }
    }
  }, [open, employeeToEdit, populateFormFromEmployee]);

  const handleSelectExistingEmp = (empId: string) => {
    setSelectedExistingEmpId(empId);
    if (empId === 'new') {
      setFormData({
        staffId: '',
        salutation: 'Mr.',
        firstName: '',
        middleName: '',
        lastName: '',
        fatherOrHusbandName: '',
        motherName: '',
        spouseName: '',
        gender: 'Male',
        dateOfBirth: '',
        maritalStatus: 'Married',
        bloodGroup: '',
        nationality: 'Indian',
        socialCategory: 'General',
        differentlyAbled: 'No',
        amritdhariStatus: 'Non-Amritdhari',
        status: 'Active',
        serviceCompletionDate: '',
        statusRemarks: '',
        contractorId: 'none',

        phoneNumber: '',
        alternateMobile: '',
        contactDate: '',
        personalEmail: '',
        officialEmail: '',
        currentAddress: '',
        permanentAddress: '',
        emergencyContact: '',
        emergencyPhone: '',

        aadhaarNumber: '',
        panNumber: '',

        facultyType: 'Teaching',
        appointmentType: 'Regular',
        contractStartDate: new Date().toISOString().split('T')[0],
        contractEndDate: calculate89DayEndDate(new Date()),
        employmentNature: 'Permanent',
        joiningDate: new Date().toISOString().split('T')[0],
        confirmationDate: '',
        retirementDate: '',
        appointmentOrderNo: '',
        appointmentOrderDate: '',
        department: '',
        schoolDesignation: '',
        customDesignation: '',
        subjects: [],
        primarySubject: '',

        isDriver: false,
        drivingLicenseNumber: '',
        assignedVehicleId: '',
        assignedVehicleRegistration: '',
        assignedVehicleModel: '',
        assignedRoute: '',

        highestQualification: '',
        qualificationDetails: '',
        previousExperience: '',
        remarks: '',

        groupId: 'none',
        shiftId: 'none',
        salaryStructureId: 'none',
        salaryStructureEffectiveDate: '',
        calculationSource: 'Basic Salary',
        amount: 0,
        payScaleName: '',
        grade: '',
        biometricId: '',
        accountNumber: '',
        ifscCode: '',
        bankName: 'State Bank of India',
        bankBranch: '',
        epfUan: '',
        esiNumber: '',
        allowedCL: 12,
        allowedML: 10,
        allowedOtherLeaves: 0,
      });
      setPhotoUrl('');
      setIsCropped(false);
    } else {
      const target = (employees || []).find((e) => e.id === empId);
      if (target) {
        populateFormFromEmployee(target);
        toast({
          title: 'Existing Staff Record Loaded',
          description: `Loaded existing details for ${target.name}. Dossier and previous salary drafts will be preserved.`,
        });
      }
    }
  };

  // Handle Photo selection & crop
  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      toast({
        variant: 'destructive',
        title: 'Invalid File',
        description: 'Please select an image file (JPEG, PNG, WebP).',
      });
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const result = event.target?.result as string;
      setPhotoUrl(result);
      setIsCropped(true);
      toast({
        title: 'Photograph Loaded',
        description: 'Photograph ready for staff dossier profile.',
      });
    };
    reader.readAsDataURL(file);
  };

  const handleRemovePhoto = () => {
    setPhotoUrl('');
    setIsCropped(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  // Subject toggle handler
  const handleSubjectToggle = (subject: string) => {
    const current = [...formData.subjects];
    const index = current.indexOf(subject);
    let updated: string[];

    if (index > -1) {
      updated = current.filter(s => s !== subject);
    } else {
      updated = [...current, subject];
    }

    // Auto-set primary subject if not set or if current primary was removed
    let newPrimary = formData.primarySubject;
    if (updated.length > 0) {
      if (!newPrimary || !updated.includes(newPrimary)) {
        newPrimary = updated[0];
      }
    } else {
      newPrimary = '';
    }

    setFormData({
      ...formData,
      subjects: updated,
      primarySubject: newPrimary,
    });
  };

  // Build composite full name
  const constructFullName = () => {
    const parts = [formData.firstName.trim(), formData.middleName.trim(), formData.lastName.trim()].filter(Boolean);
    return parts.join(' ');
  };

  // Validate form - ONLY salary details & biometric ID are mandatory as per norms
  const validateForm = () => {
    if (!formData.firstName.trim()) {
      toast({ variant: 'destructive', title: 'Missing Staff Name', description: 'Staff name is required.' });
      return false;
    }
    // In self-service mode, biometricId and amount can be preserved from existing roster profile
    const effectiveBiometric = formData.biometricId?.trim() || employeeToEdit?.biometricId;
    if (!isSelfService && !effectiveBiometric) {
      toast({ variant: 'destructive', title: 'Missing Biometric ID', description: 'Biometric Machine Log ID is mandatory for all staff.' });
      return false;
    }
    const effectiveAmount = Number(formData.amount) || Number(employeeToEdit?.amount) || 0;
    if (!isSelfService && effectiveAmount <= 0) {
      toast({ variant: 'destructive', title: 'Missing Salary Details', description: 'Salary Base Rate / Amount is mandatory for all staff.' });
      return false;
    }
    return true;
  };

  // Save handler (Draft / Active Save)
  const handleSaveProfile = async (asReview = false) => {
    if (!validateForm()) return;

    if (asReview) {
      setIsSubmittingReview(true);
    } else {
      setIsSaving(true);
    }

    try {
      const finalFullName = constructFullName();
      const finalDesignation = (formData.schoolDesignation || formData.customDesignation || '').trim();

      // Find if employee already exists by ID, exact name, Aadhaar, or phone
      const matchedEmp = employeeToEdit || 
        (selectedExistingEmpId !== 'new' ? (employees || []).find((e) => e.id === selectedExistingEmpId) : null) ||
        (employees || []).find((e) => 
          (e.name && e.name.trim().toLowerCase() === finalFullName.toLowerCase()) ||
          (formData.aadhaarNumber && e.aadhaarNumber && e.aadhaarNumber.trim() === formData.aadhaarNumber.trim()) ||
          (formData.phoneNumber && e.phoneNumber && e.phoneNumber.trim() === formData.phoneNumber.trim())
        );

      const employeePayload: Partial<Employee> = {
        staffId: formData.staffId?.trim() || matchedEmp?.staffId || matchedEmp?.employeeId || undefined,
        employeeId: formData.staffId?.trim() || matchedEmp?.employeeId || matchedEmp?.staffId || undefined,
        srNo: matchedEmp?.srNo || nextSrNo,
        title: formData.salutation as any,
        name: finalFullName,
        firstName: formData.firstName.trim(),
        middleName: formData.middleName.trim() || undefined,
        lastName: formData.lastName.trim(),
        fatherOrHusbandName: formData.fatherOrHusbandName.trim(),
        motherName: formData.motherName.trim(),
        spouseName: formData.spouseName.trim() || undefined,
        gender: formData.gender,
        dateOfBirth: formData.dateOfBirth ? new Date(formData.dateOfBirth).toISOString() : undefined,
        maritalStatus: formData.maritalStatus,
        bloodGroup: formData.bloodGroup.trim() || undefined,
        nationality: formData.nationality.trim() || 'Indian',
        socialCategory: formData.socialCategory,
        differentlyAbled: formData.differentlyAbled,
        amritdhariStatus: formData.amritdhariStatus,

        phoneNumber: formData.phoneNumber.trim(),
        alternateMobile: formData.alternateMobile.trim() || undefined,
        contactDate: formData.contactDate ? new Date(formData.contactDate).toISOString() : undefined,
        personalEmail: formData.personalEmail.trim() || undefined,
        officialEmail: formData.officialEmail.trim() || undefined,
        currentAddress: formData.currentAddress.trim() || undefined,
        permanentAddress: formData.permanentAddress.trim() || undefined,
        emergencyContact: formData.emergencyContact.trim() || undefined,
        emergencyPhone: formData.emergencyPhone.trim() || undefined,

        aadhaarNumber: formData.aadhaarNumber.trim() || undefined,
        panNumber: formData.panNumber.trim() ? formData.panNumber.trim().toUpperCase() : undefined,

        status: formData.status,
        serviceCompletionDate: formData.serviceCompletionDate ? new Date(formData.serviceCompletionDate).toISOString() : undefined,
        statusRemarks: formData.statusRemarks.trim() || undefined,
        facultyType: formData.facultyType,
        employeeCategory: formData.facultyType === 'Teaching' ? 'Teaching' : (formData.facultyType === 'Non-Teaching' ? 'Non-Teaching' : formData.facultyType),
        category: formData.facultyType === 'Teaching' ? 'Teaching' : (formData.facultyType === 'Non-Teaching' ? 'Non-Teaching' : formData.facultyType),
        staffCategory: formData.facultyType === 'Teaching' ? 'Teaching' : (formData.facultyType === 'Non-Teaching' ? 'Non-Teaching' : formData.facultyType),
        isTeacher: formData.facultyType === 'Teaching',
        appointmentType: formData.appointmentType,
        contractType: formData.appointmentType as any,
        contractStartDate: formData.contractStartDate ? new Date(formData.contractStartDate).toISOString() : undefined,
        contractEndDate: formData.contractEndDate ? new Date(formData.contractEndDate).toISOString() : undefined,
        employmentNature: formData.employmentNature,
        joiningDate: formData.joiningDate ? new Date(formData.joiningDate).toISOString() : undefined,
        confirmationDate: formData.confirmationDate ? new Date(formData.confirmationDate).toISOString() : undefined,
        retirementDate: formData.retirementDate ? new Date(formData.retirementDate).toISOString() : undefined,
        appointmentOrderNo: formData.appointmentOrderNo.trim() || undefined,
        appointmentOrderDate: formData.appointmentOrderDate ? new Date(formData.appointmentOrderDate).toISOString() : undefined,
        appointmentDate: formData.joiningDate ? new Date(formData.joiningDate).toISOString() : (matchedEmp?.appointmentDate || undefined),
        designation: finalDesignation,
        department: formData.department.trim() || undefined,
        subjects: formData.facultyType === 'Teaching' ? formData.subjects : [],
        primarySubject: formData.facultyType === 'Teaching' ? (formData.primarySubject || (formData.subjects[0] || undefined)) : undefined,

        isDriver: formData.facultyType === 'Driver' || formData.isDriver || finalDesignation.toLowerCase().includes('driver'),
        drivingLicenseNumber: formData.drivingLicenseNumber?.trim() || undefined,
        assignedVehicleId: formData.assignedVehicleId || undefined,
        assignedVehicleRegistration: formData.assignedVehicleRegistration?.trim() || undefined,
        assignedVehicleModel: formData.assignedVehicleModel?.trim() || undefined,
        assignedRoute: formData.assignedRoute?.trim() || undefined,

        highestQualification: formData.highestQualification.trim() || undefined,
        qualificationDetails: formData.qualificationDetails.trim() || undefined,
        previousExperience: formData.previousExperience.trim() || undefined,
        remarks: formData.remarks.trim() || undefined,
        description: formData.remarks.trim() || undefined,

        photoUrl: photoUrl || undefined,
        dossierStatus: asReview ? 'Submitted' : (matchedEmp?.dossierStatus || 'Draft'),
        calculationSource: formData.calculationSource || matchedEmp?.calculationSource || 'Basic Salary',
        contractorId: formData.contractorId !== 'none' ? formData.contractorId : (matchedEmp?.contractorId || undefined),
        amount: Number(formData.amount) > 0 ? Number(formData.amount) : (matchedEmp?.amount || 0),
        payScaleName: formData.payScaleName.trim() || matchedEmp?.payScaleName || undefined,
        grade: formData.grade.trim() || matchedEmp?.grade || undefined,
        groupId: formData.groupId !== 'none' ? formData.groupId : (matchedEmp?.groupId || undefined),
        shiftId: formData.shiftId !== 'none' ? formData.shiftId : (matchedEmp?.shiftId || undefined),
        salaryStructureId: formData.salaryStructureId !== 'none' ? formData.salaryStructureId : (matchedEmp?.salaryStructureId || undefined),
        salaryStructureEffectiveDate: formData.salaryStructureEffectiveDate ? new Date(formData.salaryStructureEffectiveDate).toISOString() : matchedEmp?.salaryStructureEffectiveDate,
        biometricId: formData.biometricId.trim() || matchedEmp?.biometricId || undefined,
        accountNumber: formData.accountNumber.trim() || matchedEmp?.accountNumber || undefined,
        ifscCode: formData.ifscCode.trim() || matchedEmp?.ifscCode || undefined,
        bankName: formData.bankName.trim() || matchedEmp?.bankName || undefined,
        bankBranch: formData.bankBranch.trim() || matchedEmp?.bankBranch || undefined,
        epfUan: formData.epfUan.trim() || matchedEmp?.epfUan || undefined,
        esiNumber: formData.esiNumber.trim() || matchedEmp?.esiNumber || undefined,
        fleet: (formData.calculationSource === 'Monthly Rent' || fleet.length > 0) ? fleet : (matchedEmp?.fleet || []),
        increments: matchedEmp?.increments || [],
        eightyNineDayCycles: matchedEmp?.eightyNineDayCycles || [],
        allowedCL: Number(formData.allowedCL) > 0 ? Number(formData.allowedCL) : (matchedEmp?.allowedCL ?? 12),
        allowedML: Number(formData.allowedML) > 0 ? Number(formData.allowedML) : (matchedEmp?.allowedML ?? 10),
        allowedOtherLeaves: Number(formData.allowedOtherLeaves) >= 0 ? Number(formData.allowedOtherLeaves) : (matchedEmp?.allowedOtherLeaves ?? 0),
        carriedForwardLeaves: matchedEmp?.carriedForwardLeaves ?? 0,
        leaveBalanceYear: matchedEmp?.leaveBalanceYear ?? new Date().getFullYear(),
        leaveNotes: matchedEmp?.leaveNotes || undefined,
        signupCode: matchedEmp?.signupCode || undefined,
        signupStatus: matchedEmp?.signupStatus || (matchedEmp?.userId ? 'Registered' : 'Not Registered'),
      };

      if (matchedEmp) {
        await updateEmployee(matchedEmp.id, employeePayload);
        toast({
          title: asReview ? 'Profile Submitted for Review' : 'Staff Profile Updated',
          description: `${finalFullName}'s dossier record has been preserved and updated without removing salary drafts.`,
        });
      } else {
        await addEmployeesBatch([employeePayload as any]);
        toast({
          title: asReview ? 'Profile Submitted for Review' : 'Staff Profile Saved',
          description: `${finalFullName} has been enrolled into the Institution Staff Dossier registry.`,
        });
      }

      if (onSuccess) {
        onSuccess(employeePayload as Employee);
      }

      setOpen(false);
    } catch (e: unknown) {
      toast({
        variant: 'destructive',
        title: 'Save Failed',
        description: (e instanceof Error ? e.message : String(e)) || 'Failed to save staff profile.',
      });
    } finally {
      setIsSaving(false);
      setIsSubmittingReview(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger || (
          <Button className="rounded-2xl font-black h-11 px-6 shadow-lg bg-primary hover:bg-primary/90 text-white gap-2">
            <PlusCircle className="h-4 w-4" />
            <span>Enroll Staff Data</span>
          </Button>
        )}
      </DialogTrigger>

      <DialogContent className="max-w-6xl max-h-[94vh] h-[92vh] flex flex-col overflow-hidden rounded-[2.5rem] border-none shadow-2xl p-0 text-slate-900 bg-slate-50/70 dark:bg-slate-950 dark:text-slate-100">
        {/* Header */}
        <DialogHeader className="p-6 md:p-8 pb-4 bg-white/80 dark:bg-slate-900/80 backdrop-blur-md shrink-0 border-b border-border/40">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className={`font-black uppercase text-[10px] tracking-widest px-2.5 py-0.5 rounded-full flex items-center gap-1.5 ${
                  isSelfService 
                    ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' 
                    : 'bg-primary/10 text-primary'
                }`}>
                  <ShieldCheck className="h-3.5 w-3.5" /> {isSelfService ? 'Staff Self-Service Personnel Dossier' : 'SGPC Ledger Institutional Staff Dossier'}
                </span>
                <Badge variant="outline" className="font-mono text-[10px] font-bold">
                  Code: SGPC-{String(nextSrNo).padStart(4, '0')}
                </Badge>
                {isSelfService && (
                  <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30 text-[9px] font-black uppercase">
                    Salary Locked / Institutional Authority
                  </Badge>
                )}
              </div>
              <DialogTitle className="text-2xl md:text-3xl font-black tracking-tight text-slate-900 dark:text-slate-50">
                {employeeToEdit ? `Staff Profile: ${employeeToEdit.name}` : 'Staff Faculty Dossier Registration'}
              </DialogTitle>
              <DialogDescription className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                {isSelfService 
                  ? 'Update your personal, academic, contact, driver, and institutional particulars. Salary scale is locked by institutional authority.' 
                  : 'Complete the official personnel, contact, identity, subject assignments, and qualification particulars.'}
              </DialogDescription>
            </div>

            {/* Quick Actions in Header */}
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setOpen(false)}
                className="rounded-xl font-bold text-xs h-9 px-4"
              >
                Cancel
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleSaveProfile(false)}
                disabled={isSaving || isSubmittingReview}
                className="rounded-xl font-black text-xs h-9 px-4 gap-1.5 border-slate-300 hover:bg-slate-100 shadow-sm"
              >
                <Save className="h-3.5 w-3.5" />
                <span>{isSaving ? 'Saving...' : 'Save Profile'}</span>
              </Button>
              <Button
                size="sm"
                onClick={() => handleSaveProfile(true)}
                disabled={isSaving || isSubmittingReview}
                className="rounded-xl font-black text-xs h-9 px-5 gap-1.5 bg-slate-900 hover:bg-slate-800 text-white shadow-md dark:bg-primary dark:hover:bg-primary/90"
              >
                <Send className="h-3.5 w-3.5" />
                <span>{isSubmittingReview ? 'Submitting...' : 'Submit for Review'}</span>
              </Button>
            </div>
          </div>
        </DialogHeader>

        {/* Scrollable Form Body */}
        <ScrollArea className="flex-1 p-6 md:p-8 space-y-8">
          <div className="space-y-8 max-w-5xl mx-auto pb-8">

            {/* LINK WITH EXISTING STAFF RECORD (PRESERVE PREVIOUS SALARY DRAFTS & STAFF DETAILS) */}
            {!employeeToEdit && (
              <Card className="rounded-3xl border border-primary/20 bg-primary/[0.03] dark:bg-primary/[0.06] shadow-sm overflow-hidden">
                <CardHeader className="p-5 pb-3">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <CardTitle className="text-sm font-black uppercase tracking-wider text-primary flex items-center gap-2">
                      <UserCheck className="h-4 w-4" /> Link With Existing Staff Record (Prevent Duplicate & Preserve Salary Drafts)
                    </CardTitle>
                    {selectedExistingEmpId && selectedExistingEmpId !== 'new' && (
                      <Badge className="bg-emerald-600 text-white font-bold text-xs px-3 py-1 gap-1">
                        <CheckCircle2 className="h-3 w-3" /> Linked to Existing Record
                      </Badge>
                    )}
                  </div>
                  <CardDescription className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    If this staff member is already enrolled in the Staff/Salary registry, select them below. Their profile will be autofilled and updating it will preserve all their previous salary drafts, increments, leaves, and biometric links.
                  </CardDescription>
                </CardHeader>
                <CardContent className="p-5 pt-0">
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                    <div className="flex-1">
                      <Select
                        value={selectedExistingEmpId}
                        onValueChange={(val) => {
                          setSelectedExistingEmpId(val);
                          if (val === 'new') {
                            setFormData({
                              staffId: '',
                              salutation: 'Mr.',
                              firstName: '',
                              middleName: '',
                              lastName: '',
                              fatherOrHusbandName: '',
                              motherName: '',
                              spouseName: '',
                              gender: 'Male',
                              dateOfBirth: '',
                              maritalStatus: 'Married',
                              bloodGroup: '',
                              nationality: 'Indian',
                              socialCategory: 'General',
                              differentlyAbled: 'No',
                              amritdhariStatus: 'Non-Amritdhari',
                              status: 'Active',
                              serviceCompletionDate: '',
                              statusRemarks: '',
                              contractorId: 'none',
                              phoneNumber: '',
                              alternateMobile: '',
                              contactDate: '',
                              personalEmail: '',
                              officialEmail: '',
                              currentAddress: '',
                              permanentAddress: '',
                              emergencyContact: '',
                              emergencyPhone: '',
                              aadhaarNumber: '',
                              panNumber: '',
                              facultyType: 'Teaching',
                              appointmentType: 'Regular',
                              contractStartDate: new Date().toISOString().split('T')[0],
                              contractEndDate: calculate89DayEndDate(new Date()),
                              employmentNature: 'Permanent',
                              joiningDate: new Date().toISOString().split('T')[0],
                              confirmationDate: '',
                              retirementDate: '',
                              appointmentOrderNo: '',
                              appointmentOrderDate: '',
                              department: '',
                              schoolDesignation: '',
                              customDesignation: '',
                              subjects: [],
                              primarySubject: '',
                              isDriver: false,
                              drivingLicenseNumber: '',
                              assignedVehicleId: '',
                              assignedVehicleRegistration: '',
                              assignedVehicleModel: '',
                              assignedRoute: '',
                              highestQualification: '',
                              qualificationDetails: '',
                              previousExperience: '',
                              remarks: '',
                              groupId: 'none',
                              shiftId: 'none',
                              salaryStructureId: 'none',
                              salaryStructureEffectiveDate: '',
                              calculationSource: 'Basic Salary',
                              amount: 0,
                              payScaleName: '',
                              grade: '',
                              biometricId: '',
                              accountNumber: '',
                              ifscCode: '',
                              bankName: 'State Bank of India',
                              bankBranch: '',
                              epfUan: '',
                              esiNumber: '',
                              allowedCL: 12,
                              allowedML: 10,
                              allowedOtherLeaves: 0,
                            });
                            setPhotoUrl('');
                            setIsCropped(false);
                          } else {
                            const emp = employees.find((e) => e.id === val);
                            if (emp) {
                              populateFormFromEmployee(emp);
                            }
                          }
                        }}
                      >
                        <SelectTrigger className="h-11 rounded-2xl bg-white dark:bg-slate-900 font-bold border-primary/30">
                          <SelectValue placeholder="Select existing staff member to link..." />
                        </SelectTrigger>
                        <SelectContent className="rounded-2xl max-h-72">
                          <SelectItem value="new" className="font-bold text-primary">
                            + Fresh Dossier Entry (New Staff Member)
                          </SelectItem>
                          {(employees || []).map((emp) => (
                            <SelectItem key={emp.id} value={emp.id} className="font-semibold">
                              {emp.name || `${emp.firstName || ''} ${emp.lastName || ''}`.trim() || 'Unnamed'} 
                              {emp.designation ? ` — ${emp.designation}` : ''} 
                              {emp.employeeId ? ` [${emp.employeeId}]` : (emp.srNo ? ` [SGPC-${String(emp.srNo).padStart(4, '0')}]` : '')}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    {selectedExistingEmpId && selectedExistingEmpId !== 'new' && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setSelectedExistingEmpId('new');
                        }}
                        className="rounded-xl text-xs font-bold text-muted-foreground hover:text-foreground"
                      >
                        Unlink / Clear
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            )}

            {/* 1. FACULTY PHOTOGRAPH CARD */}
            <Card className="rounded-3xl border shadow-sm bg-white dark:bg-slate-900 overflow-hidden">
              <CardHeader className="p-6 pb-4 border-b bg-muted/20">
                <CardTitle className="text-sm font-black uppercase tracking-wider text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Camera className="h-4 w-4 text-primary" /> Faculty Photograph <span className="text-destructive">*</span>
                </CardTitle>
                <CardDescription className="text-xs font-semibold text-muted-foreground">
                  A photograph is compulsory before the profile can be saved or submitted.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-6">
                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-6">
                  {/* Photo Display / Box */}
                  <div className="relative h-32 w-28 rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 flex items-center justify-center overflow-hidden shrink-0 shadow-inner">
                    {photoUrl ? (
                      <>
                        <img
                          src={photoUrl}
                          alt="Faculty Photo"
                          className="h-full w-full object-cover rounded-2xl"
                        />
                        <button
                          type="button"
                          onClick={handleRemovePhoto}
                          className="absolute top-1.5 right-1.5 h-6 w-6 rounded-full bg-destructive text-white flex items-center justify-center shadow-md hover:bg-destructive/80 transition-all"
                          title="Remove Photograph"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </>
                    ) : (
                      <div className="text-center p-2 text-muted-foreground flex flex-col items-center gap-1.5">
                        <Camera className="h-7 w-7 opacity-40" />
                        <span className="text-[10px] font-bold leading-tight">Staff Photo</span>
                      </div>
                    )}
                  </div>

                  {/* Upload Controls & Instructions */}
                  <div className="space-y-3 flex-1">
                    <div className="flex flex-wrap items-center gap-3">
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handlePhotoUpload}
                        className="hidden"
                        id="faculty-photo-input"
                      />
                      <label htmlFor="faculty-photo-input">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="rounded-xl font-bold text-xs gap-2 cursor-pointer pointer-events-none"
                        >
                          <Upload className="h-3.5 w-3.5 text-primary" />
                          <span>Choose File</span>
                        </Button>
                      </label>
                      <span className="text-xs text-muted-foreground font-medium">
                        {photoUrl ? 'Photograph selected & cropped' : 'No file chosen'}
                      </span>
                    </div>

                    <div className="space-y-1">
                      <p className="text-[11px] text-slate-600 dark:text-slate-400 font-medium">
                        <strong className="text-slate-800 dark:text-slate-200">Required:</strong> Choose any image supported by your browser, adjust it, and select Use Cropped Image. An existing saved photograph does not need to be uploaded again.
                      </p>
                      {!photoUrl && (
                        <p className="text-[11px] text-amber-600 dark:text-amber-400 font-semibold flex items-center gap-1">
                          <AlertTriangle className="h-3 w-3" /> No photograph uploaded yet. Add and crop a photograph before saving.
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* 2. PERSONAL DETAILS CARD */}
            <Card className="rounded-3xl border shadow-sm bg-white dark:bg-slate-900 overflow-hidden">
              <CardHeader className="p-6 pb-4 border-b bg-muted/20">
                <CardTitle className="text-sm font-black uppercase tracking-wider text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <User className="h-4 w-4 text-primary" /> Personal Details
                </CardTitle>
                <CardDescription className="text-xs font-semibold text-muted-foreground">
                  Your identity and basic information.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-6 space-y-6">
                {/* 4 Column Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                  {/* Row 1 */}
                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground">Staff ID / Employee Code</Label>
                    <Input
                      value={formData.staffId || ''}
                      onChange={(e) => setFormData({ ...formData, staffId: e.target.value })}
                      placeholder={`e.g. SGPC-${String(nextSrNo).padStart(4, '0')}`}
                      className="h-11 rounded-2xl bg-slate-50 dark:bg-slate-800 font-mono font-bold text-slate-700 dark:text-slate-300"
                    />
                    <span className="text-[9px] text-muted-foreground font-semibold">Custom Staff ID or leave blank for SGPC Ledger auto-format</span>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground">
                      Salutation <span className="text-destructive">*</span>
                    </Label>
                    <Select
                      value={formData.salutation}
                      onValueChange={(val) => setFormData({ ...formData, salutation: val })}
                    >
                      <SelectTrigger className="h-11 rounded-2xl bg-slate-50 dark:bg-slate-800 font-bold">
                        <SelectValue placeholder="Select" />
                      </SelectTrigger>
                      <SelectContent className="rounded-2xl">
                        <SelectItem value="Mr." className="font-bold">Mr.</SelectItem>
                        <SelectItem value="Mrs." className="font-bold">Mrs.</SelectItem>
                        <SelectItem value="Ms." className="font-bold">Ms.</SelectItem>
                        <SelectItem value="Dr." className="font-bold">Dr.</SelectItem>
                        <SelectItem value="Prof." className="font-bold">Prof.</SelectItem>
                        <SelectItem value="S." className="font-bold">S. (Sardar)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground">
                      First Name <span className="text-destructive">*</span>
                    </Label>
                    <Input
                      value={formData.firstName}
                      onChange={(e) => setFormData({ ...formData, firstName: e.target.value })}
                      placeholder="e.g. Prabhjot"
                      className="h-11 rounded-2xl bg-slate-50 dark:bg-slate-800 font-bold"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground">Middle Name (Optional)</Label>
                    <Input
                      value={formData.middleName}
                      onChange={(e) => setFormData({ ...formData, middleName: e.target.value })}
                      placeholder="e.g. Kumar"
                      className="h-11 rounded-2xl bg-slate-50 dark:bg-slate-800 font-medium"
                    />
                  </div>

                  {/* Row 2 */}
                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground">
                      Last Name <span className="text-destructive">*</span>
                    </Label>
                    <Input
                      value={formData.lastName}
                      onChange={(e) => setFormData({ ...formData, lastName: e.target.value })}
                      placeholder="e.g. Singh"
                      className="h-11 rounded-2xl bg-slate-50 dark:bg-slate-800 font-bold"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground">
                      Father&apos;s Name <span className="text-destructive">*</span>
                    </Label>
                    <Input
                      value={formData.fatherOrHusbandName}
                      onChange={(e) => setFormData({ ...formData, fatherOrHusbandName: e.target.value })}
                      placeholder="Father's full name"
                      className="h-11 rounded-2xl bg-slate-50 dark:bg-slate-800 font-bold"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground">
                      Mother&apos;s Name <span className="text-destructive">*</span>
                    </Label>
                    <Input
                      value={formData.motherName}
                      onChange={(e) => setFormData({ ...formData, motherName: e.target.value })}
                      placeholder="Mother's full name"
                      className="h-11 rounded-2xl bg-slate-50 dark:bg-slate-800 font-bold"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground">Spouse Name</Label>
                    <Input
                      value={formData.spouseName}
                      onChange={(e) => setFormData({ ...formData, spouseName: e.target.value })}
                      placeholder="Husband / Wife name"
                      className="h-11 rounded-2xl bg-slate-50 dark:bg-slate-800 font-medium"
                    />
                  </div>

                  {/* Row 3 */}
                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground">
                      Gender <span className="text-destructive">*</span>
                    </Label>
                    <Select
                      value={formData.gender}
                      onValueChange={(val: any) => setFormData({ ...formData, gender: val })}
                    >
                      <SelectTrigger className="h-11 rounded-2xl bg-slate-50 dark:bg-slate-800 font-bold">
                        <SelectValue placeholder="Select" />
                      </SelectTrigger>
                      <SelectContent className="rounded-2xl">
                        <SelectItem value="Male" className="font-bold">Male</SelectItem>
                        <SelectItem value="Female" className="font-bold">Female</SelectItem>
                        <SelectItem value="Other" className="font-bold">Other</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground">
                      Date of Birth <span className="text-destructive">*</span>
                    </Label>
                    <Input
                      type="date"
                      value={formData.dateOfBirth}
                      onChange={(e) => setFormData({ ...formData, dateOfBirth: e.target.value })}
                      className="h-11 rounded-2xl bg-slate-50 dark:bg-slate-800 font-bold"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground">
                      Marital Status <span className="text-destructive">*</span>
                    </Label>
                    <Select
                      value={formData.maritalStatus}
                      onValueChange={(val: any) => setFormData({ ...formData, maritalStatus: val })}
                    >
                      <SelectTrigger className="h-11 rounded-2xl bg-slate-50 dark:bg-slate-800 font-bold">
                        <SelectValue placeholder="Select" />
                      </SelectTrigger>
                      <SelectContent className="rounded-2xl">
                        <SelectItem value="Married" className="font-bold">Married</SelectItem>
                        <SelectItem value="Single" className="font-bold">Single</SelectItem>
                        <SelectItem value="Widowed" className="font-bold">Widowed</SelectItem>
                        <SelectItem value="Divorced" className="font-bold">Divorced</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground">
                      Blood Group <span className="text-destructive">*</span>
                    </Label>
                    <Select
                      value={formData.bloodGroup}
                      onValueChange={(val) => setFormData({ ...formData, bloodGroup: val })}
                    >
                      <SelectTrigger className="h-11 rounded-2xl bg-slate-50 dark:bg-slate-800 font-bold">
                        <SelectValue placeholder="Select" />
                      </SelectTrigger>
                      <SelectContent className="rounded-2xl">
                        <SelectItem value="A+" className="font-bold">A+</SelectItem>
                        <SelectItem value="A-" className="font-bold">A-</SelectItem>
                        <SelectItem value="B+" className="font-bold">B+</SelectItem>
                        <SelectItem value="B-" className="font-bold">B-</SelectItem>
                        <SelectItem value="O+" className="font-bold">O+</SelectItem>
                        <SelectItem value="O-" className="font-bold">O-</SelectItem>
                        <SelectItem value="AB+" className="font-bold">AB+</SelectItem>
                        <SelectItem value="AB-" className="font-bold">AB-</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Row 4 */}
                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground">
                      Nationality <span className="text-destructive">*</span>
                    </Label>
                    <Input
                      value={formData.nationality}
                      onChange={(e) => setFormData({ ...formData, nationality: e.target.value })}
                      placeholder="Indian"
                      className="h-11 rounded-2xl bg-slate-50 dark:bg-slate-800 font-bold"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground">
                      Social Category <span className="text-destructive">*</span>
                    </Label>
                    <Select
                      value={formData.socialCategory}
                      onValueChange={(val: any) => setFormData({ ...formData, socialCategory: val })}
                    >
                      <SelectTrigger className="h-11 rounded-2xl bg-slate-50 dark:bg-slate-800 font-bold">
                        <SelectValue placeholder="Select" />
                      </SelectTrigger>
                      <SelectContent className="rounded-2xl">
                        <SelectItem value="General" className="font-bold">General</SelectItem>
                        <SelectItem value="SC" className="font-bold">SC (Scheduled Caste)</SelectItem>
                        <SelectItem value="ST" className="font-bold">ST (Scheduled Tribe)</SelectItem>
                        <SelectItem value="OBC" className="font-bold">OBC (Other Backward Class)</SelectItem>
                        <SelectItem value="EWS" className="font-bold">EWS (Economically Weaker)</SelectItem>
                        <SelectItem value="Other" className="font-bold">Other</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground">
                      Differently Abled <span className="text-destructive">*</span>
                    </Label>
                    <Select
                      value={formData.differentlyAbled}
                      onValueChange={(val: any) => setFormData({ ...formData, differentlyAbled: val })}
                    >
                      <SelectTrigger className="h-11 rounded-2xl bg-slate-50 dark:bg-slate-800 font-bold">
                        <SelectValue placeholder="No" />
                      </SelectTrigger>
                      <SelectContent className="rounded-2xl">
                        <SelectItem value="No" className="font-bold">No</SelectItem>
                        <SelectItem value="Yes" className="font-bold">Yes</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase text-indigo-700 dark:text-indigo-400">
                      Amritdhari Status (SGPC Ledger)
                    </Label>
                    <Select
                      value={formData.amritdhariStatus}
                      onValueChange={(val: any) => setFormData({ ...formData, amritdhariStatus: val })}
                    >
                      <SelectTrigger className="h-11 rounded-2xl bg-slate-50 dark:bg-slate-800 font-bold border-indigo-200">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="rounded-2xl">
                        <SelectItem value="Amritdhari" className="font-bold text-indigo-700">Amritdhari (ਅੰਮ੍ਰਿਤਧਾਰੀ)</SelectItem>
                        <SelectItem value="Non-Amritdhari" className="font-bold">Non-Amritdhari</SelectItem>
                        <SelectItem value="Sehajdhari" className="font-bold">Sehajdhari</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* 3. CONTACT DETAILS CARD */}
            <Card className="rounded-3xl border shadow-sm bg-white dark:bg-slate-900 overflow-hidden">
              <CardHeader className="p-6 pb-4 border-b bg-muted/20">
                <CardTitle className="text-sm font-black uppercase tracking-wider text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Phone className="h-4 w-4 text-primary" /> Contact Details
                </CardTitle>
                <CardDescription className="text-xs font-semibold text-muted-foreground">
                  Communication and emergency information.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-6 space-y-6">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground">
                      Mobile Number <span className="text-destructive">*</span>
                    </Label>
                    <Input
                      value={formData.phoneNumber}
                      onChange={(e) => setFormData({ ...formData, phoneNumber: e.target.value })}
                      placeholder="e.g. 9876543210"
                      className="h-11 rounded-2xl bg-slate-50 dark:bg-slate-800 font-bold"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground">
                      Alternate Mobile <span className="text-destructive">*</span>
                    </Label>
                    <Input
                      value={formData.alternateMobile}
                      onChange={(e) => setFormData({ ...formData, alternateMobile: e.target.value })}
                      placeholder="e.g. 9812345678"
                      className="h-11 rounded-2xl bg-slate-50 dark:bg-slate-800 font-medium"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground">Contact Date</Label>
                    <Input
                      type="date"
                      value={formData.contactDate}
                      onChange={(e) => setFormData({ ...formData, contactDate: e.target.value })}
                      className="h-11 rounded-2xl bg-slate-50 dark:bg-slate-800 font-medium"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground">
                      Personal Email <span className="text-destructive">*</span>
                    </Label>
                    <Input
                      type="email"
                      value={formData.personalEmail}
                      onChange={(e) => setFormData({ ...formData, personalEmail: e.target.value })}
                      placeholder="staff.personal@gmail.com"
                      className="h-11 rounded-2xl bg-slate-50 dark:bg-slate-800 font-medium"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground">Official Email</Label>
                    <Input
                      type="email"
                      value={formData.officialEmail}
                      onChange={(e) => setFormData({ ...formData, officialEmail: e.target.value })}
                      placeholder="name@sgpcschools.org"
                      className="h-11 rounded-2xl bg-slate-50 dark:bg-slate-800 font-medium"
                    />
                  </div>

                  {/* Addresses: 2 columns each */}
                  <div className="space-y-1.5 lg:col-span-2">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground">
                      Current Address <span className="text-destructive">*</span>
                    </Label>
                    <Textarea
                      value={formData.currentAddress}
                      onChange={(e) => setFormData({ ...formData, currentAddress: e.target.value })}
                      placeholder="House/Street, Ward, City, Tehsil, District, State, PIN..."
                      rows={3}
                      className="rounded-2xl bg-slate-50 dark:bg-slate-800 resize-none font-medium text-xs"
                    />
                  </div>

                  <div className="space-y-1.5 lg:col-span-2">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground">
                      Permanent Address <span className="text-destructive">*</span>
                    </Label>
                    <Textarea
                      value={formData.permanentAddress}
                      onChange={(e) => setFormData({ ...formData, permanentAddress: e.target.value })}
                      placeholder="Village/City, Post Office, Tehsil, District, State, PIN..."
                      rows={3}
                      className="rounded-2xl bg-slate-50 dark:bg-slate-800 resize-none font-medium text-xs"
                    />
                  </div>

                  <div className="sm:col-span-2 lg:col-span-4 rounded-2xl border border-rose-100 bg-rose-50/60 p-4 dark:border-rose-900/50 dark:bg-rose-950/20">
                    <div className="mb-3 flex items-center gap-2 text-xs font-black uppercase tracking-wide text-rose-800 dark:text-rose-200"><AlertTriangle className="h-4 w-4" /> Emergency contact for attendance &amp; safety</div>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div className="space-y-1.5"><Label className="text-[10px] font-black uppercase text-muted-foreground">Emergency Contact Name</Label><Input value={formData.emergencyContact} onChange={e => setFormData({ ...formData, emergencyContact: e.target.value })} placeholder="Family member or alternate contact" className="h-11 rounded-xl bg-white dark:bg-slate-900" /></div>
                      <div className="space-y-1.5"><Label className="text-[10px] font-black uppercase text-muted-foreground">Emergency Phone</Label><Input type="tel" value={formData.emergencyPhone} onChange={e => setFormData({ ...formData, emergencyPhone: e.target.value })} placeholder="Contact number" className="h-11 rounded-xl bg-white dark:bg-slate-900" /></div>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* 4. IDENTITY DETAILS CARD */}
            <Card className="rounded-3xl border shadow-sm bg-white dark:bg-slate-900 overflow-hidden">
              <CardHeader className="p-6 pb-4 border-b bg-muted/20">
                <CardTitle className="text-sm font-black uppercase tracking-wider text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-primary" /> Identity Details
                </CardTitle>
                <CardDescription className="text-xs font-semibold text-muted-foreground">
                  Visible to you and authorized institution users; encrypted in storage.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground">
                      Aadhaar Number <span className="text-destructive">*</span>
                    </Label>
                    <Input
                      value={formData.aadhaarNumber}
                      onChange={(e) => setFormData({ ...formData, aadhaarNumber: e.target.value })}
                      placeholder="XXXX XXXX XXXX (12 Digits)"
                      className="h-11 rounded-2xl bg-slate-50 dark:bg-slate-800 font-mono font-bold"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground">
                      PAN Number <span className="text-destructive">*</span>
                    </Label>
                    <Input
                      value={formData.panNumber}
                      onChange={(e) => setFormData({ ...formData, panNumber: e.target.value.toUpperCase() })}
                      placeholder="ABCDE1234F (10 Characters)"
                      className="h-11 rounded-2xl bg-slate-50 dark:bg-slate-800 font-mono font-black uppercase"
                    />
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* 5. EMPLOYMENT & ASSIGNMENT CARD */}
            <Card className="rounded-3xl border shadow-sm bg-white dark:bg-slate-900 overflow-hidden">
              <CardHeader className="p-6 pb-4 border-b bg-muted/20">
                <CardTitle className="text-sm font-black uppercase tracking-wider text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Briefcase className="h-4 w-4 text-primary" /> Employment & Assignment
                </CardTitle>
                <CardDescription className="text-xs font-semibold text-muted-foreground">
                  School - Teaching fields
                </CardDescription>
              </CardHeader>
              <CardContent className="p-6 space-y-6">
                {/* Alert warning banner */}
                <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center gap-2.5 text-xs text-amber-800 dark:text-amber-300 font-bold">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
                  <span>Important: All Regular Faculty members must fill all applicable fields in this Employment & Assignment section.</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground">Faculty Type</Label>
                    <Select
                      value={formData.facultyType}
                      onValueChange={(val: any) => {
                        const updates: any = { facultyType: val };
                        if (val === 'Driver') {
                          updates.isDriver = true;
                          if (!formData.schoolDesignation) updates.schoolDesignation = 'Bus / Van Driver';
                        } else if (val !== 'Teaching') {
                          updates.subjects = [];
                          updates.primarySubject = '';
                        }
                        setFormData({ ...formData, ...updates });
                      }}
                    >
                      <SelectTrigger className="h-11 rounded-2xl bg-slate-50 dark:bg-slate-800 font-bold">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="rounded-2xl">
                        <SelectItem value="Teaching" className="font-bold">Teaching Faculty</SelectItem>
                        <SelectItem value="Non-Teaching" className="font-bold">Non-Teaching Staff</SelectItem>
                        <SelectItem value="Administrative" className="font-bold">Administrative</SelectItem>
                        <SelectItem value="Support" className="font-bold">Support Staff</SelectItem>
                        <SelectItem value="Driver" className="font-bold">🚐 Driver / Transport</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground">
                      Appointment / Contract Type <span className="text-destructive">*</span>
                    </Label>
                    <ContractTypeSelect
                      value={formData.appointmentType}
                      onValueChange={(val: any) => {
                        const newForm = { ...formData, appointmentType: val };
                        if (val === '89 Days') {
                          const start = formData.contractStartDate || formData.joiningDate || new Date().toISOString().split('T')[0];
                          newForm.contractStartDate = start;
                          newForm.contractEndDate = calculate89DayEndDate(start);
                        }
                        setFormData(newForm);
                      }}
                      className="h-11 rounded-2xl bg-slate-50 dark:bg-slate-800 font-bold"
                    />
                  </div>

                  {formData.appointmentType === '89 Days' && (
                    <>
                      <div className="space-y-1.5">
                        <Label className="text-[10px] font-black uppercase text-amber-600 dark:text-amber-400 flex items-center justify-between">
                          <span>89-Day Start Date</span>
                          <button
                            type="button"
                            onClick={() => {
                              if (formData.contractStartDate) {
                                const end = calculate89DayEndDate(formData.contractStartDate);
                                setFormData({ ...formData, contractEndDate: end });
                              }
                            }}
                            className="text-[9px] font-bold text-amber-600 underline"
                          >
                            Auto-Calc 89d
                          </button>
                        </Label>
                        <Input
                          type="date"
                          value={formData.contractStartDate}
                          onChange={(e) => {
                            const newStart = e.target.value;
                            const autoEnd = newStart ? calculate89DayEndDate(newStart) : formData.contractEndDate;
                            setFormData({ ...formData, contractStartDate: newStart, contractEndDate: autoEnd });
                          }}
                          className="h-11 rounded-2xl bg-slate-50 dark:bg-slate-800 font-bold border-amber-200 dark:border-amber-800"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-[10px] font-black uppercase text-amber-600 dark:text-amber-400">
                          89th Day End Date
                        </Label>
                        <Input
                          type="date"
                          value={formData.contractEndDate}
                          onChange={(e) => setFormData({ ...formData, contractEndDate: e.target.value })}
                          className="h-11 rounded-2xl bg-slate-50 dark:bg-slate-800 font-bold border-amber-200 dark:border-amber-800"
                        />
                      </div>

                      <div className="col-span-1 md:col-span-2 lg:col-span-3">
                        <EightyNineDayCard
                          startDate={formData.contractStartDate}
                          endDate={formData.contractEndDate}
                          onApplyDates={(start, end) => {
                            setFormData({ ...formData, contractStartDate: start, contractEndDate: end });
                          }}
                        />
                      </div>
                    </>
                  )}

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground">
                      Employment Nature <span className="text-destructive">*</span>
                    </Label>
                    <Select
                      value={formData.employmentNature}
                      onValueChange={(val: any) => setFormData({ ...formData, employmentNature: val })}
                    >
                      <SelectTrigger className="h-11 rounded-2xl bg-slate-50 dark:bg-slate-800 font-bold">
                        <SelectValue placeholder="Select" />
                      </SelectTrigger>
                      <SelectContent className="rounded-2xl">
                        <SelectItem value="Permanent" className="font-bold">Permanent</SelectItem>
                        <SelectItem value="Probation" className="font-bold">Probation</SelectItem>
                        <SelectItem value="Temporary" className="font-bold">Temporary</SelectItem>
                        <SelectItem value="Contractual" className="font-bold">Contractual</SelectItem>
                        <SelectItem value="Tenure" className="font-bold">Tenure</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground">
                      Date of Joining <span className="text-destructive">*</span>
                    </Label>
                    <Input
                      type="date"
                      value={formData.joiningDate}
                      onChange={(e) => setFormData({ ...formData, joiningDate: e.target.value })}
                      className="h-11 rounded-2xl bg-slate-50 dark:bg-slate-800 font-bold"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground">Department / ERP Cost Centre</Label>
                    <Input value={formData.department} onChange={e => setFormData({ ...formData, department: e.target.value })} placeholder="e.g. Accounts, Academics, Transport" className="h-11 rounded-2xl bg-slate-50 dark:bg-slate-800 font-bold" />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground">Confirmation Date</Label>
                    <Input type="date" value={formData.confirmationDate} onChange={e => setFormData({ ...formData, confirmationDate: e.target.value })} className="h-11 rounded-2xl bg-slate-50 dark:bg-slate-800 font-bold" />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground">Retirement Date</Label>
                    <Input type="date" value={formData.retirementDate} onChange={e => setFormData({ ...formData, retirementDate: e.target.value })} className="h-11 rounded-2xl bg-slate-50 dark:bg-slate-800 font-bold" />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground">Appointment Order No.</Label>
                    <Input value={formData.appointmentOrderNo} onChange={e => setFormData({ ...formData, appointmentOrderNo: e.target.value })} placeholder="Official order reference" className="h-11 rounded-2xl bg-slate-50 dark:bg-slate-800 font-mono font-bold" />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground">Appointment Order Date</Label>
                    <Input type="date" value={formData.appointmentOrderDate} onChange={e => setFormData({ ...formData, appointmentOrderDate: e.target.value })} className="h-11 rounded-2xl bg-slate-50 dark:bg-slate-800 font-bold" />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase text-indigo-700">
                      Lifecycle Status <span className="text-destructive">*</span>
                    </Label>
                    <Select
                      value={formData.status}
                      onValueChange={(val: any) => setFormData({ ...formData, status: val })}
                    >
                      <SelectTrigger className="h-11 rounded-2xl bg-slate-50 dark:bg-slate-800 font-bold border-indigo-200">
                        <SelectValue placeholder="Select Status" />
                      </SelectTrigger>
                      <SelectContent className="rounded-2xl">
                        <SelectItem value="Active" className="font-bold text-emerald-700">Active</SelectItem>
                        <SelectItem value="Inactive" className="font-bold text-slate-700">Inactive (Deactivated)</SelectItem>
                        <SelectItem value="Resigned" className="font-bold text-amber-700">Resigned</SelectItem>
                        <SelectItem value="Service Completed" className="font-bold text-blue-700">Service Completed</SelectItem>
                        <SelectItem value="Terminated" className="font-bold text-rose-700">Terminated</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase text-indigo-700">
                      Service Completion Date
                    </Label>
                    <Input
                      type="date"
                      value={formData.serviceCompletionDate}
                      onChange={(e) => setFormData({ ...formData, serviceCompletionDate: e.target.value })}
                      className="h-11 rounded-2xl bg-slate-50 dark:bg-slate-800 font-bold border-indigo-200"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground">
                      Status / Relieving Remarks
                    </Label>
                    <Input
                      value={formData.statusRemarks}
                      onChange={(e) => setFormData({ ...formData, statusRemarks: e.target.value })}
                      placeholder="e.g. Relieved, Contract Ended, Superannuated"
                      className="h-11 rounded-2xl bg-slate-50 dark:bg-slate-800 font-bold"
                    />
                  </div>

                  <div className="space-y-1.5 lg:col-span-2">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground">
                      School Designation <span className="text-destructive">*</span>
                    </Label>
                    <DesignationSelect
                      value={formData.schoolDesignation}
                      onValueChange={(val) => {
                        const updates: any = { schoolDesignation: val, customDesignation: '' };
                        if (val === 'Bus / Van Driver') {
                          updates.facultyType = 'Driver';
                          updates.isDriver = true;
                        }
                        setFormData({ ...formData, ...updates });
                      }}
                      className="h-11 rounded-2xl bg-slate-50 dark:bg-slate-800 font-bold"
                    />
                  </div>
                </div>

                {/* Van & Vehicle Assignment Card (Dedicated for Drivers) */}
                {(formData.facultyType === 'Driver' || formData.schoolDesignation === 'Bus / Van Driver' || formData.isDriver) && (
                  <div className="p-5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 space-y-4">
                    <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-300 font-black text-xs uppercase tracking-wider">
                      <Truck className="h-4 w-4" /> Driver Van & Vehicle Details
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                      <div className="space-y-1.5">
                        <Label className="text-[10px] font-black uppercase text-muted-foreground">Select Registered Van / Vehicle</Label>
                        <Select
                          value={formData.assignedVehicleId || 'none'}
                          onValueChange={(val) => {
                            if (val === 'none') {
                              setFormData({ ...formData, assignedVehicleId: '', assignedVehicleRegistration: '', assignedVehicleModel: '' });
                            } else {
                              const matchedVeh = vehicles?.find(v => v.id === val);
                              setFormData({
                                ...formData,
                                assignedVehicleId: val,
                                assignedVehicleRegistration: matchedVeh?.registrationNumber || '',
                                assignedVehicleModel: matchedVeh?.makeModel || '',
                                assignedRoute: matchedVeh?.routeAssigned || formData.assignedRoute,
                              });
                            }
                          }}
                        >
                          <SelectTrigger className="h-11 rounded-2xl bg-white dark:bg-slate-800 font-bold">
                            <SelectValue placeholder="Select Vehicle" />
                          </SelectTrigger>
                          <SelectContent className="rounded-2xl">
                            <SelectItem value="none">-- No Linked Vehicle / Manual Entry --</SelectItem>
                            {(vehicles || []).map(v => (
                              <SelectItem key={v.id} value={v.id} className="font-bold">
                                {v.registrationNumber} - {v.makeModel} ({v.type || 'Van'})
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-[10px] font-black uppercase text-muted-foreground">Van Registration No.</Label>
                        <Input
                          placeholder="e.g. PB-02-AB-1234"
                          value={formData.assignedVehicleRegistration}
                          onChange={(e) => setFormData({ ...formData, assignedVehicleRegistration: e.target.value.toUpperCase() })}
                          className="h-11 rounded-2xl bg-white dark:bg-slate-800 font-bold"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-[10px] font-black uppercase text-muted-foreground">Van / Vehicle Model</Label>
                        <Input
                          placeholder="e.g. Force Traveller 24-Seater"
                          value={formData.assignedVehicleModel}
                          onChange={(e) => setFormData({ ...formData, assignedVehicleModel: e.target.value })}
                          className="h-11 rounded-2xl bg-white dark:bg-slate-800 font-bold"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-[10px] font-black uppercase text-muted-foreground">Driving License (DL No.)</Label>
                        <Input
                          placeholder="e.g. DL-0420110012345"
                          value={formData.drivingLicenseNumber}
                          onChange={(e) => setFormData({ ...formData, drivingLicenseNumber: e.target.value.toUpperCase() })}
                          className="h-11 rounded-2xl bg-white dark:bg-slate-800 font-bold"
                        />
                      </div>

                      <div className="space-y-1.5 sm:col-span-2 lg:col-span-4">
                        <Label className="text-[10px] font-black uppercase text-muted-foreground">Assigned Transport Route</Label>
                        <Input
                          placeholder="e.g. Route 4: Amritsar Bus Stand -> Golden Temple -> School Campus"
                          value={formData.assignedRoute}
                          onChange={(e) => setFormData({ ...formData, assignedRoute: e.target.value })}
                          className="h-11 rounded-2xl bg-white dark:bg-slate-800 font-bold"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* Subjects Grid & Primary Subject (ONLY for Teaching Faculty) */}
                {formData.facultyType === 'Teaching' && (
                  <>
                    <div className="space-y-3 pt-2">
                      <div className="flex items-center justify-between">
                        <Label className="text-[11px] font-black uppercase tracking-wider text-slate-800 dark:text-slate-200">
                          Subjects <span className="text-destructive">*</span>
                        </Label>
                        <span className="text-[10px] text-muted-foreground font-semibold">
                          Select subjects from the branch academic registry ({formData.subjects.length} selected)
                        </span>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3 p-4 rounded-2xl bg-slate-50/70 dark:bg-slate-800/50 border">
                        {[...new Set([...academicSubjectOptions, ...formData.subjects])].map((sub) => {
                          const isSelected = formData.subjects.includes(sub);
                          return (
                            <label
                              key={sub}
                              className={`flex items-center gap-2.5 p-2 rounded-xl cursor-pointer transition-all border ${
                                isSelected
                                  ? 'bg-primary/10 border-primary text-primary font-black shadow-sm'
                                  : 'bg-white dark:bg-slate-900 border-transparent hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 font-medium'
                              }`}
                            >
                              <Checkbox
                                checked={isSelected}
                                onCheckedChange={() => handleSubjectToggle(sub)}
                                className="rounded-md"
                              />
                              <span className="text-xs select-none">{sub}</span>
                            </label>
                          );
                        })}
                      </div>
                      <p className="text-[10px] text-muted-foreground">
                        {isLoadingAcademicSubjects ? 'Loading subjects from Academics…' : 'Subjects are shared with Academics → Subject Registry for this branch.'}
                      </p>
                    </div>

                    {/* Primary Subject Selection */}
                    <div className="space-y-1.5 max-w-md">
                      <Label className="text-[10px] font-black uppercase text-muted-foreground">Primary Subject</Label>
                      <Select
                        value={formData.primarySubject}
                        onValueChange={(val) => setFormData({ ...formData, primarySubject: val })}
                      >
                        <SelectTrigger className="h-11 rounded-2xl bg-slate-50 dark:bg-slate-800 font-bold">
                          <SelectValue placeholder="Auto-select first subject" />
                        </SelectTrigger>
                        <SelectContent className="rounded-2xl">
                          {formData.subjects.length > 0 ? (
                            formData.subjects.map((s) => (
                              <SelectItem key={s} value={s} className="font-bold">
                                {s}
                              </SelectItem>
                            ))
                          ) : (
                            <SelectItem value="none" disabled>
                              Select subjects above first
                            </SelectItem>
                          )}
                        </SelectContent>
                      </Select>
                    </div>
                  </>
                )}
              </CardContent>
            </Card>

            {/* 6. QUALIFICATION & EXPERIENCE CARD */}
            <Card className="rounded-3xl border shadow-sm bg-white dark:bg-slate-900 overflow-hidden">
              <CardHeader className="p-6 pb-4 border-b bg-muted/20">
                <CardTitle className="text-sm font-black uppercase tracking-wider text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <GraduationCap className="h-4 w-4 text-primary" /> Qualification & Experience
                </CardTitle>
                <CardDescription className="text-xs font-semibold text-muted-foreground">
                  Professional summary relevant to your staff type.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-6 space-y-5">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground">Highest Qualification Summary</Label>
                    <Input
                      value={formData.highestQualification}
                      onChange={(e) => setFormData({ ...formData, highestQualification: e.target.value })}
                      placeholder="Example: Ph.D. in Computer Science / M.A., B.Ed"
                      className="h-11 rounded-2xl bg-slate-50 dark:bg-slate-800 font-bold"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground">Specialization</Label>
                    <Input
                      value={formData.qualificationDetails}
                      onChange={(e) => setFormData({ ...formData, qualificationDetails: e.target.value })}
                      placeholder="e.g. Punjabi Literature, Guru Nanak Dev University (2020)"
                      className="h-11 rounded-2xl bg-slate-50 dark:bg-slate-800 font-medium"
                    />
                  </div>

                  <div className="space-y-1.5 md:col-span-2">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground">Previous Teaching Experience</Label>
                    <Textarea
                      value={formData.previousExperience}
                      onChange={(e) => setFormData({ ...formData, previousExperience: e.target.value })}
                      placeholder="Years/months serving this institution or prior recognized schools / colleges..."
                      rows={2}
                      className="rounded-2xl bg-slate-50 dark:bg-slate-800 resize-none font-medium text-xs"
                    />
                  </div>

                  <div className="space-y-1.5 md:col-span-2">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground">Remarks</Label>
                    <Textarea
                      value={formData.remarks}
                      onChange={(e) => setFormData({ ...formData, remarks: e.target.value })}
                      placeholder="Any additional notes or institutional endorsements..."
                      rows={2}
                      className="rounded-2xl bg-slate-50 dark:bg-slate-800 resize-none font-medium text-xs"
                    />
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* 7. FINANCIAL & SALARY MATRIX (OPTIONAL EXPANDABLE) */}
            <Card className="rounded-3xl border shadow-sm bg-white dark:bg-slate-900 overflow-hidden">
              <CardHeader className="p-6 pb-4 border-b bg-muted/20">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <CardTitle className="text-sm font-black uppercase tracking-wider text-slate-900 dark:text-slate-100 flex items-center gap-2">
                      <DollarSign className="h-4 w-4 text-emerald-600" /> Financial &amp; Banking Matrix {isSelfService && '(Institutional Payroll - Locked)'}
                    </CardTitle>
                    <CardDescription className="text-xs font-semibold text-muted-foreground">
                      {isSelfService 
                        ? 'Salary rates, pay scales, and groups are regulated by Institutional Appointment Authority & Head Office Payroll Board (Read-only).'
                        : 'Initial payroll rates and bank details (can also be synced later via Salary Desk).'}
                    </CardDescription>
                  </div>
                  {isSelfService && (
                    <Badge variant="outline" className="text-[9px] font-black uppercase text-amber-700 bg-amber-100/60 border-amber-300 self-start sm:self-auto gap-1">
                      <ShieldCheck className="h-3 w-3" /> Locked by Authority
                    </Badge>
                  )}
                </div>
              </CardHeader>
              <CardContent className="p-6">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground">Institutional Group</Label>
                    <Select
                      disabled={isSelfService}
                      value={formData.groupId}
                      onValueChange={(val) => setFormData({ ...formData, groupId: val })}
                    >
                      <SelectTrigger className="h-11 rounded-2xl bg-slate-50 dark:bg-slate-800 font-bold">
                        <SelectValue placeholder="Standalone" />
                      </SelectTrigger>
                      <SelectContent className="rounded-2xl">
                        <SelectItem value="none">No Group (Standalone)</SelectItem>
                        {(employeeGroups || []).map((g) => (
                          <SelectItem key={g.id} value={g.id} className="font-bold">
                            {g.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground">Wage Basis / Calculation</Label>
                    <Select
                      disabled={isSelfService}
                      value={formData.calculationSource}
                      onValueChange={(val: any) => setFormData({ ...formData, calculationSource: val })}
                    >
                      <SelectTrigger className="h-11 rounded-2xl bg-slate-50 dark:bg-slate-800 font-bold">
                        <SelectValue placeholder="Basic Salary" />
                      </SelectTrigger>
                      <SelectContent className="rounded-2xl">
                        <SelectItem value="Basic Salary" className="font-bold">Basic Salary</SelectItem>
                        <SelectItem value="Daily Wage" className="font-bold">Daily Wage</SelectItem>
                        <SelectItem value="Gross Salary" className="font-bold">Gross Salary</SelectItem>
                        <SelectItem value="Monthly Rent" className="font-bold">Monthly Rent</SelectItem>
                        <SelectItem value="Part-time" className="font-bold">Part-time</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  {(formData.calculationSource === 'Monthly Rent' || fleet.length > 0) && (
                    <div className="col-span-full space-y-4 p-5 rounded-3xl bg-indigo-50/50 dark:bg-indigo-950/20 border-2 border-dashed border-indigo-200 dark:border-indigo-800 animate-in fade-in-50 duration-300">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                          <Label className="text-xs font-bold text-indigo-950 dark:text-indigo-200">Parent Contractor Entity</Label>
                          <Select
                            value={formData.contractorId}
                            onValueChange={(val) => setFormData(prev => ({ ...prev, contractorId: val }))}
                            disabled={isSelfService}
                          >
                            <SelectTrigger className="h-11 rounded-2xl bg-white dark:bg-slate-900 border-indigo-200 font-bold text-indigo-900 dark:text-indigo-100">
                              <SelectValue placeholder="Standalone staff / No Contractor" />
                            </SelectTrigger>
                            <SelectContent className="rounded-2xl">
                              <SelectItem value="none" className="font-bold">No Contractor (Direct Pay)</SelectItem>
                              {(parties || []).filter(p => p.type === 'Vendor' || (p.type as string) === 'Both' || p.category?.toLowerCase().includes('contractor') || p.category?.toLowerCase().includes('transport')).map(p => (
                                <SelectItem key={p.id} value={p.id} className="font-bold">{p.name} {p.gstin ? `(${p.gstin})` : ''}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <p className="text-[10px] text-muted-foreground">Attach staff or transport fleet to parent vendor ledger account for commercial disbursements.</p>
                        </div>
                      </div>

                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pt-2 border-t border-indigo-200/50">
                        <div className="flex items-center gap-2">
                          <div className="h-7 w-7 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-xs">
                            <Bus className="h-4 w-4" />
                          </div>
                          <div>
                            <Label className="text-xs font-black uppercase tracking-wider text-indigo-950 dark:text-indigo-200 block">
                              Vendor Transport Fleet Matrix ({fleet.length} Vehicles)
                            </Label>
                            <p className="text-[10px] text-indigo-700/80 dark:text-indigo-300/80">Configure multiple transport vehicles, route numbers, and monthly payouts for this contractor/vendor.</p>
                          </div>
                        </div>
                        {!isSelfService && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-8 rounded-xl font-bold bg-white dark:bg-slate-900 text-indigo-600 border-indigo-200 shadow-xs hover:bg-indigo-50 shrink-0"
                            onClick={() => {
                              const newFleet = [...fleet, { id: uuidv4(), vanNumber: '', routeNo: '', amount: 0, salaryStructureId: '' }];
                              setFleet(newFleet);
                              const total = newFleet.reduce((sum, v) => sum + (Number(v.amount) || 0), 0);
                              setFormData(prev => ({ ...prev, amount: total }));
                            }}
                          >
                            <Plus className="h-3.5 w-3.5 mr-1" /> Add Vehicle
                          </Button>
                        )}
                      </div>

                      {fleet.length === 0 ? (
                        <div className="p-4 text-center rounded-2xl bg-white/60 dark:bg-slate-900/60 border border-indigo-100 text-xs text-indigo-700 dark:text-indigo-300 font-medium">
                          No vehicles assigned yet. Click &quot;Add Vehicle&quot; to configure multiple vans for this contractor.
                        </div>
                      ) : (
                        <div className="space-y-2.5">
                          {fleet.map((van, index) => (
                            <div key={van.id || index} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end bg-white dark:bg-slate-900 p-3.5 rounded-2xl shadow-xs border border-indigo-100 dark:border-indigo-900">
                              <div className="sm:col-span-4 space-y-1">
                                <Label className="text-[9px] font-black uppercase text-muted-foreground">Van Reg No. *</Label>
                                <Input
                                  readOnly={isSelfService}
                                  placeholder="PB 02 AB 1234"
                                  value={van.vanNumber || ''}
                                  onChange={(e) => {
                                    if (isSelfService) return;
                                    const updated = [...fleet];
                                    updated[index] = { ...updated[index], vanNumber: e.target.value.toUpperCase() };
                                    setFleet(updated);
                                  }}
                                  className="h-9 rounded-xl font-mono font-bold text-xs uppercase"
                                />
                              </div>
                              <div className="sm:col-span-3 space-y-1">
                                <Label className="text-[9px] font-black uppercase text-muted-foreground">Route No.</Label>
                                <Input
                                  readOnly={isSelfService}
                                  placeholder="Route 1"
                                  value={van.routeNo || ''}
                                  onChange={(e) => {
                                    if (isSelfService) return;
                                    const updated = [...fleet];
                                    updated[index] = { ...updated[index], routeNo: e.target.value };
                                    setFleet(updated);
                                  }}
                                  className="h-9 rounded-xl font-bold text-xs"
                                />
                              </div>
                              <div className="sm:col-span-4 space-y-1">
                                <Label className="text-[9px] font-black uppercase text-muted-foreground">Monthly Rent (₹) *</Label>
                                <Input
                                  readOnly={isSelfService}
                                  type="number"
                                  value={van.amount ?? 0}
                                  onChange={(e) => {
                                    if (isSelfService) return;
                                    const val = Number(e.target.value) || 0;
                                    const updated = [...fleet];
                                    updated[index] = { ...updated[index], amount: val };
                                    setFleet(updated);
                                    const total = updated.reduce((sum, v) => sum + (Number(v.amount) || 0), 0);
                                    setFormData(prev => ({ ...prev, amount: total }));
                                  }}
                                  className="h-9 rounded-xl font-black text-xs text-indigo-700 dark:text-indigo-400 bg-indigo-50/50 dark:bg-indigo-950/50"
                                />
                              </div>
                              {!isSelfService && (
                                <div className="sm:col-span-1 flex justify-end pb-0.5">
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    className="h-8 w-8 text-destructive rounded-full hover:bg-destructive/10"
                                    onClick={() => {
                                      const updated = fleet.filter((_, i) => i !== index);
                                      setFleet(updated);
                                      const total = updated.reduce((sum, v) => sum + (Number(v.amount) || 0), 0);
                                      setFormData(prev => ({ ...prev, amount: total }));
                                    }}
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </Button>
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground">Salary Structure</Label>
                    <Select
                      disabled={isSelfService}
                      value={formData.salaryStructureId}
                      onValueChange={(val) => setFormData({ ...formData, salaryStructureId: val })}
                    >
                      <SelectTrigger className="h-11 rounded-2xl bg-slate-50 dark:bg-slate-800 font-bold">
                        <SelectValue placeholder="Select Structure" />
                      </SelectTrigger>
                      <SelectContent className="rounded-2xl">
                        <SelectItem value="none">No Structure / Default</SelectItem>
                        {(salaryStructures || []).map((s) => (
                          <SelectItem key={s.id} value={s.id} className="font-bold">
                            {s.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground">Salary Structure Effective From</Label>
                    <Input type="date" disabled={isSelfService} value={formData.salaryStructureEffectiveDate} onChange={e => setFormData({ ...formData, salaryStructureEffectiveDate: e.target.value })} className="h-11 rounded-2xl bg-slate-50 dark:bg-slate-800 font-bold" />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground">Working Shift</Label>
                    <Select
                      disabled={isSelfService}
                      value={formData.shiftId}
                      onValueChange={(val) => setFormData({ ...formData, shiftId: val })}
                    >
                      <SelectTrigger className="h-11 rounded-2xl bg-slate-50 dark:bg-slate-800 font-bold">
                        <SelectValue placeholder="Select Shift" />
                      </SelectTrigger>
                      <SelectContent className="rounded-2xl">
                        <SelectItem value="none">Standard General Shift</SelectItem>
                        {(shifts || []).map((s) => (
                          <SelectItem key={s.id} value={s.id} className="font-bold">
                            {s.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground flex items-center justify-between">
                      <span>Sanctioned Basic Pay (INR)</span>
                      {isSelfService && <span className="text-[9px] text-amber-600 font-bold uppercase">Locked</span>}
                    </Label>
                    <Input
                      readOnly={isSelfService}
                      disabled={isSelfService}
                      type="number"
                      value={formData.amount}
                      onChange={(e) => setFormData({ ...formData, amount: Number(e.target.value) || 0 })}
                      className={`h-11 rounded-2xl font-black text-emerald-700 dark:text-emerald-400 ${
                        isSelfService ? 'bg-slate-100 dark:bg-slate-800 cursor-not-allowed opacity-90' : 'bg-slate-50 dark:bg-slate-800'
                      }`}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground flex items-center justify-between">
                      <span>Pay Scale / Title</span>
                      {isSelfService && <span className="text-[9px] text-amber-600 font-bold uppercase">Locked</span>}
                    </Label>
                    <Input
                      readOnly={isSelfService}
                      disabled={isSelfService}
                      value={formData.payScaleName}
                      onChange={(e) => setFormData({ ...formData, payScaleName: e.target.value })}
                      placeholder="e.g. Master Pay Scale"
                      className={`h-11 rounded-2xl font-bold ${
                        isSelfService ? 'bg-slate-100 dark:bg-slate-800 cursor-not-allowed opacity-90' : 'bg-slate-50 dark:bg-slate-800'
                      }`}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground flex items-center justify-between">
                      <span>Pay Grade / Level</span>
                      {isSelfService && <span className="text-[9px] text-amber-600 font-bold uppercase">Locked</span>}
                    </Label>
                    <Input
                      readOnly={isSelfService}
                      disabled={isSelfService}
                      value={formData.grade}
                      onChange={(e) => setFormData({ ...formData, grade: e.target.value })}
                      placeholder="e.g. Level-7"
                      className={`h-11 rounded-2xl font-bold ${
                        isSelfService ? 'bg-slate-100 dark:bg-slate-800 cursor-not-allowed opacity-90' : 'bg-slate-50 dark:bg-slate-800'
                      }`}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground">Biometric Machine ID</Label>
                    <Input
                      value={formData.biometricId}
                      onChange={(e) => setFormData({ ...formData, biometricId: e.target.value })}
                      placeholder="e.g. 1042"
                      className="h-11 rounded-2xl bg-slate-50 dark:bg-slate-800 font-bold"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground">Bank Name</Label>
                    <Input
                      value={formData.bankName}
                      onChange={(e) => setFormData({ ...formData, bankName: e.target.value })}
                      className="h-11 rounded-2xl bg-slate-50 dark:bg-slate-800 font-bold"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground">Bank Account No.</Label>
                    <Input
                      value={formData.accountNumber}
                      onChange={(e) => setFormData({ ...formData, accountNumber: e.target.value })}
                      placeholder="Account number"
                      className="h-11 rounded-2xl bg-slate-50 dark:bg-slate-800 font-mono font-bold"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground">IFSC Code</Label>
                    <Input
                      value={formData.ifscCode}
                      onChange={(e) => setFormData({ ...formData, ifscCode: e.target.value.toUpperCase() })}
                      placeholder="SBIN0001234"
                      className="h-11 rounded-2xl bg-slate-50 dark:bg-slate-800 font-mono font-black uppercase"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground">Bank Branch</Label>
                    <Input
                      value={formData.bankBranch}
                      onChange={(e) => setFormData({ ...formData, bankBranch: e.target.value })}
                      placeholder="Branch name / location"
                      className="h-11 rounded-2xl bg-slate-50 dark:bg-slate-800 font-bold"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground">EPF UAN</Label>
                    <Input
                      value={formData.epfUan}
                      onChange={(e) => setFormData({ ...formData, epfUan: e.target.value })}
                      placeholder="12-digit UAN"
                      className="h-11 rounded-2xl bg-slate-50 dark:bg-slate-800 font-mono font-bold"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground">ESI Number</Label>
                    <Input
                      value={formData.esiNumber}
                      onChange={(e) => setFormData({ ...formData, esiNumber: e.target.value })}
                      placeholder="17-digit IP No."
                      className="h-11 rounded-2xl bg-slate-50 dark:bg-slate-800 font-mono font-bold"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground">Annual Casual Leaves (CL)</Label>
                    <Input
                      type="number"
                      value={formData.allowedCL}
                      onChange={(e) => setFormData({ ...formData, allowedCL: Number(e.target.value) || 0 })}
                      className="h-11 rounded-2xl bg-slate-50 dark:bg-slate-800 font-bold"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground">Annual Medical Leaves (ML)</Label>
                    <Input
                      type="number"
                      value={formData.allowedML}
                      onChange={(e) => setFormData({ ...formData, allowedML: Number(e.target.value) || 0 })}
                      className="h-11 rounded-2xl bg-slate-50 dark:bg-slate-800 font-bold"
                    />
                  </div>
                </div>
              </CardContent>
            </Card>

          </div>
        </ScrollArea>

        {/* Footer Actions matching screenshot */}
        <DialogFooter className="p-6 bg-white dark:bg-slate-900 border-t shrink-0 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="text-xs text-muted-foreground font-semibold flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            <span>SGPC Ledger Institutional Verification Protocol</span>
          </div>

          <div className="flex items-center gap-3 w-full sm:w-auto justify-end">
            <Button
              type="button"
              variant="outline"
              onClick={() => handleSaveProfile(false)}
              disabled={isSaving || isSubmittingReview}
              className="rounded-2xl font-black text-xs h-12 px-6 border-slate-300 hover:bg-slate-100 shadow-sm"
            >
              <Save className="h-4 w-4 mr-2" />
              <span>{isSaving ? 'Saving Profile...' : 'Save Profile'}</span>
            </Button>

            <Button
              type="button"
              onClick={() => handleSaveProfile(true)}
              disabled={isSaving || isSubmittingReview}
              className="rounded-2xl font-black text-xs h-12 px-8 shadow-xl bg-slate-900 hover:bg-slate-800 text-white dark:bg-primary dark:hover:bg-primary/90 gap-2"
            >
              <Send className="h-4 w-4" />
              <span>{isSubmittingReview ? 'Submitting for Review...' : 'Submit for Review'}</span>
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
