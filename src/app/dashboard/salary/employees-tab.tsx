'use client';

import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import GroupsTab from './groups-tab';
import ApplyGroupsTab from './apply-groups-tab';
import RoleManagementTab from '../user-management/role-management-tab';

import * as React from 'react';
import Link from 'next/link';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Edit, PlusCircle, Trash2, User, Calculator, Filter, X, Bus, ShieldCheck, Search, Loader2, Upload, History, Briefcase, BriefcaseBusiness, ChevronRight, CalendarDays, Sparkles, FileSpreadsheet, Award, Layers, Sliders, Mail, Wallet, SlidersHorizontal, Columns, Phone, CreditCard, Calendar, CheckSquare, KeyRound as KeyRoundIcon, MoreVertical, CheckCircle, XCircle, UserMinus, LogOut } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuItem,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useUser } from '@/firebase';
import { useToast } from '@/hooks/use-toast';
import { z } from 'zod';
import { useForm, useFieldArray, UseFormReturn } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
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
import { Input } from '@/components/ui/input';
import { DesignationSelect } from '@/components/common/designation-select';
import { ContractTypeSelect } from '@/components/common/contract-type-select';
import type { Employee, EmployeeGroup, SalaryStructure, Shift, Party, Increment } from '@/lib/types';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Badge } from '@/components/ui/badge';
import { ImportEmployeesDialog } from '@/components/employees/import-employees-dialog';
import { format, parseISO, isValid } from 'date-fns';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { v4 as uuidv4 } from 'uuid';
import { 
  AddIncrementDialog, 
  IncrementHistoryDialog, 
  COMMON_PAY_SCALES, 
  COMMON_GRADES 
} from '@/components/salary/increment-management-dialogs';
import { EmployeeDocumentsDialog } from '@/components/staff-documents/employee-documents-dialog';
import { StaffDossierDialog } from '@/components/staff-documents/staff-dossier-dialog';
import { AddStaffDossierDialog } from '@/components/staff-documents/add-staff-dossier-dialog';
import { LinkStaffAccountDialog } from '@/components/staff-documents/link-staff-account-dialog';
import { DownloadSignupCodesDialog } from '@/components/staff-documents/download-signup-codes-dialog';
import { MapExistingStaffAccountsDialog } from '@/components/staff-documents/map-existing-staff-accounts-dialog';
import { GenerateSignupCodeDialog } from '@/components/staff-documents/generate-signup-code-dialog';
import { EightyNineDayCard } from '@/components/salary/eighty-nine-day-card';
import { EightyNineDaySchedulerDialog } from '@/components/salary/eighty-nine-day-scheduler-dialog';
import { calculate89DayEndDate, format89DayShortDate } from '@/lib/eighty-nine-days';
import { hasPermission } from '@/lib/permission-presets';

const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'decimal',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const fleetItemSchema = z.object({
    id: z.string().optional(),
    vanNumber: z.string().min(1, "Van number required."),
    routeNo: z.string().optional(),
    amount: z.coerce.number().min(0, "Rent must be non-negative.").default(0),
    salaryStructureId: z.string().optional(),
});

const employeeFormSchema = z.object({
  srNo: z.coerce.number().optional(),
  title: z.string().optional(),
  name: z.string().min(1, "Staff identity/name is mandatory."),
  groupId: z.string().optional(),
  shiftId: z.string().optional(),
  designation: z.string().optional().default("Staff"),
  appointmentDate: z.string().optional(),
  dateOfBirth: z.string().optional(),
  contractStartDate: z.string().optional(),
  contractEndDate: z.string().optional(),
  calculationSource: z.string().optional().default("Basic Salary"),
  amount: z.coerce.number().min(1, "Salary rate/amount is mandatory.").default(0),
  payScaleName: z.string().optional(),
  grade: z.string().optional(),
  fleet: z.array(fleetItemSchema).optional(),
  contractType: z.string().optional(),
  status: z.string().optional(),
  accountNumber: z.string().optional(),
  ifscCode: z.string().optional(),
  salaryStructureId: z.string().optional(),
  description: z.string().optional(),
  biometricId: z.string().min(1, "Biometric ID is mandatory for all staff."),
  phoneNumber: z.string().optional(),
  privateVanMobile: z.string().optional(),
  contractorId: z.string().optional(),
  // SGPC Institutional Norm Fields
  fatherOrHusbandName: z.string().optional(),
  motherName: z.string().optional(),
  gender: z.string().optional(),
  bloodGroup: z.string().optional(),
  maritalStatus: z.string().optional(),
  amritdhariStatus: z.string().optional(),
  aadhaarNumber: z.string().optional(),
  panNumber: z.string().optional(),
  epfUan: z.string().optional(),
  esiNumber: z.string().optional(),
  bankName: z.string().optional(),
  bankBranch: z.string().optional(),
  permanentAddress: z.string().optional(),
  emergencyContact: z.string().optional(),
  emergencyPhone: z.string().optional(),
  highestQualification: z.string().optional(),
  qualificationDetails: z.string().optional(),
  joiningDate: z.string().optional(),
  confirmationDate: z.string().optional(),
  retirementDate: z.string().optional(),
  appointmentOrderNo: z.string().optional(),
  appointmentOrderDate: z.string().optional(),
  // Leave Quotas & Policy Fields
  allowedCL: z.coerce.number().min(0, "CL cannot be negative").default(12),
  allowedML: z.coerce.number().min(0, "ML cannot be negative").default(10),
  allowedOtherLeaves: z.coerce.number().min(0).default(0),
  allowedLeavesPerMonth: z.coerce.number().min(0).default(1),
  carriedForwardLeaves: z.coerce.number().min(0).default(0),
  leaveBalanceYear: z.coerce.number().optional(),
  leaveNotes: z.string().optional(),
});

type EmployeeFormValues = z.infer<typeof employeeFormSchema>;

const formatEmployeeForForm = (emp: Employee): EmployeeFormValues => ({
  srNo: emp.srNo ?? undefined,
  title: emp.title || "",
  name: emp.name || "",
  groupId: emp.groupId || "none",
  shiftId: emp.shiftId || "none",
  designation: emp.designation || "",
  appointmentDate: emp.appointmentDate ? emp.appointmentDate.split("T")[0] : "",
  dateOfBirth: emp.dateOfBirth ? emp.dateOfBirth.split("T")[0] : "",
  contractStartDate: emp.contractStartDate ? emp.contractStartDate.split("T")[0] : "",
  contractEndDate: emp.contractEndDate ? emp.contractEndDate.split("T")[0] : "",
  calculationSource: emp.calculationSource || "Basic Salary",
  amount: emp.amount ?? 0,
  payScaleName: emp.payScaleName || "",
  grade: emp.grade || "",
  fleet: (emp.fleet || []).map(v => ({
    id: v.id || uuidv4(),
    vanNumber: v.vanNumber || "",
    routeNo: v.routeNo || "",
    amount: v.amount ?? 0,
    salaryStructureId: v.salaryStructureId || "none",
  })),
  contractType: emp.contractType || "Regular",
  status: emp.status || "Active",
  accountNumber: emp.accountNumber || "",
  ifscCode: emp.ifscCode || "",
  salaryStructureId: emp.salaryStructureId || "none",
  description: emp.description || "",
  biometricId: emp.biometricId ? String(emp.biometricId) : "",
  phoneNumber: emp.phoneNumber || "",
  privateVanMobile: emp.privateVanMobile || "",
  contractorId: emp.contractorId || "none",
  // SGPC Fields
  fatherOrHusbandName: emp.fatherOrHusbandName || "",
  motherName: emp.motherName || "",
  gender: emp.gender || "Male",
  bloodGroup: emp.bloodGroup || "",
  maritalStatus: emp.maritalStatus || "Married",
  amritdhariStatus: emp.amritdhariStatus || "Non-Amritdhari",
  aadhaarNumber: emp.aadhaarNumber || "",
  panNumber: emp.panNumber || "",
  epfUan: emp.epfUan || "",
  esiNumber: emp.esiNumber || "",
  bankName: emp.bankName || "",
  bankBranch: emp.bankBranch || "",
  permanentAddress: emp.permanentAddress || "",
  emergencyContact: emp.emergencyContact || "",
  emergencyPhone: emp.emergencyPhone || "",
  highestQualification: emp.highestQualification || "",
  qualificationDetails: emp.qualificationDetails || "",
  joiningDate: emp.joiningDate ? emp.joiningDate.split("T")[0] : "",
  confirmationDate: emp.confirmationDate ? emp.confirmationDate.split("T")[0] : "",
  retirementDate: emp.retirementDate ? emp.retirementDate.split("T")[0] : "",
  appointmentOrderNo: emp.appointmentOrderNo || "",
  appointmentOrderDate: emp.appointmentOrderDate ? emp.appointmentOrderDate.split("T")[0] : "",
  // Leave Quotas
  allowedCL: emp.allowedCL ?? 12,
  allowedML: emp.allowedML ?? 10,
  allowedOtherLeaves: emp.allowedOtherLeaves ?? 0,
  allowedLeavesPerMonth: emp.allowedLeavesPerMonth ?? 1,
  carriedForwardLeaves: emp.carriedForwardLeaves ?? 0,
  leaveBalanceYear: emp.leaveBalanceYear ?? new Date().getFullYear(),
  leaveNotes: emp.leaveNotes || "",
});

