'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { useFirestore } from '@/firebase/provider';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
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
  FileText
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import 'jspdf-autotable';
import { generateSecurePdf } from '@/lib/secure-export';
import { useToast } from '@/hooks/use-toast';
import { Vehicle, FuelLog, VehicleMaintenance } from '@/lib/types';

export function FleetClient() {
  const {
    vehicles,
    fuelLogs,
    vehicleMaintenances,
    addVehicle,
    updateVehicle,
    deleteVehicle,
    addFuelLog,
    deleteFuelLog,
    addVehicleMaintenance,
    updateVehicleMaintenance,
    currentUser,
    currentBranchId
  } = useData();

  const db = useFirestore();
  const { toast } = useToast();

  const [activeTab, setActiveTab] = React.useState('vehicles');
  const [searchQuery, setSearchQuery] = React.useState('');
  const [vehicleTypeFilter, setVehicleTypeFilter] = React.useState<string>('All');
  const [vehicleStatusFilter, setVehicleStatusFilter] = React.useState<string>('All');

  // Dialog States
  const [isAddVehicleOpen, setIsAddVehicleOpen] = React.useState(false);
  const [isEditVehicleOpen, setIsEditVehicleOpen] = React.useState(false);
  const [editingVehicle, setEditingVehicle] = React.useState<Vehicle | null>(null);
  const [isFuelLogOpen, setIsFuelLogOpen] = React.useState(false);
  const [isMaintenanceOpen, setIsMaintenanceOpen] = React.useState(false);
  const [vehicleToDelete, setVehicleToDelete] = React.useState<Vehicle | null>(null);
  const [isDeleteAlertOpen, setIsDeleteAlertOpen] = React.useState(false);

  // New & Edit Vehicle Form
  const [registrationNumber, setRegistrationNumber] = React.useState('');
  const [makeModel, setMakeModel] = React.useState('');
  const [vehicleType, setVehicleType] = React.useState<'Bus' | 'Ambulance' | 'Seva Van' | 'Tractor' | 'Car' | 'Truck' | 'Other'>('Bus');
  const [capacity, setCapacity] = React.useState<number>(32);
  const [driverName, setDriverName] = React.useState('');
  const [driverPhone, setDriverPhone] = React.useState('');
  const [initialOdometer, setInitialOdometer] = React.useState<number>(15000);
  const [insuranceExpiry, setInsuranceExpiry] = React.useState('');
  const [fitnessExpiry, setFitnessExpiry] = React.useState('');
  const [pollutionExpiry, setPollutionExpiry] = React.useState('');
  const [vehicleStatus, setVehicleStatus] = React.useState<'Active' | 'Under Maintenance' | 'Decommissioned'>('Active');
  const [vehicleNotes, setVehicleNotes] = React.useState('');

  // Fuel Log Form
  const [selectedVehicleId, setSelectedVehicleId] = React.useState('');
  const [fuelDate, setFuelDate] = React.useState(new Date().toISOString().split('T')[0]);
  const [fuelOdometer, setFuelOdometer] = React.useState<number>(0);
  const [fuelType, setFuelType] = React.useState<'Diesel' | 'Petrol' | 'CNG' | 'Electric'>('Diesel');
  const [quantityLiters, setQuantityLiters] = React.useState<number>(50);
  const [pricePerLiter, setPricePerLiter] = React.useState<number>(88.5);
  const [fuelStation, setFuelStation] = React.useState('');
  const [receiptNumber, setReceiptNumber] = React.useState('');
  const [fuelDriver, setFuelDriver] = React.useState('');

  // Maintenance Form
  const [maintVehicleId, setMaintVehicleId] = React.useState('');
  const [serviceDate, setServiceDate] = React.useState(new Date().toISOString().split('T')[0]);
  const [serviceType, setServiceType] = React.useState<'Scheduled Service' | 'Repair' | 'Tire Replacement' | 'Insurance Renewal' | 'Other'>('Scheduled Service');
  const [serviceCost, setServiceCost] = React.useState<number>(4500);
  const [garageName, setGarageName] = React.useState('');
  const [maintOdometer, setMaintOdometer] = React.useState<number>(0);
  const [serviceDetails, setServiceDetails] = React.useState('');

  // Fleet Statistics
  const totalVehicles = vehicles?.length || 0;
  const activeVehicles = vehicles?.filter(v => v.status === 'Active').length || 0;
  const underMaintenance = vehicles?.filter(v => v.status === 'Under Maintenance').length || 0;
  const decommissionedVehicles = vehicles?.filter(v => v.status === 'Decommissioned').length || 0;
  const totalFuelCost = fuelLogs?.reduce((acc, f) => acc + (Number(f.totalCost) || 0), 0) || 0;
  const totalLiters = fuelLogs?.reduce((acc, f) => acc + (Number(f.quantityLiters) || 0), 0) || 0;
  const totalMaintenanceCost = vehicleMaintenances?.reduce((acc, m) => acc + (Number(m.cost) || 0), 0) || 0;

  // Filtered Vehicles
  const filteredVehicles = React.useMemo(() => {
    if (!vehicles) return [];
    return vehicles.filter(v => {
      const matchesType = vehicleTypeFilter === 'All' || v.type === vehicleTypeFilter;
      const matchesStatus = vehicleStatusFilter === 'All' || v.status === vehicleStatusFilter;
      const matchesSearch = v.registrationNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
        v.makeModel.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (v.driverName && v.driverName.toLowerCase().includes(searchQuery.toLowerCase()));
      return matchesType && matchesStatus && matchesSearch;
    });
  }, [vehicles, vehicleTypeFilter, vehicleStatusFilter, searchQuery]);

  // Handle Add Vehicle
  const handleAddVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!registrationNumber || !makeModel) {
      toast({ title: 'Validation Error', description: 'Registration number and Make/Model are required.', variant: 'destructive' });
      return;
    }

    try {
      await addVehicle({
        registrationNumber: registrationNumber.toUpperCase().trim(),
        makeModel,
        type: vehicleType,
        capacity: Number(capacity) || 1,
        driverName: driverName || undefined,
        driverPhone: driverPhone || undefined,
        status: vehicleStatus,
        currentOdometer: Number(initialOdometer) || 0,
        insuranceExpiry: insuranceExpiry || undefined,
        fitnessExpiry: fitnessExpiry || undefined,
        pollutionExpiry: pollutionExpiry || undefined,
        notes: vehicleNotes || undefined,
      });

      toast({ title: 'Vehicle Registered', description: `${registrationNumber} added to fleet.` });
      setIsAddVehicleOpen(false);
      resetVehicleForm();
    } catch (err: any) {
      toast({ title: 'Error', description: err.message, variant: 'destructive' });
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
      await updateVehicle(editingVehicle.id, {
        registrationNumber: registrationNumber.toUpperCase().trim(),
        makeModel,
        type: vehicleType,
        capacity: Number(capacity) || 1,
        driverName: driverName || undefined,
        driverPhone: driverPhone || undefined,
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
    } catch (err: any) {
      toast({ title: 'Update Failed', description: err.message, variant: 'destructive' });
    }
  };

  const handleDeleteVehicle = async () => {
    if (!vehicleToDelete) return;
    try {
      await deleteVehicle(vehicleToDelete.id);
      toast({
        title: 'Vehicle Removed 🗑️',
        description: `Vehicle ${vehicleToDelete.registrationNumber} has been deleted from the institutional fleet register.`,
      });
      setIsDeleteAlertOpen(false);
      setVehicleToDelete(null);
    } catch (err: any) {
      toast({ title: 'Delete Failed', description: err.message, variant: 'destructive' });
    }
  };

  const resetVehicleForm = () => {
    setRegistrationNumber('');
    setMakeModel('');
    setDriverName('');
    setDriverPhone('');
    setInitialOdometer(15000);
    setInsuranceExpiry('');
    setFitnessExpiry('');
    setPollutionExpiry('');
    setVehicleNotes('');
    setVehicleStatus('Active');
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
    } catch (err: any) {
      toast({ title: 'Error', description: err.message, variant: 'destructive' });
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
    } catch (err: any) {
      toast({ title: 'Error', description: err.message, variant: 'destructive' });
    }
  };

  // Download Secure Fleet Audit Report
  const handleDownloadFleetReport = async () => {
    try {
      const doc = new jsPDF();

      doc.setFontSize(18);
      doc.setTextColor(30, 41, 59);
      doc.text('SGPC FLEET & TRANSPORT AUDIT REPORT', 105, 25, { align: 'center' });

      doc.setFontSize(10);
      doc.setTextColor(100, 116, 139);
      doc.text('Official Fleet Asset Inventory & Fuel Expenditure Summary', 105, 32, { align: 'center' });

      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.5);
      doc.line(20, 38, 190, 38);

      const fleetSummary = [
        ['Total Institutional Vehicles', `${totalVehicles} units`],
        ['Active Vehicles on Road', `${activeVehicles} units`],
        ['Vehicles in Maintenance', `${underMaintenance} units`],
        ['Total Fuel Dispensed', `${totalLiters.toFixed(1)} Liters`],
        ['Cumulative Fuel Cost', `INR ${totalFuelCost.toLocaleString()}`],
        ['Cumulative Maintenance Cost', `INR ${totalMaintenanceCost.toLocaleString()}`],
        ['Total Fleet Operational Outlay', `INR ${(totalFuelCost + totalMaintenanceCost).toLocaleString()}`],
      ];

      (doc as any).autoTable({
        startY: 45,
        head: [['Asset Metric', 'Audit Valuation']],
        body: fleetSummary,
        theme: 'striped',
        headStyles: { fillColor: [15, 23, 42], textColor: 255 },
        styles: { fontSize: 9, cellPadding: 4 }
      });

      // Second table: Vehicle roster
      const vehicleRoster = (vehicles || []).map(v => [
        v.registrationNumber,
        v.makeModel,
        v.type,
        v.driverName || 'Unassigned',
        `${Number(v.currentOdometer || 0).toLocaleString()} km`,
        v.status
      ]);

      (doc as any).autoTable({
        startY: (doc as any).lastAutoTable.finalY + 10,
        head: [['Registration', 'Model', 'Category', 'Driver', 'Odometer', 'Status']],
        body: vehicleRoster,
        theme: 'grid',
        headStyles: { fillColor: [51, 65, 85], textColor: 255 },
        styles: { fontSize: 8, cellPadding: 3 }
      });

      // Stamp with QR Code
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
          branchName: currentUserProfile?.branchName || currentBranchId || 'SGPC Fleet Logistics',
          approvalStatus: 'Branch Approved',
          isApproved: true,
          approverName: currentUserProfile?.displayName || 'Transport Manager',
          signatoryAuthority: 'SGPC Vehicle & Fleet Directorate',
        }
      );

      doc.save(`SGPC_Fleet_Report_${new Date().toISOString().split('T')[0]}.pdf`);
      toast({ title: 'Report Exported', description: 'Verifiable Fleet Audit PDF generated successfully.' });
    } catch (err: any) {
      toast({ title: 'Export Failed', description: err.message, variant: 'destructive' });
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-3xl font-bold tracking-tight text-brand-900 dark:text-brand-100">
              Fleet & Transport Logistics
            </h2>
            <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200">
              Fleet Tracker
            </Badge>
          </div>
          <p className="text-muted-foreground mt-1 text-sm sm:text-base">
            Track institutional vehicles (Buses, Ambulances, Seva Vans, Tractors), fuel dispensing, mileage logs, and maintenance.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Button variant="outline" className="gap-2 text-xs" onClick={handleDownloadFleetReport}>
            <FileDown className="w-4 h-4" /> Audit Slip
          </Button>

          <Dialog open={isFuelLogOpen} onOpenChange={setIsFuelLogOpen}>
            <DialogTrigger asChild>
              <Button variant="outline" className="gap-2 text-xs">
                <Fuel className="w-4 h-4 text-amber-600" /> Log Fuel
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Log Fuel Fill-Up</DialogTitle>
                <DialogDescription>Record petrol/diesel purchase and odometer reading.</DialogDescription>
              </DialogHeader>
              <form onSubmit={handleAddFuel} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="fuelVehicle">Select Vehicle *</Label>
                  <Select value={selectedVehicleId} onValueChange={(val) => {
                    setSelectedVehicleId(val);
                    const v = vehicles?.find(veh => veh.id === val);
                    if (v) {
                      setFuelOdometer(v.currentOdometer);
                      if (v.driverName) setFuelDriver(v.driverName);
                    }
                  }}>
                    <SelectTrigger>
                      <SelectValue placeholder="Choose vehicle..." />
                    </SelectTrigger>
                    <SelectContent>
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
                    <Label htmlFor="fuelDate">Date</Label>
                    <Input
                      id="fuelDate"
                      type="date"
                      value={fuelDate}
                      onChange={(e) => setFuelDate(e.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="fuelOdometer">Odometer Reading (km)</Label>
                    <Input
                      id="fuelOdometer"
                      type="number"
                      value={fuelOdometer}
                      onChange={(e) => setFuelOdometer(Number(e.target.value))}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div className="space-y-2">
                    <Label htmlFor="fuelType">Fuel Type</Label>
                    <Select value={fuelType} onValueChange={(v: any) => setFuelType(v)}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Diesel">Diesel</SelectItem>
                        <SelectItem value="Petrol">Petrol</SelectItem>
                        <SelectItem value="CNG">CNG</SelectItem>
                        <SelectItem value="Electric">Electric Charge</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="quantity">Quantity (Ltrs)</Label>
                    <Input
                      id="quantity"
                      type="number"
                      step="0.1"
                      value={quantityLiters}
                      onChange={(e) => setQuantityLiters(Number(e.target.value))}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="rate">Rate/Ltr (₹)</Label>
                    <Input
                      id="rate"
                      type="number"
                      step="0.1"
                      value={pricePerLiter}
                      onChange={(e) => setPricePerLiter(Number(e.target.value))}
                    />
                  </div>
                </div>

                <div className="p-2 bg-slate-50 dark:bg-slate-900 rounded text-xs flex justify-between font-medium">
                  <span>Calculated Amount:</span>
                  <span className="font-bold text-brand-900 dark:text-brand-100">
                    ₹{(Number(quantityLiters) * Number(pricePerLiter)).toLocaleString()}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <Label htmlFor="station">Petrol Pump / Station</Label>
                    <Input
                      id="station"
                      placeholder="Indian Oil, HP, etc."
                      value={fuelStation}
                      onChange={(e) => setFuelStation(e.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="receipt">Receipt / Slip #</Label>
                    <Input
                      id="receipt"
                      placeholder="Slip #12345"
                      value={receiptNumber}
                      onChange={(e) => setReceiptNumber(e.target.value)}
                    />
                  </div>
                </div>

                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setIsFuelLogOpen(false)}>Cancel</Button>
                  <Button type="submit">Record Fuel</Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>

          <Dialog open={isMaintenanceOpen} onOpenChange={setIsMaintenanceOpen}>
            <DialogTrigger asChild>
              <Button variant="outline" className="gap-2 text-xs">
                <Wrench className="w-4 h-4 text-rose-600" /> Service Log
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Record Vehicle Maintenance</DialogTitle>
                <DialogDescription>Log repairs, periodic service, or tire replacement.</DialogDescription>
              </DialogHeader>
              <form onSubmit={handleAddMaintenance} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="maintVehicle">Vehicle *</Label>
                  <Select value={maintVehicleId} onValueChange={(val) => {
                    setMaintVehicleId(val);
                    const v = vehicles?.find(veh => veh.id === val);
                    if (v) setMaintOdometer(v.currentOdometer);
                  }}>
                    <SelectTrigger><SelectValue placeholder="Choose vehicle..." /></SelectTrigger>
                    <SelectContent>
                      {vehicles?.map(v => (
                        <SelectItem key={v.id} value={v.id}>
                          {v.registrationNumber} - {v.makeModel}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="serviceDate">Service Date</Label>
                    <Input id="serviceDate" type="date" value={serviceDate} onChange={(e) => setServiceDate(e.target.value)} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="serviceType">Service Category</Label>
                    <Select value={serviceType} onValueChange={(v: any) => setServiceType(v)}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Scheduled Service">Periodic Maintenance / Oil Change</SelectItem>
                        <SelectItem value="Repair">Mechanical / Engine Repair</SelectItem>
                        <SelectItem value="Tire Replacement">Tires / Alignment</SelectItem>
                        <SelectItem value="Insurance Renewal">Insurance / RTO Fitness</SelectItem>
                        <SelectItem value="Other">Other Miscellaneous</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="garageName">Garage / Service Center *</Label>
                    <Input id="garageName" placeholder="Authorized Workshop" value={garageName} onChange={(e) => setGarageName(e.target.value)} required />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="serviceCost">Total Bill Amount (₹)</Label>
                    <Input id="serviceCost" type="number" value={serviceCost} onChange={(e) => setServiceCost(Number(e.target.value))} />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="details">Repair Details / Parts Replaced</Label>
                  <Input id="details" placeholder="Oil filter, brake pads, coolant top up" value={serviceDetails} onChange={(e) => setServiceDetails(e.target.value)} />
                </div>

                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setIsMaintenanceOpen(false)}>Cancel</Button>
                  <Button type="submit">Save Service Log</Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>

          <Dialog open={isAddVehicleOpen} onOpenChange={setIsAddVehicleOpen}>
            <DialogTrigger asChild>
              <Button className="gap-2 bg-brand-600 hover:bg-brand-700 text-white text-xs">
                <Plus className="w-4 h-4" /> Add Vehicle
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Register New Vehicle</DialogTitle>
                <DialogDescription>Add institutional vehicle to the official transport register.</DialogDescription>
              </DialogHeader>
              <form onSubmit={handleAddVehicle} className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="regNo">Registration Number *</Label>
                    <Input id="regNo" placeholder="PB 02 AB 1234" value={registrationNumber} onChange={(e) => setRegistrationNumber(e.target.value)} required />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="model">Make & Model *</Label>
                    <Input id="model" placeholder="Tata Marcopolo / Mahindra Bolero" value={makeModel} onChange={(e) => setMakeModel(e.target.value)} required />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div className="space-y-2">
                    <Label htmlFor="vType">Category</Label>
                    <Select value={vehicleType} onValueChange={(v: any) => setVehicleType(v)}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Bus">Bus / Minibus</SelectItem>
                        <SelectItem value="Ambulance">Ambulance</SelectItem>
                        <SelectItem value="Seva Van">Seva Van / Utility</SelectItem>
                        <SelectItem value="Tractor">Tractor / Agricultural</SelectItem>
                        <SelectItem value="Car">Car / Inspection</SelectItem>
                        <SelectItem value="Truck">Truck / Logistics</SelectItem>
                        <SelectItem value="Other">Other</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="cap">Capacity</Label>
                    <Input id="cap" type="number" value={capacity} onChange={(e) => setCapacity(Number(e.target.value))} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="odo">Current Odo (km)</Label>
                    <Input id="odo" type="number" value={initialOdometer} onChange={(e) => setInitialOdometer(Number(e.target.value))} />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="driver">Assigned Driver</Label>
                    <Input id="driver" placeholder="Sardar Gurdeep Singh" value={driverName} onChange={(e) => setDriverName(e.target.value)} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="driverPh">Driver Phone</Label>
                    <Input id="driverPh" placeholder="9812345678" value={driverPhone} onChange={(e) => setDriverPhone(e.target.value)} />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div className="space-y-2">
                    <Label htmlFor="insExp">Insurance Expiry</Label>
                    <Input id="insExp" type="date" value={insuranceExpiry} onChange={(e) => setInsuranceExpiry(e.target.value)} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="fitExp">Fitness Expiry</Label>
                    <Input id="fitExp" type="date" value={fitnessExpiry} onChange={(e) => setFitnessExpiry(e.target.value)} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="polExp">Pollution (PUC) Expiry</Label>
                    <Input id="polExp" type="date" value={pollutionExpiry} onChange={(e) => setPollutionExpiry(e.target.value)} />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="vehStatus">Initial Status</Label>
                    <Select value={vehicleStatus} onValueChange={(v: any) => setVehicleStatus(v)}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Active">Active Duty</SelectItem>
                        <SelectItem value="Under Maintenance">In Garage</SelectItem>
                        <SelectItem value="Decommissioned">Decommissioned</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="vNotes">Operational Notes</Label>
                    <Input id="vNotes" placeholder="Chassis No, RC, Department..." value={vehicleNotes} onChange={(e) => setVehicleNotes(e.target.value)} />
                  </div>
                </div>

                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setIsAddVehicleOpen(false)}>Cancel</Button>
                  <Button type="submit">Register Vehicle</Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border-brand-100 dark:border-brand-800 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Total Fleet</CardTitle>
            <Truck className="w-5 h-5 text-brand-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalVehicles} Vehicles</div>
            <p className="text-xs text-muted-foreground mt-1">{activeVehicles} on active duty • {underMaintenance} in garage</p>
          </CardContent>
        </Card>

        <Card className="border-brand-100 dark:border-brand-800 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Fuel Dispensed</CardTitle>
            <Fuel className="w-5 h-5 text-amber-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-amber-600">{totalLiters.toFixed(1)} Ltrs</div>
            <p className="text-xs text-muted-foreground mt-1">₹{totalFuelCost.toLocaleString()} fuel cost</p>
          </CardContent>
        </Card>

        <Card className="border-brand-100 dark:border-brand-800 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Maintenance Cost</CardTitle>
            <Wrench className="w-5 h-5 text-rose-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-rose-600">₹{totalMaintenanceCost.toLocaleString()}</div>
            <p className="text-xs text-muted-foreground mt-1">Across repairs & periodic services</p>
          </CardContent>
        </Card>

        <Card className="border-brand-100 dark:border-brand-800 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Total Operational Spend</CardTitle>
            <Coins className="w-5 h-5 text-blue-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-blue-600">₹{(totalFuelCost + totalMaintenanceCost).toLocaleString()}</div>
            <p className="text-xs text-muted-foreground mt-1">Combined fleet expenditure</p>
          </CardContent>
        </Card>
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="bg-brand-50/60 dark:bg-brand-900/20 p-1 border border-brand-100/50">
          <TabsTrigger value="vehicles" className="gap-2">
            <Truck className="w-4 h-4" /> Vehicle Fleet Roster
          </TabsTrigger>
          <TabsTrigger value="fuel" className="gap-2">
            <Fuel className="w-4 h-4" /> Fuel & Mileage Logs
          </TabsTrigger>
          <TabsTrigger value="maintenance" className="gap-2">
            <Wrench className="w-4 h-4" /> Service & Maintenance
          </TabsTrigger>
        </TabsList>

        {/* Tab 1: Vehicles Roster */}
        <TabsContent value="vehicles" className="space-y-4">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-3 bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 flex-wrap">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[10px] font-black text-muted-foreground uppercase tracking-wider">Type:</span>
                {(['All', 'Bus', 'Ambulance', 'Seva Van', 'Tractor', 'Car', 'Truck'] as const).map(f => (
                  <Button
                    key={f}
                    variant={vehicleTypeFilter === f ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => setVehicleTypeFilter(f)}
                    className="text-[11px] h-7 px-2.5 rounded-lg"
                  >
                    {f}
                  </Button>
                ))}
              </div>

              <div className="h-4 w-[1px] bg-border hidden sm:block" />

              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[10px] font-black text-muted-foreground uppercase tracking-wider">Status:</span>
                {(['All', 'Active', 'Under Maintenance', 'Decommissioned'] as const).map(s => (
                  <Button
                    key={s}
                    variant={vehicleStatusFilter === s ? 'secondary' : 'ghost'}
                    size="sm"
                    onClick={() => setVehicleStatusFilter(s)}
                    className={cn(
                      'text-[11px] h-7 px-2.5 rounded-lg font-bold',
                      vehicleStatusFilter === s ? 'bg-primary/10 text-primary border border-primary/20' : 'text-muted-foreground'
                    )}
                  >
                    {s}
                  </Button>
                ))}
              </div>
            </div>

            <div className="relative w-full md:w-64">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search registration, model, driver..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 h-8 text-xs rounded-xl"
              />
            </div>
          </div>

          {filteredVehicles.length === 0 ? (
            <Card className="border-dashed rounded-2xl">
              <CardContent className="py-12 text-center text-muted-foreground">
                <Truck className="w-12 h-12 mx-auto mb-3 opacity-20" />
                <p className="font-bold text-sm">No vehicles match the selected criteria.</p>
                <p className="text-xs mt-1">Try resetting the filters or click "Add Vehicle" to register new transport assets.</p>
              </CardContent>
            </Card>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredVehicles.map(veh => {
                const isUnderRepair = veh.status === 'Under Maintenance';
                const isDecom = veh.status === 'Decommissioned';

                return (
                  <Card key={veh.id} className="hover:shadow-md transition-all border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
                    <CardHeader className="pb-2 pt-4 px-4 flex flex-row items-start justify-between bg-muted/20 border-b">
                      <div>
                        <div className="text-lg font-black tracking-wider font-mono text-brand-950 dark:text-brand-100 flex items-center gap-1.5">
                          <Truck className="h-4 w-4 text-primary shrink-0" />
                          {veh.registrationNumber}
                        </div>
                        <div className="text-xs text-muted-foreground font-medium">{veh.makeModel}</div>
                      </div>
                      <div className="flex items-center gap-1">
                        <Badge className={cn(
                          'text-[10px] font-black border-none',
                          isDecom ? 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300' :
                          isUnderRepair ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300' :
                          'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                        )}>
                          {veh.status}
                        </Badge>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 text-muted-foreground hover:text-primary rounded-lg"
                          title="Edit Vehicle Details"
                          onClick={() => handleStartEdit(veh)}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 text-muted-foreground hover:text-rose-600 rounded-lg"
                          title="Remove Vehicle"
                          onClick={() => {
                            setVehicleToDelete(veh);
                            setIsDeleteAlertOpen(true);
                          }}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-2.5 p-4 text-xs">
                      <div className="flex items-center justify-between text-muted-foreground">
                        <span>Category:</span>
                        <span className="font-semibold text-slate-800 dark:text-slate-200">{veh.type} ({veh.capacity} seats/tons)</span>
                      </div>
                      <div className="flex items-center justify-between text-muted-foreground">
                        <span className="flex items-center gap-1"><Gauge className="w-3.5 h-3.5 text-primary" /> Odometer:</span>
                        <span className="font-mono font-bold text-slate-900 dark:text-slate-100">{Number(veh.currentOdometer || 0).toLocaleString('en-IN')} km</span>
                      </div>
                      <div className="flex items-center justify-between text-muted-foreground">
                        <span>Driver:</span>
                        <span className="font-medium text-slate-800 dark:text-slate-200">
                          {veh.driverName || 'None assigned'} {veh.driverPhone ? `(${veh.driverPhone})` : ''}
                        </span>
                      </div>
                      {veh.insuranceExpiry && (
                        <div className="flex items-center justify-between text-muted-foreground">
                          <span>Insurance Due:</span>
                          <span className="text-[11px] font-medium text-amber-700 dark:text-amber-400">
                            {format(new Date(veh.insuranceExpiry), 'dd MMM yyyy')}
                          </span>
                        </div>
                      )}
                      {veh.fitnessExpiry && (
                        <div className="flex items-center justify-between text-muted-foreground">
                          <span>Fitness Cert Due:</span>
                          <span className="text-[11px] font-medium text-sky-700 dark:text-sky-400">
                            {format(new Date(veh.fitnessExpiry), 'dd MMM yyyy')}
                          </span>
                        </div>
                      )}

                      <div className="pt-2 border-t flex items-center justify-between gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          className="flex-1 text-[11px] h-7 gap-1 rounded-xl"
                          onClick={() => {
                            setSelectedVehicleId(veh.id);
                            setFuelOdometer(veh.currentOdometer);
                            if (veh.driverName) setFuelDriver(veh.driverName);
                            setIsFuelLogOpen(true);
                          }}
                        >
                          <Fuel className="w-3 h-3 text-amber-600" /> Log Fuel
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-[11px] h-7 rounded-xl text-muted-foreground"
                          onClick={() => {
                            const next = veh.status === 'Active' ? 'Under Maintenance' : 'Active';
                            updateVehicle(veh.id, { status: next });
                            toast({
                              title: 'Status Updated',
                              description: `${veh.registrationNumber} marked as ${next}.`,
                            });
                          }}
                        >
                          {veh.status === 'Active' ? 'Send Garage' : 'Mark Active'}
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>

        {/* Tab 2: Fuel Logs */}
        <TabsContent value="fuel" className="space-y-4">
          <Card className="border-brand-100/60 dark:border-brand-800/60 shadow-md">
            <CardHeader className="bg-gradient-to-r from-brand-50/50 to-transparent dark:from-brand-900/20">
              <CardTitle>Fuel Dispensing Register</CardTitle>
              <CardDescription>Audited fuel purchases, volume in liters, and mileage tracking.</CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader className="bg-brand-50/30 dark:bg-brand-900/10">
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Vehicle Registration</TableHead>
                    <TableHead>Fuel Type</TableHead>
                    <TableHead>Volume (Ltrs)</TableHead>
                    <TableHead>Rate / Total</TableHead>
                    <TableHead>Station / Slip</TableHead>
                    <TableHead className="text-right">Odometer</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {fuelLogs?.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center py-12 text-muted-foreground">
                        No fuel logs recorded yet.
                      </TableCell>
                    </TableRow>
                  ) : (
                    fuelLogs?.map(log => {
                      const veh = vehicles?.find(v => v.id === log.vehicleId);
                      return (
                        <TableRow key={log.id}>
                          <TableCell className="text-xs">{format(new Date(log.date), 'dd MMM yyyy')}</TableCell>
                          <TableCell className="font-mono font-semibold text-xs text-brand-900 dark:text-brand-300">
                            {veh?.registrationNumber || 'Vehicle'}
                          </TableCell>
                          <TableCell><Badge variant="outline">{log.fuelType}</Badge></TableCell>
                          <TableCell className="font-semibold text-xs">{log.quantityLiters} L</TableCell>
                          <TableCell className="text-xs">
                            <div className="font-bold text-slate-900 dark:text-slate-100">₹{Number(log.totalCost || 0).toLocaleString()}</div>
                            <div className="text-[10px] text-muted-foreground">@ ₹{log.pricePerLiter}/L</div>
                          </TableCell>
                          <TableCell className="text-xs">
                            <div>{log.fuelStation}</div>
                            {log.receiptNumber && <div className="text-muted-foreground text-[10px]">Slip: {log.receiptNumber}</div>}
                          </TableCell>
                          <TableCell className="text-right font-mono text-xs">{Number(log.odometer || 0).toLocaleString()} km</TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 3: Maintenance */}
        <TabsContent value="maintenance" className="space-y-4">
          <Card className="border-brand-100/60 dark:border-brand-800/60 shadow-md">
            <CardHeader className="bg-gradient-to-r from-brand-50/50 to-transparent dark:from-brand-900/20">
              <CardTitle>Maintenance & Overhaul Log</CardTitle>
              <CardDescription>Workshop repair bills, routine maintenance, and inspection logs.</CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader className="bg-brand-50/30 dark:bg-brand-900/10">
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Vehicle</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead>Workshop / Garage</TableHead>
                    <TableHead>Details</TableHead>
                    <TableHead className="text-right">Cost (₹)</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {vehicleMaintenances?.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center py-12 text-muted-foreground">
                        No maintenance records logged.
                      </TableCell>
                    </TableRow>
                  ) : (
                    vehicleMaintenances?.map(m => {
                      const veh = vehicles?.find(v => v.id === m.vehicleId);
                      return (
                        <TableRow key={m.id}>
                          <TableCell className="text-xs">{format(new Date(m.serviceDate), 'dd MMM yyyy')}</TableCell>
                          <TableCell className="font-mono font-semibold text-xs">
                            {veh?.registrationNumber || 'Vehicle'}
                          </TableCell>
                          <TableCell><Badge variant="outline">{m.serviceType}</Badge></TableCell>
                          <TableCell className="text-xs font-medium">{m.garageName}</TableCell>
                          <TableCell className="text-xs text-muted-foreground">{m.details}</TableCell>
                          <TableCell className="text-right font-bold text-xs text-rose-700 dark:text-rose-400">
                            ₹{Number(m.cost || 0).toLocaleString()}
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Edit Vehicle Dialog */}
      <Dialog open={isEditVehicleOpen} onOpenChange={setIsEditVehicleOpen}>
        <DialogContent className="max-w-lg rounded-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Pencil className="h-5 w-5 text-primary" />
              Edit Vehicle — {editingVehicle?.registrationNumber}
            </DialogTitle>
            <DialogDescription>Modify institutional vehicle details, operational status, and driver assignments.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleUpdateVehicle} className="space-y-4 pt-2">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="edit-regNo" className="text-xs font-bold">Registration Number *</Label>
                <Input id="edit-regNo" value={registrationNumber} onChange={(e) => setRegistrationNumber(e.target.value)} required className="text-xs rounded-xl uppercase font-mono" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-model" className="text-xs font-bold">Make & Model *</Label>
                <Input id="edit-model" value={makeModel} onChange={(e) => setMakeModel(e.target.value)} required className="text-xs rounded-xl" />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="edit-vType" className="text-xs font-bold">Category</Label>
                <Select value={vehicleType} onValueChange={(v: any) => setVehicleType(v)}>
                  <SelectTrigger className="text-xs rounded-xl"><SelectValue /></SelectTrigger>
                  <SelectContent className="rounded-xl text-xs">
                    <SelectItem value="Bus">Bus / Minibus</SelectItem>
                    <SelectItem value="Ambulance">Ambulance</SelectItem>
                    <SelectItem value="Seva Van">Seva Van / Utility</SelectItem>
                    <SelectItem value="Tractor">Tractor / Agricultural</SelectItem>
                    <SelectItem value="Car">Car / Inspection</SelectItem>
                    <SelectItem value="Truck">Truck / Logistics</SelectItem>
                    <SelectItem value="Other">Other</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-cap" className="text-xs font-bold">Capacity</Label>
                <Input id="edit-cap" type="number" value={capacity} onChange={(e) => setCapacity(Number(e.target.value))} className="text-xs rounded-xl" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-status" className="text-xs font-bold">Status</Label>
                <Select value={vehicleStatus} onValueChange={(v: any) => setVehicleStatus(v)}>
                  <SelectTrigger className="text-xs rounded-xl"><SelectValue /></SelectTrigger>
                  <SelectContent className="rounded-xl text-xs">
                    <SelectItem value="Active">Active Duty</SelectItem>
                    <SelectItem value="Under Maintenance">In Garage</SelectItem>
                    <SelectItem value="Decommissioned">Decommissioned</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="edit-driver" className="text-xs font-bold">Assigned Driver</Label>
                <Input id="edit-driver" placeholder="Driver name" value={driverName} onChange={(e) => setDriverName(e.target.value)} className="text-xs rounded-xl" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-driverPh" className="text-xs font-bold">Driver Phone</Label>
                <Input id="edit-driverPh" placeholder="Phone number" value={driverPhone} onChange={(e) => setDriverPhone(e.target.value)} className="text-xs rounded-xl" />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="edit-odo" className="text-xs font-bold">Odometer (km)</Label>
                <Input id="edit-odo" type="number" value={initialOdometer} onChange={(e) => setInitialOdometer(Number(e.target.value))} className="text-xs rounded-xl" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-insExp" className="text-xs font-bold">Insurance Expiry</Label>
                <Input id="edit-insExp" type="date" value={insuranceExpiry} onChange={(e) => setInsuranceExpiry(e.target.value)} className="text-xs rounded-xl" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-fitExp" className="text-xs font-bold">Fitness Expiry</Label>
                <Input id="edit-fitExp" type="date" value={fitnessExpiry} onChange={(e) => setFitnessExpiry(e.target.value)} className="text-xs rounded-xl" />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="edit-notes" className="text-xs font-bold">Vehicle Notes / Log</Label>
              <Input id="edit-notes" placeholder="Chassis No, RC Notes, Department..." value={vehicleNotes} onChange={(e) => setVehicleNotes(e.target.value)} className="text-xs rounded-xl" />
            </div>

            <DialogFooter className="pt-2">
              <Button type="button" variant="outline" onClick={() => setIsEditVehicleOpen(false)} className="rounded-xl text-xs">Cancel</Button>
              <Button type="submit" className="rounded-xl text-xs font-bold">Save Changes</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Vehicle Confirmation Dialog */}
      <AlertDialog open={isDeleteAlertOpen} onOpenChange={setIsDeleteAlertOpen}>
        <AlertDialogContent className="rounded-2xl max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-rose-600">
              <Trash2 className="h-5 w-5" />
              Decommission & Remove Vehicle?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-xs space-y-2">
              <span>
                Are you sure you want to permanently remove vehicle <strong className="text-foreground">{vehicleToDelete?.registrationNumber}</strong> ({vehicleToDelete?.makeModel}) from the institutional fleet roster?
              </span>
              <span className="block text-muted-foreground text-[11px]">
                Past fuel and maintenance expense logs will remain intact for audit purposes, but this vehicle will no longer be assigned to operations.
              </span>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2">
            <AlertDialogCancel className="rounded-xl text-xs">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteVehicle}
              className="bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold"
            >
              Confirm Deletion
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
