'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { useToast } from '@/hooks/use-toast';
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import { 
  UserCog, 
  Save, 
  BookOpen, 
  Users, 
  BusFront, 
  TicketPercent, 
  Landmark, 
  ShieldCheck,
  Loader2,
  CalendarDays,
} from 'lucide-react';
import type { Student } from '@/lib/types';
import { getAdmissionMonthBillingWindow, isCountableReceipt } from '@/lib/fee-calculation';
import { useFirestore } from '@/firebase';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';

const FEE_MONTHS = ['April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December', 'January', 'February', 'March'];

interface OverrideStudentDetailsDialogProps {
  student: Student;
  onSaved?: (updatedStudent: Student) => void;
  trigger?: React.ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

export function OverrideStudentDetailsDialog({
  student,
  onSaved,
  trigger,
  open: controlledOpen,
  onOpenChange: controlledOnOpenChange,
}: OverrideStudentDetailsDialogProps) {
  const db = useFirestore();
  const { updateStudent, classFees, transportRoutes, feeStructures, feeDiscounts, studentReceipts } = useData();
  const { toast } = useToast();

  const [internalOpen, setInternalOpen] = React.useState(false);
  const isControlled = controlledOpen !== undefined;
  const open = isControlled ? controlledOpen : internalOpen;
  const setOpen = isControlled ? (controlledOnOpenChange || (() => {})) : setInternalOpen;

  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [activeTab, setActiveTab] = React.useState('academic');

  // Form State initialized from student
  const [formData, setFormData] = React.useState({
    name: student.name || '',
    admissionNo: student.admissionNo || '',
    rollNo: student.rollNo || student.rollNumber || '',
    academicYear: student.academicYear || '2025-2026',
    classId: student.classId || '',
    section: student.section || 'A',
    studentType: (student.studentType || 'New') as 'New' | 'Old',
    admissionCategory: student.admissionCategory || 'General',
    gender: (student.gender || 'Male') as 'Male' | 'Female' | 'Other',
    dateOfBirth: student.dateOfBirth ? student.dateOfBirth.split('T')[0] : '',

    // Guardians & Contact
    fatherName: student.fatherName || '',
    fatherPhone: student.fatherPhone || student.phoneNumber || '',
    motherName: student.motherName || '',
    phoneNumber: student.phoneNumber || '',
    address: student.address || '',
    city: student.city || '',
    state: student.state || 'Punjab',
    pincode: student.pincode || '',
    aadharNumber: student.aadharNumber || '',

    // Transport & Fleet
    transportEnrolled: Boolean(student.transportEnrolled || (student.transportFare && student.transportFare > 0) || student.transportRouteId),
    transportRouteId: student.transportRouteId || '',
    transportRouteNumber: student.transportRouteNumber || '',
    transportTripType: (student.transportTripType || 'Both Sides') as 'One Side' | 'Both Sides',
    transportFare: Number(student.transportFare) || 0,
    monthlyFeeOverrides: student.monthlyFeeOverrides || {},
    monthlyTransportFareOverrides: student.monthlyTransportFareOverrides || {},
    monthlyFeeOverrideReasons: student.monthlyFeeOverrideReasons || {},
    monthlyTransportFareOverrideReasons: student.monthlyTransportFareOverrideReasons || {},
    feeStructureStartMonth: student.feeStructureStartMonth || '',
    transportPickupPoint: student.transportPickupPoint || (student as any).pickUpPoint || '',
    transportVehicleNo: student.transportVehicleNo || (student as any).vehicleNo || '',
    transportDriverContact: student.transportDriverContact || (student as any).driverContact || '',

    // Individual Transport Concession / Discount
    transportDiscountType: (student.transportDiscountType || 'None') as 'None' | 'Percentage' | 'Fixed',
    transportDiscountValue: Number(student.transportDiscountValue) || 0,
    transportDiscountReason: student.transportDiscountReason || '',

    // General Fee Structure & Concession
    feeStructureId: student.feeStructureId || '',
    discountId: student.discountId || '',
  });

  // Re-sync when student prop changes
  React.useEffect(() => {
    if (student) {
      setFormData({
        name: student.name || '',
        admissionNo: student.admissionNo || '',
        rollNo: student.rollNo || student.rollNumber || '',
        academicYear: student.academicYear || '2025-2026',
        classId: student.classId || '',
        section: student.section || 'A',
        studentType: (student.studentType || 'New') as 'New' | 'Old',
        admissionCategory: student.admissionCategory || 'General',
        gender: (student.gender || 'Male') as 'Male' | 'Female' | 'Other',
        dateOfBirth: student.dateOfBirth ? student.dateOfBirth.split('T')[0] : '',

        fatherName: student.fatherName || '',
        fatherPhone: student.fatherPhone || student.phoneNumber || '',
        motherName: student.motherName || '',
        phoneNumber: student.phoneNumber || '',
        address: student.address || '',
        city: student.city || '',
        state: student.state || 'Punjab',
        pincode: student.pincode || '',
        aadharNumber: student.aadharNumber || '',

        transportEnrolled: Boolean(student.transportEnrolled || (student.transportFare && student.transportFare > 0) || student.transportRouteId),
        transportRouteId: student.transportRouteId || '',
        transportRouteNumber: student.transportRouteNumber || '',
        transportTripType: (student.transportTripType || 'Both Sides') as 'One Side' | 'Both Sides',
        transportFare: Number(student.transportFare) || 0,
        monthlyFeeOverrides: student.monthlyFeeOverrides || {},
        monthlyTransportFareOverrides: student.monthlyTransportFareOverrides || {},
        monthlyFeeOverrideReasons: student.monthlyFeeOverrideReasons || {},
        monthlyTransportFareOverrideReasons: student.monthlyTransportFareOverrideReasons || {},
        feeStructureStartMonth: student.feeStructureStartMonth || '',
        transportPickupPoint: student.transportPickupPoint || (student as any).pickUpPoint || '',
        transportVehicleNo: student.transportVehicleNo || (student as any).vehicleNo || '',
        transportDriverContact: student.transportDriverContact || (student as any).driverContact || '',

        transportDiscountType: (student.transportDiscountType || 'None') as 'None' | 'Percentage' | 'Fixed',
        transportDiscountValue: Number(student.transportDiscountValue) || 0,
        transportDiscountReason: student.transportDiscountReason || '',

        feeStructureId: student.feeStructureId || '',
        discountId: student.discountId || '',
      });
    }
  }, [student]);

  const effectiveFeeStructure = React.useMemo(() => {
    if (formData.feeStructureId) return feeStructures?.find(item => item.id === formData.feeStructureId) || null;
    return feeStructures?.find(item => item.classId === formData.classId && (item.section === formData.section || item.section === 'All' || !item.section))
      || feeStructures?.find(item => item.classId === formData.classId)
      || null;
  }, [feeStructures, formData.feeStructureId, formData.classId, formData.section]);

  const admissionFeeStatus = React.useMemo(() => {
    const admissionHead = effectiveFeeStructure?.heads?.find(head => /admission fee/i.test(head.name));
    const expected = admissionHead
      ? Object.values(admissionHead.monthlyAmounts || {}).reduce((sum, amount) => sum + Math.max(0, Number(amount) || 0), 0)
      : 0;
    const paid = (studentReceipts || [])
      .filter(receipt => receipt.studentId === student.id && isCountableReceipt(receipt) && receipt.onlinePaymentStatus !== 'pending_verification' && String(receipt.status || '').toLowerCase() !== 'pending')
      .flatMap(receipt => receipt.items || [])
      .filter(item => admissionHead && (item.headId === admissionHead.id || item.headName.trim().toLowerCase() === admissionHead.name.trim().toLowerCase()))
      .reduce((sum, item) => sum + Math.max(0, Number(item.paidAmount) || 0), 0);
    return { required: expected > 0, expected, paid, complete: expected <= 0 || paid >= expected };
  }, [effectiveFeeStructure, studentReceipts, student.id]);

  // Compute live net transport fare
  const computedNetTransportFare = React.useMemo(() => {
    if (!formData.transportEnrolled) return 0;
    const baseFare = Number(formData.transportFare) || 0;
    if (formData.transportDiscountType === 'Percentage') {
      const discount = Math.round(baseFare * (Math.min(100, Math.max(0, formData.transportDiscountValue)) / 100));
      return Math.max(0, baseFare - discount);
    }
    if (formData.transportDiscountType === 'Fixed') {
      return Math.max(0, baseFare - Math.min(baseFare, formData.transportDiscountValue));
    }
    return baseFare;
  }, [formData.transportEnrolled, formData.transportFare, formData.transportDiscountType, formData.transportDiscountValue]);

  const transportConcessionSavings = React.useMemo(() => {
    if (!formData.transportEnrolled) return 0;
    return Math.max(0, (Number(formData.transportFare) || 0) - computedNetTransportFare);
  }, [formData.transportEnrolled, formData.transportFare, computedNetTransportFare]);

  const handleRouteChange = (routeId: string) => {
    if (!routeId || routeId === 'none') {
      setFormData(prev => ({
        ...prev,
        transportRouteId: '',
        transportRouteNumber: '',
        transportFare: 0,
        transportVehicleNo: '',
        transportDriverContact: '',
        transportPickupPoint: '',
      }));
      return;
    }

    const matched = transportRoutes?.find(r => r.id === routeId || r.routeName === routeId);
    if (matched) {
      const fare = formData.transportTripType === 'One Side' ? matched.fareOneSide : matched.fareTwoSide;
      setFormData(prev => ({
        ...prev,
        transportRouteId: matched.id,
        transportRouteNumber: matched.routeNumber || '',
        transportFare: fare || 0,
        transportVehicleNo: matched.vehicleRegistration || prev.transportVehicleNo,
        transportDriverContact: matched.driverPhone || prev.transportDriverContact,
        transportPickupPoint: (matched.stops && matched.stops.length > 0) ? (prev.transportPickupPoint || matched.stops[0]) : prev.transportPickupPoint,
      }));
    }
  };

  const handleTripTypeChange = (type: 'One Side' | 'Both Sides') => {
    setFormData(prev => {
      let fare = prev.transportFare;
      if (prev.transportRouteId && transportRoutes) {
        const matched = transportRoutes.find(r => r.id === prev.transportRouteId);
        if (matched) {
          fare = type === 'One Side' ? matched.fareOneSide : matched.fareTwoSide;
        }
      }
      return {
        ...prev,
        transportTripType: type,
        transportFare: fare,
      };
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim()) {
      toast({ variant: 'destructive', title: 'Name Required', description: 'Student name cannot be empty.' });
      return;
    }
    if (!formData.admissionNo.trim()) {
      toast({ variant: 'destructive', title: 'Admission No Required', description: 'Student admission number is required.' });
      return;
    }
    for (const [month, amount] of Object.entries(formData.monthlyFeeOverrides)) {
      if (amount !== undefined && !String(formData.monthlyFeeOverrideReasons[month] || '').trim()) {
        toast({ variant: 'destructive', title: 'Explain the fee override', description: `Add a reason for the ${month} monthly fee amount.` });
        setActiveTab('monthly');
        return;
      }
    }
    for (const [month, amount] of Object.entries(formData.monthlyTransportFareOverrides)) {
      if (amount !== undefined && !String(formData.monthlyTransportFareOverrideReasons[month] || '').trim()) {
        toast({ variant: 'destructive', title: 'Explain the transport override', description: `Add a reason for the ${month} transport amount.` });
        setActiveTab('monthly');
        return;
      }
    }
    if (formData.feeStructureStartMonth && admissionFeeStatus.required && !admissionFeeStatus.complete) {
      toast({ variant: 'destructive', title: 'Admission fee is still due', description: `The class admission fee is ₹${admissionFeeStatus.expected}; ₹${admissionFeeStatus.paid} has been received. Record the full admission fee before setting the monthly fee start month.` });
      setActiveTab('monthly');
      return;
    }

    setIsSubmitting(true);
    try {
      const selectedClass = classFees?.find(c => c.id === formData.classId);
      const selectedRoute = transportRoutes?.find(r => r.id === formData.transportRouteId);
      const selectedDiscount = feeDiscounts?.find(d => d.id === formData.discountId);
      const selectedStructure = feeStructures?.find(s => s.id === formData.feeStructureId);

      const updatedPayload: Partial<Student> = {
        name: formData.name.trim(),
        admissionNo: formData.admissionNo.trim(),
        rollNo: formData.rollNo.trim(),
        rollNumber: formData.rollNo.trim(),
        academicYear: formData.academicYear.trim(),
        classId: formData.classId,
        className: selectedClass?.name || student.className,
        currentClass: selectedClass?.name || student.currentClass,
        section: formData.section.trim(),
        studentType: formData.studentType,
        admissionCategory: formData.admissionCategory.trim(),
        gender: formData.gender,
        dateOfBirth: formData.dateOfBirth,

        fatherName: formData.fatherName.trim(),
        fatherPhone: formData.fatherPhone.trim(),
        motherName: formData.motherName.trim(),
        phoneNumber: formData.phoneNumber.trim() || formData.fatherPhone.trim(),
        address: formData.address.trim(),
        city: formData.city.trim(),
        state: formData.state.trim(),
        pincode: formData.pincode.trim(),
        aadharNumber: formData.aadharNumber.trim(),

        // Transport & Logistics
        transportEnrolled: formData.transportEnrolled,
        transportRouteId: formData.transportEnrolled ? (selectedRoute?.id || formData.transportRouteId || undefined) : undefined,
        transportRouteName: formData.transportEnrolled ? (selectedRoute?.routeName || undefined) : undefined,
        transportRouteNumber: formData.transportEnrolled ? (selectedRoute?.routeNumber || formData.transportRouteNumber || undefined) : undefined,
        transportTripType: formData.transportEnrolled ? formData.transportTripType : undefined,
        transportFare: formData.transportEnrolled ? Number(formData.transportFare) : 0,
        monthlyFeeOverrides: formData.monthlyFeeOverrides,
        monthlyTransportFareOverrides: formData.monthlyTransportFareOverrides,
        monthlyFeeOverrideReasons: formData.monthlyFeeOverrideReasons,
        monthlyTransportFareOverrideReasons: formData.monthlyTransportFareOverrideReasons,
        feeStructureStartMonth: formData.feeStructureStartMonth || undefined,
        transportPickupPoint: formData.transportEnrolled ? formData.transportPickupPoint.trim() : undefined,
        transportStop: formData.transportEnrolled ? formData.transportPickupPoint.trim() : undefined,
        transportVehicleNo: formData.transportEnrolled ? formData.transportVehicleNo.trim() : undefined,
        transportDriverContact: formData.transportEnrolled ? formData.transportDriverContact.trim() : undefined,

        // Individual Transport Discount / Concession
        transportDiscountType: formData.transportEnrolled ? formData.transportDiscountType : 'None',
        transportDiscountValue: formData.transportEnrolled ? Number(formData.transportDiscountValue) || 0 : 0,
        transportDiscountReason: formData.transportEnrolled ? formData.transportDiscountReason.trim() : undefined,

        // Fee Structure & Concessions
        feeStructureId: formData.feeStructureId || undefined,
        feeStructureName: selectedStructure?.name || undefined,
        discountId: formData.discountId && formData.discountId !== 'none' ? formData.discountId : undefined,
        discountName: selectedDiscount?.name || undefined,
        discountType: selectedDiscount?.discountType || undefined,
        discountValue: selectedDiscount?.value || undefined,
      };

      await updateStudent(student.id, updatedPayload);

      // Persist fee and transport override to fee_audit_logs for audit report trail
      if (db) {
        try {
          await addDoc(collection(db, 'fee_audit_logs'), {
            studentId: student.id,
            admissionNo: student.admissionNo || '',
            studentName: student.name || '',
            branchId: student.branchId || 'main',
            action: 'FEE_AND_TRANSPORT_OVERRIDE',
            timestamp: serverTimestamp(),
            isoTimestamp: new Date().toISOString(),
            previousDetails: {
              feeStructureId: student.feeStructureId || null,
              feeStructureName: student.feeStructureName || null,
              discountId: student.discountId || null,
              discountName: student.discountName || null,
              transportEnrolled: Boolean(student.transportEnrolled),
              transportRouteName: student.transportRouteName || null,
              transportMonthlyFare: (student as any).transportMonthlyFare || (student as any).transportFee || 0,
              transportTripType: student.transportTripType || null,
              transportRouteNumber: student.transportRouteNumber || null,
              transportPickupPoint: student.transportPickupPoint || null,
              monthlyFeeOverrides: student.monthlyFeeOverrides || {},
              monthlyTransportFareOverrides: student.monthlyTransportFareOverrides || {},
              monthlyFeeOverrideReasons: student.monthlyFeeOverrideReasons || {},
              monthlyTransportFareOverrideReasons: student.monthlyTransportFareOverrideReasons || {},
              feeStructureStartMonth: student.feeStructureStartMonth || null,
            },
            newDetails: {
              feeStructureId: updatedPayload.feeStructureId || null,
              feeStructureName: updatedPayload.feeStructureName || null,
              discountId: updatedPayload.discountId || null,
              discountName: updatedPayload.discountName || null,
              transportEnrolled: Boolean(updatedPayload.transportEnrolled),
              transportRouteName: updatedPayload.transportRouteName || null,
              transportMonthlyFare: (updatedPayload as any).transportMonthlyFare || 0,
              transportTripType: updatedPayload.transportTripType || null,
              transportRouteNumber: updatedPayload.transportRouteNumber || null,
              transportPickupPoint: updatedPayload.transportPickupPoint || null,
              monthlyFeeOverrides: updatedPayload.monthlyFeeOverrides || {},
              monthlyTransportFareOverrides: updatedPayload.monthlyTransportFareOverrides || {},
              monthlyFeeOverrideReasons: updatedPayload.monthlyFeeOverrideReasons || {},
              monthlyTransportFareOverrideReasons: updatedPayload.monthlyTransportFareOverrideReasons || {},
              feeStructureStartMonth: updatedPayload.feeStructureStartMonth || null,
            },
            summary: `Overrode fee structure (${updatedPayload.feeStructureName || 'Standard'}) & transport (${updatedPayload.transportEnrolled ? (updatedPayload.transportRouteName || 'Bus') + ' - ₹' + ((updatedPayload as any).transportMonthlyFare || 0) : 'Self Commute'}) for ${student.name} (${student.admissionNo}).`
          });
        } catch (auditErr) {
          console.warn('Failed to write fee audit log to firestore:', auditErr);
        }
      }

      const mergedStudent: Student = {
        ...student,
        ...updatedPayload,
      };

      toast({
        title: 'Student Details Overridden 🟢',
        description: `Successfully updated record & transport parameters for ${mergedStudent.name} (${mergedStudent.admissionNo}).`,
      });

      if (onSaved) {
        onSaved(mergedStudent);
      }

      setOpen(false);
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Override Failed',
        description: err?.message || 'Could not save student overrides to database.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {trigger ? (
        <DialogTrigger asChild>{trigger}</DialogTrigger>
      ) : (
        <DialogTrigger asChild>
          <Button 
            variant="outline" 
            size="sm" 
            className="h-8 rounded-xl font-bold bg-white text-slate-800 border-slate-300 hover:bg-slate-100 shadow-sm gap-1.5"
          >
            <UserCog className="h-3.5 w-3.5 text-orange-600" />
            <span>Override Student</span>
          </Button>
        </DialogTrigger>
      )}

      <DialogContent className="sm:max-w-[1050px] max-h-[92vh] flex flex-col overflow-hidden rounded-3xl border border-slate-200/80 shadow-2xl p-0 bg-white text-slate-900">
        {/* SGPC Institutional Header */}
        <DialogHeader className="p-6 bg-gradient-to-r from-slate-950 via-orange-950 to-slate-900 text-white shrink-0 relative overflow-hidden">
          <div className="absolute top-0 right-0 w-80 h-80 bg-orange-500/15 rounded-full blur-2xl pointer-events-none" />
          <div className="flex items-center justify-between relative z-10">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-orange-400 font-black uppercase tracking-[0.2em] text-[10px]">
                <ShieldCheck className="h-3.5 w-3.5" />
                SGPC Institutional Record Control
              </div>
              <DialogTitle className="text-2xl font-black tracking-tight text-white flex items-center gap-2">
                Override Student Details & Transport Concession
              </DialogTitle>
              <DialogDescription className="text-slate-300 text-xs font-medium">
                Live override demographic, academic, logistics, and individual transport concession parameters for <b>{student.name}</b> ({student.admissionNo}).
              </DialogDescription>
            </div>
            <Badge className="bg-orange-500/20 text-orange-200 border-orange-400/30 font-mono text-xs px-3 py-1">
              ID: {student.admissionNo}
            </Badge>
          </div>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 overflow-hidden">
          <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 flex flex-col overflow-hidden">
            <div className="px-6 bg-slate-50 border-b border-slate-200 shrink-0">
              <TabsList className="bg-transparent h-auto p-0 gap-1 overflow-x-auto justify-start border-none">
                <TabsTrigger
                  value="academic"
                  className="rounded-t-xl rounded-b-none border-b-2 border-transparent data-[state=active]:border-orange-600 data-[state=active]:bg-white data-[state=active]:text-orange-950 font-black text-xs uppercase tracking-wider px-5 py-3 text-slate-600"
                >
                  <BookOpen className="mr-2 h-3.5 w-3.5 text-orange-600" />
                  Academic & Identity
                </TabsTrigger>
                <TabsTrigger
                  value="guardians"
                  className="rounded-t-xl rounded-b-none border-b-2 border-transparent data-[state=active]:border-sky-600 data-[state=active]:bg-white data-[state=active]:text-sky-950 font-black text-xs uppercase tracking-wider px-5 py-3 text-slate-600"
                >
                  <Users className="mr-2 h-3.5 w-3.5 text-indigo-600" />
                  Guardians & Contact
                </TabsTrigger>
                <TabsTrigger
                  value="transport"
                  className="rounded-t-xl rounded-b-none border-b-2 border-transparent data-[state=active]:border-amber-600 data-[state=active]:bg-white data-[state=active]:text-amber-950 font-black text-xs uppercase tracking-wider px-5 py-3 text-slate-600"
                >
                  <BusFront className="mr-2 h-3.5 w-3.5 text-amber-600" />
                  Transport & Route
                  {formData.transportEnrolled && (
                    <Badge variant="outline" className="ml-2 bg-amber-50 text-amber-700 border-amber-300 text-[10px] py-0 px-1.5 font-bold">
                      Fleet Enrolled
                    </Badge>
                  )}
                </TabsTrigger>
                <TabsTrigger
                  value="concession"
                  className="rounded-t-xl rounded-b-none border-b-2 border-transparent data-[state=active]:border-emerald-600 data-[state=active]:bg-white data-[state=active]:text-emerald-950 font-black text-xs uppercase tracking-wider px-5 py-3 text-slate-600"
                >
                  <TicketPercent className="mr-2 h-3.5 w-3.5 text-emerald-600" />
                  Transport & Fee Concessions
                  {formData.transportDiscountType !== 'None' && (
                    <Badge variant="outline" className="ml-2 bg-emerald-50 text-emerald-700 border-emerald-300 text-[10px] py-0 px-1.5 font-bold">
                      Bus Discount
                    </Badge>
                  )}
                </TabsTrigger>
                <TabsTrigger value="monthly" className="rounded-t-xl rounded-b-none border-b-2 border-transparent data-[state=active]:border-orange-600 data-[state=active]:bg-white data-[state=active]:text-orange-950 font-black text-xs uppercase tracking-wider px-5 py-3 text-slate-600">
                  <CalendarDays className="mr-2 h-3.5 w-3.5 text-orange-600" /> Month-by-Month Fees
                </TabsTrigger>
              </TabsList>
            </div>

            <div className="flex-1 overflow-hidden relative bg-white">
              <ScrollArea className="h-[480px]">
                <div className="p-6 space-y-6">

                  {/* TAB 1: ACADEMIC & IDENTITY */}
                  <TabsContent value="academic" className="m-0 space-y-5 animate-in fade-in duration-200">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div className="space-y-1.5 md:col-span-2">
                        <Label className="text-[11px] font-black uppercase tracking-wider text-slate-600">Full Legal Name *</Label>
                        <Input
                          value={formData.name}
                          onChange={e => setFormData(p => ({ ...p, name: e.target.value }))}
                          className="h-10 bg-slate-50 border-slate-200 font-bold text-slate-900 rounded-xl"
                          placeholder="Student Name"
                          required
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-[11px] font-black uppercase tracking-wider text-slate-600">Admission No *</Label>
                        <Input
                          value={formData.admissionNo}
                          onChange={e => setFormData(p => ({ ...p, admissionNo: e.target.value }))}
                          className="h-10 bg-slate-50 border-slate-200 font-mono font-black text-sky-700 rounded-xl"
                          placeholder="BAR/..."
                          required
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-[11px] font-black uppercase tracking-wider text-slate-600">Roll Number</Label>
                        <Input
                          value={formData.rollNo}
                          onChange={e => setFormData(p => ({ ...p, rollNo: e.target.value }))}
                          className="h-10 bg-slate-50 border-slate-200 font-bold text-slate-900 rounded-xl"
                          placeholder="Roll No"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-[11px] font-black uppercase tracking-wider text-slate-600">Class Level</Label>
                        <Select 
                          value={formData.classId} 
                          onValueChange={val => setFormData(p => ({ ...p, classId: val }))}
                        >
                          <SelectTrigger className="h-10 bg-slate-50 border-slate-200 font-bold text-slate-900 rounded-xl">
                            <SelectValue placeholder="Select Class" />
                          </SelectTrigger>
                          <SelectContent className="rounded-xl">
                            {classFees?.map(c => (
                              <SelectItem key={c.id} value={c.id} className="font-bold">
                                {c.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-[11px] font-black uppercase tracking-wider text-slate-600">Section</Label>
                        <Input
                          value={formData.section}
                          onChange={e => setFormData(p => ({ ...p, section: e.target.value }))}
                          className="h-10 bg-slate-50 border-slate-200 font-bold text-slate-900 rounded-xl"
                          placeholder="e.g. A, B, Lotus"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-[11px] font-black uppercase tracking-wider text-slate-600">Student Type</Label>
                        <Select 
                          value={formData.studentType} 
                          onValueChange={(val: any) => setFormData(p => ({ ...p, studentType: val }))}
                        >
                          <SelectTrigger className="h-10 bg-slate-50 border-slate-200 font-bold text-slate-900 rounded-xl">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent className="rounded-xl">
                            <SelectItem value="New" className="font-bold text-emerald-700">New Admission</SelectItem>
                            <SelectItem value="Old" className="font-bold text-sky-700">Old / Continuing Student</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-[11px] font-black uppercase tracking-wider text-slate-600">Admission Category</Label>
                        <Input
                          value={formData.admissionCategory}
                          onChange={e => setFormData(p => ({ ...p, admissionCategory: e.target.value }))}
                          className="h-10 bg-slate-50 border-slate-200 font-bold text-slate-900 rounded-xl"
                          placeholder="General, Staff Ward, Sibling, etc."
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-[11px] font-black uppercase tracking-wider text-slate-600">Academic Year</Label>
                        <Input
                          value={formData.academicYear}
                          onChange={e => setFormData(p => ({ ...p, academicYear: e.target.value }))}
                          className="h-10 bg-slate-50 border-slate-200 font-bold text-slate-900 rounded-xl"
                          placeholder="2025-2026"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-[11px] font-black uppercase tracking-wider text-slate-600">Date of Birth</Label>
                        <Input
                          type="date"
                          value={formData.dateOfBirth}
                          onChange={e => setFormData(p => ({ ...p, dateOfBirth: e.target.value }))}
                          className="h-10 bg-slate-50 border-slate-200 font-bold text-slate-900 rounded-xl"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-[11px] font-black uppercase tracking-wider text-slate-600">Gender</Label>
                        <Select 
                          value={formData.gender} 
                          onValueChange={(val: any) => setFormData(p => ({ ...p, gender: val }))}
                        >
                          <SelectTrigger className="h-10 bg-slate-50 border-slate-200 font-bold text-slate-900 rounded-xl">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent className="rounded-xl">
                            <SelectItem value="Male">Male</SelectItem>
                            <SelectItem value="Female">Female</SelectItem>
                            <SelectItem value="Other">Other</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                  </TabsContent>

                  {/* TAB 2: GUARDIANS & CONTACT */}
                  <TabsContent value="guardians" className="m-0 space-y-5 animate-in fade-in duration-200">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <Label className="text-[11px] font-black uppercase tracking-wider text-slate-600">Father's Name</Label>
                        <Input
                          value={formData.fatherName}
                          onChange={e => setFormData(p => ({ ...p, fatherName: e.target.value }))}
                          className="h-10 bg-slate-50 border-slate-200 font-bold text-slate-900 rounded-xl"
                          placeholder="Father's full name"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-[11px] font-black uppercase tracking-wider text-slate-600">Father / Emergency Phone</Label>
                        <Input
                          value={formData.fatherPhone}
                          onChange={e => setFormData(p => ({ ...p, fatherPhone: e.target.value }))}
                          className="h-10 bg-slate-50 border-slate-200 font-bold text-slate-900 rounded-xl"
                          placeholder="10-digit mobile number"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-[11px] font-black uppercase tracking-wider text-slate-600">Mother's Name</Label>
                        <Input
                          value={formData.motherName}
                          onChange={e => setFormData(p => ({ ...p, motherName: e.target.value }))}
                          className="h-10 bg-slate-50 border-slate-200 font-bold text-slate-900 rounded-xl"
                          placeholder="Mother's full name"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-[11px] font-black uppercase tracking-wider text-slate-600">Primary Contact Mobile</Label>
                        <Input
                          value={formData.phoneNumber}
                          onChange={e => setFormData(p => ({ ...p, phoneNumber: e.target.value }))}
                          className="h-10 bg-slate-50 border-slate-200 font-bold text-slate-900 rounded-xl"
                          placeholder="Student / Parent Phone"
                        />
                      </div>

                      <div className="space-y-1.5 md:col-span-2">
                        <Label className="text-[11px] font-black uppercase tracking-wider text-slate-600">Residential Address</Label>
                        <Input
                          value={formData.address}
                          onChange={e => setFormData(p => ({ ...p, address: e.target.value }))}
                          className="h-10 bg-slate-50 border-slate-200 font-bold text-slate-900 rounded-xl"
                          placeholder="House/Street address"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-[11px] font-black uppercase tracking-wider text-slate-600">City / Village</Label>
                        <Input
                          value={formData.city}
                          onChange={e => setFormData(p => ({ ...p, city: e.target.value }))}
                          className="h-10 bg-slate-50 border-slate-200 font-bold text-slate-900 rounded-xl"
                          placeholder="e.g. Nabha"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-[11px] font-black uppercase tracking-wider text-slate-600">Pincode</Label>
                        <Input
                          value={formData.pincode}
                          onChange={e => setFormData(p => ({ ...p, pincode: e.target.value }))}
                          className="h-10 bg-slate-50 border-slate-200 font-bold text-slate-900 rounded-xl"
                          placeholder="6-digit pincode"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-[11px] font-black uppercase tracking-wider text-slate-600">Aadhar Number</Label>
                        <Input
                          value={formData.aadharNumber}
                          onChange={e => setFormData(p => ({ ...p, aadharNumber: e.target.value }))}
                          className="h-10 bg-slate-50 border-slate-200 font-mono font-bold text-slate-900 rounded-xl"
                          placeholder="12-digit Aadhar"
                        />
                      </div>
                    </div>
                  </TabsContent>

                  {/* TAB 3: TRANSPORT LOGISTICS */}
                  <TabsContent value="transport" className="m-0 space-y-5 animate-in fade-in duration-200">
                    <div className="p-4 rounded-2xl bg-amber-50/60 border border-amber-200 flex items-center justify-between">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2 font-black text-sm text-amber-950">
                          <BusFront className="h-4 w-4 text-amber-700" />
                          <span>Fleet Transport Enrollment Status</span>
                        </div>
                        <p className="text-xs text-amber-800">
                          Toggle whether this student utilizes SGPC institutional school bus or van fleet.
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-600">
                          {formData.transportEnrolled ? 'Enrolled' : 'Private / No Bus'}
                        </span>
                        <Switch
                          checked={formData.transportEnrolled}
                          onCheckedChange={checked => {
                            setFormData(p => ({
                              ...p,
                              transportEnrolled: checked,
                              transportFare: checked ? p.transportFare : 0,
                            }));
                          }}
                        />
                      </div>
                    </div>

                    {formData.transportEnrolled ? (
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
                        <div className="space-y-1.5 md:col-span-2">
                          <Label className="text-[11px] font-black uppercase tracking-wider text-slate-600">Fleet Route</Label>
                          <Select 
                            value={formData.transportRouteId || 'none'} 
                            onValueChange={handleRouteChange}
                          >
                            <SelectTrigger className="h-10 bg-slate-50 border-slate-200 font-bold text-slate-900 rounded-xl">
                              <SelectValue placeholder="Select Route..." />
                            </SelectTrigger>
                            <SelectContent className="rounded-xl">
                              <SelectItem value="none" className="italic text-slate-500">Custom / No Standard Route</SelectItem>
                              {transportRoutes?.map(r => (
                                <SelectItem key={r.id} value={r.id} className="font-bold">
                                  {r.routeNumber ? `Route ${r.routeNumber} · ` : ''}{r.routeName} · {r.source} → {r.destination} · {r.ownershipType || 'Fleet'} (one way: ₹{r.fareOneSide} | both ways: ₹{r.fareTwoSide})
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>

                        <div className="space-y-1.5">
                          <Label className="text-[11px] font-black uppercase tracking-wider text-slate-600">Trip Direction</Label>
                          <Select 
                            value={formData.transportTripType} 
                            onValueChange={(val: any) => handleTripTypeChange(val)}
                          >
                            <SelectTrigger className="h-10 bg-slate-50 border-slate-200 font-bold text-slate-900 rounded-xl">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent className="rounded-xl">
                              <SelectItem value="Both Sides" className="font-bold">Round Trip (Both Sides)</SelectItem>
                              <SelectItem value="One Side" className="font-bold">Single Trip (One Side)</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>

                        <div className="space-y-1.5">
                          <Label className="text-[11px] font-black uppercase tracking-wider text-amber-900">
                            Monthly Base Fare (₹) *
                          </Label>
                          <Input
                            type="number"
                            value={formData.transportFare}
                            onChange={e => setFormData(p => ({ ...p, transportFare: Number(e.target.value) || 0 }))}
                            className="h-10 bg-amber-50/60 border-amber-300 font-black text-amber-950 rounded-xl"
                            placeholder="Fare amount"
                          />
                          <p className="text-[10px] text-amber-800">Auto-fills from the selected route and trip direction. You can adjust it here.</p>
                        </div>

                        <div className="space-y-1.5">
                          <Label className="text-[11px] font-black uppercase tracking-wider text-slate-600">Route Number</Label>
                          <Input readOnly={!!formData.transportRouteId} value={formData.transportRouteNumber} onChange={e => setFormData(p => ({ ...p, transportRouteNumber: e.target.value }))} className="h-10 bg-slate-50 border-slate-200 font-mono font-bold text-slate-900 rounded-xl" placeholder="Route / bus number" />
                        </div>

                        <div className="space-y-1.5">
                          <Label className="text-[11px] font-black uppercase tracking-wider text-slate-600">Pickup Area / Bus Stop</Label>
                          {(transportRoutes?.find(route => route.id === formData.transportRouteId)?.stops || []).length > 0 && <Select value={formData.transportPickupPoint && (transportRoutes?.find(route => route.id === formData.transportRouteId)?.stops || []).includes(formData.transportPickupPoint) ? formData.transportPickupPoint : 'custom'} onValueChange={value => setFormData(p => ({ ...p, transportPickupPoint: value === 'custom' ? '' : value }))}>
                            <SelectTrigger className="h-10 bg-slate-50 border-slate-200 font-bold text-slate-900 rounded-xl"><SelectValue placeholder="Choose route stop" /></SelectTrigger>
                            <SelectContent className="rounded-xl">{(transportRoutes?.find(route => route.id === formData.transportRouteId)?.stops || []).map(stop => <SelectItem key={stop} value={stop}>{stop}</SelectItem>)}<SelectItem value="custom">Other area…</SelectItem></SelectContent>
                          </Select>}
                          {(!(transportRoutes?.find(route => route.id === formData.transportRouteId)?.stops || []).length || !formData.transportPickupPoint || !(transportRoutes?.find(route => route.id === formData.transportRouteId)?.stops || []).includes(formData.transportPickupPoint)) && <Input value={formData.transportPickupPoint} onChange={e => setFormData(p => ({ ...p, transportPickupPoint: e.target.value }))} className="h-10 bg-slate-50 border-slate-200 font-bold text-slate-900 rounded-xl" placeholder="Village / area / bus stop" />}
                          <p className="text-[10px] text-slate-500">Route area: {transportRoutes?.find(route => route.id === formData.transportRouteId) ? `${transportRoutes.find(route => route.id === formData.transportRouteId)?.source} to ${transportRoutes.find(route => route.id === formData.transportRouteId)?.destination}` : 'Choose a route first'}</p>
                        </div>

                        <div className="space-y-1.5">
                          <Label className="text-[11px] font-black uppercase tracking-wider text-slate-600">Vehicle Registration No.</Label>
                          <Input
                            value={formData.transportVehicleNo}
                            onChange={e => setFormData(p => ({ ...p, transportVehicleNo: e.target.value }))}
                            className="h-10 bg-slate-50 border-slate-200 font-bold text-slate-900 rounded-xl"
                            placeholder="e.g. PB-11-XXXX"
                          />
                        </div>

                        <div className="space-y-1.5 md:col-span-3">
                          <Label className="text-[11px] font-black uppercase tracking-wider text-slate-600">Driver / Conductor Phone</Label>
                          <Input
                            value={formData.transportDriverContact}
                            onChange={e => setFormData(p => ({ ...p, transportDriverContact: e.target.value }))}
                            className="h-10 bg-slate-50 border-slate-200 font-bold text-slate-900 rounded-xl"
                            placeholder="Driver contact"
                          />
                        </div>
                      </div>
                    ) : (
                      <div className="p-8 text-center border-2 border-dashed border-slate-200 rounded-2xl text-slate-400">
                        <BusFront className="h-8 w-8 mx-auto mb-2 opacity-30" />
                        <p className="font-bold text-sm">Student is not enrolled in school transport.</p>
                        <p className="text-xs text-slate-500 mt-1">
                          Toggle the switch above to enroll this student in bus/van fleet and allocate route fare.
                        </p>
                      </div>
                    )}
                  </TabsContent>

                  {/* TAB 4: TRANSPORT CONCESSION & DISCOUNTS */}
                  <TabsContent value="concession" className="m-0 space-y-6 animate-in fade-in duration-200">
                    <div className="rounded-2xl border-2 border-emerald-200 bg-emerald-50/40 p-5 space-y-4">
                      <div className="flex items-center justify-between">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 font-black text-sm text-emerald-950">
                            <TicketPercent className="h-4 w-4 text-emerald-600" />
                            <span>Individual Student Transport Discount (Route Concession)</span>
                          </div>
                          <p className="text-xs text-emerald-800">
                            Configure student-specific transport fee discount (e.g. Staff ward bus waiver, sibling transport concession, or route allowance).
                          </p>
                        </div>
                        {formData.transportDiscountType !== 'None' && (
                          <Badge className="bg-emerald-600 text-white font-bold px-3 py-1">
                            Saving: ₹{transportConcessionSavings} / mo
                          </Badge>
                        )}
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
                        <div className="space-y-1.5">
                          <Label className="text-[11px] font-black uppercase tracking-wider text-emerald-900">
                            Transport Discount Type
                          </Label>
                          <Select
                            value={formData.transportDiscountType}
                            onValueChange={(val: any) => setFormData(p => ({ ...p, transportDiscountType: val }))}
                          >
                            <SelectTrigger className="h-10 bg-white border-emerald-300 font-bold text-emerald-950 rounded-xl">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent className="rounded-xl">
                              <SelectItem value="None" className="font-bold">None (Standard Fare)</SelectItem>
                              <SelectItem value="Percentage" className="font-bold text-emerald-700">Percentage Discount (%)</SelectItem>
                              <SelectItem value="Fixed" className="font-bold text-emerald-700">Fixed Monthly Discount (₹)</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>

                        {formData.transportDiscountType !== 'None' && (
                          <>
                            <div className="space-y-1.5">
                              <Label className="text-[11px] font-black uppercase tracking-wider text-emerald-900">
                                {formData.transportDiscountType === 'Percentage' ? 'Discount Percentage (%)' : 'Discount Amount (₹ / month)'}
                              </Label>
                              <Input
                                type="number"
                                min={0}
                                max={formData.transportDiscountType === 'Percentage' ? 100 : formData.transportFare}
                                value={formData.transportDiscountValue}
                                onChange={e => setFormData(p => ({ ...p, transportDiscountValue: Number(e.target.value) || 0 }))}
                                className="h-10 bg-white border-emerald-300 font-black text-emerald-950 rounded-xl"
                                placeholder={formData.transportDiscountType === 'Percentage' ? 'e.g. 50 for 50%' : 'e.g. 500'}
                              />
                            </div>

                            <div className="space-y-1.5">
                              <Label className="text-[11px] font-black uppercase tracking-wider text-emerald-900">
                                Concession Category / Reason
                              </Label>
                              <Input
                                value={formData.transportDiscountReason}
                                onChange={e => setFormData(p => ({ ...p, transportDiscountReason: e.target.value }))}
                                className="h-10 bg-white border-emerald-300 font-bold text-emerald-950 rounded-xl"
                                placeholder="Staff Ward, Sibling Concession, etc."
                              />
                            </div>
                          </>
                        )}
                      </div>

                      {formData.transportEnrolled && (
                        <div className="p-3 rounded-xl bg-white/80 border border-emerald-200/80 flex items-center justify-between text-xs">
                          <div className="flex items-center gap-4 text-slate-700">
                            <span>Base Fare: <b>₹{formData.transportFare}</b>/mo</span>
                            <span className="text-emerald-700">
                              Discount: <b>-₹{transportConcessionSavings}</b>/mo
                            </span>
                          </div>
                          <div className="font-black text-sm text-emerald-900">
                            Net Transport Fare: ₹{computedNetTransportFare} / mo
                          </div>
                        </div>
                      )}
                    </div>

                    {/* GENERAL TUITION / FEE CONCESSION */}
                    <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-5 space-y-4">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 font-black text-sm text-slate-900">
                          <Landmark className="h-4 w-4 text-sky-700" />
                          <span>General Academic & Tuition Concession Master</span>
                        </div>
                        <p className="text-xs text-slate-600">
                          Assign an institutional tuition fee waiver rule or fee structure template.
                        </p>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                          <Label className="text-[11px] font-black uppercase tracking-wider text-slate-600">General Fee Concession</Label>
                          <Select 
                            value={formData.discountId || 'none'} 
                            onValueChange={val => setFormData(p => ({ ...p, discountId: val }))}
                          >
                            <SelectTrigger className="h-10 bg-white border-slate-200 font-bold text-slate-900 rounded-xl">
                              <SelectValue placeholder="Standard (No Concession)" />
                            </SelectTrigger>
                            <SelectContent className="rounded-xl">
                              <SelectItem value="none" className="italic">Standard (No Fee Concession)</SelectItem>
                              {feeDiscounts?.filter(d => d.isActive).map(d => (
                                <SelectItem key={d.id} value={d.id} className="font-bold">
                                  {d.name} ({d.value}{d.discountType === 'Percentage' ? '%' : ' INR'})
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>

                        <div className="space-y-1.5">
                          <Label className="text-[11px] font-black uppercase tracking-wider text-slate-600">Assigned Fee Structure</Label>
                          <Select 
                            value={formData.feeStructureId || 'auto'} 
                            onValueChange={val => setFormData(p => ({ ...p, feeStructureId: val === 'auto' ? '' : val }))}
                          >
                            <SelectTrigger className="h-10 bg-white border-slate-200 font-bold text-slate-900 rounded-xl">
                              <SelectValue placeholder="Automatic Class Structure" />
                            </SelectTrigger>
                            <SelectContent className="rounded-xl">
                              <SelectItem value="auto" className="italic">Auto-resolve from Student Class & Section</SelectItem>
                              {feeStructures?.map(s => (
                                <SelectItem key={s.id} value={s.id} className="font-bold">
                                  {s.name} ({s.className || 'Class'})
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      </div>
                    </div>
                  </TabsContent>

                  <TabsContent value="monthly" className="m-0 space-y-5 animate-in fade-in duration-200">
                    <div className="rounded-2xl border border-orange-200 bg-orange-50/70 p-4">
                      <h3 className="text-sm font-black text-orange-950">Monthly class fee and student overrides</h3>
                      <p className="mt-1 text-xs leading-relaxed text-orange-900">Class fees load automatically from the assigned or class fee structure. Enter a different amount only for a month that needs an override, and explain why. Route fares load automatically from the selected route and trip type.</p>
                      <div className="mt-4 grid gap-4 md:grid-cols-2">
                        <div className="space-y-1.5">
                          <Label className="text-[11px] font-black uppercase tracking-wider text-orange-950">Apply monthly fee structure from</Label>
                          <Select value={formData.feeStructureStartMonth || 'auto'} onValueChange={value => setFormData(current => ({ ...current, feeStructureStartMonth: value === 'auto' ? '' : value }))}>
                            <SelectTrigger className="h-10 bg-white border-orange-200 font-bold"><SelectValue /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value="auto">Automatic · admission month</SelectItem>
                              {FEE_MONTHS.map((month, index) => <SelectItem key={month} value={month} disabled={index < getAdmissionMonthBillingWindow(student.admissionDate).startMonthIndex}>{month}</SelectItem>)}
                            </SelectContent>
                          </Select>
                        </div>
                        <div className={`rounded-xl border p-3 text-xs ${admissionFeeStatus.complete ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : 'border-amber-300 bg-amber-50 text-amber-950'}`}>
                          <div className="font-black">Admission fee check</div>
                          {admissionFeeStatus.required
                            ? <p className="mt-1">{admissionFeeStatus.complete ? 'Paid in full' : 'Not paid in full'} · received ₹{admissionFeeStatus.paid} of ₹{admissionFeeStatus.expected}. A custom fee start month is saved only after full payment.</p>
                            : <p className="mt-1">No admission fee is configured in the selected fee structure.</p>}
                        </div>
                      </div>
                    </div>
                    <div className="overflow-x-auto rounded-2xl border border-slate-200">
                      <table className="w-full min-w-[1120px] text-sm">
                        <thead className="bg-slate-900 text-white"><tr><th className="px-3 py-3 text-left text-[10px] font-black uppercase tracking-wider">Month</th><th className="px-3 py-3 text-left text-[10px] font-black uppercase tracking-wider">Class fee</th><th className="px-3 py-3 text-left text-[10px] font-black uppercase tracking-wider">Override</th><th className="px-3 py-3 text-left text-[10px] font-black uppercase tracking-wider">Fee reason</th><th className="px-3 py-3 text-left text-[10px] font-black uppercase tracking-wider">Transport override</th><th className="px-3 py-3 text-left text-[10px] font-black uppercase tracking-wider">Auto route fare</th><th className="px-3 py-3 text-left text-[10px] font-black uppercase tracking-wider">Transport reason</th></tr></thead>
                        <tbody className="divide-y divide-slate-100">
                          {FEE_MONTHS.map(month => {
                            const selectedRoute = transportRoutes?.find(route => route.id === formData.transportRouteId);
                            const defaultTransport = selectedRoute
                              ? (formData.transportTripType === 'One Side' ? selectedRoute.fareOneSide : selectedRoute.fareTwoSide)
                              : formData.transportFare;
                            const classMonthlyFee = effectiveFeeStructure?.heads
                              ?.filter(head => head.collectionType === 'Monthly' && !/admission fee|annual charges/i.test(head.name))
                              .reduce((sum, head) => sum + Math.max(0, Number(head.monthlyAmounts?.[month]) || 0), 0) || 0;
                            return <tr key={month} className="hover:bg-orange-50/40">
                              <td className="px-3 py-2.5 font-bold text-slate-800">{month}</td>
                              <td className="px-3 py-2 text-xs font-bold text-slate-600">₹{classMonthlyFee}</td>
                              <td className="px-3 py-2"><Input aria-label={`${month} monthly fee override`} type="number" min="0" value={formData.monthlyFeeOverrides[month] ?? ''} placeholder="Auto" onChange={event => setFormData(current => {
                                const next = { ...current.monthlyFeeOverrides };
                                if (event.target.value === '') delete next[month]; else next[month] = Math.max(0, Number(event.target.value) || 0);
                                return { ...current, monthlyFeeOverrides: next };
                              })} className="h-9 w-32 rounded-lg border-slate-200 font-bold focus-visible:ring-orange-500" /></td>
                              <td className="px-3 py-2"><Input aria-label={`${month} monthly fee override reason`} value={formData.monthlyFeeOverrideReasons[month] ?? ''} disabled={formData.monthlyFeeOverrides[month] === undefined} placeholder="Required if overridden" onChange={event => setFormData(current => ({ ...current, monthlyFeeOverrideReasons: { ...current.monthlyFeeOverrideReasons, [month]: event.target.value } }))} className="h-9 w-48 rounded-lg border-slate-200 text-xs" /></td>
                              <td className="px-3 py-2"><Input aria-label={`${month} transport fare override`} type="number" min="0" disabled={!formData.transportEnrolled} value={formData.monthlyTransportFareOverrides[month] ?? ''} placeholder={formData.transportEnrolled ? 'Auto' : 'No transport'} onChange={event => setFormData(current => {
                                const next = { ...current.monthlyTransportFareOverrides };
                                if (event.target.value === '') delete next[month]; else next[month] = Math.max(0, Number(event.target.value) || 0);
                                return { ...current, monthlyTransportFareOverrides: next };
                              })} className="h-9 w-44 rounded-lg border-slate-200 font-bold focus-visible:ring-orange-500" /></td>
                              <td className="px-3 py-2 text-xs font-semibold text-slate-500">{formData.transportEnrolled ? `₹${Number(defaultTransport) || 0} · ${formData.transportTripType}` : "Not assigned"}</td>
                              <td className="px-3 py-2"><Input aria-label={`${month} transport override reason`} value={formData.monthlyTransportFareOverrideReasons[month] ?? ""} disabled={!formData.transportEnrolled || formData.monthlyTransportFareOverrides[month] === undefined} placeholder="Required if overridden" onChange={event => setFormData(current => ({ ...current, monthlyTransportFareOverrideReasons: { ...current.monthlyTransportFareOverrideReasons, [month]: event.target.value } }))} className="h-9 w-48 rounded-lg border-slate-200 text-xs" /></td>
                            </tr>;
                          })}
                        </tbody>
                      </table>
                    </div>
                  </TabsContent>
                </div>
              </ScrollArea>
            </div>
          </Tabs>

          <DialogFooter className="p-4 px-6 bg-slate-50 border-t border-slate-200 flex items-center justify-between sm:justify-between shrink-0">
            <div className="text-xs text-slate-500 font-medium">
              Modifications immediately update the student record and refresh fee dues in the ledger.
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setOpen(false)}
                disabled={isSubmitting}
                className="h-10 rounded-xl font-bold border-slate-300"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isSubmitting}
                className="h-10 rounded-xl font-black bg-slate-900 hover:bg-slate-800 text-white px-6 shadow-md gap-2"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Saving...</span>
                  </>
                ) : (
                  <>
                    <Save className="h-4 w-4" />
                    <span>Save & Apply Changes</span>
                  </>
                )}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
