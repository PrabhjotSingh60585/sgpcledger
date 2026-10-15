"use client";

import React, { useState, useEffect, useRef } from "react";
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
  CreditCard,
  Printer,
  Plus,
  Search,
  Sparkles,
  Download,
  QrCode,
  User,
  Phone,
  Droplets,
  Calendar,
  Building,
  GraduationCap,
  ShieldCheck,
  Check,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { GeneratedIdCard } from "@/lib/types";

const LOCAL_STORAGE_KEY = "sgpc_generated_id_cards";

const DEFAULT_CARDS: GeneratedIdCard[] = [
  {
    id: "idcard-1",
    branchId: "branch-main",
    branchName: "Sri Guru Ram Das Institute",
    targetType: "student",
    holderId: "STU-2026-081",
    holderName: "Harleen Kaur",
    classOrDesignation: "Class 10th - Section A",
    rollNoOrEmpCode: "Roll: 14",
    fatherOrHusbandName: "S. Jaswant Singh",
    bloodGroup: "B+",
    emergencyContact: "+91 98765-43210",
    validUpto: "2027-03-31",
    address: "Amritsar, Punjab",
    qrCodeData: "SGPC:STU:2026:081:HARLEEN",
    status: "active",
    issuedAt: "2026-04-10",
  },
  {
    id: "idcard-2",
    branchId: "branch-main",
    branchName: "Sri Guru Ram Das Institute",
    targetType: "staff",
    holderId: "EMP-2024-019",
    holderName: "Prof. Gurpreet Singh",
    classOrDesignation: "HOD Mathematics / Senior Lecturer",
    rollNoOrEmpCode: "EMP-019",
    fatherOrHusbandName: "S. Mohan Singh",
    bloodGroup: "O+",
    emergencyContact: "+91 98140-11223",
    validUpto: "2028-12-31",
    address: "Majitha Road, Amritsar",
    qrCodeData: "SGPC:EMP:2024:019:GURPREET",
    status: "active",
    issuedAt: "2026-01-15",
  },
  {
    id: "idcard-3",
    branchId: "branch-main",
    branchName: "Sri Guru Ram Das Institute",
    targetType: "student",
    holderId: "STU-2026-112",
    holderName: "Simranjit Singh",
    classOrDesignation: "Class 12th - Non Medical",
    rollNoOrEmpCode: "Roll: 28",
    fatherOrHusbandName: "S. Balwinder Singh",
    bloodGroup: "A+",
    emergencyContact: "+91 98555-66778",
    validUpto: "2027-03-31",
    address: "Tarn Taran, Punjab",
    qrCodeData: "SGPC:STU:2026:112:SIMRANJIT",
    status: "active",
    issuedAt: "2026-04-10",
  },
];

