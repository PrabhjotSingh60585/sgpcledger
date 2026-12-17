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
import { Edit, Save, Camera, Upload, X, Loader2, Info, BookOpen, Users, FileText, Landmark, HeartPulse, BusFront } from 'lucide-react';
import Image from 'next/image';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ScrollArea } from '@/components/ui/scroll-area';
import type { Student } from '@/lib/types';
import { isValid, parseISO, format } from 'date-fns';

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
  email: z.string().email('Valid email is required.').min(1, 'Email is required.'),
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
  transportDiscountType: z.enum(['None', 'Percentage', 'Fixed']).optional(),
  transportDiscountValue: z.number().optional(),
  transportDiscountReason: z.string().optional(),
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
});

type FormValues = z.infer<typeof studentFormSchema>;

export function EditStudentDialog({ student }: { student: Student }) {
  const { updateStudent, classFees, transportRoutes } = useData();
  const { toast } = useToast();
  const [open, setOpen] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [photoPreview, setPhotoPreview] = React.useState<string | null>(student.photoUrl || null);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const form = useForm<FormValues>({
    resolver: zodResolver(studentFormSchema),
    defaultValues: {
      ...student,
      transportRoute: student.transportRouteId || (student as any).transportRoute || 'None',
      transportTripType: student.transportTripType || 'Both Sides',
      transportFare: student.transportFare || 0,
      transportDiscountType: student.transportDiscountType || 'None',
      transportDiscountValue: student.transportDiscountValue || 0,
      transportDiscountReason: student.transportDiscountReason || '',
      vehicleNo: student.transportVehicleNo || (student as any).vehicleNo || '',
      pickUpPoint: student.transportPickupPoint || (student as any).pickUpPoint || '',
      driverContact: student.transportDriverContact || '',
      dateOfBirth: student.dateOfBirth ? student.dateOfBirth.split('T')[0] : '',
      admissionDate: student.admissionDate ? student.admissionDate.split('T')[0] : '',
    },
  });

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => setPhotoPreview(event.target?.result as string);
      reader.readAsDataURL(file);
    }
  };

  const onSubmit = async (data: FormValues) => {
    setIsSubmitting(true);
    try {
      const selectedR = transportRoutes?.find(r => r.id === data.transportRoute || r.routeName === data.transportRoute);
      const isEnrolled = data.transportRoute !== 'None' && Boolean(data.transportRoute);
      await updateStudent(student.id, {
        ...data,
        photoUrl: photoPreview || null,
        transportEnrolled: isEnrolled,
        transportRouteId: selectedR?.id,
        transportRouteName: selectedR?.routeName || (isEnrolled ? data.transportRoute : undefined),
        transportTripType: isEnrolled ? (data.transportTripType || 'Both Sides') : undefined,
        transportFare: isEnrolled ? (Number(data.transportFare) || (selectedR ? selectedR.fareTwoSide : 0)) : 0,
        transportVehicleId: selectedR?.vehicleId,
        transportVehicleNo: data.vehicleNo || selectedR?.vehicleRegistration,
        transportPickupPoint: data.pickUpPoint,
        transportDriverContact: data.driverContact || selectedR?.driverPhone,
        transportDiscountType: isEnrolled ? (data.transportDiscountType || 'None') : 'None',
        transportDiscountValue: isEnrolled ? Number(data.transportDiscountValue || 0) : 0,
        transportDiscountReason: isEnrolled ? (data.transportDiscountReason || '') : '',
      });
      toast({ title: 'Record Updated', description: `Modified registry entry for ${data.name}.` });
      setOpen(false);
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Update Error', description: (e instanceof Error ? e.message : String(e)) });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="icon" className="h-8 w-8 rounded-xl border border-orange-200 text-orange-600 hover:bg-orange-50">
          <Edit className="h-4 w-4" />
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[1200px] h-[90vh] max-h-[95vh] flex flex-col overflow-hidden rounded-[3rem] border-none shadow-2xl p-0 text-slate-900">
        <DialogHeader className="p-10 pb-6 bg-orange-500/5 shrink-0">
          <DialogTitle className="text-3xl font-black tracking-tighter text-slate-900 uppercase">Modify Student Registry</DialogTitle>
          <DialogDescription className="font-medium text-slate-600">Update institutional record for <b>{student.name}</b>.</DialogDescription>
        </DialogHeader>
        
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col flex-1 overflow-hidden">
            <Tabs defaultValue="basic" className="flex-1 flex flex-col overflow-hidden">
              <div className="px-10 bg-orange-500/5 shrink-0">
                <TabsList className="bg-transparent h-auto p-0 gap-2 overflow-x-auto no-scrollbar justify-start border-b border-orange-500/10">
                  {[{ id: 'basic', label: 'Identity', icon: Info }, { id: 'academic', label: 'Academia', icon: BookOpen }, { id: 'udise', label: 'UDISE+', icon: FileText }, { id: 'parents', label: 'Guardians', icon: Users }, { id: 'transport', label: 'Logistics', icon: BusFront }, { id: 'medical', label: 'Medical', icon: HeartPulse }, { id: 'docs', label: 'Archive', icon: FileText }, { id: 'account', label: 'Bank', icon: Landmark }].map(tab => (
                    <TabsTrigger key={tab.id} value={tab.id} className="rounded-t-2xl rounded-b-none border-none data-[state=active]:bg-orange-500 data-[state=active]:text-white bg-white/50 text-orange-900/60 font-black uppercase text-[10px] tracking-widest px-8 py-5">
                      <tab.icon className="mr-2 h-4 w-4" /> {tab.label}
                    </TabsTrigger>
                  ))}
                </TabsList>
              </div>

              <div className="flex-1 overflow-hidden relative">
                <ScrollArea className="h-full">
                  <div className="p-10 pt-8">
                    <TabsContent value="basic" className="m-0 space-y-8 animate-in fade-in duration-300">
                      <div className="flex flex-col lg:flex-row gap-12">
                        <div className="flex-1 grid grid-cols-1 md:grid-cols-3 gap-6">
                          <FormField control={form.control} name="name" render={({ field }) => (<FormItem className="md:col-span-2"><FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Full Legal Name*</FormLabel><FormControl><Input {...field} className="h-12 rounded-2xl bg-muted/50 border-none font-bold shadow-inner" /></FormControl><FormMessage /></FormItem>)} />
                          <FormField control={form.control} name="gender" render={({ field }) => (<FormItem><FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Gender*</FormLabel><Select onValueChange={field.onChange} value={field.value}><FormControl><SelectTrigger className="h-12 rounded-2xl bg-muted/50 border-none font-bold shadow-inner"><SelectValue /></SelectTrigger></FormControl><SelectContent className="rounded-2xl"><SelectItem value="Male">Male</SelectItem><SelectItem value="Female">Female</SelectItem><SelectItem value="Other">Other</SelectItem></SelectContent></Select><FormMessage /></FormItem>)} />
                          <FormField control={form.control} name="dateOfBirth" render={({ field }) => (<FormItem><FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Birth Date*</FormLabel><FormControl><Input type="date" {...field} className="h-12 rounded-2xl bg-muted/50 border-none font-bold shadow-inner" /></FormControl><FormMessage /></FormItem>)} />
                          <FormField control={form.control} name="phoneNumber" render={({ field }) => (<FormItem><FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Parent Contact Number*</FormLabel><FormControl><Input {...field} className="h-12 rounded-2xl bg-muted/50 border-none font-black shadow-inner" /></FormControl><FormMessage /></FormItem>)} />
                          <FormField control={form.control} name="privateVanMobile" render={({ field }) => (<FormItem><FormLabel className="text-[10px] font-black uppercase text-blue-600 ml-1">Private Van Staff Mobile (VSM)</FormLabel><FormControl><Input {...field} placeholder="Van staff mobile..." className="h-12 rounded-2xl bg-blue-50 border-none font-bold shadow-inner" /></FormControl><FormMessage /></FormItem>)} />
                          <Separator className="md:col-span-3 opacity-20 my-4" />
                          <FormField control={form.control} name="address" render={({ field }) => (<FormItem className="md:col-span-3"><FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Residential Address*</FormLabel><FormControl><Input {...field} className="h-12 rounded-2xl bg-muted/50 border-none font-bold shadow-inner" /></FormControl><FormMessage /></FormItem>)} />
                          <FormField control={form.control} name="city" render={({ field }) => (<FormItem><FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">City*</FormLabel><FormControl><Input {...field} className="h-12 rounded-2xl bg-muted/50 border-none font-bold shadow-inner" /></FormControl><FormMessage /></FormItem>)} />
                          <FormField control={form.control} name="state" render={({ field }) => (<FormItem><FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">State*</FormLabel><FormControl><Input {...field} className="h-12 rounded-2xl bg-muted/50 border-none font-bold shadow-inner" /></FormControl><FormMessage /></FormItem>)} />
                          <FormField control={form.control} name="pincode" render={({ field }) => (<FormItem><FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Pincode*</FormLabel><FormControl><Input {...field} className="h-12 rounded-2xl bg-muted/50 border-none font-bold shadow-inner" /></FormControl><FormMessage /></FormItem>)} />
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
                            <Upload className="mr-2 h-4 w-4" /> Replace Snapshot
                          </Button>
                        </div>
                      </div>
                    </TabsContent>
                    <TabsContent value="academic" className="m-0 space-y-8 animate-in fade-in duration-300">
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
                          <FormField control={form.control} name="academicYear" render={({ field }) => (<FormItem><FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Fiscal Session*</FormLabel><Select onValueChange={field.onChange} value={field.value}><FormControl><SelectTrigger className="h-12 rounded-2xl bg-muted/50 border-none font-bold shadow-inner"><SelectValue /></SelectTrigger></FormControl><SelectContent className="rounded-2xl shadow-2xl max-h-72">{Array.from({ length: 14 }, (_, idx) => { const start = 2026 - idx; const fy = `${start}-${start + 1}`; return (<SelectItem key={fy} value={fy} className="font-bold">{fy}</SelectItem>); })}</SelectContent></Select><FormMessage /></FormItem>)} />
                          <FormField control={form.control} name="classId" render={({ field }) => (<FormItem><FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Grade Level*</FormLabel><Select onValueChange={field.onChange} value={field.value}><FormControl><SelectTrigger className="h-12 rounded-2xl bg-muted/50 border-none font-bold shadow-inner"><SelectValue placeholder="Select Grade" /></SelectTrigger></FormControl><SelectContent className="rounded-2xl">{classFees.map(cf => <SelectItem key={cf.id} value={cf.id} className="font-bold">{cf.name}</SelectItem>)}</SelectContent></Select><FormMessage /></FormItem>)} />
                          <FormField control={form.control} name="admissionNo" render={({ field }) => (<FormItem><FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Registry Code*</FormLabel><FormControl><Input {...field} className="h-12 rounded-2xl bg-orange-50 border-none font-black text-orange-600 shadow-inner" /></FormControl><FormMessage /></FormItem>)} />
                          <FormField control={form.control} name="studentType" render={({ field }) => (<FormItem><FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Audit Category*</FormLabel><FormControl><RadioGroup onValueChange={field.onChange} value={field.value} className="flex gap-6 pt-3"><div className="flex items-center space-x-2"><RadioGroupItem value="New" id="new-adm-edit" /><Label htmlFor="new-adm-edit" className="font-bold text-sm uppercase">New</Label></div><div className="flex items-center space-x-2"><RadioGroupItem value="Old" id="old-adm-edit" /><Label htmlFor="old-adm-edit" className="font-bold text-sm uppercase">Re-Adm</Label></div></RadioGroup></FormControl><FormMessage /></FormItem>)} />
                      </div>
                    </TabsContent>
<TabsContent value="udise" className="m-0 space-y-6 animate-in fade-in duration-300">
                      <div className="rounded-2xl border border-sky-200 bg-sky-50 p-4 text-sm text-sky-950">
                        <strong>UDISE+ Student Information</strong>
                        <p className="mt-1">Enter details from verified school records and the applicable UDISE+ data capture format. Conditional fields apply only when relevant. Do not guess values. Aadhaar-related details must be handled only by authorised staff.</p>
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
                    </TabsContent>
                                        <TabsContent value="transport" className="m-0 space-y-6 animate-in fade-in duration-300">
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

                        {/* Individual Student Transport Concession Controls */}
                        <div className="p-6 rounded-3xl bg-emerald-500/5 border border-emerald-500/20 space-y-4">
                          <div className="space-y-1">
                            <h4 className="text-xs font-black uppercase tracking-wider text-emerald-800">
                              Individual Student Transport Discount / Concession
                            </h4>
                            <p className="text-[11px] text-muted-foreground">
                              Apply a specific bus fee concession for this student (e.g. staff child discount, sibling concession).
                            </p>
                          </div>
                          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                            <FormField control={form.control} name="transportDiscountType" render={({ field }) => (
                              <FormItem>
                                <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Concession Type</FormLabel>
                                <Select onValueChange={field.onChange} value={field.value || 'None'}>
                                  <FormControl>
                                    <SelectTrigger className="h-12 rounded-2xl bg-white border border-emerald-200 font-bold shadow-inner">
                                      <SelectValue />
                                    </SelectTrigger>
                                  </FormControl>
                                  <SelectContent className="rounded-2xl">
                                    <SelectItem value="None">None (Standard Fare)</SelectItem>
                                    <SelectItem value="Percentage">Percentage Discount (%)</SelectItem>
                                    <SelectItem value="Fixed">Fixed Amount (₹ / month)</SelectItem>
                                  </SelectContent>
                                </Select>
                              </FormItem>
                            )} />

                            <FormField control={form.control} name="transportDiscountValue" render={({ field }) => (
                              <FormItem>
                                <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Discount Value</FormLabel>
                                <FormControl>
                                  <Input 
                                    type="number" 
                                    {...field} 
                                    onChange={e => field.onChange(Number(e.target.value))} 
                                    placeholder="e.g. 50 or 500" 
                                    className="h-12 rounded-2xl bg-white border border-emerald-200 font-black text-emerald-700 shadow-inner" 
                                  />
                                </FormControl>
                              </FormItem>
                            )} />

                            <FormField control={form.control} name="transportDiscountReason" render={({ field }) => (
                              <FormItem>
                                <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Concession Reason</FormLabel>
                                <FormControl>
                                  <Input 
                                    {...field} 
                                    placeholder="Staff Child, Sibling, etc." 
                                    className="h-12 rounded-2xl bg-white border border-emerald-200 font-bold shadow-inner" 
                                  />
                                </FormControl>
                              </FormItem>
                            )} />
                          </div>
                        </div>
                    </TabsContent>
                    <TabsContent value="medical" className="m-0 space-y-8 animate-in fade-in duration-300">
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                            <FormField control={form.control} name="bloodGroup" render={({ field }) => (<FormItem><FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Blood Group</FormLabel><FormControl><Input {...field} className="h-12 rounded-2xl bg-muted/50 border-none font-bold shadow-inner" /></FormControl></FormItem>)} />
                            <FormField control={form.control} name="allergies" render={({ field }) => (<FormItem className="md:col-span-2"><FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Allergies / Restrictions</FormLabel><FormControl><Input {...field} className="h-12 rounded-2xl bg-muted/50 font-bold shadow-inner" /></FormControl></FormItem>)} />
                            <FormField control={form.control} name="medicalHistory" render={({ field }) => (<FormItem className="md:col-span-3"><FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Significant Medical History</FormLabel><FormControl><Input {...field} className="h-12 rounded-2xl bg-muted/50 border-none font-bold shadow-inner" /></FormControl></FormItem>)} />
                        </div>
                    </TabsContent>
                    <TabsContent value="docs" className="m-0 space-y-8 animate-in fade-in duration-300">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                          <FormField control={form.control} name="aadharNumber" render={({ field }) => (<FormItem><FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">National ID (Aadhar)*</FormLabel><FormControl><Input {...field} placeholder="12-digit number" className="h-12 rounded-2xl bg-muted/50 border-none font-black tracking-[0.3em] shadow-inner" /></FormControl></FormItem>)} />
                          <FormField control={form.control} name="passportNo" render={({ field }) => (<FormItem><FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Passport No.</FormLabel><FormControl><Input {...field} className="h-12 rounded-2xl bg-muted/50 border-none font-black tracking-widest shadow-inner" /></FormControl></FormItem>)} />
                      </div>
                    </TabsContent>
                    <TabsContent value="account" className="m-0 space-y-8 animate-in fade-in duration-300">
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                          <FormField control={form.control} name="bankName" render={({ field }) => (<FormItem><FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Financial Institution</FormLabel><FormControl><Input {...field} className="h-12 rounded-2xl bg-muted/50 border-none font-bold shadow-inner" /></FormControl></FormItem>)} />
                          <FormField control={form.control} name="accountNumber" render={({ field }) => (<FormItem><FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Account Identifier</FormLabel><FormControl><Input {...field} className="h-12 rounded-2xl bg-muted/50 border-none font-black shadow-inner" /></FormControl></FormItem>)} />
                          <FormField control={form.control} name="ifscCode" render={({ field }) => (<FormItem><FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">IFSC Route</FormLabel><FormControl><Input {...field} className="h-12 rounded-2xl bg-muted/50 border-none font-black uppercase shadow-inner" /></FormControl></FormItem>)} />
                      </div>
                    </TabsContent>
                  </div>
                </ScrollArea>
              </div>
            </Tabs>

            <DialogFooter className="p-10 bg-background border-t shrink-0 gap-4">
              <Button type="button" variant="ghost" className="rounded-2xl font-bold px-10 h-14 border" onClick={() => setOpen(false)}>Discard Changes</Button>
              <Button type="submit" className="rounded-2xl font-black px-16 h-14 shadow-2xl bg-orange-500 text-white hover:bg-orange-600 transition-all active:scale-95 text-base uppercase tracking-widest" disabled={isSubmitting}>
                {isSubmitting ? <Loader2 className="mr-2 h-6 w-6 animate-spin" /> : <Save className="mr-2 h-6 w-6" />}
                Commit Updates
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
