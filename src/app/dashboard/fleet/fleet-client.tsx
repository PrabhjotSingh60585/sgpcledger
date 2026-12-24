'use client';

import * as React from 'react';
import { useSearchParams } from 'next/navigation';
import { useData } from '@/context/data-context';
import { useDesktopCommandHandlers } from '@/lib/desktop-command-engine';
import { useFirestore } from '@/firebase/provider';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { VehicleLogbookWorkspace } from './components/vehicle-logbook-workspace';
import { TransportFinanceWorkspace } from './components/transport-finance-workspace';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Checkbox } from '@/components/ui/checkbox';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { format } from 'date-fns';
import {
  Truck,
  Fuel,
  Wrench,
  Plus,
  Search,
  FileDown,
  AlertTriangle,
  CheckCircle2,
  Calendar,
  Gauge,
  Car,
  ShieldCheck,
  Phone,
  Clock,
  Coins,
  Pencil,
  Trash2,
  Settings2,
  FileText,
  Route,
  Navigation,
  Users,
  MapPin,
  Check,
  FileSpreadsheet,
  ArrowRightLeft,
  Sparkles,
  Bus,
  RefreshCw
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import 'jspdf-autotable';
import '@/lib/pdf/autotable-compat';
import * as XLSX from 'xlsx';
import { generateSecurePdf } from '@/lib/secure-export';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { Vehicle, FuelLog, VehicleMaintenance, TransportRoute, Student } from '@/lib/types';
import { inrWholeFormatter as currencyFormatter } from '@/lib/indian-number-formatters';


/**
 * A student is on transport only while `transportEnrolled` is not explicitly false.
 * Legacy records can still carry a route name after a removal, so the explicit
 * flag wins over leftover fare/route fields.
 */
const hasActiveTransport = (s: Student) =>
  s.transportEnrolled === false
    ? false
    : Boolean(s.transportEnrolled || (s.transportFare && s.transportFare > 0) || s.transportRouteId);

export function FleetClient() {
  const {
    vehicles,
    fuelLogs,
    vehicleMaintenances,
    transportRoutes,
    students,
    studentReceipts,
    classFees,
    addVehicle,
    updateVehicle,
    deleteVehicle,
    addFuelLog,
    deleteFuelLog,
    addVehicleMaintenance,
    updateVehicleMaintenance,
    addTransportRoute,
    updateTransportRoute,
    deleteTransportRoute,
    assignStudentTransport,
    currentUser,
    currentUserProfile,
    currentBranchId,
    parties
  } = useData();

  const vendors = React.useMemo(() => (parties || []).filter(p => p.type === 'Vendor'), [parties]);

  const db = useFirestore();
  const { toast } = useToast();
  const searchParams = useSearchParams();

  const [activeTab, setActiveTab] = React.useState(() => searchParams?.get('tab') || 'vehicles');

  React.useEffect(() => {
    const tabParam = searchParams?.get('tab');
    if (tabParam && ['vehicles', 'routes', 'private_vans', 'allocator', 'fuel', 'maintenance', 'logbook_registers', 'finance_viability'].includes(tabParam)) {
      setActiveTab(tabParam);
    }
  }, [searchParams]);

  useDesktopCommandHandlers({
    op6: () => setActiveTab('logbook_registers'),
    op7: () => setActiveTab('logbook_registers'),
    op8: () => setActiveTab('allocator'),
    op9: () => setActiveTab('finance_viability'),
  }, []);
  const [searchQuery, setSearchQuery] = React.useState('');
  const [vehicleTypeFilter, setVehicleTypeFilter] = React.useState<string>('All');
  const [vehicleStatusFilter, setVehicleStatusFilter] = React.useState<string>('All');
  const [ownershipFilter, setOwnershipFilter] = React.useState<'All' | 'Institutional' | 'Private Van'>('All');
  const [vendorFilter, setVendorFilter] = React.useState<string>('All');

  // Dialog States - Vehicle
  const [isAddVehicleOpen, setIsAddVehicleOpen] = React.useState(false);
  const [isEditVehicleOpen, setIsEditVehicleOpen] = React.useState(false);
  const [editingVehicle, setEditingVehicle] = React.useState<Vehicle | null>(null);
  const [vehicleToDelete, setVehicleToDelete] = React.useState<Vehicle | null>(null);
  const [isDeleteAlertOpen, setIsDeleteAlertOpen] = React.useState(false);

  // Vehicle Form State
  const [registrationNumber, setRegistrationNumber] = React.useState('');
  const [makeModel, setMakeModel] = React.useState('');
  const [vehicleType, setVehicleType] = React.useState<'Bus' | 'Ambulance' | 'Seva Van' | 'Tractor' | 'Car' | 'Truck' | 'Other'>('Bus');
  const [capacity, setCapacity] = React.useState<number>(32);
  const [driverName, setDriverName] = React.useState('');
  const [driverPhone, setDriverPhone] = React.useState('');
  const [driverAadhar, setDriverAadhar] = React.useState('');
  const [vehicleOwnership, setVehicleOwnership] = React.useState<'Institutional' | 'Private Van'>('Institutional');
  const [vendorId, setVendorId] = React.useState<string>('none');
  const [isMultiVehicleMode, setIsMultiVehicleMode] = React.useState<boolean>(false);
  const [multiVehiclesInput, setMultiVehiclesInput] = React.useState<string>('');
  const [monthlyContractAmount, setMonthlyContractAmount] = React.useState<number>(0);
  const [initialOdometer, setInitialOdometer] = React.useState<number>(15000);
  const [insuranceExpiry, setInsuranceExpiry] = React.useState('');
  const [fitnessExpiry, setFitnessExpiry] = React.useState('');
  const [pollutionExpiry, setPollutionExpiry] = React.useState('');
  const [vehicleStatus, setVehicleStatus] = React.useState<'Active' | 'Under Maintenance' | 'Decommissioned'>('Active');
  const [vehicleNotes, setVehicleNotes] = React.useState('');

  // Dialog States - Routes
  const [isAddRouteOpen, setIsAddRouteOpen] = React.useState(false);
  const [isEditRouteOpen, setIsEditRouteOpen] = React.useState(false);
  const [editingRoute, setEditingRoute] = React.useState<TransportRoute | null>(null);
  const [routeToDelete, setRouteToDelete] = React.useState<TransportRoute | null>(null);
  const [isDeleteRouteAlertOpen, setIsDeleteRouteAlertOpen] = React.useState(false);

  // Route Form State
  const [routeName, setRouteName] = React.useState('');
  const [routeSource, setRouteSource] = React.useState('');
  const [routeDestination, setRouteDestination] = React.useState('');
  const [routeStopsRaw, setRouteStopsRaw] = React.useState('');
  const [routeVehicleId, setRouteVehicleId] = React.useState('');
  const [routeDriverName, setRouteDriverName] = React.useState('');
  const [routeDriverPhone, setRouteDriverPhone] = React.useState('');
  const [routeOwnership, setRouteOwnership] = React.useState<'Institutional' | 'Private Van'>('Institutional');
  const [fareOneSide, setFareOneSide] = React.useState<number>(600);
  const [fareTwoSide, setFareTwoSide] = React.useState<number>(1000);
  const [routeStatus, setRouteStatus] = React.useState<'Active' | 'Inactive'>('Active');
  const [routeNotes, setRouteNotes] = React.useState('');

  // Dialog States - Student Transport Allocation
  const [isAllocateOpen, setIsAllocateOpen] = React.useState(false);
  const [allocatingStudent, setAllocatingStudent] = React.useState<Student | null>(null);
  const [allocRouteId, setAllocRouteId] = React.useState('');
  const [allocTripType, setAllocTripType] = React.useState<'One Side' | 'Both Sides'>('Both Sides');
  const [allocFare, setAllocFare] = React.useState<number>(1000);
  const [allocPickupPoint, setAllocPickupPoint] = React.useState('');
  const [allocSearch, setAllocSearch] = React.useState('');
  const [allocClassFilter, setAllocClassFilter] = React.useState('all');
  const [allocStatusFilter, setAllocStatusFilter] = React.useState<'all' | 'enrolled' | 'not_enrolled'>('all');

  // Bulk transport application
  const [selectedStudentIds, setSelectedStudentIds] = React.useState<Set<string>>(new Set());
  const [isBulkApplyOpen, setIsBulkApplyOpen] = React.useState(false);
  const [bulkRouteId, setBulkRouteId] = React.useState('');
  const [bulkTripType, setBulkTripType] = React.useState<'One Side' | 'Both Sides'>('Both Sides');
  const [bulkFare, setBulkFare] = React.useState<number>(1000);
  const [bulkPickup, setBulkPickup] = React.useState('');
  const [bulkOverwrite, setBulkOverwrite] = React.useState(true);
  const [isBulkApplying, setIsBulkApplying] = React.useState(false);
  const [bulkProgress, setBulkProgress] = React.useState({ done: 0, total: 0 });

  // Fuel Log Dialog
  const [isFuelLogOpen, setIsFuelLogOpen] = React.useState(false);
  const [selectedVehicleId, setSelectedVehicleId] = React.useState('');
  const [fuelDate, setFuelDate] = React.useState(new Date().toISOString().split('T')[0]);
  const [fuelOdometer, setFuelOdometer] = React.useState<number>(0);
  const [fuelType, setFuelType] = React.useState<'Diesel' | 'Petrol' | 'CNG' | 'Electric'>('Diesel');
  const [quantityLiters, setQuantityLiters] = React.useState<number>(50);
  const [pricePerLiter, setPricePerLiter] = React.useState<number>(88.5);
  const [fuelStation, setFuelStation] = React.useState('');
  const [receiptNumber, setReceiptNumber] = React.useState('');
  const [fuelDriver, setFuelDriver] = React.useState('');

  // Maintenance Dialog
  const [isMaintenanceOpen, setIsMaintenanceOpen] = React.useState(false);
  const [maintVehicleId, setMaintVehicleId] = React.useState('');
  const [serviceDate, setServiceDate] = React.useState(new Date().toISOString().split('T')[0]);
  const [serviceType, setServiceType] = React.useState<'Scheduled Service' | 'Repair' | 'Tire Replacement' | 'Insurance Renewal' | 'Other'>('Scheduled Service');
  const [serviceCost, setServiceCost] = React.useState<number>(4500);
  const [garageName, setGarageName] = React.useState('');
  const [maintOdometer, setMaintOdometer] = React.useState<number>(0);
  const [serviceDetails, setServiceDetails] = React.useState('');

  // Fleet Statistics
  const totalVehicles = vehicles?.length || 0;
  const institutionalVehicles = vehicles?.filter(v => (v.ownershipType || 'Institutional') === 'Institutional').length || 0;
  const privateVans = vehicles?.filter(v => v.ownershipType === 'Private Van').length || 0;
  const activeVehicles = vehicles?.filter(v => v.status === 'Active').length || 0;
  const underMaintenance = vehicles?.filter(v => v.status === 'Under Maintenance').length || 0;
  const totalRoutes = transportRoutes?.length || 0;
  const activeRoutes = transportRoutes?.filter(r => r.status === 'Active').length || 0;
  const totalFuelCost = fuelLogs?.reduce((acc, f) => acc + (Number(f.totalCost) || 0), 0) || 0;
  const totalLiters = fuelLogs?.reduce((acc, f) => acc + (Number(f.quantityLiters) || 0), 0) || 0;
  const totalMaintenanceCost = vehicleMaintenances?.reduce((acc, m) => acc + (Number(m.cost) || 0), 0) || 0;

  // Student transport stats
  const enrolledStudents = React.useMemo(() => {
    return (students || []).filter(hasActiveTransport);
  }, [students]);

  const totalMonthlyTransportDemand = React.useMemo(() => {
    return enrolledStudents.reduce((sum, s) => sum + (Number(s.transportFare) || 0), 0);
  }, [enrolledStudents]);

  // Filtered Vehicles
  const filteredVehicles = React.useMemo(() => {
    if (!vehicles) return [];
    return vehicles.filter(v => {
      const vOwnership = v.ownershipType || 'Institutional';
      const matchesOwnership = ownershipFilter === 'All' || vOwnership === ownershipFilter;
      const matchesType = vehicleTypeFilter === 'All' || v.type === vehicleTypeFilter;
      const matchesStatus = vehicleStatusFilter === 'All' || v.status === vehicleStatusFilter;
      const matchesVendor = vendorFilter === 'All' || v.vendorId === vendorFilter || (vendorFilter === 'unassigned' && !v.vendorId);
      const matchesSearch = v.registrationNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
        v.makeModel.toLowerCase().includes(searchQuery.toLowerCase()) ||
        ((v.vendorName || '').toLowerCase().includes(searchQuery.toLowerCase())) ||
        (v.driverName && v.driverName.toLowerCase().includes(searchQuery.toLowerCase()));
      return matchesOwnership && matchesType && matchesStatus && matchesVendor && matchesSearch;
    });
  }, [vehicles, ownershipFilter, vehicleTypeFilter, vehicleStatusFilter, vendorFilter, searchQuery]);

  // Filtered Private Vans
  const privateVanRoster = React.useMemo(() => {
    return (vehicles || []).filter(v => v.ownershipType === 'Private Van');
  }, [vehicles]);

  // Filtered Students for Transport Allocator
  const filteredStudentsForAlloc = React.useMemo(() => {
    return (students || []).filter(s => {
      const isEnrolled = hasActiveTransport(s);
      if (allocStatusFilter === 'enrolled' && !isEnrolled) return false;
      if (allocStatusFilter === 'not_enrolled' && isEnrolled) return false;
      if (allocClassFilter !== 'all' && s.classId !== allocClassFilter) return false;
      if (allocSearch.trim()) {
        const q = allocSearch.toLowerCase();
        const matchName = s.name.toLowerCase().includes(q);
        const matchAdm = s.admissionNo.toLowerCase().includes(q);
        const matchRoute = (s.transportRouteName || '').toLowerCase().includes(q);
        const matchFather = (s.fatherName || '').toLowerCase().includes(q);
        if (!matchName && !matchAdm && !matchRoute && !matchFather) return false;
      }
      return true;
    });
  }, [students, allocStatusFilter, allocClassFilter, allocSearch]);

  // ---- Bulk transport application -------------------------------------------------
  const selectedStudents = React.useMemo(
    () => filteredStudentsForAlloc.filter(s => selectedStudentIds.has(s.id)),
    [filteredStudentsForAlloc, selectedStudentIds]
  );

  const allVisibleSelected =
    filteredStudentsForAlloc.length > 0 && filteredStudentsForAlloc.every(s => selectedStudentIds.has(s.id));

  const toggleStudentSelection = (id: string) => {
    setSelectedStudentIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAllVisible = (checked: boolean) => {
    setSelectedStudentIds(prev => {
      const next = new Set(prev);
      filteredStudentsForAlloc.forEach(s => (checked ? next.add(s.id) : next.delete(s.id)));
      return next;
    });
  };

  const isStudentEnrolled = (s: Student) => hasActiveTransport(s);

  // Reset Vehicle Form
  const resetVehicleForm = () => {
    setRegistrationNumber('');
    setMakeModel('');
    setDriverName('');
    setDriverPhone('');
    setDriverAadhar('');
    setVehicleOwnership('Institutional');
    setVendorId('none');
    setIsMultiVehicleMode(false);
    setMultiVehiclesInput('');
    setMonthlyContractAmount(0);
    setInitialOdometer(15000);
    setInsuranceExpiry('');
    setFitnessExpiry('');
    setPollutionExpiry('');
    setVehicleNotes('');
    setVehicleStatus('Active');
  };

  // Add Vehicle Handler (Supports Single or Multi-Vehicle Batch to Vendor Transport)
  const handleAddVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    const regNumbers = isMultiVehicleMode
      ? multiVehiclesInput.split(/[,\n]+/).map(r => r.trim().toUpperCase()).filter(Boolean)
      : [registrationNumber.toUpperCase().trim()].filter(Boolean);

    if (regNumbers.length === 0) {
      toast({ title: 'Validation Error', description: 'At least one vehicle registration number is required.', variant: 'destructive' });
      return;
    }
    if (!makeModel) {
      toast({ title: 'Validation Error', description: 'Make/Model is required.', variant: 'destructive' });
      return;
    }

    try {
      const matchedVendor = vendorId && vendorId !== 'none' ? vendors.find(v => v.id === vendorId) : null;
      for (const reg of regNumbers) {
        await addVehicle({
          registrationNumber: reg,
          makeModel,
          type: vehicleType,
          capacity: Number(capacity) || 1,
          driverName: driverName || undefined,
          driverPhone: driverPhone || undefined,
          driverAadhar: driverAadhar || undefined,
          ownershipType: vehicleOwnership,
          vendorId: matchedVendor?.id || undefined,
          vendorName: matchedVendor?.name || undefined,
          contractorId: matchedVendor?.id || undefined,
          monthlyContractAmount: Number(monthlyContractAmount) || 0,
          status: vehicleStatus,
          currentOdometer: Number(initialOdometer) || 0,
          insuranceExpiry: insuranceExpiry || undefined,
          fitnessExpiry: fitnessExpiry || undefined,
          pollutionExpiry: pollutionExpiry || undefined,
          notes: vehicleNotes || undefined,
        });
      }

      toast({ 
        title: 'Vehicles Registered', 
        description: `Successfully added ${regNumbers.length} vehicle(s) ${matchedVendor ? `under vendor "${matchedVendor.name}"` : ''} to fleet.` 
      });
      setIsAddVehicleOpen(false);
      resetVehicleForm();
    } catch (err: unknown) {
      toast({ title: 'Error', description: (err instanceof Error ? err.message : String(err)), variant: 'destructive' });
    }
  };

  const handleStartEdit = (veh: Vehicle) => {
    setEditingVehicle(veh);
    setRegistrationNumber(veh.registrationNumber);
    setMakeModel(veh.makeModel);
    setVehicleType(veh.type);
    setCapacity(veh.capacity);
    setDriverName(veh.driverName || '');
    setDriverPhone(veh.driverPhone || '');
    setDriverAadhar(veh.driverAadhar || '');
    setVehicleOwnership(veh.ownershipType || 'Institutional');
    setVendorId(veh.vendorId || veh.contractorId || 'none');
    setMonthlyContractAmount(veh.monthlyContractAmount || 0);
    setInitialOdometer(veh.currentOdometer);
    setInsuranceExpiry(veh.insuranceExpiry || '');
    setFitnessExpiry(veh.fitnessExpiry || '');
    setPollutionExpiry(veh.pollutionExpiry || '');
    setVehicleStatus(veh.status);
    setVehicleNotes(veh.notes || '');
    setIsEditVehicleOpen(true);
  };

  const handleUpdateVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingVehicle) return;
    try {
      const matchedVendor = vendorId && vendorId !== 'none' ? vendors.find(v => v.id === vendorId) : null;
      await updateVehicle(editingVehicle.id, {
        registrationNumber: registrationNumber.toUpperCase().trim(),
        makeModel,
        type: vehicleType,
        capacity: Number(capacity) || 1,
        driverName: driverName || undefined,
        driverPhone: driverPhone || undefined,
        driverAadhar: driverAadhar || undefined,
        ownershipType: vehicleOwnership,
        vendorId: matchedVendor?.id || undefined,
        vendorName: matchedVendor?.name || undefined,
        contractorId: matchedVendor?.id || undefined,
        monthlyContractAmount: Number(monthlyContractAmount) || 0,
        status: vehicleStatus,
        currentOdometer: Number(initialOdometer) || 0,
        insuranceExpiry: insuranceExpiry || undefined,
        fitnessExpiry: fitnessExpiry || undefined,
        pollutionExpiry: pollutionExpiry || undefined,
        notes: vehicleNotes || undefined,
      });
      toast({ title: 'Vehicle Updated', description: `Details for ${registrationNumber} saved.` });
      setIsEditVehicleOpen(false);
      setEditingVehicle(null);
      resetVehicleForm();
    } catch (err: unknown) {
      toast({ title: 'Update Failed', description: (err instanceof Error ? err.message : String(err)), variant: 'destructive' });
    }
  };

  const handleDeleteVehicle = async () => {
    if (!vehicleToDelete) return;
    try {
      await deleteVehicle(vehicleToDelete.id);
      toast({
        title: 'Vehicle Removed 🗑️',
        description: `Vehicle ${vehicleToDelete.registrationNumber} deleted.`,
      });
      setIsDeleteAlertOpen(false);
      setVehicleToDelete(null);
    } catch (err: unknown) {
      toast({ title: 'Delete Failed', description: (err instanceof Error ? err.message : String(err)), variant: 'destructive' });
    }
  };

  // Route Form Reset
  const resetRouteForm = () => {
    setRouteName('');
    setRouteSource('');
    setRouteDestination('');
    setRouteStopsRaw('');
    setRouteVehicleId('');
    setRouteDriverName('');
    setRouteDriverPhone('');
    setRouteOwnership('Institutional');
    setFareOneSide(600);
    setFareTwoSide(1000);
    setRouteStatus('Active');
    setRouteNotes('');
  };

  // Add Route Handler
  const handleAddRoute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!routeName || !routeSource || !routeDestination) {
      toast({ title: 'Validation Error', description: 'Route Name, Source, and Destination are required.', variant: 'destructive' });
      return;
    }

    try {
      const stops = routeStopsRaw
        .split(',')
        .map(s => s.trim())
        .filter(Boolean);

      const assignedVeh = vehicles?.find(v => v.id === routeVehicleId);

      await addTransportRoute({
        routeName: routeName.trim(),
        source: routeSource.trim(),
        destination: routeDestination.trim(),
        stops,
        vehicleId: routeVehicleId || undefined,
        vehicleRegistration: assignedVeh?.registrationNumber || undefined,
        driverName: routeDriverName || assignedVeh?.driverName || undefined,
        driverPhone: routeDriverPhone || assignedVeh?.driverPhone || undefined,
        ownershipType: routeOwnership,
        fareOneSide: Number(fareOneSide) || 0,
        fareTwoSide: Number(fareTwoSide) || 0,
        monthlyFare: Number(fareTwoSide) || 0,
        status: routeStatus,
        notes: routeNotes || undefined,
      });

      toast({ title: 'Route Added', description: `Route "${routeName}" created with ₹${fareOneSide} (1-side) / ₹${fareTwoSide} (2-side).` });
      setIsAddRouteOpen(false);
      resetRouteForm();
    } catch (err: unknown) {
      toast({ title: 'Error', description: (err instanceof Error ? err.message : String(err)), variant: 'destructive' });
    }
  };

  const handleStartEditRoute = (r: TransportRoute) => {
    setEditingRoute(r);
    setRouteName(r.routeName);
    setRouteSource(r.source);
    setRouteDestination(r.destination);
    setRouteStopsRaw((r.stops || []).join(', '));
    setRouteVehicleId(r.vehicleId || '');
    setRouteDriverName(r.driverName || '');
    setRouteDriverPhone(r.driverPhone || '');
    setRouteOwnership(r.ownershipType || 'Institutional');
    setFareOneSide(r.fareOneSide || 0);
    setFareTwoSide(r.fareTwoSide || 0);
    setRouteStatus(r.status);
    setRouteNotes(r.notes || '');
    setIsEditRouteOpen(true);
  };

  const handleUpdateRoute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRoute) return;
    try {
      const stops = routeStopsRaw
        .split(',')
        .map(s => s.trim())
        .filter(Boolean);

      const assignedVeh = vehicles?.find(v => v.id === routeVehicleId);

      await updateTransportRoute(editingRoute.id, {
        routeName: routeName.trim(),
        source: routeSource.trim(),
        destination: routeDestination.trim(),
        stops,
        vehicleId: routeVehicleId || undefined,
        vehicleRegistration: assignedVeh?.registrationNumber || undefined,
        driverName: routeDriverName || assignedVeh?.driverName || undefined,
        driverPhone: routeDriverPhone || assignedVeh?.driverPhone || undefined,
        ownershipType: routeOwnership,
        fareOneSide: Number(fareOneSide) || 0,
        fareTwoSide: Number(fareTwoSide) || 0,
        monthlyFare: Number(fareTwoSide) || 0,
        status: routeStatus,
        notes: routeNotes || undefined,
      });

      toast({ title: 'Route Updated', description: `Route "${routeName}" updated.` });
      setIsEditRouteOpen(false);
      setEditingRoute(null);
      resetRouteForm();
    } catch (err: unknown) {
      toast({ title: 'Update Failed', description: (err instanceof Error ? err.message : String(err)), variant: 'destructive' });
    }
  };

  const handleDeleteRoute = async () => {
    if (!routeToDelete) return;
    try {
      const routeId = routeToDelete.id;
      const routeLabel = routeToDelete.routeName;
      const affectedStudents = (students || []).filter(s => s.transportRouteId === routeId);

      await deleteTransportRoute(routeId);

      // Release every student still pointing at the deleted route, otherwise the
      // old route name stays attached to them in the allocator.
      let released = 0;
      for (const student of affectedStudents) {
        try {
          await assignStudentTransport(student.id, {
            transportEnrolled: false,
            transportRouteId: undefined,
            transportRouteName: undefined,
            transportVehicleId: undefined,
            transportVehicleNo: undefined,
            transportTripType: undefined,
            transportFare: 0,
            transportPickupPoint: undefined,
            transportDriverContact: undefined,
          });
          released += 1;
        } catch (releaseError) {
          console.warn('[Fleet] Could not release student from deleted route:', releaseError);
        }
      }

      toast({
        title: 'Route Removed',
        description:
          released > 0
            ? `Route "${routeLabel}" deleted and ${released} student(s) released from it.`
            : `Route "${routeLabel}" deleted.`,
      });
      setIsDeleteRouteAlertOpen(false);
      setRouteToDelete(null);
    } catch (err: unknown) {
      toast({ title: 'Delete Failed', description: (err instanceof Error ? err.message : String(err)), variant: 'destructive' });
    }
  };

  // Handle Student Allocation Dialog Start
  const handleOpenAllocation = (student: Student) => {
    setAllocatingStudent(student);
    const existingRoute = transportRoutes?.find(r => r.id === student.transportRouteId);
    setAllocRouteId(student.transportRouteId || (transportRoutes?.[0]?.id || ''));
    const tType = student.transportTripType || 'Both Sides';
    setAllocTripType(tType);
    if (student.transportFare) {
      setAllocFare(student.transportFare);
    } else if (existingRoute) {
      setAllocFare(tType === 'One Side' ? existingRoute.fareOneSide : existingRoute.fareTwoSide);
    } else if (transportRoutes?.[0]) {
      setAllocFare(tType === 'One Side' ? transportRoutes[0].fareOneSide : transportRoutes[0].fareTwoSide);
    }
    setAllocPickupPoint(student.transportPickupPoint || '');
    setIsAllocateOpen(true);
  };

  // Save Allocation and Sync to Student Fee Ledger
  const handleSaveAllocation = async () => {
    if (!allocatingStudent) return;
    try {
      const selectedR = transportRoutes?.find(r => r.id === allocRouteId);
      if (!selectedR) {
        toast({ title: 'Select Route', description: 'Please choose an active route.', variant: 'destructive' });
        return;
      }

      await assignStudentTransport(allocatingStudent.id, {
        transportEnrolled: true,
        transportRouteId: selectedR.id,
        transportRouteName: selectedR.routeName,
        transportVehicleId: selectedR.vehicleId,
        transportVehicleNo: selectedR.vehicleRegistration,
        transportTripType: allocTripType,
        transportFare: Number(allocFare) || 0,
        transportPickupPoint: allocPickupPoint.trim() || undefined,
        transportDriverContact: selectedR.driverPhone,
      });

      toast({
        title: 'Transport Allocated & Synced! 🚌',
        description: `${allocatingStudent.name} assigned to ${selectedR.routeName} (${allocTripType} @ ₹${allocFare}/mo). Student fee dues updated.`,
      });

      setIsAllocateOpen(false);
      setAllocatingStudent(null);
    } catch (err: unknown) {
      toast({ title: 'Allocation Failed', description: (err instanceof Error ? err.message : String(err)), variant: 'destructive' });
    }
  };

  // Remove Transport Allocation
  const handleRemoveAllocation = async (student: Student) => {
    try {
      await assignStudentTransport(student.id, {
        transportEnrolled: false,
        transportRouteId: undefined,
        transportRouteName: undefined,
        transportVehicleId: undefined,
        transportVehicleNo: undefined,
        transportTripType: undefined,
        transportFare: 0,
        transportPickupPoint: undefined,
        transportDriverContact: undefined,
      });
      toast({
        title: 'Transport Removed',
        description: `${student.name} is no longer enrolled in transport. Ledger updated.`,
      });
    } catch (err: unknown) {
      toast({ title: 'Removal Failed', description: (err instanceof Error ? err.message : String(err)), variant: 'destructive' });
    }
  };

  // ---- Bulk Transport Application -------------------------------------------------
  const openBulkApply = () => {
    if (selectedStudents.length === 0) {
      toast({
        title: 'Select Students',
        description: 'Tick one or more students in the allocator table, then apply a route in bulk.',
        variant: 'destructive',
      });
      return;
    }

    const seedStudent = selectedStudents[0];
    const seedRouteId = selectedStudents.find(s => s.transportRouteId)?.transportRouteId
      || transportRoutes?.[0]?.id
      || '';
    const seedRoute = transportRoutes?.find(r => r.id === seedRouteId);
    const seedTrip = seedStudent?.transportTripType === 'One Side' ? 'One Side' : 'Both Sides';

    setBulkRouteId(seedRouteId);
    setBulkTripType(seedTrip);
    setBulkFare(
      seedRoute
        ? (seedTrip === 'One Side' ? seedRoute.fareOneSide : seedRoute.fareTwoSide)
        : Number(seedStudent?.transportFare) || 0
    );
    setBulkPickup(seedStudent?.transportPickupPoint || seedRoute?.stops?.[0] || '');
    setBulkOverwrite(true);
    setBulkProgress({ done: 0, total: 0 });
    setIsBulkApplyOpen(true);
  };

  const handleBulkApplyTransport = async () => {
    const selectedRoute = transportRoutes?.find(r => r.id === bulkRouteId);
    if (!selectedRoute) {
      toast({ title: 'Select Route', description: 'Choose the route to apply to the selected students.', variant: 'destructive' });
      return;
    }

    // "Apply to everyone" replaces existing allocations; otherwise only fill the gaps.
    const targets = selectedStudents.filter(s => bulkOverwrite || !isStudentEnrolled(s));
    if (targets.length === 0) {
      toast({
        title: 'Nothing to Apply',
        description: 'All selected students already have transport. Enable “replace existing allocation” to overwrite.',
        variant: 'destructive',
      });
      return;
    }

    setIsBulkApplying(true);
    setBulkProgress({ done: 0, total: targets.length });
    let applied = 0;
    const failures: string[] = [];

    for (let index = 0; index < targets.length; index += 1) {
      const student = targets[index];
      try {
        await assignStudentTransport(student.id, {
          transportEnrolled: true,
          transportRouteId: selectedRoute.id,
          transportRouteName: selectedRoute.routeName,
          transportVehicleId: selectedRoute.vehicleId,
          transportVehicleNo: selectedRoute.vehicleRegistration,
          transportTripType: bulkTripType,
          transportFare: Number(bulkFare) || 0,
          transportPickupPoint: bulkPickup.trim() || undefined,
          transportDriverContact: selectedRoute.driverPhone,
        });
        applied += 1;
      } catch (err: unknown) {
        failures.push(`${student.name}: ${(err instanceof Error ? err.message : String(err)) || 'failed'}`);
      }
      setBulkProgress({ done: index + 1, total: targets.length });
    }

    setIsBulkApplying(false);
    setSelectedStudentIds(new Set());
    setIsBulkApplyOpen(false);

    toast({
      title: `Bulk transport applied to ${applied} student(s) 🚌`,
      description:
        failures.length > 0
          ? `${failures.length} could not be updated — ${failures.slice(0, 2).join('; ')}`
          : `All assigned to ${selectedRoute.routeName} (${bulkTripType} @ ₹${Number(bulkFare) || 0}/mo). Fee ledgers synced.`,
      variant: failures.length > 0 ? 'destructive' : undefined,
    });
  };

  // Handle Add Fuel Log
  const handleAddFuel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedVehicleId || !quantityLiters || !pricePerLiter) {
      toast({ title: 'Validation Error', description: 'Please select a vehicle and enter fuel details.', variant: 'destructive' });
      return;
    }

    try {
      const totalCost = Number(quantityLiters) * Number(pricePerLiter);
      await addFuelLog({
        vehicleId: selectedVehicleId,
        date: fuelDate,
        odometer: Number(fuelOdometer) || 0,
        fuelType,
        quantityLiters: Number(quantityLiters),
        pricePerLiter: Number(pricePerLiter),
        totalCost,
        fuelStation: fuelStation || 'Authorized Fuel Outlet',
        receiptNumber: receiptNumber || undefined,
        driverName: fuelDriver || undefined
      });

      toast({ title: 'Fuel Logged', description: `Recorded ${quantityLiters}L fuel for ₹${totalCost.toLocaleString()}.` });
      setIsFuelLogOpen(false);
      setQuantityLiters(50);
      setReceiptNumber('');
    } catch (err: unknown) {
      toast({ title: 'Error', description: (err instanceof Error ? err.message : String(err)), variant: 'destructive' });
    }
  };

  // Handle Add Maintenance Log
  const handleAddMaintenance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!maintVehicleId || !garageName) {
      toast({ title: 'Validation Error', description: 'Vehicle and Garage Name are required.', variant: 'destructive' });
      return;
    }

    try {
      await addVehicleMaintenance({
        vehicleId: maintVehicleId,
        serviceDate,
        serviceType,
        cost: Number(serviceCost) || 0,
        garageName,
        odometer: Number(maintOdometer) || 0,
        details: serviceDetails || 'Regular Inspection & Maintenance',
        status: 'Completed'
      });

      toast({ title: 'Service Logged', description: 'Maintenance record registered successfully.' });
      setIsMaintenanceOpen(false);
      setGarageName('');
      setServiceDetails('');
    } catch (err: unknown) {
      toast({ title: 'Error', description: (err instanceof Error ? err.message : String(err)), variant: 'destructive' });
    }
  };

  // Export Manifest in Excel
  const handleExportManifestExcel = () => {
    const data = enrolledStudents.map((s, idx) => ({
      'Sr No': idx + 1,
      'Student Name': s.name,
      'Admission No': s.admissionNo,
      'Class': classFees?.find(c => c.id === s.classId)?.name || 'N/A',
      'Route Name': s.transportRouteName || 'Unassigned',
      'Trip Type': s.transportTripType || 'Both Sides',
      'Monthly Fare (INR)': s.transportFare || 0,
      'Pickup Point': s.transportPickupPoint || 'Default Stop',
      'Vehicle No': s.transportVehicleNo || 'N/A',
      'Driver Contact': s.transportDriverContact || 'N/A',
      'Parent Phone': s.phoneNumber || s.fatherPhone || 'N/A',
    }));

    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'TransportManifest');
    XLSX.writeFile(wb, `SGPC_Student_Transport_Manifest_${new Date().toISOString().split('T')[0]}.xlsx`);
    toast({ title: 'Manifest Exported', description: 'Excel transport roster downloaded.' });
  };

  // Download Secure Fleet Audit Report
  const handleDownloadFleetReport = async () => {
    try {
      const doc = new jsPDF();

      doc.setFontSize(18);
      doc.setTextColor(30, 41, 59);
      doc.text('SGPC Ledger FLEET & TRANSPORT AUDIT REPORT', 105, 25, { align: 'center' });

      doc.setFontSize(10);
      doc.setTextColor(100, 116, 139);
      doc.text('Official Fleet Asset Inventory, Route Allocations & Fuel Summary', 105, 32, { align: 'center' });

      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.5);
      doc.line(20, 38, 190, 38);

      const fleetSummary = [
        ['Total Fleet Units', `${totalVehicles} units (${institutionalVehicles} Institutional, ${privateVans} Private Vans)`],
        ['Active Vehicles on Road', `${activeVehicles} units`],
        ['Active Transport Routes', `${activeRoutes} operational routes`],
        ['Enrolled Students (Transport)', `${enrolledStudents.length} students`],
        ['Monthly Transport Revenue Demand', `INR ${totalMonthlyTransportDemand.toLocaleString()}`],
        ['Total Fuel Dispensed', `${totalLiters.toFixed(1)} Liters (INR ${totalFuelCost.toLocaleString()})`],
        ['Cumulative Maintenance Cost', `INR ${totalMaintenanceCost.toLocaleString()}`],
      ];

      (doc as any).autoTable({
        startY: 45,
        head: [['Asset Metric', 'Audit Valuation']],
        body: fleetSummary,
        theme: 'striped',
        headStyles: { fillColor: [15, 23, 42], textColor: 255 },
        styles: { fontSize: 9, cellPadding: 4 }
      });

      const vehicleRoster = (vehicles || []).map(v => [
        v.registrationNumber,
        v.makeModel,
        v.ownershipType || 'Institutional',
        v.driverName || 'Unassigned',
        v.driverPhone || '-',
        `${v.currentOdometer} km`,
        v.status
      ]);

      (doc as any).autoTable({
        startY: (doc as any).lastAutoTable.finalY + 10,
        head: [['Registration', 'Model', 'Ownership', 'Driver', 'Phone', 'Odometer', 'Status']],
        body: vehicleRoster,
        theme: 'grid',
        headStyles: { fillColor: [51, 65, 85], textColor: 255 },
        styles: { fontSize: 8, cellPadding: 3 }
      });

      await generateSecurePdf(
        db,
        doc,
        'Fleet & Transport Audit Log',
        currentUser?.uid || 'system',
        currentBranchId || 'main',
        {
          creatorName: currentUserProfile?.displayName || currentUserProfile?.name || 'Fleet Supervisor',
          creatorEmail: currentUserProfile?.email || currentUser?.email || undefined,
          creatorRole: currentUserProfile?.role || 'Branch User',
          branchName: currentUserProfile?.branchName || currentBranchId || 'SGPC Ledger Fleet Logistics',
          approvalStatus: 'Branch Approved',
          isApproved: true,
          approverName: currentUserProfile?.displayName || 'Transport Manager',
          signatoryAuthority: 'SGPC Ledger Vehicle & Fleet Directorate',
        }
      );

      doc.save(`SGPC_Fleet_Report_${new Date().toISOString().split('T')[0]}.pdf`);
      toast({ title: 'Report Exported', description: 'Verifiable Fleet Audit PDF generated successfully.' });
    } catch (err: unknown) {
      toast({ title: 'Export Failed', description: (err instanceof Error ? err.message : String(err)), variant: 'destructive' });
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500 text-slate-900 dark:text-slate-100">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="h-10 w-10 rounded-2xl bg-orange-500 text-white flex items-center justify-center shadow-md shadow-orange-500/20">
              <Truck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-2xl lg:text-3xl font-black tracking-tight text-slate-950 dark:text-white">
                Fleet & Transport Logistics
              </h2>
              <p className="text-muted-foreground text-xs sm:text-sm mt-0.5">
                Manage institutional buses, private van drivers, dual-fare routes (One-Side vs. Both Sides), and student fee ledger sync.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Button variant="outline" className="gap-2 text-xs font-bold rounded-xl" onClick={handleDownloadFleetReport}>
            <FileDown className="w-4 h-4 text-orange-600" /> Audit Slip
          </Button>

          <Button variant="outline" className="gap-2 text-xs font-bold rounded-xl" onClick={handleExportManifestExcel}>
            <FileSpreadsheet className="w-4 h-4 text-emerald-600" /> Passenger Manifest
          </Button>

          <Dialog open={isAddRouteOpen} onOpenChange={setIsAddRouteOpen}>
            <DialogTrigger asChild>
              <Button variant="outline" className="gap-2 text-xs font-bold rounded-xl border-orange-200 text-orange-700 hover:bg-orange-50 dark:border-orange-900/40">
                <Route className="w-4 h-4 text-orange-600" /> Add Route
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-xl rounded-2xl">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2 text-lg font-black">
                  <Route className="w-5 h-5 text-orange-600" /> Create Transport Route
                </DialogTitle>
                <DialogDescription className="text-xs">
                  Configure route path, intermediate pickup stops, and dual pricing for One-Side and Both-Sides fares.
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleAddRoute} className="space-y-4 pt-2">
                <div className="space-y-2">
                  <Label htmlFor="rName" className="text-xs font-bold">Route Name *</Label>
                  <Input id="rName" placeholder="e.g. Route 1 - City Center / Bus Stand" value={routeName} onChange={e => setRouteName(e.target.value)} required className="rounded-xl text-xs" />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="rSource" className="text-xs font-bold">Starting Point *</Label>
                    <Input id="rSource" placeholder="e.g. Campus / Main Gate" value={routeSource} onChange={e => setRouteSource(e.target.value)} required className="rounded-xl text-xs" />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="rDest" className="text-xs font-bold">Destination *</Label>
                    <Input id="rDest" placeholder="e.g. Sector 14 / Bus Stand" value={routeDestination} onChange={e => setRouteDestination(e.target.value)} required className="rounded-xl text-xs" />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="rStops" className="text-xs font-bold">Intermediate Pickup Stops (Comma-separated)</Label>
                  <Input id="rStops" placeholder="Clock Tower, Railway Chowk, Model Town, Civil Hospital" value={routeStopsRaw} onChange={e => setRouteStopsRaw(e.target.value)} className="rounded-xl text-xs" />
                  <p className="text-[10px] text-muted-foreground">Each comma creates an individual pickup stop tag available for student allocation.</p>
                </div>

                <div className="grid grid-cols-2 gap-4 p-3.5 bg-orange-50/70 dark:bg-orange-950/20 border border-orange-200/60 dark:border-orange-800/40 rounded-2xl">
                  <div className="space-y-2">
                    <Label htmlFor="fare1" className="text-xs font-black text-orange-900 dark:text-orange-200 flex items-center gap-1.5">
                      <ArrowRightLeft className="w-3.5 h-3.5" /> One-Side Fare (₹/month) *
                    </Label>
                    <Input id="fare1" type="number" min="0" value={fareOneSide} onChange={e => setFareOneSide(Number(e.target.value))} required className="bg-white dark:bg-slate-900 rounded-xl text-xs font-black text-orange-700" />
                    <p className="text-[10px] text-orange-700/80">Applied when student chooses morning-only or drop-only.</p>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="fare2" className="text-xs font-black text-orange-900 dark:text-orange-200 flex items-center gap-1.5">
                      <ArrowRightLeft className="w-3.5 h-3.5" /> Two-Side Fare (₹/month) *
                    </Label>
                    <Input id="fare2" type="number" min="0" value={fareTwoSide} onChange={e => setFareTwoSide(Number(e.target.value))} required className="bg-white dark:bg-slate-900 rounded-xl text-xs font-black text-orange-700" />
                    <p className="text-[10px] text-orange-700/80">Full return round-trip monthly billing.</p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="rOwnership" className="text-xs font-bold">Fleet Ownership</Label>
                    <Select value={routeOwnership} onValueChange={(v: any) => setRouteOwnership(v)}>
                      <SelectTrigger className="rounded-xl text-xs"><SelectValue /></SelectTrigger>
                      <SelectContent className="rounded-xl text-xs">
                        <SelectItem value="Institutional">Institutional Fleet (School Bus/Van)</SelectItem>
                        <SelectItem value="Private Van">Private Contracted Van</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="rVehicle" className="text-xs font-bold">Assigned Vehicle</Label>
                    <Select value={routeVehicleId} onValueChange={(v) => {
                      setRouteVehicleId(v);
                      const veh = vehicles?.find(x => x.id === v);
                      if (veh) {
                        if (veh.driverName) setRouteDriverName(veh.driverName);
                        if (veh.driverPhone) setRouteDriverPhone(veh.driverPhone);
                      }
                    }}>
                      <SelectTrigger className="rounded-xl text-xs"><SelectValue placeholder="Select vehicle..." /></SelectTrigger>
                      <SelectContent className="rounded-xl text-xs">
                        {vehicles?.map(v => (
                          <SelectItem key={v.id} value={v.id}>
                            {v.registrationNumber} - {v.makeModel} ({v.ownershipType || 'Institutional'})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="rDriver" className="text-xs font-bold">Driver Name</Label>
                    <Input id="rDriver" placeholder="Driver name" value={routeDriverName} onChange={e => setRouteDriverName(e.target.value)} className="rounded-xl text-xs" />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="rPhone" className="text-xs font-bold">Driver Phone</Label>
                    <Input id="rPhone" placeholder="Mobile number" value={routeDriverPhone} onChange={e => setRouteDriverPhone(e.target.value)} className="rounded-xl text-xs" />
                  </div>
                </div>

                <DialogFooter className="pt-2">
                  <Button type="button" variant="outline" onClick={() => setIsAddRouteOpen(false)} className="rounded-xl text-xs">Cancel</Button>
                  <Button type="submit" className="rounded-xl text-xs font-bold bg-orange-600 hover:bg-orange-700 text-white">Save Route</Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>

          <Dialog open={isAddVehicleOpen} onOpenChange={setIsAddVehicleOpen}>
            <DialogTrigger asChild>
              <Button className="gap-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl shadow-sm">
                <Plus className="w-4 h-4" /> Add Vehicle / Van
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-xl rounded-2xl">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2 text-lg font-black">
                  <Truck className="w-5 h-5 text-orange-600" /> Register Vehicle / Private Van
                </DialogTitle>
                <DialogDescription className="text-xs">
                  Register institutional fleet (Buses, Ambulances) or private contracted van operators.
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleAddVehicle} className="space-y-4 pt-2">
                <div className="p-3 bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200/70 rounded-2xl space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div>
                      <Label className="text-xs font-black uppercase text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                        <Truck className="w-3.5 h-3.5" /> Vendor / Transport Contractor
                      </Label>
                      <p className="text-[10px] text-amber-800/80">Assign single or multiple vehicles to a vendor entity or contractor.</p>
                    </div>
                    <div className="flex items-center gap-2 bg-white dark:bg-slate-900 px-2.5 py-1 rounded-xl border border-amber-200/60 shadow-xs">
                      <Label htmlFor="multiToggle" className="text-[10px] font-black text-amber-900 dark:text-amber-200 cursor-pointer uppercase">Batch Multiple</Label>
                      <Switch id="multiToggle" checked={isMultiVehicleMode} onCheckedChange={setIsMultiVehicleMode} />
                    </div>
                  </div>
                  <Select value={vendorId} onValueChange={setVendorId}>
                    <SelectTrigger className="rounded-xl text-xs bg-white dark:bg-slate-900 font-bold border-amber-200/80 text-slate-900 shadow-xs">
                      <SelectValue placeholder="No Vendor (Direct Institutional)" />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl text-xs">
                      <SelectItem value="none">No Vendor (Direct Institutional Fleet)</SelectItem>
                      {vendors.map(v => (
                        <SelectItem key={v.id} value={v.id} className="font-bold">{v.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {isMultiVehicleMode ? (
                  <div className="space-y-2 p-3.5 rounded-2xl border-2 border-dashed border-orange-300 bg-orange-50/30">
                    <div className="flex items-center justify-between">
                      <Label className="text-xs font-black uppercase text-orange-950 dark:text-orange-200">
                        Multiple Vehicle Registration Numbers *
                      </Label>
                      <Badge variant="secondary" className="text-[9px] font-mono bg-orange-100 text-orange-800 border-none">
                        {multiVehiclesInput.split(/[,\n]+/).map(r => r.trim()).filter(Boolean).length} vehicles queued
                      </Badge>
                    </div>
                    <Textarea 
                      rows={3} 
                      placeholder="Enter vehicle numbers separated by comma or new line:&#10;PB 02 AB 1234&#10;PB 02 CD 5678&#10;PB 02 EF 9012" 
                      value={multiVehiclesInput} 
                      onChange={e => setMultiVehiclesInput(e.target.value)} 
                      className="rounded-xl text-xs font-mono font-bold uppercase bg-white dark:bg-slate-900" 
                    />
                    <p className="text-[10px] text-muted-foreground font-medium">All entered vehicles will be registered and linked simultaneously to the selected vendor.</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="regNo" className="text-xs font-bold">Registration Number *</Label>
                      <Input id="regNo" placeholder="PB 02 AB 1234" value={registrationNumber} onChange={(e) => setRegistrationNumber(e.target.value)} required={!isMultiVehicleMode} className="rounded-xl text-xs font-mono font-bold uppercase" />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="model" className="text-xs font-bold">Make & Model *</Label>
                      <Input id="model" placeholder="Tata Winger / Force Traveller / Bolero" value={makeModel} onChange={(e) => setMakeModel(e.target.value)} required className="rounded-xl text-xs" />
                    </div>
                  </div>
                )}

                {isMultiVehicleMode && (
                  <div className="space-y-2">
                    <Label htmlFor="modelBatch" className="text-xs font-bold">Common Fleet Make & Model *</Label>
                    <Input id="modelBatch" placeholder="Tata Winger / Force Traveller / Bolero" value={makeModel} onChange={(e) => setMakeModel(e.target.value)} required className="rounded-xl text-xs" />
                  </div>
                )}

                <div className="grid grid-cols-3 gap-3">
                  <div className="space-y-2">
                    <Label htmlFor="vOwnership" className="text-xs font-bold">Ownership</Label>
                    <Select value={vehicleOwnership} onValueChange={(v: any) => setVehicleOwnership(v)}>
                      <SelectTrigger className="rounded-xl text-xs"><SelectValue /></SelectTrigger>
                      <SelectContent className="rounded-xl text-xs">
                        <SelectItem value="Institutional">Institutional</SelectItem>
                        <SelectItem value="Private Van">Private Van (Contract)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="vType" className="text-xs font-bold">Category</Label>
                    <Select value={vehicleType} onValueChange={(v: any) => setVehicleType(v)}>
                      <SelectTrigger className="rounded-xl text-xs"><SelectValue /></SelectTrigger>
                      <SelectContent className="rounded-xl text-xs">
                        <SelectItem value="Bus">Bus / Minibus</SelectItem>
                        <SelectItem value="Seva Van">Seva Van / Van</SelectItem>
                        <SelectItem value="Ambulance">Ambulance</SelectItem>
                        <SelectItem value="Car">Car / Inspection</SelectItem>
                        <SelectItem value="Truck">Truck / Logistics</SelectItem>
                        <SelectItem value="Tractor">Tractor</SelectItem>
                        <SelectItem value="Other">Other</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="cap" className="text-xs font-bold">Seating Capacity</Label>
                    <Input id="cap" type="number" min="1" value={capacity} onChange={(e) => setCapacity(Number(e.target.value))} className="rounded-xl text-xs" />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div className="space-y-2">
                    <Label htmlFor="driver" className="text-xs font-bold">Driver Name</Label>
                    <Input id="driver" placeholder="Driver name" value={driverName} onChange={(e) => setDriverName(e.target.value)} className="rounded-xl text-xs" />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="driverPh" className="text-xs font-bold">Driver Phone</Label>
                    <Input id="driverPh" placeholder="Mobile number" value={driverPhone} onChange={(e) => setDriverPhone(e.target.value)} className="rounded-xl text-xs" />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="driverAad" className="text-xs font-bold">Aadhaar / License</Label>
                    <Input id="driverAad" placeholder="Aadhaar / DL No" value={driverAadhar} onChange={(e) => setDriverAadhar(e.target.value)} className="rounded-xl text-xs" />
                  </div>
                </div>

                {(vehicleOwnership === 'Private Van' || vendorId !== 'none') && (
                  <div className="p-3 bg-amber-50 dark:bg-amber-950/20 border border-amber-200/60 rounded-xl space-y-1.5">
                    <Label htmlFor="contractAmt" className="text-xs font-black text-amber-900 dark:text-amber-200">
                      Monthly Contract Payout (₹/mo per van)
                    </Label>
                    <Input id="contractAmt" type="number" min="0" value={monthlyContractAmount} onChange={e => setMonthlyContractAmount(Number(e.target.value))} className="bg-white dark:bg-slate-900 rounded-xl text-xs font-bold" />
                    <p className="text-[10px] text-amber-800/80">Monthly fixed contract remuneration payable to the vendor/operator per vehicle.</p>
                  </div>
                )}

                <div className="grid grid-cols-3 gap-3">
                  <div className="space-y-2">
                    <Label htmlFor="odo" className="text-xs font-bold">Current Odometer (km)</Label>
                    <Input id="odo" type="number" value={initialOdometer} onChange={(e) => setInitialOdometer(Number(e.target.value))} className="rounded-xl text-xs" />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="insExp" className="text-xs font-bold">Insurance Expiry</Label>
                    <Input id="insExp" type="date" value={insuranceExpiry} onChange={(e) => setInsuranceExpiry(e.target.value)} className="rounded-xl text-xs" />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="vehStatus" className="text-xs font-bold">Status</Label>
                    <Select value={vehicleStatus} onValueChange={(v: any) => setVehicleStatus(v)}>
                      <SelectTrigger className="rounded-xl text-xs"><SelectValue /></SelectTrigger>
                      <SelectContent className="rounded-xl text-xs">
                        <SelectItem value="Active">Active Duty</SelectItem>
                        <SelectItem value="Under Maintenance">In Garage</SelectItem>
                        <SelectItem value="Decommissioned">Decommissioned</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="vNotes" className="text-xs font-bold">Operational Notes</Label>
                  <Input id="vNotes" placeholder="Chassis No, RC, Area of Operation..." value={vehicleNotes} onChange={(e) => setVehicleNotes(e.target.value)} className="rounded-xl text-xs" />
                </div>

                <DialogFooter className="pt-2">
                  <Button type="button" variant="outline" onClick={() => setIsAddVehicleOpen(false)} className="rounded-xl text-xs">Cancel</Button>
                  <Button type="submit" className="rounded-xl text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white">Register</Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <Card className="rounded-3xl border-slate-200/80 bg-white dark:bg-slate-900 shadow-sm overflow-hidden hover:shadow-md transition-all">
          <CardHeader className="flex flex-row items-center justify-between pb-2 pt-5 px-6">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Total Fleet</span>
            <div className="h-8 w-8 rounded-xl bg-orange-50 dark:bg-orange-950/30 text-orange-600 flex items-center justify-center">
              <Truck className="w-4 h-4" />
            </div>
          </CardHeader>
          <CardContent className="px-6 pb-5">
            <div className="text-2xl lg:text-3xl font-black tracking-tight text-slate-900 dark:text-white">
              {totalVehicles} <span className="text-sm font-bold text-slate-400">Units</span>
            </div>
            <p className="text-[11px] text-muted-foreground mt-1 font-medium">
              {institutionalVehicles} Institutional • {privateVans} Private Vans
            </p>
          </CardContent>
        </Card>

        <Card className="rounded-3xl border-slate-200/80 bg-white dark:bg-slate-900 shadow-sm overflow-hidden hover:shadow-md transition-all">
          <CardHeader className="flex flex-row items-center justify-between pb-2 pt-5 px-6">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Routes & Fares</span>
            <div className="h-8 w-8 rounded-xl bg-blue-50 dark:bg-blue-950/30 text-blue-600 flex items-center justify-center">
              <Route className="w-4 h-4" />
            </div>
          </CardHeader>
          <CardContent className="px-6 pb-5">
            <div className="text-2xl lg:text-3xl font-black tracking-tight text-slate-900 dark:text-white">
              {activeRoutes} <span className="text-sm font-bold text-slate-400">Active</span>
            </div>
            <p className="text-[11px] text-muted-foreground mt-1 font-medium">
              Dual pricing (1-Side vs. 2-Side)
            </p>
          </CardContent>
        </Card>

        <Card className="rounded-3xl border-slate-200/80 bg-white dark:bg-slate-900 shadow-sm overflow-hidden hover:shadow-md transition-all">
          <CardHeader className="flex flex-row items-center justify-between pb-2 pt-5 px-6">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Transport Enrollees</span>
            <div className="h-8 w-8 rounded-xl bg-purple-50 dark:bg-purple-950/30 text-purple-600 flex items-center justify-center">
              <Users className="w-4 h-4" />
            </div>
          </CardHeader>
          <CardContent className="px-6 pb-5">
            <div className="text-2xl lg:text-3xl font-black tracking-tight text-slate-900 dark:text-white">
              {enrolledStudents.length} <span className="text-sm font-bold text-slate-400">Students</span>
            </div>
            <p className="text-[11px] text-muted-foreground mt-1 font-medium">
              Synced directly to fee dues
            </p>
          </CardContent>
        </Card>

        <Card className="rounded-3xl border-slate-200/80 bg-white dark:bg-slate-900 shadow-sm overflow-hidden hover:shadow-md transition-all">
          <CardHeader className="flex flex-row items-center justify-between pb-2 pt-5 px-6">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Monthly Run-Rate</span>
            <div className="h-8 w-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 text-emerald-600 flex items-center justify-center">
              <Coins className="w-4 h-4" />
            </div>
          </CardHeader>
          <CardContent className="px-6 pb-5">
            <div className="text-2xl lg:text-3xl font-black tracking-tight text-emerald-600 tabular-nums">
              {currencyFormatter.format(totalMonthlyTransportDemand)}
            </div>
            <p className="text-[11px] text-muted-foreground mt-1 font-medium">
              Monthly transport fee billing
            </p>
          </CardContent>
        </Card>

        <Card className="rounded-3xl border-slate-200/80 bg-white dark:bg-slate-900 shadow-sm overflow-hidden hover:shadow-md transition-all">
          <CardHeader className="flex flex-row items-center justify-between pb-2 pt-5 px-6">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Fleet Outlay</span>
            <div className="h-8 w-8 rounded-xl bg-rose-50 dark:bg-rose-950/30 text-rose-600 flex items-center justify-center">
              <Wrench className="w-4 h-4" />
            </div>
          </CardHeader>
          <CardContent className="px-6 pb-5">
            <div className="text-2xl lg:text-3xl font-black tracking-tight text-slate-900 dark:text-white tabular-nums">
              {currencyFormatter.format(totalFuelCost + totalMaintenanceCost)}
            </div>
            <p className="text-[11px] text-muted-foreground mt-1 font-medium">
              Fuel + repair maintenance
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-1.5 rounded-2xl shadow-sm overflow-x-auto">
          <TabsList className="bg-transparent h-auto w-full flex justify-start gap-1 p-0">
            <TabsTrigger value="vehicles" className="flex items-center gap-2 px-4 py-2.5 rounded-xl font-black text-xs uppercase tracking-wider data-[state=active]:bg-orange-500 data-[state=active]:text-white">
              <Truck className="w-4 h-4" /> Vehicle Fleet Roster ({totalVehicles})
            </TabsTrigger>
            <TabsTrigger value="routes" className="flex items-center gap-2 px-4 py-2.5 rounded-xl font-black text-xs uppercase tracking-wider data-[state=active]:bg-orange-500 data-[state=active]:text-white">
              <Route className="w-4 h-4" /> Transport Routes & Fares ({totalRoutes})
            </TabsTrigger>
            <TabsTrigger value="private_vans" className="flex items-center gap-2 px-4 py-2.5 rounded-xl font-black text-xs uppercase tracking-wider data-[state=active]:bg-orange-500 data-[state=active]:text-white">
              <Bus className="w-4 h-4" /> Private Van Drivers ({privateVans})
            </TabsTrigger>
            <TabsTrigger value="allocator" className="flex items-center gap-2 px-4 py-2.5 rounded-xl font-black text-xs uppercase tracking-wider data-[state=active]:bg-orange-500 data-[state=active]:text-white">
              <Users className="w-4 h-4" /> Student Transport Allocator ({enrolledStudents.length})
            </TabsTrigger>
            <TabsTrigger value="fuel" className="flex items-center gap-2 px-4 py-2.5 rounded-xl font-black text-xs uppercase tracking-wider data-[state=active]:bg-orange-500 data-[state=active]:text-white">
              <Fuel className="w-4 h-4" /> Fuel & Mileage Logs
            </TabsTrigger>
            <TabsTrigger value="maintenance" className="flex items-center gap-2 px-4 py-2.5 rounded-xl font-black text-xs uppercase tracking-wider data-[state=active]:bg-orange-500 data-[state=active]:text-white">
              <Wrench className="w-4 h-4" /> Service & Maintenance
            </TabsTrigger>
            <TabsTrigger value="logbook_registers" className="flex items-center gap-2 px-4 py-2.5 rounded-xl font-black text-xs uppercase tracking-wider data-[state=active]:bg-orange-500 data-[state=active]:text-white">
              <Gauge className="w-4 h-4" /> Logbook &amp; 13 Registers
            </TabsTrigger>
            <TabsTrigger value="finance_viability" className="flex items-center gap-2 px-4 py-2.5 rounded-xl font-black text-xs uppercase tracking-wider data-[state=active]:bg-orange-500 data-[state=active]:text-white">
              <Car className="w-4 h-4" /> Transport Finance
            </TabsTrigger>
          </TabsList>
        </div>

        {/* TAB 1: VEHICLE FLEET ROSTER */}
        <TabsContent value="vehicles" className="space-y-4 m-0">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-3 bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm">
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 flex-wrap">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[10px] font-black text-muted-foreground uppercase tracking-wider">Ownership:</span>
                {(['All', 'Institutional', 'Private Van'] as const).map(o => (
                  <Button
                    key={o}
                    variant={ownershipFilter === o ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => setOwnershipFilter(o)}
                    className={cn('text-[11px] h-7 px-2.5 rounded-lg font-bold', ownershipFilter === o && 'bg-orange-500 hover:bg-orange-600 text-white border-orange-500')}
                  >
                    {o}
                  </Button>
                ))}
              </div>

              <div className="h-4 w-[1px] bg-border hidden sm:block" />

              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[10px] font-black text-muted-foreground uppercase tracking-wider">Type:</span>
                {(['All', 'Bus', 'Seva Van', 'Ambulance', 'Car', 'Truck'] as const).map(f => (
                  <Button
                    key={f}
                    variant={vehicleTypeFilter === f ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => setVehicleTypeFilter(f)}
                    className="text-[11px] h-7 px-2.5 rounded-lg font-bold"
                  >
                    {f}
                  </Button>
                ))}
              </div>

              <div className="h-4 w-[1px] bg-border hidden sm:block" />

              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[10px] font-black text-muted-foreground uppercase tracking-wider">Vendor:</span>
                <Select value={vendorFilter} onValueChange={setVendorFilter}>
                  <SelectTrigger className="h-7 text-[11px] rounded-lg font-bold bg-muted/30 border-muted min-w-[130px]">
                    <SelectValue placeholder="All Vendors" />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl text-xs">
                    <SelectItem value="All">All Vendors</SelectItem>
                    <SelectItem value="unassigned">Institutional Only (No Vendor)</SelectItem>
                    {vendors.map(v => (
                      <SelectItem key={v.id} value={v.id} className="font-bold">{v.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="relative w-full md:w-64">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search registration, vendor, driver..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 h-8 text-xs rounded-xl"
              />
            </div>
          </div>

          {filteredVehicles.length === 0 ? (
            <Card className="border-dashed rounded-3xl">
              <CardContent className="py-14 text-center text-muted-foreground">
                <Truck className="w-12 h-12 mx-auto mb-3 opacity-20" />
                <p className="font-bold text-sm">No vehicles match the selected criteria.</p>
                <p className="text-xs mt-1">Try resetting the filters or click &quot;Add Vehicle / Van&quot; above.</p>
              </CardContent>
            </Card>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredVehicles.map(veh => {
                const isUnderRepair = veh.status === 'Under Maintenance';
                const isPrivate = veh.ownershipType === 'Private Van';

                return (
                  <Card key={veh.id} className="hover:shadow-md transition-all border border-slate-200/80 dark:border-slate-800 rounded-3xl overflow-hidden bg-white dark:bg-slate-900">
                    <CardHeader className="pb-2.5 pt-4 px-5 flex flex-row items-start justify-between bg-muted/20 border-b">
                      <div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-base font-black tracking-wider font-mono text-slate-950 dark:text-white">
                            {veh.registrationNumber}
                          </span>
                          <Badge variant="outline" className={cn(
                            'text-[9px] font-black uppercase px-2 py-0.5 rounded-md',
                            isPrivate ? 'bg-purple-50 text-purple-700 border-purple-200' : 'bg-blue-50 text-blue-700 border-blue-200'
                          )}>
                            {isPrivate ? 'Private Van' : 'Institutional'}
                          </Badge>
                          {veh.vendorName && (
                            <Badge variant="outline" className="text-[9px] font-black uppercase px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border-amber-300">
                              Vendor: {veh.vendorName}
                            </Badge>
                          )}
                        </div>
                        <div className="text-xs text-muted-foreground font-medium mt-0.5">{veh.makeModel} ({veh.type})</div>
                      </div>

                      <Badge variant="outline" className={cn(
                        'text-[10px] font-bold',
                        veh.status === 'Active' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' :
                        isUnderRepair ? 'bg-amber-50 text-amber-700 border-amber-200' :
                        'bg-rose-50 text-rose-700 border-rose-200'
                      )}>
                        {veh.status}
                      </Badge>
                    </CardHeader>

                    <CardContent className="p-5 space-y-3">
                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50">
                          <span className="text-[10px] font-bold text-muted-foreground uppercase block">Capacity</span>
                          <span className="font-bold text-slate-800 dark:text-slate-200">{veh.capacity} Seats</span>
                        </div>
                        <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50">
                          <span className="text-[10px] font-bold text-muted-foreground uppercase block">Odometer</span>
                          <span className="font-bold text-slate-800 dark:text-slate-200">{veh.currentOdometer.toLocaleString()} km</span>
                        </div>
                      </div>

                      <div className="space-y-1 text-xs">
                        <div className="flex items-center justify-between text-muted-foreground">
                          <span className="flex items-center gap-1.5"><Users className="w-3.5 h-3.5" /> Driver:</span>
                          <span className="font-bold text-foreground">{veh.driverName || 'Not Assigned'}</span>
                        </div>
                        {veh.driverPhone && (
                          <div className="flex items-center justify-between text-muted-foreground">
                            <span className="flex items-center gap-1.5"><Phone className="w-3.5 h-3.5" /> Contact:</span>
                            <span className="font-bold text-foreground font-mono">{veh.driverPhone}</span>
                          </div>
                        )}
                        {isPrivate && veh.monthlyContractAmount ? (
                          <div className="flex items-center justify-between text-muted-foreground pt-1 border-t border-dashed">
                            <span className="flex items-center gap-1.5 font-bold text-amber-700 dark:text-amber-300">Contract Rate:</span>
                            <span className="font-black text-amber-700 dark:text-amber-300 tabular-nums">₹{veh.monthlyContractAmount.toLocaleString()}/mo</span>
                          </div>
                        ) : null}
                      </div>

                      <div className="pt-2 flex items-center justify-end gap-2 border-t">
                        <Button variant="ghost" size="sm" onClick={() => handleStartEdit(veh)} className="h-8 px-2.5 text-xs font-bold rounded-xl text-slate-600 hover:text-slate-900">
                          <Pencil className="w-3.5 h-3.5 mr-1" /> Edit
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => { setVehicleToDelete(veh); setIsDeleteAlertOpen(true); }} className="h-8 px-2.5 text-xs font-bold rounded-xl text-rose-600 hover:text-rose-700 hover:bg-rose-50">
                          <Trash2 className="w-3.5 h-3.5 mr-1" /> Remove
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>

        {/* TAB 2: TRANSPORT ROUTES & DUAL FARES */}
        <TabsContent value="routes" className="space-y-4 m-0">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm">
            <div>
              <h3 className="text-sm font-black uppercase tracking-wider text-slate-900 dark:text-white">
                Configured Transport Routes & Dual Fares
              </h3>
              <p className="text-xs text-muted-foreground">
                Set individual pricing for One-Side (single way) vs. Two-Side (both ways) trips.
              </p>
            </div>
            <Button onClick={() => setIsAddRouteOpen(true)} className="gap-2 bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold rounded-xl shadow-sm">
              <Plus className="w-4 h-4" /> Add Route
            </Button>
          </div>

          {(transportRoutes || []).length === 0 ? (
            <Card className="border-dashed rounded-3xl">
              <CardContent className="py-14 text-center text-muted-foreground">
                <Route className="w-12 h-12 mx-auto mb-3 opacity-20 text-orange-600" />
                <p className="font-bold text-sm">No transport routes defined yet.</p>
                <p className="text-xs mt-1">Create your first route to set up one-side and two-side fares for student billing.</p>
                <Button onClick={() => setIsAddRouteOpen(true)} className="mt-4 bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold rounded-xl">
                  Add First Route
                </Button>
              </CardContent>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {transportRoutes?.map(route => {
                const enrolleesCount = (students || []).filter(s => s.transportRouteId === route.id || s.transportRouteName === route.routeName).length;

                return (
                  <Card key={route.id} className="rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm hover:shadow-md transition-all overflow-hidden">
                    <CardHeader className="pb-3 pt-4 px-6 bg-orange-50/40 dark:bg-orange-950/10 border-b flex flex-row items-start justify-between">
                      <div>
                        <div className="flex items-center gap-2">
                          <Route className="w-4 h-4 text-orange-600" />
                          <h4 className="text-base font-black text-slate-950 dark:text-white">{route.routeName}</h4>
                          <Badge variant="outline" className={cn(
                            'text-[9px] font-black uppercase px-2 py-0.5 rounded-md',
                            route.ownershipType === 'Private Van' ? 'bg-purple-50 text-purple-700 border-purple-200' : 'bg-blue-50 text-blue-700 border-blue-200'
                          )}>
                            {route.ownershipType || 'Institutional'}
                          </Badge>
                        </div>
                        <p className="text-xs text-muted-foreground font-medium mt-1 flex items-center gap-1.5">
                          <Navigation className="w-3.5 h-3.5 text-orange-600" />
                          <span className="font-bold text-foreground">{route.source}</span> ➔ <span className="font-bold text-foreground">{route.destination}</span>
                        </p>
                      </div>

                      <Badge variant="outline" className={cn(
                        'text-[10px] font-bold',
                        route.status === 'Active' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-slate-100 text-slate-600'
                      )}>
                        {route.status}
                      </Badge>
                    </CardHeader>

                    <CardContent className="p-6 space-y-4">
                      {/* Dual Fare Highlight */}
                      <div className="grid grid-cols-2 gap-3">
                        <div className="p-3.5 rounded-2xl bg-orange-50/70 dark:bg-orange-950/30 border border-orange-200/60 dark:border-orange-800/40">
                          <span className="text-[10px] font-black uppercase tracking-wider text-orange-900 dark:text-orange-300 block">
                            One-Side Fare
                          </span>
                          <span className="text-xl font-black text-orange-700 dark:text-orange-400 tabular-nums">
                            {currencyFormatter.format(route.fareOneSide || 0)}
                          </span>
                          <span className="text-[10px] text-orange-800/70 block mt-0.5 font-medium">Per month (Single Trip)</span>
                        </div>

                        <div className="p-3.5 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/60 dark:border-emerald-800/40">
                          <span className="text-[10px] font-black uppercase tracking-wider text-emerald-900 dark:text-emerald-300 block">
                            Two-Side / Return Fare
                          </span>
                          <span className="text-xl font-black text-emerald-700 dark:text-emerald-400 tabular-nums">
                            {currencyFormatter.format(route.fareTwoSide || 0)}
                          </span>
                          <span className="text-[10px] text-emerald-800/70 block mt-0.5 font-medium">Per month (Round Trip)</span>
                        </div>
                      </div>

                      {/* Stops */}
                      {route.stops && route.stops.length > 0 && (
                        <div>
                          <span className="text-[10px] font-black text-muted-foreground uppercase tracking-wider block mb-1.5">
                            Pickup Stops ({route.stops.length}):
                          </span>
                          <div className="flex flex-wrap gap-1.5">
                            {route.stops.map((stop, sIdx) => (
                              <Badge key={sIdx} variant="secondary" className="text-[10px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 px-2 py-0.5 rounded-lg">
                                <MapPin className="w-2.5 h-2.5 mr-1 text-orange-500" /> {stop}
                              </Badge>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Vehicle & Driver info */}
                      <div className="pt-2 border-t text-xs space-y-1.5 text-muted-foreground">
                        <div className="flex items-center justify-between">
                          <span>Vehicle:</span>
                          <span className="font-bold text-foreground font-mono">{route.vehicleRegistration || 'Not assigned'}</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span>Driver / Contact:</span>
                          <span className="font-bold text-foreground">{route.driverName || 'N/A'} {route.driverPhone ? `(${route.driverPhone})` : ''}</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span>Active Enrollees:</span>
                          <Badge className="bg-orange-500 text-white font-black text-[10px] px-2 py-0.2 rounded-lg">
                            {enrolleesCount} Students
                          </Badge>
                        </div>
                      </div>

                      <div className="pt-2 flex items-center justify-end gap-2 border-t">
                        <Button variant="ghost" size="sm" onClick={() => handleStartEditRoute(route)} className="h-8 px-2.5 text-xs font-bold rounded-xl text-slate-600 hover:text-slate-900">
                          <Pencil className="w-3.5 h-3.5 mr-1" /> Edit Route
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => { setRouteToDelete(route); setIsDeleteRouteAlertOpen(true); }} className="h-8 px-2.5 text-xs font-bold rounded-xl text-rose-600 hover:text-rose-700 hover:bg-rose-50">
                          <Trash2 className="w-3.5 h-3.5 mr-1" /> Delete
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>

        {/* TAB 3: PRIVATE VAN DRIVERS REGISTRY */}
        <TabsContent value="private_vans" className="space-y-4 m-0">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm">
            <div>
              <h3 className="text-sm font-black uppercase tracking-wider text-slate-900 dark:text-white">
                Private Contracted Van & Auto Drivers Registry
              </h3>
              <p className="text-xs text-muted-foreground">
                Directory of outsourced / private operators serving institutional student transport under contract.
              </p>
            </div>
            <Button onClick={() => { resetVehicleForm(); setVehicleOwnership('Private Van'); setIsAddVehicleOpen(true); }} className="gap-2 bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold rounded-xl shadow-sm">
              <Plus className="w-4 h-4" /> Register Private Van Driver
            </Button>
          </div>

          {privateVanRoster.length === 0 ? (
            <Card className="border-dashed rounded-3xl">
              <CardContent className="py-14 text-center text-muted-foreground">
                <Bus className="w-12 h-12 mx-auto mb-3 opacity-20 text-purple-600" />
                <p className="font-bold text-sm">No private contracted van drivers registered yet.</p>
                <p className="text-xs mt-1">Register outsourced operators with vehicle details, driver phone, and monthly contract amount.</p>
              </CardContent>
            </Card>
          ) : (
            <Card className="rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
              <Table>
                <TableHeader className="bg-slate-50 dark:bg-slate-800/50">
                  <TableRow>
                    <TableHead className="text-[10px] font-black uppercase">Vehicle No.</TableHead>
                    <TableHead className="text-[10px] font-black uppercase">Make & Model</TableHead>
                    <TableHead className="text-[10px] font-black uppercase">Contracted Driver</TableHead>
                    <TableHead className="text-[10px] font-black uppercase">Driver Phone</TableHead>
                    <TableHead className="text-[10px] font-black uppercase">Aadhaar / License</TableHead>
                    <TableHead className="text-[10px] font-black uppercase text-center">Capacity</TableHead>
                    <TableHead className="text-[10px] font-black uppercase text-right">Contract Rate</TableHead>
                    <TableHead className="text-[10px] font-black uppercase text-center">Status</TableHead>
                    <TableHead className="text-[10px] font-black uppercase text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {privateVanRoster.map(van => (
                    <TableRow key={van.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                      <TableCell className="font-mono font-black text-xs text-purple-700 dark:text-purple-400">
                        {van.registrationNumber}
                      </TableCell>
                      <TableCell className="font-bold text-xs">{van.makeModel}</TableCell>
                      <TableCell className="font-bold text-xs">{van.driverName || 'Unassigned'}</TableCell>
                      <TableCell className="font-mono text-xs">{van.driverPhone || '-'}</TableCell>
                      <TableCell className="font-mono text-xs">{van.driverAadhar || '-'}</TableCell>
                      <TableCell className="text-center font-bold text-xs">{van.capacity} seats</TableCell>
                      <TableCell className="text-right font-black text-xs text-amber-600 tabular-nums">
                        {van.monthlyContractAmount ? `₹${van.monthlyContractAmount.toLocaleString()}/mo` : '-'}
                      </TableCell>
                      <TableCell className="text-center">
                        <Badge variant="outline" className={cn('text-[9px] font-bold', van.status === 'Active' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-slate-100 text-slate-600')}>
                          {van.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button variant="ghost" size="sm" onClick={() => handleStartEdit(van)} className="h-7 w-7 p-0 rounded-lg">
                            <Pencil className="w-3.5 h-3.5 text-slate-600" />
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => { setVehicleToDelete(van); setIsDeleteAlertOpen(true); }} className="h-7 w-7 p-0 rounded-lg hover:bg-rose-50">
                            <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Card>
          )}
        </TabsContent>

        {/* TAB 4: STUDENT TRANSPORT ALLOCATOR */}
        <TabsContent value="allocator" className="space-y-4 m-0">
          <Card className="rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm p-4">
            <div className="flex flex-col md:flex-row items-center justify-between gap-4">
              <div className="relative w-full md:w-80">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <Input
                  placeholder="Search student, admission no, route..."
                  value={allocSearch}
                  onChange={e => setAllocSearch(e.target.value)}
                  className="pl-10 h-10 rounded-xl bg-slate-50 dark:bg-slate-800 text-xs font-medium"
                />
              </div>

              <div className="flex items-center gap-3 flex-wrap w-full md:w-auto">
                <Button
                  onClick={openBulkApply}
                  disabled={selectedStudentIds.size === 0}
                  title={selectedStudentIds.size === 0 ? 'Tick students below to apply a route in bulk' : undefined}
                  className="h-10 gap-2 rounded-xl bg-orange-600 text-xs font-black uppercase text-white hover:bg-orange-700 disabled:opacity-40"
                >
                  <Bus className="h-4 w-4" />
                  Bulk Apply{selectedStudentIds.size > 0 ? ` (${selectedStudentIds.size})` : ''}
                </Button>

                <Select value={allocStatusFilter} onValueChange={(v: any) => setAllocStatusFilter(v)}>
                  <SelectTrigger className="h-10 rounded-xl text-xs font-bold min-w-[140px]"><SelectValue /></SelectTrigger>
                  <SelectContent className="rounded-xl text-xs">
                    <SelectItem value="all">All Students ({students?.length || 0})</SelectItem>
                    <SelectItem value="enrolled">Enrolled Only ({enrolledStudents.length})</SelectItem>
                    <SelectItem value="not_enrolled">Not Enrolled ({((students?.length || 0) - enrolledStudents.length)})</SelectItem>
                  </SelectContent>
                </Select>

                <Select value={allocClassFilter} onValueChange={setAllocClassFilter}>
                  <SelectTrigger className="h-10 rounded-xl text-xs font-bold min-w-[130px]"><SelectValue placeholder="All Classes" /></SelectTrigger>
                  <SelectContent className="rounded-xl text-xs">
                    <SelectItem value="all">All Grades</SelectItem>
                    {classFees?.map(cf => (
                      <SelectItem key={cf.id} value={cf.id}>{cf.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Button variant="outline" onClick={handleExportManifestExcel} className="h-10 text-xs font-bold rounded-xl gap-2 text-emerald-700 border-emerald-200 hover:bg-emerald-50">
                  <FileSpreadsheet className="w-4 h-4" /> Export Manifest
                </Button>
              </div>
            </div>
          </Card>

          {selectedStudentIds.size > 0 && (
            <div className="flex flex-col gap-3 rounded-2xl border border-orange-200 bg-orange-50 p-4 sm:flex-row sm:items-center sm:justify-between dark:border-orange-500/30 dark:bg-orange-950/20">
              <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-orange-900 dark:text-orange-200">
                <Bus className="h-4 w-4" />
                {selectedStudentIds.size} student(s) selected for bulk transport
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  onClick={() => setSelectedStudentIds(new Set())}
                  className="h-9 rounded-xl text-xs font-bold"
                >
                  Clear Selection
                </Button>
                <Button
                  onClick={openBulkApply}
                  className="h-9 gap-1.5 rounded-xl bg-orange-600 text-xs font-black uppercase text-white hover:bg-orange-700"
                >
                  <Bus className="h-4 w-4" /> Bulk Apply Transport
                </Button>
              </div>
            </div>
          )}

          <Card className="rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
            <Table>
              <TableHeader className="bg-slate-50 dark:bg-slate-800/50">
                <TableRow>
                  <TableHead className="w-10">
                    <Checkbox
                      checked={allVisibleSelected}
                      onCheckedChange={(checked) => toggleAllVisible(checked === true)}
                      aria-label="Select all listed students"
                    />
                  </TableHead>
                  <TableHead className="text-[10px] font-black uppercase">Admission No</TableHead>
                  <TableHead className="text-[10px] font-black uppercase">Student Name</TableHead>
                  <TableHead className="text-[10px] font-black uppercase">Grade</TableHead>
                  <TableHead className="text-[10px] font-black uppercase text-center">Status</TableHead>
                  <TableHead className="text-[10px] font-black uppercase">Assigned Route</TableHead>
                  <TableHead className="text-[10px] font-black uppercase text-center">Trip Type</TableHead>
                  <TableHead className="text-[10px] font-black uppercase text-right">Fare (₹/mo)</TableHead>
                  <TableHead className="text-[10px] font-black uppercase">Pickup Point</TableHead>
                  <TableHead className="text-[10px] font-black uppercase">Driver Contact</TableHead>
                  <TableHead className="text-[10px] font-black uppercase text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredStudentsForAlloc.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={11} className="h-32 text-center text-muted-foreground text-xs font-medium">
                      No students match the selected filter criteria.
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredStudentsForAlloc.map(student => {
                    const isEnrolled = hasActiveTransport(student);
                    const gradeName = classFees?.find(c => c.id === student.classId)?.name || student.classId;

                    return (
                      <TableRow
                        key={student.id}
                        data-state={selectedStudentIds.has(student.id) ? 'selected' : undefined}
                        className="hover:bg-slate-50/50 data-[state=selected]:bg-orange-50/60 dark:hover:bg-slate-800/30 dark:data-[state=selected]:bg-orange-950/25"
                      >
                        <TableCell>
                          <Checkbox
                            checked={selectedStudentIds.has(student.id)}
                            onCheckedChange={() => toggleStudentSelection(student.id)}
                            aria-label={`Select ${student.name}`}
                          />
                        </TableCell>
                        <TableCell className="font-mono font-bold text-xs text-orange-600 dark:text-orange-400">
                          {student.admissionNo}
                        </TableCell>
                        <TableCell>
                          <div className="font-black text-xs text-slate-900 dark:text-white">{student.name}</div>
                          <div className="text-[10px] text-muted-foreground">Father: {student.fatherName || 'N/A'}</div>
                        </TableCell>
                        <TableCell className="font-bold text-xs">{gradeName}</TableCell>
                        <TableCell className="text-center">
                          <Badge variant="outline" className={cn(
                            'text-[9px] font-black uppercase px-2 py-0.5 rounded-md',
                            isEnrolled ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-slate-100 text-slate-500'
                          )}>
                            {isEnrolled ? 'Enrolled ✓' : 'No Transport'}
                          </Badge>
                        </TableCell>
                        <TableCell className="font-bold text-xs">
                          {isEnrolled && student.transportRouteName ? (
                            <span className="flex items-center gap-1.5 text-slate-900 dark:text-white">
                              <Route className="w-3.5 h-3.5 text-orange-600 shrink-0" />
                              {student.transportRouteName}
                            </span>
                          ) : (
                            <span className="text-muted-foreground text-xs italic">-</span>
                          )}
                        </TableCell>
                        <TableCell className="text-center">
                          {isEnrolled && student.transportTripType ? (
                            <Badge className={cn(
                              'text-[9px] font-bold px-2 py-0.5 rounded-lg border-none',
                              student.transportTripType === 'One Side' ? 'bg-amber-100 text-amber-800' : 'bg-blue-100 text-blue-800'
                            )}>
                              {student.transportTripType}
                            </Badge>
                          ) : '-'}
                        </TableCell>
                        <TableCell className="text-right font-black text-xs text-orange-600 tabular-nums">
                          {isEnrolled && student.transportFare ? `₹${student.transportFare.toLocaleString()}` : '-'}
                        </TableCell>
                        <TableCell className="text-xs">
                          {isEnrolled && student.transportPickupPoint ? (
                            <span className="flex items-center gap-1 text-slate-700 dark:text-slate-300">
                              <MapPin className="w-3 h-3 text-orange-500 shrink-0" /> {student.transportPickupPoint}
                            </span>
                          ) : '-'}
                        </TableCell>
                        <TableCell className="font-mono text-xs">
                          {isEnrolled ? student.transportDriverContact || '-' : '-'}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleOpenAllocation(student)}
                              className="h-7 px-2.5 text-[10px] font-bold rounded-lg border-orange-200 text-orange-700 hover:bg-orange-50"
                            >
                              <Route className="w-3 h-3 mr-1" />
                              {isEnrolled ? 'Edit Route' : 'Allocate'}
                            </Button>

                            {isEnrolled && (
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => handleRemoveAllocation(student)}
                                className="h-7 px-2 text-[10px] font-bold rounded-lg text-rose-600 hover:bg-rose-50"
                                title="Remove Transport Enrollment"
                              >
                                <Trash2 className="w-3 h-3" />
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </Card>

          {/* Allocation Dialog */}
          <Dialog open={isAllocateOpen} onOpenChange={setIsAllocateOpen}>
            <DialogContent className="max-w-md rounded-2xl">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2 text-lg font-black">
                  <Route className="w-5 h-5 text-orange-600" /> Allocate Transport Route
                </DialogTitle>
                <DialogDescription className="text-xs">
                  Assign student to an active route, choose trip type (One Side vs. Both Sides), and automatically update fee ledger.
                </DialogDescription>
              </DialogHeader>

              {allocatingStudent && (
                <div className="space-y-4 pt-2">
                  <div className="p-3 bg-muted/40 rounded-xl space-y-1">
                    <div className="text-xs font-black text-slate-900 dark:text-white">{allocatingStudent.name}</div>
                    <div className="text-[11px] text-muted-foreground">
                      Admission No: {allocatingStudent.admissionNo} • Father: {allocatingStudent.fatherName || 'N/A'}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label className="text-xs font-bold">Select Transport Route *</Label>
                    <Select value={allocRouteId} onValueChange={(val) => {
                      setAllocRouteId(val);
                      const r = transportRoutes?.find(x => x.id === val);
                      if (r) {
                        setAllocFare(allocTripType === 'One Side' ? r.fareOneSide : r.fareTwoSide);
                        if (r.stops && r.stops.length > 0 && !allocPickupPoint) {
                          setAllocPickupPoint(r.stops[0]);
                        }
                      }
                    }}>
                      <SelectTrigger className="rounded-xl text-xs"><SelectValue placeholder="Choose Route..." /></SelectTrigger>
                      <SelectContent className="rounded-xl text-xs">
                        {transportRoutes?.map(r => (
                          <SelectItem key={r.id} value={r.id}>
                            {r.routeName} (1-Side: ₹{r.fareOneSide} | 2-Side: ₹{r.fareTwoSide})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <Label className="text-xs font-bold">Trip Type (One Side vs. Both Sides) *</Label>
                    <div className="grid grid-cols-2 gap-3">
                      <Button
                        type="button"
                        variant={allocTripType === 'One Side' ? 'default' : 'outline'}
                        onClick={() => {
                          setAllocTripType('One Side');
                          const r = transportRoutes?.find(x => x.id === allocRouteId);
                          if (r) setAllocFare(r.fareOneSide);
                        }}
                        className={cn(
                          'h-11 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5',
                          allocTripType === 'One Side' && 'bg-orange-500 hover:bg-orange-600 text-white'
                        )}
                      >
                        <ArrowRightLeft className="w-3.5 h-3.5" /> One Side (1 Way)
                      </Button>

                      <Button
                        type="button"
                        variant={allocTripType === 'Both Sides' ? 'default' : 'outline'}
                        onClick={() => {
                          setAllocTripType('Both Sides');
                          const r = transportRoutes?.find(x => x.id === allocRouteId);
                          if (r) setAllocFare(r.fareTwoSide);
                        }}
                        className={cn(
                          'h-11 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5',
                          allocTripType === 'Both Sides' && 'bg-orange-500 hover:bg-orange-600 text-white'
                        )}
                      >
                        <ArrowRightLeft className="w-3.5 h-3.5" /> Both Sides (Return)
                      </Button>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label className="text-xs font-bold">Computed Monthly Transport Fee (₹/month) *</Label>
                    <Input
                      type="number"
                      min="0"
                      value={allocFare}
                      onChange={e => setAllocFare(Number(e.target.value))}
                      className="h-10 rounded-xl text-xs font-black text-orange-600"
                    />
                    <p className="text-[10px] text-muted-foreground">
                      Auto-populated based on selected route & trip type. Can be adjusted for sibling/special waivers.
                    </p>
                  </div>

                  <div className="space-y-2">
                    <Label className="text-xs font-bold">Pickup Point / Stop Name</Label>
                    <Input
                      placeholder="e.g. Model Town Chowk"
                      value={allocPickupPoint}
                      onChange={e => setAllocPickupPoint(e.target.value)}
                      className="h-10 rounded-xl text-xs"
                    />
                  </div>

                  <DialogFooter className="pt-2">
                    <Button type="button" variant="outline" onClick={() => setIsAllocateOpen(false)} className="rounded-xl text-xs">
                      Cancel
                    </Button>
                    <Button
                      type="button"
                      onClick={handleSaveAllocation}
                      className="rounded-xl text-xs font-bold bg-orange-600 hover:bg-orange-700 text-white flex items-center gap-1.5"
                    >
                      <Check className="w-3.5 h-3.5" /> Save & Sync to Ledger
                    </Button>
                  </DialogFooter>
                </div>
              )}
            </DialogContent>
          </Dialog>

          {/* Bulk Transport Application Dialog */}
          <Dialog open={isBulkApplyOpen} onOpenChange={(open) => { if (!isBulkApplying) setIsBulkApplyOpen(open); }}>
            <DialogContent className="max-w-lg rounded-2xl">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2 text-lg font-black">
                  <Bus className="w-5 h-5 text-orange-600" /> Bulk Apply Transport
                </DialogTitle>
                <DialogDescription className="text-xs">
                  Apply one route, trip type and monthly fare to every selected student. Each student&apos;s fee ledger is synced with the transport charge.
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4 pt-2">
                <div className="rounded-xl border border-orange-200 bg-orange-50 p-3 text-[11px] font-bold text-orange-900 dark:border-orange-500/30 dark:bg-orange-950/20 dark:text-orange-200">
                  {selectedStudents.length} student(s) selected
                  {selectedStudents.length > 0 && (
                    <span className="block font-medium opacity-80">
                      {selectedStudents.slice(0, 4).map(s => s.name).join(', ')}
                      {selectedStudents.length > 4 ? ` +${selectedStudents.length - 4} more` : ''}
                    </span>
                  )}
                </div>

                <div className="space-y-2">
                  <Label className="text-xs font-bold">Transport Route *</Label>
                  <Select
                    value={bulkRouteId}
                    onValueChange={(val) => {
                      setBulkRouteId(val);
                      const r = transportRoutes?.find(x => x.id === val);
                      if (r) {
                        setBulkFare(bulkTripType === 'One Side' ? r.fareOneSide : r.fareTwoSide);
                        if (!bulkPickup.trim() && r.stops && r.stops.length > 0) setBulkPickup(r.stops[0]);
                      }
                    }}
                  >
                    <SelectTrigger className="rounded-xl text-xs"><SelectValue placeholder="Choose Route..." /></SelectTrigger>
                    <SelectContent className="rounded-xl text-xs">
                      {transportRoutes?.filter(r => r.status === 'Active').map(r => (
                        <SelectItem key={r.id} value={r.id}>
                          {r.routeName} (1-Side: ₹{r.fareOneSide} | 2-Side: ₹{r.fareTwoSide})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label className="text-xs font-bold">Trip Type *</Label>
                  <div className="grid grid-cols-2 gap-3">
                    <Button
                      type="button"
                      variant={bulkTripType === 'One Side' ? 'default' : 'outline'}
                      onClick={() => {
                        setBulkTripType('One Side');
                        const r = transportRoutes?.find(x => x.id === bulkRouteId);
                        if (r) setBulkFare(r.fareOneSide);
                      }}
                      className={cn('h-10 rounded-xl text-xs font-bold gap-1.5', bulkTripType === 'One Side' && 'bg-orange-500 hover:bg-orange-600 text-white')}
                    >
                      <ArrowRightLeft className="w-3.5 h-3.5" /> One Side
                    </Button>
                    <Button
                      type="button"
                      variant={bulkTripType === 'Both Sides' ? 'default' : 'outline'}
                      onClick={() => {
                        setBulkTripType('Both Sides');
                        const r = transportRoutes?.find(x => x.id === bulkRouteId);
                        if (r) setBulkFare(r.fareTwoSide);
                      }}
                      className={cn('h-10 rounded-xl text-xs font-bold gap-1.5', bulkTripType === 'Both Sides' && 'bg-orange-500 hover:bg-orange-600 text-white')}
                    >
                      <ArrowRightLeft className="w-3.5 h-3.5" /> Both Sides
                    </Button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <Label className="text-xs font-bold">Monthly Fare (₹) *</Label>
                    <Input
                      type="number"
                      min="0"
                      value={bulkFare}
                      onChange={e => setBulkFare(Number(e.target.value))}
                      className="h-10 rounded-xl text-xs font-black text-orange-600"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-xs font-bold">Pickup Point</Label>
                    <Input
                      placeholder="e.g. Model Town Chowk"
                      value={bulkPickup}
                      onChange={e => setBulkPickup(e.target.value)}
                      className="h-10 rounded-xl text-xs"
                    />
                  </div>
                </div>

                <div className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                  <div>
                    <p className="text-xs font-bold text-slate-900 dark:text-white">Replace existing allocation</p>
                    <p className="text-[10px] text-muted-foreground">
                      Off = only students without transport are updated. On = every selected student is moved to this route.
                    </p>
                  </div>
                  <Switch checked={bulkOverwrite} onCheckedChange={setBulkOverwrite} />
                </div>

                {isBulkApplying && (
                  <div className="space-y-1.5">
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                      <div
                        className="h-full rounded-full bg-orange-500 transition-all"
                        style={{ width: `${bulkProgress.total ? Math.round((bulkProgress.done / bulkProgress.total) * 100) : 0}%` }}
                      />
                    </div>
                    <p className="text-[10px] font-bold text-muted-foreground">
                      Applying {bulkProgress.done} of {bulkProgress.total}…
                    </p>
                  </div>
                )}
              </div>

              <DialogFooter className="pt-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={isBulkApplying}
                  onClick={() => setIsBulkApplyOpen(false)}
                  className="rounded-xl text-xs"
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  onClick={handleBulkApplyTransport}
                  disabled={isBulkApplying || !bulkRouteId || selectedStudents.length === 0}
                  className="gap-1.5 rounded-xl bg-orange-600 text-xs font-bold text-white hover:bg-orange-700"
                >
                  {isBulkApplying ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                  {isBulkApplying ? `Applying ${bulkProgress.done}/${bulkProgress.total}` : `Apply to ${selectedStudents.length} Student(s)`}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </TabsContent>

        {/* TAB 5: FUEL & MILEAGE LOGS */}
        <TabsContent value="fuel" className="space-y-4 m-0">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm">
            <div>
              <h3 className="text-sm font-black uppercase tracking-wider text-slate-900 dark:text-white">
                Fleet Fuel Dispensing & Mileage Logs
              </h3>
              <p className="text-xs text-muted-foreground">
                Track diesel/petrol consumption, odometer increments, and fuel expenditure across the institutional fleet.
              </p>
            </div>

            <Dialog open={isFuelLogOpen} onOpenChange={setIsFuelLogOpen}>
              <DialogTrigger asChild>
                <Button className="gap-2 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-xl shadow-sm">
                  <Fuel className="w-4 h-4" /> Log Fuel Fill-Up
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-md rounded-2xl">
                <DialogHeader>
                  <DialogTitle className="flex items-center gap-2 text-lg font-black">
                    <Fuel className="w-5 h-5 text-amber-600" /> Record Fuel Purchase
                  </DialogTitle>
                  <DialogDescription className="text-xs">
                    Log fuel litres, price per litre, and current odometer reading.
                  </DialogDescription>
                </DialogHeader>
                <form onSubmit={handleAddFuel} className="space-y-4 pt-2">
                  <div className="space-y-2">
                    <Label htmlFor="fuelVeh" className="text-xs font-bold">Select Vehicle *</Label>
                    <Select value={selectedVehicleId} onValueChange={(val) => {
                      setSelectedVehicleId(val);
                      const v = vehicles?.find(veh => veh.id === val);
                      if (v) {
                        setFuelOdometer(v.currentOdometer);
                        if (v.driverName) setFuelDriver(v.driverName);
                      }
                    }}>
                      <SelectTrigger className="rounded-xl text-xs"><SelectValue placeholder="Choose vehicle..." /></SelectTrigger>
                      <SelectContent className="rounded-xl text-xs">
                        {vehicles?.map(v => (
                          <SelectItem key={v.id} value={v.id}>
                            {v.registrationNumber} - {v.makeModel} ({v.type})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="fDate" className="text-xs font-bold">Fill Date</Label>
                      <Input id="fDate" type="date" value={fuelDate} onChange={e => setFuelDate(e.target.value)} className="rounded-xl text-xs" />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="fType" className="text-xs font-bold">Fuel Type</Label>
                      <Select value={fuelType} onValueChange={(val: any) => setFuelType(val)}>
                        <SelectTrigger className="rounded-xl text-xs"><SelectValue /></SelectTrigger>
                        <SelectContent className="rounded-xl text-xs">
                          <SelectItem value="Diesel">Diesel</SelectItem>
                          <SelectItem value="Petrol">Petrol</SelectItem>
                          <SelectItem value="CNG">CNG</SelectItem>
                          <SelectItem value="Electric">Electric (kWh)</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="fQty" className="text-xs font-bold">Quantity (Litres) *</Label>
                      <Input id="fQty" type="number" step="0.1" value={quantityLiters} onChange={e => setQuantityLiters(Number(e.target.value))} required className="rounded-xl text-xs" />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="fPrice" className="text-xs font-bold">Price / Litre (₹) *</Label>
                      <Input id="fPrice" type="number" step="0.1" value={pricePerLiter} onChange={e => setPricePerLiter(Number(e.target.value))} required className="rounded-xl text-xs" />
                    </div>
                  </div>

                  <div className="p-3 bg-amber-50 dark:bg-amber-950/20 border border-amber-200/60 rounded-xl flex items-center justify-between text-xs">
                    <span className="font-bold text-amber-900 dark:text-amber-200">Total Fuel Cost:</span>
                    <span className="font-black text-amber-700 dark:text-amber-300 text-sm tabular-nums">
                      {currencyFormatter.format((Number(quantityLiters) || 0) * (Number(pricePerLiter) || 0))}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="fOdo" className="text-xs font-bold">Odometer Reading (km)</Label>
                      <Input id="fOdo" type="number" value={fuelOdometer} onChange={e => setFuelOdometer(Number(e.target.value))} className="rounded-xl text-xs" />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="fReceipt" className="text-xs font-bold">Receipt / Bill No</Label>
                      <Input id="fReceipt" placeholder="Fuel bill no" value={receiptNumber} onChange={e => setReceiptNumber(e.target.value)} className="rounded-xl text-xs" />
                    </div>
                  </div>

                  <DialogFooter className="pt-2">
                    <Button type="button" variant="outline" onClick={() => setIsFuelLogOpen(false)} className="rounded-xl text-xs">Cancel</Button>
                    <Button type="submit" className="rounded-xl text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white">Save Fuel Log</Button>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>
          </div>

          {(fuelLogs || []).length === 0 ? (
            <Card className="border-dashed rounded-3xl">
              <CardContent className="py-14 text-center text-muted-foreground">
                <Fuel className="w-12 h-12 mx-auto mb-3 opacity-20 text-amber-600" />
                <p className="font-bold text-sm">No fuel logs recorded yet.</p>
                <p className="text-xs mt-1">Record petrol/diesel purchases to track vehicle mileage and efficiency.</p>
              </CardContent>
            </Card>
          ) : (
            <Card className="rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
              <Table>
                <TableHeader className="bg-slate-50 dark:bg-slate-800/50">
                  <TableRow>
                    <TableHead className="text-[10px] font-black uppercase">Date</TableHead>
                    <TableHead className="text-[10px] font-black uppercase">Vehicle</TableHead>
                    <TableHead className="text-[10px] font-black uppercase">Type</TableHead>
                    <TableHead className="text-[10px] font-black uppercase text-right">Quantity</TableHead>
                    <TableHead className="text-[10px] font-black uppercase text-right">Rate</TableHead>
                    <TableHead className="text-[10px] font-black uppercase text-right">Total Cost</TableHead>
                    <TableHead className="text-[10px] font-black uppercase">Odometer</TableHead>
                    <TableHead className="text-[10px] font-black uppercase">Receipt No</TableHead>
                    <TableHead className="text-[10px] font-black uppercase text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {fuelLogs?.map(f => {
                    const veh = vehicles?.find(v => v.id === f.vehicleId);
                    return (
                      <TableRow key={f.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                        <TableCell className="font-bold text-xs">{f.date}</TableCell>
                        <TableCell className="font-mono font-bold text-xs">
                          {veh?.registrationNumber || f.vehicleId}
                        </TableCell>
                        <TableCell className="text-xs">{f.fuelType}</TableCell>
                        <TableCell className="text-right font-bold text-xs">{f.quantityLiters} L</TableCell>
                        <TableCell className="text-right text-xs">₹{f.pricePerLiter}/L</TableCell>
                        <TableCell className="text-right font-black text-xs text-amber-600 tabular-nums">
                          ₹{f.totalCost.toLocaleString()}
                        </TableCell>
                        <TableCell className="font-mono text-xs">{f.odometer.toLocaleString()} km</TableCell>
                        <TableCell className="text-xs text-muted-foreground">{f.receiptNumber || '-'}</TableCell>
                        <TableCell className="text-right">
                          <Button variant="ghost" size="sm" onClick={() => deleteFuelLog(f.id)} className="h-7 w-7 p-0 rounded-lg hover:bg-rose-50 text-rose-600">
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </Card>
          )}
        </TabsContent>

        {/* TAB 6: SERVICE & MAINTENANCE */}
        <TabsContent value="maintenance" className="space-y-4 m-0">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm">
            <div>
              <h3 className="text-sm font-black uppercase tracking-wider text-slate-900 dark:text-white">
                Vehicle Service, Repairs & Workshop Maintenance
              </h3>
              <p className="text-xs text-muted-foreground">
                Document garage visits, periodic servicing, tire changes, and overhaul costs.
              </p>
            </div>

            <Dialog open={isMaintenanceOpen} onOpenChange={setIsMaintenanceOpen}>
              <DialogTrigger asChild>
                <Button className="gap-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl shadow-sm">
                  <Wrench className="w-4 h-4" /> Log Service / Repair
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-md rounded-2xl">
                <DialogHeader>
                  <DialogTitle className="flex items-center gap-2 text-lg font-black">
                    <Wrench className="w-5 h-5 text-rose-600" /> Log Maintenance Record
                  </DialogTitle>
                  <DialogDescription className="text-xs">
                    Record garage repairs, parts replaced, and maintenance invoices.
                  </DialogDescription>
                </DialogHeader>
                <form onSubmit={handleAddMaintenance} className="space-y-4 pt-2">
                  <div className="space-y-2">
                    <Label htmlFor="mVeh" className="text-xs font-bold">Select Vehicle *</Label>
                    <Select value={maintVehicleId} onValueChange={(val) => {
                      setMaintVehicleId(val);
                      const v = vehicles?.find(veh => veh.id === val);
                      if (v) setMaintOdometer(v.currentOdometer);
                    }}>
                      <SelectTrigger className="rounded-xl text-xs"><SelectValue placeholder="Choose vehicle..." /></SelectTrigger>
                      <SelectContent className="rounded-xl text-xs">
                        {vehicles?.map(v => (
                          <SelectItem key={v.id} value={v.id}>
                            {v.registrationNumber} - {v.makeModel} ({v.type})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="mDate" className="text-xs font-bold">Service Date</Label>
                      <Input id="mDate" type="date" value={serviceDate} onChange={e => setServiceDate(e.target.value)} className="rounded-xl text-xs" />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="mType" className="text-xs font-bold">Service Type</Label>
                      <Select value={serviceType} onValueChange={(val: any) => setServiceType(val)}>
                        <SelectTrigger className="rounded-xl text-xs"><SelectValue /></SelectTrigger>
                        <SelectContent className="rounded-xl text-xs">
                          <SelectItem value="Scheduled Service">Scheduled Service</SelectItem>
                          <SelectItem value="Repair">Emergency Repair</SelectItem>
                          <SelectItem value="Tire Replacement">Tire Replacement</SelectItem>
                          <SelectItem value="Insurance Renewal">Insurance Renewal</SelectItem>
                          <SelectItem value="Other">Other / Overhaul</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="mCost" className="text-xs font-bold">Cost (₹) *</Label>
                      <Input id="mCost" type="number" min="0" value={serviceCost} onChange={e => setServiceCost(Number(e.target.value))} required className="rounded-xl text-xs font-bold text-rose-600" />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="mGarage" className="text-xs font-bold">Garage / Workshop *</Label>
                      <Input id="mGarage" placeholder="Authorized Workshop" value={garageName} onChange={e => setGarageName(e.target.value)} required className="rounded-xl text-xs" />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="mDetails" className="text-xs font-bold">Work Done / Parts Replaced</Label>
                    <Input id="mDetails" placeholder="Oil change, brake shoe replaced, alignment..." value={serviceDetails} onChange={e => setServiceDetails(e.target.value)} className="rounded-xl text-xs" />
                  </div>

                  <DialogFooter className="pt-2">
                    <Button type="button" variant="outline" onClick={() => setIsMaintenanceOpen(false)} className="rounded-xl text-xs">Cancel</Button>
                    <Button type="submit" className="rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white">Save Service</Button>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>
          </div>

          {(vehicleMaintenances || []).length === 0 ? (
            <Card className="border-dashed rounded-3xl">
              <CardContent className="py-14 text-center text-muted-foreground">
                <Wrench className="w-12 h-12 mx-auto mb-3 opacity-20 text-rose-600" />
                <p className="font-bold text-sm">No service or maintenance logs registered yet.</p>
                <p className="text-xs mt-1">Keep a digital record of workshop invoices and repair history.</p>
              </CardContent>
            </Card>
          ) : (
            <Card className="rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
              <Table>
                <TableHeader className="bg-slate-50 dark:bg-slate-800/50">
                  <TableRow>
                    <TableHead className="text-[10px] font-black uppercase">Date</TableHead>
                    <TableHead className="text-[10px] font-black uppercase">Vehicle</TableHead>
                    <TableHead className="text-[10px] font-black uppercase">Category</TableHead>
                    <TableHead className="text-[10px] font-black uppercase">Workshop</TableHead>
                    <TableHead className="text-[10px] font-black uppercase">Work Done</TableHead>
                    <TableHead className="text-[10px] font-black uppercase text-right">Cost</TableHead>
                    <TableHead className="text-[10px] font-black uppercase text-center">Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {vehicleMaintenances?.map(m => {
                    const veh = vehicles?.find(v => v.id === m.vehicleId);
                    return (
                      <TableRow key={m.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                        <TableCell className="font-bold text-xs">{m.serviceDate}</TableCell>
                        <TableCell className="font-mono font-bold text-xs">{veh?.registrationNumber || m.vehicleId}</TableCell>
                        <TableCell className="text-xs font-medium">{m.serviceType}</TableCell>
                        <TableCell className="text-xs">{m.garageName}</TableCell>
                        <TableCell className="text-xs text-muted-foreground">{m.details}</TableCell>
                        <TableCell className="text-right font-black text-xs text-rose-600 tabular-nums">
                          ₹{m.cost.toLocaleString()}
                        </TableCell>
                        <TableCell className="text-center">
                          <Badge variant="outline" className="text-[9px] font-bold bg-emerald-50 text-emerald-700 border-emerald-200">
                            {m.status}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </Card>
          )}
        </TabsContent>

        {/* TAB 7: DIGITAL VEHICLE LOGBOOK & 13 REGISTERS */}
        <TabsContent value="logbook_registers" className="space-y-4 m-0">
          <VehicleLogbookWorkspace
            branchId={currentBranchId || 'DEFAULT'}
            vehicles={vehicles}
            fuelLogs={fuelLogs}
            maintenanceLogs={vehicleMaintenances}
            students={students}
            routes={transportRoutes}
            feeReceipts={studentReceipts || []}
          />
        </TabsContent>

        {/* TAB 8: TRANSPORT FINANCE & ROUTE VIABILITY */}
        <TabsContent value="finance_viability" className="space-y-4 m-0">
          <TransportFinanceWorkspace
            students={students}
            fuelLogs={fuelLogs}
            maintenanceLogs={vehicleMaintenances}
            privateVans={vehicles.filter((v: any) => v.ownership === 'Private' || v.ownership === 'Private Van' || v.isPrivateVan)}
            feeReceipts={studentReceipts || []}
            routes={transportRoutes}
            vehicles={vehicles}
          />
        </TabsContent>
      </Tabs>

      {/* Edit Vehicle Dialog */}
      <Dialog open={isEditVehicleOpen} onOpenChange={setIsEditVehicleOpen}>
        <DialogContent className="max-w-xl rounded-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg font-black">
              <Truck className="w-5 h-5 text-orange-600" /> Edit Vehicle Details
            </DialogTitle>
            <DialogDescription className="text-xs">
              Update vehicle specifications, ownership, driver assignment, or operating status.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleUpdateVehicle} className="space-y-4 pt-2">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-xs font-bold">Registration Number *</Label>
                <Input value={registrationNumber} onChange={(e) => setRegistrationNumber(e.target.value)} required className="rounded-xl text-xs font-mono font-bold uppercase" />
              </div>
              <div className="space-y-2">
                <Label className="text-xs font-bold">Make & Model *</Label>
                <Input value={makeModel} onChange={(e) => setMakeModel(e.target.value)} required className="rounded-xl text-xs" />
              </div>
            </div>

            <div className="p-3 bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200/70 rounded-2xl space-y-2">
              <Label className="text-xs font-black uppercase text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                <Truck className="w-3.5 h-3.5" /> Vendor / Transport Contractor
              </Label>
              <Select value={vendorId} onValueChange={setVendorId}>
                <SelectTrigger className="rounded-xl text-xs bg-white dark:bg-slate-900 font-bold border-amber-200/80 text-slate-900 shadow-xs">
                  <SelectValue placeholder="No Vendor (Direct Institutional)" />
                </SelectTrigger>
                <SelectContent className="rounded-xl text-xs">
                  <SelectItem value="none">No Vendor (Direct Institutional Fleet)</SelectItem>
                  {vendors.map(v => (
                    <SelectItem key={v.id} value={v.id} className="font-bold">{v.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-2">
                <Label className="text-xs font-bold">Ownership</Label>
                <Select value={vehicleOwnership} onValueChange={(v: any) => setVehicleOwnership(v)}>
                  <SelectTrigger className="rounded-xl text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent className="rounded-xl text-xs">
                    <SelectItem value="Institutional">Institutional</SelectItem>
                    <SelectItem value="Private Van">Private Van</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label className="text-xs font-bold">Category</Label>
                <Select value={vehicleType} onValueChange={(v: any) => setVehicleType(v)}>
                  <SelectTrigger className="rounded-xl text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent className="rounded-xl text-xs">
                    <SelectItem value="Bus">Bus</SelectItem>
                    <SelectItem value="Seva Van">Seva Van</SelectItem>
                    <SelectItem value="Ambulance">Ambulance</SelectItem>
                    <SelectItem value="Car">Car</SelectItem>
                    <SelectItem value="Truck">Truck</SelectItem>
                    <SelectItem value="Tractor">Tractor</SelectItem>
                    <SelectItem value="Other">Other</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label className="text-xs font-bold">Capacity</Label>
                <Input type="number" min="1" value={capacity} onChange={(e) => setCapacity(Number(e.target.value))} className="rounded-xl text-xs" />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-2">
                <Label className="text-xs font-bold">Driver Name</Label>
                <Input value={driverName} onChange={(e) => setDriverName(e.target.value)} className="rounded-xl text-xs" />
              </div>
              <div className="space-y-2">
                <Label className="text-xs font-bold">Driver Phone</Label>
                <Input value={driverPhone} onChange={(e) => setDriverPhone(e.target.value)} className="rounded-xl text-xs" />
              </div>
              <div className="space-y-2">
                <Label className="text-xs font-bold">Aadhaar / License</Label>
                <Input value={driverAadhar} onChange={(e) => setDriverAadhar(e.target.value)} className="rounded-xl text-xs" />
              </div>
            </div>

            {vehicleOwnership === 'Private Van' && (
              <div className="p-3 bg-amber-50 dark:bg-amber-950/20 border border-amber-200/60 rounded-xl space-y-1.5">
                <Label className="text-xs font-black text-amber-900 dark:text-amber-200">
                  Monthly Contract Payout (₹/mo)
                </Label>
                <Input type="number" min="0" value={monthlyContractAmount} onChange={e => setMonthlyContractAmount(Number(e.target.value))} className="bg-white dark:bg-slate-900 rounded-xl text-xs font-bold" />
              </div>
            )}

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-xs font-bold">Status</Label>
                <Select value={vehicleStatus} onValueChange={(v: any) => setVehicleStatus(v)}>
                  <SelectTrigger className="rounded-xl text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent className="rounded-xl text-xs">
                    <SelectItem value="Active">Active Duty</SelectItem>
                    <SelectItem value="Under Maintenance">Under Maintenance</SelectItem>
                    <SelectItem value="Decommissioned">Decommissioned</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label className="text-xs font-bold">Current Odometer (km)</Label>
                <Input type="number" value={initialOdometer} onChange={(e) => setInitialOdometer(Number(e.target.value))} className="rounded-xl text-xs" />
              </div>
            </div>

            <DialogFooter className="pt-2">
              <Button type="button" variant="outline" onClick={() => setIsEditVehicleOpen(false)} className="rounded-xl text-xs">Cancel</Button>
              <Button type="submit" className="rounded-xl text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white">Save Changes</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Vehicle Confirmation */}
      <AlertDialog open={isDeleteAlertOpen} onOpenChange={setIsDeleteAlertOpen}>
        <AlertDialogContent className="rounded-2xl max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-rose-600">
              <Trash2 className="h-5 w-5" />
              Delete Vehicle?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-xs">
              Are you sure you want to delete vehicle <strong>{vehicleToDelete?.registrationNumber}</strong> from the fleet roster?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2">
            <AlertDialogCancel className="rounded-xl text-xs">Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteVehicle} className="bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold">
              Confirm Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete Route Confirmation */}
      <AlertDialog open={isDeleteRouteAlertOpen} onOpenChange={setIsDeleteRouteAlertOpen}>
        <AlertDialogContent className="rounded-2xl max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-rose-600">
              <Trash2 className="h-5 w-5" />
              Delete Transport Route?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-xs">
              Are you sure you want to delete route <strong>{routeToDelete?.routeName}</strong>? Enrolled students will need to be reallocated.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2">
            <AlertDialogCancel className="rounded-xl text-xs">Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteRoute} className="bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold">
              Confirm Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