export function IdCardsHub() {
  const { currentUser, currentUserProfile } = useData();
  const { toast } = useToast();
  const [cards, setCards] = useState<GeneratedIdCard[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [targetFilter, setTargetFilter] = useState("all");
  const [isGenerateOpen, setIsGenerateOpen] = useState(false);
  const [selectedForPrint, setSelectedForPrint] = useState<GeneratedIdCard | null>(null);

  // New card form
  const [newCard, setNewCard] = useState<Partial<GeneratedIdCard>>({
    targetType: "student",
    holderName: "",
    holderId: "",
    classOrDesignation: "Class 10th - A",
    rollNoOrEmpCode: "",
    fatherOrHusbandName: "",
    bloodGroup: "B+",
    emergencyContact: "",
    validUpto: "2027-03-31",
    address: "Punjab, India",
  });

  useEffect(() => {
    try {
      const stored = localStorage.getItem(LOCAL_STORAGE_KEY);
      if (stored) {
        setCards(JSON.parse(stored));
      } else {
        setCards(DEFAULT_CARDS);
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(DEFAULT_CARDS));
      }
    } catch {
      setCards(DEFAULT_CARDS);
    }
  }, []);

  const saveCards = (updated: GeneratedIdCard[]) => {
    setCards(updated);
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(updated));
    } catch {}
  };

  const handleCreateCard = () => {
    if (!newCard.holderName || !newCard.holderId) {
      toast({ variant: "destructive", title: "Missing Fields", description: "Please enter Name and Admission / Staff ID" });
      return;
    }

    const card: GeneratedIdCard = {
      id: `idcard-${Date.now()}`,
      branchId: currentUserProfile?.branchId || "branch-main",
      branchName: currentUserProfile?.branchName || "Sri Guru Ram Das Institute",
      targetType: (newCard.targetType as any) || "student",
      holderId: newCard.holderId,
      holderName: newCard.holderName,
      classOrDesignation: newCard.classOrDesignation || "",
      rollNoOrEmpCode: newCard.rollNoOrEmpCode || "",
      fatherOrHusbandName: newCard.fatherOrHusbandName || "",
      bloodGroup: newCard.bloodGroup || "O+",
      emergencyContact: newCard.emergencyContact || "",
      validUpto: newCard.validUpto || "2027-03-31",
      address: newCard.address || "",
      qrCodeData: `SGPC:${newCard.targetType?.toUpperCase()}:${newCard.holderId}:${newCard.holderName.replace(/\s+/g, "")}`,
      status: "active",
      issuedAt: new Date().toISOString().split("T")[0],
    };

    const updated = [card, ...cards];
    saveCards(updated);
    toast({ title: "Card Generated", description: "Identity Card created successfully!" });
    setIsGenerateOpen(false);
    setSelectedForPrint(card);
    setNewCard({
      targetType: "student",
      holderName: "",
      holderId: "",
      classOrDesignation: "Class 10th - A",
      rollNoOrEmpCode: "",
      fatherOrHusbandName: "",
      bloodGroup: "B+",
      emergencyContact: "",
      validUpto: "2027-03-31",
      address: "Punjab, India",
    });
  };

  const handleTriggerPrint = (card?: GeneratedIdCard) => {
    if (card) setSelectedForPrint(card);
    setTimeout(() => {
      window.print();
    }, 200);
  };

  const filteredCards = cards.filter((c) => {
    const matchesSearch =
      (c.holderName || c.name || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (c.holderId || c.identifier || c.targetId || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (c.classOrDesignation || c.classNameOrDesignation || '').toLowerCase().includes(searchQuery.toLowerCase());
    const matchesType = targetFilter === "all" || c.targetType === targetFilter;
    return matchesSearch && matchesType;
  });

  return (
    <div className="space-y-6">
      {/* Printable Area - only visible during print */}
      <div id="id-card-print-target" className="hidden print:block print:p-6">
        {selectedForPrint ? (
          <div className="mx-auto w-[320px] rounded-2xl border-2 border-primary bg-white text-slate-900 p-5 shadow-none overflow-hidden relative">
            <div className="text-center border-b pb-2">
              <h2 className="text-xs font-black tracking-widest text-primary uppercase">
                {selectedForPrint.branchName || "SGPC INSTITUTION"}
              </h2>
              <p className="text-[10px] text-slate-500 font-medium">Shiromani Gurdwara Parbandhak Committee</p>
              <div className="inline-block mt-1 px-3 py-0.5 rounded-full bg-primary/10 text-primary text-[10px] font-bold uppercase tracking-wider">
                {selectedForPrint.targetType === "student" ? "STUDENT IDENTITY CARD" : "STAFF IDENTITY CARD"}
              </div>
            </div>

            <div className="flex flex-col items-center my-4">
              <div className="h-20 w-20 rounded-full border-2 border-primary/40 bg-slate-100 flex items-center justify-center text-slate-400">
                <User className="h-10 w-10 text-slate-400" />
              </div>
              <h3 className="text-base font-bold text-slate-900 mt-2 text-center">
                {selectedForPrint.holderName}
              </h3>
              <p className="text-xs text-primary font-semibold">
                {selectedForPrint.classOrDesignation}
              </p>
              <p className="text-[11px] text-slate-500 font-mono mt-0.5">
                ID: {selectedForPrint.holderId} {selectedForPrint.rollNoOrEmpCode ? `| ${selectedForPrint.rollNoOrEmpCode}` : ""}
              </p>
            </div>

            <div className="space-y-1.5 text-[11px] border-t border-slate-200 pt-2 text-slate-700">
              {selectedForPrint.fatherOrHusbandName && (
                <div className="flex justify-between">
                  <span className="font-semibold text-slate-500">Father/Spouse:</span>
                  <span className="font-medium text-right">{selectedForPrint.fatherOrHusbandName}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="font-semibold text-slate-500">Blood Group:</span>
                <span className="font-bold text-red-600">{selectedForPrint.bloodGroup || "N/A"}</span>
              </div>
              <div className="flex justify-between">
                <span className="font-semibold text-slate-500">Emergency Contact:</span>
                <span className="font-medium">{selectedForPrint.emergencyContact || "N/A"}</span>
              </div>
              <div className="flex justify-between">
                <span className="font-semibold text-slate-500">Valid Upto:</span>
                <span className="font-semibold text-emerald-600">{selectedForPrint.validUpto}</span>
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-dashed border-slate-300 flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-[9px] text-slate-400 font-mono">
                <QrCode className="h-8 w-8 text-slate-800" />
                <div>
                  <div className="font-semibold text-slate-600">VERIFIED ID</div>
                  <div>SECURE NFC/QR</div>
                </div>
              </div>
              <div className="text-right">
                <div className="text-[9px] text-slate-400">Issuing Authority</div>
                <div className="text-[10px] font-bold text-slate-800 mt-1">PRINCIPAL / ADMIN</div>
              </div>
            </div>
          </div>
        ) : null}
      </div>

      {/* Screen View */}
      <div className="print:hidden space-y-6">
        {/* Header */}
        <div className="flex flex-col gap-4 rounded-xl border border-primary/20 bg-gradient-to-r from-blue-950/40 via-background to-indigo-950/30 p-6 shadow-sm backdrop-blur md:flex-row md:items-center md:justify-between">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 rounded-full border border-blue-500/30 bg-blue-500/10 px-3 py-1 text-xs font-semibold text-blue-400">
              <CreditCard className="h-3.5 w-3.5" />
              <span>Smart Identity Cards Bureau</span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground md:text-3xl">
              Student & Staff ID Card Studio
            </h1>
            <p className="text-sm text-muted-foreground">
              Generate, customize, manage, and print verifiable biometric-ready ID cards with SGPC branding, QR codes, and emergency tags.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Dialog open={isGenerateOpen} onOpenChange={setIsGenerateOpen}>
              <DialogTrigger asChild>
                <Button className="h-10 gap-2 bg-primary font-semibold text-primary-foreground shadow-md">
                  <Plus className="h-4 w-4" />
                  <span>Generate ID Card</span>
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-xl">
                <DialogHeader>
                  <DialogTitle className="flex items-center gap-2">
                    <CreditCard className="h-5 w-5 text-primary" />
                    <span>Issue New Identity Card</span>
                  </DialogTitle>
                  <DialogDescription>
                    Enter student or staff credentials to generate high-resolution verifiable identity badges.
                  </DialogDescription>
                </DialogHeader>

                <div className="grid gap-4 py-2">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-muted-foreground">ID Type *</label>
                      <Select
                        value={newCard.targetType}
                        onValueChange={(val: any) => setNewCard({ ...newCard, targetType: val })}
                      >
                        <SelectTrigger className="h-9">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="student">Student ID Card</SelectItem>
                          <SelectItem value="staff">Staff / Faculty ID Card</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-muted-foreground">
                        {newCard.targetType === "student" ? "Admission / Student ID *" : "Employee Code *"}
                      </label>
                      <Input
                        className="h-9"
                        value={newCard.holderId}
                        onChange={(e) => setNewCard({ ...newCard, holderId: e.target.value })}
                        placeholder={newCard.targetType === "student" ? "STU-2026-099" : "EMP-2026-042"}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-muted-foreground">Full Name *</label>
                      <Input
                        className="h-9"
                        value={newCard.holderName}
                        onChange={(e) => setNewCard({ ...newCard, holderName: e.target.value })}
                        placeholder="e.g. Jasleen Kaur"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-muted-foreground">
                        {newCard.targetType === "student" ? "Class & Section" : "Designation / Dept"}
                      </label>
                      <Input
                        className="h-9"
                        value={newCard.classOrDesignation}
                        onChange={(e) => setNewCard({ ...newCard, classOrDesignation: e.target.value })}
                        placeholder={newCard.targetType === "student" ? "Class 10th - A" : "Lecturer - Physics"}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-3">
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-muted-foreground">Roll No / Extra Tag</label>
                      <Input
                        className="h-9"
                        value={newCard.rollNoOrEmpCode}
                        onChange={(e) => setNewCard({ ...newCard, rollNoOrEmpCode: e.target.value })}
                        placeholder="Roll: 21"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-muted-foreground">Blood Group</label>
                      <Select
                        value={newCard.bloodGroup}
                        onValueChange={(val) => setNewCard({ ...newCard, bloodGroup: val })}
                      >
                        <SelectTrigger className="h-9">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {["A+", "A-", "B+", "B-", "O+", "O-", "AB+", "AB-"].map((bg) => (
                            <SelectItem key={bg} value={bg}>
                              {bg}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-muted-foreground">Valid Upto</label>
                      <Input
                        type="date"
                        className="h-9"
                        value={newCard.validUpto}
                        onChange={(e) => setNewCard({ ...newCard, validUpto: e.target.value })}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-muted-foreground">Father / Guardian Name</label>
                      <Input
                        className="h-9"
                        value={newCard.fatherOrHusbandName}
                        onChange={(e) => setNewCard({ ...newCard, fatherOrHusbandName: e.target.value })}
                        placeholder="S. Amarjit Singh"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-muted-foreground">Emergency Contact</label>
                      <Input
                        className="h-9"
                        value={newCard.emergencyContact}
                        onChange={(e) => setNewCard({ ...newCard, emergencyContact: e.target.value })}
                        placeholder="+91 98765-43210"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-muted-foreground">Residential City / Address</label>
                    <Input
                      className="h-9"
                      value={newCard.address}
                      onChange={(e) => setNewCard({ ...newCard, address: e.target.value })}
                      placeholder="Amritsar, Punjab"
                    />
                  </div>
                </div>

                <DialogFooter>
                  <Button variant="outline" onClick={() => setIsGenerateOpen(false)}>
                    Cancel
                  </Button>
                  <Button onClick={handleCreateCard} className="bg-primary text-primary-foreground font-semibold">
                    Generate & Preview
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
        </div>

        {/* Filter bar */}
        <div className="flex flex-col gap-3 rounded-lg border bg-card p-4 shadow-sm md:flex-row md:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search ID cards by name, ID number, class, or designation..."
              className="pl-9"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          <div className="flex items-center gap-2">
            <Select value={targetFilter} onValueChange={setTargetFilter}>
              <SelectTrigger className="w-[160px]">
                <SelectValue placeholder="All Categories" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Profiles</SelectItem>
                <SelectItem value="student">Students Only</SelectItem>
                <SelectItem value="staff">Staff / Faculty</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Card Grid */}
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {filteredCards.map((card) => (
            <div
              key={card.id}
              className="relative rounded-2xl border-2 border-border/80 bg-gradient-to-b from-card to-card/60 p-5 shadow-md hover:shadow-lg transition-all flex flex-col justify-between overflow-hidden group"
            >
              {/* Header ribbon */}
              <div className="absolute top-0 left-0 right-0 h-2 bg-gradient-to-r from-blue-600 via-indigo-500 to-primary" />

              <div>
                <div className="flex items-center justify-between pb-3 pt-1 border-b border-border/60">
                  <div className="flex items-center gap-2">
                    <div className="h-7 w-7 rounded-full bg-primary/10 flex items-center justify-center text-primary font-black text-xs">
                      S
                    </div>
                    <div>
                      <div className="text-xs font-bold leading-tight line-clamp-1">{card.branchName}</div>
                      <div className="text-[10px] text-muted-foreground">SGPC Educational System</div>
                    </div>
                  </div>
                  <Badge
                    variant={card.targetType === "student" ? "secondary" : "default"}
                    className="uppercase text-[10px] font-bold"
                  >
                    {card.targetType}
                  </Badge>
                </div>

                {/* Profile info */}
                <div className="flex items-center gap-4 my-4">
                  <div className="h-16 w-16 rounded-xl border border-border/80 bg-muted/50 flex items-center justify-center text-muted-foreground shadow-inner flex-shrink-0">
                    <User className="h-8 w-8 text-muted-foreground/70" />
                  </div>
                  <div className="space-y-0.5 min-w-0">
                    <h3 className="text-base font-bold text-foreground truncate">{card.holderName}</h3>
                    <p className="text-xs font-semibold text-primary truncate">{card.classOrDesignation}</p>
                    <p className="text-[11px] font-mono text-muted-foreground">
                      ID: <span className="font-semibold text-foreground">{card.holderId}</span>
                    </p>
                  </div>
                </div>

                {/* Meta details */}
                <div className="space-y-1.5 text-xs rounded-lg bg-muted/30 p-2.5 border border-border/40">
                  {card.fatherOrHusbandName && (
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Guardian:</span>
                      <span className="font-medium">{card.fatherOrHusbandName}</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Blood Group:</span>
                    <span className="font-bold text-red-500">{card.bloodGroup || "—"}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Emergency:</span>
                    <span className="font-mono">{card.emergencyContact || "—"}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Valid Upto:</span>
                    <span className="font-semibold text-emerald-500">{card.validUpto}</span>
                  </div>
                </div>
              </div>

              {/* Bottom Actions */}
              <div className="mt-4 pt-3 border-t border-border/60 flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground font-mono">
                  <QrCode className="h-5 w-5 text-primary" />
                  <span>QR Active</span>
                </div>

                <Button
                  size="sm"
                  variant="outline"
                  className="gap-1.5 hover:bg-primary hover:text-primary-foreground font-semibold"
                  onClick={() => handleTriggerPrint(card)}
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>Print ID Card</span>
                </Button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