function EmployeeFormContent({ form, employeeGroups, salaryStructures, shifts, parties, roles }: { form: UseFormReturn<EmployeeFormValues>, employeeGroups: EmployeeGroup[], salaryStructures: SalaryStructure[], shifts: Shift[], parties: Party[], roles: any[] }) {
    const [showOtherDesignation, setShowOtherDesignation] = React.useState(false);
    const vendors = React.useMemo(() => (parties || []).filter(p => p.type === "Vendor"), [parties]);

    React.useEffect(() => {
        const currentDesignation = form.getValues("designation");
        if (currentDesignation) {
            const hasRole = (roles || []).some(r => r.name === currentDesignation);
            if (!hasRole) {
                setShowOtherDesignation(true);
            }
        }
    }, [roles, form]);
    
    const selectedGroupId = form.watch("groupId");
    const calculationSource = form.watch("calculationSource");
    const watchedContractorId = form.watch("contractorId");
    const watchedFleet = form.watch("fleet");

    const isVanContractor = React.useMemo(() => {
        if (calculationSource === 'Monthly Rent') return true;
        if (watchedContractorId && watchedContractorId !== "none") return true;
        if (watchedFleet && watchedFleet.length > 0) return true;
        if (!selectedGroupId || selectedGroupId === "none") return false;
        const group = (employeeGroups || []).find(g => g.id === selectedGroupId);
        if (!group) return false;
        const name = group.name.toLowerCase();
        return (name.includes('van') || name.includes('transport') || name.includes('contractor')) || group.calculationSource === 'Monthly Rent';
    }, [selectedGroupId, employeeGroups, calculationSource, watchedContractorId, watchedFleet]);

    const { fields: fleetFields, append: appendVan, remove: removeVan } = useFieldArray({
        control: form.control,
        name: "fleet"
    });

    React.useEffect(() => {
        if (isVanContractor && watchedFleet && watchedFleet.length > 0) {
            const total = watchedFleet.reduce((sum, van) => sum + (Number(van.amount) || 0), 0);
            if (total > 0) {
                form.setValue("amount", total);
            }
        }
    }, [watchedFleet, isVanContractor, form]);

    React.useEffect(() => {
        if (selectedGroupId && selectedGroupId !== "none") {
            const group = (employeeGroups || []).find(g => g.id === selectedGroupId);
            if (group?.calculationSource) {
                form.setValue("calculationSource", group.calculationSource);
            }
        }
    }, [selectedGroupId, employeeGroups, form]);

    const handleDesignationChange = (value: string) => {
        if (value === "Other") {
            setShowOtherDesignation(true);
            form.setValue("designation", "");
        } else {
            setShowOtherDesignation(false);
            form.setValue("designation", value);
        }
    };

    return (
        <ScrollArea className="flex-1 text-slate-900">
            <div className="p-8 space-y-10 text-slate-900">
                <div className="space-y-6">
                    <Label className="text-xs font-black uppercase tracking-[0.2em] text-primary flex items-center gap-2">
                        <User className="h-4 w-4" /> Identity & Contract Matrix
                    </Label>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 text-slate-900">
                        <FormField control={form.control} name="srNo" render={({ field }) => (
                            <FormItem>
                                <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Registry Index</FormLabel>
                                <FormControl><Input type="number" {...field} value={field.value ?? ''} onChange={(e) => field.onChange(e.target.value === '' ? undefined : Number(e.target.value))} className="h-11 rounded-2xl bg-muted/50 border-none font-bold shadow-inner text-slate-900" /></FormControl>
                            </FormItem>
                        )} />
                        <FormField control={form.control} name="title" render={({ field }) => (
                            <FormItem>
                                <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Title</FormLabel>
                                <Select onValueChange={field.onChange} value={field.value || undefined}>
                                    <FormControl><SelectTrigger className="h-11 rounded-2xl bg-muted/50 border-none font-bold text-slate-900"><SelectValue /></SelectTrigger></FormControl>
                                    <SelectContent className="rounded-2xl shadow-2xl text-slate-900">
                                        <SelectItem value="Mr." className="font-bold">Mr.</SelectItem>
                                        <SelectItem value="Mrs." className="font-bold">Mrs.</SelectItem>
                                        <SelectItem value="Ms." className="font-bold">Ms.</SelectItem>
                                    </SelectContent>
                                </Select>
                            </FormItem>
                        )} />
                        <FormField control={form.control} name="name" render={({ field }) => (
                            <FormItem>
                                <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Identity Name*</FormLabel>
                                <FormControl><Input {...field} value={field.value || ''} placeholder="Full Name or Contractor ID" className="h-11 rounded-2xl bg-muted/50 border-none font-black text-slate-900 shadow-inner" /></FormControl>
                                <FormMessage />
                            </FormItem>
                        )} />
                        
                        <FormField control={form.control} name="contractType" render={({ field }) => (
                            <FormItem>
                                <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Contract Category*</FormLabel>
                                <FormControl>
                                    <ContractTypeSelect
                                        value={field.value}
                                        onValueChange={(val) => {
                                            field.onChange(val);
                                            if (val === '89 Days') {
                                                const currentStart = form.getValues("contractStartDate") || new Date().toISOString().split('T')[0];
                                                form.setValue("contractStartDate", currentStart);
                                                const autoEnd = calculate89DayEndDate(currentStart);
                                                form.setValue("contractEndDate", autoEnd);
                                            }
                                        }}
                                    />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                        )} />

                        <FormField control={form.control} name="contractStartDate" render={({ field }) => (
                            <FormItem>
                                <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1 flex items-center justify-between">
                                    <span>Contract Start</span>
                                    {form.watch("contractType") === '89 Days' && (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                if (field.value) {
                                                    const autoEnd = calculate89DayEndDate(field.value);
                                                    form.setValue("contractEndDate", autoEnd, { shouldDirty: true });
                                                }
                                            }}
                                            className="text-[9px] font-bold text-amber-600 hover:text-amber-700 underline"
                                        >
                                            Auto-Calc 89d
                                        </button>
                                    )}
                                </FormLabel>
                                <FormControl>
                                    <Input
                                        type="date"
                                        {...field}
                                        value={field.value || ''}
                                        onChange={(e) => {
                                            field.onChange(e);
                                            if (form.getValues("contractType") === '89 Days' && e.target.value) {
                                                const autoEnd = calculate89DayEndDate(e.target.value);
                                                form.setValue("contractEndDate", autoEnd, { shouldDirty: true });
                                            }
                                        }}
                                        className="h-11 rounded-2xl bg-muted/50 border-none font-bold text-slate-900 shadow-inner"
                                    />
                                </FormControl>
                            </FormItem>
                        )} />

                        <FormField control={form.control} name="contractEndDate" render={({ field }) => (
                            <FormItem>
                                <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">
                                    {form.watch("contractType") === '89 Days' ? '89th Day End Date*' : 'Contract End (Optional)'}
                                </FormLabel>
                                <FormControl><Input type="date" {...field} value={field.value || ''} className="h-11 rounded-2xl bg-muted/50 border-none font-bold text-slate-900 shadow-inner" /></FormControl>
                            </FormItem>
                        )} />

                        {form.watch("contractType") === '89 Days' && (
                            <div className="col-span-1 md:col-span-2 lg:col-span-3">
                                <EightyNineDayCard
                                    startDate={form.watch("contractStartDate")}
                                    endDate={form.watch("contractEndDate")}
                                    onApplyDates={(start, end) => {
                                        form.setValue("contractStartDate", start, { shouldDirty: true });
                                        form.setValue("contractEndDate", end, { shouldDirty: true });
                                    }}
                                />
                            </div>
                        )}
                    </div>
                </div>

                <Separator className="opacity-50" />

                <div className="space-y-6">
                    <Label className="text-xs font-black uppercase tracking-[0.2em] text-primary flex items-center gap-2">
                        <ShieldCheck className="h-4 w-4" /> SGPC Personal & Demographic Particulars
                    </Label>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 text-slate-900">
                        <FormField control={form.control} name="fatherOrHusbandName" render={({ field }) => (
                            <FormItem>
                                <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Father's / Husband's Name*</FormLabel>
                                <FormControl><Input {...field} value={field.value || ''} placeholder="e.g. S. Harbhajan Singh" className="h-11 rounded-2xl bg-muted/50 border-none font-bold text-slate-900 shadow-inner" /></FormControl>
                            </FormItem>
                        )} />
                        <FormField control={form.control} name="motherName" render={({ field }) => (
                            <FormItem>
                                <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Mother's Name</FormLabel>
                                <FormControl><Input {...field} value={field.value || ''} placeholder="Mother's name" className="h-11 rounded-2xl bg-muted/50 border-none font-bold text-slate-900 shadow-inner" /></FormControl>
                            </FormItem>
                        )} />
                        <FormField control={form.control} name="dateOfBirth" render={({ field }) => (
                            <FormItem>
                                <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Date of Birth (DOB)</FormLabel>
                                <FormControl><Input type="date" {...field} value={field.value || ''} className="h-11 rounded-2xl bg-muted/50 border-none font-bold text-slate-900 shadow-inner" /></FormControl>
                            </FormItem>
                        )} />
                        <FormField control={form.control} name="gender" render={({ field }) => (
                            <FormItem>
                                <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Gender</FormLabel>
                                <Select onValueChange={field.onChange} value={field.value || 'Male'}>
                                    <FormControl><SelectTrigger className="h-11 rounded-2xl bg-muted/50 border-none font-bold text-slate-900 shadow-inner"><SelectValue /></SelectTrigger></FormControl>
                                    <SelectContent className="rounded-2xl shadow-2xl text-slate-900">
                                        <SelectItem value="Male" className="font-bold">Male</SelectItem>
                                        <SelectItem value="Female" className="font-bold">Female</SelectItem>
                                        <SelectItem value="Other" className="font-bold">Other</SelectItem>
                                    </SelectContent>
                                </Select>
                            </FormItem>
                        )} />
                        <FormField control={form.control} name="bloodGroup" render={({ field }) => (
                            <FormItem>
                                <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Blood Group</FormLabel>
                                <FormControl><Input {...field} value={field.value || ''} placeholder="e.g. B+, O+" className="h-11 rounded-2xl bg-muted/50 border-none font-bold text-slate-900 shadow-inner" /></FormControl>
                            </FormItem>
                        )} />
                        <FormField control={form.control} name="maritalStatus" render={({ field }) => (
                            <FormItem>
                                <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Marital Status</FormLabel>
                                <Select onValueChange={field.onChange} value={field.value || 'Married'}>
                                    <FormControl><SelectTrigger className="h-11 rounded-2xl bg-muted/50 border-none font-bold text-slate-900 shadow-inner"><SelectValue /></SelectTrigger></FormControl>
                                    <SelectContent className="rounded-2xl shadow-2xl text-slate-900">
                                        <SelectItem value="Married" className="font-bold">Married</SelectItem>
                                        <SelectItem value="Single" className="font-bold">Single</SelectItem>
                                        <SelectItem value="Widowed" className="font-bold">Widowed</SelectItem>
                                        <SelectItem value="Divorced" className="font-bold">Divorced</SelectItem>
                                    </SelectContent>
                                </Select>
                            </FormItem>
                        )} />
                        <FormField control={form.control} name="amritdhariStatus" render={({ field }) => (
                            <FormItem>
                                <FormLabel className="text-[10px] font-black uppercase text-indigo-700 ml-1">Amritdhari Status (SGPC)</FormLabel>
                                <Select onValueChange={field.onChange} value={field.value || 'Non-Amritdhari'}>
                                    <FormControl><SelectTrigger className="h-11 rounded-2xl bg-muted/50 border-none font-bold text-indigo-900 shadow-inner border-indigo-200"><SelectValue /></SelectTrigger></FormControl>
                                    <SelectContent className="rounded-2xl shadow-2xl text-slate-900">
                                        <SelectItem value="Amritdhari" className="font-bold text-indigo-700">Amritdhari (ਅੰਮ੍ਰਿਤਧਾਰੀ)</SelectItem>
                                        <SelectItem value="Non-Amritdhari" className="font-bold">Non-Amritdhari</SelectItem>
                                        <SelectItem value="Sehajdhari" className="font-bold">Sehajdhari</SelectItem>
                                    </SelectContent>
                                </Select>
                            </FormItem>
                        )} />
                        <FormField control={form.control} name="aadhaarNumber" render={({ field }) => (
                            <FormItem>
                                <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Aadhaar (UID 12-Digit)</FormLabel>
                                <FormControl><Input {...field} value={field.value || ''} placeholder="XXXX XXXX XXXX" className="h-11 rounded-2xl bg-muted/50 border-none font-mono font-bold text-slate-900 shadow-inner" /></FormControl>
                            </FormItem>
                        )} />
                        <FormField control={form.control} name="panNumber" render={({ field }) => (
                            <FormItem>
                                <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Income Tax PAN</FormLabel>
                                <FormControl><Input {...field} value={field.value || ''} onChange={(e) => field.onChange(e.target.value.toUpperCase())} placeholder="ABCDE1234F" className="h-11 rounded-2xl bg-muted/50 border-none font-mono font-black uppercase text-slate-900 shadow-inner" /></FormControl>
                            </FormItem>
                        )} />
                        <FormField control={form.control} name="emergencyContact" render={({ field }) => (
                            <FormItem>
                                <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Emergency Contact Person</FormLabel>
                                <FormControl><Input {...field} value={field.value || ''} placeholder="Relative / guardian name" className="h-11 rounded-2xl bg-muted/50 border-none font-bold text-slate-900 shadow-inner" /></FormControl>
                            </FormItem>
                        )} />
                        <FormField control={form.control} name="emergencyPhone" render={({ field }) => (
                            <FormItem>
                                <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Emergency Phone</FormLabel>
                                <FormControl><Input {...field} value={field.value || ''} placeholder="Emergency mobile" className="h-11 rounded-2xl bg-muted/50 border-none font-bold text-slate-900 shadow-inner" /></FormControl>
                            </FormItem>
                        )} />
                        <FormField control={form.control} name="permanentAddress" render={({ field }) => (
                            <FormItem className="md:col-span-3">
                                <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Permanent Residential Address</FormLabel>
                                <FormControl><Input {...field} value={field.value || ''} placeholder="Village/City, Post Office, Tehsil, District, State..." className="h-11 rounded-2xl bg-muted/50 border-none font-medium text-slate-900 shadow-inner" /></FormControl>
                            </FormItem>
                        )} />
                    </div>
                </div>

                <Separator className="opacity-50" />

                <div className="space-y-6">
                    <Label className="text-xs font-black uppercase tracking-[0.2em] text-muted-foreground flex items-center gap-2">
                        <Briefcase className="h-4 w-4" /> Professional Profile & Academic Records
                    </Label>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 text-slate-900">
                        <FormField control={form.control} name="designation" render={({ field }) => (
                            <FormItem>
                                <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Designation*</FormLabel>
                                <FormControl>
                                    <DesignationSelect
                                        value={field.value}
                                        onValueChange={field.onChange}
                                    />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                        )} />
                        <FormField control={form.control} name="groupId" render={({ field }) => (
                            <FormItem>
                                <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Institutional Group*</FormLabel>
                                <Select onValueChange={field.onChange} value={field.value || "none"}>
                                    <FormControl><SelectTrigger className="h-11 rounded-2xl bg-muted/50 border-none font-bold text-slate-900 shadow-inner"><SelectValue placeholder="Select group" /></SelectTrigger></FormControl>
                                    <SelectContent className="rounded-2xl shadow-2xl text-slate-900">
                                        <SelectItem value="none">No Group (Standalone)</SelectItem>
                                        {(employeeGroups || []).sort((a,b) => (a.srNo || 99)-(b.srNo || 99)).map(g => <SelectItem key={g.id} value={g.id} className="font-bold">{g.name}</SelectItem>)}
                                    </SelectContent>
                                </Select>
                            </FormItem>
                        )} />
                        <FormField control={form.control} name="phoneNumber" render={({ field }) => (
                            <FormItem>
                                <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Primary Mobile</FormLabel>
                                <FormControl><Input {...field} value={field.value || ''} className="h-11 rounded-2xl bg-muted/50 border-none font-black shadow-inner text-slate-900" /></FormControl>
                            </FormItem>
                        )} />
                        <FormField control={form.control} name="appointmentDate" render={({ field }) => (
                            <FormItem>
                                <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Date of Appointment</FormLabel>
                                <FormControl><Input type="date" {...field} value={field.value || ''} className="h-11 rounded-2xl bg-muted/50 border-none font-bold text-slate-900 shadow-inner" /></FormControl>
                            </FormItem>
                        )} />
                        <FormField control={form.control} name="appointmentOrderNo" render={({ field }) => (
                            <FormItem>
                                <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Appointment Order No.</FormLabel>
                                <FormControl><Input {...field} value={field.value || ''} placeholder="e.g. SGPC/ED/2024/782" className="h-11 rounded-2xl bg-muted/50 border-none font-bold text-slate-900 shadow-inner" /></FormControl>
                            </FormItem>
                        )} />
                        <FormField control={form.control} name="appointmentOrderDate" render={({ field }) => (
                            <FormItem>
                                <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Order Date</FormLabel>
                                <FormControl><Input type="date" {...field} value={field.value || ''} className="h-11 rounded-2xl bg-muted/50 border-none font-bold text-slate-900 shadow-inner" /></FormControl>
                            </FormItem>
                        )} />
                        <FormField control={form.control} name="joiningDate" render={({ field }) => (
                            <FormItem>
                                <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Duty Joining Date</FormLabel>
                                <FormControl><Input type="date" {...field} value={field.value || ''} className="h-11 rounded-2xl bg-muted/50 border-none font-bold text-slate-900 shadow-inner" /></FormControl>
                            </FormItem>
                        )} />
                        <FormField control={form.control} name="confirmationDate" render={({ field }) => (
                            <FormItem>
                                <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Confirmation Date</FormLabel>
                                <FormControl><Input type="date" {...field} value={field.value || ''} className="h-11 rounded-2xl bg-muted/50 border-none font-bold text-slate-900 shadow-inner" /></FormControl>
                            </FormItem>
                        )} />
                        <FormField control={form.control} name="retirementDate" render={({ field }) => (
                            <FormItem>
                                <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Superannuation / Retirement</FormLabel>
                                <FormControl><Input type="date" {...field} value={field.value || ''} className="h-11 rounded-2xl bg-muted/50 border-none font-bold text-slate-900 shadow-inner" /></FormControl>
                            </FormItem>
                        )} />
                        <FormField control={form.control} name="highestQualification" render={({ field }) => (
                            <FormItem>
                                <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Highest Qualification</FormLabel>
                                <FormControl><Input {...field} value={field.value || ''} placeholder="e.g. M.A., B.Ed / M.Com" className="h-11 rounded-2xl bg-muted/50 border-none font-bold text-slate-900 shadow-inner" /></FormControl>
                            </FormItem>
                        )} />
                        <FormField control={form.control} name="qualificationDetails" render={({ field }) => (
                            <FormItem className="md:col-span-2">
                                <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Specialization & University</FormLabel>
                                <FormControl><Input {...field} value={field.value || ''} placeholder="e.g. Punjabi Literature, GNDU (2018)" className="h-11 rounded-2xl bg-muted/50 border-none font-medium text-slate-900 shadow-inner" /></FormControl>
                            </FormItem>
                        )} />
                    </div>
                </div>

                {isVanContractor && (
                    <>
                        <Separator className="opacity-50" />
                        <div className="space-y-6 animate-in fade-in slide-in-from-top-2 duration-500 text-slate-900">
                            <Label className="text-xs font-black uppercase tracking-[0.2em] text-indigo-600 flex items-center gap-2">
                                <Bus className="h-4 w-4" /> Contractor Fleet Matrix
                            </Label>
                            <div className="space-y-6 bg-indigo-50/30 p-8 rounded-[2.5rem] border-2 border-dashed border-indigo-100 text-slate-900">
                                <FormField control={form.control} name="contractorId" render={({ field }) => (
                                    <FormItem className="max-w-md text-slate-900">
                                        <FormLabel className="text-[10px] font-black uppercase text-indigo-700 ml-1">Parent Contractor Entity</FormLabel>
                                        <Select onValueChange={field.onChange} value={field.value || "none"}>
                                            <FormControl><SelectTrigger className="h-11 rounded-2xl bg-white border-none shadow-sm font-bold text-indigo-900"><SelectValue placeholder="Standalone staff" /></SelectTrigger></FormControl>
                                            <SelectContent className="rounded-2xl shadow-2xl text-slate-900">
                                                <SelectItem value="none">No Contractor (Direct Pay)</SelectItem>
                                                {vendors.map(v => <SelectItem key={v.id} value={v.id} className="font-bold">{v.name}</SelectItem>)}
                                            </SelectContent>
                                        </Select>
                                    </FormItem>
                                )} />
                                
                                <div className="space-y-4">
                                    <div className="flex items-center justify-between text-slate-900">
                                        <Label className="text-[10px] font-black uppercase text-indigo-700 ml-1">Fleet Inventory & Per-Van Rules</Label>
                                        <Button type="button" variant="outline" size="sm" className="rounded-xl font-bold bg-white text-indigo-600 border-indigo-200 shadow-sm" onClick={() => appendVan({ id: uuidv4(), vanNumber: "", routeNo: "", amount: 0, salaryStructureId: "" })}>
                                            <PlusCircle className="h-3.5 w-3.5 mr-1.5" /> Add Vehicle
                                        </Button>
                                    </div>
                                    
                                    <div className="space-y-3">
                                        {fleetFields.map((field, index) => (
                                            <div key={field.id} className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end bg-white p-4 rounded-2xl shadow-sm border border-indigo-100">
                                                <FormField control={form.control} name={`fleet.${index}.vanNumber`} render={({ field: fieldProp }) => (
                                                    <FormItem className="md:col-span-3">
                                                        <FormLabel className="text-[9px] font-black uppercase opacity-50">Van Reg No.*</FormLabel>
                                                        <FormControl><Input placeholder="PB-11-..." {...fieldProp} value={fieldProp.value || ''} className="h-9 rounded-xl bg-muted/50 border-none font-bold text-slate-900" /></FormControl>
                                                    </FormItem>
                                                )} />
                                                <FormField control={form.control} name={`fleet.${index}.routeNo`} render={({ field: fieldProp }) => (
                                                    <FormItem className="md:col-span-2">
                                                        <FormLabel className="text-[9px] font-black uppercase opacity-50">Route No.</FormLabel>
                                                        <FormControl><Input placeholder="1" {...fieldProp} value={fieldProp.value || ''} className="h-9 rounded-xl bg-muted/50 border-none font-bold text-slate-900" /></FormControl>
                                                    </FormItem>
                                                )} />
                                                <FormField control={form.control} name={`fleet.${index}.amount`} render={({ field: fieldProp }) => (
                                                    <FormItem className="md:col-span-3 text-slate-900">
                                                        <FormLabel className="text-[9px] font-black uppercase opacity-50">Monthly Rent (INR)*</FormLabel>
                                                        <FormControl><Input type="number" {...fieldProp} value={fieldProp.value ?? 0} onChange={(e) => fieldProp.onChange(e.target.value === '' ? 0 : Number(e.target.value))} className="h-9 rounded-xl bg-indigo-50 border-none font-black text-indigo-700" /></FormControl>
                                                    </FormItem>
                                                )} />
                                                <FormField control={form.control} name={`fleet.${index}.salaryStructureId`} render={({ field: fieldProp }) => (
                                                    <FormItem className="md:col-span-3 text-slate-900">
                                                        <FormLabel className="text-[9px] font-black uppercase opacity-50">Van Structure (TDS)</FormLabel>
                                                        <Select onValueChange={fieldProp.onChange} value={fieldProp.value || "none"}>
                                                            <FormControl><SelectTrigger className="h-9 rounded-xl bg-muted/30 border-none font-bold text-xs text-slate-900 shadow-inner"><SelectValue placeholder="Standard Rent" /></SelectTrigger></FormControl>
                                                            <SelectContent className="rounded-2xl shadow-2xl text-slate-900">
                                                                <SelectItem value="none">Flat Rent (No Structure)</SelectItem>
                                                                {(salaryStructures || []).map(s => <SelectItem key={s.id} value={s.id} className="font-bold">{s.name}</SelectItem>)}
                                                            </SelectContent>
                                                        </Select>
                                                    </FormItem>
                                                )} />
                                                <div className="md:col-span-1 flex justify-end pb-0.5">
                                                    <Button type="button" variant="ghost" size="icon" className="h-8 w-8 text-destructive rounded-full" onClick={() => removeVan(index)}>
                                                        <Trash2 className="h-4 w-4" />
                                                    </Button>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            </div>
                        </div>
                    </>
                )}

                <Separator className="opacity-50" />

                <div className="space-y-6">
                    <Label className="text-xs font-black uppercase tracking-[0.2em] text-muted-foreground flex items-center gap-2">
                        <Calculator className="h-4 w-4" /> Financial & Audit Config
                    </Label>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 text-slate-900">
                        <FormField control={form.control} name="calculationSource" render={({ field }) => (
                            <FormItem>
                                <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Audit Basis</FormLabel>
                                <Select onValueChange={field.onChange} value={field.value || "Basic Salary"}>
                                    <FormControl><SelectTrigger className="h-11 rounded-2xl bg-muted/50 border-none font-bold text-slate-900 shadow-inner"><SelectValue /></SelectTrigger></FormControl>
                                    <SelectContent className="rounded-2xl shadow-2xl text-slate-900">
                                        <SelectItem value="Basic Salary" className="font-bold">Monthly Basic</SelectItem>
                                        <SelectItem value="Daily Wage" className="font-bold">Daily Wage</SelectItem>
                                        <SelectItem value="Monthly Rent" className="font-black text-blue-600">Monthly Van Rent</SelectItem>
                                        <SelectItem value="Gross Salary" className="font-bold">Fixed Gross</SelectItem>
                                        <SelectItem value="Part-time" className="font-bold">Part-time</SelectItem>
                                    </SelectContent>
                                </Select>
                            </FormItem>
                        )} />
                        <FormField control={form.control} name="amount" render={({ field }) => (
                            <FormItem>
                                <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Base Rate (Monthly)*</FormLabel>
                                <FormControl><Input type="number" {...field} value={field.value ?? 0} onChange={(e) => field.onChange(e.target.value === '' ? 0 : Number(e.target.value))} readOnly={isVanContractor} className={cn("h-11 rounded-2xl border-none font-black text-lg shadow-sm text-slate-900", isVanContractor ? "bg-muted/30 opacity-50" : "bg-primary/5 text-primary")} /></FormControl>
                                <FormMessage />
                            </FormItem>
                        )} />
                        <FormField control={form.control} name="payScaleName" render={({ field }) => (
                            <FormItem>
                                <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Pay Scale Name</FormLabel>
                                <FormControl>
                                  <Input 
                                    list="form-payscale-list"
                                    {...field} 
                                    value={field.value || ''} 
                                    placeholder="e.g. PB-2 (9300-34800 + GP 4200)" 
                                    className="h-11 rounded-2xl bg-muted/50 border-none font-bold text-slate-900 shadow-inner" 
                                  />
                                </FormControl>
                                <datalist id="form-payscale-list">
                                  {COMMON_PAY_SCALES.map(p => <option key={p} value={p} />)}
                                </datalist>
                            </FormItem>
                        )} />
                        <FormField control={form.control} name="grade" render={({ field }) => (
                            <FormItem>
                                <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Grade / Pay Grade</FormLabel>
                                <FormControl>
                                  <Input 
                                    list="form-grade-list"
                                    {...field} 
                                    value={field.value || ''} 
                                    placeholder="e.g. Grade A / BPS-16" 
                                    className="h-11 rounded-2xl bg-muted/50 border-none font-bold text-slate-900 shadow-inner" 
                                  />
                                </FormControl>
                                <datalist id="form-grade-list">
                                  {COMMON_GRADES.map(g => <option key={g} value={g} />)}
                                </datalist>
                            </FormItem>
                        )} />
                        <FormField control={form.control} name="salaryStructureId" render={({ field }) => (
                            <FormItem>
                                <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Master Rule (Default)</FormLabel>
                                <Select onValueChange={field.onChange} value={field.value || "none"}>
                                    <FormControl><SelectTrigger className="h-11 rounded-2xl bg-muted/50 border-none font-bold text-slate-900 shadow-inner"><SelectValue placeholder="No deductions" /></SelectTrigger></FormControl>
                                    <SelectContent className="rounded-2xl shadow-2xl text-slate-900">
                                        <SelectItem value="none">Flat Payment (No Deductions)</SelectItem>
                                        {(salaryStructures || []).map(s => <SelectItem key={s.id} value={s.id} className="font-bold">{s.name}</SelectItem>)}
                                    </SelectContent>
                                </Select>
                            </FormItem>
                        )} />
                         <FormField control={form.control} name="bankName" render={({ field }) => (
                            <FormItem>
                                <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Bank Name</FormLabel>
                                <FormControl><Input {...field} value={field.value || ''} placeholder="e.g. State Bank of India" className="h-11 rounded-2xl bg-muted/50 border-none font-bold text-slate-900 shadow-inner" /></FormControl>
                            </FormItem>
                        )} />
                        <FormField control={form.control} name="bankBranch" render={({ field }) => (
                            <FormItem>
                                <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Bank Branch</FormLabel>
                                <FormControl><Input {...field} value={field.value || ''} placeholder="Branch name / locality" className="h-11 rounded-2xl bg-muted/50 border-none font-bold text-slate-900 shadow-inner" /></FormControl>
                            </FormItem>
                        )} />
                        <FormField control={form.control} name="accountNumber" render={({ field }) => (
                            <FormItem>
                                <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Bank Account</FormLabel>
                                <FormControl><Input {...field} value={field.value || ''} className="h-11 rounded-2xl bg-muted/50 border-none font-mono font-bold text-slate-900 shadow-inner" /></FormControl>
                            </FormItem>
                        )} />
                        <FormField control={form.control} name="ifscCode" render={({ field }) => (
                            <FormItem>
                                <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">IFSC Code</FormLabel>
                                <FormControl><Input {...field} value={field.value || ''} className="h-11 rounded-2xl bg-muted/50 border-none font-mono font-black uppercase text-slate-900 shadow-inner" /></FormControl>
                            </FormItem>
                        )} />
                        <FormField control={form.control} name="epfUan" render={({ field }) => (
                            <FormItem>
                                <FormLabel className="text-[10px] font-black uppercase text-emerald-700 ml-1">EPF UAN Number</FormLabel>
                                <FormControl><Input {...field} value={field.value || ''} placeholder="12-digit UAN" className="h-11 rounded-2xl bg-muted/50 border-none font-mono font-bold text-slate-900 shadow-inner" /></FormControl>
                            </FormItem>
                        )} />
                        <FormField control={form.control} name="esiNumber" render={({ field }) => (
                            <FormItem>
                                <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">ESIC IP Number</FormLabel>
                                <FormControl><Input {...field} value={field.value || ''} placeholder="17-digit IP No." className="h-11 rounded-2xl bg-muted/50 border-none font-mono font-bold text-slate-900 shadow-inner" /></FormControl>
                            </FormItem>
                        )} />
                         <FormField control={form.control} name="biometricId" render={({ field }) => (
                            <FormItem>
                                <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Machine Log ID</FormLabel>
                                <FormControl><Input {...field} value={field.value || ''} className="h-11 rounded-2xl bg-muted/50 border-none font-black text-slate-900 shadow-inner" /></FormControl>
                            </FormItem>
                        )} />
                    </div>
                </div>

                <Separator className="opacity-50" />

                <div className="space-y-6">
                    <Label className="text-xs font-black uppercase tracking-[0.2em] text-muted-foreground flex items-center gap-2">
                        <Sliders className="h-4 w-4 text-indigo-600" /> Leave Quotas & Policy
                    </Label>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 text-slate-900">
                        <FormField control={form.control} name="allowedCL" render={({ field }) => (
                            <FormItem>
                                <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Annual Casual Leave (CL)*</FormLabel>
                                <FormControl><Input type="number" {...field} value={field.value ?? 12} onChange={(e) => field.onChange(e.target.value === '' ? 0 : Number(e.target.value))} className="h-11 rounded-2xl bg-emerald-500/10 border-none font-black text-emerald-800 shadow-inner" /></FormControl>
                            </FormItem>
                        )} />
                        <FormField control={form.control} name="allowedML" render={({ field }) => (
                            <FormItem>
                                <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Annual Medical Leave (ML)*</FormLabel>
                                <FormControl><Input type="number" {...field} value={field.value ?? 10} onChange={(e) => field.onChange(e.target.value === '' ? 0 : Number(e.target.value))} className="h-11 rounded-2xl bg-blue-500/10 border-none font-black text-blue-800 shadow-inner" /></FormControl>
                            </FormItem>
                        )} />
                        <FormField control={form.control} name="carriedForwardLeaves" render={({ field }) => (
                            <FormItem>
                                <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Carried Forward CL (c/f)</FormLabel>
                                <FormControl><Input type="number" {...field} value={field.value ?? 0} onChange={(e) => field.onChange(e.target.value === '' ? 0 : Number(e.target.value))} className="h-11 rounded-2xl bg-purple-500/10 border-none font-black text-purple-800 shadow-inner" /></FormControl>
                            </FormItem>
                        )} />
                        <FormField control={form.control} name="allowedLeavesPerMonth" render={({ field }) => (
                            <FormItem>
                                <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Monthly Limit (Days)</FormLabel>
                                <FormControl><Input type="number" {...field} value={field.value ?? 1} onChange={(e) => field.onChange(e.target.value === '' ? 0 : Number(e.target.value))} className="h-11 rounded-2xl bg-muted/50 border-none font-bold text-slate-900 shadow-inner" /></FormControl>
                            </FormItem>
                        )} />
                    </div>
                </div>

                <div className="space-y-4 text-slate-900">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Registry Audit Notes</Label>
                    <FormField control={form.control} name="description" render={({ field }) => (
                        <FormItem>
                            <FormControl><Textarea {...field} value={field.value || ''} rows={4} className="rounded-3xl bg-muted/20 border-none resize-none p-6 font-medium text-slate-900 shadow-inner" placeholder="Special permissions, initial appointment scale, or contract history..." /></FormControl>
                        </FormItem>
                    )} />
                </div>
            </div>
        </ScrollArea>
    );
}

function AddEmployeeDialog({ nextSrNo, employeeGroups, salaryStructures, shifts, parties, roles }: { nextSrNo: number, employeeGroups: EmployeeGroup[], salaryStructures: SalaryStructure[], shifts: Shift[], parties: Party[], roles: any[] }) {
  const { user } = useUser();
  const { toast } = useToast();
  const { addEmployeesBatch, currentUserProfile } = useData();
  const [open, setOpen] = React.useState(false);
  const [isSaving, setIsSaving] = React.useState(false);

  const form = useForm<EmployeeFormValues>({
    resolver: zodResolver(employeeFormSchema),
    defaultValues: {
      srNo: nextSrNo, title: "Mr.", name: "", groupId: "none", shiftId: "none", designation: "", appointmentDate: new Date().toISOString().split("T")[0], dateOfBirth: "", calculationSource: "Basic Salary", amount: 0, payScaleName: "", grade: "", fleet: [], status: "Active", accountNumber: "", ifscCode: "",
      salaryStructureId: "none", description: "", biometricId: "", phoneNumber: "", privateVanMobile: "", contractorId: "none",
      contractType: 'Regular', contractStartDate: new Date().toISOString().split("T")[0],
      allowedCL: 12, allowedML: 10, allowedOtherLeaves: 0, allowedLeavesPerMonth: 1, carriedForwardLeaves: 0, leaveBalanceYear: new Date().getFullYear(), leaveNotes: "",
    },
  });

  async function onSubmit(data: EmployeeFormValues) {
    if (!user || !currentUserProfile) return;
    const branchId = currentUserProfile.branchId || user.uid;
    setIsSaving(true);
    try {
      const newEmployee = { 
        ...data, 
        groupId: (!data.groupId || data.groupId === "none") ? null : data.groupId, 
        createdBy: user.uid, 
        branchId: branchId, 
        payScaleName: data.payScaleName?.trim() || null,
        grade: data.grade?.trim() || null,
        appointmentDate: (data.appointmentDate && data.appointmentDate.trim() !== "") ? new Date(data.appointmentDate).toISOString() : null, 
        dateOfBirth: (data.dateOfBirth && data.dateOfBirth.trim() !== "") ? new Date(data.dateOfBirth).toISOString() : null, 
        contractStartDate: (data.contractStartDate && data.contractStartDate.trim() !== "") ? new Date(data.contractStartDate).toISOString() : null, 
        contractEndDate: (data.contractEndDate && data.contractEndDate.trim() !== "") ? new Date(data.contractEndDate).toISOString() : null, 
        salaryStructureId: (!data.salaryStructureId || data.salaryStructureId === "none") ? null : data.salaryStructureId, 
        shiftId: (!data.shiftId || data.shiftId === "none") ? null : data.shiftId, 
        contractorId: (!data.contractorId || data.contractorId === "none") ? null : data.contractorId, 
        fleet: (data.fleet || []).map(v => ({
            ...v,
            salaryStructureId: (!v.salaryStructureId || v.salaryStructureId === "none") ? null : v.salaryStructureId,
        })),
        increments: [],
        fatherOrHusbandName: data.fatherOrHusbandName?.trim() || null,
        motherName: data.motherName?.trim() || null,
        gender: data.gender || 'Male',
        bloodGroup: data.bloodGroup?.trim() || null,
        maritalStatus: data.maritalStatus || 'Married',
        amritdhariStatus: data.amritdhariStatus || 'Non-Amritdhari',
        aadhaarNumber: data.aadhaarNumber?.trim() || null,
        panNumber: data.panNumber?.trim() || null,
        epfUan: data.epfUan?.trim() || null,
        esiNumber: data.esiNumber?.trim() || null,
        bankName: data.bankName?.trim() || null,
        bankBranch: data.bankBranch?.trim() || null,
        permanentAddress: data.permanentAddress?.trim() || null,
        emergencyContact: data.emergencyContact?.trim() || null,
        emergencyPhone: data.emergencyPhone?.trim() || null,
        highestQualification: data.highestQualification?.trim() || null,
        qualificationDetails: data.qualificationDetails?.trim() || null,
        joiningDate: (data.joiningDate && data.joiningDate.trim() !== "") ? new Date(data.joiningDate).toISOString() : null,
        confirmationDate: (data.confirmationDate && data.confirmationDate.trim() !== "") ? new Date(data.confirmationDate).toISOString() : null,
        retirementDate: (data.retirementDate && data.retirementDate.trim() !== "") ? new Date(data.retirementDate).toISOString() : null,
        appointmentOrderNo: data.appointmentOrderNo?.trim() || null,
        appointmentOrderDate: (data.appointmentOrderDate && data.appointmentOrderDate.trim() !== "") ? new Date(data.appointmentOrderDate).toISOString() : null,
        allowedCL: Number(data.allowedCL) || 0,
        allowedML: Number(data.allowedML) || 0,
        allowedOtherLeaves: Number(data.allowedOtherLeaves) || 0,
        allowedLeavesPerMonth: Number(data.allowedLeavesPerMonth) || 0,
        carriedForwardLeaves: Number(data.carriedForwardLeaves) || 0,
        leaveBalanceYear: Number(data.leaveBalanceYear) || new Date().getFullYear(),
        leaveNotes: data.leaveNotes?.trim() || null,
      };
      await addEmployeesBatch([newEmployee as any]);
      toast({ title: "Onboarding Success", description: `${data.name} enrolled in registry.` });
      form.reset(); setOpen(false);
    } catch (e: any) { 
      toast({ variant: "destructive", title: "Onboarding Error", description: e.message || "Failed to add employee." }); 
    } finally {
      setIsSaving(false);
    }
  }

  const onError = (errors: any) => {
    console.error("New Employee Form Errors:", errors);
    const firstErrorKey = Object.keys(errors)[0];
    const errorMsg = firstErrorKey ? `${firstErrorKey}: ${errors[firstErrorKey]?.message || 'Invalid value'}` : "Please fill in all required fields.";
    toast({ variant: "destructive", title: "Validation Error", description: errorMsg });
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button className="rounded-2xl font-black h-12 px-8 shadow-xl bg-primary text-white active:scale-95 transition-all"><PlusCircle className="mr-2 h-4 w-4" />Onboard Staff</Button></DialogTrigger>
      <DialogContent className="sm:max-w-[1200px] h-[90vh] max-h-[95vh] flex flex-col overflow-hidden rounded-[3rem] border-none shadow-2xl p-0 text-slate-900">
        <DialogHeader className="p-8 pb-4 bg-primary/5 shrink-0 text-slate-900">
          <DialogTitle className="text-3xl font-black tracking-tighter text-slate-900">New Staff Enrollment</DialogTitle>
          <DialogDescription className="font-medium text-slate-600">Complete the institutional registry record with baseline pay scale and grade.</DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit, onError)} className="flex flex-col flex-1 overflow-hidden">
             <EmployeeFormContent form={form} employeeGroups={employeeGroups} salaryStructures={salaryStructures} shifts={shifts} parties={parties} roles={roles} />
            <DialogFooter className="p-8 bg-muted/5 border-t shrink-0 gap-4">
              <Button type="button" variant="ghost" className="rounded-xl font-bold px-8 h-12" onClick={() => setOpen(false)}>Discard</Button>
              <Button type="submit" disabled={isSaving} className="rounded-xl font-black px-12 h-12 shadow-xl bg-primary text-white uppercase tracking-widest text-xs">
                {isSaving ? "Saving..." : "Finalize Enrollment"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

export function EditEmployeeDialog({ employee }: { employee: Employee }) {
    const { toast } = useToast();
    const { updateEmployee, employeeGroups, salaryStructures, shifts, parties, roles } = useData();
    const [open, setOpen] = React.useState(false);
    const [isSaving, setIsSaving] = React.useState(false);

    const form = useForm<EmployeeFormValues>({
        resolver: zodResolver(employeeFormSchema),
        defaultValues: formatEmployeeForForm(employee),
    });

    React.useEffect(() => { 
        if (open) { 
            form.reset(formatEmployeeForForm(employee)); 
        } 
    }, [open, employee, form]);

    async function onSubmit(data: EmployeeFormValues) {
        setIsSaving(true);
        try {
            const updates = {
                ...data,
                payScaleName: data.payScaleName?.trim() || null,
                grade: data.grade?.trim() || null,
                appointmentDate: (data.appointmentDate && data.appointmentDate.trim() !== "") ? new Date(data.appointmentDate).toISOString() : null,
                dateOfBirth: (data.dateOfBirth && data.dateOfBirth.trim() !== "") ? new Date(data.dateOfBirth).toISOString() : null,
                contractStartDate: (data.contractStartDate && data.contractStartDate.trim() !== "") ? new Date(data.contractStartDate).toISOString() : null,
                contractEndDate: (data.contractEndDate && data.contractEndDate.trim() !== "") ? new Date(data.contractEndDate).toISOString() : null,
                groupId: (!data.groupId || data.groupId === "none") ? null : data.groupId,
                salaryStructureId: (!data.salaryStructureId || data.salaryStructureId === "none") ? null : data.salaryStructureId,
                shiftId: (!data.shiftId || data.shiftId === "none") ? null : data.shiftId,
                contractorId: (!data.contractorId || data.contractorId === "none") ? null : data.contractorId,
                fleet: (data.fleet || []).map(v => ({
                    ...v,
                    salaryStructureId: (!v.salaryStructureId || v.salaryStructureId === "none") ? null : v.salaryStructureId,
                })),
                fatherOrHusbandName: data.fatherOrHusbandName?.trim() || null,
                motherName: data.motherName?.trim() || null,
                gender: data.gender || 'Male',
                bloodGroup: data.bloodGroup?.trim() || null,
                maritalStatus: data.maritalStatus || 'Married',
                amritdhariStatus: data.amritdhariStatus || 'Non-Amritdhari',
                aadhaarNumber: data.aadhaarNumber?.trim() || null,
                panNumber: data.panNumber?.trim() || null,
                epfUan: data.epfUan?.trim() || null,
                esiNumber: data.esiNumber?.trim() || null,
                bankName: data.bankName?.trim() || null,
                bankBranch: data.bankBranch?.trim() || null,
                permanentAddress: data.permanentAddress?.trim() || null,
                emergencyContact: data.emergencyContact?.trim() || null,
                emergencyPhone: data.emergencyPhone?.trim() || null,
                highestQualification: data.highestQualification?.trim() || null,
                qualificationDetails: data.qualificationDetails?.trim() || null,
                joiningDate: (data.joiningDate && data.joiningDate.trim() !== "") ? new Date(data.joiningDate).toISOString() : null,
                confirmationDate: (data.confirmationDate && data.confirmationDate.trim() !== "") ? new Date(data.confirmationDate).toISOString() : null,
                retirementDate: (data.retirementDate && data.retirementDate.trim() !== "") ? new Date(data.retirementDate).toISOString() : null,
                appointmentOrderNo: data.appointmentOrderNo?.trim() || null,
                appointmentOrderDate: (data.appointmentOrderDate && data.appointmentOrderDate.trim() !== "") ? new Date(data.appointmentOrderDate).toISOString() : null,
                allowedCL: Number(data.allowedCL) || 0,
                allowedML: Number(data.allowedML) || 0,
                allowedOtherLeaves: Number(data.allowedOtherLeaves) || 0,
                allowedLeavesPerMonth: Number(data.allowedLeavesPerMonth) || 0,
                carriedForwardLeaves: Number(data.carriedForwardLeaves) || 0,
                leaveBalanceYear: Number(data.leaveBalanceYear) || new Date().getFullYear(),
                leaveNotes: data.leaveNotes?.trim() || null,
            };
            await updateEmployee(employee.id, updates as any);
            toast({ title: "Record Updated", description: `${data.name}'s details have been updated.` }); 
            setOpen(false);
        } catch (e: any) { 
            toast({ variant: "destructive", title: "Update Error", description: e.message || "Failed to update employee record." }); 
        } finally {
            setIsSaving(false);
        }
    }

    const onError = (errors: any) => {
        console.error("Employee Form Validation Errors:", errors);
        const firstErrorKey = Object.keys(errors)[0];
        const errorMsg = firstErrorKey ? `${firstErrorKey}: ${errors[firstErrorKey]?.message || 'Invalid value'}` : "Please fill in all required fields.";
        toast({ variant: "destructive", title: "Validation Error", description: errorMsg });
    };

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                <Button variant="ghost" size="icon" className="h-8 w-8 rounded-xl hover:bg-primary/10 text-primary">
                    <Edit className="h-4 w-4" />
                </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[1200px] h-[90vh] max-h-[95vh] flex flex-col overflow-hidden rounded-[3rem] border-none shadow-2xl p-0 text-slate-900">
                <DialogHeader className="p-8 pb-4 bg-primary/5 shrink-0 text-slate-900">
                    <DialogTitle className="text-3xl font-black tracking-tighter text-slate-900">Modify Registry: {employee.name}</DialogTitle>
                </DialogHeader>
                <Form {...form}>
                    <form onSubmit={form.handleSubmit(onSubmit, onError)} className="flex flex-col flex-1 overflow-hidden">
                        <EmployeeFormContent form={form} employeeGroups={employeeGroups} salaryStructures={salaryStructures} shifts={shifts} parties={parties} roles={roles} />
                        <DialogFooter className="p-8 bg-muted/5 border-t shrink-0 gap-4">
                            <Button type="button" variant="ghost" className="rounded-xl font-bold px-8 h-12" onClick={() => setOpen(false)}>Discard</Button>
                            <Button type="submit" disabled={isSaving} className="rounded-xl font-black px-12 h-12 shadow-xl bg-primary text-white">
                                {isSaving ? "Saving..." : "Save Changes"}
                            </Button>
                        </DialogFooter>
                    </form>
                </Form>
            </DialogContent>
        </Dialog>
    );
}

function StaffDirectoryTab() {
  const { employees, isLoading, employeeGroups, getGroupName, salaryStructures, shifts, currentUserRole, currentUserProfile, parties, deleteEmployee, updateEmployee, roles, allUsers, branches, linkEmployeeToUser } = useData();
  const { toast } = useToast();
  const [statusDialogEmp, setStatusDialogEmp] = React.useState<Employee | null>(null);
  const [newStatus, setNewStatus] = React.useState<'Active' | 'Inactive' | 'Resigned' | 'Service Completed' | 'Terminated'>('Active');
  const [completionDate, setCompletionDate] = React.useState('');
  const [statusRemarks, setStatusRemarks] = React.useState('');
  const [employeeToDelete, setEmployeeToDelete] = React.useState<Employee | null>(null);

  const handleUpdateStatus = async () => {
    if (!statusDialogEmp) return;
    try {
      await updateEmployee(statusDialogEmp.id, {
        status: newStatus,
        serviceCompletionDate: completionDate ? new Date(completionDate).toISOString() : undefined,
        statusRemarks: statusRemarks.trim() || undefined,
      });
      toast({
        title: "Staff Status Updated",
        description: `${statusDialogEmp.name} status is now ${newStatus}.`,
      });
      setStatusDialogEmp(null);
    } catch (e: any) {
      toast({
        variant: "destructive",
        title: "Status Update Failed",
        description: e?.message || "Failed to update employee status",
      });
    }
  };

  const handleConfirmDelete = async () => {
    if (!employeeToDelete) return;
    try {
      await deleteEmployee(employeeToDelete.id);
      toast({
        title: "Staff Record Deleted",
        description: `Record for ${employeeToDelete.name} has been removed.`,
      });
      setEmployeeToDelete(null);
    } catch (e: any) {
      toast({
        variant: "destructive",
        title: "Delete Failed",
        description: e?.message || "Failed to remove staff record",
      });
    }
  };
  const isAdmin = currentUserRole === "admin";
  const [groupFilter, setGroupFilter] = React.useState("all");
  const [contractTypeFilter, setContractTypeFilter] = React.useState("all");
  const [statusFilter, setStatusFilter] = React.useState("all");
  const [searchQuery, setSearchQuery] = React.useState("");
  const [selected89DayEmp, setSelected89DayEmp] = React.useState<Employee | null>(null);
  const [is89DaySchedulerOpen, setIs89DaySchedulerOpen] = React.useState(false);

  // Column visibility controls for showing more staff data
  const [visibleColumns, setVisibleColumns] = React.useState<Record<string, boolean>>({
    designation: true,
    phone: false,
    biometricId: false,
    contractType: false,
    bankDetails: false,
    joiningDate: false,
    status: false,
  });

  const toggleColumn = (key: string) => {
    setVisibleColumns(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const nextSrNo = React.useMemo(() => { if (!employees || employees.length === 0) return 1; return Math.max(...employees.map(e => e.srNo || 0)) + 1; }, [employees]);
  const filteredEmployees = React.useMemo(() => {
    if (!employees) return [];
    let list = [...employees];
    if (groupFilter !== "all") {
      list = groupFilter === "unassigned" ? list.filter(e => !e.groupId) : list.filter(e => e.groupId === groupFilter);
    }
    if (contractTypeFilter !== "all") {
      list = list.filter(e => (e.contractType || '').toLowerCase() === contractTypeFilter.toLowerCase());
    }
    if (statusFilter !== "all") {
      list = list.filter(e => (e.status || 'Active').toLowerCase() === statusFilter.toLowerCase());
    }
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      list = list.filter(e =>
        e.name.toLowerCase().includes(q) ||
        (e.designation && e.designation.toLowerCase().includes(q)) ||
        String(e.srNo).includes(q) ||
        (e.payScaleName && e.payScaleName.toLowerCase().includes(q)) ||
        (e.grade && e.grade.toLowerCase().includes(q)) ||
        (e.biometricId && e.biometricId.toLowerCase().includes(q)) ||
        (e.phone && e.phone.toLowerCase().includes(q)) ||
        (e.phoneNumber && e.phoneNumber.toLowerCase().includes(q))
      );
    }
    return list.sort((a,b) => (a.srNo || 9999) - (b.srNo || 9999));
  }, [employees, groupFilter, contractTypeFilter, statusFilter, searchQuery]);

  return (
    <Card className="rounded-[3rem] border-none shadow-xl overflow-hidden bg-white/50 backdrop-blur-sm text-slate-900">
      <CardHeader className="bg-primary/5 border-b py-8 px-10 flex flex-col gap-6 text-slate-900">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 w-full">
          <div>
            <CardTitle className="text-2xl font-black uppercase tracking-tight">Staff Registry Matrix</CardTitle>
            <CardDescription className="text-xs text-muted-foreground mt-1">Manage personnel records, career increments, pay scales, and audit trails.</CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-3">
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            {/* Department / Group Filter */}
            <div className="flex items-center gap-2 bg-white p-1.5 rounded-2xl border shadow-sm group">
              <div className="flex items-center gap-2 px-2">
                <Filter className="h-4 w-4 text-muted-foreground group-hover:text-primary" />
                <span className="text-[10px] font-black uppercase text-muted-foreground">Dept:</span>
              </div>
              <Select value={groupFilter} onValueChange={setGroupFilter}>
                <SelectTrigger className="w-[160px] border-none shadow-none h-9 bg-transparent font-bold text-slate-900 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-xl shadow-2xl">
                  <SelectItem value="all" className="font-bold">All Departments</SelectItem>
                  <SelectItem value="unassigned" className="font-bold">Unassigned</SelectItem>
                  {(employeeGroups || []).sort((a,b)=>(a.srNo||0)-(b.srNo||0)).map(g=>(
                    <SelectItem key={g.id} value={g.id} className="font-bold">{g.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Contract Type Filter */}
            <div className="flex items-center gap-2 bg-white p-1.5 rounded-2xl border shadow-sm group">
              <div className="flex items-center gap-1.5 px-2">
                <Briefcase className="h-3.5 w-3.5 text-muted-foreground group-hover:text-primary" />
                <span className="text-[10px] font-black uppercase text-muted-foreground">Tenure:</span>
              </div>
              <Select value={contractTypeFilter} onValueChange={setContractTypeFilter}>
                <SelectTrigger className="w-[130px] border-none shadow-none h-9 bg-transparent font-bold text-slate-900 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-xl shadow-2xl">
                  <SelectItem value="all" className="font-bold">All Types</SelectItem>
                  <SelectItem value="regular" className="font-bold">Regular</SelectItem>
                  <SelectItem value="89 days" className="font-bold">89 Days</SelectItem>
                  <SelectItem value="adhoc" className="font-bold">Adhoc</SelectItem>
                  <SelectItem value="contract" className="font-bold">Contract</SelectItem>
                  <SelectItem value="part-time" className="font-bold">Part-Time</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Status Filter */}
            <div className="flex items-center gap-2 bg-white p-1.5 rounded-2xl border shadow-sm group">
              <div className="flex items-center gap-1.5 px-2">
                <CheckSquare className="h-3.5 w-3.5 text-muted-foreground group-hover:text-primary" />
                <span className="text-[10px] font-black uppercase text-muted-foreground">Status:</span>
              </div>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-[110px] border-none shadow-none h-9 bg-transparent font-bold text-slate-900 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-xl shadow-2xl">
                  <SelectItem value="all" className="font-bold">All Statuses</SelectItem>
                  <SelectItem value="active" className="font-bold text-emerald-700">Active</SelectItem>
                  <SelectItem value="inactive" className="font-bold text-slate-700">Inactive (Deactivated)</SelectItem>
                  <SelectItem value="resigned" className="font-bold text-amber-700">Resigned</SelectItem>
                  <SelectItem value="service completed" className="font-bold text-blue-700">Service Completed</SelectItem>
                  <SelectItem value="terminated" className="font-bold text-rose-700">Terminated</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Search Input */}
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input 
                placeholder="Search staff, ID, code..." 
                value={searchQuery} 
                onChange={e => setSearchQuery(e.target.value)} 
                className="pl-10 h-11 w-48 rounded-2xl bg-white border-none shadow-inner font-bold text-slate-900 text-xs" 
              />
            </div>

            {/* Filter / Show More Data Dropdown Button */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button 
                  variant="outline" 
                  className="rounded-2xl border-indigo-200 bg-white hover:bg-indigo-50 text-indigo-700 font-black uppercase text-[10px] tracking-wider h-11 px-4 shadow-sm flex items-center gap-2"
                >
                  <SlidersHorizontal className="h-4 w-4 text-indigo-600" />
                  Show More Data
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-56 p-2 rounded-2xl shadow-2xl border-slate-200 bg-white">
                <DropdownMenuLabel className="text-[10px] font-black uppercase tracking-wider text-muted-foreground px-2 py-1.5">
                  Toggle Visible Columns
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuCheckboxItem
                  checked={visibleColumns.phone}
                  onCheckedChange={() => toggleColumn('phone')}
                  className="font-bold text-xs rounded-lg py-2"
                >
                  <Phone className="h-3.5 w-3.5 mr-2 text-slate-500" /> Phone & Contact
                </DropdownMenuCheckboxItem>
                <DropdownMenuCheckboxItem
                  checked={visibleColumns.biometricId}
                  onCheckedChange={() => toggleColumn('biometricId')}
                  className="font-bold text-xs rounded-lg py-2"
                >
                  <User className="h-3.5 w-3.5 mr-2 text-slate-500" /> Biometric ID
                </DropdownMenuCheckboxItem>
                <DropdownMenuCheckboxItem
                  checked={visibleColumns.contractType}
                  onCheckedChange={() => toggleColumn('contractType')}
                  className="font-bold text-xs rounded-lg py-2"
                >
                  <Briefcase className="h-3.5 w-3.5 mr-2 text-slate-500" /> Tenure / Contract
                </DropdownMenuCheckboxItem>
                <DropdownMenuCheckboxItem
                  checked={visibleColumns.bankDetails}
                  onCheckedChange={() => toggleColumn('bankDetails')}
                  className="font-bold text-xs rounded-lg py-2"
                >
                  <CreditCard className="h-3.5 w-3.5 mr-2 text-slate-500" /> Bank & Account
                </DropdownMenuCheckboxItem>
                <DropdownMenuCheckboxItem
                  checked={visibleColumns.joiningDate}
                  onCheckedChange={() => toggleColumn('joiningDate')}
                  className="font-bold text-xs rounded-lg py-2"
                >
                  <Calendar className="h-3.5 w-3.5 mr-2 text-slate-500" /> Joining Date
                </DropdownMenuCheckboxItem>
                <DropdownMenuCheckboxItem
                  checked={visibleColumns.status}
                  onCheckedChange={() => toggleColumn('status')}
                  className="font-bold text-xs rounded-lg py-2"
                >
                  <CheckSquare className="h-3.5 w-3.5 mr-2 text-slate-500" /> Account Status
                </DropdownMenuCheckboxItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>

          {hasPermission('canManageEmployees', currentUserRole, currentUserProfile?.assignedDuties) && (
            <div className="flex gap-2">
              <GenerateSignupCodeDialog />
              <MapExistingStaffAccountsDialog />
              <DownloadSignupCodesDialog />
              <ImportEmployeesDialog />
              <AddStaffDossierDialog />
            </div>
          )}
        </div>
      </CardHeader>
      <CardContent className="p-0 text-slate-900">
        <Table>
          <TableHeader className="bg-muted/50 border-none text-slate-900">
            <TableRow className="border-none text-slate-900">
              <TableHead className="pl-8 text-[10px] font-black uppercase tracking-widest py-4 text-slate-900 w-12">Sr.</TableHead>
              <TableHead className="text-[10px] font-black uppercase tracking-widest text-slate-900">Identity & Scale</TableHead>
              <TableHead className="text-[10px] font-black uppercase tracking-widest text-slate-900">Dept.</TableHead>
              <TableHead className="text-right text-[10px] font-black uppercase tracking-widest text-slate-900">Base Rate</TableHead>
              {visibleColumns.phone && (
                <TableHead className="text-[10px] font-black uppercase tracking-widest text-slate-900">Phone</TableHead>
              )}
              {visibleColumns.biometricId && (
                <TableHead className="text-[10px] font-black uppercase tracking-widest text-slate-900">Biometric ID</TableHead>
              )}
              {visibleColumns.contractType && (
                <TableHead className="text-[10px] font-black uppercase tracking-widest text-slate-900">Contract Type</TableHead>
              )}
              {visibleColumns.bankDetails && (
                <TableHead className="text-[10px] font-black uppercase tracking-widest text-slate-900">Bank / IFSC</TableHead>
              )}
              {visibleColumns.joiningDate && (
                <TableHead className="text-[10px] font-black uppercase tracking-widest text-slate-900">Joining Date</TableHead>
              )}
              {visibleColumns.status && (
                <TableHead className="text-[10px] font-black uppercase tracking-widest text-slate-900">Status</TableHead>
              )}
              <TableHead className="text-[10px] font-black uppercase tracking-widest text-center text-slate-900">Fleet</TableHead>
              <TableHead className="text-right pr-8 text-[10px] font-black uppercase tracking-widest text-slate-900 w-28">Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={7 + Object.values(visibleColumns).filter(Boolean).length} className="h-64 text-center animate-pulse text-muted-foreground font-medium italic">
                  Analyzing staff registry...
                </TableCell>
              </TableRow>
            ) : filteredEmployees.length > 0 ? filteredEmployees.map((employee) => {
                const totalFleetRent = (employee.fleet || []).reduce((s, v) => s + (Number(v.amount) || 0), 0);
                const displayAmount = employee.calculationSource === "Monthly Rent" && totalFleetRent > 0 ? totalFleetRent : employee.amount;
                const incCount = employee.increments?.length || 0;

                return (
                <TableRow key={employee.id} className="border-muted/50 hover:bg-primary/5 transition-all text-slate-900">
                  <TableCell className="pl-8 font-black text-xs text-muted-foreground/60">{employee.srNo}</TableCell>
                  <TableCell>
                    <div className="flex items-center gap-3 text-slate-900">
                      <div className="h-9 w-9 rounded-xl bg-primary/5 flex items-center justify-center text-primary font-black text-xs">
                        {(employee.name || "?").charAt(0)}
                      </div>
                      <div className="flex flex-col">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-black text-sm uppercase text-slate-800">{employee.name}</span>
                          {employee.signupCode && (
                            <Badge variant="outline" className="text-[9px] font-mono font-black uppercase bg-indigo-50/80 text-indigo-700 border-indigo-300 h-4 px-1.5" title={`Staff Signup Code: ${employee.signupCode} (${employee.signupStatus || (employee.userId ? 'Registered' : 'Not Registered')})`}>
                              {employee.signupCode}
                            </Badge>
                          )}
                          {/* Verification Workflow Status Badge */}
                          {employee.verificationStatus === 'Fully Verified' ? (
                            <Badge className="text-[8px] font-black uppercase bg-emerald-600 text-white h-4 px-1.5 shadow-sm">
                              ✓ Verified
                            </Badge>
                          ) : employee.verificationStatus === 'Pending HR Verification' ? (
                            <Badge variant="outline" className="text-[8px] font-black uppercase bg-amber-50 text-amber-800 border-amber-300 h-4 px-1.5">
                              Pending HR
                            </Badge>
                          ) : employee.verificationStatus === 'Pending Branch Verification' ? (
                            <Badge variant="outline" className="text-[8px] font-black uppercase bg-blue-50 text-blue-800 border-blue-300 h-4 px-1.5">
                              Pending Branch
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="text-[8px] font-bold uppercase bg-slate-100 text-slate-600 border-slate-300 h-4 px-1.5">
                              Unverified
                            </Badge>
                          )}
                          {incCount > 0 && (
                            <Badge variant="outline" className="text-[8px] font-black uppercase bg-amber-50 text-amber-700 border-amber-200 h-4 px-1.5">
                              {incCount} {incCount === 1 ? 'Inc' : 'Incs'}
                            </Badge>
                          )}
                          {(employee.facultyType === 'Teaching' || (!employee.facultyType && employee.primarySubject && !employee.isDriver)) && employee.primarySubject && (
                            <Badge variant="outline" className="text-[8px] font-bold text-primary border-primary/30 bg-primary/5 h-4 px-1.5">
                              {employee.primarySubject}
                            </Badge>
                          )}
                          {(employee.facultyType === 'Driver' || employee.isDriver || employee.designation?.toLowerCase().includes('driver')) && (
                            <Badge className="text-[8px] font-black uppercase bg-emerald-600 hover:bg-emerald-700 text-white h-4 px-1.5 shadow-sm flex items-center gap-1">
                              🚐 Driver {employee.assignedVehicleRegistration ? `• ${employee.assignedVehicleRegistration}` : ''}
                            </Badge>
                          )}
                          {employee.contractType === '89 Days' && (
                            <button
                              type="button"
                              onClick={() => {
                                setSelected89DayEmp(employee);
                                setIs89DaySchedulerOpen(true);
                              }}
                              className="inline-flex items-center gap-1"
                              title="Click to view full 89-day tenure schedule & break calculation"
                            >
                              <Badge className="text-[8px] font-black uppercase bg-amber-500 hover:bg-amber-600 text-white h-4 px-1.5 shadow-sm cursor-pointer flex items-center gap-0.5">
                                <Sparkles className="w-2.5 h-2.5" /> 89-Day Staff
                              </Badge>
                            </button>
                          )}
                        </div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[9px] font-bold text-muted-foreground uppercase opacity-70">{employee.designation}</span>
                          {employee.payScaleName && (
                            <span className="text-[9px] font-bold text-slate-500 bg-slate-100 px-1.5 py-0.2 rounded-sm truncate max-w-[140px]" title={employee.payScaleName}>
                              {employee.payScaleName}
                            </span>
                          )}
                          {employee.grade && (
                            <span className="text-[9px] font-bold text-indigo-600 bg-indigo-50 px-1.5 py-0.2 rounded-sm">
                              {employee.grade}
                            </span>
                          )}
                          {employee.contractType === '89 Days' && employee.contractStartDate && (
                            <span className="text-[9px] font-bold text-amber-700 bg-amber-50 px-1.5 py-0.2 rounded-sm border border-amber-200">
                              89D: {format89DayShortDate(employee.contractStartDate)} → {format89DayShortDate(employee.contractEndDate || '')}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell><Badge variant="outline" className="text-[9px] font-black uppercase border-primary/10 bg-white text-slate-600">{getGroupName(employee.groupId)}</Badge></TableCell>
                  <TableCell className="text-right font-black text-sm text-slate-900">{currencyFormatter.format(displayAmount)}</TableCell>
                  
                  {/* Dynamic Column Data */}
                  {visibleColumns.phone && (
                    <TableCell className="text-xs font-medium text-slate-700">
                      {employee.phone || employee.phoneNumber || employee.mobileNumber || '—'}
                    </TableCell>
                  )}
                  {visibleColumns.biometricId && (
                    <TableCell className="text-xs font-mono font-bold text-slate-800">
                      {employee.biometricId || '—'}
                    </TableCell>
                  )}
                  {visibleColumns.contractType && (
                    <TableCell>
                      <Badge variant="outline" className="text-[9px] font-bold uppercase border-slate-300 bg-slate-50 text-slate-700">
                        {employee.contractType || 'Regular'}
                      </Badge>
                    </TableCell>
                  )}
                  {visibleColumns.bankDetails && (
                    <TableCell className="text-xs text-slate-700">
                      <div className="font-mono text-[11px]">{employee.accountNumber || '—'}</div>
                      {employee.ifscCode && <div className="text-[10px] text-muted-foreground uppercase">{employee.ifscCode}</div>}
                    </TableCell>
                  )}
                  {visibleColumns.joiningDate && (
                    <TableCell className="text-xs font-medium text-slate-700">
                      {employee.appointmentDate || employee.joiningDate || '—'}
                    </TableCell>
                  )}
                  {visibleColumns.status && (
                    <TableCell>
                      <div className="flex flex-col gap-0.5">
                        <Badge className={cn("text-[9px] font-black uppercase w-fit", 
                          (employee.status || 'Active') === 'Active' ? 'bg-emerald-600 text-white' :
                          employee.status === 'Resigned' ? 'bg-amber-500 text-white' :
                          employee.status === 'Service Completed' ? 'bg-blue-600 text-white' :
                          employee.status === 'Terminated' ? 'bg-rose-600 text-white' :
                          'bg-slate-300 text-slate-800'
                        )}>
                          {employee.status || 'Active'}
                        </Badge>
                        {employee.serviceCompletionDate && (
                          <span className="text-[10px] text-blue-700 font-bold">
                            End: {new Date(employee.serviceCompletionDate).toLocaleDateString()}
                          </span>
                        )}
                      </div>
                    </TableCell>
                  )}

                  <TableCell className="text-center">{(employee.fleet || []).length > 0 ? <Popover><PopoverTrigger asChild><Button variant="ghost" size="icon" className="h-7 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-600 font-black text-[9px] uppercase px-3">{(employee.fleet || []).length} Vans</Button></PopoverTrigger><PopoverContent className="w-80 rounded-2xl shadow-2xl border-indigo-100 p-6 bg-white text-slate-900"><div className="space-y-4"><p className="text-[10px] font-black uppercase tracking-widest text-indigo-400">Contractor Fleet Summary</p><div className="space-y-2">{(employee.fleet || []).map((van, i) => (<div key={i} className="flex items-center justify-between p-2 rounded-xl bg-indigo-50/50 border border-indigo-100/50"><Badge variant="outline" className="bg-white border-indigo-100 text-indigo-700 font-black text-[10px] h-6">{van.vanNumber}</Badge><span className="text-[11px] font-black text-indigo-900">{currencyFormatter.format(van.amount)}</span></div>))}</div><div className="pt-2 border-t flex justify-between items-center"><span className="text-[9px] font-black uppercase opacity-40">Aggregate Rent</span><span className="text-sm font-black text-indigo-600">{currencyFormatter.format(totalFleetRent)}</span></div></div></PopoverContent></Popover> : <span className="text-[9px] font-black uppercase opacity-20 italic">No Fleet</span>}</TableCell>
                  <TableCell className="text-right pr-8">
                    <div className="flex justify-end items-center gap-1.5">
                      <GenerateSignupCodeDialog
                        targetEmployee={employee}
                        trigger={
                          <Button
                            variant="outline"
                            size="sm"
                            title={`Generate / Regenerate Signup Code for ${employee.name}`}
                            className="h-8 px-2.5 rounded-xl border-amber-200 bg-amber-50/80 hover:bg-amber-100 text-amber-700 font-bold text-xs flex items-center gap-1 shadow-xs"
                          >
                            <KeyRoundIcon className="h-3.5 w-3.5 text-amber-600" />
                            <span>Code</span>
                          </Button>
                        }
                      />
                      <AddStaffDossierDialog
                        employeeToEdit={employee}
                        trigger={
                          <Button
                            variant="outline"
                            size="sm"
                            title="Edit Staff Record & Salary Dossier"
                            className="h-8 px-3 rounded-xl border-indigo-200 bg-indigo-50/80 hover:bg-indigo-100 text-indigo-700 font-bold text-xs flex items-center gap-1.5 shadow-sm"
                          >
                            <Edit className="h-3.5 w-3.5 text-indigo-600" />
                            <span>Edit</span>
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
                              setStatusDialogEmp(employee);
                              setNewStatus('Active');
                              setCompletionDate('');
                              setStatusRemarks('');
                            }}
                            className="text-xs font-bold text-emerald-700 flex items-center gap-2 cursor-pointer rounded-xl"
                          >
                            <CheckCircle className="h-3.5 w-3.5" />
                            <span>Activate (Set Active)</span>
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => {
                              setStatusDialogEmp(employee);
                              setNewStatus('Inactive');
                              setCompletionDate(employee.serviceCompletionDate ? employee.serviceCompletionDate.split('T')[0] : '');
                              setStatusRemarks(employee.statusRemarks || '');
                            }}
                            className="text-xs font-bold text-slate-700 flex items-center gap-2 cursor-pointer rounded-xl"
                          >
                            <UserMinus className="h-3.5 w-3.5" />
                            <span>Deactivate Staff</span>
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => {
                              setStatusDialogEmp(employee);
                              setNewStatus('Resigned');
                              setCompletionDate(employee.serviceCompletionDate ? employee.serviceCompletionDate.split('T')[0] : new Date().toISOString().split('T')[0]);
                              setStatusRemarks(employee.statusRemarks || 'Resigned on request');
                            }}
                            className="text-xs font-bold text-amber-700 flex items-center gap-2 cursor-pointer rounded-xl"
                          >
                            <LogOut className="h-3.5 w-3.5" />
                            <span>Mark Resigned</span>
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => {
                              setStatusDialogEmp(employee);
                              setNewStatus('Service Completed');
                              setCompletionDate(employee.serviceCompletionDate ? employee.serviceCompletionDate.split('T')[0] : (employee.contractEndDate ? employee.contractEndDate.split('T')[0] : new Date().toISOString().split('T')[0]));
                              setStatusRemarks(employee.statusRemarks || 'Contract / Service Completed');
                            }}
                            className="text-xs font-bold text-blue-700 flex items-center gap-2 cursor-pointer rounded-xl"
                          >
                            <Award className="h-3.5 w-3.5" />
                            <span>Service Completed</span>
                          </DropdownMenuItem>
                          <DropdownMenuSeparator className="my-1" />
                          <DropdownMenuItem
                            onClick={() => setEmployeeToDelete(employee)}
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
              )}) : (
                <TableRow>
                  <TableCell colSpan={7 + Object.values(visibleColumns).filter(Boolean).length} className="h-64 text-center text-muted-foreground italic font-medium">
                    No records identified.
                  </TableCell>
                </TableRow>
              )}
          </TableBody>
        </Table>
      </CardContent>

      <EightyNineDaySchedulerDialog
        open={is89DaySchedulerOpen}
        onOpenChange={setIs89DaySchedulerOpen}
        employee={selected89DayEmp}
      />

      {/* Staff Lifecycle Status & Service Completion Date Dialog */}
      <Dialog open={!!statusDialogEmp} onOpenChange={(open) => { if (!open) setStatusDialogEmp(null); }}>
        <DialogContent className="max-w-md rounded-3xl p-6 bg-white text-slate-900 border-none shadow-2xl">
          <DialogHeader>
            <DialogTitle className="text-lg font-black flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-indigo-600" />
              <span>Update Staff Lifecycle Status</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500 font-semibold">
              Manage separation, resignation, service completion date, or deactivate {statusDialogEmp?.name}.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <span className="text-[10px] font-black uppercase text-slate-500">Lifecycle Status</span>
              <Select value={newStatus} onValueChange={(val: any) => setNewStatus(val)}>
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

            {(newStatus === 'Service Completed' || newStatus === 'Resigned' || newStatus === 'Inactive') && (
              <div className="space-y-1.5">
                <span className="text-[10px] font-black uppercase text-indigo-700">Service Completion / Relieving Date</span>
                <Input
                  type="date"
                  value={completionDate}
                  onChange={(e) => setCompletionDate(e.target.value)}
                  className="h-10 rounded-xl bg-slate-50 font-bold border-indigo-200"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <span className="text-[10px] font-black uppercase text-slate-500">Remarks / Reason</span>
              <Input
                value={statusRemarks}
                onChange={(e) => setStatusRemarks(e.target.value)}
                placeholder="e.g. Tenure completed, Relieved on NOC"
                className="h-10 rounded-xl bg-slate-50 font-bold border-slate-200"
              />
            </div>
          </div>

          <DialogFooter className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setStatusDialogEmp(null)} className="rounded-xl font-bold">
              Cancel
            </Button>
            <Button onClick={handleUpdateStatus} className="rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold">
              Save Status
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Alert */}
      <AlertDialog open={!!employeeToDelete} onOpenChange={(open) => { if (!open) setEmployeeToDelete(null); }}>
        <AlertDialogContent className="rounded-3xl p-6 bg-white text-slate-900 border-none shadow-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-lg font-black text-rose-600 flex items-center gap-2">
              <Trash2 className="h-5 w-5" />
              <span>Delete Staff Record?</span>
            </AlertDialogTitle>
            <AlertDialogDescription className="text-xs text-slate-600 font-medium">
              Are you sure you want to permanently delete the staff record for <strong className="text-slate-900">{employeeToDelete?.name}</strong>? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex justify-end gap-2 pt-4">
            <AlertDialogCancel className="rounded-xl font-bold">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmDelete} className="rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold">
              Confirm Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}


