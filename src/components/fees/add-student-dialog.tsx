'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { useToast } from '@/hooks/use-toast';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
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
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { UserPlus, UserCheck, Camera, Upload, X, Loader2, Info, BookOpen, Users, FileText, Landmark, HeartPulse, BusFront, Lock, Key } from 'lucide-react';
import Image from 'next/image';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Switch } from '@/components/ui/switch';
import { initializeApp, deleteApp } from 'firebase/app';
import { getAuth, createUserWithEmailAndPassword, updateProfile } from 'firebase/auth';
import { doc, setDoc } from 'firebase/firestore';
import { useFirestore } from '@/firebase';
import { generateStudentAccessCode } from '@/lib/student-access-code';
import { firebaseConfig } from '@/firebase/config';

const studentFormSchema = z.object({
  name: z.string().min(1, 'Student name is required.'),
  gender: z.enum(['Male', 'Female', 'Other']),
  dateOfBirth: z.string().min(1, 'Date of birth is required.'),
  admissionCategory: z.string().min(1, 'Admission category is required.'),
  phoneNumber: z.string().min(10, 'Valid 10-digit mobile number required.'),
  privateVanMobile: z.string().optional(),
  admissionDate: z.string().min(1, 'Admission date is required.'),
  address: z.string().min(1, 'Physical address is required.'),
  state: z.string().min(1, 'State is required.'),
  city: z.string().min(1, 'City is required.'),
  pincode: z.string().min(6, 'Valid 6-digit pincode required.'),
  religion: z.string().min(1, 'Religion is required.'),
  caste: z.string().optional(),
  community: z.string().min(1, 'Community is required.'),
  email: z.string().email('Invalid email format').optional().or(z.literal('')),
  motherTongue: z.string().optional(),
  academicYear: z.string().min(1, 'Academic year is required.'),
  classId: z.string().min(1, 'Class level is required.'),
  section: z.string().min(1, 'Section is required.'),
  admissionNo: z.string().min(1, 'Admission number is required.'),
  rollNo: z.string().optional(),
  enrollmentNo: z.string().optional(),
  studentType: z.enum(['Old', 'New']),
  fatherName: z.string().min(1, "Father's name is required."),
  fatherPhone: z.string().optional(),
  fatherOccupation: z.string().optional(),
  fatherEmail: z.string().email('Invalid email').optional().or(z.literal('')),
  motherName: z.string().optional(),
  motherPhone: z.string().optional(),
  motherOccupation: z.string().optional(),
  previousSchoolName: z.string().optional(),
  lastGradePoint: z.string().optional(),
  bankName: z.string().optional(),
  accountNumber: z.string().optional(),
  ifscCode: z.string().optional(),
  bloodGroup: z.string().optional(),
  medicalHistory: z.string().optional(),
  allergies: z.string().optional(),
  transportRoute: z.string().optional(),
  transportTripType: z.enum(['One Side', 'Both Sides']).optional(),
  transportFare: z.number().optional(),
  vehicleNo: z.string().optional(),
  pickUpPoint: z.string().optional(),
  driverContact: z.string().optional(),
  aadharNumber: z.string().optional(),
  passportNo: z.string().optional(),
  udiseStudentNationalCode: z.string().optional(),
  udiseNameAsPerAadhaar: z.string().optional(),
  guardianName: z.string().optional(),
  alternateMobile: z.string().optional(),
  udiseSocialCategory: z.string().optional(),
  udiseMinorityGroup: z.string().optional(),
  bplBeneficiary: z.string().optional(),
  aayBeneficiary: z.string().optional(),
  ewsDisadvantagedGroup: z.string().optional(),
  cwsn: z.string().optional(),
  cwsnImpairmentType: z.string().optional(),
  disabilityCertificate: z.string().optional(),
  disabilityPercentage: z.string().optional(),
  indianNational: z.string().optional(),
  outOfSchoolChild: z.string().optional(),
  mainstreamingYear: z.string().optional(),
  udiseBloodGroup: z.string().optional(),
  previousClassResult: z.string().optional(),
  previousClassName: z.string().optional(),
  previousClassMarksPercentage: z.string().optional(),
  previousYearAttendanceDays: z.string().optional(),
  rteAdmission: z.string().optional(),
  rteReimbursementAmount: z.string().optional(),
  scholarshipReceived: z.string().optional(),
  freeTextbook: z.string().optional(),
  freeUniform: z.string().optional(),
  freeTransport: z.string().optional(),
  freeBicycle: z.string().optional(),
  freeHostel: z.string().optional(),
  freeEscort: z.string().optional(),
  freeDevice: z.string().optional(),
  cwsnFacilities: z.string().optional(),
  screenedSpecificLearningDisability: z.string().optional(),
  specificLearningDisabilityType: z.string().optional(),
  screenedAutismSpectrumDisorder: z.string().optional(),
  vocationalSubject: z.string().optional(),
  udiseMediumOfInstruction: z.string().optional(),
  udiseAdmissionDateCurrentClass: z.string().optional(),
  udisePreviousSchoolName: z.string().optional(),
  udisePreviousSchoolCode: z.string().optional(),
  createPortalAccount: z.boolean().default(false),
  loginIdentifierType: z.enum(['email', 'phone']).default('email'),
  customLoginEmail: z.string().optional(),
  loginPassword: z.string().optional(),
});

type FormValues = z.infer<typeof studentFormSchema>;

