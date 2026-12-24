'use client';

import * as React from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Layout,
  Sparkles,
  Check,
  Trash2,
  Edit2,
  Copy,
  Eye,
  QrCode,
  Palette,
  Printer,
  FileCheck,
  Building2,
  Image as ImageIcon,
  User,
  Bus,
  Award,
  RefreshCw,
  Search,
  CheckCircle2,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/firebase/provider';
import { useData } from '@/context/data-context';

export interface AcademicTemplate {
  id: string;
  name: string;
  type: 'id_card' | 'bus_pass' | 'certificate' | 'timetable' | 'diary';
  branchId?: string;
  academicYear?: string;
  targetScope?: 'all' | 'student' | 'staff';
  layout: 'CR80_Card' | 'Vertical' | 'Horizontal' | 'A4_Portrait' | 'A4_Landscape';
  primaryTitle: string;
  subtitle?: string;
  bodyContent?: string;
  primaryColor?: string;
  secondaryColor?: string;
  accentColor?: string;
  backgroundColor?: string;
  borderColor?: string;
  borderStyle?: 'solid' | 'double' | 'dashed' | 'ornate';
  logoUrl?: string;
  showPhoto?: boolean;
  showQrCode: boolean;
  showBarcode?: boolean;
  showOfficialSeal?: boolean;
  signatory1Name?: string;
  signatory1Title?: string;
  signatory2Name?: string;
  signatory2Title?: string;
  signature1Url?: string;
  isDefault: boolean;
  updatedAt?: string;
  updatedBy?: string;
}

export const DEFAULT_TEMPLATES: AcademicTemplate[] = [
  // 1. ID Card Template
  {
    id: 'tpl-default-id-card',
    name: 'Institutional Smart CR80 ID Card',
    type: 'id_card',
    targetScope: 'all',
    academicYear: '2026-27',
    layout: 'CR80_Card',
    primaryTitle: 'SGPC Ledger ACADEMIC COUNCIL',
    subtitle: 'Directorate of Education · Sri Amritsar',
    bodyContent: 'Valid across institutional premises, library desks, and transit access points.',
    primaryColor: '#1e3a8a',
    secondaryColor: '#f59e0b',
    accentColor: '#d97706',
    backgroundColor: '#ffffff',
    borderColor: '#1e3a8a',
    borderStyle: 'solid',
    showPhoto: true,
    showQrCode: true,
    showBarcode: true,
    showOfficialSeal: true,
    signatory1Name: 'Dr. Gurmeet Singh',
    signatory1Title: 'Principal / Head of Institution',
    signatory2Title: 'Director of Education',
    isDefault: true,
  },
  // 2. Bus Pass Template
  {
    id: 'tpl-default-bus-pass',
    name: 'Institutional Transit & Bus Pass',
    type: 'bus_pass',
    targetScope: 'student',
    academicYear: '2026-27',
    layout: 'Horizontal',
    primaryTitle: 'SGPC Ledger TRANSPORT FLEET BOARD',
    subtitle: 'Institutional Commuter Pass & Boarding Seal',
    bodyContent: 'Authorized for boarding allocated institutional transport fleet along designated stops.',
    primaryColor: '#b45309',
    secondaryColor: '#f59e0b',
    accentColor: '#d97706',
    backgroundColor: '#fffbeb',
    borderColor: '#f59e0b',
    borderStyle: 'dashed',
    showPhoto: true,
    showQrCode: true,
    showBarcode: true,
    showOfficialSeal: true,
    signatory1Name: 'S. Harpreet Singh',
    signatory1Title: 'Transport In-Charge',
    signatory2Title: 'Campus Administrator',
    isDefault: true,
  },
  // 3. Certificate Template
  {
    id: 'tpl-default-certificate',
    name: 'Bonafide & Character Academic Certificate',
    type: 'certificate',
    targetScope: 'student',
    academicYear: '2026-27',
    layout: 'A4_Portrait',
    primaryTitle: 'SGPC Ledger INSTITUTIONAL NETWORK',
    subtitle: 'Under the Aegis of ',
    bodyContent: 'This is to certify that {{name}}, Son/Daughter of {{fatherName}}, is a bonafide student of this institution studying in Class {{class}} under Admission ID {{id}} for the academic session {{academicYear}}. He/She bears an exemplary moral character.',
    primaryColor: '#1e3a8a',
    secondaryColor: '#d97706',
    accentColor: '#b45309',
    backgroundColor: '#ffffff',
    borderColor: '#b45309',
    borderStyle: 'ornate',
    showPhoto: false,
    showQrCode: true,
    showBarcode: false,
    showOfficialSeal: true,
    signatory1Name: 'Principal',
    signatory1Title: 'Head of Institution',
    signatory2Name: 'Secretary Education',
    signatory2Title: 'SGPC Ledger Educational Directorate',
    isDefault: true,
  },
];

export interface ThemeDesignStudioProps {
  open?: boolean;
  isOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  onClose?: () => void;
  initialTab?: 'id_card' | 'bus_pass' | 'certificate';
  moduleId?: string;
  moduleName?: string;
  branchId?: string;
  currentTheme?: any;
  onThemeApplied?: (theme: any) => void;
  onApplyTheme?: (theme: any) => void;
  onSelectTemplate?: (template: AcademicTemplate) => void;
}

