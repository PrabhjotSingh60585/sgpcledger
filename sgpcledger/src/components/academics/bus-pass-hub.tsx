"use client";

import * as React from "react";
import { useState, useEffect } from "react";
import { useData } from "@/context/data-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { BusPass } from "@/lib/types";

const LOCAL_STORAGE_KEY = "sgpc_bus_passes_data";

const DEFAULT_PASSES: BusPass[] = [
  {
    id: "bp-1",
    passNumber: "BP-2026-0042",
    branchId: "branch-main",
    branchName: "Sri Guru Ram Das Institute",
    targetType: "student",
    holderId: "STU-2026-081",
    holderName: "Harleen Kaur",
    classOrDesignation: "Class 10th - A",
    routeNumber: "Route 4 - Majitha Road Express",
    pickupStop: "Verka Milk Plant Chowk",
    dropStop: "Campus Main Gate",
    busNumber: "PB-02-AZ-4521",
    seatNumber: "12",
    validFrom: "2026-04-01",
    validUpto: "2027-03-31",
    fareAmount: 7500,
    fareStatus: "paid",
    qrCodeData: "SGPC:BUSPASS:BP-2026-0042:HARLEEN",
    status: "active",
  },
  {
    id: "bp-2",
    passNumber: "BP-2026-0089",
    branchId: "branch-main",
    branchName: "Sri Guru Ram Das Institute",
    targetType: "student",
    holderId: "STU-2026-112",
    holderName: "Simranjit Singh",
    classOrDesignation: "Class 12th - Non-Med",
    routeNumber: "Route 7 - Tarn Taran Bypass",
    pickupStop: "Kot Mit Singh Junction",
    dropStop: "Senior Wing Gate",
    busNumber: "PB-02-CB-8819",
    seatNumber: "24",
    validFrom: "2026-04-01",
    validUpto: "2027-03-31",
    fareAmount: 8500,
    fareStatus: "paid",
    qrCodeData: "SGPC:BUSPASS:BP-2026-0089:SIMRANJIT",
    status: "active",
  },
  {
    id: "bp-3",
    passNumber: "BP-2026-0012",
    branchId: "branch-main",
    branchName: "Sri Guru Ram Das Institute",
    targetType: "staff",
    holderId: "EMP-2024-019",
    holderName: "Prof. Gurpreet Singh",
    classOrDesignation: "Senior Faculty - Math",
    routeNumber: "Route 1 - City Center Staff Shuttle",
    pickupStop: "Crystal Chowk Bus Stand",
    dropStop: "Administrative Block",
    busNumber: "PB-02-EA-1008",
    seatNumber: "02",
    validFrom: "2026-01-01",
    validUpto: "2026-12-31",
    fareAmount: 0,
    fareStatus: "exempt",
    qrCodeData: "SGPC:BUSPASS:BP-2026-0012:GURPREET",
    status: "active",
  },
];

