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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { format } from 'date-fns';
import {
  BedDouble,
  Users,
  CheckCircle2,
  Clock,
  Plus,
  Search,
  FileDown,
  DoorOpen,
  AlertCircle,
  Calendar,
  ShieldCheck,
  Home,
  KeyRound,
  Filter,
  CreditCard,
  Phone,
  MapPin
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import 'jspdf-autotable';
import '@/lib/pdf/autotable-compat';
import { generateSecurePdf } from '@/lib/secure-export';
import { useToast } from '@/hooks/use-toast';
import { Room, Guest, Booking } from '@/lib/types';

export function SaraiClient() {
  const {
    rooms,
    guests,
    bookings,
    addRoom,
    updateRoom,
    deleteRoom,
    addGuest,
    addBooking,
    updateBooking,
    currentUser,
  currentUserProfile,
  currentBranchId,
} = useData();

  const db = useFirestore();
  const { toast } = useToast();

  const [activeTab, setActiveTab] = React.useState('rooms');
  const [roomFilter, setRoomFilter] = React.useState<'All' | 'Available' | 'Occupied' | 'Reserved' | 'Maintenance'>('All');
  const [searchQuery, setSearchQuery] = React.useState('');

  // Dialog States
  const [isNewBookingOpen, setIsNewBookingOpen] = React.useState(false);
  const [isAddRoomOpen, setIsAddRoomOpen] = React.useState(false);
  const [selectedRoomForBooking, setSelectedRoomForBooking] = React.useState<string>('');

  // Booking Form State
  const [guestName, setGuestName] = React.useState('');
  const [guestPhone, setGuestPhone] = React.useState('');
  const [guestEmail, setGuestEmail] = React.useState('');
  const [idProofType, setIdProofType] = React.useState<'Aadhaar' | 'Passport' | 'Driving License' | 'Other'>('Aadhaar');
  const [idProofNumber, setIdProofNumber] = React.useState('');
  const [guestAddress, setGuestAddress] = React.useState('');
  const [roomId, setRoomId] = React.useState('');
  const [checkInDate, setCheckInDate] = React.useState(new Date().toISOString().split('T')[0]);
  const [checkOutDate, setCheckOutDate] = React.useState(
    new Date(Date.now() + 86400000).toISOString().split('T')[0]
  );
  const [bookingStatus, setBookingStatus] = React.useState<'Reserved' | 'Checked-In'>('Checked-In');
  const [totalAmount, setTotalAmount] = React.useState<number>(300);
  const [amountPaid, setAmountPaid] = React.useState<number>(300);
  const [securityDeposit, setSecurityDeposit] = React.useState<number>(500);
  const [paymentMode, setPaymentMode] = React.useState<'Cash' | 'Online/UPI' | 'Card'>('Cash');

  // New Room Form State
  const [roomNumber, setRoomNumber] = React.useState('');
  const [roomType, setRoomType] = React.useState<'Single' | 'Double' | 'Family' | 'Dormitory'>('Double');
  const [roomPrice, setRoomPrice] = React.useState<number>(350);
  const [roomCapacity, setRoomCapacity] = React.useState<number>(2);
  const [amenities, setAmenities] = React.useState<string[]>(['Attached Bath', 'Geyser']);

  // Calculated Stats
  const totalRoomsCount = rooms?.length || 0;
  const occupiedRoomsCount = rooms?.filter(r => r.status === 'Occupied').length || 0;
  const availableRoomsCount = rooms?.filter(r => r.status === 'Available').length || 0;
  const maintenanceRoomsCount = rooms?.filter(r => r.status === 'Maintenance').length || 0;
  const occupancyRate = totalRoomsCount > 0 ? Math.round((occupiedRoomsCount / totalRoomsCount) * 100) : 0;
  const totalCollection = bookings?.reduce((acc, b) => acc + (Number(b.amountPaid) || 0), 0) || 0;

  // Filtered Rooms
  const filteredRooms = React.useMemo(() => {
    if (!rooms) return [];
    return rooms.filter(room => {
      const matchesStatus = roomFilter === 'All' || room.status === roomFilter;
      const matchesSearch = room.roomNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
        room.type.toLowerCase().includes(searchQuery.toLowerCase());
      return matchesStatus && matchesSearch;
    });
  }, [rooms, roomFilter, searchQuery]);

  // Handle Create Booking
  const handleCreateBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!guestName || !guestPhone || !roomId || !idProofNumber) {
      toast({ title: 'Validation Error', description: 'Please fill all mandatory guest and room fields.', variant: 'destructive' });
      return;
    }

    try {
      // 1. Create or find guest
      const newGuestId = await addGuest({
        name: guestName,
        phone: guestPhone,
        email: guestEmail || undefined,
        idProofType,
        idProofNumber,
        address: guestAddress || 'Not Provided'
      });

      // 2. Create Booking
      await addBooking({
        roomId,
        guestId: newGuestId,
        checkInDate,
        checkOutDate,
        status: bookingStatus,
        totalAmount: Number(totalAmount) || 0,
        amountPaid: Number(amountPaid) || 0,
        securityDeposit: Number(securityDeposit) || 0,
        paymentMode
      });

      toast({
        title: 'Booking Confirmed',
        description: `Room successfully allocated to ${guestName}.`,
      });

      // Reset form
      setIsNewBookingOpen(false);
      setGuestName('');
      setGuestPhone('');
      setGuestEmail('');
      setIdProofNumber('');
      setGuestAddress('');
    } catch (err: unknown) {
      toast({ title: 'Booking Failed', description: (err instanceof Error ? err.message : String(err)) || 'Could not complete booking', variant: 'destructive' });
    }
  };

  // Handle Add Room
  const handleAddRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomNumber) {
      toast({ title: 'Validation Error', description: 'Room number is required.', variant: 'destructive' });
      return;
    }

    try {
      await addRoom({
        roomNumber,
        type: roomType,
        status: 'Available',
        pricePerNight: Number(roomPrice) || 0,
        capacity: Number(roomCapacity) || 1,
        amenities
      });

      toast({ title: 'Room Added', description: `Room ${roomNumber} added to inventory.` });
      setIsAddRoomOpen(false);
      setRoomNumber('');
    } catch (err: unknown) {
      toast({ title: 'Error', description: (err instanceof Error ? err.message : String(err)), variant: 'destructive' });
    }
  };

  // Download Secure Verified Booking Slip
  const handleDownloadSlip = async (booking: Booking) => {
    try {
      const room = rooms?.find(r => r.id === booking.roomId);
      const guest = guests?.find(g => g.id === booking.guestId);

      const doc = new jsPDF();

      // Title & Gurdwara Header
      doc.setFontSize(18);
      doc.setTextColor(30, 41, 59);
      doc.text('SGPC Ledger SARAI & GUEST HOUSE ALLOCATION SLIP', 105, 25, { align: 'center' });

      doc.setFontSize(10);
      doc.setTextColor(100, 116, 139);
      doc.text('Official Verifiable Accommodation Voucher • Anti-Counterfeit Stamped', 105, 32, { align: 'center' });

      // Divider
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.5);
      doc.line(20, 38, 190, 38);

      // Details Table
      const slipDetails = [
        ['Booking Reference ID', booking.id],
        ['Guest Full Name', guest?.name || 'Pilgrim / Yatri'],
        ['Contact Phone', guest?.phone || 'N/A'],
        ['ID Verification', `${guest?.idProofType || 'ID'}: ${guest?.idProofNumber || 'Verified'}`],
        ['Address', guest?.address || 'N/A'],
        ['Room Number & Type', `Room ${room?.roomNumber || 'N/A'} (${room?.type || 'Standard'})`],
        ['Check-In Date', format(new Date(booking.checkInDate), 'dd MMM yyyy')],
        ['Check-Out Date', format(new Date(booking.checkOutDate), 'dd MMM yyyy')],
        ['Room Rent Paid', `INR ${Number(booking.amountPaid || 0).toLocaleString()}`],
        ['Refundable Security Deposit', `INR ${Number(booking.securityDeposit || 0).toLocaleString()}`],
        ['Payment Method', booking.paymentMode],
        ['Current Booking Status', booking.status.toUpperCase()],
      ];

      (doc as any).autoTable({
        startY: 45,
        head: [['Specification', 'Official Allotment Details']],
        body: slipDetails,
        theme: 'striped',
        headStyles: { fillColor: [30, 58, 138], textColor: 255, fontStyle: 'bold' },
        styles: { fontSize: 9, cellPadding: 4 },
        columnStyles: {
          0: { fontStyle: 'bold', width: 60 },
          1: { width: 110 }
        }
      });

      // Rules notice
      const finalY = (doc as any).lastAutoTable.finalY + 10;
      doc.setFontSize(8);
      doc.setTextColor(148, 163, 184);
      doc.text('Rules & Guidelines:', 20, finalY);
      doc.text('1. Smoking, alcohol, and non-vegetarian food are strictly prohibited in the Sarai premises.', 20, finalY + 5);
      doc.text('2. Please deposit room keys at the reception desk during check-out to reclaim security deposit.', 20, finalY + 10);
      doc.text('3. This slip is digitally verified. Authenticity can be verified by scanning the QR code below.', 20, finalY + 15);

      // Stamp with Secure QR code and save log to Firestore
      await generateSecurePdf(
        db,
        doc,
        `Sarai Allotment Slip - Room ${room?.roomNumber || ''} - ${guest?.name || ''}`,
        currentUser?.uid || 'system',
        currentBranchId || 'main',
        {
          creatorName: currentUserProfile?.displayName || currentUserProfile?.name || 'Sarai Manager',
          creatorEmail: currentUserProfile?.email || currentUser?.email || undefined,
          creatorRole: currentUserProfile?.role || 'Branch User',
          branchName: currentUserProfile?.branchName || currentBranchId || 'SGPC Ledger Sarai Desk',
          approvalStatus: 'Branch Approved',
          isApproved: true,
          approverName: currentUserProfile?.displayName || 'Sarai Desk Officer',
          signatoryAuthority: 'SGPC Ledger Sarai Administration',
        }
      );

      doc.save(`Sarai_Slip_${room?.roomNumber || 'Booking'}_${booking.id.slice(0, 6)}.pdf`);

      toast({
        title: 'Secure Slip Generated',
        description: 'Document generated with verifiable anti-counterfeit QR code.',
      });
    } catch (err: unknown) {
      toast({ title: 'Export Failed', description: (err instanceof Error ? err.message : String(err)), variant: 'destructive' });
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-3xl font-bold tracking-tight text-brand-900 dark:text-brand-100">
              Sarai & Guest House Management
            </h2>
            <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200">
              Live Registry
            </Badge>
          </div>
          <p className="text-muted-foreground mt-1 text-sm sm:text-base">
            Manage room inventory, pilgrim check-ins, guest identity verification, and anti-counterfeit booking slips.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Dialog open={isAddRoomOpen} onOpenChange={setIsAddRoomOpen}>
            <DialogTrigger asChild>
              <Button variant="outline" className="gap-2">
                <Plus className="w-4 h-4" /> Add Room
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Add New Room to Sarai</DialogTitle>
                <DialogDescription>Register a new room or dormitory block in the inventory.</DialogDescription>
              </DialogHeader>
              <form onSubmit={handleAddRoom} className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="roomNumber">Room Number / Block *</Label>
                    <Input
                      id="roomNumber"
                      placeholder="e.g. 101, 204, Dorm-B"
                      value={roomNumber}
                      onChange={(e) => setRoomNumber(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="roomType">Room Type</Label>
                    <Select value={roomType} onValueChange={(v: any) => setRoomType(v)}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Single">Single Room</SelectItem>
                        <SelectItem value="Double">Double Room</SelectItem>
                        <SelectItem value="Family">Family Suite</SelectItem>
                        <SelectItem value="Dormitory">Dormitory Hall</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="capacity">Capacity (Guests)</Label>
                    <Input
                      id="capacity"
                      type="number"
                      min={1}
                      value={roomCapacity}
                      onChange={(e) => setRoomCapacity(Number(e.target.value))}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="price">Rent per Night (₹)</Label>
                    <Input
                      id="price"
                      type="number"
                      min={0}
                      value={roomPrice}
                      onChange={(e) => setRoomPrice(Number(e.target.value))}
                    />
                  </div>
                </div>

                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setIsAddRoomOpen(false)}>
                    Cancel
                  </Button>
                  <Button type="submit">Save Room</Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>

          <Dialog open={isNewBookingOpen} onOpenChange={setIsNewBookingOpen}>
            <DialogTrigger asChild>
              <Button className="gap-2 bg-brand-600 hover:bg-brand-700 text-white">
                <DoorOpen className="w-4 h-4" /> New Booking
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-2xl">
              <DialogHeader>
                <DialogTitle>Sarai Room Allotment & Check-In</DialogTitle>
                <DialogDescription>
                  Enter pilgrim identity details and allocate an available room.
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleCreateBooking} className="space-y-4">
                <div className="bg-brand-50/50 dark:bg-brand-900/20 p-3 rounded-lg border border-brand-100 dark:border-brand-800">
                  <h4 className="text-xs font-semibold text-brand-900 dark:text-brand-200 uppercase tracking-wider mb-2">
                    Guest Identity & KYC Details
                  </h4>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label htmlFor="guestName" className="text-xs">Full Name *</Label>
                      <Input
                        id="guestName"
                        placeholder="Sardar Amarjit Singh"
                        value={guestName}
                        onChange={(e) => setGuestName(e.target.value)}
                        required
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="guestPhone" className="text-xs">Phone Number *</Label>
                      <Input
                        id="guestPhone"
                        placeholder="9876543210"
                        value={guestPhone}
                        onChange={(e) => setGuestPhone(e.target.value)}
                        required
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="idProofType" className="text-xs">Government ID Proof *</Label>
                      <Select value={idProofType} onValueChange={(v: any) => setIdProofType(v)}>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Aadhaar">Aadhaar Card</SelectItem>
                          <SelectItem value="Passport">Passport</SelectItem>
                          <SelectItem value="Driving License">Driving License</SelectItem>
                          <SelectItem value="Other">Voter ID / Other</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="idProofNumber" className="text-xs">ID Proof Number *</Label>
                      <Input
                        id="idProofNumber"
                        placeholder="XXXX-XXXX-XXXX"
                        value={idProofNumber}
                        onChange={(e) => setIdProofNumber(e.target.value)}
                        required
                      />
                    </div>
                    <div className="col-span-2 space-y-1">
                      <Label htmlFor="guestAddress" className="text-xs">Permanent Address</Label>
                      <Input
                        id="guestAddress"
                        placeholder="City, State, Country"
                        value={guestAddress}
                        onChange={(e) => setGuestAddress(e.target.value)}
                      />
                    </div>
                  </div>
                </div>

                <div className="bg-slate-50 dark:bg-slate-900/50 p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                  <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-2">
                    Room & Stay Details
                  </h4>
                  <div className="grid grid-cols-3 gap-3">
                    <div className="space-y-1">
                      <Label htmlFor="selectRoom" className="text-xs">Select Room *</Label>
                      <Select value={roomId} onValueChange={setRoomId}>
                        <SelectTrigger>
                          <SelectValue placeholder="Choose room..." />
                        </SelectTrigger>
                        <SelectContent>
                          {rooms?.filter(r => r.status === 'Available').map(r => (
                            <SelectItem key={r.id} value={r.id}>
                              Room {r.roomNumber} ({r.type} - ₹{r.pricePerNight})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="checkInDate" className="text-xs">Check-In Date</Label>
                      <Input
                        id="checkInDate"
                        type="date"
                        value={checkInDate}
                        onChange={(e) => setCheckInDate(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="checkOutDate" className="text-xs">Check-Out Date</Label>
                      <Input
                        id="checkOutDate"
                        type="date"
                        value={checkOutDate}
                        onChange={(e) => setCheckOutDate(e.target.value)}
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-4 gap-3">
                  <div className="space-y-1">
                    <Label htmlFor="amountPaid" className="text-xs">Room Rent (₹)</Label>
                    <Input
                      id="amountPaid"
                      type="number"
                      value={amountPaid}
                      onChange={(e) => {
                        setAmountPaid(Number(e.target.value));
                        setTotalAmount(Number(e.target.value));
                      }}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="securityDeposit" className="text-xs">Deposit (₹)</Label>
                    <Input
                      id="securityDeposit"
                      type="number"
                      value={securityDeposit}
                      onChange={(e) => setSecurityDeposit(Number(e.target.value))}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="paymentMode" className="text-xs">Payment Mode</Label>
                    <Select value={paymentMode} onValueChange={(v: any) => setPaymentMode(v)}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Cash">Cash</SelectItem>
                        <SelectItem value="Online/UPI">Online / UPI</SelectItem>
                        <SelectItem value="Card">Card</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="bookingStatus" className="text-xs">Initial Status</Label>
                    <Select value={bookingStatus} onValueChange={(v: any) => setBookingStatus(v)}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Checked-In">Immediate Check-In</SelectItem>
                        <SelectItem value="Reserved">Advance Reservation</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <DialogFooter className="pt-2">
                  <Button type="button" variant="outline" onClick={() => setIsNewBookingOpen(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" className="bg-brand-600 hover:bg-brand-700 text-white">
                    Confirm Allotment
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border-brand-100 dark:border-brand-800 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Total Rooms</CardTitle>
            <BedDouble className="w-5 h-5 text-brand-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalRoomsCount}</div>
            <p className="text-xs text-muted-foreground mt-1">Across all Sarai wings</p>
          </CardContent>
        </Card>

        <Card className="border-brand-100 dark:border-brand-800 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Occupied</CardTitle>
            <KeyRound className="w-5 h-5 text-amber-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-amber-600">{occupiedRoomsCount}</div>
            <p className="text-xs text-muted-foreground mt-1">{occupancyRate}% occupancy rate</p>
          </CardContent>
        </Card>

        <Card className="border-brand-100 dark:border-brand-800 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Available</CardTitle>
            <CheckCircle2 className="w-5 h-5 text-emerald-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-emerald-600">{availableRoomsCount}</div>
            <p className="text-xs text-muted-foreground mt-1">Ready for pilgrim check-in</p>
          </CardContent>
        </Card>

        <Card className="border-brand-100 dark:border-brand-800 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Rent Revenue</CardTitle>
            <CreditCard className="w-5 h-5 text-blue-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-blue-600">₹{Number(totalCollection || 0).toLocaleString()}</div>
            <p className="text-xs text-muted-foreground mt-1">Total revenue collected</p>
          </CardContent>
        </Card>
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="bg-brand-50/60 dark:bg-brand-900/20 p-1 border border-brand-100/50">
          <TabsTrigger value="rooms" className="gap-2">
            <BedDouble className="w-4 h-4" /> Room Inventory Matrix
          </TabsTrigger>
          <TabsTrigger value="bookings" className="gap-2">
            <Calendar className="w-4 h-4" /> Bookings & Check-Ins
          </TabsTrigger>
          <TabsTrigger value="guests" className="gap-2">
            <Users className="w-4 h-4" /> Guest Directory & KYC
          </TabsTrigger>
        </TabsList>

        {/* Tab 1: Room Inventory Matrix */}
        <TabsContent value="rooms" className="space-y-4">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-semibold text-muted-foreground uppercase">Filter Status:</span>
              {(['All', 'Available', 'Occupied', 'Reserved', 'Maintenance'] as const).map(filter => (
                <Button
                  key={filter}
                  variant={roomFilter === filter ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setRoomFilter(filter)}
                  className="text-xs h-7"
                >
                  {filter}
                </Button>
              ))}
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search room # or type..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 h-8 text-xs"
              />
            </div>
          </div>

          {filteredRooms.length === 0 ? (
            <Card className="border-dashed">
              <CardContent className="py-12 text-center text-muted-foreground">
                <BedDouble className="w-12 h-12 mx-auto mb-3 opacity-20" />
                <p>No rooms found matching the selected criteria.</p>
                <Button
                  variant="link"
                  onClick={() => { setRoomFilter('All'); setSearchQuery(''); }}
                  className="mt-2 text-xs"
                >
                  Clear Filters
                </Button>
              </CardContent>
            </Card>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
              {filteredRooms.map(room => {
                const isOccupied = room.status === 'Occupied';
                const isAvailable = room.status === 'Available';
                const isMaintenance = room.status === 'Maintenance';
                const isReserved = room.status === 'Reserved';

                return (
                  <Card
                    key={room.id}
                    className={`transition-all hover:shadow-md border ${
                      isOccupied
                        ? 'border-amber-200 bg-amber-50/20 dark:border-amber-900/40 dark:bg-amber-950/10'
                        : isAvailable
                        ? 'border-emerald-200 bg-emerald-50/20 dark:border-emerald-900/40 dark:bg-emerald-950/10'
                        : isMaintenance
                        ? 'border-rose-200 bg-rose-50/20 dark:border-rose-900/40 dark:bg-rose-950/10'
                        : 'border-blue-200 bg-blue-50/20 dark:border-blue-900/40 dark:bg-blue-950/10'
                    }`}
                  >
                    <CardHeader className="pb-2 flex flex-row items-start justify-between">
                      <div>
                        <div className="text-xl font-extrabold text-slate-900 dark:text-slate-100">
                          Room {room.roomNumber}
                        </div>
                        <div className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                          <Users className="w-3 h-3" /> Max {room.capacity} Persons • {room.type}
                        </div>
                      </div>
                      <Badge
                        className={`${
                          isOccupied
                            ? 'bg-amber-100 text-amber-800 border-amber-300'
                            : isAvailable
                            ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                            : isMaintenance
                            ? 'bg-rose-100 text-rose-800 border-rose-300'
                            : 'bg-blue-100 text-blue-800 border-blue-300'
                        }`}
                      >
                        {room.status}
                      </Badge>
                    </CardHeader>

                    <CardContent className="space-y-3 pt-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-muted-foreground">Rent:</span>
                        <span className="font-semibold text-brand-900 dark:text-brand-100">
                          ₹{room.pricePerNight} / night
                        </span>
                      </div>

                      {room.amenities && room.amenities.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {room.amenities.map((a, i) => (
                            <span
                              key={i}
                              className="text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 px-1.5 py-0.5 rounded"
                            >
                              {a}
                            </span>
                          ))}
                        </div>
                      )}

                      <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                        {isAvailable && (
                          <Button
                            size="sm"
                            className="w-full text-xs h-7 bg-brand-600 hover:bg-brand-700"
                            onClick={() => {
                              setRoomId(room.id);
                              setAmountPaid(room.pricePerNight);
                              setTotalAmount(room.pricePerNight);
                              setIsNewBookingOpen(true);
                            }}
                          >
                            Allocate Room
                          </Button>
                        )}

                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-[10px] h-7 text-muted-foreground"
                          onClick={() => {
                            const nextStatus = room.status === 'Maintenance' ? 'Available' : 'Maintenance';
                            updateRoom(room.id, { status: nextStatus });
                          }}
                        >
                          {room.status === 'Maintenance' ? 'Clear Maintenance' : 'Set Maintenance'}
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>

        {/* Tab 2: Bookings & Check-Ins Table */}
        <TabsContent value="bookings" className="space-y-4">
          <Card className="border-brand-100/60 dark:border-brand-800/60 shadow-md">
            <CardHeader className="bg-gradient-to-r from-brand-50/50 to-transparent dark:from-brand-900/20">
              <CardTitle>Active & Historical Bookings</CardTitle>
              <CardDescription>
                Live log of pilgrim accommodation, security deposit refunds, and verifiable slips.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader className="bg-brand-50/30 dark:bg-brand-900/10">
                  <TableRow>
                    <TableHead>Slip / ID</TableHead>
                    <TableHead>Guest Name & Contact</TableHead>
                    <TableHead>Room</TableHead>
                    <TableHead>Stay Duration</TableHead>
                    <TableHead>Financials</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {bookings?.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center py-12 text-muted-foreground">
                        No bookings recorded yet. Click &quot;New Booking&quot; above to check in a guest.
                      </TableCell>
                    </TableRow>
                  ) : (
                    bookings?.map(booking => {
                      const room = rooms?.find(r => r.id === booking.roomId);
                      const guest = guests?.find(g => g.id === booking.guestId);

                      return (
                        <TableRow key={booking.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                          <TableCell className="font-mono text-xs font-semibold text-brand-900 dark:text-brand-300">
                            #{booking.id.slice(0, 8).toUpperCase()}
                          </TableCell>
                          <TableCell>
                            <div className="font-medium text-slate-900 dark:text-slate-100">
                              {guest?.name || 'Guest / Pilgrim'}
                            </div>
                            <div className="text-xs text-muted-foreground flex items-center gap-1">
                              <Phone className="w-3 h-3" /> {guest?.phone || 'N/A'}
                            </div>
                          </TableCell>
                          <TableCell>
                            <span className="font-semibold text-slate-800 dark:text-slate-200">
                              Room {room?.roomNumber || 'N/A'}
                            </span>
                            <div className="text-xs text-muted-foreground">{room?.type || 'Standard'}</div>
                          </TableCell>
                          <TableCell className="text-xs">
                            <div>In: {format(new Date(booking.checkInDate), 'dd MMM yyyy')}</div>
                            <div className="text-muted-foreground">
                              Out: {format(new Date(booking.checkOutDate), 'dd MMM yyyy')}
                            </div>
                          </TableCell>
                          <TableCell className="text-xs">
                            <div className="font-semibold text-slate-900 dark:text-slate-100">
                              Paid: ₹{booking.amountPaid}
                            </div>
                            <div className="text-muted-foreground">Deposit: ₹{booking.securityDeposit}</div>
                          </TableCell>
                          <TableCell>
                            <Badge
                              className={`${
                                booking.status === 'Checked-In'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : booking.status === 'Reserved'
                                  ? 'bg-blue-100 text-blue-800'
                                  : booking.status === 'Checked-Out'
                                  ? 'bg-slate-100 text-slate-800'
                                  : 'bg-rose-100 text-rose-800'
                              }`}
                            >
                              {booking.status}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex items-center justify-end gap-1">
                              {booking.status === 'Reserved' && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="text-xs h-7"
                                  onClick={() => updateBooking(booking.id, { status: 'Checked-In' })}
                                >
                                  Check-In
                                </Button>
                              )}
                              {booking.status === 'Checked-In' && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="text-xs h-7 text-amber-700 hover:text-amber-800 border-amber-200"
                                  onClick={() => updateBooking(booking.id, { status: 'Checked-Out' })}
                                >
                                  Check-Out
                                </Button>
                              )}
                              <Button
                                size="sm"
                                variant="ghost"
                                className="text-xs h-7 gap-1 text-brand-700 hover:text-brand-800"
                                onClick={() => handleDownloadSlip(booking)}
                                title="Download Verifiable Anti-Fake Allotment Slip"
                              >
                                <FileDown className="w-3.5 h-3.5" /> Slip
                              </Button>
                            </div>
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

        {/* Tab 3: Guests Directory */}
        <TabsContent value="guests" className="space-y-4">
          <Card className="border-brand-100/60 dark:border-brand-800/60 shadow-md">
            <CardHeader className="bg-gradient-to-r from-brand-50/50 to-transparent dark:from-brand-900/20">
              <CardTitle>Pilgrim & Guest KYC Directory</CardTitle>
              <CardDescription>
                Centralized registry of verified guest identities and government ID records.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader className="bg-brand-50/30 dark:bg-brand-900/10">
                  <TableRow>
                    <TableHead>Guest Name</TableHead>
                    <TableHead>Phone / Email</TableHead>
                    <TableHead>Identity Document</TableHead>
                    <TableHead>Permanent Address</TableHead>
                    <TableHead>Verification</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {guests?.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center py-12 text-muted-foreground">
                        No guests registered in directory.
                      </TableCell>
                    </TableRow>
                  ) : (
                    guests?.map(guest => (
                      <TableRow key={guest.id}>
                        <TableCell className="font-medium text-slate-900 dark:text-slate-100">
                          {guest.name}
                        </TableCell>
                        <TableCell className="text-xs">
                          <div>{guest.phone}</div>
                          {guest.email && <div className="text-muted-foreground">{guest.email}</div>}
                        </TableCell>
                        <TableCell className="text-xs">
                          <span className="font-semibold text-slate-700 dark:text-slate-300">
                            {guest.idProofType}:
                          </span>{' '}
                          <span className="font-mono text-muted-foreground">{guest.idProofNumber}</span>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {guest.address}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200 gap-1 text-[11px]">
                            <ShieldCheck className="w-3 h-3" /> Verified KYC
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
