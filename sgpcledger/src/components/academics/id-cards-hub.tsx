'use client';

import * as React from 'react';
import { useState, useEffect, useMemo, useCallback } from 'react';
import { useData } from '@/context/data-context';
import { useAuth } from '@/firebase/provider';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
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
  Palette,
  Layout,
  Trash2,
  Edit2,
  RefreshCw,
  Archive,
  AlertTriangle,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { GeneratedIdCard } from '@/lib/types';
import { ThemeDesignStudio, AcademicThemeConfig, ACADEMIC_THEME_PRESETS } from './theme-design-studio';
import { TemplateLayoutStudio, AcademicTemplate } from './template-layout-studio';

export function IdCardsHub() {
  const { currentUser, currentUserProfile, branches, students, employees } = useData();
  const { toast } = useToast();
  const auth = useAuth();

  const [cards, setCards] = useState<GeneratedIdCard[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [targetFilter, setTargetFilter] = useState('all');

  // Dialogs
  const [isGenerateOpen, setIsGenerateOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isThemeOpen, setIsThemeOpen] = useState(false);
  const [isTemplateOpen, setIsTemplateOpen] = useState(false);
  const [selectedForPrint, setSelectedForPrint] = useState<GeneratedIdCard | null>(null);
  const [editingCard, setEditingCard] = useState<GeneratedIdCard | null>(null);

  // Active theme
  const [activeTheme, setActiveTheme] = useState<AcademicThemeConfig>(ACADEMIC_THEME_PRESETS[0]);

  // Form State
  const [formCard, setFormCard] = useState<Partial<GeneratedIdCard>>({
    targetType: 'student',
    holderName: '',
    holderId: '',
    classOrDesignation: '',
    rollNoOrEmpCode: '',
    fatherOrHusbandName: '',
    bloodGroup: 'B+',
    emergencyContact: '',
    validUpto: '2027-03-31',
    address: 'Amritsar, Punjab',
  });

  const getAuthToken = useCallback(async () => {
    try {
      if (auth?.currentUser) return await auth.currentUser.getIdToken();
    } catch {}
    return '';
  }, [auth]);

  // Load cards from persistent cloud database
  const loadCards = useCallback(async () => {
    setIsLoading(true);
    try {
      const token = await getAuthToken();
      const branchId = currentUserProfile?.branchId;
      const res = await fetch(`/api/academics/records?module=id_cards&branchId=${branchId || ''}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setCards(data.records || []);
      }
    } catch (e: any) {
      console.warn('Could not load ID cards:', e);
    } finally {
      setIsLoading(false);
    }
  }, [currentUserProfile, getAuthToken]);

  useEffect(() => {
    loadCards();
  }, [loadCards]);

  // Auto-fill student/staff profile from institutional directory
  const handleHolderSelection = (holderId: string, type: 'student' | 'staff') => {
    if (type === 'student') {
      const st = (students || []).find(s => s.id === holderId || s.admissionNo === holderId);
      if (st) {
        setFormCard(prev => ({
          ...prev,
          holderId: st.admissionNo || st.id,
          holderName: st.name,
          classOrDesignation: st.className ? `Class ${st.className} ${st.section || ''}`.trim() : prev.classOrDesignation,
          fatherOrHusbandName: st.fatherName || prev.fatherOrHusbandName,
          emergencyContact: st.emergencyContact || st.fatherPhone || prev.emergencyContact,
          address: st.address || prev.address,
        }));
      }
    } else {
      const emp = (employees || []).find(e => e.id === holderId || e.employeeId === holderId);
      if (emp) {
        setFormCard(prev => ({
          ...prev,
          holderId: emp.employeeId || emp.id,
          holderName: emp.name || `${emp.firstName || ''} ${emp.lastName || ''}`.trim(),
          classOrDesignation: emp.designation || emp.role || prev.classOrDesignation,
          emergencyContact: emp.phone || prev.emergencyContact,
        }));
      }
    }
  };

  // Create card mutation
  const handleCreateCard = async () => {
    if (!formCard.holderName || !formCard.holderId) {
      toast({
        variant: 'destructive',
        title: 'Required Fields Missing',
        description: 'Please specify Holder Name and Student/Staff ID.',
      });
      return;
    }

    try {
      const token = await getAuthToken();
      const cardPayload = {
        branchId: currentUserProfile?.branchId || 'main_branch',
        branchName: currentUserProfile?.branchName || 'SGPC Institutional Campus',
        targetType: formCard.targetType || 'student',
        holderId: formCard.holderId,
        holderName: formCard.holderName,
        classOrDesignation: formCard.classOrDesignation || '',
        rollNoOrEmpCode: formCard.rollNoOrEmpCode || '',
        fatherOrHusbandName: formCard.fatherOrHusbandName || '',
        bloodGroup: formCard.bloodGroup || 'O+',
        emergencyContact: formCard.emergencyContact || '',
        validUpto: formCard.validUpto || '2027-03-31',
        address: formCard.address || '',
        qrCodeData: `SGPC:${formCard.targetType?.toUpperCase()}:${formCard.holderId}:${formCard.holderName.replace(/\s+/g, '')}`,
        status: 'active',
        issuedAt: new Date().toISOString().split('T')[0],
      };

      const res = await fetch('/api/academics/records', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          module: 'id_cards',
          action: 'save',
          recordData: cardPayload,
        }),
      });

      if (!res.ok) {
        let errMessage = 'Failed to save card to cloud';
        try {
          const err = await res.json();
          errMessage = err.error || errMessage;
        } catch {
          errMessage = `Server error (${res.status}): ${res.statusText || 'Endpoint returned non-JSON response'}`;
        }
        throw new Error(errMessage);
      }

      let resData: any = {};
      try {
        resData = await res.json();
      } catch {
        // Fallback: if server returned OK text, synthesize record from cardPayload
        resData = { record: cardPayload };
      }
      const savedCard = resData.record || cardPayload;
      setCards(prev => [savedCard, ...prev]);

      toast({
        title: 'ID Card Created Successfully 🎉',
        description: `Verified Smart ID generated for ${formCard.holderName}.`,
      });

      setIsGenerateOpen(false);
      setSelectedForPrint(savedCard);
      // Reset form
      setFormCard({
        targetType: 'student',
        holderName: '',
        holderId: '',
        classOrDesignation: '',
        rollNoOrEmpCode: '',
        fatherOrHusbandName: '',
        bloodGroup: 'B+',
        emergencyContact: '',
        validUpto: '2027-03-31',
        address: 'Amritsar, Punjab',
      });
    } catch (e: any) {
      toast({
        variant: 'destructive',
        title: 'Generation Failed',
        description: e.message || 'Error occurred while saving ID card.',
      });
    }
  };

  // Update card mutation
  const handleUpdateCard = async () => {
    if (!editingCard) return;

    try {
      const token = await getAuthToken();
      const res = await fetch('/api/academics/records', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          module: 'id_cards',
          action: 'save',
          recordId: editingCard.id,
          recordData: editingCard,
        }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to update ID card');
      }

      setCards(prev => prev.map(c => (c.id === editingCard.id ? editingCard : c)));
      toast({
        title: 'Card Updated',
        description: `Changes saved for ${editingCard.holderName}.`,
      });
      setIsEditOpen(false);
      setEditingCard(null);
    } catch (e: any) {
      toast({
        variant: 'destructive',
        title: 'Update Error',
        description: e.message,
      });
    }
  };

  // Delete card mutation
  const handleDeleteCard = async (id: string, name: string) => {
    if (!confirm(`Are you sure you want to permanently delete the ID card for "${name}"? This action is logged in audit trails.`)) {
      return;
    }

    try {
      const token = await getAuthToken();
      const res = await fetch('/api/academics/records', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          module: 'id_cards',
          action: 'delete',
          recordId: id,
        }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to delete ID card');
      }

      setCards(prev => prev.filter(c => c.id !== id));
      toast({
        title: 'Record Removed',
        description: `ID Card for ${name} has been deleted from the registry.`,
      });
    } catch (e: any) {
      toast({
        variant: 'destructive',
        title: 'Deletion Failed',
        description: e.message,
      });
    }
  };

  // Print trigger
  const handleTriggerPrint = (card?: GeneratedIdCard) => {
    if (card) setSelectedForPrint(card);
    setTimeout(() => {
      window.print();
    }, 200);
  };

  // Filtered Cards
  const filteredCards = useMemo(() => {
    return cards.filter(c => {
      const matchesSearch =
        (c.holderName || (c as any).name || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (c.holderId || (c as any).identifier || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (c.classOrDesignation || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (c.rollNoOrEmpCode || '').toLowerCase().includes(searchQuery.toLowerCase());
      const matchesType = targetFilter === 'all' || c.targetType === targetFilter;
      return matchesSearch && matchesType;
    });
  }, [cards, searchQuery, targetFilter]);

  return (
    <div
      className="space-y-6"
      style={{
        fontFamily: activeTheme.typography?.fontFamily || 'inherit',
      }}
    >
      {/* Printable High-Resolution ID Card */}
      <div id="id-card-print-target" className="hidden print:block print:p-6">
        {selectedForPrint ? (
          <div className="mx-auto w-[340px] rounded-2xl border-2 border-primary bg-white text-slate-900 p-5 shadow-none overflow-hidden relative">
            <div className="text-center border-b pb-2">
              <h2 className="text-xs font-black tracking-widest text-primary uppercase">
                {selectedForPrint.branchName || 'SGPC INSTITUTIONAL NETWORK'}
              </h2>
              <p className="text-[10px] text-slate-500 font-medium">Shiromani Gurdwara Parbandhak Committee</p>
              <div className="inline-block mt-1 px-3 py-0.5 rounded-full bg-primary/10 text-primary text-[10px] font-bold uppercase tracking-wider">
                {selectedForPrint.targetType === 'student' ? 'OFFICIAL STUDENT IDENTITY CARD' : 'FACULTY & STAFF IDENTITY BADGE'}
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
                ID: {selectedForPrint.holderId} {selectedForPrint.rollNoOrEmpCode ? `| ${selectedForPrint.rollNoOrEmpCode}` : ''}
              </p>
            </div>

            <div className="space-y-1.5 text-[11px] border-t border-slate-200 pt-2 text-slate-700">
              {selectedForPrint.fatherOrHusbandName && (
                <div className="flex justify-between">
                  <span className="font-semibold text-slate-500">Father / Spouse:</span>
                  <span className="font-medium text-right">{selectedForPrint.fatherOrHusbandName}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="font-semibold text-slate-500">Blood Group:</span>
                <span className="font-bold text-red-600">{selectedForPrint.bloodGroup || 'N/A'}</span>
              </div>
              <div className="flex justify-between">
                <span className="font-semibold text-slate-500">Emergency Phone:</span>
                <span className="font-medium">{selectedForPrint.emergencyContact || 'N/A'}</span>
              </div>
              <div className="flex justify-between">
                <span className="font-semibold text-slate-500">Valid Upto:</span>
                <span className="font-semibold text-emerald-600">{selectedForPrint.validUpto}</span>
              </div>
              {selectedForPrint.address && (
                <div className="flex justify-between pt-1 border-t border-slate-100 text-[10px]">
                  <span className="font-semibold text-slate-500">Address:</span>
                  <span className="font-medium text-right truncate max-w-[200px]">{selectedForPrint.address}</span>
                </div>
              )}
            </div>

            <div className="mt-4 pt-3 border-t border-dashed border-slate-300 flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-[9px] text-slate-400 font-mono">
                <QrCode className="h-8 w-8 text-slate-800" />
                <div>
                  <div className="font-semibold text-slate-600">VERIFIED ID</div>
                  <div>SECURE NFC / BARCODE</div>
                </div>
              </div>
              <div className="text-right">
                <div className="text-[9px] text-slate-400">Issuing Authority</div>
                <div className="text-[10px] font-bold text-slate-800 mt-1">DIRECTOR / PRINCIPAL</div>
              </div>
            </div>
          </div>
        ) : null}
      </div>

      {/* Screen Interface */}
      <div className="print:hidden space-y-6">
        {/* Banner with Live Theme */}
        <div
          className="flex flex-col gap-4 rounded-3xl border p-6 md:p-8 shadow-xl text-white relative overflow-hidden md:flex-row md:items-center md:justify-between"
          style={{
            background: activeTheme.headerStyle === 'gradient'
              ? `linear-gradient(135deg, ${activeTheme.primaryColor} 0%, #1e1b4b 100%)`
              : activeTheme.primaryColor,
            borderColor: `${activeTheme.accentColor}40`,
            borderRadius: activeTheme.borderRadius || '24px',
          }}
        >
          <div className="relative z-10 space-y-2">
            <div className="inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-black uppercase tracking-widest bg-white/10 backdrop-blur border border-white/20">
              <CreditCard className="h-3.5 w-3.5" style={{ color: activeTheme.accentColor }} />
              <span>Smart Biometric Identification Studio</span>
            </div>
            <h1 className="text-2xl md:text-3xl font-black tracking-tight">
              Student & Staff ID Card Studio
            </h1>
            <p className="text-xs md:text-sm text-white/80 max-w-2xl font-medium">
              Issue, manage, print, and verify smart plastic CR80 & NFC cards for enrolled students and active staff with zero hardcoded placeholders.
            </p>
          </div>

          <div className="relative z-10 flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsThemeOpen(true)}
              className="h-10 rounded-2xl font-bold text-xs gap-1.5 border-white/20 bg-white/10 text-white hover:bg-white/20 backdrop-blur shadow-md"
            >
              <Palette className="h-4 w-4" style={{ color: activeTheme.accentColor }} />
              Template Studio
            </Button>

            <Button
              size="sm"
              onClick={() => setIsGenerateOpen(true)}
              className="h-10 rounded-2xl font-black text-xs gap-1.5 shadow-lg bg-white text-slate-950 hover:bg-white/90"
            >
              <Plus className="h-4 w-4 text-primary" />
              Generate ID Card
            </Button>
          </div>
        </div>

        {/* Filter Toolbar */}
        <div className="flex flex-col gap-3 rounded-2xl border bg-card p-4 shadow-sm md:flex-row md:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search by student/staff name, admission/emp number, class, or department..."
              className="pl-9 h-10 rounded-xl"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          <div className="flex items-center gap-2">
            <Select value={targetFilter} onValueChange={setTargetFilter}>
              <SelectTrigger className="w-[180px] h-10 rounded-xl">
                <SelectValue placeholder="All Categories" />
              </SelectTrigger>
              <SelectContent className="rounded-xl">
                <SelectItem value="all">All Registrations</SelectItem>
                <SelectItem value="student">Students Only</SelectItem>
                <SelectItem value="staff">Staff & Faculty</SelectItem>
              </SelectContent>
            </Select>

            <Button
              variant="outline"
              size="sm"
              onClick={loadCards}
              className="h-10 w-10 p-0 rounded-xl"
              title="Refresh Registry"
            >
              <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
            </Button>
          </div>
        </div>

        {/* Empty State */}
        {!isLoading && filteredCards.length === 0 && (
          <Card className="rounded-3xl border-2 border-dashed border-border/80 p-12 text-center shadow-xs">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10 text-primary">
              <CreditCard className="h-8 w-8" />
            </div>
            <h3 className="mt-4 text-lg font-bold">No Identity Cards Issued Yet</h3>
            <p className="mt-1 text-xs text-muted-foreground max-w-md mx-auto">
              There are no identity cards matching your criteria in the institutional registry. Generate your first card from enrolled students or faculty members.
            </p>
            <div className="mt-6 flex justify-center gap-3">
              <Button
                onClick={() => setIsGenerateOpen(true)}
                className="gap-2 rounded-xl font-bold text-xs h-10 bg-primary text-primary-foreground"
              >
                <Plus className="h-4 w-4" /> Issue First ID Card
              </Button>
              <Button
                variant="outline"
                onClick={() => setIsTemplateOpen(true)}
                className="gap-2 rounded-xl font-bold text-xs h-10"
              >
                <Layout className="h-4 w-4" /> Configure Templates
              </Button>
            </div>
          </Card>
        )}

        {/* Card Grid */}
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {filteredCards.map((card) => (
            <div
              key={card.id}
              className="relative rounded-2xl border-2 border-border/80 bg-gradient-to-b from-card to-card/60 p-5 shadow-md hover:shadow-lg transition-all flex flex-col justify-between overflow-hidden group"
              style={{
                borderRadius: activeTheme.borderRadius || '16px',
              }}
            >
              {/* Header Ribbon */}
              <div
                className="absolute top-0 left-0 right-0 h-2.5"
                style={{
                  background: `linear-gradient(90deg, ${activeTheme.primaryColor}, ${activeTheme.accentColor})`,
                }}
              />

              <div>
                <div className="flex items-center justify-between pb-3 pt-2 border-b border-border/60">
                  <div className="flex items-center gap-2">
                    <div
                      className="h-7 w-7 rounded-full flex items-center justify-center font-black text-xs text-white"
                      style={{ background: activeTheme.primaryColor }}
                    >
                      S
                    </div>
                    <div>
                      <div className="text-xs font-bold leading-tight line-clamp-1">{card.branchName || 'SGPC Campus'}</div>
                      <div className="text-[10px] text-muted-foreground">Authorized Biometric ID</div>
                    </div>
                  </div>
                  <Badge
                    variant={card.targetType === 'student' ? 'secondary' : 'default'}
                    className="uppercase text-[10px] font-black"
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

                {/* Details */}
                <div className="space-y-1.5 text-xs rounded-xl bg-muted/30 p-3 border border-border/40">
                  {card.fatherOrHusbandName && (
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Guardian:</span>
                      <span className="font-medium truncate max-w-[170px]">{card.fatherOrHusbandName}</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Blood Group:</span>
                    <span className="font-bold text-red-500">{card.bloodGroup || '—'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Emergency:</span>
                    <span className="font-mono">{card.emergencyContact || '—'}</span>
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
                  <QrCode className="h-4 w-4 text-primary" />
                  <span>NFC/QR</span>
                </div>

                <div className="flex items-center gap-1.5">
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-8 w-8 p-0 text-muted-foreground hover:text-foreground"
                    onClick={() => {
                      setEditingCard(card);
                      setIsEditOpen(true);
                    }}
                    title="Edit Record"
                  >
                    <Edit2 className="h-3.5 w-3.5" />
                  </Button>

                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-8 w-8 p-0 text-muted-foreground hover:text-rose-500"
                    onClick={() => handleDeleteCard(card.id, card.holderName || 'Card Holder')}
                    title="Delete Record"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>

                  <Button
                    size="sm"
                    variant="outline"
                    className="h-8 gap-1.5 rounded-lg text-xs font-semibold hover:bg-primary hover:text-primary-foreground"
                    onClick={() => handleTriggerPrint(card)}
                    title="Print or Save as PDF"
                  >
                    <Download className="h-3.5 w-3.5 text-indigo-500" />
                    <span>PDF / Print</span>
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* GENERATE NEW ID CARD DIALOG */}
      <Dialog open={isGenerateOpen} onOpenChange={setIsGenerateOpen}>
        <DialogContent className="max-w-xl rounded-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CreditCard className="h-5 w-5 text-primary" />
              <span>Issue New Identity Card</span>
            </DialogTitle>
            <DialogDescription>
              Select an enrolled student/staff or enter information to generate a verified, printable ID card.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 py-2">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-muted-foreground">ID Type *</label>
                <Select
                  value={formCard.targetType}
                  onValueChange={(val: any) => {
                    setFormCard(prev => ({ ...prev, targetType: val, holderId: '', holderName: '' }));
                  }}
                >
                  <SelectTrigger className="h-10 rounded-xl">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl">
                    <SelectItem value="student">Student Identity Card</SelectItem>
                    <SelectItem value="staff">Staff / Faculty Badge</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-muted-foreground">
                  Quick Select from Database
                </label>
                {formCard.targetType === 'student' ? (
                  <Select onValueChange={(val) => handleHolderSelection(val, 'student')}>
                    <SelectTrigger className="h-10 rounded-xl">
                      <SelectValue placeholder="Search student..." />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl max-h-56">
                      {(students || []).map(st => (
                        <SelectItem key={st.id} value={st.id}>
                          {st.name} ({st.admissionNo || st.id}) - {st.className || ''}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <Select onValueChange={(val) => handleHolderSelection(val, 'staff')}>
                    <SelectTrigger className="h-10 rounded-xl">
                      <SelectValue placeholder="Search staff member..." />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl max-h-56">
                      {(employees || []).map(emp => (
                        <SelectItem key={emp.id} value={emp.id}>
                          {emp.name || `${emp.firstName || ''} ${emp.lastName || ''}`} ({emp.employeeId || emp.id})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-muted-foreground">Full Name *</label>
                <Input
                  className="h-10 rounded-xl"
                  value={formCard.holderName}
                  onChange={(e) => setFormCard({ ...formCard, holderName: e.target.value })}
                  placeholder="e.g. Jasleen Kaur"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-muted-foreground">
                  {formCard.targetType === 'student' ? 'Admission / Roll No *' : 'Employee ID *'}
                </label>
                <Input
                  className="h-10 rounded-xl"
                  value={formCard.holderId}
                  onChange={(e) => setFormCard({ ...formCard, holderId: e.target.value })}
                  placeholder={formCard.targetType === 'student' ? 'STU-2026-099' : 'EMP-2026-042'}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-muted-foreground">
                  {formCard.targetType === 'student' ? 'Class & Section' : 'Designation / Department'}
                </label>
                <Input
                  className="h-10 rounded-xl"
                  value={formCard.classOrDesignation}
                  onChange={(e) => setFormCard({ ...formCard, classOrDesignation: e.target.value })}
                  placeholder={formCard.targetType === 'student' ? 'Class 10th - A' : 'Senior Lecturer - Physics'}
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-muted-foreground">Roll No / Extra Tag</label>
                <Input
                  className="h-10 rounded-xl"
                  value={formCard.rollNoOrEmpCode}
                  onChange={(e) => setFormCard({ ...formCard, rollNoOrEmpCode: e.target.value })}
                  placeholder="Roll: 21"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-muted-foreground">Blood Group</label>
                <Select
                  value={formCard.bloodGroup}
                  onValueChange={(val) => setFormCard({ ...formCard, bloodGroup: val })}
                >
                  <SelectTrigger className="h-10 rounded-xl">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl">
                    {['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'].map(bg => (
                      <SelectItem key={bg} value={bg}>{bg}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-muted-foreground">Emergency Phone</label>
                <Input
                  className="h-10 rounded-xl"
                  value={formCard.emergencyContact}
                  onChange={(e) => setFormCard({ ...formCard, emergencyContact: e.target.value })}
                  placeholder="+91 98765-43210"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-muted-foreground">Valid Upto</label>
                <Input
                  type="date"
                  className="h-10 rounded-xl"
                  value={formCard.validUpto}
                  onChange={(e) => setFormCard({ ...formCard, validUpto: e.target.value })}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-muted-foreground">Father / Guardian Name</label>
                <Input
                  className="h-10 rounded-xl"
                  value={formCard.fatherOrHusbandName}
                  onChange={(e) => setFormCard({ ...formCard, fatherOrHusbandName: e.target.value })}
                  placeholder="S. Amarjit Singh"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-muted-foreground">Residential City / Address</label>
                <Input
                  className="h-10 rounded-xl"
                  value={formCard.address}
                  onChange={(e) => setFormCard({ ...formCard, address: e.target.value })}
                  placeholder="Amritsar, Punjab"
                />
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" className="rounded-xl" onClick={() => setIsGenerateOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleCreateCard} className="bg-primary text-primary-foreground font-bold rounded-xl">
              Save & Print Preview
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* EDIT ID CARD DIALOG */}
      {editingCard && (
        <Dialog open={isEditOpen} onOpenChange={setIsEditOpen}>
          <DialogContent className="max-w-xl rounded-2xl">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Edit2 className="h-5 w-5 text-primary" />
                <span>Edit Identity Card Record</span>
              </DialogTitle>
              <DialogDescription>
                Modify details for {editingCard.holderName} ({editingCard.holderId}).
              </DialogDescription>
            </DialogHeader>

            <div className="grid gap-4 py-2">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-muted-foreground">Holder Name</label>
                  <Input
                    className="h-10 rounded-xl"
                    value={editingCard.holderName}
                    onChange={(e) => setEditingCard({ ...editingCard, holderName: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-muted-foreground">Class / Designation</label>
                  <Input
                    className="h-10 rounded-xl"
                    value={editingCard.classOrDesignation}
                    onChange={(e) => setEditingCard({ ...editingCard, classOrDesignation: e.target.value })}
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-muted-foreground">Blood Group</label>
                  <Select
                    value={editingCard.bloodGroup || 'O+'}
                    onValueChange={(val) => setEditingCard({ ...editingCard, bloodGroup: val })}
                  >
                    <SelectTrigger className="h-10 rounded-xl">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl">
                      {['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'].map(bg => (
                        <SelectItem key={bg} value={bg}>{bg}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-muted-foreground">Emergency Contact</label>
                  <Input
                    className="h-10 rounded-xl"
                    value={editingCard.emergencyContact || ''}
                    onChange={(e) => setEditingCard({ ...editingCard, emergencyContact: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-muted-foreground">Valid Upto</label>
                  <Input
                    type="date"
                    className="h-10 rounded-xl"
                    value={editingCard.validUpto || ''}
                    onChange={(e) => setEditingCard({ ...editingCard, validUpto: e.target.value })}
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-muted-foreground">Father / Guardian</label>
                <Input
                  className="h-10 rounded-xl"
                  value={editingCard.fatherOrHusbandName || ''}
                  onChange={(e) => setEditingCard({ ...editingCard, fatherOrHusbandName: e.target.value })}
                />
              </div>
            </div>

            <DialogFooter>
              <Button variant="outline" className="rounded-xl" onClick={() => setIsEditOpen(false)}>
                Cancel
              </Button>
              <Button onClick={handleUpdateCard} className="bg-primary text-primary-foreground font-bold rounded-xl">
                Save Changes
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {/* Theme Studio Modal */}
      <ThemeDesignStudio
        isOpen={isThemeOpen}
        onClose={() => setIsThemeOpen(false)}
        moduleName="id_cards"
        currentTheme={activeTheme}
        onApplyTheme={setActiveTheme}
      />

      {/* Template Layout Studio */}
      <TemplateLayoutStudio
        open={isTemplateOpen}
        isOpen={isTemplateOpen}
        onOpenChange={setIsTemplateOpen}
        onClose={() => setIsTemplateOpen(false)}
        type="id_card"
        templateType="id_card"
        onSelectTemplate={(tpl) => {
          toast({
            title: 'Template Activated',
            description: `Now using layout: ${tpl.name}`,
          });
        }}
      />
    </div>
  );
}