export default function EmployeesTab() {
  return (
    <Tabs defaultValue="directory" className="w-full space-y-5">
      <TabsList className="flex h-auto flex-wrap justify-start gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-2">
        <TabsTrigger value="directory" className="rounded-xl px-4 py-2 text-xs font-black data-[state=active]:bg-white data-[state=active]:text-emerald-800 data-[state=active]:shadow-sm">
          <User className="mr-2 h-4 w-4" /> Staff Directory
        </TabsTrigger>
        <TabsTrigger value="groups" className="rounded-xl px-4 py-2 text-xs font-black data-[state=active]:bg-white data-[state=active]:text-emerald-800 data-[state=active]:shadow-sm">
          <Layers className="mr-2 h-4 w-4" /> Employee Groups
        </TabsTrigger>
        <TabsTrigger value="assign-groups" className="rounded-xl px-4 py-2 text-xs font-black data-[state=active]:bg-white data-[state=active]:text-emerald-800 data-[state=active]:shadow-sm">
          <CheckSquare className="mr-2 h-4 w-4" /> Assign Groups
        </TabsTrigger>
        <TabsTrigger value="designations" className="rounded-xl px-4 py-2 text-xs font-black data-[state=active]:bg-white data-[state=active]:text-emerald-800 data-[state=active]:shadow-sm">
          <Briefcase className="mr-2 h-4 w-4" /> Designations
        </TabsTrigger>
      </TabsList>
      <TabsContent value="directory" className="mt-0"><StaffDirectoryTab /></TabsContent>
      <TabsContent value="groups" className="mt-0"><GroupsTab /></TabsContent>
      <TabsContent value="assign-groups" className="mt-0"><ApplyGroupsTab /></TabsContent>
      <TabsContent value="designations" className="mt-0"><RoleManagementTab /></TabsContent>
    </Tabs>
  );
}
