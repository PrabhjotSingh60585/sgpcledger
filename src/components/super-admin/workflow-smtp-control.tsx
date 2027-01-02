'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useData } from '@/context/data-context';
import {
  Mail,
  Send,
  Power,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  Sparkles,
  Search,
  Eye,
  Edit3,
  Filter,
  Check,
  Clock,
  ShieldCheck,
  UserCheck,
  Briefcase,
  Layers,
  ArrowRight,
  RefreshCw,
  Sliders,
  Flame,
  FileText,
  KeyRound,
  ExternalLink,
  MessageSquare,
  History,
  Copy,
  Terminal,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { useLanguage } from '@/context/language-context';
import { sanitizeHtmlForDisplay } from '@/lib/safe-html';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

export interface WorkflowTemplateVariable {
  key: string;
  label: string;
  example: string;
}

export interface WorkflowSmtpTemplate {
  id: string;
  category: 'hr' | 'finance' | 'procurement' | 'security';
  name: string;
  punjabi: string;
  description: string;
  punjabiDesc: string;
  enabled: boolean;
  subject: string;
  bodyHtml: string;
  bodyText?: string;
  variables: WorkflowTemplateVariable[];
}

export interface WorkflowEmailLog {
  id: string;
  workflowId: string;
  action: string;
  toEmail: string;
  recipientName?: string;
  subject: string;
  html: string;
  text?: string;
  status: 'SENT' | 'FAILED' | 'MUTED' | 'EDITED_RESENT';
  timestamp: string;
  metadata?: Record<string, unknown>;
  editedBy?: string;
  editedAt?: string;
  error?: string | null;
}

export function WorkflowSmtpControl() {
  const { isPunjabi } = useLanguage();
  const { toast } = useToast();
  const { currentUser } = useData();

  const getAuthHeaders = async (withJson = false): Promise<Record<string, string>> => {
    const token =
      currentUser && typeof currentUser.getIdToken === 'function'
        ? await currentUser.getIdToken().catch(() => '')
        : '';
    return {
      ...(withJson ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
  };

  const [loading, setLoading] = useState(true);
  const [globalSmtpEnabled, setGlobalSmtpEnabled] = useState(true);
  const [templates, setTemplates] = useState<Record<string, WorkflowSmtpTemplate>>({});
  const [logs, setLogs] = useState<WorkflowEmailLog[]>([]);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(null);

  // Template edit state
  const [editSubject, setEditSubject] = useState('');
  const [editBodyHtml, setEditBodyHtml] = useState('');
  const [previewTab, setPreviewTab] = useState<'editor' | 'preview'>('editor');
  const [isSavingTemplate, setIsSavingTemplate] = useState(false);

  // Test email state
  const [testDialogOpen, setTestDialogOpen] = useState(false);
  const [testRecipient, setTestRecipient] = useState('');
  const [isSendingTest, setIsSendingTest] = useState(false);

  // Edit received / generated message modal
  const [editMessageModalOpen, setEditMessageModalOpen] = useState(false);
  const [activeLogToEdit, setActiveLogToEdit] = useState<WorkflowEmailLog | null>(null);
  const [resendRecipient, setResendRecipient] = useState('');
  const [resendSubject, setResendSubject] = useState('');
  const [resendHtml, setResendHtml] = useState('');
  const [isResending, setIsResending] = useState(false);
  const [resendViewMode, setResendViewMode] = useState<'edit' | 'preview'>('edit');

  // Load initial settings
  const fetchSettings = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/super-admin/workflow-smtp', {
        headers: await getAuthHeaders(false),
      });
      const data = await res.json();
      if (data.success) {
        setGlobalSmtpEnabled(data.globalSmtpEnabled !== false);
        setTemplates(data.templates || {});
        setLogs(data.logs || []);

        const keys = Object.keys(data.templates || {});
        if (keys.length > 0 && !selectedTemplateId) {
          setSelectedTemplateId(keys[0]);
          setEditSubject(data.templates[keys[0]].subject);
          setEditBodyHtml(data.templates[keys[0]].bodyHtml);
        }
      } else {
        toast({
          variant: 'destructive',
          title: isPunjabi ? 'ਡੇਟਾ ਪ੍ਰਾਪਤ ਕਰਨ ਵਿੱਚ ਅਸਮਰੱਥ' : 'Failed to fetch settings',
          description: data.error,
        });
      }
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'Error',
        description: (err instanceof Error ? err.message : String(err)) || 'Connection error',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSettings();
  }, []);

  const handleSelectTemplate = (tmpl: WorkflowSmtpTemplate) => {
    setSelectedTemplateId(tmpl.id);
    setEditSubject(tmpl.subject);
    setEditBodyHtml(tmpl.bodyHtml);
    setPreviewTab('editor');
  };

  // Toggle Global Master SMTP
  const handleToggleGlobalSmtp = async (val: boolean) => {
    try {
      const res = await fetch('/api/super-admin/workflow-smtp', {
        method: 'POST',
        headers: await getAuthHeaders(true),
        body: JSON.stringify({
          action: 'toggle_global_smtp',
          payload: { enabled: val },
        }),
      });
      const data = await res.json();
      if (data.success) {
        setGlobalSmtpEnabled(data.globalSmtpEnabled);
        toast({
          title: val
            ? isPunjabi ? 'ਈਮੇਲ ਸੇਵਾ ਚਾਲੂ ਕੀਤੀ ਗਈ 🟢' : 'Global SMTP Activated 🟢'
            : isPunjabi ? 'ਈਮੇਲ ਸੇਵਾ ਰੋਕੀ ਗਈ ⏸️' : 'Global SMTP Paused ⏸️',
          description: data.message,
        });
      }
    } catch (err: unknown) {
      toast({ variant: 'destructive', title: 'Error', description: (err instanceof Error ? err.message : String(err)) });
    }
  };

  // Toggle individual template
  const handleToggleTemplate = async (templateId: string, enabled: boolean) => {
    try {
      const res = await fetch('/api/super-admin/workflow-smtp', {
        method: 'POST',
        headers: await getAuthHeaders(true),
        body: JSON.stringify({
          action: 'toggle_template',
          payload: { templateId, enabled },
        }),
      });
      const data = await res.json();
      if (data.success) {
        setTemplates((prev) => ({
          ...prev,
          [templateId]: { ...prev[templateId], enabled },
        }));
        toast({
          title: isPunjabi ? 'ਨਿਯਮ ਅੱਪਡੇਟ ਹੋਇਆ' : 'Workflow Updated',
          description: data.message,
        });
      }
    } catch (err: unknown) {
      toast({ variant: 'destructive', title: 'Error', description: (err instanceof Error ? err.message : String(err)) });
    }
  };

  // Save customized template
  const handleSaveTemplate = async () => {
    if (!selectedTemplateId || !templates[selectedTemplateId]) return;
    setIsSavingTemplate(true);
    try {
      const updated = {
        ...templates[selectedTemplateId],
        subject: editSubject,
        bodyHtml: editBodyHtml,
      };

      const res = await fetch('/api/super-admin/workflow-smtp', {
        method: 'POST',
        headers: await getAuthHeaders(true),
        body: JSON.stringify({
          action: 'save_template',
          payload: {
            templateId: selectedTemplateId,
            template: updated,
            updatedBy: 'Super Admin',
          },
        }),
      });
      const data = await res.json();
      if (data.success) {
        setTemplates((prev) => ({
          ...prev,
          [selectedTemplateId]: updated,
        }));
        toast({
          title: isPunjabi ? 'ਟੈਂਪਲੇਟ ਸੁਰੱਖਿਅਤ ਹੋ ਗਿਆ ✅' : 'Template Saved & Deployed ✅',
          description: isPunjabi
            ? 'ਨਵਾਂ ਈਮੇਲ ਫਾਰਮੈਟ ਹੁਣ ਐਪ ਦੇ ਸਾਰੇ ਕਾਰਜਾਂ ਵਿੱਚ ਲਾਗੂ ਹੋਵੇਗਾ।'
            : 'Customized message will now be used by this workflow across the app.',
        });
      } else {
        toast({ variant: 'destructive', title: 'Save Failed', description: data.error });
      }
    } catch (err: unknown) {
      toast({ variant: 'destructive', title: 'Error', description: (err instanceof Error ? err.message : String(err)) });
    } finally {
      setIsSavingTemplate(false);
    }
  };

  // Reset template to SGPC defaults
  const handleResetTemplate = async () => {
    if (!selectedTemplateId) return;
    try {
      const res = await fetch('/api/super-admin/workflow-smtp', {
        method: 'POST',
        headers: await getAuthHeaders(true),
        body: JSON.stringify({
          action: 'reset_template',
          payload: { templateId: selectedTemplateId },
        }),
      });
      const data = await res.json();
      if (data.success && data.template) {
        setTemplates((prev) => ({
          ...prev,
          [selectedTemplateId]: data.template,
        }));
        setEditSubject(data.template.subject);
        setEditBodyHtml(data.template.bodyHtml);
        toast({
          title: isPunjabi ? 'ਟੈਂਪਲੇਟ ਰੀਸੈੱਟ ਹੋ ਗਿਆ' : 'Template Reset',
          description: data.message,
        });
      }
    } catch (err: unknown) {
      toast({ variant: 'destructive', title: 'Error', description: (err instanceof Error ? err.message : String(err)) });
    }
  };

  // Send test template email
  const handleSendTestEmail = async () => {
    if (!selectedTemplateId || !testRecipient) return;
    setIsSendingTest(true);
    try {
      const res = await fetch('/api/super-admin/workflow-smtp', {
        method: 'POST',
        headers: await getAuthHeaders(true),
        body: JSON.stringify({
          action: 'test_template',
          payload: {
            templateId: selectedTemplateId,
            testEmail: testRecipient,
          },
        }),
      });
      const data = await res.json();
      if (data.success) {
        toast({
          title: isPunjabi ? 'ਟੈਸਟ ਈਮੇਲ ਸਫਲਤਾਪੂਰਵਕ ਭੇਜਿਆ ਗਿਆ 🚀' : 'Test Email Dispatched 🚀',
          description: data.message,
        });
        setTestDialogOpen(false);
        fetchSettings(); // Refresh logs
      } else {
        toast({ variant: 'destructive', title: 'Dispatch Failed', description: data.error });
      }
    } catch (err: unknown) {
      toast({ variant: 'destructive', title: 'Error', description: (err instanceof Error ? err.message : String(err)) });
    } finally {
      setIsSendingTest(false);
    }
  };

  // Open Edit & Resend Modal for a logged message
  const handleOpenEditMessageModal = (log: WorkflowEmailLog) => {
    setActiveLogToEdit(log);
    setResendRecipient(log.toEmail);
    setResendSubject(log.subject);
    setResendHtml(log.html);
    setResendViewMode('edit');
    setEditMessageModalOpen(true);
  };

  // Dispatch edited message
  const handleDispatchEditedMessage = async () => {
    if (!resendRecipient || !resendSubject || !resendHtml) {
      toast({ variant: 'destructive', title: 'Incomplete', description: 'Recipient, subject, and content are required.' });
      return;
    }
    setIsResending(true);
    try {
      const res = await fetch('/api/super-admin/workflow-smtp', {
        method: 'POST',
        headers: await getAuthHeaders(true),
        body: JSON.stringify({
          action: 'edit_and_dispatch',
          payload: {
            logId: activeLogToEdit?.id,
            toEmail: resendRecipient,
            subject: resendSubject,
            html: resendHtml,
            text: resendSubject,
            editedBy: 'Super Admin',
          },
        }),
      });
      const data = await res.json();
      if (data.success) {
        toast({
          title: isPunjabi ? 'ਸੋਧਿਆ ਸੁਨੇਹਾ ਸਫਲਤਾਪੂਰਵਕ ਭੇਜਿਆ ਗਿਆ 📬' : 'Edited Message Dispatched 📬',
          description: data.message,
        });
        setEditMessageModalOpen(false);
        fetchSettings(); // Refresh audit trail
      } else {
        toast({ variant: 'destructive', title: 'Dispatch Failed', description: data.error });
      }
    } catch (err: unknown) {
      toast({ variant: 'destructive', title: 'Error', description: (err instanceof Error ? err.message : String(err)) });
    } finally {
      setIsResending(false);
    }
  };

  // Insert variable into editor
  const insertVariable = (varKey: string) => {
    const token = `{{${varKey}}}`;
    setEditBodyHtml((prev) => prev + ' ' + token);
  };

  const filteredTemplates = useMemo(() => {
    return Object.values(templates).filter((t) => {
      const matchesCategory = selectedCategory === 'all' || t.category === selectedCategory;
      const matchesSearch =
        searchQuery.trim() === '' ||
        t.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        t.punjabi.toLowerCase().includes(searchQuery.toLowerCase()) ||
        t.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
        t.id.toLowerCase().includes(searchQuery.toLowerCase());
      return matchesCategory && matchesSearch;
    });
  }, [templates, selectedCategory, searchQuery]);

  const activeTemplate = selectedTemplateId ? templates[selectedTemplateId] : null;

  return (
    <div className="space-y-8">
      {/* 1. MASTER CONTROL & BRAND HEADER */}
      <div className="relative overflow-hidden rounded-3xl border bg-gradient-to-br from-slate-900 via-slate-950 to-amber-950/40 p-6 md:p-8 text-white shadow-xl">
        <div className="absolute right-0 top-0 -mr-16 -mt-16 h-64 w-64 rounded-full bg-amber-500/10 blur-3xl pointer-events-none" />
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-xs font-bold text-amber-300">
              <Mail className="h-3.5 w-3.5" />
              <span>{isPunjabi ? 'ਕੇਂਦਰੀ ਕਾਰਜ-ਪ੍ਰਣਾਲੀ ਈਮੇਲ ਸੁਨੇਹਾ ਕੰਟਰੋਲ' : 'Central Workflow Event Notification & SMTP Control'}</span>
            </div>
            <h2 className="text-2xl md:text-3xl font-black tracking-tight">
              {isPunjabi ? 'ਸੰਸਥਾਗਤ ਈਮੇਲ ਸੁਨੇਹੇ ਅਤੇ ਕਾਰਜ ਪ੍ਰਬੰਧਨ' : 'Institutional Email Automation & Message Governance'}
            </h2>
            <p className="max-w-2xl text-xs md:text-sm text-slate-300">
              {isPunjabi
                ? 'ਐਪ ਦੇ ਸਾਰੇ ਕਾਰਜਾਂ (ਛੁੱਟੀ, ਤਨਖਾਹ, ਖ਼ਰੀਦ, ਸਟੋਰ, ਬਜਟ, ਯੂਜ਼ਰ ਸੱਦਾ) ਦੇ ਆਟੋ-ਜਨਰੇਟ ਈਮੇਲ ਸੁਨੇਹਿਆਂ ਨੂੰ ਕੰਟਰੋਲ ਕਰੋ, ਟੈਂਪਲੇਟ ਸੋਧੋ ਅਤੇ ਪ੍ਰਾਪਤ ਸੁਨੇਹਿਆਂ ਨੂੰ ਐਡਿਟ ਕਰਕੇ ਦੁਬਾਰਾ ਭੇਜੋ।'
                : 'Direct Super Admin authority over event-generated email notifications across all ERP modules. Control triggers, customize institutional templates, and review or edit received/outgoing messages.'}
            </p>
          </div>

          {/* Master Global Switch */}
          <div className="flex flex-col sm:flex-row items-center gap-4 bg-white/5 backdrop-blur-md border border-white/10 p-4 rounded-2xl">
            <div className="text-left sm:text-right">
              <p className="text-xs font-bold text-slate-200">
                {isPunjabi ? 'ਗਲੋਬਲ SMTP ਸਵਿੱਚ' : 'Master App SMTP Switch'}
              </p>
              <p className="text-[11px] text-muted-foreground">
                {globalSmtpEnabled
                  ? isPunjabi ? 'ਸਾਰੇ ਕਾਰਜਾਂ ਲਈ ਚਾਲੂ 🟢' : 'Live & Active Across App'
                  : isPunjabi ? 'ਪੂਰੀ ਐਪ ਲਈ ਰੋਕਿਆ ਗਿਆ ⏸️' : 'Muted Across Entire App'}
              </p>
            </div>
            <Switch
              checked={globalSmtpEnabled}
              onCheckedChange={handleToggleGlobalSmtp}
              className="data-[state=checked]:bg-emerald-500"
            />
          </div>
        </div>

        {/* Quick Stats Grid */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-6 pt-6 border-t border-white/10 text-xs">
          <div className="bg-white/5 rounded-xl p-3 border border-white/5">
            <span className="text-slate-400 block">{isPunjabi ? 'ਕੁੱਲ ਕਾਰਜ-ਪ੍ਰਣਾਲੀਆਂ' : 'Total Workflows'}</span>
            <span className="text-lg font-black text-white">{Object.keys(templates).length}</span>
          </div>
          <div className="bg-white/5 rounded-xl p-3 border border-white/5">
            <span className="text-slate-400 block">{isPunjabi ? 'ਚਾਲੂ ਈਮੇਲ ਨੋਟੀਫਿਕੇਸ਼ਨਾਂ' : 'Active Triggers'}</span>
            <span className="text-lg font-black text-emerald-400">
              {Object.values(templates).filter((t) => t.enabled).length}
            </span>
          </div>
          <div className="bg-white/5 rounded-xl p-3 border border-white/5">
            <span className="text-slate-400 block">{isPunjabi ? 'ਬੰਦ / ਰੋਕੀਆਂ ਗਈਆਂ' : 'Paused / Muted'}</span>
            <span className="text-lg font-black text-amber-400">
              {Object.values(templates).filter((t) => !t.enabled).length}
            </span>
          </div>
          <div className="bg-white/5 rounded-xl p-3 border border-white/5">
            <span className="text-slate-400 block">{isPunjabi ? 'ਹਾਲੀਆ ਸੁਨੇਹੇ' : 'Audit Logs Recorded'}</span>
            <span className="text-lg font-black text-blue-400">{logs.length}</span>
          </div>
        </div>
      </div>

      {/* MAIN TABS: WORKFLOW TEMPLATES vs RECEIVED / GENERATED MESSAGES */}
      <Tabs defaultValue="templates" className="space-y-6">
        <TabsList className="bg-muted p-1 rounded-2xl h-12">
          <TabsTrigger value="templates" className="rounded-xl font-bold text-xs gap-2 data-[state=active]:bg-card shadow-sm">
            <Layers className="h-4 w-4 text-primary" />
            {isPunjabi ? 'ਕਾਰਜ-ਪ੍ਰਣਾਲੀ ਈਮੇਲ ਟੈਂਪਲੇਟਸ' : 'Workflow Event Templates'}
          </TabsTrigger>
          <TabsTrigger value="messages_audit" className="rounded-xl font-bold text-xs gap-2 data-[state=active]:bg-card shadow-sm">
            <History className="h-4 w-4 text-primary" />
            {isPunjabi ? 'ਪ੍ਰਾਪਤ ਅਤੇ ਜਾਰੀ ਕੀਤੇ ਸੁਨੇਹੇ (Audit & Edit)' : 'Received & Outbound Messages'}
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: WORKFLOW TEMPLATES CONSOLE */}
        <TabsContent value="templates" className="space-y-6 mt-0">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left Column: Template Navigator */}
            <div className="lg:col-span-5 space-y-4">
              <div className="rounded-2xl border bg-card p-4 space-y-3 shadow-sm">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-sm">
                    {isPunjabi ? 'ਕਾਰਜ-ਪ੍ਰਣਾਲੀ ਸੂਚੀ' : 'Select Workflow Event'}
                  </h3>
                  <Badge variant="outline" className="text-[10px]">
                    {filteredTemplates.length} {isPunjabi ? 'ਉਪਲਬਧ' : 'Available'}
                  </Badge>
                </div>

                {/* Search Bar */}
                <div className="relative">
                  <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder={isPunjabi ? 'ਨਾਮ ਜਾਂ ਕੋਡ ਦੁਆਰਾ ਖੋਜੋ...' : 'Search workflow event or code...'}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-9 h-9 text-xs rounded-xl"
                  />
                </div>

                {/* Category Pills */}
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {[
                    { id: 'all', label: isPunjabi ? 'ਸਾਰੇ' : 'All' },
                    { id: 'hr', label: isPunjabi ? 'ਮਨੁੱਖੀ ਵਸੀਲੇ' : 'HR & Staff' },
                    { id: 'finance', label: isPunjabi ? 'ਵਿੱਤ' : 'Finance' },
                    { id: 'procurement', label: isPunjabi ? 'ਖ਼ਰੀਦ / ਸਟੋਰ' : 'Store' },
                    { id: 'security', label: isPunjabi ? 'ਸੁਰੱਖਿਆ' : 'Security' },
                  ].map((cat) => (
                    <button
                      key={cat.id}
                      onClick={() => setSelectedCategory(cat.id)}
                      className={`text-[11px] font-bold px-2.5 py-1 rounded-lg transition-all ${
                        selectedCategory === cat.id
                          ? 'bg-primary text-primary-foreground shadow-sm'
                          : 'bg-muted hover:bg-muted/80 text-muted-foreground'
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Template List Items */}
              <div className="space-y-2.5 max-h-[640px] overflow-y-auto pr-1">
                {filteredTemplates.map((t) => {
                  const isSelected = selectedTemplateId === t.id;
                  return (
                    <div
                      key={t.id}
                      onClick={() => handleSelectTemplate(t)}
                      className={`cursor-pointer rounded-2xl border p-4 transition-all ${
                        isSelected
                          ? 'border-primary bg-primary/5 shadow-md ring-1 ring-primary/30'
                          : 'bg-card hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-xs text-foreground">
                              {isPunjabi ? t.punjabi : t.name}
                            </span>
                            <Badge
                              variant="secondary"
                              className={`text-[9px] uppercase px-1.5 py-0 font-bold ${
                                t.category === 'hr'
                                  ? 'bg-emerald-500/10 text-emerald-600'
                                  : t.category === 'finance'
                                  ? 'bg-indigo-500/10 text-indigo-600'
                                  : t.category === 'procurement'
                                  ? 'bg-amber-500/10 text-amber-600'
                                  : 'bg-rose-500/10 text-rose-600'
                              }`}
                            >
                              {t.category}
                            </Badge>
                          </div>
                          <p className="text-[11px] text-muted-foreground line-clamp-2">
                            {isPunjabi ? t.punjabiDesc : t.description}
                          </p>
                        </div>

                        {/* Inline Trigger Switch */}
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="flex flex-col items-end gap-1"
                        >
                          <Switch
                            checked={t.enabled}
                            onCheckedChange={(val) => handleToggleTemplate(t.id, val)}
                            className="data-[state=checked]:bg-emerald-600 scale-75"
                          />
                          <span className={`text-[9px] font-bold ${t.enabled ? 'text-emerald-600' : 'text-slate-400'}`}>
                            {t.enabled ? (isPunjabi ? 'ਚਾਲੂ' : 'ON') : (isPunjabi ? 'ਬੰਦ' : 'OFF')}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}

                {filteredTemplates.length === 0 && (
                  <div className="rounded-2xl border border-dashed p-8 text-center text-muted-foreground text-xs">
                    {isPunjabi ? 'ਕੋਈ ਕਾਰਜ-ਪ੍ਰਣਾਲੀ ਨਹੀਂ ਮਿਲੀ' : 'No workflow templates match search.'}
                  </div>
                )}
              </div>
            </div>

            {/* Right Column: Template Editor & Live Preview */}
            <div className="lg:col-span-7">
              {activeTemplate ? (
                <div className="rounded-3xl border bg-card p-6 shadow-sm space-y-6">
                  {/* Template Meta Header */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b gap-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-lg font-black">
                          {isPunjabi ? activeTemplate.punjabi : activeTemplate.name}
                        </h3>
                        <Badge variant={activeTemplate.enabled ? 'default' : 'secondary'} className="text-[10px]">
                          {activeTemplate.enabled ? 'ACTIVE TRIGGER' : 'MUTED'}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        <code>{activeTemplate.id}</code> • {activeTemplate.description}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={handleResetTemplate}
                        className="rounded-xl text-xs h-9 gap-1 text-muted-foreground hover:text-foreground"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        {isPunjabi ? 'ਰੀਸੈੱਟ' : 'Reset'}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setTestRecipient('');
                          setTestDialogOpen(true);
                        }}
                        className="rounded-xl text-xs h-9 gap-1 border-primary/30 text-primary hover:bg-primary/5"
                      >
                        <Send className="h-3.5 w-3.5" />
                        {isPunjabi ? 'ਟੈਸਟ ਈਮੇਲ' : 'Test Email'}
                      </Button>
                    </div>
                  </div>

                  {/* Dynamic Variables Selector */}
                  <div className="space-y-2 bg-muted/40 p-3.5 rounded-2xl border">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
                        <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                        {isPunjabi ? 'ਉਪਲਬਧ ਗਤੀਸ਼ੀਲ ਵੇਰੀਏਬਲ (Click to insert):' : 'Available Placeholders (Click to insert):'}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {activeTemplate.variables?.map((v) => (
                        <button
                          key={v.key}
                          type="button"
                          onClick={() => insertVariable(v.key)}
                          title={`${v.label} (e.g. ${v.example})`}
                          className="inline-flex items-center gap-1 text-[11px] font-mono font-medium px-2 py-1 rounded-md bg-card border hover:border-primary/50 hover:bg-primary/5 transition-all text-slate-800 dark:text-slate-200"
                        >
                          <span className="text-primary font-bold">{`{{${v.key}}}`}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Subject Line Editor */}
                  <div className="space-y-2">
                    <Label className="text-xs font-black uppercase tracking-wider text-muted-foreground">
                      {isPunjabi ? 'ਈਮੇਲ ਵਿਸ਼ਾ (Subject Line)' : 'Notification Subject Line'}
                    </Label>
                    <Input
                      value={editSubject}
                      onChange={(e) => setEditSubject(e.target.value)}
                      placeholder="e.g. SGPC Ledger Notice: {{employeeName}}"
                      className="font-medium text-sm rounded-xl h-11"
                    />
                  </div>

                  {/* Body Content Editor & Preview Tabs */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <Label className="text-xs font-black uppercase tracking-wider text-muted-foreground">
                        {isPunjabi ? 'ਸੁਨੇਹਾ ਸਮੱਗਰੀ (Institutional Message HTML)' : 'Institutional Message Content (HTML)'}
                      </Label>

                      <div className="flex items-center gap-1 bg-muted p-0.5 rounded-lg text-xs font-bold">
                        <button
                          type="button"
                          onClick={() => setPreviewTab('editor')}
                          className={`px-3 py-1 rounded-md transition-all ${
                            previewTab === 'editor'
                              ? 'bg-card text-foreground shadow-sm'
                              : 'text-muted-foreground hover:text-foreground'
                          }`}
                        >
                          <Edit3 className="h-3 w-3 inline mr-1" />
                          {isPunjabi ? 'ਸੋਧੋ' : 'Code / Text'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setPreviewTab('preview')}
                          className={`px-3 py-1 rounded-md transition-all ${
                            previewTab === 'preview'
                              ? 'bg-card text-foreground shadow-sm'
                              : 'text-muted-foreground hover:text-foreground'
                          }`}
                        >
                          <Eye className="h-3 w-3 inline mr-1" />
                          {isPunjabi ? 'ਪ੍ਰੀਵਿਊ' : 'Visual Preview'}
                        </button>
                      </div>
                    </div>

                    {previewTab === 'editor' ? (
                      <textarea
                        value={editBodyHtml}
                        onChange={(e) => setEditBodyHtml(e.target.value)}
                        rows={14}
                        className="w-full font-mono text-xs p-4 rounded-2xl border bg-slate-950 text-slate-100 focus:outline-none focus:ring-2 focus:ring-primary leading-relaxed shadow-inner"
                      />
                    ) : (
                      <div className="rounded-2xl border p-4 bg-slate-100 dark:bg-slate-900/60 overflow-hidden shadow-inner max-h-[500px] overflow-y-auto">
                        <div
                          className="bg-white rounded-xl shadow p-2"
                          dangerouslySetInnerHTML={{ __html: sanitizeHtmlForDisplay(editBodyHtml) }}
                        />
                      </div>
                    )}
                  </div>

                  {/* Save Button */}
                  <div className="pt-2 flex items-center justify-end gap-3">
                    <Button
                      onClick={handleSaveTemplate}
                      disabled={isSavingTemplate}
                      className="rounded-xl px-6 h-11 font-bold gap-2 bg-primary text-primary-foreground shadow-md hover:shadow-lg"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      {isSavingTemplate
                        ? isPunjabi ? 'ਸੁਰੱਖਿਅਤ ਕੀਤਾ ਜਾ ਰਿਹਾ ਹੈ...' : 'Saving Template...'
                        : isPunjabi ? 'ਟੈਂਪਲੇਟ ਸੁਰੱਖਿਅਤ ਅਤੇ ਲਾਗੂ ਕਰੋ' : 'Save & Deploy Template'}
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="rounded-3xl border border-dashed p-16 text-center text-muted-foreground">
                  {isPunjabi ? 'ਸੱਜੇ ਪਾਸੇ ਕਾਰਜ-ਪ੍ਰਣਾਲੀ ਚੁਣੋ' : 'Select a workflow from the left column to customize.'}
                </div>
              )}
            </div>
          </div>
        </TabsContent>

        {/* TAB 2: RECEIVED & GENERATED MESSAGES AUDIT (WITH EDIT & RESEND) */}
        <TabsContent value="messages_audit" className="space-y-6 mt-0">
          <div className="rounded-3xl border bg-card p-6 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b gap-4">
              <div>
                <h3 className="text-lg font-black">
                  {isPunjabi ? 'ਪ੍ਰਾਪਤ ਅਤੇ ਜਾਰੀ ਕੀਤੇ ਸੁਨੇਹਿਆਂ ਦਾ ਆਡਿਟ ਲੌਗ' : 'Workflow Generated & Received Messages Audit'}
                </h3>
                <p className="text-xs text-muted-foreground">
                  {isPunjabi
                    ? 'ਸਿਸਟਮ ਦੁਆਰਾ ਤਿਆਰ ਕੀਤੇ ਗਏ ਕਿਸੇ ਵੀ ਸੁਨੇਹੇ ਨੂੰ ਦੇਖੋ, ਵਿਸ਼ਾ ਜਾਂ ਸਮੱਗਰੀ ਸੋਧੋ ਅਤੇ ਤੁਰੰਤ ਦੁਬਾਰਾ ਭੇਜੋ।'
                    : 'Inspect live automated workflow dispatches. Click "Edit & Resend" on any message to modify the recipient, subject, or message body and dispatch via root SMTP.'}
                </p>
              </div>

              <Button
                variant="outline"
                size="sm"
                onClick={fetchSettings}
                className="rounded-xl text-xs h-9 gap-1.5"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                {isPunjabi ? 'ਤਾਜ਼ਾ ਕਰੋ' : 'Refresh Logs'}
              </Button>
            </div>

            {/* Logs Table */}
            <div className="rounded-2xl border overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-muted/50 border-b text-muted-foreground font-bold uppercase tracking-wider text-[10px]">
                    <tr>
                      <th className="py-3 px-4 text-left">{isPunjabi ? 'ਸਮਾਂ' : 'Timestamp'}</th>
                      <th className="py-3 px-4 text-left">{isPunjabi ? 'ਕਾਰਜ-ਪ੍ਰਣਾਲੀ' : 'Workflow Event'}</th>
                      <th className="py-3 px-4 text-left">{isPunjabi ? 'ਪ੍ਰਾਪਤਕਰਤਾ' : 'Recipient'}</th>
                      <th className="py-3 px-4 text-left">{isPunjabi ? 'ਵਿਸ਼ਾ' : 'Subject'}</th>
                      <th className="py-3 px-4 text-center">{isPunjabi ? 'ਸਥਿਤੀ' : 'Status'}</th>
                      <th className="py-3 px-4 text-right">{isPunjabi ? 'ਕਾਰਵਾਈ' : 'Action'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {logs.map((log) => (
                      <tr key={log.id} className="hover:bg-muted/30 transition-colors">
                        <td className="py-3 px-4 whitespace-nowrap text-muted-foreground font-mono text-[11px]">
                          {new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}{' '}
                          <span className="text-[9px] block text-slate-400">
                            {new Date(log.timestamp).toLocaleDateString()}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <span className="font-bold text-slate-800 dark:text-slate-200 block">
                            {templates[log.workflowId]?.name || log.workflowId}
                          </span>
                          <span className="text-[10px] text-muted-foreground font-mono">{log.action}</span>
                        </td>
                        <td className="py-3 px-4">
                          <span className="font-bold text-foreground block">{log.recipientName || 'Staff Member'}</span>
                          <span className="text-muted-foreground font-mono text-[10px]">{log.toEmail}</span>
                        </td>
                        <td className="py-3 px-4 max-w-[260px] truncate text-slate-700 dark:text-slate-300">
                          {log.subject}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <Badge
                            variant={
                              log.status === 'SENT'
                                ? 'default'
                                : log.status === 'EDITED_RESENT'
                                ? 'outline'
                                : log.status === 'MUTED'
                                ? 'secondary'
                                : 'destructive'
                            }
                            className={`text-[9px] uppercase px-2 py-0.5 font-bold ${
                              log.status === 'SENT'
                                ? 'bg-emerald-600 text-white'
                                : log.status === 'EDITED_RESENT'
                                ? 'border-primary text-primary font-black'
                                : ''
                            }`}
                          >
                            {log.status}
                          </Badge>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => handleOpenEditMessageModal(log)}
                            className="rounded-xl text-[11px] font-bold h-8 px-3 gap-1 hover:bg-primary hover:text-primary-foreground transition-all"
                          >
                            <Edit3 className="h-3 w-3" />
                            {isPunjabi ? 'ਸੋਧੋ ਅਤੇ ਭੇਜੋ' : 'Edit & Resend'}
                          </Button>
                        </td>
                      </tr>
                    ))}

                    {logs.length === 0 && (
                      <tr>
                        <td colSpan={6} className="py-12 text-center text-muted-foreground text-xs">
                          {isPunjabi ? 'ਕੋਈ ਸੁਨੇਹਾ ਲੌਗ ਦਰਜ ਨਹੀਂ ਹੈ।' : 'No workflow event messages recorded yet.'}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </TabsContent>
      </Tabs>

      {/* MODAL 1: TEST EMAIL DISPATCH */}
      <Dialog open={testDialogOpen} onOpenChange={setTestDialogOpen}>
        <DialogContent className="sm:max-w-md rounded-3xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Send className="h-5 w-5 text-primary" />
              {isPunjabi ? 'ਟੈਸਟ ਈਮੇਲ ਸੁਨੇਹਾ ਭੇਜੋ' : 'Dispatch Workflow Test Email'}
            </DialogTitle>
            <DialogDescription className="text-xs">
              {isPunjabi
                ? 'ਚੁਣੀ ਗਈ ਕਾਰਜ-ਪ੍ਰਣਾਲੀ ਦਾ ਨਮੂਨਾ ਸੁਨੇਹਾ ਭਰ ਕੇ ਦਿੱਤੇ ਪਤੇ ਤੇ ਭੇਜੋ।'
                : 'Interpolates mock SGPC Ledger sample data into the template and sends it through the live SMTP gateway.'}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-3">
            <div className="space-y-2">
              <Label className="text-xs font-bold">
                {isPunjabi ? 'ਪ੍ਰਾਪਤਕਰਤਾ ਈਮੇਲ ਪਤਾ' : 'Recipient Email Address'}
              </Label>
              <Input
                type="email"
                placeholder="e.g. administrator@sgpc.net"
                value={testRecipient}
                onChange={(e) => setTestRecipient(e.target.value)}
                className="h-11 rounded-xl"
              />
            </div>
            <div className="bg-muted/50 p-3 rounded-xl border text-[11px] space-y-1 text-muted-foreground">
              <p>
                <strong>Template:</strong> {activeTemplate?.name}
              </p>
              <p>
                <strong>Subject:</strong> {activeTemplate?.subject}
              </p>
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setTestDialogOpen(false)} className="rounded-xl text-xs">
              {isPunjabi ? 'ਰੱਦ ਕਰੋ' : 'Cancel'}
            </Button>
            <Button
              onClick={handleSendTestEmail}
              disabled={isSendingTest || !testRecipient}
              className="rounded-xl text-xs font-bold gap-2 bg-primary text-white"
            >
              <Send className="h-3.5 w-3.5" />
              {isSendingTest ? 'ਭੇਜਿਆ ਜਾ ਰਿਹਾ ਹੈ...' : isPunjabi ? 'ਹੁਣੇ ਭੇਜੋ' : 'Send Test Now'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* MODAL 2: EDIT RECEIVED / GENERATED MESSAGE & RESEND */}
      <Dialog open={editMessageModalOpen} onOpenChange={setEditMessageModalOpen}>
        <DialogContent className="sm:max-w-3xl rounded-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Edit3 className="h-5 w-5 text-primary" />
              {isPunjabi ? 'ਜਾਰੀ / ਪ੍ਰਾਪਤ ਸੁਨੇਹਾ ਸੋਧੋ ਅਤੇ ਦੁਬਾਰਾ ਭੇਜੋ' : 'Edit & Resend Workflow Message'}
            </DialogTitle>
            <DialogDescription className="text-xs">
              {isPunjabi
                ? 'ਤੁਸੀਂ ਪ੍ਰਾਪਤਕਰਤਾ, ਵਿਸ਼ਾ ਜਾਂ ਸੁਨੇਹੇ ਦੀ ਸਮੱਗਰੀ ਨੂੰ ਬਦਲ ਕੇ ਤੁਰੰਤ ਕੇਂਦਰੀ SMTP ਰਾਹੀਂ ਦੁਬਾਰਾ ਭੇਜ ਸਕਦੇ ਹੋ।'
                : 'Modify the recipient address, subject line, or institutional message HTML before re-dispatching via root SMTP.'}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            {/* Original Event Telemetry */}
            <div className="flex flex-wrap items-center gap-3 text-xs bg-muted/50 p-3 rounded-2xl border">
              <div>
                <span className="text-muted-foreground text-[10px] block">ORIGINAL EVENT</span>
                <span className="font-bold text-foreground">{activeLogToEdit?.workflowId}</span>
              </div>
              <div className="border-l pl-3">
                <span className="text-muted-foreground text-[10px] block">TRIGGER TIME</span>
                <span className="font-mono text-foreground">
                  {activeLogToEdit?.timestamp ? new Date(activeLogToEdit.timestamp).toLocaleString() : 'N/A'}
                </span>
              </div>
              <div className="border-l pl-3">
                <span className="text-muted-foreground text-[10px] block">PAST STATUS</span>
                <Badge variant="outline" className="text-[10px] mt-0.5">
                  {activeLogToEdit?.status}
                </Badge>
              </div>
            </div>

            {/* Editable Recipient */}
            <div className="space-y-1.5">
              <Label className="text-xs font-black uppercase text-muted-foreground">
                {isPunjabi ? 'ਪ੍ਰਾਪਤਕਰਤਾ ਈਮੇਲ (Recipient Email)' : 'Recipient Email Address'}
              </Label>
              <Input
                type="email"
                value={resendRecipient}
                onChange={(e) => setResendRecipient(e.target.value)}
                className="h-10 rounded-xl font-mono text-xs"
              />
            </div>

            {/* Editable Subject */}
            <div className="space-y-1.5">
              <Label className="text-xs font-black uppercase text-muted-foreground">
                {isPunjabi ? 'ਈਮੇਲ ਵਿਸ਼ਾ (Subject Line)' : 'Subject Line'}
              </Label>
              <Input
                value={resendSubject}
                onChange={(e) => setResendSubject(e.target.value)}
                className="h-10 rounded-xl font-medium text-xs"
              />
            </div>

            {/* Editable HTML Content with Preview Toggle */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-black uppercase text-muted-foreground">
                  {isPunjabi ? 'ਸੁਨੇਹਾ ਸਮੱਗਰੀ (Message HTML)' : 'Message Content (HTML)'}
                </Label>
                <div className="flex items-center gap-1 bg-muted p-0.5 rounded-lg text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => setResendViewMode('edit')}
                    className={`px-3 py-1 rounded-md transition-all ${
                      resendViewMode === 'edit'
                        ? 'bg-card text-foreground shadow-sm'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    <Edit3 className="h-3 w-3 inline mr-1" />
                    {isPunjabi ? 'ਸੋਧੋ' : 'Code'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setResendViewMode('preview')}
                    className={`px-3 py-1 rounded-md transition-all ${
                      resendViewMode === 'preview'
                        ? 'bg-card text-foreground shadow-sm'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    <Eye className="h-3 w-3 inline mr-1" />
                    {isPunjabi ? 'ਪ੍ਰੀਵਿਊ' : 'Preview'}
                  </button>
                </div>
              </div>

              {resendViewMode === 'edit' ? (
                <textarea
                  value={resendHtml}
                  onChange={(e) => setResendHtml(e.target.value)}
                  rows={10}
                  className="w-full font-mono text-xs p-3.5 rounded-2xl border bg-slate-950 text-slate-100 focus:outline-none focus:ring-2 focus:ring-primary shadow-inner"
                />
              ) : (
                <div className="rounded-2xl border p-4 bg-slate-100 dark:bg-slate-900/60 overflow-hidden shadow-inner max-h-[350px] overflow-y-auto">
                  <div
                    className="bg-white rounded-xl shadow p-2"
                    dangerouslySetInnerHTML={{ __html: sanitizeHtmlForDisplay(resendHtml) }}
                  />
                </div>
              )}
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setEditMessageModalOpen(false)} className="rounded-xl text-xs">
              {isPunjabi ? 'ਰੱਦ ਕਰੋ' : 'Cancel'}
            </Button>
            <Button
              onClick={handleDispatchEditedMessage}
              disabled={isResending}
              className="rounded-xl text-xs font-bold gap-2 bg-primary text-white"
            >
              <Send className="h-3.5 w-3.5" />
              {isResending
                ? isPunjabi ? 'ਭੇਜਿਆ ਜਾ ਰਿਹਾ ਹੈ...' : 'Sending...'
                : isPunjabi ? 'ਸੋਧਿਆ ਸੁਨੇਹਾ ਭੇਜੋ' : 'Dispatch Edited Message'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
