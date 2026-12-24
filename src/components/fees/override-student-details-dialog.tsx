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

/**
 * Fee & transport override desk.
 *
 * Deliberately limited to billing parameters only. Student identity, academic
 * placement and guardian/contact records are edited through the student
 * registry (Add/Edit Student), never from the fee counter.
 */
export function OverrideStudentDetailsDialog({
  student,
  onSaved,
  trigger,
  open: controlledOpen,
  onOpenChange: controlledOnOpenChange,
}: OverrideStudentDetailsDialogProps) {
  const db = useFirestore();
  const { updateStudent, transportRoutes, feeStructures, feeDiscounts, studentReceipts } = useData();
  const { toast } = useToast();

  const [internalOpen, setInternalOpen] = React.useState(false);
  const isControlled = controlledOpen !== undefined;
  const open = isControlled ? controlledOpen : internalOpen;
  const setOpen = isControlled ? (controlledOnOpenChange || (() => {})) : setInternalOpen;

  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [activeTab, setActiveTab] = React.useState('fee');

  const buildFormState = React.useCallback((source: Student) => ({
    // Transport & Fleet
    transportEnrolled: Boolean(source.transportEnrolled || (source.transportFare && source.transportFare > 0) || source.transportRouteId),
    transportRouteId: source.transportRouteId || '',
    transportRouteNumber: source.transportRouteNumber || '',
    transportTripType: (source.transportTripType || 'Both Sides') as 'One Side' | 'Both Sides',
    transportFare: Number(source.transportFare) || 0,
    transportPickupPoint: source.transportPickupPoint || (source as any).pickUpPoint || '',
    transportVehicleNo: source.transportVehicleNo || (source as any).vehicleNo || '',
    transportDriverContact: source.transportDriverContact || (source as any).driverContact || '',

    // Individual transport concession
    transportDiscountType: (source.transportDiscountType || 'None') as 'None' | 'Percentage' | 'Fixed',
    transportDiscountValue: Number(source.transportDiscountValue) || 0,
    transportDiscountReason: source.transportDiscountReason || '',

    // Fee structure, concession & monthly overrides
    feeStructureId: source.feeStructureId || '',
    discountId: source.discountId || '',
    feeStructureStartMonth: source.feeStructureStartMonth || '',
    monthlyFeeOverrides: source.monthlyFeeOverrides || {},
    monthlyTransportFareOverrides: source.monthlyTransportFareOverrides || {},
    monthlyFeeOverrideReasons: source.monthlyFeeOverrideReasons || {},
    monthlyTransportFareOverrideReasons: source.monthlyTransportFareOverrideReasons || {},
  }), []);

  const [formData, setFormData] = React.useState(() => buildFormState(student));

  // Re-sync when the student prop changes
  React.useEffect(() => {
    if (student) setFormData(buildFormState(student));
  }, [student, buildFormState]);

  const effectiveFeeStructure = React.useMemo(() => {
    if (formData.feeStructureId) return feeStructures?.find(item => item.id === formData.feeStructureId) || null;
    return feeStructures?.find(item => item.classId === student.classId && (item.section === student.section || item.section === 'All' || !item.section))
      || feeStructures?.find(item => item.classId === student.classId)
      || null;
  }, [feeStructures, formData.feeStructureId, student.classId, student.section]);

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

  // Live net transport fare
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

    for (const [month, amount] of Object.entries(formData.monthlyFeeOverrides)) {
      if (amount !== undefined && !String(formData.monthlyFeeOverrideReasons[month] || '').trim()) {
        toast({ variant: 'destructive', title: 'Explain the fee override', description: `Add a reason for the ${month} monthly fee amount.` });
        setActiveTab('fee');
        return;
      }
    }
    for (const [month, amount] of Object.entries(formData.monthlyTransportFareOverrides)) {
      if (amount !== undefined && !String(formData.monthlyTransportFareOverrideReasons[month] || '').trim()) {
        toast({ variant: 'destructive', title: 'Explain the transport override', description: `Add a reason for the ${month} transport amount.` });
        setActiveTab('transport');
        return;
      }
    }
    if (formData.feeStructureStartMonth && admissionFeeStatus.required && !admissionFeeStatus.complete) {
      toast({ variant: 'destructive', title: 'Admission fee is still due', description: `The class admission fee is ₹${admissionFeeStatus.expected}; ₹${admissionFeeStatus.paid} has been received. Record the full admission fee before setting the monthly fee start month.` });
      setActiveTab('fee');
      return;
    }

    setIsSubmitting(true);
    try {
      const selectedRoute = transportRoutes?.find(r => r.id === formData.transportRouteId);
      const selectedDiscount = feeDiscounts?.find(d => d.id === formData.discountId);
      const selectedStructure = feeStructures?.find(s => s.id === formData.feeStructureId);

      // Only billing parameters are written. Student identity, academic and
      // guardian records are never modified from this desk.
      const updatedPayload: Partial<Student> = {
        transportEnrolled: formData.transportEnrolled,
        transportRouteId: formData.transportEnrolled ? (selectedRoute?.id || formData.transportRouteId || undefined) : undefined,
        transportRouteName: formData.transportEnrolled ? (selectedRoute?.routeName || undefined) : undefined,
        transportRouteNumber: formData.transportEnrolled ? (selectedRoute?.routeNumber || formData.transportRouteNumber || undefined) : undefined,
        transportTripType: formData.transportEnrolled ? formData.transportTripType : undefined,
        transportFare: formData.transportEnrolled ? Number(formData.transportFare) : 0,
        transportPickupPoint: formData.transportEnrolled ? formData.transportPickupPoint.trim() : undefined,
        transportStop: formData.transportEnrolled ? formData.transportPickupPoint.trim() : undefined,
        transportVehicleNo: formData.transportEnrolled ? formData.transportVehicleNo.trim() : undefined,
        transportDriverContact: formData.transportEnrolled ? formData.transportDriverContact.trim() : undefined,

        transportDiscountType: formData.transportEnrolled ? formData.transportDiscountType : 'None',
        transportDiscountValue: formData.transportEnrolled ? Number(formData.transportDiscountValue) || 0 : 0,
        transportDiscountReason: formData.transportEnrolled ? formData.transportDiscountReason.trim() : undefined,

        feeStructureId: formData.feeStructureId || undefined,
        feeStructureName: selectedStructure?.name || undefined,
        discountId: formData.discountId && formData.discountId !== 'none' ? formData.discountId : undefined,
        discountName: selectedDiscount?.name || undefined,
        discountType: selectedDiscount?.discountType || undefined,
        discountValue: selectedDiscount?.value || undefined,

        monthlyFeeOverrides: formData.monthlyFeeOverrides,
        monthlyTransportFareOverrides: formData.monthlyTransportFareOverrides,
        monthlyFeeOverrideReasons: formData.monthlyFeeOverrideReasons,
        monthlyTransportFareOverrideReasons: formData.monthlyTransportFareOverrideReasons,
        feeStructureStartMonth: formData.feeStructureStartMonth || undefined,
      };

      await updateStudent(student.id, updatedPayload);

      // Persist the override to fee_audit_logs for the audit trail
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
            summary: `Overrode fee structure (${updatedPayload.feeStructureName || 'Standard'}) & transport (${updatedPayload.transportEnrolled ? (updatedPayload.transportRouteName || 'Bus') + ' - ₹' + ((updatedPayload as any).transportMonthlyFare || 0) : 'Self Commute'}) for ${student.name} (${student.admissionNo}).`,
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
        title: 'Fee & Transport Override Saved 🟢',
        description: `Billing parameters updated for ${mergedStudent.name} (${mergedStudent.admissionNo}).`,
      });

      if (onSaved) {
        onSaved(mergedStudent);
      }

      setOpen(false);
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'Override Failed',
        description: (err instanceof Error ? err.message : String(err)) || 'Could not save fee and transport overrides to the database.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const selectedRouteStops = (transportRoutes?.find(route => route.id === formData.transportRouteId)?.stops || []);
  const activeRoute = transportRoutes?.find(route => route.id === formData.transportRouteId);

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
            <span>Override Fee &amp; Transport</span>
          </Button>
        </DialogTrigger>
      )}

      <DialogContent className="sm:max-w-[1000px] max-h-[92vh] flex flex-col overflow-hidden rounded-3xl border border-slate-200/80 shadow-2xl p-0 bg-white text-slate-900">
        <DialogHeader className="p-6 bg-gradient-to-r from-slate-950 via-orange-950 to-slate-900 text-white shrink-0 relative overflow-hidden">
          <div className="absolute top-0 right-0 w-80 h-80 bg-orange-500/15 rounded-full blur-2xl pointer-events-none" />
          <div className="flex items-center justify-between gap-4 relative z-10">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-orange-400 font-black uppercase tracking-[0.2em] text-[10px]">
                <ShieldCheck className="h-3.5 w-3.5" />
                SGPC Ledger Fee &amp; Transport Override Desk
              </div>
              <DialogTitle className="text-2xl font-black tracking-tight text-white">
                Override Fee &amp; Transport
              </DialogTitle>
              <DialogDescription className="text-slate-300 text-xs font-medium">
                Billing-only overrides for <b>{student.name}</b> ({student.admissionNo}). Student identity, class placement, and guardian records stay in the student registry and are not changed here.
              </DialogDescription>
            </div>
            <Badge className="bg-orange-500/20 text-orange-200 border-orange-400/30 font-mono text-xs px-3 py-1 shrink-0">
              ID: {student.admissionNo}
            </Badge>
          </div>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 overflow-hidden">
          <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 flex flex-col overflow-hidden">
            <div className="px-6 bg-slate-50 border-b border-slate-200 shrink-0">
              <TabsList className="bg-transparent h-auto p-0 gap-1 overflow-x-auto justify-start border-none">
                <TabsTrigger
                  value="fee"
                  className="rounded-t-xl rounded-b-none border-b-2 border-transparent data-[state=active]:border-orange-600 data-[state=active]:bg-white data-[state=active]:text-orange-950 font-black text-xs uppercase tracking-wider px-5 py-3 text-slate-600"
                >
                  <Landmark className="mr-2 h-3.5 w-3.5 text-orange-600" />
                  Fee Override
                  {formData.discountId && formData.discountId !== 'none' && (
                    <Badge variant="outline" className="ml-2 bg-orange-50 text-orange-700 border-orange-300 text-[10px] py-0 px-1.5 font-bold">
                      Concession
                    </Badge>
                  )}
                </TabsTrigger>
                <TabsTrigger
                  value="transport"
                  className="rounded-t-xl rounded-b-none border-b-2 border-transparent data-[state=active]:border-amber-600 data-[state=active]:bg-white data-[state=active]:text-amber-950 font-black text-xs uppercase tracking-wider px-5 py-3 text-slate-600"
                >
                  <BusFront className="mr-2 h-3.5 w-3.5 text-amber-600" />
                  Transport Override
                  {formData.transportEnrolled ? (
                    <Badge variant="outline" className="ml-2 bg-amber-50 text-amber-700 border-amber-300 text-[10px] py-0 px-1.5 font-bold">
                      Fleet Enrolled
                    </Badge>
                  ) : (
                    <Badge variant="outline" className="ml-2 bg-slate-50 text-slate-500 border-slate-300 text-[10px] py-0 px-1.5 font-bold">
                      No Bus
                    </Badge>
                  )}
                </TabsTrigger>
              </TabsList>
            </div>

            <div className="flex-1 overflow-hidden relative bg-white">
              <ScrollArea className="h-[500px]">
                <div className="p-6 space-y-6">

                  {/* FEE OVERRIDE */}
                  <TabsContent value="fee" className="m-0 space-y-6 animate-in fade-in duration-200">
                    <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-5 space-y-4">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 font-black text-sm text-slate-900">
                          <Landmark className="h-4 w-4 text-sky-700" />
                          <span>Fee Structure &amp; Tuition Concession</span>
                        </div>
                        <p className="text-xs text-slate-600">
                          Assign an institutional fee structure template and a tuition waiver rule for this student.
                        </p>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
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
                              <SelectItem value="auto" className="italic">Auto-resolve from student class &amp; section</SelectItem>
                              {feeStructures?.map(s => (
                                <SelectItem key={s.id} value={s.id} className="font-bold">
                                  {s.name} ({s.className || 'Class'})
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>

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
                      </div>
                    </div>

                    <div className="space-y-4">
                      <div className="rounded-2xl border border-orange-200 bg-orange-50/70 p-4">
                        <div className="flex items-center gap-2 text-sm font-black text-orange-950">
                          <CalendarDays className="h-4 w-4 text-orange-600" />
                          Monthly fee overrides
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-orange-900">
                          Class fees load automatically from the assigned structure. Enter an amount only for the months that need a different fee, and record the reason.
                        </p>
                        <div className="mt-4 grid gap-4 md:grid-cols-2">
                          <div className="space-y-1.5">
                            <Label className="text-[11px] font-black uppercase tracking-wider text-orange-950">Apply monthly fee structure from</Label>
                            <Select value={formData.feeStructureStartMonth || 'auto'} onValueChange={value => setFormData(current => ({ ...current, feeStructureStartMonth: value === 'auto' ? '' : value }))}>
                              <SelectTrigger className="h-10 bg-white border-orange-200 font-bold rounded-xl"><SelectValue /></SelectTrigger>
                              <SelectContent className="rounded-xl">
                                <SelectItem value="auto">Automatic · admission month</SelectItem>
                                {FEE_MONTHS.map((month, index) => (
                                  <SelectItem key={month} value={month} disabled={index < getAdmissionMonthBillingWindow(student.admissionDate).startMonthIndex}>{month}</SelectItem>
                                ))}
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
                        <table className="w-full min-w-[640px] text-sm">
                          <thead className="bg-slate-900 text-white">
                            <tr>
                              <th className="px-3 py-3 text-left text-[10px] font-black uppercase tracking-wider">Month</th>
                              <th className="px-3 py-3 text-left text-[10px] font-black uppercase tracking-wider">Class fee</th>
                              <th className="px-3 py-3 text-left text-[10px] font-black uppercase tracking-wider">Fee override</th>
                              <th className="px-3 py-3 text-left text-[10px] font-black uppercase tracking-wider">Override reason</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {FEE_MONTHS.map(month => {
                              const classMonthlyFee = effectiveFeeStructure?.heads
                                ?.filter(head => head.collectionType === 'Monthly' && !/admission fee|annual charges/i.test(head.name))
                                .reduce((sum, head) => sum + Math.max(0, Number(head.monthlyAmounts?.[month]) || 0), 0) || 0;
                              return (
                                <tr key={month} className="hover:bg-orange-50/40">
                                  <td className="px-3 py-2.5 font-bold text-slate-800">{month}</td>
                                  <td className="px-3 py-2 text-xs font-bold text-slate-600">₹{classMonthlyFee}</td>
                                  <td className="px-3 py-2">
                                    <Input
                                      aria-label={`${month} monthly fee override`}
                                      type="number"
                                      min="0"
                                      value={formData.monthlyFeeOverrides[month] ?? ''}
                                      placeholder="Auto"
                                      onChange={event => setFormData(current => {
                                        const next = { ...current.monthlyFeeOverrides };
                                        if (event.target.value === '') delete next[month]; else next[month] = Math.max(0, Number(event.target.value) || 0);
                                        return { ...current, monthlyFeeOverrides: next };
                                      })}
                                      className="h-9 w-32 rounded-lg border-slate-200 font-bold focus-visible:ring-orange-500"
                                    />
                                  </td>
                                  <td className="px-3 py-2">
                                    <Input
                                      aria-label={`${month} monthly fee override reason`}
                                      value={formData.monthlyFeeOverrideReasons[month] ?? ''}
                                      disabled={formData.monthlyFeeOverrides[month] === undefined}
                                      placeholder="Required if overridden"
                                      onChange={event => setFormData(current => ({ ...current, monthlyFeeOverrideReasons: { ...current.monthlyFeeOverrideReasons, [month]: event.target.value } }))}
                                      className="h-9 w-56 rounded-lg border-slate-200 text-xs"
                                    />
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </TabsContent>

                  {/* TRANSPORT OVERRIDE */}
                  <TabsContent value="transport" className="m-0 space-y-6 animate-in fade-in duration-200">
                    <div className="p-4 rounded-2xl bg-amber-50/60 border border-amber-200 flex flex-wrap items-center justify-between gap-3">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2 font-black text-sm text-amber-950">
                          <BusFront className="h-4 w-4 text-amber-700" />
                          <span>Fleet Transport Enrollment</span>
                        </div>
                        <p className="text-xs text-amber-800">
                          Toggle whether this student uses the SGPC Ledger school bus / van fleet.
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
                      <>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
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
                                    {r.routeNumber ? `Route ${r.routeNumber} · ` : ''}{r.routeName} · {r.source} → {r.destination} (one way: ₹{r.fareOneSide} | both ways: ₹{r.fareTwoSide})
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
                            <Label className="text-[11px] font-black uppercase tracking-wider text-amber-900">Monthly Base Fare (₹) *</Label>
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
                            <Input
                              readOnly={!!formData.transportRouteId}
                              value={formData.transportRouteNumber}
                              onChange={e => setFormData(p => ({ ...p, transportRouteNumber: e.target.value }))}
                              className="h-10 bg-slate-50 border-slate-200 font-mono font-bold text-slate-900 rounded-xl"
                              placeholder="Route / bus number"
                            />
                          </div>

                          <div className="space-y-1.5">
                            <Label className="text-[11px] font-black uppercase tracking-wider text-slate-600">Pickup Area / Bus Stop</Label>
                            {selectedRouteStops.length > 0 && (
                              <Select
                                value={formData.transportPickupPoint && selectedRouteStops.includes(formData.transportPickupPoint) ? formData.transportPickupPoint : 'custom'}
                                onValueChange={value => setFormData(p => ({ ...p, transportPickupPoint: value === 'custom' ? '' : value }))}
                              >
                                <SelectTrigger className="h-10 bg-slate-50 border-slate-200 font-bold text-slate-900 rounded-xl"><SelectValue placeholder="Choose route stop" /></SelectTrigger>
                                <SelectContent className="rounded-xl">
                                  {selectedRouteStops.map(stop => <SelectItem key={stop} value={stop}>{stop}</SelectItem>)}
                                  <SelectItem value="custom">Other area…</SelectItem>
                                </SelectContent>
                              </Select>
                            )}
                            {(selectedRouteStops.length === 0 || !formData.transportPickupPoint || !selectedRouteStops.includes(formData.transportPickupPoint)) && (
                              <Input
                                value={formData.transportPickupPoint}
                                onChange={e => setFormData(p => ({ ...p, transportPickupPoint: e.target.value }))}
                                className="h-10 bg-slate-50 border-slate-200 font-bold text-slate-900 rounded-xl"
                                placeholder="Village / area / bus stop"
                              />
                            )}
                            <p className="text-[10px] text-slate-500">
                              Route area: {activeRoute ? `${activeRoute.source} to ${activeRoute.destination}` : 'Choose a route first'}
                            </p>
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

                          <div className="space-y-1.5 md:col-span-2">
                            <Label className="text-[11px] font-black uppercase tracking-wider text-slate-600">Driver / Conductor Phone</Label>
                            <Input
                              value={formData.transportDriverContact}
                              onChange={e => setFormData(p => ({ ...p, transportDriverContact: e.target.value }))}
                              className="h-10 bg-slate-50 border-slate-200 font-bold text-slate-900 rounded-xl"
                              placeholder="Driver contact"
                            />
                          </div>
                        </div>

                        {/* Transport concession */}
                        <div className="rounded-2xl border-2 border-emerald-200 bg-emerald-50/40 p-5 space-y-4">
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="space-y-1">
                              <div className="flex items-center gap-2 font-black text-sm text-emerald-950">
                                <TicketPercent className="h-4 w-4 text-emerald-600" />
                                <span>Transport Concession (Route Discount)</span>
                              </div>
                              <p className="text-xs text-emerald-800">
                                Student-specific transport discount — staff ward waiver, sibling concession, or route allowance.
                              </p>
                            </div>
                            {formData.transportDiscountType !== 'None' && (
                              <Badge className="bg-emerald-600 text-white font-bold px-3 py-1">
                                Saving: ₹{transportConcessionSavings} / mo
                              </Badge>
                            )}
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            <div className="space-y-1.5">
                              <Label className="text-[11px] font-black uppercase tracking-wider text-emerald-900">Discount Type</Label>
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
                                  <Label className="text-[11px] font-black uppercase tracking-wider text-emerald-900">Concession Reason</Label>
                                  <Input
                                    value={formData.transportDiscountReason}
                                    onChange={e => setFormData(p => ({ ...p, transportDiscountReason: e.target.value }))}
                                    className="h-10 bg-white border-emerald-300 font-bold text-emerald-950 rounded-xl"
                                    placeholder="Staff ward, sibling concession, etc."
                                  />
                                </div>
                              </>
                            )}
                          </div>

                          <div className="p-3 rounded-xl bg-white/80 border border-emerald-200/80 flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div className="flex flex-wrap items-center gap-4 text-slate-700">
                              <span>Base Fare: <b>₹{formData.transportFare}</b>/mo</span>
                              <span className="text-emerald-700">Discount: <b>-₹{transportConcessionSavings}</b>/mo</span>
                            </div>
                            <div className="font-black text-sm text-emerald-900">
                              Net Transport Fare: ₹{computedNetTransportFare} / mo
                            </div>
                          </div>
                        </div>

                        {/* Monthly transport overrides */}
                        <div className="space-y-3">
                          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                            <div className="flex items-center gap-2 text-sm font-black text-slate-900">
                              <CalendarDays className="h-4 w-4 text-amber-600" />
                              Monthly transport fare overrides
                            </div>
                            <p className="mt-1 text-xs leading-relaxed text-slate-600">
                              Route fares load automatically from the selected route and trip type. Override a month only when the actual fare differs, and record the reason.
                            </p>
                          </div>

                          <div className="overflow-x-auto rounded-2xl border border-slate-200">
                            <table className="w-full min-w-[640px] text-sm">
                              <thead className="bg-slate-900 text-white">
                                <tr>
                                  <th className="px-3 py-3 text-left text-[10px] font-black uppercase tracking-wider">Month</th>
                                  <th className="px-3 py-3 text-left text-[10px] font-black uppercase tracking-wider">Auto route fare</th>
                                  <th className="px-3 py-3 text-left text-[10px] font-black uppercase tracking-wider">Transport override</th>
                                  <th className="px-3 py-3 text-left text-[10px] font-black uppercase tracking-wider">Override reason</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
                                {FEE_MONTHS.map(month => {
                                  const defaultTransport = activeRoute
                                    ? (formData.transportTripType === 'One Side' ? activeRoute.fareOneSide : activeRoute.fareTwoSide)
                                    : formData.transportFare;
                                  return (
                                    <tr key={month} className="hover:bg-amber-50/40">
                                      <td className="px-3 py-2.5 font-bold text-slate-800">{month}</td>
                                      <td className="px-3 py-2 text-xs font-semibold text-slate-500">
                                        ₹{Number(defaultTransport) || 0} · {formData.transportTripType}
                                      </td>
                                      <td className="px-3 py-2">
                                        <Input
                                          aria-label={`${month} transport fare override`}
                                          type="number"
                                          min="0"
                                          value={formData.monthlyTransportFareOverrides[month] ?? ''}
                                          placeholder="Auto"
                                          onChange={event => setFormData(current => {
                                            const next = { ...current.monthlyTransportFareOverrides };
                                            if (event.target.value === '') delete next[month]; else next[month] = Math.max(0, Number(event.target.value) || 0);
                                            return { ...current, monthlyTransportFareOverrides: next };
                                          })}
                                          className="h-9 w-32 rounded-lg border-slate-200 font-bold focus-visible:ring-amber-500"
                                        />
                                      </td>
                                      <td className="px-3 py-2">
                                        <Input
                                          aria-label={`${month} transport override reason`}
                                          value={formData.monthlyTransportFareOverrideReasons[month] ?? ''}
                                          disabled={formData.monthlyTransportFareOverrides[month] === undefined}
                                          placeholder="Required if overridden"
                                          onChange={event => setFormData(current => ({ ...current, monthlyTransportFareOverrideReasons: { ...current.monthlyTransportFareOverrideReasons, [month]: event.target.value } }))}
                                          className="h-9 w-56 rounded-lg border-slate-200 text-xs"
                                        />
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      </>
                    ) : (
                      <div className="p-10 text-center border-2 border-dashed border-slate-200 rounded-2xl text-slate-400">
                        <BusFront className="h-8 w-8 mx-auto mb-2 opacity-30" />
                        <p className="font-bold text-sm text-slate-600">Student is not enrolled in school transport.</p>
                        <p className="text-xs text-slate-500 mt-1">
                          Toggle the switch above to enroll this student in the bus / van fleet and allocate a route fare.
                        </p>
                      </div>
                    )}
                  </TabsContent>
                </div>
              </ScrollArea>
            </div>
          </Tabs>

          <DialogFooter className="p-4 px-6 bg-slate-50 border-t border-slate-200 flex items-center justify-between sm:justify-between shrink-0">
            <div className="text-xs text-slate-500 font-medium">
              Only fee and transport parameters change. Student details are managed in the student registry.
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
                    <span>Save &amp; Apply Changes</span>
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