export function ThemeDesignStudio({
  open,
  isOpen,
  onOpenChange,
  onClose,
  initialTab = 'id_card',
  branchId: propBranchId,
  onSelectTemplate,
}: ThemeDesignStudioProps) {
  const isModalOpen = open ?? isOpen ?? false;
  const handleOpenChange = (val: boolean) => {
    if (onOpenChange) onOpenChange(val);
    if (!val && onClose) onClose();
  };

  const { toast } = useToast();
  const auth = useAuth();
  const { currentUserProfile, branches, students, employees } = useData();

  const activeBranchId = propBranchId || currentUserProfile?.branchId || '';

  // Active Category Tab: ID Card, Bus Pass, Certificate
  const [activeTab, setActiveTab] = React.useState<'id_card' | 'bus_pass' | 'certificate'>(
    initialTab === 'bus_pass' ? 'bus_pass' : initialTab === 'certificate' ? 'certificate' : 'id_card'
  );

  const [templates, setTemplates] = React.useState<AcademicTemplate[]>(DEFAULT_TEMPLATES);
  const [isLoading, setIsLoading] = React.useState(false);
  const [searchQuery, setSearchQuery] = React.useState('');

  // Editor Modal State
  const [isEditorOpen, setIsEditorOpen] = React.useState(false);
  const [editingTemplate, setEditingTemplate] = React.useState<AcademicTemplate | null>(null);

  // Form Fields for live editing & preview
  const [formName, setFormName] = React.useState('');
  const [formType, setFormType] = React.useState<'id_card' | 'bus_pass' | 'certificate'>('id_card');
  const [formAcademicYear, setFormAcademicYear] = React.useState('2026-27');
  const [formTargetScope, setFormTargetScope] = React.useState<'all' | 'student' | 'staff'>('all');
  const [formLayout, setFormLayout] = React.useState<'CR80_Card' | 'Vertical' | 'Horizontal' | 'A4_Portrait' | 'A4_Landscape'>('CR80_Card');
  const [formPrimaryTitle, setFormPrimaryTitle] = React.useState('');
  const [formSubtitle, setFormSubtitle] = React.useState('');
  const [formBodyContent, setFormBodyContent] = React.useState('');
  const [formPrimaryColor, setFormPrimaryColor] = React.useState('#1e3a8a');
  const [formSecondaryColor, setFormSecondaryColor] = React.useState('#f59e0b');
  const [formAccentColor, setFormAccentColor] = React.useState('#d97706');
  const [formBackgroundColor, setFormBackgroundColor] = React.useState('#ffffff');
  const [formBorderColor, setFormBorderColor] = React.useState('#1e3a8a');
  const [formBorderStyle, setBorderStyle] = React.useState<'solid' | 'double' | 'dashed' | 'ornate'>('solid');
  const [formShowPhoto, setFormShowPhoto] = React.useState(true);
  const [formShowQr, setFormShowQr] = React.useState(true);
  const [formShowBarcode, setFormShowBarcode] = React.useState(true);
  const [formShowSeal, setFormShowSeal] = React.useState(true);
  const [formSignatory1Name, setFormSignatory1Name] = React.useState('Principal');
  const [formSignatory1Title, setFormSignatory1Title] = React.useState('Head of Institution');
  const [formSignatory2Name, setFormSignatory2Name] = React.useState('Secretary');
  const [formSignatory2Title, setFormSignatory2Title] = React.useState('Director of Education');
  const [formIsDefault, setFormIsDefault] = React.useState(false);
  const [isSaving, setIsSaving] = React.useState(false);

  // Bulk Generation Preview Modal State
  const [isBulkOpen, setIsBulkOpen] = React.useState(false);
  const [bulkTemplate, setBulkTemplate] = React.useState<AcademicTemplate | null>(null);
  const [bulkRecipientType, setBulkRecipientType] = React.useState<'student' | 'staff'>('student');
  const [bulkClassFilter, setBulkClassFilter] = React.useState('all');

  const getAuthToken = React.useCallback(async () => {
    try {
      if (auth?.currentUser) return await auth.currentUser.getIdToken();
    } catch {}
    return '';
  }, [auth]);

  // Load cloud templates
  const loadTemplates = React.useCallback(async () => {
    setIsLoading(true);
    try {
      const token = await getAuthToken();
      const res = await fetch(`/api/academics/templates?branchId=${activeBranchId}&type=all`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        if (data.templates && data.templates.length > 0) {
          // Merge with default templates ensuring no loss of standard templates
          const loadedMap = new Map<string, AcademicTemplate>();
          DEFAULT_TEMPLATES.forEach(dt => loadedMap.set(dt.id, dt));
          data.templates.forEach((t: AcademicTemplate) => loadedMap.set(t.id, t));
          setTemplates(Array.from(loadedMap.values()));
        } else {
          setTemplates(DEFAULT_TEMPLATES);
        }
      }
    } catch (e) {
      console.warn('Using default templates registry:', e);
      setTemplates(DEFAULT_TEMPLATES);
    } finally {
      setIsLoading(false);
    }
  }, [activeBranchId, getAuthToken]);

  React.useEffect(() => {
    if (isModalOpen) {
      loadTemplates();
    }
  }, [isModalOpen, loadTemplates]);

  // Open Editor for New Template
  const handleOpenNew = (type: 'id_card' | 'bus_pass' | 'certificate') => {
    setEditingTemplate(null);
    setFormName(`Custom ${type === 'id_card' ? 'ID Card' : type === 'bus_pass' ? 'Bus Pass' : 'Certificate'} Template`);
    setFormType(type);
    setFormAcademicYear('2026-27');
    setFormTargetScope(type === 'certificate' ? 'student' : 'all');
    setFormLayout(type === 'id_card' ? 'CR80_Card' : type === 'bus_pass' ? 'Horizontal' : 'A4_Portrait');
    setFormPrimaryTitle(
      type === 'id_card'
        ? 'SGPC Ledger ACADEMIC COUNCIL'
        : type === 'bus_pass'
        ? 'INSTITUTIONAL COMMUTER PASS'
        : 'BONAFIDE & CONDUCT CERTIFICATE'
    );
    setFormSubtitle(currentUserProfile?.branchName || 'SGPC Ledger Institutional Directorate');
    setFormBodyContent(
      type === 'certificate'
        ? 'This is to certify that {{name}}, Son/Daughter of {{fatherName}}, is an officially enrolled candidate of Class {{class}} under ID {{id}}. He/She bears good moral character.'
        : 'Official credential valid across institutional facilities, transport units, and verified checkpoints.'
    );
    setFormPrimaryColor(type === 'bus_pass' ? '#b45309' : '#1e3a8a');
    setFormSecondaryColor('#f59e0b');
    setFormAccentColor('#d97706');
    setFormBackgroundColor(type === 'bus_pass' ? '#fffbeb' : '#ffffff');
    setFormBorderColor(type === 'bus_pass' ? '#f59e0b' : '#1e3a8a');
    setBorderStyle(type === 'certificate' ? 'ornate' : type === 'bus_pass' ? 'dashed' : 'solid');
    setFormShowPhoto(type !== 'certificate');
    setFormShowQr(true);
    setFormShowBarcode(type !== 'certificate');
    setFormShowSeal(true);
    setFormSignatory1Name('Principal');
    setFormSignatory1Title(type === 'bus_pass' ? 'Transport In-Charge' : 'Head of Institution');
    setFormSignatory2Name('Director');
    setFormSignatory2Title(type === 'certificate' ? 'Director of Education' : 'Registrar');
    setFormIsDefault(false);
    setIsEditorOpen(true);
  };

  // Open Editor to Edit Existing Template
  const handleOpenEdit = (tpl: AcademicTemplate) => {
    setEditingTemplate(tpl);
    setFormName(tpl.name);
    setFormType(tpl.type === 'timetable' || tpl.type === 'diary' ? 'id_card' : tpl.type);
    setFormAcademicYear(tpl.academicYear || '2026-27');
    setFormTargetScope(tpl.targetScope || 'all');
    setFormLayout(tpl.layout);
    setFormPrimaryTitle(tpl.primaryTitle);
    setFormSubtitle(tpl.subtitle || '');
    setFormBodyContent(tpl.bodyContent || '');
    setFormPrimaryColor(tpl.primaryColor || '#1e3a8a');
    setFormSecondaryColor(tpl.secondaryColor || '#f59e0b');
    setFormAccentColor(tpl.accentColor || '#d97706');
    setFormBackgroundColor(tpl.backgroundColor || '#ffffff');
    setFormBorderColor(tpl.borderColor || tpl.primaryColor || '#1e3a8a');
    setBorderStyle(tpl.borderStyle || 'solid');
    setFormShowPhoto(tpl.showPhoto !== false);
    setFormShowQr(tpl.showQrCode);
    setFormShowBarcode(tpl.showBarcode ?? true);
    setFormShowSeal(tpl.showOfficialSeal ?? true);
    setFormSignatory1Name(tpl.signatory1Name || 'Principal');
    setFormSignatory1Title(tpl.signatory1Title || 'Head of Institution');
    setFormSignatory2Name(tpl.signatory2Name || '');
    setFormSignatory2Title(tpl.signatory2Title || '');
    setFormIsDefault(tpl.isDefault);
    setIsEditorOpen(true);
  };

  // Duplicate Template
  const handleDuplicate = async (tpl: AcademicTemplate) => {
    try {
      const token = await getAuthToken();
      const duplicateData: AcademicTemplate = {
        ...tpl,
        id: `tpl_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        name: `${tpl.name} (Copy)`,
        isDefault: false,
        updatedAt: new Date().toISOString(),
      };

      const res = await fetch('/api/academics/templates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ action: 'save', templateData: duplicateData }),
      });

      if (res.ok) {
        toast({ title: 'Template Duplicated', description: `Created copy: ${duplicateData.name}` });
        loadTemplates();
      }
    } catch (err: unknown) {
      toast({ variant: 'destructive', title: 'Error', description: (err instanceof Error ? err.message : String(err)) });
    }
  };

  // Save Template Handler
  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      const token = await getAuthToken();
      const templateId = editingTemplate?.id || `tpl_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      const templatePayload: AcademicTemplate = {
        id: templateId,
        name: formName.trim(),
        type: formType,
        branchId: activeBranchId || 'GLOBAL',
        academicYear: formAcademicYear,
        targetScope: formTargetScope,
        layout: formLayout,
        primaryTitle: formPrimaryTitle.trim(),
        subtitle: formSubtitle.trim(),
        bodyContent: formBodyContent.trim(),
        primaryColor: formPrimaryColor,
        secondaryColor: formSecondaryColor,
        accentColor: formAccentColor,
        backgroundColor: formBackgroundColor,
        borderColor: formBorderColor,
        borderStyle: formBorderStyle,
        showPhoto: formShowPhoto,
        showQrCode: formShowQr,
        showBarcode: formShowBarcode,
        showOfficialSeal: formShowSeal,
        signatory1Name: formSignatory1Name.trim(),
        signatory1Title: formSignatory1Title.trim(),
        signatory2Name: formSignatory2Name.trim(),
        signatory2Title: formSignatory2Title.trim(),
        isDefault: formIsDefault,
        updatedAt: new Date().toISOString(),
        updatedBy: currentUserProfile?.email || 'admin',
      };

      const res = await fetch('/api/academics/templates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          action: 'save',
          templateId: editingTemplate?.id,
          templateData: templatePayload,
        }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        toast({
          title: 'Template Saved & Linked',
          description: `Template "${templatePayload.name}" saved for ${formAcademicYear}.`,
        });
        setIsEditorOpen(false);
        loadTemplates();
        if (onSelectTemplate) {
          onSelectTemplate(templatePayload);
        }
      } else {
        toast({ variant: 'destructive', title: 'Save Failed', description: data.error });
      }
    } catch (err: unknown) {
      toast({ variant: 'destructive', title: 'Network Error', description: (err instanceof Error ? err.message : String(err)) });
    } finally {
      setIsSaving(false);
    }
  };

  // Delete Template Handler
  const handleDeleteTemplate = async (tplId: string, name: string) => {
    if (!confirm(`Are you sure you want to permanently delete template "${name}"?`)) return;
    try {
      const token = await getAuthToken();
      const res = await fetch('/api/academics/templates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ action: 'delete', templateId: tplId }),
      });
      if (res.ok) {
        toast({ title: 'Template Removed' });
        loadTemplates();
      }
    } catch (err: unknown) {
      toast({ variant: 'destructive', title: 'Deletion Failed', description: (err instanceof Error ? err.message : String(err)) });
    }
  };

  // Print bulk or single template
  const handlePrintTemplate = (tpl: AcademicTemplate) => {
    setBulkTemplate(tpl);
    setIsBulkOpen(true);
  };

  const triggerBrowserPrint = () => {
    setTimeout(() => {
      window.print();
    }, 200);
  };

  // Filter templates for current tab
  const filteredTemplates = React.useMemo(() => {
    return templates.filter(t => {
      const matchesType = t.type === activeTab;
      const matchesSearch =
        (t.name || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (t.primaryTitle || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (t.academicYear || '').toLowerCase().includes(searchQuery.toLowerCase());
      return matchesType && matchesSearch;
    });
  }, [templates, activeTab, searchQuery]);

  // Bulk records based on selection
  const bulkRecords = React.useMemo(() => {
    if (bulkRecipientType === 'student') {
      return (students || []).filter(s => {
        if (bulkClassFilter === 'all') return true;
        return ((s as any).class || s.classId || s.className || '').toString() === bulkClassFilter;
      }).slice(0, 50); // limit batch to 50 for smooth rendering
    }
    return (employees || []).slice(0, 50);
  }, [bulkRecipientType, bulkClassFilter, students, employees]);

  return (
    <>
      <Dialog open={isModalOpen} onOpenChange={handleOpenChange}>
        <DialogContent className="sm:max-w-[950px] w-full rounded-3xl max-h-[92vh] overflow-y-auto p-6 md:p-8">
          <DialogHeader className="border-b pb-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="p-3 rounded-2xl bg-gradient-to-br from-indigo-500 to-purple-600 text-white shadow-md">
                  <Layout className="h-6 w-6" />
                </div>
                <div>
                  <DialogTitle className="text-xl font-black tracking-tight">
                    Theme & Template Studio
                  </DialogTitle>
                  <DialogDescription className="text-xs text-muted-foreground mt-0.5">
                    Designer console for ID Cards, Transit Bus Passes, and Official Certificates with live preview &amp; bulk generation.
                  </DialogDescription>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  onClick={() => handleOpenNew(activeTab)}
                  className="rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs gap-1.5 h-9 shadow-sm"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Create Template
                </Button>
              </div>
            </div>
          </DialogHeader>

          {/* Navigation Tabs */}
          <div className="py-4 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <Tabs
                value={activeTab}
                onValueChange={val => setActiveTab(val as any)}
                className="w-full sm:w-auto"
              >
                <TabsList className="bg-slate-100 dark:bg-slate-800 p-1 rounded-2xl h-11 w-full sm:w-auto">
                  <TabsTrigger
                    value="id_card"
                    className="rounded-xl px-4 text-xs font-bold gap-2 data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:shadow-sm"
                  >
                    <User className="h-3.5 w-3.5 text-indigo-500" />
                    ID Card Templates
                  </TabsTrigger>
                  <TabsTrigger
                    value="bus_pass"
                    className="rounded-xl px-4 text-xs font-bold gap-2 data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:shadow-sm"
                  >
                    <Bus className="h-3.5 w-3.5 text-amber-500" />
                    Bus Pass Templates
                  </TabsTrigger>
                  <TabsTrigger
                    value="certificate"
                    className="rounded-xl px-4 text-xs font-bold gap-2 data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:shadow-sm"
                  >
                    <Award className="h-3.5 w-3.5 text-rose-500" />
                    Certificate Templates
                  </TabsTrigger>
                </TabsList>
              </Tabs>

              <div className="relative w-full sm:w-64">
                <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder="Search templates..."
                  className="pl-8 h-9 text-xs rounded-xl"
                />
              </div>
            </div>

            {/* Template Grid */}
            {isLoading ? (
              <div className="py-16 text-center text-xs text-muted-foreground">
                <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2 text-indigo-500" />
                Loading template designs...
              </div>
            ) : filteredTemplates.length === 0 ? (
              <div className="p-12 text-center border-2 border-dashed rounded-3xl space-y-3">
                <Layout className="h-10 w-10 text-slate-300 mx-auto" />
                <h4 className="text-sm font-bold">No {activeTab.replace('_', ' ').toUpperCase()} Templates Found</h4>
                <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                  Design a custom layout with institutional seal, dynamic QR codes, logos, and signatures.
                </p>
                <Button
                  size="sm"
                  onClick={() => handleOpenNew(activeTab)}
                  className="rounded-xl text-xs font-bold"
                >
                  Create First Template
                </Button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 pt-2">
                {filteredTemplates.map(tpl => (
                  <div
                    key={tpl.id}
                    className="rounded-2xl border bg-card p-4 shadow-sm hover:shadow-md transition-all flex flex-col justify-between space-y-3 border-slate-200 dark:border-slate-800"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <Badge
                          variant="outline"
                          className="text-[10px] font-bold uppercase tracking-wider"
                          style={{ borderColor: tpl.primaryColor || '#1e3a8a', color: tpl.primaryColor || '#1e3a8a' }}
                        >
                          {tpl.layout}
                        </Badge>
                        <div className="flex items-center gap-1">
                          {tpl.isDefault && (
                            <Badge className="bg-emerald-600 text-white text-[9px] px-1.5 py-0 font-bold">
                              Default
                            </Badge>
                          )}
                          <Badge variant="secondary" className="text-[10px]">
                            {tpl.academicYear || '2026-27'}
                          </Badge>
                        </div>
                      </div>

                      <h4 className="text-sm font-black text-foreground truncate">{tpl.name}</h4>
                      <p className="text-xs text-muted-foreground line-clamp-1">{tpl.primaryTitle}</p>

                      {/* Mini Live Layout Preview Thumbnail */}
                      <div
                        className="p-3 rounded-xl border text-[10px] space-y-1 overflow-hidden"
                        style={{
                          backgroundColor: tpl.backgroundColor || '#ffffff',
                          borderColor: tpl.borderColor || '#cbd5e1',
                          borderStyle: tpl.borderStyle === 'dashed' ? 'dashed' : 'solid',
                        }}
                      >
                        <div className="flex items-center justify-between font-black" style={{ color: tpl.primaryColor || '#1e3a8a' }}>
                          <span className="truncate max-w-[140px]">{tpl.primaryTitle}</span>
                          {tpl.showOfficialSeal && <span className="text-[9px]">ੴ SEAL</span>}
                        </div>
                        <p className="text-slate-500 text-[9px] truncate">{tpl.subtitle || 'SGPC Ledger Institutional Directorate'}</p>
                        <div className="flex items-center justify-between pt-1 border-t border-slate-100 text-[8px] text-slate-400">
                          <span>{tpl.showPhoto ? 'Photo: YES' : 'Text Only'}</span>
                          <span>{tpl.showQrCode ? 'QR: Enabled' : 'No QR'}</span>
                          <span>Sig: {tpl.signatory1Title || 'Principal'}</span>
                        </div>
                      </div>
                    </div>

                    <div className="pt-2 border-t flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1">
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={() => handleOpenEdit(tpl)}
                          className="h-8 w-8 rounded-lg"
                          title="Edit Template"
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={() => handleDuplicate(tpl)}
                          className="h-8 w-8 rounded-lg"
                          title="Duplicate Template"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={() => handleDeleteTemplate(tpl.id, tpl.name)}
                          className="h-8 w-8 rounded-lg text-rose-500 hover:text-rose-600 hover:bg-rose-50"
                          title="Delete Template"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handlePrintTemplate(tpl)}
                          className="h-8 rounded-xl text-[11px] font-bold gap-1"
                        >
                          <Printer className="h-3 w-3" /> Print / Bulk
                        </Button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <DialogFooter className="border-t pt-4">
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleOpenChange(false)}
              className="rounded-xl text-xs font-bold"
            >
              Close Studio
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* TEMPLATE EDITOR & LIVE PREVIEW MODAL */}
      <Dialog open={isEditorOpen} onOpenChange={setIsEditorOpen}>
        <DialogContent className="sm:max-w-[1050px] w-full rounded-3xl max-h-[92vh] overflow-y-auto p-6 md:p-8">
          <form onSubmit={handleSaveTemplate}>
            <DialogHeader className="border-b pb-3">
              <div className="flex items-center justify-between">
                <div>
                  <DialogTitle className="text-lg font-black tracking-tight">
                    {editingTemplate ? 'Customize Template' : 'Design New Template'}
                  </DialogTitle>
                  <DialogDescription className="text-xs text-muted-foreground">
                    Modifications update the live preview instantly and persist to the institutional registry.
                  </DialogDescription>
                </div>
                <Badge
                  className="uppercase font-bold text-[10px]"
                  style={{ backgroundColor: formPrimaryColor, color: '#ffffff' }}
                >
                  {formType.replace('_', ' ')}
                </Badge>
              </div>
            </DialogHeader>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 py-4">
              {/* Left Column: Form Controls */}
              <div className="lg:col-span-6 space-y-4 text-xs pr-0 lg:pr-2 max-h-[65vh] overflow-y-auto no-scrollbar">
                <div className="space-y-1">
                  <Label className="text-[10px] font-black uppercase text-slate-500">Template Title *</Label>
                  <Input
                    required
                    value={formName}
                    onChange={e => setFormName(e.target.value)}
                    placeholder="e.g. Standard Student CR80 ID Card"
                    className="h-9 text-xs rounded-xl"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label className="text-[10px] font-black uppercase text-slate-500">Category Type</Label>
                    <Select
                      value={formType}
                      onValueChange={(val: any) => {
                        setFormType(val);
                        if (val === 'id_card') setFormLayout('CR80_Card');
                        else if (val === 'bus_pass') setFormLayout('Horizontal');
                        else setFormLayout('A4_Portrait');
                      }}
                    >
                      <SelectTrigger className="h-9 text-xs rounded-xl">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="rounded-xl text-xs">
                        <SelectItem value="id_card">ID Card</SelectItem>
                        <SelectItem value="bus_pass">Bus Pass</SelectItem>
                        <SelectItem value="certificate">Certificate</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1">
                    <Label className="text-[10px] font-black uppercase text-slate-500">Academic Year Link</Label>
                    <Select value={formAcademicYear} onValueChange={setFormAcademicYear}>
                      <SelectTrigger className="h-9 text-xs rounded-xl">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="rounded-xl text-xs">
                        <SelectItem value="2025-26">2025-26</SelectItem>
                        <SelectItem value="2026-27">2026-27 (Current)</SelectItem>
                        <SelectItem value="2027-28">2027-28</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label className="text-[10px] font-black uppercase text-slate-500">Layout Format</Label>
                    <Select value={formLayout} onValueChange={(val: any) => setFormLayout(val)}>
                      <SelectTrigger className="h-9 text-xs rounded-xl">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="rounded-xl text-xs">
                        <SelectItem value="CR80_Card">CR80 Plastic Card (85.6 × 54 mm)</SelectItem>
                        <SelectItem value="Vertical">Vertical Card / Pass</SelectItem>
                        <SelectItem value="Horizontal">Horizontal Pass</SelectItem>
                        <SelectItem value="A4_Portrait">A4 Sheet - Portrait</SelectItem>
                        <SelectItem value="A4_Landscape">A4 Sheet - Landscape</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1">
                    <Label className="text-[10px] font-black uppercase text-slate-500">Target Scope</Label>
                    <Select value={formTargetScope} onValueChange={(val: any) => setFormTargetScope(val)}>
                      <SelectTrigger className="h-9 text-xs rounded-xl">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="rounded-xl text-xs">
                        <SelectItem value="all">Students &amp; Staff</SelectItem>
                        <SelectItem value="student">Students Only</SelectItem>
                        <SelectItem value="staff">Staff Only</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="space-y-1">
                  <Label className="text-[10px] font-black uppercase text-slate-500">Primary Header / School Title</Label>
                  <Input
                    value={formPrimaryTitle}
                    onChange={e => setFormPrimaryTitle(e.target.value)}
                    placeholder="e.g. SRI GURU HARGOBIND PUBLIC SENIOR SECONDARY SCHOOL"
                    className="h-9 text-xs rounded-xl"
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-[10px] font-black uppercase text-slate-500">Subtitle / Directorate</Label>
                  <Input
                    value={formSubtitle}
                    onChange={e => setFormSubtitle(e.target.value)}
                    placeholder="e.g. Under the Management of SGPC Ledger, Sri Amritsar"
                    className="h-9 text-xs rounded-xl"
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-[10px] font-black uppercase text-slate-500">
                    Body Content / Dynamic Text
                  </Label>
                  <Textarea
                    rows={3}
                    value={formBodyContent}
                    onChange={e => setFormBodyContent(e.target.value)}
                    placeholder="Use tags: {{name}}, {{fatherName}}, {{class}}, {{id}}, {{academicYear}}, {{dob}}"
                    className="text-xs font-mono rounded-xl"
                  />
                </div>

                {/* Colors & Palette Controls */}
                <div className="p-3.5 rounded-2xl border bg-slate-50/50 dark:bg-slate-900/50 space-y-3">
                  <Label className="text-[10px] font-black uppercase text-slate-600 dark:text-slate-400">
                    Colors &amp; Border Design
                  </Label>
                  <div className="grid grid-cols-3 gap-2.5">
                    <div className="space-y-1">
                      <span className="text-[9px] font-bold text-slate-500">Primary Color</span>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="color"
                          value={formPrimaryColor}
                          onChange={e => setFormPrimaryColor(e.target.value)}
                          className="h-7 w-7 rounded border cursor-pointer"
                        />
                        <Input
                          value={formPrimaryColor}
                          onChange={e => setFormPrimaryColor(e.target.value)}
                          className="h-7 text-[10px] font-mono px-1"
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <span className="text-[9px] font-bold text-slate-500">Secondary Color</span>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="color"
                          value={formSecondaryColor}
                          onChange={e => setFormSecondaryColor(e.target.value)}
                          className="h-7 w-7 rounded border cursor-pointer"
                        />
                        <Input
                          value={formSecondaryColor}
                          onChange={e => setFormSecondaryColor(e.target.value)}
                          className="h-7 text-[10px] font-mono px-1"
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <span className="text-[9px] font-bold text-slate-500">Border Color</span>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="color"
                          value={formBorderColor}
                          onChange={e => setFormBorderColor(e.target.value)}
                          className="h-7 w-7 rounded border cursor-pointer"
                        />
                        <Input
                          value={formBorderColor}
                          onChange={e => setFormBorderColor(e.target.value)}
                          className="h-7 text-[10px] font-mono px-1"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 pt-1">
                    <div className="space-y-1">
                      <span className="text-[9px] font-bold text-slate-500">Border Style</span>
                      <Select value={formBorderStyle} onValueChange={(v: any) => setBorderStyle(v)}>
                        <SelectTrigger className="h-7 text-xs rounded-lg">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="text-xs">
                          <SelectItem value="solid">Solid Border</SelectItem>
                          <SelectItem value="double">Double Frame</SelectItem>
                          <SelectItem value="dashed">Dashed Border</SelectItem>
                          <SelectItem value="ornate">Ornate SGPC Ledger Golden Frame</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1">
                      <span className="text-[9px] font-bold text-slate-500">Background Fill</span>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="color"
                          value={formBackgroundColor}
                          onChange={e => setFormBackgroundColor(e.target.value)}
                          className="h-7 w-7 rounded border cursor-pointer"
                        />
                        <Input
                          value={formBackgroundColor}
                          onChange={e => setFormBackgroundColor(e.target.value)}
                          className="h-7 text-[10px] font-mono px-1"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Signatories */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label className="text-[10px] font-black uppercase text-slate-500">Signatory 1 Title</Label>
                    <Input
                      value={formSignatory1Title}
                      onChange={e => setFormSignatory1Title(e.target.value)}
                      placeholder="Principal"
                      className="h-9 text-xs rounded-xl"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[10px] font-black uppercase text-slate-500">Signatory 2 Title</Label>
                    <Input
                      value={formSignatory2Title}
                      onChange={e => setFormSignatory2Title(e.target.value)}
                      placeholder="Secretary / Director"
                      className="h-9 text-xs rounded-xl"
                    />
                  </div>
                </div>

                {/* Toggles */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                  <label className="flex items-center gap-2 p-2 rounded-xl border bg-card cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formShowPhoto}
                      onChange={e => setFormShowPhoto(e.target.checked)}
                      className="rounded text-indigo-600"
                    />
                    <span className="text-[11px] font-bold">Photo</span>
                  </label>
                  <label className="flex items-center gap-2 p-2 rounded-xl border bg-card cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formShowQr}
                      onChange={e => setFormShowQr(e.target.checked)}
                      className="rounded text-indigo-600"
                    />
                    <span className="text-[11px] font-bold">QR Stamp</span>
                  </label>
                  <label className="flex items-center gap-2 p-2 rounded-xl border bg-card cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formShowBarcode}
                      onChange={e => setFormShowBarcode(e.target.checked)}
                      className="rounded text-indigo-600"
                    />
                    <span className="text-[11px] font-bold">Barcode</span>
                  </label>
                  <label className="flex items-center gap-2 p-2 rounded-xl border bg-card cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formShowSeal}
                      onChange={e => setFormShowSeal(e.target.checked)}
                      className="rounded text-indigo-600"
                    />
                    <span className="text-[11px] font-bold">Seal (ੴ)</span>
                  </label>
                </div>

                <label className="flex items-center gap-2 p-3 rounded-xl border bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formIsDefault}
                    onChange={e => setFormIsDefault(e.target.checked)}
                    className="rounded text-emerald-600"
                  />
                  <div className="space-y-0.5">
                    <span className="text-xs font-bold text-emerald-900 dark:text-emerald-300">
                      Set as Default Template for {formType.replace('_', ' ').toUpperCase()}
                    </span>
                    <p className="text-[10px] text-muted-foreground">
                      Automatically selected when generating individual or bulk print runs.
                    </p>
                  </div>
                </label>
              </div>

              {/* Right Column: Live WYSIWYG Preview */}
              <div className="lg:col-span-6 flex flex-col items-center justify-center p-4 rounded-3xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <div className="w-full mb-3 flex items-center justify-between">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                    Live Rendering Preview
                  </span>
                  <Badge variant="outline" className="text-[10px] font-mono">
                    {formLayout}
                  </Badge>
                </div>

                {/* Render Template Target based on Type & Layout */}
                <div
                  className="w-full max-w-[420px] rounded-2xl shadow-xl p-5 text-slate-900 transition-all duration-200 relative overflow-hidden"
                  style={{
                    backgroundColor: formBackgroundColor,
                    borderWidth: formBorderStyle === 'double' ? '4px' : formBorderStyle === 'ornate' ? '4px' : '2px',
                    borderColor: formBorderColor,
                    borderStyle: formBorderStyle === 'dashed' ? 'dashed' : 'solid',
                  }}
                >
                  {/* Ornate corner ornaments */}
                  {formBorderStyle === 'ornate' && (
                    <>
                      <span className="absolute top-1 left-1.5 text-xs font-serif" style={{ color: formPrimaryColor }}>✤</span>
                      <span className="absolute top-1 right-1.5 text-xs font-serif" style={{ color: formPrimaryColor }}>✤</span>
                      <span className="absolute bottom-1 left-1.5 text-xs font-serif" style={{ color: formPrimaryColor }}>✤</span>
                      <span className="absolute bottom-1 right-1.5 text-xs font-serif" style={{ color: formPrimaryColor }}>✤</span>
                    </>
                  )}

                  {/* Header */}
                  <div className="text-center border-b pb-2.5">
                    <div className="flex items-center justify-center gap-2 mb-1">
                      {formShowSeal && (
                        <div
                          className="h-8 w-8 rounded-full border flex items-center justify-center font-serif font-black text-sm"
                          style={{ borderColor: formPrimaryColor, color: formPrimaryColor }}
                        >
                          ੴ
                        </div>
                      )}
                    </div>
                    <h3 className="text-xs font-black tracking-wider uppercase leading-snug" style={{ color: formPrimaryColor }}>
                      {formPrimaryTitle || 'INSTITUTIONAL NAME'}
                    </h3>
                    <p className="text-[9px] text-slate-500 font-medium">
                      {formSubtitle || ''}
                    </p>
                    <div
                      className="inline-block mt-1 px-2.5 py-0.5 rounded-full text-[8px] font-black uppercase tracking-widest"
                      style={{ backgroundColor: `${formSecondaryColor}30`, color: formPrimaryColor }}
                    >
                      {formType === 'id_card'
                        ? 'STUDENT / STAFF IDENTITY'
                        : formType === 'bus_pass'
                        ? 'INSTITUTIONAL TRANSIT PASS'
                        : 'OFFICIAL RECORD CERTIFICATE'}
                    </div>
                  </div>

                  {/* Middle Content */}
                  {formType === 'certificate' ? (
                    <div className="py-4 px-2 space-y-3">
                      <h4 className="text-center font-serif font-black text-xs uppercase tracking-wider underline">
                        BONAFIDE CERTIFICATE
                      </h4>
                      <p className="text-[11px] font-serif leading-relaxed text-justify text-slate-700 indent-4">
                        {formBodyContent
                          .replace(/{{name}}/g, 'Simranjit Singh')
                          .replace(/{{fatherName}}/g, 'S. Gurmukh Singh')
                          .replace(/{{class}}/g, 'Class 10-A')
                          .replace(/{{id}}/g, 'ADM-2026-089')
                          .replace(/{{academicYear}}/g, formAcademicYear)}
                      </p>
                    </div>
                  ) : (
                    <div className="py-3 flex items-center gap-3">
                      {formShowPhoto && (
                        <div
                          className="h-16 w-16 rounded-xl border flex items-center justify-center bg-slate-100 shrink-0 text-slate-400"
                          style={{ borderColor: `${formPrimaryColor}40` }}
                        >
                          <User className="h-8 w-8 text-slate-400" />
                        </div>
                      )}
                      <div className="space-y-0.5 flex-1 min-w-0">
                        <h4 className="text-xs font-black text-slate-900 truncate">S. Harmeet Singh</h4>
                        <p className="text-[10px] font-bold" style={{ color: formPrimaryColor }}>
                          {formType === 'bus_pass' ? 'Route #4 • Stop: Chheharta' : 'Class: 10th-B (Roll: 18)'}
                        </p>
                        <p className="text-[9px] text-slate-500 font-mono">ID: SGPC-2026-9042</p>
                        <p className="text-[9px] text-emerald-700 font-semibold">Valid: {formAcademicYear}</p>
                      </div>
                    </div>
                  )}

                  {/* Footer with QR, Barcode, Signatures */}
                  <div className="pt-2 border-t flex items-end justify-between">
                    <div className="flex items-center gap-2">
                      {formShowQr && (
                        <div className="p-1 rounded bg-white border border-slate-200">
                          <QrCode className="h-9 w-9 text-slate-900" />
                        </div>
                      )}
                      {formShowBarcode && (
                        <div className="hidden sm:block text-[8px] font-mono tracking-widest text-slate-400 border-l pl-1.5">
                          |||| ||||| ||||
                          <br />
                          {formAcademicYear}
                        </div>
                      )}
                    </div>

                    <div className="text-right">
                      <div className="h-6 w-24 border-b border-dashed border-slate-300 ml-auto" />
                      <p className="text-[9px] font-bold text-slate-800 mt-0.5">{formSignatory1Name}</p>
                      <p className="text-[8px] text-slate-500 uppercase">{formSignatory1Title}</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <DialogFooter className="border-t pt-3 flex items-center justify-between">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsEditorOpen(false)}
                className="rounded-xl text-xs font-bold"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={isSaving}
                className="rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs"
              >
                {isSaving ? 'Saving...' : 'Save & Link Template'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* BULK GENERATION & PRINT CONSOLE */}
      <Dialog open={isBulkOpen} onOpenChange={setIsBulkOpen}>
        <DialogContent className="sm:max-w-[700px] rounded-3xl max-h-[90vh] overflow-y-auto p-6">
          <DialogHeader>
            <div className="flex items-center gap-2.5">
              <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-600">
                <Printer className="h-5 w-5" />
              </div>
              <div>
                <DialogTitle className="text-base font-black">
                  Print &amp; Bulk Generation Console
                </DialogTitle>
                <DialogDescription className="text-xs">
                  Generate print-ready batches linked to live student or staff records using template: <strong>{bulkTemplate?.name}</strong>.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <div className="space-y-4 py-3 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-[10px] font-black uppercase text-slate-500">Target Group</Label>
                <Select
                  value={bulkRecipientType}
                  onValueChange={(val: any) => setBulkRecipientType(val)}
                >
                  <SelectTrigger className="h-9 text-xs rounded-xl">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="text-xs">
                    <SelectItem value="student">Registered Students ({students?.length || 0})</SelectItem>
                    <SelectItem value="staff">Active Staff &amp; Faculty ({employees?.length || 0})</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <Label className="text-[10px] font-black uppercase text-slate-500">Class Filter</Label>
                <Select value={bulkClassFilter} onValueChange={setBulkClassFilter}>
                  <SelectTrigger className="h-9 text-xs rounded-xl">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="text-xs">
                    <SelectItem value="all">All Enrolled Classes</SelectItem>
                    <SelectItem value="10">Class 10th</SelectItem>
                    <SelectItem value="11">Class 11th</SelectItem>
                    <SelectItem value="12">Class 12th</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border space-y-2">
              <div className="flex items-center justify-between font-bold">
                <span>Selected Candidates: {bulkRecords.length} records</span>
                <Badge className="bg-emerald-600 text-white text-[10px]">Ready for PDF</Badge>
              </div>
              <p className="text-[11px] text-muted-foreground">
                All candidates will be stamped with unique verification QR credentials and rendered onto the &quot;{bulkTemplate?.layout}&quot; layout.
              </p>
            </div>
          </div>

          <DialogFooter className="flex items-center justify-between border-t pt-3">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsBulkOpen(false)}
              className="rounded-xl text-xs font-bold"
            >
              Close
            </Button>
            <Button
              size="sm"
              onClick={() => {
                triggerBrowserPrint();
                toast({
                  title: 'Print Dialog Dispatched',
                  description: `Rendering ${bulkRecords.length} documents for ${bulkTemplate?.name}.`,
                });
              }}
              className="rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs gap-1.5"
            >
              <Printer className="h-3.5 w-3.5" />
              Print Batch ({bulkRecords.length})
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* PRINT-ONLY BULK BATCH CONTAINER */}
      <div id="bulk-batch-print-target" className="hidden print:block print:p-4">
        {bulkTemplate && (
          <div className="grid grid-cols-2 gap-4">
            {bulkRecords.map((rec: any, idx: number) => {
              const name = rec.name || rec.holderName || `${rec.firstName || ''} ${rec.lastName || ''}`.trim() || 'Candidate';
              const code = rec.admissionNo || rec.empCode || rec.id || `REC-${idx + 1}`;
              const sub = rec.className || rec.designation || rec.department || 'General';

              return (
                <div
                  key={idx}
                  className="w-[320px] rounded-xl border border-slate-300 p-4 bg-white text-slate-900 shadow-none page-break-inside-avoid relative overflow-hidden"
                  style={{
                    backgroundColor: bulkTemplate.backgroundColor || '#ffffff',
                    color: '#0f172a',
                    fontFamily: 'sans-serif',
                  }}
                >
                  <div
                    className="p-2.5 rounded-lg text-white mb-3 text-center"
                    style={{ backgroundColor: bulkTemplate.primaryColor || '#1e3a8a' }}
                  >
                    <h3 className="text-xs font-black uppercase tracking-wider">{bulkTemplate.primaryTitle || 'SGPC Ledger INSTITUTION'}</h3>
                    {bulkTemplate.subtitle && (
                      <p className="text-[9px] opacity-80">{bulkTemplate.subtitle}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-3 mb-3">
                    <div className="h-14 w-12 rounded bg-slate-100 border border-slate-200 flex items-center justify-center text-[8px] text-slate-400 font-bold uppercase shrink-0">
                      PHOTO
                    </div>
                    <div className="min-w-0">
                      <h4 className="text-sm font-black truncate">{name}</h4>
                      <p className="text-[10px] font-semibold text-slate-600">{sub}</p>
                      <p className="text-[9px] font-mono text-slate-500">ID: {code}</p>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-200 flex items-end justify-between">
                    {bulkTemplate.showQrCode && (
                      <div className="p-1 rounded bg-white border border-slate-200">
                        <QrCode className="h-7 w-7 text-slate-800" />
                      </div>
                    )}
                    <div className="text-right">
                      <p className="text-[8px] font-bold">{bulkTemplate.signatory1Name || 'Authorized Signatory'}</p>
                      <p className="text-[7px] text-slate-500 uppercase">{bulkTemplate.signatory1Title || 'SGPC Ledger Executive'}</p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </>
  );
}

// Backward compatibility exports for modules using theme configuration tokens
export interface AcademicThemeConfig {
  id?: string;
  name: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  headerGradient?: string;
  cardRadius?: string;
  fontFamily?: string;
  borderRadius?: string;
  headerStyle?: string;
  typography?: {
    fontFamily?: string;
    fontSize?: string;
  };
}

export const ACADEMIC_THEME_PRESETS: AcademicThemeConfig[] = [
  {
    id: 'sgpc-institutional-gold',
    name: 'Institutional Gold & Blue (Official SGPC Ledger)',
    primaryColor: '#1e3a8a',
    secondaryColor: '#f59e0b',
    accentColor: '#d97706',
    headerGradient: 'from-blue-950 via-indigo-950 to-slate-900',
    cardRadius: '1.5rem',
    fontFamily: 'Inter',
  },
  {
    id: 'modern-academic-emerald',
    name: 'Modern Academic Emerald & Teal',
    primaryColor: '#065f46',
    secondaryColor: '#10b981',
    accentColor: '#059669',
    headerGradient: 'from-emerald-950 via-teal-950 to-slate-900',
    cardRadius: '1.5rem',
    fontFamily: 'Inter',
  },
];

export interface AcademicAppearanceStudioProps {
  open?: boolean;
  isOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  onClose?: () => void;
  moduleName?: string;
  moduleId?: string;
  currentTheme?: AcademicThemeConfig;
  onApplyTheme?: (theme: AcademicThemeConfig) => void;
  onThemeApplied?: (theme: AcademicThemeConfig) => void;
}

/**
 * Dedicated Appearance Changer for Timetable & Digital Diary
 * Preserves overall UI theme colors without interfering with Template Studio
 */
export function AcademicAppearanceStudio({
  open,
  isOpen,
  onOpenChange,
  onClose,
  moduleName,
  currentTheme: propTheme,
  onApplyTheme,
  onThemeApplied,
}: AcademicAppearanceStudioProps) {
  const isModalOpen = open ?? isOpen ?? false;
  const handleOpenChange = (val: boolean) => {
    if (onOpenChange) onOpenChange(val);
    if (!val && onClose) onClose();
  };

  const [theme, setTheme] = React.useState<AcademicThemeConfig>(propTheme || ACADEMIC_THEME_PRESETS[0]);
  const { toast } = useToast();

  const handleSelectPreset = (p: AcademicThemeConfig) => {
    setTheme(p);
  };

  const handleApply = () => {
    if (onApplyTheme) onApplyTheme(theme);
    if (onThemeApplied) onThemeApplied(theme);
    toast({ title: 'Theme Updated', description: `Applied appearance palette for ${moduleName || 'module'}.` });
    handleOpenChange(false);
  };

  return (
    <Dialog open={isModalOpen} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-[500px] rounded-3xl p-6">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-indigo-500/10 text-indigo-600">
              <Palette className="h-5 w-5" />
            </div>
            <div>
              <DialogTitle className="text-base font-black">Module Appearance &amp; Palette</DialogTitle>
              <DialogDescription className="text-xs">
                Select visual header tones for {moduleName || 'this module'}.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-3 py-3">
          <div className="grid grid-cols-1 gap-2.5">
            {ACADEMIC_THEME_PRESETS.map(preset => (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleSelectPreset(preset)}
                className={`p-3 rounded-2xl border text-left flex items-center justify-between transition-all ${
                  theme.id === preset.id
                    ? 'border-indigo-600 bg-indigo-50/50 dark:bg-indigo-950/20 ring-1 ring-indigo-600'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div>
                  <p className="text-xs font-bold">{preset.name}</p>
                  <div className="flex items-center gap-1.5 mt-1">
                    <span className="h-3 w-3 rounded-full" style={{ backgroundColor: preset.primaryColor }} />
                    <span className="h-3 w-3 rounded-full" style={{ backgroundColor: preset.secondaryColor }} />
                    <span className="h-3 w-3 rounded-full" style={{ backgroundColor: preset.accentColor }} />
                  </div>
                </div>
                {theme.id === preset.id && <Check className="h-4 w-4 text-indigo-600" />}
              </button>
            ))}
          </div>
        </div>

        <DialogFooter className="flex items-center justify-between border-t pt-3">
          <Button variant="outline" size="sm" onClick={() => handleOpenChange(false)} className="rounded-xl text-xs font-bold">
            Cancel
          </Button>
          <Button size="sm" onClick={handleApply} className="rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs">
            Apply Appearance
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

