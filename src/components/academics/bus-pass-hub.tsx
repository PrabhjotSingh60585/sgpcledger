'use client';

import * as React from 'react';
import { useState, useEffect, useMemo, useCallback } from 'react';
import { useData } from '@/context/data-context';
import { useAuth } from '@/firebase/provider';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Bus,
  Printer,
  Plus,
  Search,
  MapPin,
  Calendar,
  CreditCard,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  QrCode,
  DollarSign,
  User,
  Palette,
  Layout,
  Trash2,
  Edit2,
  RefreshCw,
  Archive,
  Download,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { BusPass } from '@/lib/types';
import { ThemeDesignStudio, AcademicThemeConfig, ACADEMIC_THEME_PRESETS } from './theme-design-studio';
import { TemplateLayoutStudio, AcademicTemplate } from './template-layout-studio';

export function BusPassHub() {
  const { currentUser, currentUserProfile, branches, transportRoutes, vehicles, students, employees } = useData();
  const { toast } = useToast();
  const auth = useAuth();

  const [passes, setPasses] = useState<BusPass[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [routeFilter, setRouteFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  // Dialogs
  const [isIssueOpen, setIsIssueOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isThemeOpen, setIsThemeOpen] = useState(false);
  const [isTemplateOpen, setIsTemplateOpen] = useState(false);
  const [selectedPassForPrint, setSelectedPassForPrint] = useState<BusPass | null>(null);
  const [editingPass, setEditingPass] = useState<BusPass | null>(null);

  // Active theme
  const [activeTheme, setActiveTheme] = useState<AcademicThemeConfig>(ACADEMIC_THEME_PRESETS[0]);

  // Form state
  const [formPass, setFormPass] = useState<Partial<BusPass>>({
    targetType: 'student',
    holderName: '',
    holderId: '',
    classOrDesignation: '',
    routeNumber: '',
    pickupStop: '',
    dropStop: 'Campus Main Gate',
    busNumber: '',
    seatNumber: '',
    validFrom: new Date().toISOString().split('T')[0],
    validUpto: '2027-03-31',
    fareAmount: 0,
    fareStatus: 'paid',
  });

  const getAuthToken = useCallback(async () => {
    try {
      if (auth?.currentUser) return await auth.currentUser.getIdToken();
    } catch {}
    return '';
  }, [auth]);

  // Load passes from cloud registry
  const loadPasses = useCallback(async () => {
    setIsLoading(true);
    try {
      const token = await getAuthToken();
      const branchId = currentUserProfile?.branchId;
      const res = await fetch(`/api/academics/records?module=bus_pass&branchId=${branchId || ''}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setPasses(data.records || []);
      }
    } catch (e: any) {
      console.warn('Could not load bus passes:', e);
    } finally {
      setIsLoading(false);
    }
  }, [currentUserProfile, getAuthToken]);

  useEffect(() => {
    loadPasses();
  }, [loadPasses]);

  // Auto-fill student/staff details when selecting ID
  const handleHolderSelection = (holderId: string, type: 'student' | 'staff') => {
    if (type === 'student') {
      const st = (students || []).find(s => s.id === holderId || s.admissionNo === holderId);
      if (st) {
        setFormPass(prev => ({
          ...prev,
          holderId: st.admissionNo || st.id,
          holderName: st.name,
          classOrDesignation: st.className ? `Class ${st.className} ${st.section || ''}` : prev.classOrDesignation,
          pickupStop: st.transportStop || prev.pickupStop,
          routeNumber: st.transportRouteId || prev.routeNumber,
        }));
      }
    } else {
      const emp = (employees || []).find(e => e.id === holderId || e.empCode === holderId);
      if (emp) {
        setFormPass(prev => ({
          ...prev,
          holderId: emp.empCode || emp.id,
          holderName: emp.name,
          classOrDesignation: emp.designation || 'Faculty / Staff',
        }));
      }
    }
  };

  // Issue / Create Pass
  const handleSavePass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formPass.holderName || !formPass.holderId || !formPass.pickupStop) {
      toast({ variant: 'destructive', title: 'Missing Information', description: 'Name, ID, and Pickup Stop are required.' });
      return;
    }

    try {
      const token = await getAuthToken();
      const passNumber = editingPass?.passNumber || `BP-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
      const passData: BusPass = {
        id: editingPass?.id || `bp_${Date.now()}`,
        passNumber,
        branchId: currentUserProfile?.branchId || 'main_branch',
        branchName: currentUserProfile?.branchName || 'Sri Guru Ram Das Institute',
        targetType: (formPass.targetType as any) || 'student',
        holderId: formPass.holderId,
        holderName: formPass.holderName,
        classOrDesignation: formPass.classOrDesignation || '',
        routeNumber: formPass.routeNumber || 'Main Express',
        pickupStop: formPass.pickupStop,
        dropStop: formPass.dropStop || 'Campus Main Gate',
        busNumber: formPass.busNumber || 'PB-02-BUS-01',
        seatNumber: formPass.seatNumber || '',
        validFrom: formPass.validFrom || new Date().toISOString().split('T')[0],
        validUpto: formPass.validUpto || '2027-03-31',
        fareAmount: Number(formPass.fareAmount) || 0,
        fareStatus: (formPass.fareStatus as any) || 'paid',
        qrCodeData: `SGPC:BUSPASS:${passNumber}:${formPass.holderName.replace(/\s+/g, '')}`,
        status: editingPass?.status || 'active',
      };

      const res = await fetch('/api/academics/records', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          module: 'bus_pass',
          action: 'save',
          recordId: editingPass?.id,
          recordData: passData,
        }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        toast({ title: editingPass ? 'Pass Updated' : 'Pass Issued', description: `Transit pass ${passNumber} saved in database.` });
        setIsIssueOpen(false);
        setIsEditOpen(false);
        setEditingPass(null);
        loadPasses();
        setSelectedPassForPrint(passData);
      } else {
        toast({ variant: 'destructive', title: 'Save Failed', description: data.error });
      }
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Network Error', description: err.message });
    }
  };

  // Delete / Revoke Pass
  const handleDeletePass = async (passId: string, passNo: string) => {
    if (!confirm(`Are you sure you want to permanently revoke and remove bus pass ${passNo}?`)) return;

    try {
      const token = await getAuthToken();
      const res = await fetch('/api/academics/records', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          module: 'bus_pass',
          action: 'delete',
          recordId: passId,
        }),
      });

      if (res.ok) {
        toast({ title: 'Pass Revoked', description: `Transit pass ${passNo} archived and deleted.` });
        loadPasses();
      }
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Action Failed', description: err.message });
    }
  };

  const openEditModal = (pass: BusPass) => {
    setEditingPass(pass);
    setFormPass(pass);
    setIsEditOpen(true);
  };

  const handleTriggerPrint = (pass?: BusPass) => {
    if (pass) setSelectedPassForPrint(pass);
    setTimeout(() => {
      window.print();
    }, 200);
  };

  const filteredPasses = useMemo(() => {
    return passes.filter(p => {
      const q = searchQuery.toLowerCase();
      const matchesSearch =
        (p.holderName || p.name || '').toLowerCase().includes(q) ||
        (p.holderId || p.identifier || '').toLowerCase().includes(q) ||
        (p.passNumber || '').toLowerCase().includes(q) ||
        (p.pickupStop || p.stopName || '').toLowerCase().includes(q);
      const matchesRoute = routeFilter === 'all' || (p.routeNumber || p.routeName) === routeFilter;
      const matchesStatus = statusFilter === 'all' || p.status === statusFilter || p.fareStatus === statusFilter;
      return matchesSearch && matchesRoute && matchesStatus;
    });
  }, [passes, searchQuery, routeFilter, statusFilter]);

  const uniqueRoutes = useMemo(() => {
    return Array.from(new Set(passes.map(p => p.routeNumber || p.routeName).filter(Boolean))) as string[];
  }, [passes]);

  return (
    <div className="space-y-6">
      {/* Printable Pass Target */}
      <div id="bus-pass-print-target" className="hidden print:block print:p-6">
        {selectedPassForPrint && (
          <div className="mx-auto w-[420px] rounded-2xl border-2 border-amber-600 bg-white text-slate-900 p-6 shadow-none overflow-hidden relative">
            <div className="flex items-center justify-between border-b-2 border-amber-500 pb-3">
              <div>
                <h2 className="text-xs font-black tracking-wider text-amber-700 uppercase">
                  {selectedPassForPrint.branchName || 'SGPC INSTITUTION'}
                </h2>
                <p className="text-[10px] text-slate-500">Official Institutional Transport Board</p>
              </div>
              <div className="px-2 py-1 rounded bg-amber-100 text-amber-800 text-[11px] font-black uppercase font-mono">
                {selectedPassForPrint.passNumber}
              </div>
            </div>

            <div className="flex items-center gap-4 my-4">
              <div className="h-14 w-14 rounded-full border-2 border-amber-500/50 bg-amber-50 flex items-center justify-center text-amber-600">
                <Bus className="h-8 w-8 text-amber-600" />
              </div>
              <div>
                <h3 className="text-lg font-black text-slate-900">{selectedPassForPrint.holderName}</h3>
                <p className="text-xs font-semibold text-amber-700">{selectedPassForPrint.classOrDesignation}</p>
                <p className="text-[11px] text-slate-500 font-mono">ID: {selectedPassForPrint.holderId}</p>
              </div>
            </div>

            <div className="space-y-2 text-xs bg-slate-50 p-3 rounded-lg border border-slate-200">
              <div className="flex justify-between">
                <span className="font-semibold text-slate-500">Assigned Route:</span>
                <span className="font-bold text-slate-800">{selectedPassForPrint.routeNumber}</span>
              </div>
              <div className="flex justify-between">
                <span className="font-semibold text-slate-500">Boarding / Pickup Stop:</span>
                <span className="font-bold text-amber-700">{selectedPassForPrint.pickupStop}</span>
              </div>
              <div className="flex justify-between">
                <span className="font-semibold text-slate-500">Drop Stop:</span>
                <span className="font-medium text-slate-700">{selectedPassForPrint.dropStop}</span>
              </div>
              <div className="flex justify-between">
                <span className="font-semibold text-slate-500">Bus Vehicle & Seat:</span>
                <span className="font-mono font-bold text-slate-800">
                  {selectedPassForPrint.busNumber} {selectedPassForPrint.seatNumber ? `(Seat #${selectedPassForPrint.seatNumber})` : ''}
                </span>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-1.5">
                <span className="font-semibold text-slate-500">Validity Period:</span>
                <span className="font-bold text-emerald-600">
                  {selectedPassForPrint.validFrom} to {selectedPassForPrint.validUpto}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="font-semibold text-slate-500">Fare Payment Status:</span>
                <span className="font-bold uppercase text-emerald-700">
                  {selectedPassForPrint.fareStatus} (₹{selectedPassForPrint.fareAmount})
                </span>
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-dashed border-slate-300 flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-[10px] text-slate-500 font-mono">
                <QrCode className="h-9 w-9 text-slate-800" />
                <div>
                  <div className="font-bold text-slate-700">DIGITAL PASS QR</div>
                  <div>SHOW TO BUS CONDUCTOR</div>
                </div>
              </div>
              <div className="text-right">
                <div className="text-[9px] text-slate-400">Authorized Signature</div>
                <div className="text-[11px] font-bold text-slate-800 mt-1">TRANSPORT IN-CHARGE</div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Screen View */}
      <div className="print:hidden space-y-6">
        {/* Header */}
        <div className={`flex flex-col gap-4 rounded-3xl border border-primary/20 bg-gradient-to-r ${activeTheme.headerGradient} p-6 shadow-sm backdrop-blur md:flex-row md:items-center md:justify-between text-white`}>
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold text-white">
              <Bus className="h-3.5 w-3.5" />
              <span>Campus Transport & Fleet Operations</span>
            </div>
            <h1 className="text-2xl font-black tracking-tight md:text-3xl">
              Bus Pass & Transit Pass Hub
            </h1>
            <p className="text-xs text-white/80 max-w-xl">
              Issue, inspect, and print institutional bus passes with route allocations, pickup stops, fee clearances, and QR verification.
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsThemeOpen(true)}
              className="h-9 rounded-xl border-white/20 bg-white/10 hover:bg-white/20 text-white font-bold text-xs gap-1.5"
            >
              <Palette className="h-3.5 w-3.5" />
              <span>Theme Studio</span>
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsTemplateOpen(true)}
              className="h-9 rounded-xl border-white/20 bg-white/10 hover:bg-white/20 text-white font-bold text-xs gap-1.5"
            >
              <Layout className="h-3.5 w-3.5" />
              <span>Layout Studio</span>
            </Button>

            <Button
              size="sm"
              onClick={() => {
                setEditingPass(null);
                setFormPass({
                  targetType: 'student',
                  holderName: '',
                  holderId: '',
                  classOrDesignation: '',
                  routeNumber: (transportRoutes && transportRoutes[0]?.routeNumber) || '',
                  pickupStop: '',
                  dropStop: 'Campus Main Gate',
                  busNumber: (vehicles && vehicles[0]?.registrationNumber) || '',
                  seatNumber: '',
                  validFrom: new Date().toISOString().split('T')[0],
                  validUpto: '2027-03-31',
                  fareAmount: 0,
                  fareStatus: 'paid',
                });
                setIsIssueOpen(true);
              }}
              className="h-9 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-black text-xs gap-1.5 shadow-md"
            >
              <Plus className="h-4 w-4" />
              <span>Issue Bus Pass</span>
            </Button>
          </div>
        </div>

        {/* Search & Filters */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="relative w-full sm:w-80">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search by name, pass #, ID, stop..."
              className="pl-9 h-9 rounded-xl text-xs bg-slate-50 dark:bg-slate-950 border-slate-200"
            />
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <Select value={routeFilter} onValueChange={setRouteFilter}>
              <SelectTrigger className="h-9 text-xs rounded-xl w-44">
                <SelectValue placeholder="All Routes" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Routes</SelectItem>
                {uniqueRoutes.map(r => (
                  <SelectItem key={r} value={r}>{r}</SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Button size="icon" variant="outline" onClick={loadPasses} className="h-9 w-9 rounded-xl shrink-0">
              <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            </Button>
          </div>
        </div>

        {/* Content Cards */}
        {isLoading ? (
          <div className="p-12 text-center text-xs text-muted-foreground">
            <RefreshCw className="h-6 w-6 animate-spin mx-auto mb-2 text-amber-500" />
            Loading transit passes from institutional records...
          </div>
        ) : filteredPasses.length === 0 ? (
          <Card className="rounded-3xl border-dashed border-2 p-12 text-center">
            <Bus className="h-10 w-10 text-slate-400 mx-auto mb-3" />
            <h3 className="text-base font-bold text-slate-800 dark:text-slate-200">No Bus Passes Issued</h3>
            <p className="text-xs text-muted-foreground max-w-md mx-auto mt-1 mb-4">
              No active or issued transit passes found in the database. Issue the first student or faculty pass using authorized fleet routes.
            </p>
            <Button
              size="sm"
              onClick={() => setIsIssueOpen(true)}
              className="rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs"
            >
              <Plus className="h-4 w-4 mr-1" />
              Issue First Transit Pass
            </Button>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredPasses.map(pass => (
              <div
                key={pass.id}
                className="p-5 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm flex flex-col justify-between transition-all hover:shadow-md"
              >
                <div>
                  <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
                    <span className="font-mono text-xs font-black text-amber-600">{pass.passNumber}</span>
                    <Badge
                      variant={pass.fareStatus === 'paid' ? 'default' : pass.fareStatus === 'exempt' ? 'secondary' : 'destructive'}
                      className="uppercase text-[9px] font-black"
                    >
                      {pass.fareStatus}
                    </Badge>
                  </div>

                  <div className="my-3 space-y-0.5">
                    <div className="flex items-center justify-between">
                      <h4 className="text-sm font-black text-slate-900 dark:text-slate-100 truncate">{pass.holderName}</h4>
                      <Badge variant="outline" className="text-[9px] uppercase font-bold">
                        {pass.targetType}
                      </Badge>
                    </div>
                    <p className="text-xs font-semibold text-amber-600 truncate">{pass.classOrDesignation}</p>
                    <p className="text-[10px] font-mono text-muted-foreground">ID: {pass.holderId}</p>
                  </div>

                  <div className="space-y-1.5 text-xs rounded-2xl bg-slate-50 dark:bg-slate-950 p-3 border border-slate-100 dark:border-slate-800/60">
                    <div className="flex items-start gap-1.5">
                      <MapPin className="h-3.5 w-3.5 text-amber-500 mt-0.5 shrink-0" />
                      <div>
                        <div className="font-bold text-slate-900 dark:text-slate-100 text-[11px]">{pass.routeNumber}</div>
                        <div className="text-muted-foreground text-[10px]">
                          Stop: <span className="font-semibold text-slate-800 dark:text-slate-200">{pass.pickupStop}</span>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-2 border-t text-[10px]">
                      <div>
                        <span className="text-muted-foreground">Bus: </span>
                        <span className="font-mono font-bold">{pass.busNumber}</span>
                      </div>
                      <div>
                        <span className="text-muted-foreground">Seat: </span>
                        <span className="font-bold">#{pass.seatNumber || 'Unreserved'}</span>
                      </div>
                      <div className="col-span-2">
                        <span className="text-muted-foreground">Valid Upto: </span>
                        <span className="font-bold text-emerald-600">{pass.validUpto}</span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t flex items-center justify-between">
                  <div className="flex items-center gap-1">
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => openEditModal(pass)}
                      className="h-8 w-8 rounded-xl text-slate-500 hover:text-slate-900"
                    >
                      <Edit2 className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => handleDeletePass(pass.id, pass.passNumber)}
                      className="h-8 w-8 rounded-xl text-rose-500 hover:text-rose-700 hover:bg-rose-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>

                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleTriggerPrint(pass)}
                    className="h-8 rounded-xl text-xs font-bold gap-1 border-amber-500/30 text-amber-700 hover:bg-amber-50"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    <span>Print Pass</span>
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ISSUE / EDIT PASS DIALOG */}
      <Dialog open={isIssueOpen || isEditOpen} onOpenChange={open => { if (!open) { setIsIssueOpen(false); setIsEditOpen(false); } }}>
        <DialogContent className="sm:max-w-[560px] rounded-3xl max-h-[90vh] overflow-y-auto">
          <form onSubmit={handleSavePass}>
            <DialogHeader>
              <DialogTitle className="text-base font-black flex items-center gap-2">
                <Bus className="h-5 w-5 text-amber-500" />
                <span>{editingPass ? 'Edit Transit Pass' : 'Issue Institutional Bus Pass'}</span>
              </DialogTitle>
              <DialogDescription className="text-xs">
                Select authorized students/staff, fleet route, and pickup point.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-3.5 py-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-[10px] font-black uppercase text-slate-500">Category *</Label>
                  <Select
                    value={formPass.targetType}
                    onValueChange={(val: any) => setFormPass({ ...formPass, targetType: val })}
                  >
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="student">Student Transit Pass</SelectItem>
                      <SelectItem value="staff">Staff / Faculty Shuttle Pass</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <Label className="text-[10px] font-black uppercase text-slate-500">Holder ID / Admission No *</Label>
                  <Input
                    required
                    value={formPass.holderId}
                    onChange={e => {
                      setFormPass({ ...formPass, holderId: e.target.value });
                      handleHolderSelection(e.target.value, (formPass.targetType as any) || 'student');
                    }}
                    placeholder="e.g. STU-2026-081"
                    className="h-9 text-xs font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-[10px] font-black uppercase text-slate-500">Full Name *</Label>
                  <Input
                    required
                    value={formPass.holderName}
                    onChange={e => setFormPass({ ...formPass, holderName: e.target.value })}
                    placeholder="e.g. Harleen Kaur"
                    className="h-9 text-xs"
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-[10px] font-black uppercase text-slate-500">Class or Designation</Label>
                  <Input
                    value={formPass.classOrDesignation}
                    onChange={e => setFormPass({ ...formPass, classOrDesignation: e.target.value })}
                    placeholder="e.g. Class 10th - A"
                    className="h-9 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-[10px] font-black uppercase text-slate-500">Assigned Route *</Label>
                  <Input
                    value={formPass.routeNumber}
                    onChange={e => setFormPass({ ...formPass, routeNumber: e.target.value })}
                    placeholder="e.g. Route 4 - Majitha Road"
                    className="h-9 text-xs"
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-[10px] font-black uppercase text-slate-500">Boarding / Pickup Stop *</Label>
                  <Input
                    required
                    value={formPass.pickupStop}
                    onChange={e => setFormPass({ ...formPass, pickupStop: e.target.value })}
                    placeholder="e.g. Verka Chowk"
                    className="h-9 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-[10px] font-black uppercase text-slate-500">Bus Vehicle Number</Label>
                  <Input
                    value={formPass.busNumber}
                    onChange={e => setFormPass({ ...formPass, busNumber: e.target.value })}
                    placeholder="PB-02-AZ-4521"
                    className="h-9 text-xs font-mono"
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-[10px] font-black uppercase text-slate-500">Seat Number (Optional)</Label>
                  <Input
                    value={formPass.seatNumber}
                    onChange={e => setFormPass({ ...formPass, seatNumber: e.target.value })}
                    placeholder="e.g. 14"
                    className="h-9 text-xs font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-[10px] font-black uppercase text-slate-500">Valid Upto</Label>
                  <Input
                    type="date"
                    value={formPass.validUpto}
                    onChange={e => setFormPass({ ...formPass, validUpto: e.target.value })}
                    className="h-9 text-xs"
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-[10px] font-black uppercase text-slate-500">Fare Payment Status</Label>
                  <Select
                    value={formPass.fareStatus}
                    onValueChange={(val: any) => setFormPass({ ...formPass, fareStatus: val })}
                  >
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="paid">Paid in Full</SelectItem>
                      <SelectItem value="pending">Pending Payment</SelectItem>
                      <SelectItem value="exempt">Institutional Exemption (Staff / Free)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" size="sm" onClick={() => { setIsIssueOpen(false); setIsEditOpen(false); }} className="rounded-xl text-xs">
                Cancel
              </Button>
              <Button type="submit" size="sm" className="rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-black text-xs">
                {editingPass ? 'Save Changes' : 'Issue Pass'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Theme Studio Modal */}
      <ThemeDesignStudio
        open={isThemeOpen}
        onOpenChange={setIsThemeOpen}
        moduleId="bus_pass"
        branchId={currentUserProfile?.branchId}
        onThemeApplied={theme => setActiveTheme(theme)}
      />

      {/* Template Studio Modal */}
      <TemplateLayoutStudio
        open={isTemplateOpen}
        onOpenChange={setIsTemplateOpen}
        type="bus_pass"
        branchId={currentUserProfile?.branchId}
      />
    </div>
  );
}