export function AddStudentDialog({
  open: controlledOpen,
  onOpenChange,
  hideTrigger = false,
}: {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  hideTrigger?: boolean;
} = {}) {
  const { addStudent, classFees, transportRoutes, currentUserProfile, currentBranchId } = useData();
  const db = useFirestore();
  const { toast } = useToast();
  const [internalOpen, setInternalOpen] = React.useState(false);
  const open = controlledOpen ?? internalOpen;
  const setOpen = (nextOpen: boolean) => {
    if (controlledOpen === undefined) setInternalOpen(nextOpen);
    onOpenChange?.(nextOpen);
  };
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [photoPreview, setPhotoPreview] = React.useState<string | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const form = useForm<FormValues>({
    resolver: zodResolver(studentFormSchema),
    defaultValues: {
      academicYear: '2026-2027',
      classId: '',
      section: '',
      admissionNo: `BAKS${Date.now()}`,
      rollNo: '',
      name: '',
      email: '',
      dateOfBirth: '',
      admissionDate: new Date().toISOString().split('T')[0],
      address: '',
      state: 'Punjab',
      city: 'Nabha',
      pincode: '',
      gender: 'Male',
      phoneNumber: '',
      privateVanMobile: '',
      aadharNumber: '',
      studentType: 'New',
      enrollmentNo: '',
      fatherName: '',
      fatherEmail: '',
      fatherPhone: '',
      fatherOccupation: '',
      motherName: '',
      motherPhone: '',
      motherOccupation: '',
      admissionCategory: 'Regular',
      religion: 'Sikhism',
      caste: '',
      community: '',
      motherTongue: 'Punjabi',
      bloodGroup: '',
      medicalHistory: '',
      allergies: '',
      previousSchoolName: '',
      lastGradePoint: '',
      bankName: '',
      accountNumber: '',
      ifscCode: '',
      transportRoute: 'None',
      transportTripType: 'Both Sides',
      transportFare: 0,
      vehicleNo: '',
      pickUpPoint: '',
      driverContact: '',
      passportNo: '',
      udiseStudentNationalCode: '',
      udiseNameAsPerAadhaar: '',
      guardianName: '',
      alternateMobile: '',
      udiseSocialCategory: '',
      udiseMinorityGroup: '',
      bplBeneficiary: '',
      aayBeneficiary: '',
      ewsDisadvantagedGroup: '',
      cwsn: '',
      cwsnImpairmentType: '',
      disabilityCertificate: '',
      disabilityPercentage: '',
      indianNational: '',
      outOfSchoolChild: '',
      mainstreamingYear: '',
      udiseBloodGroup: '',
      previousClassResult: '',
      previousClassName: '',
      previousClassMarksPercentage: '',
      previousYearAttendanceDays: '',
      rteAdmission: '',
      rteReimbursementAmount: '',
      scholarshipReceived: '',
      freeTextbook: '',
      freeUniform: '',
      freeTransport: '',
      freeBicycle: '',
      freeHostel: '',
      freeEscort: '',
      freeDevice: '',
      cwsnFacilities: '',
      screenedSpecificLearningDisability: '',
      specificLearningDisabilityType: '',
      screenedAutismSpectrumDisorder: '',
      vocationalSubject: '',
      udiseMediumOfInstruction: '',
      udiseAdmissionDateCurrentClass: '',
      udisePreviousSchoolName: '',
      udisePreviousSchoolCode: '',
      createPortalAccount: false,
      loginIdentifierType: 'email',
      customLoginEmail: '',
      loginPassword: '',
    },
  });

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        setPhotoPreview(event.target?.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const onSubmit = async (data: FormValues) => {
    setIsSubmitting(true);
    try {
      const selectedR = transportRoutes?.find(r => r.id === data.transportRoute || r.routeName === data.transportRoute);
      const isEnrolled = data.transportRoute !== 'None' && Boolean(data.transportRoute);
      const branchId = String(currentBranchId || currentUserProfile?.branchId || '').trim();
      if (!branchId || branchId.toLowerCase() === 'all') {
        throw new Error('Select a specific branch in the branch scope before finalizing this admission.');
      }
      const studentAccessCode = generateStudentAccessCode(currentUserProfile?.branchCode || branchId, data.admissionNo);
      await addStudent({
        ...data,
        branchId,
        studentAccessCode,
        photoUrl: photoPreview || null,
        status: 'Active',
        parentEmail: data.fatherEmail || data.email,
        parentPhone: data.fatherPhone || data.phoneNumber,
        onlinePaymentEnabled: true,
        transportEnrolled: isEnrolled,
        transportRouteId: selectedR?.id,
        transportRouteName: selectedR?.routeName || (isEnrolled ? data.transportRoute : undefined),
        transportTripType: isEnrolled ? (data.transportTripType || 'Both Sides') : undefined,
        transportFare: isEnrolled ? (Number(data.transportFare) || (selectedR ? selectedR.fareTwoSide : 0)) : 0,
        transportVehicleId: selectedR?.vehicleId,
        transportVehicleNo: data.vehicleNo || selectedR?.vehicleRegistration,
        transportPickupPoint: data.pickUpPoint,
        transportDriverContact: data.driverContact || selectedR?.driverPhone,
      });

      // Optional: Provision Portal User Login
      if (false && data.createPortalAccount && data.loginPassword) {
        const loginPassword = String(data.loginPassword || '');
        let authEmail = '';
        if (data.loginIdentifierType === 'phone') {
          const rawPhone = (data.phoneNumber || '').replace(/\D/g, '');
          authEmail = `${rawPhone}@student.sgpc.edu`;
        } else {
          authEmail = (data.customLoginEmail || data.email || '').trim().toLowerCase();
        }

        if (authEmail && loginPassword.length >= 6) {
          const tempAppName = `student-provision-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
          let tempApp: any = null;
          try {
            tempApp = initializeApp(firebaseConfig, tempAppName);
            const tempAuth = getAuth(tempApp);
            const cred = await createUserWithEmailAndPassword(tempAuth, authEmail, loginPassword);
            if (data.name) {
              try {
                await updateProfile(cred.user, { displayName: data.name });
              } catch (_) {}
            }
            if (db) {
              await setDoc(doc(db, 'users', cred.user.uid), {
                uid: cred.user.uid,
                role: 'student',
                email: authEmail,
                phoneNumber: data.phoneNumber,
                displayName: data.name,
                studentName: data.name,
                admissionNo: data.admissionNo,
                classId: data.classId,
                section: data.section,
                branchId: currentUserProfile?.branchId || '',
                branchName: currentUserProfile?.branchName || '',
                createdAt: new Date().toISOString(),
              }, { merge: true });
            }
            toast({
              title: 'Student Portal User Created! 🟢',
              description: `User ID created with ${data.loginIdentifierType === 'phone' ? 'Phone ' + data.phoneNumber : authEmail}. Password set successfully.`,
            });
          } catch (authErr: unknown) {
            console.warn('Student auth provisioning notice:', authErr);
            toast({
              title: 'Admission Saved, Notice for Portal ID',
              description: (authErr as { code?: string; message?: string }).code === 'auth/email-already-in-use' 
                ? 'Student admission recorded. User ID already exists for this email/phone.' 
                : `Admission recorded. User account: ${(authErr as { code?: string; message?: string }).message}`,
            });
          } finally {
            if (tempApp) {
              try { await deleteApp(tempApp); } catch (_) {}
            }
          }
        }
      }

      toast({ title: 'Admission Success', description: `Registry entry created. Student portal code: ${studentAccessCode}` });
      setOpen(false);
      form.reset();
      setPhotoPreview(null);
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Registry Error', description: (e instanceof Error ? e.message : String(e)) });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {!hideTrigger && (
        <DialogTrigger asChild>
          <Button className="rounded-2xl font-black shadow-xl bg-orange-500 hover:bg-orange-600 text-white">
            <UserPlus className="mr-2 h-4 w-4" /> New Admission
          </Button>
        </DialogTrigger>
      )}
      <DialogContent className="sm:max-w-[1200px] h-[90vh] max-h-[95vh] flex flex-col overflow-hidden rounded-[3rem] border-none shadow-2xl p-0 text-slate-900">
        <DialogHeader className="p-10 pb-6 bg-orange-500/5 shrink-0">
          <DialogTitle className="text-3xl font-black tracking-tighter text-slate-900 uppercase">Student Admission Registry</DialogTitle>
          <DialogDescription className="font-medium text-slate-600">Enter high-fidelity data to establish the institutional record.</DialogDescription>
        </DialogHeader>
        
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col flex-1 overflow-hidden text-slate-900">
            <Tabs defaultValue="identity_academic" className="flex-1 flex flex-col overflow-hidden">
              <div className="px-10 bg-orange-500/5 shrink-0">
                <TabsList className="bg-transparent h-auto p-0 gap-2 overflow-x-auto no-scrollbar justify-start border-b border-orange-500/10">
                  {[
                    { id: 'identity_academic', label: '1. Identity & Academia', icon: BookOpen },
                    { id: 'family_logistics', label: '2. Guardians & Logistics', icon: BusFront },
                    { id: 'compliance_bank', label: '3. UDISE+, Medical & Bank', icon: Landmark }
                  ].map(tab => (
                    <TabsTrigger key={tab.id} value={tab.id} className="rounded-t-2xl rounded-b-none border-none data-[state=active]:bg-orange-500 data-[state=active]:text-white bg-white/50 text-orange-900/60 font-black uppercase text-[10px] tracking-widest px-8 py-5">
                      <tab.icon className="mr-2 h-4 w-4" /> {tab.label}
                    </TabsTrigger>
                  ))}
                </TabsList>
              </div>

              <div className="flex-1 overflow-hidden relative">
                <ScrollArea className="h-full">
                  <div className="p-10 pt-8">
                    {/* UNIFIED TAB 1: STUDENT IDENTITY & ACADEMIC REGISTRATION */}
                    <TabsContent value="identity_academic" className="m-0 space-y-8 animate-in fade-in duration-300">
                      <div className="space-y-3 pb-2">
                        <div className="flex items-center gap-2 text-orange-600 font-black uppercase tracking-wider text-xs">
                          <Info className="h-4 w-4" /> Student Personal Identity & Residential Address
                        </div>
                        <div className="flex flex-col lg:flex-row gap-12">
                        <div className="flex-1 grid grid-cols-1 md:grid-cols-3 gap-6">
                          <FormField control={form.control} name="name" render={({ field }) => (
                            <FormItem className="md:col-span-2">
                              <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Full Legal Name*</FormLabel>
                              <FormControl><Input {...field} className="h-12 rounded-2xl bg-muted/50 border-none font-bold shadow-inner" /></FormControl>
                              <FormMessage />
                            </FormItem>
                          )} />
                          <FormField control={form.control} name="gender" render={({ field }) => (
                            <FormItem>
                              <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Gender*</FormLabel>
                              <Select onValueChange={field.onChange} value={field.value}>
                                <FormControl><SelectTrigger className="h-12 rounded-2xl bg-muted/50 border-none font-bold shadow-inner"><SelectValue /></SelectTrigger></FormControl>
                                <SelectContent className="rounded-2xl shadow-2xl">
                                    <SelectItem value="Male" className="font-bold">Male</SelectItem>
                                    <SelectItem value="Female" className="font-bold">Female</SelectItem>
                                    <SelectItem value="Other" className="font-bold">Other</SelectItem>
                                </SelectContent>
                              </Select><FormMessage />
                            </FormItem>
                          )} />
                          <FormField control={form.control} name="dateOfBirth" render={({ field }) => (
                            <FormItem>
                              <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Birth Date*</FormLabel>
                              <FormControl><Input type="date" {...field} className="h-12 rounded-2xl bg-muted/50 border-none font-bold shadow-inner" /></FormControl>
                              <FormMessage />
                            </FormItem>
                          )} />
                          <FormField control={form.control} name="phoneNumber" render={({ field }) => (
                            <FormItem>
                              <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Parent Contact Number*</FormLabel>
                              <FormControl><Input {...field} className="h-12 rounded-2xl bg-muted/50 border-none font-black shadow-inner" /></FormControl>
                              <FormMessage />
                            </FormItem>
                          )} />
                          <FormField control={form.control} name="privateVanMobile" render={({ field }) => (
                            <FormItem>
                              <FormLabel className="text-[10px] font-black uppercase text-blue-600 ml-1">Private Van Staff Mobile (VSM)</FormLabel>
                              <FormControl><Input {...field} placeholder="Van staff mobile..." className="h-12 rounded-2xl bg-blue-50 border-none font-bold shadow-inner" /></FormControl>
                              <FormMessage />
                            </FormItem>
                          )} />
                          
                          <Separator className="md:col-span-3 opacity-20 my-4" />
                          
                          <FormField control={form.control} name="address" render={({ field }) => (
                            <FormItem className="md:col-span-3">
                              <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Residential Address*</FormLabel>
                              <FormControl><Input {...field} className="h-12 rounded-2xl bg-muted/50 border-none font-bold shadow-inner" /></FormControl>
                              <FormMessage />
                            </FormItem>
                          )} />
                          <FormField control={form.control} name="city" render={({ field }) => (
                            <FormItem>
                              <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">City*</FormLabel>
                              <FormControl><Input {...field} className="h-12 rounded-2xl bg-muted/50 border-none font-bold shadow-inner" /></FormControl>
                              <FormMessage />
                            </FormItem>
                          )} />
                          <FormField control={form.control} name="state" render={({ field }) => (
                            <FormItem>
                              <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">State*</FormLabel>
                              <FormControl><Input {...field} className="h-12 rounded-2xl bg-muted/50 border-none font-bold shadow-inner" /></FormControl>
                              <FormMessage />
                            </FormItem>
                          )} />
                          <FormField control={form.control} name="pincode" render={({ field }) => (
                            <FormItem>
                              <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Pincode*</FormLabel>
                              <FormControl><Input {...field} className="h-12 rounded-2xl bg-muted/50 border-none font-bold shadow-inner" /></FormControl>
                              <FormMessage />
                            </FormItem>
                          )} />
                        </div>

                        <div className="w-full lg:w-64 space-y-6">
                          <div className="relative aspect-[3/4] w-full rounded-[2.5rem] border-4 border-dashed border-orange-500/20 bg-muted/30 flex flex-col items-center justify-center overflow-hidden group shadow-inner">
                            {photoPreview ? (
                              <>
                                <Image src={photoPreview} alt="Student" fill className="object-cover" />
                                <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                                  <Button type="button" variant="destructive" size="icon" className="h-12 w-12 rounded-full shadow-lg" onClick={() => setPhotoPreview(null)}><X className="h-6 w-6" /></Button>
                                </div>
                              </>
                            ) : (
                              <div className="text-center p-8 space-y-3">
                                <Camera className="h-12 w-12 mx-auto text-muted-foreground opacity-30" />
                                <p className="text-[9px] font-black uppercase text-muted-foreground tracking-[0.2em]">Profile Identity</p>
                              </div>
                            )}
                          </div>
                          <input type="file" ref={fileInputRef} className="hidden" accept="image/*" onChange={handlePhotoUpload} />
                          <Button type="button" variant="outline" className="w-full rounded-2xl font-black uppercase text-[10px] h-14 border-orange-500/20 text-orange-600 hover:bg-orange-50 shadow-sm" onClick={() => fileInputRef.current?.click()}>
                            <Upload className="mr-2 h-4 w-4" /> Upload Snapshot
                          </Button>
                        </div>
                      </div>
                      </div>

                      <div className="pt-8 border-t border-slate-200/80 space-y-4">
                        <div className="flex items-center gap-2 text-orange-600 font-black uppercase tracking-wider text-xs">
                          <BookOpen className="h-4 w-4" /> Academic Registration & Class Scope
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
                          <FormField control={form.control} name="academicYear" render={({ field }) => (
                            <FormItem><FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Fiscal Session*</FormLabel>
                              <Select onValueChange={field.onChange} value={field.value}>
                                <FormControl><SelectTrigger className="h-12 rounded-2xl bg-muted/50 border-none font-bold shadow-inner"><SelectValue /></SelectTrigger></FormControl>
                                <SelectContent className="rounded-2xl shadow-2xl max-h-72">
                                  {Array.from({ length: 14 }, (_, idx) => {
                                    const start = 2026 - idx;
                                    const fy = `${start}-${start + 1}`;
                                    return (
                                      <SelectItem key={fy} value={fy} className="font-bold">
                                        {fy}
                                      </SelectItem>
                                    );
                                  })}
                                </SelectContent>
                              </Select><FormMessage /></FormItem>
                          )} />
                          <FormField control={form.control} name="classId" render={({ field }) => (
                            <FormItem><FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Grade Level*</FormLabel>
                              <Select onValueChange={field.onChange} value={field.value}><FormControl><SelectTrigger className="h-12 rounded-2xl bg-muted/50 border-none font-bold shadow-inner"><SelectValue placeholder="Select Grade" /></SelectTrigger></FormControl>
                                <SelectContent className="rounded-2xl shadow-2xl">{classFees.map(cf => <SelectItem key={cf.id} value={cf.id} className="font-bold">{cf.name}</SelectItem>)}</SelectContent>
                              </Select><FormMessage /></FormItem>
                          )} />
                          <FormField control={form.control} name="admissionNo" render={({ field }) => (
                            <FormItem><FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Registry Code*</FormLabel>
                              <FormControl><Input {...field} className="h-12 rounded-2xl bg-orange-50 border-none font-black text-orange-600 shadow-inner" /></FormControl><FormMessage /></FormItem>
                          )} />
                          <FormField control={form.control} name="studentType" render={({ field }) => (
                            <FormItem><FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Audit Category*</FormLabel>
                              <FormControl><RadioGroup onValueChange={field.onChange} value={field.value} className="flex gap-6 pt-3">
                                  <div className="flex items-center space-x-2"><RadioGroupItem value="New" id="new-adm" /><Label htmlFor="new-adm" className="font-bold text-sm uppercase cursor-pointer">New</Label></div>
                                  <div className="flex items-center space-x-2"><RadioGroupItem value="Old" id="old-adm" /><Label htmlFor="old-adm" className="font-bold text-sm uppercase cursor-pointer">Re-Adm</Label></div>
                                </RadioGroup></FormControl><FormMessage /></FormItem>
                          )} />
                          <FormField control={form.control} name="section" render={({ field }) => (
                            <FormItem><FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Section*</FormLabel>
                              <Select onValueChange={field.onChange} value={field.value}>
                                <FormControl><SelectTrigger className="h-12 rounded-2xl bg-muted/50 border-none font-bold shadow-inner"><SelectValue placeholder="A / B / C..." /></SelectTrigger></FormControl>
                                <SelectContent className="rounded-2xl shadow-2xl">
                                  {['A','B','C','D','E','F','G','H'].map(s => <SelectItem key={s} value={s} className="font-bold">{s}</SelectItem>)}
                                </SelectContent>
                              </Select><FormMessage /></FormItem>
                          )} />
                          <FormField control={form.control} name="admissionCategory" render={({ field }) => (
                            <FormItem><FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Admission Category*</FormLabel>
                              <Select onValueChange={field.onChange} value={field.value}>
                                <FormControl><SelectTrigger className="h-12 rounded-2xl bg-muted/50 border-none font-bold shadow-inner"><SelectValue placeholder="Category..." /></SelectTrigger></FormControl>
                                <SelectContent className="rounded-2xl shadow-2xl">
                                  {['Regular','RTE','Management','Sports','NRI','Staff Ward','Minority','EWS'].map(c => <SelectItem key={c} value={c} className="font-bold">{c}</SelectItem>)}
                                </SelectContent>
                              </Select><FormMessage /></FormItem>
                          )} />
                      </div>
                      </div>
                      <div className="pt-6 border-t border-slate-200/80 space-y-4">
                        <div className="flex items-center gap-2 text-purple-600 font-black uppercase tracking-wider text-xs">
                          <Info className="h-4 w-4" /> Community, Religion &amp; Contact Details
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
                          <FormField control={form.control} name="religion" render={({ field }) => (
                            <FormItem><FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Religion*</FormLabel>
                              <Select onValueChange={field.onChange} value={field.value}>
                                <FormControl><SelectTrigger className="h-12 rounded-2xl bg-muted/50 border-none font-bold shadow-inner"><SelectValue placeholder="Select Religion" /></SelectTrigger></FormControl>
                                <SelectContent className="rounded-2xl shadow-2xl">
                                  {['Sikhism','Hinduism','Islam','Christianity','Buddhism','Jainism','Other'].map(r => <SelectItem key={r} value={r} className="font-bold">{r}</SelectItem>)}
                                </SelectContent>
                              </Select><FormMessage /></FormItem>
                          )} />
                          <FormField control={form.control} name="community" render={({ field }) => (
                            <FormItem><FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Community*</FormLabel>
                              <Select onValueChange={field.onChange} value={field.value}>
                                <FormControl><SelectTrigger className="h-12 rounded-2xl bg-muted/50 border-none font-bold shadow-inner"><SelectValue placeholder="Select Community" /></SelectTrigger></FormControl>
                                <SelectContent className="rounded-2xl shadow-2xl">
                                  {['General','OBC','SC','ST','EWS','Minority','Other'].map(c => <SelectItem key={c} value={c} className="font-bold">{c}</SelectItem>)}
                                </SelectContent>
                              </Select><FormMessage /></FormItem>
                          )} />
                          <FormField control={form.control} name="admissionDate" render={({ field }) => (
                            <FormItem><FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Admission Date*</FormLabel>
                              <FormControl><Input type="date" {...field} className="h-12 rounded-2xl bg-muted/50 border-none font-bold shadow-inner" /></FormControl><FormMessage /></FormItem>
                          )} />
                          <FormField control={form.control} name="email" render={({ field }) => (
                            <FormItem><FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Student / Parent Email</FormLabel>
                              <FormControl><Input {...field} type="email" placeholder="optional@email.com" className="h-12 rounded-2xl bg-muted/50 border-none font-bold shadow-inner" /></FormControl><FormMessage /></FormItem>
                          )} />
                        </div>
                      </div>
                    </TabsContent>

                    {/* UNIFIED TAB 2: GUARDIANS & TRANSPORT LOGISTICS */}
                    <TabsContent value="family_logistics" className="m-0 space-y-8 animate-in fade-in duration-300">
                      <div className="space-y-4">
                        <div className="flex items-center gap-2 text-orange-600 font-black uppercase tracking-wider text-xs">
                          <Users className="h-4 w-4" /> Parents & Legal Guardians Information
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                            <FormField control={form.control} name="fatherName" render={({ field }) => (
                                <FormItem><FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Father&apos;s Name*</FormLabel><FormControl><Input {...field} className="h-12 rounded-2xl bg-muted/50 border-none font-bold shadow-inner" /></FormControl></FormItem>
                            )} />
                            <FormField control={form.control} name="motherName" render={({ field }) => (
                                <FormItem><FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Mother&apos;s Name</FormLabel><FormControl><Input {...field} className="h-12 rounded-2xl bg-muted/50 border-none font-bold shadow-inner" /></FormControl></FormItem>
                            )} />
                        </div>
                      </div>

                      <div className="pt-8 border-t border-slate-200/80 space-y-4">
                        <div className="flex items-center gap-2 text-blue-600 font-black uppercase tracking-wider text-xs">
                          <BusFront className="h-4 w-4" /> Daily Fleet Transportation & Private Van Staff (VSM)
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                            <FormField control={form.control} name="transportRoute" render={({ field }) => (
                                <FormItem>
                                  <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Fleet Route</FormLabel>
                                  <Select
                                    onValueChange={(val) => {
                                      field.onChange(val);
                                      const matched = transportRoutes?.find(r => r.id === val || r.routeName === val);
                                      if (matched) {
                                        const tType = form.getValues('transportTripType') || 'Both Sides';
                                        form.setValue('transportFare', tType === 'One Side' ? matched.fareOneSide : matched.fareTwoSide);
                                        if (matched.vehicleRegistration) form.setValue('vehicleNo', matched.vehicleRegistration);
                                        if (matched.driverPhone) form.setValue('driverContact', matched.driverPhone);
                                        if (matched.stops && matched.stops.length > 0 && !form.getValues('pickUpPoint')) {
                                          form.setValue('pickUpPoint', matched.stops[0]);
                                        }
                                      } else {
                                        form.setValue('transportFare', 0);
                                      }
                                    }}
                                    value={field.value}
                                  >
                                    <FormControl>
                                      <SelectTrigger className="h-12 rounded-2xl bg-muted/50 border-none font-bold shadow-inner">
                                        <SelectValue placeholder="Select Route" />
                                      </SelectTrigger>
                                    </FormControl>
                                    <SelectContent className="rounded-2xl shadow-2xl">
                                      <SelectItem value="None" className="font-bold">Private / No Transport</SelectItem>
                                      {transportRoutes?.map(r => (
                                        <SelectItem key={r.id} value={r.id} className="font-bold">
                                          {r.routeName} ({r.ownershipType})
                                        </SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>
                                </FormItem>
                            )} />

                            <FormField control={form.control} name="transportTripType" render={({ field }) => (
                                <FormItem>
                                  <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Trip Type</FormLabel>
                                  <Select
                                    onValueChange={(val: any) => {
                                      field.onChange(val);
                                      const routeId = form.getValues('transportRoute');
                                      const matched = transportRoutes?.find(r => r.id === routeId || r.routeName === routeId);
                                      if (matched) {
                                        form.setValue('transportFare', val === 'One Side' ? matched.fareOneSide : matched.fareTwoSide);
                                      }
                                    }}
                                    value={field.value}
                                  >
                                    <FormControl>
                                      <SelectTrigger className="h-12 rounded-2xl bg-muted/50 border-none font-bold shadow-inner">
                                        <SelectValue />
                                      </SelectTrigger>
                                    </FormControl>
                                    <SelectContent className="rounded-2xl">
                                      <SelectItem value="One Side" className="font-bold">One Side (Single Trip)</SelectItem>
                                      <SelectItem value="Both Sides" className="font-bold">Both Sides (Round Trip)</SelectItem>
                                    </SelectContent>
                                  </Select>
                                </FormItem>
                            )} />

                            <FormField control={form.control} name="transportFare" render={({ field }) => (
                                <FormItem>
                                  <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Monthly Transport Fare (₹)</FormLabel>
                                  <FormControl>
                                    <Input
                                      type="number"
                                      {...field}
                                      onChange={e => field.onChange(Number(e.target.value))}
                                      className="h-12 rounded-2xl bg-muted/50 border-none font-black text-orange-600 shadow-inner"
                                    />
                                  </FormControl>
                                </FormItem>
                            )} />
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                            <FormField control={form.control} name="vehicleNo" render={({ field }) => (
                                <FormItem><FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Vehicle No.</FormLabel><FormControl><Input {...field} placeholder="e.g. PB-11-XXXX" className="h-12 rounded-2xl bg-muted/50 border-none font-black shadow-inner" /></FormControl></FormItem>
                            )} />
                            <FormField control={form.control} name="pickUpPoint" render={({ field }) => (
                                <FormItem><FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Point of Ingress / Stop</FormLabel><FormControl><Input {...field} placeholder="Pickup location" className="h-12 rounded-2xl bg-muted/50 border-none font-bold shadow-inner" /></FormControl></FormItem>
                            )} />
                            <FormField control={form.control} name="driverContact" render={({ field }) => (
                                <FormItem><FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Driver Phone / Contact</FormLabel><FormControl><Input {...field} placeholder="Driver mobile" className="h-12 rounded-2xl bg-muted/50 border-none font-bold shadow-inner" /></FormControl></FormItem>
                            )} />
                        </div>
                      </div>
                    </TabsContent>

                    {/* UNIFIED TAB 3: UDISE+, MEDICAL, ARCHIVE, BANK & PORTAL ACCESS */}
                    <TabsContent value="compliance_bank" className="m-0 space-y-8 animate-in fade-in duration-300">
                      <div className="space-y-4">
                        <div className="flex items-center gap-2 text-sky-700 font-black uppercase tracking-wider text-xs">
                          <FileText className="h-4 w-4" /> UDISE+ National Student Data Capture & Verification
                        </div>
                        <div className="rounded-2xl border border-sky-200 bg-sky-50 p-4 text-sm text-sky-950">
                        <strong>UDISE+ Student Information</strong>
                        <p className="mt-1">Enter details from verified school records and the applicable UDISE+ data capture format. Conditional fields are only relevant when the related answer applies. Do not guess or fabricate values. Aadhaar-related details should be handled only by authorised staff.</p>
                      </div>
                      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                        <label key="udiseStudentNationalCode" className="flex flex-col gap-2 text-sm font-medium"><span>UDISE+/PEN student national code</span><Input {...form.register('udiseStudentNationalCode')} className="h-11" /></label>
                        <label key="udiseNameAsPerAadhaar" className="flex flex-col gap-2 text-sm font-medium"><span>Student name as per Aadhaar</span><Input {...form.register('udiseNameAsPerAadhaar')} className="h-11" /></label>
                        <label key="guardianName" className="flex flex-col gap-2 text-sm font-medium"><span>Guardian name</span><Input {...form.register('guardianName')} className="h-11" /></label>
                        <label key="alternateMobile" className="flex flex-col gap-2 text-sm font-medium"><span>Alternate parent/guardian mobile</span><Input {...form.register('alternateMobile')} className="h-11" /></label>
                        <label key="udiseSocialCategory" className="flex flex-col gap-2 text-sm font-medium"><span>Social category (General / SC / ST / OBC)</span><Input {...form.register('udiseSocialCategory')} className="h-11" /></label>
                        <label key="udiseMinorityGroup" className="flex flex-col gap-2 text-sm font-medium"><span>Minority group (Muslim / Christian / Sikh / Buddhist / Parsi / Jain / Not applicable)</span><Input {...form.register('udiseMinorityGroup')} className="h-11" /></label>
                        <label key="bplBeneficiary" className="flex flex-col gap-2 text-sm font-medium"><span>BPL beneficiary (Yes / No)</span><Input {...form.register('bplBeneficiary')} className="h-11" /></label>
                        <label key="aayBeneficiary" className="flex flex-col gap-2 text-sm font-medium"><span>Antyodaya Anna Yojana (AAY) beneficiary (Yes / No)</span><Input {...form.register('aayBeneficiary')} className="h-11" /></label>
                        <label key="ewsDisadvantagedGroup" className="flex flex-col gap-2 text-sm font-medium"><span>EWS / disadvantaged group (Yes / No)</span><Input {...form.register('ewsDisadvantagedGroup')} className="h-11" /></label>
                        <label key="cwsn" className="flex flex-col gap-2 text-sm font-medium"><span>Child with special needs (CWSN) (Yes / No)</span><Input {...form.register('cwsn')} className="h-11" /></label>
                        <label key="cwsnImpairmentType" className="flex flex-col gap-2 text-sm font-medium"><span>CWSN impairment type/code</span><Input {...form.register('cwsnImpairmentType')} className="h-11" /></label>
                        <label key="disabilityCertificate" className="flex flex-col gap-2 text-sm font-medium"><span>Disability certificate available (Yes / No)</span><Input {...form.register('disabilityCertificate')} className="h-11" /></label>
                        <label key="disabilityPercentage" className="flex flex-col gap-2 text-sm font-medium"><span>Disability percentage</span><Input {...form.register('disabilityPercentage')} className="h-11" /></label>
                        <label key="indianNational" className="flex flex-col gap-2 text-sm font-medium"><span>Indian national (Yes / No)</span><Input {...form.register('indianNational')} className="h-11" /></label>
                        <label key="outOfSchoolChild" className="flex flex-col gap-2 text-sm font-medium"><span>Identified as out-of-school child (Yes / No)</span><Input {...form.register('outOfSchoolChild')} className="h-11" /></label>
                        <label key="mainstreamingYear" className="flex flex-col gap-2 text-sm font-medium"><span>Mainstreamed (current academic year / earlier year)</span><Input {...form.register('mainstreamingYear')} className="h-11" /></label>
                        <label key="udiseBloodGroup" className="flex flex-col gap-2 text-sm font-medium"><span>Blood group for UDISE+</span><Input {...form.register('udiseBloodGroup')} className="h-11" /></label>
                        <label key="previousClassResult" className="flex flex-col gap-2 text-sm font-medium"><span>Previous class result/status</span><Input {...form.register('previousClassResult')} className="h-11" /></label>
                        <label key="previousClassName" className="flex flex-col gap-2 text-sm font-medium"><span>Previous academic year class</span><Input {...form.register('previousClassName')} className="h-11" /></label>
                        <label key="previousClassMarksPercentage" className="flex flex-col gap-2 text-sm font-medium"><span>Previous class marks percentage</span><Input {...form.register('previousClassMarksPercentage')} className="h-11" /></label>
                        <label key="previousYearAttendanceDays" className="flex flex-col gap-2 text-sm font-medium"><span>Days attended in previous academic year</span><Input {...form.register('previousYearAttendanceDays')} className="h-11" /></label>
                        <label key="rteAdmission" className="flex flex-col gap-2 text-sm font-medium"><span>Admitted under RTE Section 12(1)(c) (Yes / No)</span><Input {...form.register('rteAdmission')} className="h-11" /></label>
                        <label key="rteReimbursementAmount" className="flex flex-col gap-2 text-sm font-medium"><span>RTE reimbursement amount (if applicable)</span><Input {...form.register('rteReimbursementAmount')} className="h-11" /></label>
                        <label key="scholarshipReceived" className="flex flex-col gap-2 text-sm font-medium"><span>Scholarship received (Yes / No / Not applicable)</span><Input {...form.register('scholarshipReceived')} className="h-11" /></label>
                        <label key="freeTextbook" className="flex flex-col gap-2 text-sm font-medium"><span>Free textbook provided (Yes / No / Not applicable)</span><Input {...form.register('freeTextbook')} className="h-11" /></label>
                        <label key="freeUniform" className="flex flex-col gap-2 text-sm font-medium"><span>Free uniform provided (Yes / No / Not applicable)</span><Input {...form.register('freeUniform')} className="h-11" /></label>
                        <label key="freeTransport" className="flex flex-col gap-2 text-sm font-medium"><span>Free transport provided (Yes / No / Not applicable)</span><Input {...form.register('freeTransport')} className="h-11" /></label>
                        <label key="freeBicycle" className="flex flex-col gap-2 text-sm font-medium"><span>Free bicycle provided (Yes / No / Not applicable)</span><Input {...form.register('freeBicycle')} className="h-11" /></label>
                        <label key="freeHostel" className="flex flex-col gap-2 text-sm font-medium"><span>Free hostel provided (Yes / No / Not applicable)</span><Input {...form.register('freeHostel')} className="h-11" /></label>
                        <label key="freeEscort" className="flex flex-col gap-2 text-sm font-medium"><span>Escort facility provided (Yes / No / Not applicable)</span><Input {...form.register('freeEscort')} className="h-11" /></label>
                        <label key="freeDevice" className="flex flex-col gap-2 text-sm font-medium"><span>Mobile / tablet / computer provided (Yes / No / Not applicable)</span><Input {...form.register('freeDevice')} className="h-11" /></label>
                        <label key="cwsnFacilities" className="flex flex-col gap-2 text-sm font-medium"><span>CWSN support facilities provided (if applicable)</span><Input {...form.register('cwsnFacilities')} className="h-11" /></label>
                        <label key="screenedSpecificLearningDisability" className="flex flex-col gap-2 text-sm font-medium"><span>Screened for specific learning disability (Yes / No)</span><Input {...form.register('screenedSpecificLearningDisability')} className="h-11" /></label>
                        <label key="specificLearningDisabilityType" className="flex flex-col gap-2 text-sm font-medium"><span>Specific learning disability type (if applicable)</span><Input {...form.register('specificLearningDisabilityType')} className="h-11" /></label>
                        <label key="screenedAutismSpectrumDisorder" className="flex flex-col gap-2 text-sm font-medium"><span>Screened for autism spectrum disorder (Yes / No)</span><Input {...form.register('screenedAutismSpectrumDisorder')} className="h-11" /></label>
                        <label key="vocationalSubject" className="flex flex-col gap-2 text-sm font-medium"><span>Vocational subject (where applicable)</span><Input {...form.register('vocationalSubject')} className="h-11" /></label>
                        <label key="udiseMediumOfInstruction" className="flex flex-col gap-2 text-sm font-medium"><span>Medium of instruction</span><Input {...form.register('udiseMediumOfInstruction')} className="h-11" /></label>
                        <label key="udiseAdmissionDateCurrentClass" className="flex flex-col gap-2 text-sm font-medium"><span>Admission date in present class</span><Input {...form.register('udiseAdmissionDateCurrentClass')} className="h-11" /></label>
                        <label key="udisePreviousSchoolName" className="flex flex-col gap-2 text-sm font-medium"><span>Previous school name</span><Input {...form.register('udisePreviousSchoolName')} className="h-11" /></label>
                        <label key="udisePreviousSchoolCode" className="flex flex-col gap-2 text-sm font-medium"><span>Previous school UDISE code (if known)</span><Input {...form.register('udisePreviousSchoolCode')} className="h-11" /></label>
                      </div>
                      </div>

                      <div className="pt-8 border-t border-slate-200/80 space-y-4">
                        <div className="flex items-center gap-2 text-rose-600 font-black uppercase tracking-wider text-xs">
                          <HeartPulse className="h-4 w-4" /> Health, Blood Group & Medical History
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                            <FormField control={form.control} name="bloodGroup" render={({ field }) => (
                                <FormItem><FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Blood Group</FormLabel><FormControl><Input {...field} className="h-12 rounded-2xl bg-muted/50 border-none font-bold shadow-inner" /></FormControl></FormItem>
                            )} />
                            <FormField control={form.control} name="allergies" render={({ field }) => (
                                <FormItem className="md:col-span-2"><FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Allergies / Restrictions</FormLabel><FormControl><Input {...field} className="h-12 rounded-2xl bg-muted/50 font-bold shadow-inner" /></FormControl></FormItem>
                            )} />
                            <FormField control={form.control} name="medicalHistory" render={({ field }) => (
                                <FormItem className="md:col-span-3"><FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Significant Medical History</FormLabel><FormControl><Input {...field} className="h-12 rounded-2xl bg-muted/50 border-none font-bold shadow-inner" /></FormControl></FormItem>
                            )} />
                        </div>
                      </div>

                      <div className="pt-8 border-t border-slate-200/80 space-y-4">
                        <div className="flex items-center gap-2 text-indigo-600 font-black uppercase tracking-wider text-xs">
                          <FileText className="h-4 w-4" /> National Identity Credentials (Aadhaar & Passport)
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                          <FormField control={form.control} name="aadharNumber" render={({ field }) => (
                            <FormItem><FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">National ID (Aadhar)*</FormLabel><FormControl><Input {...field} placeholder="12-digit number" className="h-12 rounded-2xl bg-muted/50 border-none font-black tracking-[0.3em] shadow-inner" /></FormControl></FormItem>
                          )} />
                          <FormField control={form.control} name="passportNo" render={({ field }) => (
                            <FormItem><FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Passport No.</FormLabel><FormControl><Input {...field} className="h-12 rounded-2xl bg-muted/50 border-none font-black tracking-widest shadow-inner" /></FormControl></FormItem>
                          )} />
                      </div>
                      </div>

                      <div className="pt-8 border-t border-slate-200/80 space-y-4">
                        <div className="flex items-center gap-2 text-emerald-700 font-black uppercase tracking-wider text-xs">
                          <Landmark className="h-4 w-4" /> Institutional Bank Account for Fee Remittance
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                          <FormField control={form.control} name="bankName" render={({ field }) => (
                            <FormItem><FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Financial Institution</FormLabel><FormControl><Input {...field} className="h-12 rounded-2xl bg-muted/50 border-none font-bold shadow-inner" /></FormControl></FormItem>
                          )} />
                          <FormField control={form.control} name="accountNumber" render={({ field }) => (
                            <FormItem><FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Account Identifier</FormLabel><FormControl><Input {...field} className="h-12 rounded-2xl bg-muted/50 border-none font-black shadow-inner" /></FormControl></FormItem>
                          )} />
                          <FormField control={form.control} name="ifscCode" render={({ field }) => (
                            <FormItem><FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">IFSC Code</FormLabel><FormControl><Input {...field} className="h-12 rounded-2xl bg-muted/50 border-none font-black uppercase shadow-inner" /></FormControl></FormItem>
                          )} />
                      </div>
                      </div>

                      <div className="pt-8 border-t border-slate-200/80 space-y-4">
                        <div className="p-6 rounded-3xl bg-orange-500/10 border border-orange-500/20 space-y-6">
                        <div className="flex items-center justify-between">
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              <Lock className="h-5 w-5 text-orange-600" />
                              <h4 className="text-sm font-black uppercase tracking-wider text-slate-900">
                                Student Portal Access Code
                              </h4>
                            </div>
                            <p className="text-xs text-muted-foreground">
                              A unique access code is generated when this admission is saved. The student creates their own password on first access.
                            </p>
                          </div>
                          <FormField control={form.control} name="createPortalAccount" render={({ field }) => (
                            <FormItem className="flex items-center space-x-2">
                              <FormControl>
                                <Switch
                                  checked={field.value}
                                  onCheckedChange={field.onChange}
                                />
                              </FormControl>
                            </FormItem>
                          )} />
                        </div>

                        {form.watch('createPortalAccount') && (
                          <div className="pt-4 border-t border-orange-500/20 space-y-6 animate-in fade-in duration-300">
                            <FormField control={form.control} name="loginIdentifierType" render={({ field }) => (
                              <FormItem className="space-y-3">
                                <FormLabel className="text-[10px] font-black uppercase text-muted-foreground">
                                  User ID Login Identifier*
                                </FormLabel>
                                <FormControl>
                                  <RadioGroup
                                    onValueChange={field.onChange}
                                    defaultValue={field.value}
                                    className="flex gap-4"
                                  >
                                    <div className="flex items-center space-x-2 p-3.5 rounded-2xl bg-white border border-orange-500/20 flex-1 cursor-pointer">
                                      <RadioGroupItem value="email" id="id-email" />
                                      <Label htmlFor="id-email" className="text-xs font-bold cursor-pointer">
                                        Email ID ({form.watch('email') || 'Official Email'})
                                      </Label>
                                    </div>
                                    <div className="flex items-center space-x-2 p-3.5 rounded-2xl bg-white border border-orange-500/20 flex-1 cursor-pointer">
                                      <RadioGroupItem value="phone" id="id-phone" />
                                      <Label htmlFor="id-phone" className="text-xs font-bold cursor-pointer">
                                        Mobile Phone ({form.watch('phoneNumber') || 'Parent Phone'})
                                      </Label>
                                    </div>
                                  </RadioGroup>
                                </FormControl>
                              </FormItem>
                            )} />

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                              {form.watch('loginIdentifierType') === 'email' ? (
                                <FormField control={form.control} name="customLoginEmail" render={({ field }) => (
                                  <FormItem>
                                    <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">
                                      Login Email Address
                                    </FormLabel>
                                    <FormControl>
                                      <Input
                                        {...field}
                                        placeholder={form.watch('email') || 'student@domain.com'}
                                        className="h-12 rounded-2xl bg-white border-orange-500/20 font-bold shadow-inner"
                                      />
                                    </FormControl>
                                    <p className="text-[9px] text-muted-foreground ml-1">
                                      Leaves empty to default to applicant email: {form.watch('email') || 'none'}
                                    </p>
                                  </FormItem>
                                )} />
                              ) : (
                                <div className="space-y-1">
                                  <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">
                                    Login Phone Number
                                  </Label>
                                  <div className="h-12 rounded-2xl bg-white/70 border border-orange-500/20 px-4 flex items-center font-mono font-bold text-sm text-slate-800">
                                    {form.watch('phoneNumber') ? `+91 ${form.watch('phoneNumber')}` : 'Enter parent contact in Identity tab'}
                                  </div>
                                  <p className="text-[9px] text-muted-foreground ml-1">
                                    Authenticated portal alias: {form.watch('phoneNumber') ? `${form.watch('phoneNumber')}@student.sgpc.edu` : '—'}
                                  </p>
                                </div>
                              )}

                              <FormField control={form.control} name="loginPassword" render={({ field }) => (
                                <FormItem>
                                  <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">
                                    Portal Account Password* (Min 6 Characters)
                                  </FormLabel>
                                  <FormControl>
                                    <Input
                                      type="password"
                                      {...field}
                                      placeholder="••••••••"
                                      className="h-12 rounded-2xl bg-white border-orange-500/20 font-black shadow-inner"
                                    />
                                  </FormControl>
                                  <FormMessage />
                                </FormItem>
                              )} />
                            </div>
                          </div>
                        )}
                      </div>
                      </div>
                    </TabsContent>
</div>
                </ScrollArea>
              </div>
            </Tabs>

            <DialogFooter className="p-10 bg-background border-t shrink-0 gap-4">
              <Button type="button" variant="ghost" className="rounded-2xl font-bold px-10 h-14 border" onClick={() => setOpen(false)}>Discard Admission</Button>
              <Button type="submit" className="rounded-2xl font-black px-16 h-14 shadow-2xl bg-orange-500 text-white hover:bg-orange-600 transition-all active:scale-95 text-base uppercase tracking-widest" disabled={isSubmitting}>
                {isSubmitting ? <Loader2 className="mr-2 h-6 w-6 animate-spin" /> : <UserCheck className="mr-2 h-6 w-6" />}
                Finalize Enrollment
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
