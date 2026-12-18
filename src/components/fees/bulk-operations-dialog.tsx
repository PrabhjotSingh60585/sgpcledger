'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import type { Student, FeeStructure, FeeDiscount, TransportRoute, ClassFee } from '@/lib/types';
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useToast } from '@/hooks/use-toast';
import { 
  Layers, 
  TicketPercent, 
  Bus, 
  CheckCircle2, 
  Loader2, 
  Search, 
  Filter, 
  Users, 
  AlertCircle,
  XCircle,
  ArrowRight,
  ShieldCheck,
  Check
} from 'lucide-react';

interface BulkOperationsDialogProps {
  initialTab?: 'structure' | 'discount' | 'transport';
  trigger?: React.ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  hideTrigger?: boolean;
}

export function BulkOperationsDialog({
  initialTab = 'structure',
  trigger,
  open: controlledOpen,
  onOpenChange,
  hideTrigger = false,
}: BulkOperationsDialogProps) {
  const { 
    students, 
    classFees, 
    feeStructures, 
    feeDiscounts, 
    transportRoutes, 
    vehicles,
    updateStudentsBatch, 
    currentUserRole 
  } = useData();
  const { toast } = useToast();

  const [internalOpen, setInternalOpen] = React.useState(false);
  const open = controlledOpen ?? internalOpen;
  const setOpen = (nextOpen: boolean) => {
    if (controlledOpen === undefined) setInternalOpen(nextOpen);
    onOpenChange?.(nextOpen);
  };
  const [activeTab, setActiveTab] = React.useState<'structure' | 'discount' | 'transport'>(initialTab);
  const [isProcessing, setIsProcessing] = React.useState(false);

  // Filter criteria
  const [selectedClassId, setSelectedClassId] = React.useState<string>('all');
  const [selectedSection, setSelectedSection] = React.useState<string>('all');
  const [selectedStudentType, setSelectedStudentType] = React.useState<string>('all');
  const [searchQuery, setSearchQuery] = React.useState<string>('');

  // Selected student IDs for bulk action
  const [selectedStudentIds, setSelectedStudentIds] = React.useState<Set<string>>(new Set());

  // Structure form state
  const [targetStructureId, setTargetStructureId] = React.useState<string>('');

  // Discount form state
  const [targetDiscountId, setTargetDiscountId] = React.useState<string>('');
  const [isCustomDiscount, setIsCustomDiscount] = React.useState<boolean>(false);
  const [customDiscountName, setCustomDiscountName] = React.useState<string>('Special Concession');
  const [customDiscountType, setCustomDiscountType] = React.useState<'Percentage' | 'Fixed'>('Percentage');
  const [customDiscountValue, setCustomDiscountValue] = React.useState<number>(10);

  // Transport form state
  const [targetRouteId, setTargetRouteId] = React.useState<string>('');
  const [targetTripType, setTargetTripType] = React.useState<'Both Sides' | 'One Side'>('Both Sides');
  const [transportFare, setTransportFare] = React.useState<number>(0);
  const [targetVehicleNo, setTargetVehicleNo] = React.useState<string>('');

  // Auto-populate fare when route changes
  React.useEffect(() => {
    if (!targetRouteId) return;
    const route = transportRoutes?.find(r => r.id === targetRouteId);
    if (route) {
      const fare = targetTripType === 'One Side' ? (route.fareOneSide || 0) : (route.fareTwoSide || 0);
      setTransportFare(fare);
      setTargetVehicleNo(route.vehicleRegistration || '');
    }
  }, [targetRouteId, targetTripType, transportRoutes]);

  // Unique sections across current classes
  const availableSections = React.useMemo(() => {
    const set = new Set<string>();
    (students || []).forEach(s => {
      if (s.section && (selectedClassId === 'all' || s.classId === selectedClassId)) {
        set.add(s.section);
      }
    });
    return Array.from(set).sort();
  }, [students, selectedClassId]);

  // Filtered student list
  const filteredStudents = React.useMemo(() => {
    let list = [...(students || [])];
    if (selectedClassId !== 'all') {
      list = list.filter(s => s.classId === selectedClassId);
    }
    if (selectedSection !== 'all') {
      list = list.filter(s => s.section === selectedSection);
    }
    if (selectedStudentType !== 'all') {
      list = list.filter(s => s.studentType === selectedStudentType);
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter(s =>
        s.name.toLowerCase().includes(q) ||
        s.admissionNo.toLowerCase().includes(q) ||
        (s.fatherName && s.fatherName.toLowerCase().includes(q))
      );
    }
    return list.sort((a, b) => a.name.localeCompare(b.name));
  }, [students, selectedClassId, selectedSection, selectedStudentType, searchQuery]);

  // Selection handlers
  const handleToggleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedStudentIds(new Set(filteredStudents.map(s => s.id)));
    } else {
      setSelectedStudentIds(new Set());
    }
  };

  const handleToggleStudent = (studentId: string, checked: boolean) => {
    const next = new Set(selectedStudentIds);
    if (checked) {
      next.add(studentId);
    } else {
      next.delete(studentId);
    }
    setSelectedStudentIds(next);
  };

  const isAllSelected = filteredStudents.length > 0 && filteredStudents.every(s => selectedStudentIds.has(s.id));
  const isSomeSelected = filteredStudents.some(s => selectedStudentIds.has(s.id)) && !isAllSelected;

  // 1. BULK APPLY FEE STRUCTURE
  const handleApplyFeeStructure = async () => {
    if (selectedStudentIds.size === 0) {
      toast({ variant: 'destructive', title: 'No Students Selected', description: 'Please select at least one student.' });
      return;
    }
    if (!targetStructureId) {
      toast({ variant: 'destructive', title: 'No Structure Selected', description: 'Please choose a Fee Structure to apply.' });
      return;
    }

    const structure = feeStructures?.find(fs => fs.id === targetStructureId);
    const targetClassName = classFees?.find(cf => cf.id === structure?.classId)?.name || 'Standard';
    const structureName = structure?.name || `${targetClassName} (${structure?.section || 'All'})`;

    setIsProcessing(true);
    try {
      const updates = Array.from(selectedStudentIds).map(id => ({
        id,
        data: {
          feeStructureId: targetStructureId,
          feeStructureName: structureName,
        }
      }));

      await updateStudentsBatch(updates);

      toast({
        title: 'Fee Structure Applied Successfully 🟢',
        description: `Applied fee structure '${structureName}' to ${updates.length} students.`,
      });
      setSelectedStudentIds(new Set());
    } catch (err: unknown) {
      toast({ variant: 'destructive', title: 'Update Failed', description: (err instanceof Error ? err.message : String(err)) });
    } finally {
      setIsProcessing(false);
    }
  };

  // BULK REMOVE FEE STRUCTURE
  const handleRemoveFeeStructure = async () => {
    if (selectedStudentIds.size === 0) {
      toast({ variant: 'destructive', title: 'No Students Selected', description: 'Select students to reset structure.' });
      return;
    }

    setIsProcessing(true);
    try {
      const updates = Array.from(selectedStudentIds).map(id => ({
        id,
        data: {
          feeStructureId: '',
          feeStructureName: '',
        }
      }));

      await updateStudentsBatch(updates);
      toast({
        title: 'Fee Structure Reset',
        description: `Reset fee structure mapping for ${updates.length} students.`,
      });
      setSelectedStudentIds(new Set());
    } catch (err: unknown) {
      toast({ variant: 'destructive', title: 'Reset Failed', description: (err instanceof Error ? err.message : String(err)) });
    } finally {
      setIsProcessing(false);
    }
  };

  // 2. BULK APPLY DISCOUNTS / CONCESSIONS
  const handleApplyDiscount = async () => {
    if (selectedStudentIds.size === 0) {
      toast({ variant: 'destructive', title: 'No Students Selected', description: 'Please select at least one student.' });
      return;
    }

    let discountId = '';
    let discountName = '';
    let discountType: 'Percentage' | 'Fixed' = 'Percentage';
    let discountValue = 0;

    if (isCustomDiscount) {
      if (!customDiscountName || customDiscountValue <= 0) {
        toast({ variant: 'destructive', title: 'Invalid Discount', description: 'Provide a valid discount name and value.' });
        return;
      }
      discountId = `custom_${Date.now()}`;
      discountName = customDiscountName;
      discountType = customDiscountType;
      discountValue = Number(customDiscountValue);
    } else {
      if (!targetDiscountId) {
        toast({ variant: 'destructive', title: 'No Discount Selected', description: 'Choose an existing discount or define a custom one.' });
        return;
      }
      const disc = feeDiscounts?.find(d => d.id === targetDiscountId);
      if (!disc) return;
      discountId = disc.id;
      discountName = disc.name;
      discountType = disc.discountType;
      discountValue = disc.value;
    }

    setIsProcessing(true);
    try {
      const updates = Array.from(selectedStudentIds).map(id => ({
        id,
        data: {
          discountId,
          discountName,
          discountType,
          discountValue,
        }
      }));

      await updateStudentsBatch(updates);

      toast({
        title: 'Discount Applied 🟢',
        description: `Applied '${discountName}' (${discountValue}${discountType === 'Percentage' ? '%' : ' INR'}) to ${updates.length} students.`,
      });
      setSelectedStudentIds(new Set());
    } catch (err: unknown) {
      toast({ variant: 'destructive', title: 'Discount Application Failed', description: (err instanceof Error ? err.message : String(err)) });
    } finally {
      setIsProcessing(false);
    }
  };

  // BULK REMOVE DISCOUNT
  const handleRemoveDiscount = async () => {
    if (selectedStudentIds.size === 0) {
      toast({ variant: 'destructive', title: 'No Students Selected', description: 'Select students to remove discounts.' });
      return;
    }

    setIsProcessing(true);
    try {
      const updates = Array.from(selectedStudentIds).map(id => ({
        id,
        data: {
          discountId: '',
          discountName: '',
          discountType: 'Percentage' as const,
          discountValue: 0,
        }
      }));

      await updateStudentsBatch(updates);
      toast({
        title: 'Discounts Cleared',
        description: `Cleared discount allocations from ${updates.length} students.`,
      });
      setSelectedStudentIds(new Set());
    } catch (err: unknown) {
      toast({ variant: 'destructive', title: 'Clear Failed', description: (err instanceof Error ? err.message : String(err)) });
    } finally {
      setIsProcessing(false);
    }
  };

  // 3. BULK APPLY TRANSPORT ROUTE
  const handleApplyTransport = async () => {
    if (selectedStudentIds.size === 0) {
      toast({ variant: 'destructive', title: 'No Students Selected', description: 'Please select at least one student.' });
      return;
    }
    if (!targetRouteId) {
      toast({ variant: 'destructive', title: 'No Route Selected', description: 'Please select a Transport Route.' });
      return;
    }

    const route = transportRoutes?.find(r => r.id === targetRouteId);
    if (!route) return;

    setIsProcessing(true);
    try {
      const updates = Array.from(selectedStudentIds).map(id => ({
        id,
        data: {
          transportEnrolled: true,
          transportRouteId: route.id,
          transportRouteName: route.routeName,
          transportVehicleId: route.vehicleId || '',
          transportVehicleNo: targetVehicleNo || route.vehicleRegistration || '',
          transportTripType: targetTripType,
          transportFare: Number(transportFare) || 0,
          transportDriverContact: route.driverPhone || '',
        }
      }));

      await updateStudentsBatch(updates);

      toast({
        title: 'Transport Route Assigned 🚌',
        description: `Assigned route '${route.routeName}' (${targetTripType}, ₹${transportFare}/mo) to ${updates.length} students.`,
      });
      setSelectedStudentIds(new Set());
    } catch (err: unknown) {
      toast({ variant: 'destructive', title: 'Transport Assignment Failed', description: (err instanceof Error ? err.message : String(err)) });
    } finally {
      setIsProcessing(false);
    }
  };

  // BULK UNENROLL TRANSPORT
  const handleUnenrollTransport = async () => {
    if (selectedStudentIds.size === 0) {
      toast({ variant: 'destructive', title: 'No Students Selected', description: 'Select students to unenroll from transport.' });
      return;
    }

    setIsProcessing(true);
    try {
      const updates = Array.from(selectedStudentIds).map(id => ({
        id,
        data: {
          transportEnrolled: false,
          transportRouteId: '',
          transportRouteName: '',
          transportVehicleId: '',
          transportVehicleNo: '',
          transportFare: 0,
        }
      }));

      await updateStudentsBatch(updates);
      toast({
        title: 'Transport Unenrolled',
        description: `Unenrolled ${updates.length} students from transport service.`,
      });
      setSelectedStudentIds(new Set());
    } catch (err: unknown) {
      toast({ variant: 'destructive', title: 'Unenroll Failed', description: (err instanceof Error ? err.message : String(err)) });
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {!hideTrigger && (
        <DialogTrigger asChild>
          {trigger ? (
            trigger
          ) : (
            <Button
              className="rounded-2xl font-black shadow-md bg-gradient-to-r from-indigo-600 via-purple-600 to-indigo-700 hover:from-indigo-700 hover:to-indigo-800 text-white gap-2 h-11 px-5"
            >
              <Layers className="h-4 w-4" />
              <span>Bulk Allocation Hub</span>
            </Button>
          )}
        </DialogTrigger>
      )}

      <DialogContent className="sm:max-w-[95vw] w-full max-h-[92vh] overflow-hidden flex flex-col p-0 rounded-[2rem] border-none shadow-2xl text-slate-900 bg-white">
        {/* Header */}
        <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white p-6 sm:p-8 shrink-0 relative overflow-hidden">
          <div className="absolute top-0 right-0 w-80 h-80 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />
          <div className="relative z-10 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-indigo-400 font-black uppercase tracking-[0.2em] text-[10px]">
                <ShieldCheck className="h-3.5 w-3.5" />
                Institutional Registry Operations
              </div>
              <DialogTitle className="text-2xl sm:text-3xl font-black text-white">
                Bulk Allocation & Configuration Desk
              </DialogTitle>
              <DialogDescription className="text-slate-300 text-xs font-medium">
                Mass-assign Fee Structures, Concessions & Waivers, or Transport Routes across classes and selected student rosters in 1 click.
              </DialogDescription>
            </div>

            <div className="flex items-center gap-3">
              <Badge variant="outline" className="border-indigo-400/40 text-indigo-200 bg-indigo-900/40 font-mono text-xs px-3 py-1">
                Selected: <span className="font-black text-white ml-1.5">{selectedStudentIds.size}</span> / {filteredStudents.length}
              </Badge>
            </div>
          </div>
        </div>

        {/* Tab Selection */}
        <div className="border-b border-slate-100 bg-slate-50/80 px-6 py-2 shrink-0">
          <Tabs value={activeTab} onValueChange={(v: any) => setActiveTab(v)} className="w-full">
            <TabsList className="bg-white border border-slate-200/80 p-1 rounded-2xl shadow-sm inline-flex gap-1 h-auto">
              <TabsTrigger 
                value="structure" 
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl font-black text-xs uppercase tracking-wider data-[state=active]:bg-indigo-600 data-[state=active]:text-white transition-all"
              >
                <Layers className="h-3.5 w-3.5" />
                <span>1. Fee Structure</span>
              </TabsTrigger>
              <TabsTrigger 
                value="discount" 
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl font-black text-xs uppercase tracking-wider data-[state=active]:bg-indigo-600 data-[state=active]:text-white transition-all"
              >
                <TicketPercent className="h-3.5 w-3.5" />
                <span>2. Discounts & Concessions</span>
              </TabsTrigger>
              <TabsTrigger 
                value="transport" 
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl font-black text-xs uppercase tracking-wider data-[state=active]:bg-indigo-600 data-[state=active]:text-white transition-all"
              >
                <Bus className="h-3.5 w-3.5" />
                <span>3. Transport Route</span>
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>

        {/* Body Container: Split into Config Controls (Top/Left) + Filtered Student Roster (Bottom/Right) */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Action Configuration Card */}
          <div className="bg-slate-50 border border-slate-200/80 rounded-3xl p-5 shadow-sm space-y-4">
            {/* TAB 1: FEE STRUCTURE CONFIG */}
            {activeTab === 'structure' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="h-8 w-8 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center font-black">
                      <Layers className="h-4 w-4" />
                    </div>
                    <div>
                      <h4 className="text-sm font-black text-slate-900">Select Target Fee Structure Template</h4>
                      <p className="text-[11px] text-slate-500">Pick a registered fee structure to assign to all selected students.</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button 
                      size="sm" 
                      variant="outline" 
                      onClick={handleRemoveFeeStructure} 
                      disabled={isProcessing || selectedStudentIds.size === 0}
                      className="h-9 rounded-xl font-bold text-xs text-rose-700 border-rose-200 hover:bg-rose-50"
                    >
                      <XCircle className="h-3.5 w-3.5 mr-1" /> Reset / Clear Structure
                    </Button>
                    <Button 
                      size="sm" 
                      onClick={handleApplyFeeStructure} 
                      disabled={isProcessing || selectedStudentIds.size === 0 || !targetStructureId}
                      className="h-9 rounded-xl font-black text-xs uppercase tracking-wider bg-indigo-600 hover:bg-indigo-700 text-white shadow-md gap-1.5"
                    >
                      {isProcessing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                      Apply Structure to ({selectedStudentIds.size}) Students
                    </Button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 pt-1">
                  <div>
                    <Label className="text-[10px] font-black uppercase text-slate-500 mb-1 block">Fee Structure*</Label>
                    <Select value={targetStructureId} onValueChange={setTargetStructureId}>
                      <SelectTrigger className="h-11 rounded-xl bg-white border-slate-200 text-xs font-bold text-slate-800">
                        <SelectValue placeholder="Choose fee structure..." />
                      </SelectTrigger>
                      <SelectContent className="rounded-xl">
                        {(feeStructures || []).length === 0 ? (
                          <SelectItem value="none" disabled>No fee structures configured</SelectItem>
                        ) : (
                          (feeStructures || []).map(fs => {
                            const className = classFees?.find(cf => cf.id === fs.classId)?.name || 'Standard';
                            const headsCount = fs.heads?.length || 0;
                            return (
                              <SelectItem key={fs.id} value={fs.id} className="text-xs font-medium">
                                <span className="font-bold">{fs.name || `${className} - ${fs.section || 'All'}`}</span>
                                <span className="text-slate-400 ml-2">({headsCount} heads, {fs.studentCategory || 'Regular'})</span>
                              </SelectItem>
                            );
                          })
                        )}
                      </SelectContent>
                    </Select>
                  </div>

                  {targetStructureId && (
                    <div className="md:col-span-2 bg-white rounded-2xl p-3 border border-slate-200/80 flex flex-wrap items-center gap-2">
                      <span className="text-[10px] font-black uppercase text-indigo-700">Applied Heads Preview:</span>
                      {(() => {
                        const s = feeStructures?.find(x => x.id === targetStructureId);
                        if (!s || !s.heads?.length) return <span className="text-xs text-slate-400">No heads</span>;
                        return s.heads.slice(0, 6).map((h, i) => (
                          <Badge key={i} variant="outline" className="text-[10px] font-bold border-indigo-100 bg-indigo-50/50 text-indigo-800">
                            {h.name}
                          </Badge>
                        ));
                      })()}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB 2: DISCOUNTS & CONCESSIONS CONFIG */}
            {activeTab === 'discount' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="h-8 w-8 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center font-black">
                      <TicketPercent className="h-4 w-4" />
                    </div>
                    <div>
                      <h4 className="text-sm font-black text-slate-900">Select Concession / Waiver Rule</h4>
                      <p className="text-[11px] text-slate-500">Apply standard or custom concessions directly to selected students.</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button 
                      size="sm" 
                      variant="outline" 
                      onClick={handleRemoveDiscount} 
                      disabled={isProcessing || selectedStudentIds.size === 0}
                      className="h-9 rounded-xl font-bold text-xs text-rose-700 border-rose-200 hover:bg-rose-50"
                    >
                      <XCircle className="h-3.5 w-3.5 mr-1" /> Clear Discounts
                    </Button>
                    <Button 
                      size="sm" 
                      onClick={handleApplyDiscount} 
                      disabled={isProcessing || selectedStudentIds.size === 0}
                      className="h-9 rounded-xl font-black text-xs uppercase tracking-wider bg-emerald-600 hover:bg-emerald-700 text-white shadow-md gap-1.5"
                    >
                      {isProcessing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                      Apply Discount to ({selectedStudentIds.size}) Students
                    </Button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <Label className="text-[10px] font-black uppercase text-slate-500">Discount Source</Label>
                      <button
                        type="button"
                        onClick={() => setIsCustomDiscount(!isCustomDiscount)}
                        className="text-[10px] font-black text-indigo-600 hover:underline"
                      >
                        {isCustomDiscount ? 'Use Standard Rule' : '+ Create Custom'}
                      </button>
                    </div>

                    {!isCustomDiscount ? (
                      <Select value={targetDiscountId} onValueChange={setTargetDiscountId}>
                        <SelectTrigger className="h-11 rounded-xl bg-white border-slate-200 text-xs font-bold text-slate-800">
                          <SelectValue placeholder="Select discount rule..." />
                        </SelectTrigger>
                        <SelectContent className="rounded-xl">
                          {(feeDiscounts || []).length === 0 ? (
                            <SelectItem value="none" disabled>No discounts configured</SelectItem>
                          ) : (
                            (feeDiscounts || []).map(d => (
                              <SelectItem key={d.id} value={d.id} className="text-xs font-medium">
                                <span className="font-bold">{d.name}</span>
                                <span className="text-emerald-600 font-bold ml-2">({d.value}{d.discountType === 'Percentage' ? '%' : ' INR'})</span>
                              </SelectItem>
                            ))
                          )}
                        </SelectContent>
                      </Select>
                    ) : (
                      <Input
                        placeholder="Discount Name (e.g. Sibling Concession)"
                        value={customDiscountName}
                        onChange={e => setCustomDiscountName(e.target.value)}
                        className="h-11 rounded-xl bg-white border-slate-200 text-xs font-bold text-slate-800"
                      />
                    )}
                  </div>

                  {isCustomDiscount && (
                    <>
                      <div>
                        <Label className="text-[10px] font-black uppercase text-slate-500 mb-1 block">Discount Type</Label>
                        <Select value={customDiscountType} onValueChange={(v: any) => setCustomDiscountType(v)}>
                          <SelectTrigger className="h-11 rounded-xl bg-white border-slate-200 text-xs font-bold text-slate-800">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent className="rounded-xl">
                            <SelectItem value="Percentage">Percentage (%)</SelectItem>
                            <SelectItem value="Fixed">Flat Amount (INR)</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      <div>
                        <Label className="text-[10px] font-black uppercase text-slate-500 mb-1 block">Value</Label>
                        <Input
                          type="number"
                          placeholder="e.g. 15"
                          value={customDiscountValue}
                          onChange={e => setCustomDiscountValue(Number(e.target.value))}
                          className="h-11 rounded-xl bg-white border-slate-200 text-xs font-bold text-slate-800"
                        />
                      </div>
                    </>
                  )}
                </div>
              </div>
            )}

            {/* TAB 3: TRANSPORT ROUTE CONFIG */}
            {activeTab === 'transport' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="h-8 w-8 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center font-black">
                      <Bus className="h-4 w-4" />
                    </div>
                    <div>
                      <h4 className="text-sm font-black text-slate-900">Assign Institutional Transport Route</h4>
                      <p className="text-[11px] text-slate-500">Bulk enroll students onto van/bus routes and set monthly fares.</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button 
                      size="sm" 
                      variant="outline" 
                      onClick={handleUnenrollTransport} 
                      disabled={isProcessing || selectedStudentIds.size === 0}
                      className="h-9 rounded-xl font-bold text-xs text-rose-700 border-rose-200 hover:bg-rose-50"
                    >
                      <XCircle className="h-3.5 w-3.5 mr-1" /> Unenroll Transport
                    </Button>
                    <Button 
                      size="sm" 
                      onClick={handleApplyTransport} 
                      disabled={isProcessing || selectedStudentIds.size === 0 || !targetRouteId}
                      className="h-9 rounded-xl font-black text-xs uppercase tracking-wider bg-blue-600 hover:bg-blue-700 text-white shadow-md gap-1.5"
                    >
                      {isProcessing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                      Assign Route to ({selectedStudentIds.size}) Students
                    </Button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-4 gap-4 pt-1">
                  <div>
                    <Label className="text-[10px] font-black uppercase text-slate-500 mb-1 block">Transport Route*</Label>
                    <Select value={targetRouteId} onValueChange={setTargetRouteId}>
                      <SelectTrigger className="h-11 rounded-xl bg-white border-slate-200 text-xs font-bold text-slate-800">
                        <SelectValue placeholder="Choose Route..." />
                      </SelectTrigger>
                      <SelectContent className="rounded-xl">
                        {(transportRoutes || []).length === 0 ? (
                          <SelectItem value="none" disabled>No transport routes configured</SelectItem>
                        ) : (
                          (transportRoutes || []).map(r => (
                            <SelectItem key={r.id} value={r.id} className="text-xs font-medium">
                              <span className="font-bold">{r.routeName}</span>
                              <span className="text-slate-400 ml-2">({r.source} → {r.destination})</span>
                            </SelectItem>
                          ))
                        )}
                      </SelectContent>
                    </Select>
                  </div>

                  <div>
                    <Label className="text-[10px] font-black uppercase text-slate-500 mb-1 block">Trip Type</Label>
                    <Select value={targetTripType} onValueChange={(v: any) => setTargetTripType(v)}>
                      <SelectTrigger className="h-11 rounded-xl bg-white border-slate-200 text-xs font-bold text-slate-800">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="rounded-xl">
                        <SelectItem value="Both Sides">Both Sides (Round Trip)</SelectItem>
                        <SelectItem value="One Side">One Side Only</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div>
                    <Label className="text-[10px] font-black uppercase text-slate-500 mb-1 block">Monthly Fare (INR)</Label>
                    <Input
                      type="number"
                      placeholder="e.g. 1200"
                      value={transportFare}
                      onChange={e => setTransportFare(Number(e.target.value))}
                      className="h-11 rounded-xl bg-white border-slate-200 text-xs font-bold text-slate-800"
                    />
                  </div>

                  <div>
                    <Label className="text-[10px] font-black uppercase text-slate-500 mb-1 block">Vehicle Reg. No.</Label>
                    <Input
                      placeholder="e.g. PB11-AB-1234"
                      value={targetVehicleNo}
                      onChange={e => setTargetVehicleNo(e.target.value)}
                      className="h-11 rounded-xl bg-white border-slate-200 text-xs font-bold text-slate-800"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Student Selection Section */}
          <div className="bg-white border border-slate-200/80 rounded-3xl p-5 shadow-sm space-y-4">
            {/* Filter Toolbar */}
            <div className="flex flex-col md:flex-row items-center justify-between gap-4">
              <div className="relative w-full md:w-80">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <Input
                  placeholder="Filter student by name, admission no..."
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  className="pl-10 h-10 rounded-xl bg-slate-50 border-slate-200 text-xs font-medium text-slate-900"
                />
              </div>

              <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
                {/* Class */}
                <Select value={selectedClassId} onValueChange={setSelectedClassId}>
                  <SelectTrigger className="h-10 rounded-xl bg-slate-50 border-slate-200 text-xs font-bold text-slate-700 min-w-[130px]">
                    <SelectValue placeholder="Class" />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl">
                    <SelectItem value="all">All Classes</SelectItem>
                    {(classFees || []).map(cf => (
                      <SelectItem key={cf.id} value={cf.id} className="text-xs font-medium">{cf.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                {/* Section */}
                <Select value={selectedSection} onValueChange={setSelectedSection}>
                  <SelectTrigger className="h-10 rounded-xl bg-slate-50 border-slate-200 text-xs font-bold text-slate-700 min-w-[110px]">
                    <SelectValue placeholder="Section" />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl">
                    <SelectItem value="all">All Sections</SelectItem>
                    {availableSections.map(sec => (
                      <SelectItem key={sec} value={sec} className="text-xs font-medium">Sec {sec}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                {/* Student Type */}
                <Select value={selectedStudentType} onValueChange={setSelectedStudentType}>
                  <SelectTrigger className="h-10 rounded-xl bg-slate-50 border-slate-200 text-xs font-bold text-slate-700 min-w-[110px]">
                    <SelectValue placeholder="Type" />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl">
                    <SelectItem value="all">All Types</SelectItem>
                    <SelectItem value="Regular">Regular</SelectItem>
                    <SelectItem value="New">New Admission</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Quick action bar */}
            <div className="flex items-center justify-between bg-slate-50 rounded-2xl px-4 py-2 border border-slate-100 text-xs font-medium text-slate-600">
              <div className="flex items-center gap-3">
                <Checkbox 
                  checked={isAllSelected || (isSomeSelected ? 'indeterminate' : false)} 
                  onCheckedChange={handleToggleSelectAll} 
                  id="select-all-students"
                  className="rounded-md"
                />
                <label htmlFor="select-all-students" className="font-bold text-slate-900 cursor-pointer text-xs">
                  Select All Filtered ({filteredStudents.length})
                </label>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-[11px] text-slate-500">
                  {selectedStudentIds.size} of {filteredStudents.length} selected
                </span>
                {selectedStudentIds.size > 0 && (
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    onClick={() => setSelectedStudentIds(new Set())}
                    className="h-7 text-[10px] font-black text-slate-500 hover:text-slate-900"
                  >
                    Clear Selection
                  </Button>
                )}
              </div>
            </div>

            {/* Roster Table */}
            <div className="rounded-2xl border border-slate-100 overflow-hidden">
              <ScrollArea className="h-[360px]">
                <Table>
                  <TableHeader className="bg-slate-50 border-b border-slate-100 sticky top-0 z-10">
                    <TableRow className="border-none text-slate-500">
                      <TableHead className="w-12 pl-4">
                        <Checkbox 
                          checked={isAllSelected} 
                          onCheckedChange={handleToggleSelectAll} 
                          className="rounded-md"
                        />
                      </TableHead>
                      <TableHead className="text-[10px] font-black uppercase">Adm No</TableHead>
                      <TableHead className="text-[10px] font-black uppercase">Student Name</TableHead>
                      <TableHead className="text-[10px] font-black uppercase">Class</TableHead>
                      <TableHead className="text-[10px] font-black uppercase">Category</TableHead>
                      <TableHead className="text-[10px] font-black uppercase">Current Fee Structure</TableHead>
                      <TableHead className="text-[10px] font-black uppercase">Discount</TableHead>
                      <TableHead className="text-[10px] font-black uppercase pr-4">Transport</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredStudents.length > 0 ? (
                      filteredStudents.map(student => {
                        const isChecked = selectedStudentIds.has(student.id);
                        const className = classFees?.find(c => c.id === student.classId)?.name || 'N/A';
                        
                        return (
                          <TableRow 
                            key={student.id} 
                            onClick={() => handleToggleStudent(student.id, !isChecked)}
                            className={`border-b border-slate-100 cursor-pointer transition-colors ${
                              isChecked ? 'bg-indigo-50/50 hover:bg-indigo-50' : 'hover:bg-slate-50/60'
                            }`}
                          >
                            <TableCell className="pl-4 py-3" onClick={e => e.stopPropagation()}>
                              <Checkbox 
                                checked={isChecked} 
                                onCheckedChange={(v) => handleToggleStudent(student.id, !!v)} 
                                className="rounded-md"
                              />
                            </TableCell>
                            <TableCell className="font-mono text-xs font-black text-indigo-600">
                              {student.admissionNo}
                            </TableCell>
                            <TableCell>
                              <div className="font-black text-xs text-slate-900">{student.name}</div>
                              <div className="text-[10px] text-slate-400">S/O {student.fatherName || 'Guardian'}</div>
                            </TableCell>
                            <TableCell>
                              <Badge variant="outline" className="text-[10px] font-bold border-slate-200">
                                {className} - {student.section || 'A'}
                              </Badge>
                            </TableCell>
                            <TableCell>
                              <Badge 
                                variant={student.studentType === 'New' ? 'default' : 'secondary'}
                                className={student.studentType === 'New' ? "text-[9px] font-black bg-orange-500 text-white" : "text-[9px] font-black bg-slate-100 text-slate-700"}
                              >
                                {student.studentType || 'Regular'}
                              </Badge>
                            </TableCell>
                            <TableCell>
                              {student.feeStructureName || student.feeStructureId ? (
                                <Badge variant="outline" className="text-[10px] font-bold border-indigo-200 text-indigo-700 bg-indigo-50">
                                  {student.feeStructureName || 'Assigned'}
                                </Badge>
                              ) : (
                                <span className="text-[11px] text-slate-400">Default Class Structure</span>
                              )}
                            </TableCell>
                            <TableCell>
                              {student.discountName || student.discountValue ? (
                                <Badge variant="outline" className="text-[10px] font-bold border-emerald-200 text-emerald-700 bg-emerald-50">
                                  {student.discountName || 'Concession'} ({student.discountValue}{student.discountType === 'Percentage' ? '%' : '₹'})
                                </Badge>
                              ) : (
                                <span className="text-[11px] text-slate-400">—</span>
                              )}
                            </TableCell>
                            <TableCell className="pr-4">
                              {student.transportEnrolled || student.transportRouteName ? (
                                <Badge variant="outline" className="text-[10px] font-bold border-blue-200 text-blue-700 bg-blue-50">
                                  {student.transportRouteName || 'Enrolled'} (₹{student.transportFare || 0})
                                </Badge>
                              ) : (
                                <span className="text-[11px] text-slate-400">Not Enrolled</span>
                              )}
                            </TableCell>
                          </TableRow>
                        );
                      })
                    ) : (
                      <TableRow>
                        <TableCell colSpan={8} className="h-32 text-center text-slate-400 text-xs">
                          No students found matching current filters.
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </ScrollArea>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="bg-slate-50 border-t border-slate-200/80 px-6 py-4 flex items-center justify-between shrink-0">
          <div className="text-xs text-slate-500 font-medium">
            <span className="font-black text-slate-900">{selectedStudentIds.size}</span> students targeted for {activeTab} update
          </div>
          <div className="flex items-center gap-3">
            <Button variant="outline" onClick={() => setOpen(false)} className="rounded-xl font-bold h-10 px-5">
              Close
            </Button>
            {activeTab === 'structure' && (
              <Button 
                onClick={handleApplyFeeStructure} 
                disabled={isProcessing || selectedStudentIds.size === 0 || !targetStructureId}
                className="rounded-xl font-black bg-indigo-600 hover:bg-indigo-700 text-white h-10 px-6 shadow-md"
              >
                {isProcessing ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Confirm & Apply Structure'}
              </Button>
            )}
            {activeTab === 'discount' && (
              <Button 
                onClick={handleApplyDiscount} 
                disabled={isProcessing || selectedStudentIds.size === 0}
                className="rounded-xl font-black bg-emerald-600 hover:bg-emerald-700 text-white h-10 px-6 shadow-md"
              >
                {isProcessing ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Confirm & Apply Concession'}
              </Button>
            )}
            {activeTab === 'transport' && (
              <Button 
                onClick={handleApplyTransport} 
                disabled={isProcessing || selectedStudentIds.size === 0 || !targetRouteId}
                className="rounded-xl font-black bg-blue-600 hover:bg-blue-700 text-white h-10 px-6 shadow-md"
              >
                {isProcessing ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Confirm & Assign Transport'}
              </Button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