export function BusPassHub() {
  const { currentUser, currentUserProfile } = useData();
  const { toast } = useToast();
  const [passes, setPasses] = useState<BusPass[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [routeFilter, setRouteFilter] = useState("all");
  const [isIssueOpen, setIsIssueOpen] = useState(false);
  const [selectedPassForPrint, setSelectedPassForPrint] = useState<BusPass | null>(null);

  const [newPass, setNewPass] = useState<Partial<BusPass>>({
    targetType: "student",
    holderName: "",
    holderId: "",
    classOrDesignation: "Class 10th - A",
    routeNumber: "Route 4 - Majitha Road Express",
    pickupStop: "",
    dropStop: "Campus Main Gate",
    busNumber: "PB-02-AZ-4521",
    seatNumber: "15",
    validFrom: "2026-04-01",
    validUpto: "2027-03-31",
    fareAmount: 7500,
    fareStatus: "paid",
  });

  useEffect(() => {
    try {
      const stored = localStorage.getItem(LOCAL_STORAGE_KEY);
      if (stored) {
        setPasses(JSON.parse(stored));
      } else {
        setPasses(DEFAULT_PASSES);
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(DEFAULT_PASSES));
      }
    } catch {
      setPasses(DEFAULT_PASSES);
    }
  }, []);

  const savePasses = (updated: BusPass[]) => {
    setPasses(updated);
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(updated));
    } catch {}
  };

  const handleIssuePass = () => {
    if (!newPass.holderName || !newPass.holderId || !newPass.pickupStop) {
      toast({ variant: "destructive", title: "Missing Fields", description: "Please fill Name, ID and Pickup Stop" });
      return;
    }

    const passNumber = `BP-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
    const pass: BusPass = {
      id: `bp-${Date.now()}`,
      passNumber,
      branchId: currentUserProfile?.branchId || "branch-main",
      branchName: currentUserProfile?.branchName || "Sri Guru Ram Das Institute",
      targetType: (newPass.targetType as any) || "student",
      holderId: newPass.holderId,
      holderName: newPass.holderName,
      classOrDesignation: newPass.classOrDesignation || "",
      routeNumber: newPass.routeNumber || "Route 1",
      pickupStop: newPass.pickupStop,
      dropStop: newPass.dropStop || "Campus Main Gate",
      busNumber: newPass.busNumber || "PB-02-BUS-01",
      seatNumber: newPass.seatNumber,
      validFrom: newPass.validFrom || "2026-04-01",
      validUpto: newPass.validUpto || "2027-03-31",
      fareAmount: Number(newPass.fareAmount) || 0,
      fareStatus: (newPass.fareStatus as any) || "paid",
      qrCodeData: `SGPC:BUSPASS:${passNumber}:${newPass.holderName.replace(/\s+/g, "")}`,
      status: "active",
    };

    const updated = [pass, ...passes];
    savePasses(updated);
    toast({ title: "Pass Issued", description: `Bus pass ${passNumber} issued successfully!` });
    setIsIssueOpen(false);
    setSelectedPassForPrint(pass);
  };

  const handleTriggerPrint = (pass?: BusPass) => {
    if (pass) setSelectedPassForPrint(pass);
    setTimeout(() => {
      window.print();
    }, 200);
  };

  const filteredPasses = passes.filter((p) => {
    const matchesSearch =
      (p.holderName || p.name || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (p.holderId || p.identifier || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (p.passNumber || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (p.pickupStop || p.stopName || '').toLowerCase().includes(searchQuery.toLowerCase());
    const matchesRoute = routeFilter === "all" || (p.routeNumber || p.routeName) === routeFilter;
    return matchesSearch && matchesRoute;
  });

  const uniqueRoutes = Array.from(new Set(passes.map((p) => p.routeNumber || p.routeName).filter(Boolean))) as string[];

  return (
    <div className="space-y-6">
      {/* Printable Pass Target */}
      <div id="bus-pass-print-target" className="hidden print:block print:p-6">
        {selectedPassForPrint ? (
          <div className="mx-auto w-[420px] rounded-2xl border-2 border-amber-600 bg-white text-slate-900 p-6 shadow-none overflow-hidden relative">
            <div className="flex items-center justify-between border-b-2 border-amber-500 pb-3">
              <div>
                <h2 className="text-xs font-black tracking-wider text-amber-700 uppercase">
                  {selectedPassForPrint.branchName || "SGPC INSTITUTION"}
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
                  {selectedPassForPrint.busNumber} {selectedPassForPrint.seatNumber ? `(Seat #${selectedPassForPrint.seatNumber})` : ""}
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
        ) : null}
      </div>

      {/* Screen View */}
      <div className="print:hidden space-y-6">
        {/* Header */}
        <div className="flex flex-col gap-4 rounded-xl border border-primary/20 bg-gradient-to-r from-amber-950/40 via-background to-orange-950/30 p-6 shadow-sm backdrop-blur md:flex-row md:items-center md:justify-between">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-xs font-semibold text-amber-400">
              <Bus className="h-3.5 w-3.5" />
              <span>Campus Transport & Fleet Operations</span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground md:text-3xl">
              Bus Pass & Transit Pass Hub
            </h1>
            <p className="text-sm text-muted-foreground">
              Issue, inspect, and print institutional bus passes with route allocations, pickup stops, fee clearances, and QR verification.
            </p>
          </div>

          <Dialog open={isIssueOpen} onOpenChange={setIsIssueOpen}>
            <DialogTrigger asChild>
              <Button className="h-10 gap-2 bg-amber-600 font-semibold text-white hover:bg-amber-700 shadow-md">
                <Plus className="h-4 w-4" />
                <span>Issue Bus Pass</span>
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-xl">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <Bus className="h-5 w-5 text-amber-500" />
                  <span>Issue Institutional Bus Pass</span>
                </DialogTitle>
                <DialogDescription>
                  Configure route assignment, pickup points, seat allotment, and fee validation.
                </DialogDescription>
              </DialogHeader>

              <div className="grid gap-4 py-2">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-muted-foreground">Category *</label>
                    <Select
                      value={newPass.targetType}
                      onValueChange={(val: any) => setNewPass({ ...newPass, targetType: val })}
                    >
                      <SelectTrigger className="h-9">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="student">Student Transit Pass</SelectItem>
                        <SelectItem value="staff">Staff / Faculty Shuttle Pass</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-muted-foreground">Admission / Staff ID *</label>
                    <Input
                      className="h-9"
                      value={newPass.holderId}
                      onChange={(e) => setNewPass({ ...newPass, holderId: e.target.value })}
                      placeholder="e.g. STU-2026-081"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-muted-foreground">Holder Full Name *</label>
                    <Input
                      className="h-9"
                      value={newPass.holderName}
                      onChange={(e) => setNewPass({ ...newPass, holderName: e.target.value })}
                      placeholder="e.g. Harleen Kaur"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-muted-foreground">Class / Department</label>
                    <Input
                      className="h-9"
                      value={newPass.classOrDesignation}
                      onChange={(e) => setNewPass({ ...newPass, classOrDesignation: e.target.value })}
                      placeholder="Class 10th - A"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-muted-foreground">Bus Route Allotment *</label>
                  <Select
                    value={newPass.routeNumber}
                    onValueChange={(val) => setNewPass({ ...newPass, routeNumber: val })}
                  >
                    <SelectTrigger className="h-9">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Route 1 - City Center Staff Shuttle">Route 1 - City Center Staff Shuttle</SelectItem>
                      <SelectItem value="Route 2 - GT Road / Golden Temple Corridor">Route 2 - GT Road / Golden Temple Corridor</SelectItem>
                      <SelectItem value="Route 4 - Majitha Road Express">Route 4 - Majitha Road Express</SelectItem>
                      <SelectItem value="Route 7 - Tarn Taran Bypass">Route 7 - Tarn Taran Bypass</SelectItem>
                      <SelectItem value="Route 9 - Batala Road Shuttle">Route 9 - Batala Road Shuttle</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-muted-foreground">Pickup Stop *</label>
                    <Input
                      className="h-9"
                      value={newPass.pickupStop}
                      onChange={(e) => setNewPass({ ...newPass, pickupStop: e.target.value })}
                      placeholder="e.g. Verka Milk Plant Chowk"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-muted-foreground">Drop Stop</label>
                    <Input
                      className="h-9"
                      value={newPass.dropStop}
                      onChange={(e) => setNewPass({ ...newPass, dropStop: e.target.value })}
                      placeholder="Campus Main Gate"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-muted-foreground">Bus Registration #</label>
                    <Input
                      className="h-9"
                      value={newPass.busNumber}
                      onChange={(e) => setNewPass({ ...newPass, busNumber: e.target.value })}
                      placeholder="PB-02-AZ-4521"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-muted-foreground">Seat Number</label>
                    <Input
                      className="h-9"
                      value={newPass.seatNumber}
                      onChange={(e) => setNewPass({ ...newPass, seatNumber: e.target.value })}
                      placeholder="Seat 14"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-muted-foreground">Fare (₹)</label>
                    <Input
                      type="number"
                      className="h-9"
                      value={newPass.fareAmount}
                      onChange={(e) => setNewPass({ ...newPass, fareAmount: Number(e.target.value) })}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-muted-foreground">Payment Status</label>
                    <Select
                      value={newPass.fareStatus}
                      onValueChange={(val: any) => setNewPass({ ...newPass, fareStatus: val })}
                    >
                      <SelectTrigger className="h-9">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="paid">Paid & Cleared</SelectItem>
                        <SelectItem value="pending">Pending Payment</SelectItem>
                        <SelectItem value="exempt">Fee Exempted (Staff / Concession)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-muted-foreground">Valid Upto</label>
                    <Input
                      type="date"
                      className="h-9"
                      value={newPass.validUpto}
                      onChange={(e) => setNewPass({ ...newPass, validUpto: e.target.value })}
                    />
                  </div>
                </div>
              </div>

              <DialogFooter>
                <Button variant="outline" onClick={() => setIsIssueOpen(false)}>
                  Cancel
                </Button>
                <Button onClick={handleIssuePass} className="bg-amber-600 hover:bg-amber-700 text-white font-semibold">
                  Issue & Preview Pass
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>

        {/* Filter bar */}
        <div className="flex flex-col gap-3 rounded-lg border bg-card p-4 shadow-sm md:flex-row md:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search bus passes by pass #, student/staff name, or pickup stop..."
              className="pl-9"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          <Select value={routeFilter} onValueChange={setRouteFilter}>
            <SelectTrigger className="w-[200px]">
              <SelectValue placeholder="All Transit Routes" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Transit Routes</SelectItem>
              {uniqueRoutes.map((r) => (
                <SelectItem key={r} value={r}>
                  {r}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Pass Grid */}
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {filteredPasses.map((pass) => (
            <div
              key={pass.id}
              className="relative rounded-2xl border-2 border-border/80 bg-gradient-to-b from-card to-card/60 p-5 shadow-md hover:shadow-lg transition-all flex flex-col justify-between overflow-hidden"
            >
              <div className="absolute top-0 left-0 right-0 h-2 bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600" />

              <div>
                <div className="flex items-center justify-between pb-3 pt-1 border-b border-border/60">
                  <div className="flex items-center gap-2">
                    <div className="h-7 w-7 rounded-full bg-amber-500/10 flex items-center justify-center text-amber-500">
                      <Bus className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="text-xs font-bold leading-tight font-mono">{pass.passNumber}</div>
                      <div className="text-[10px] text-muted-foreground">{pass.branchName}</div>
                    </div>
                  </div>
                  <Badge
                    variant={pass.fareStatus === "paid" ? "default" : pass.fareStatus === "exempt" ? "secondary" : "destructive"}
                    className="uppercase text-[10px] font-bold"
                  >
                    {pass.fareStatus}
                  </Badge>
                </div>

                <div className="my-4 space-y-1">
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-bold text-foreground truncate">{pass.holderName}</h3>
                    <Badge variant="outline" className="text-[10px] uppercase">
                      {pass.targetType}
                    </Badge>
                  </div>
                  <p className="text-xs text-amber-500 font-semibold truncate">{pass.classOrDesignation}</p>
                  <p className="text-[11px] font-mono text-muted-foreground">ID: {pass.holderId}</p>
                </div>

                <div className="space-y-2 text-xs rounded-lg bg-muted/40 p-3 border border-border/50">
                  <div className="flex items-start gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-amber-500 mt-0.5 flex-shrink-0" />
                    <div>
                      <div className="font-semibold text-foreground">{pass.routeNumber}</div>
                      <div className="text-muted-foreground text-[11px]">
                        Stop: <span className="font-medium text-foreground">{pass.pickupStop}</span>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-border/40 text-[11px]">
                    <div>
                      <span className="text-muted-foreground">Bus: </span>
                      <span className="font-mono font-medium">{pass.busNumber}</span>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Seat: </span>
                      <span className="font-semibold">#{pass.seatNumber || "Any"}</span>
                    </div>
                    <div className="col-span-2">
                      <span className="text-muted-foreground">Valid: </span>
                      <span className="font-semibold text-emerald-500">{pass.validUpto}</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-border/60 flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground font-mono">
                  <QrCode className="h-4 w-4 text-amber-500" />
                  <span>Scan Active</span>
                </div>

                <Button
                  size="sm"
                  variant="outline"
                  className="gap-1.5 hover:bg-amber-600 hover:text-white font-semibold"
                  onClick={() => handleTriggerPrint(pass)}
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>Print Pass</span>
                </Button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
