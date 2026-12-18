'use client';

import * as React from 'react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Layout, Sparkles, Check, Trash2, Edit2, Copy, Eye, QrCode, Sliders } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/firebase/provider';

export interface AcademicTemplate {
  id: string;
  name: string;
  type: 'timetable' | 'diary' | 'id_card' | 'bus_pass' | 'certificate';
  branchId?: string;
  layout: 'Vertical' | 'Horizontal' | 'A4_Portrait' | 'A4_Landscape' | 'CR80_Card';
  primaryTitle: string;
  subtitle?: string;
  bodyContent?: string;
  showQrCode: boolean;
  showBarcode?: boolean;
  showOfficialSeal?: boolean;
  signatory1Title?: string;
  signatory2Title?: string;
  isDefault: boolean;
  updatedAt?: string;
}

interface TemplateLayoutStudioProps {
  open?: boolean;
  isOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  onClose?: () => void;
  type?: 'timetable' | 'diary' | 'id_card' | 'bus_pass' | 'certificate';
  templateType?: 'timetable' | 'diary' | 'id_card' | 'bus_pass' | 'certificate';
  branchId?: string;
  onSelectTemplate?: (template: AcademicTemplate) => void;
}

export function TemplateLayoutStudio(props: TemplateLayoutStudioProps) {
  const open = props.open ?? props.isOpen ?? false;
  const onOpenChange = (isOpen: boolean) => {
    if (props.onOpenChange) props.onOpenChange(isOpen);
    if (!isOpen && props.onClose) props.onClose();
  };
  const effectiveType = props.type || props.templateType || 'id_card';
  const branchId = props.branchId;
  const onSelectTemplate = props.onSelectTemplate;
  const { toast } = useToast();
  const auth = useAuth();

  const [templates, setTemplates] = React.useState<AcademicTemplate[]>([]);
  const [isLoading, setIsLoading] = React.useState(false);
  const [isEditorOpen, setIsEditorOpen] = React.useState(false);
  const [selectedTemplate, setSelectedTemplate] = React.useState<AcademicTemplate | null>(null);

  // Editor form state
  const [formName, setFormName] = React.useState('');
  const [formLayout, setFormLayout] = React.useState<any>('CR80_Card');
  const [formTitle, setFormTitle] = React.useState('');
  const [formSubtitle, setFormSubtitle] = React.useState('');
  const [formBody, setFormBody] = React.useState('');
  const [formShowQr, setFormShowQr] = React.useState(true);
  const [formShowSeal, setFormShowSeal] = React.useState(true);
  const [formSignatory1, setFormSignatory1] = React.useState('Principal');
  const [formSignatory2, setFormSignatory2] = React.useState('Director / Secretary');
  const [formIsDefault, setFormIsDefault] = React.useState(false);

  const getAuthToken = React.useCallback(async () => {
    try {
      if (auth?.currentUser) return await auth.currentUser.getIdToken();
    } catch {}
    return '';
  }, [auth]);

  const loadTemplates = React.useCallback(async () => {
    setIsLoading(true);
    try {
      const token = await getAuthToken();
      const res = await fetch(`/api/academics/templates?branchId=${branchId || ''}&type=${effectiveType}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setTemplates(data.templates || []);
      }
    } catch (e: unknown) {
      console.warn('Could not load templates:', e);
    } finally {
      setIsLoading(false);
    }
  }, [branchId, effectiveType, getAuthToken]);

  React.useEffect(() => {
    if (open) loadTemplates();
  }, [open, loadTemplates]);

  const openNewEditor = () => {
    setSelectedTemplate(null);
    setFormName(`New ${effectiveType.toUpperCase()} Template`);
    setFormLayout(effectiveType === 'id_card' || effectiveType === 'bus_pass' ? 'CR80_Card' : 'A4_Portrait');
    setFormTitle('OFFICIAL INSTITUTIONAL TEMPLATE');
    setFormSubtitle('Sri Guru Ram Das Educational Trust');
    setFormBody('This certifies that {{name}} has been officially issued this document.');
    setFormShowQr(true);
    setFormShowSeal(true);
    setFormSignatory1('Head of Institution');
    setFormSignatory2('Authorized Registrar');
    setFormIsDefault(templates.length === 0);
    setIsEditorOpen(true);
  };

  const openEdit = (tpl: AcademicTemplate) => {
    setSelectedTemplate(tpl);
    setFormName(tpl.name);
    setFormLayout(tpl.layout);
    setFormTitle(tpl.primaryTitle);
    setFormSubtitle(tpl.subtitle || '');
    setFormBody(tpl.bodyContent || '');
    setFormShowQr(tpl.showQrCode);
    setFormShowSeal(Boolean(tpl.showOfficialSeal));
    setFormSignatory1(tpl.signatory1Title || 'Head of Institution');
    setFormSignatory2(tpl.signatory2Title || '');
    setFormIsDefault(tpl.isDefault);
    setIsEditorOpen(true);
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const token = await getAuthToken();
      const res = await fetch('/api/academics/templates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          action: 'save',
          templateId: selectedTemplate?.id,
          templateData: {
            name: formName.trim(),
            type: effectiveType,
            branchId: branchId || 'GLOBAL',
            layout: formLayout,
            primaryTitle: formTitle.trim(),
            subtitle: formSubtitle.trim(),
            bodyContent: formBody.trim(),
            showQrCode: formShowQr,
            showOfficialSeal: formShowSeal,
            signatory1Title: formSignatory1.trim(),
            signatory2Title: formSignatory2.trim(),
            isDefault: formIsDefault,
          },
        }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        toast({ title: 'Template Saved', description: data.message });
        setIsEditorOpen(false);
        loadTemplates();
      } else {
        toast({ variant: 'destructive', title: 'Error', description: data.error });
      }
    } catch (err: unknown) {
      toast({ variant: 'destructive', title: 'Network Error', description: (err instanceof Error ? err.message : String(err)) });
    }
  };

  const handleDeleteTemplate = async (tplId: string) => {
    if (!confirm('Are you sure you want to delete this template?')) return;
    try {
      const token = await getAuthToken();
      const res = await fetch('/api/academics/templates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ action: 'delete', templateId: tplId }),
      });
      if (res.ok) {
        toast({ title: 'Template Deleted' });
        loadTemplates();
      }
    } catch (err: unknown) {
      toast({ variant: 'destructive', title: 'Network Error', description: (err instanceof Error ? err.message : String(err)) });
    }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-[680px] rounded-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-purple-500/10 text-purple-600">
                  <Layout className="h-5 w-5" />
                </div>
                <div>
                  <DialogTitle className="text-base font-black">Template & Layout Studio</DialogTitle>
                  <DialogDescription className="text-xs">
                    Visual template designer and custom layouts for {(effectiveType || '').replace('_', ' ').toUpperCase()}.
                  </DialogDescription>
                </div>
              </div>
              <Button size="sm" onClick={openNewEditor} className="h-8 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs gap-1">
                <Sparkles className="h-3.5 w-3.5" />
                New Template
              </Button>
            </div>
          </DialogHeader>

          <div className="space-y-3 py-3">
            {isLoading ? (
              <p className="text-xs text-center py-6 text-muted-foreground">Loading templates from cloud registry...</p>
            ) : templates.length === 0 ? (
              <div className="text-center py-8 border border-dashed rounded-2xl p-6">
                <Layout className="h-8 w-8 text-slate-400 mx-auto mb-2" />
                <p className="text-xs font-bold text-slate-700 dark:text-slate-300">No Custom Templates Saved</p>
                <p className="text-[11px] text-muted-foreground mt-1 mb-3">Create an institutional layout with dynamic fields, QR codes, and seals.</p>
                <Button size="sm" onClick={openNewEditor} className="rounded-xl text-xs font-bold">
                  Design First Template
                </Button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {templates.map(tpl => (
                  <div
                    key={tpl.id}
                    className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-2.5 relative"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-xs text-slate-900 dark:text-slate-100 truncate">{tpl.name}</span>
                        {tpl.isDefault && (
                          <Badge className="bg-emerald-600 text-[9px] uppercase px-1.5 py-0">Default</Badge>
                        )}
                      </div>
                      <div className="flex items-center gap-1">
                        <Button size="icon" variant="ghost" onClick={() => openEdit(tpl)} className="h-7 w-7 rounded-lg">
                          <Edit2 className="h-3 w-3" />
                        </Button>
                        <Button size="icon" variant="ghost" onClick={() => handleDeleteTemplate(tpl.id)} className="h-7 w-7 rounded-lg text-rose-500">
                          <Trash2 className="h-3 w-3" />
                        </Button>
                      </div>
                    </div>

                    <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-100 text-[10px] space-y-1">
                      <p className="font-bold text-slate-800 dark:text-slate-200 truncate">{tpl.primaryTitle}</p>
                      <p className="text-muted-foreground truncate">{tpl.subtitle || 'Standard Institutional Subtitle'}</p>
                      <div className="flex items-center gap-2 pt-1 text-slate-400">
                        <span>Format: {tpl.layout}</span>
                        {tpl.showQrCode && <span>• QR Enabled</span>}
                        {tpl.showOfficialSeal && <span>• Official Seal</span>}
                      </div>
                    </div>

                    {onSelectTemplate && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          onSelectTemplate(tpl);
                          onOpenChange(false);
                        }}
                        className="w-full h-7 rounded-xl text-[10px] font-bold"
                      >
                        Use This Template
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <DialogFooter>
            <Button size="sm" variant="outline" onClick={() => onOpenChange(false)} className="rounded-xl text-xs font-bold">
              Close Studio
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Editor Modal */}
      <Dialog open={isEditorOpen} onOpenChange={setIsEditorOpen}>
        <DialogContent className="sm:max-w-[560px] rounded-3xl max-h-[90vh] overflow-y-auto">
          <form onSubmit={handleSaveTemplate}>
            <DialogHeader>
              <DialogTitle className="text-base font-black">
                {selectedTemplate ? 'Edit Template' : 'Design Custom Template'}
              </DialogTitle>
              <DialogDescription className="text-xs">
                Configure layout dimensions, titles, signatures, and dynamic tags (e.g. &#123;&#123;name&#125;&#125;).
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-3 py-3 text-xs">
              <div className="space-y-1">
                <Label className="text-[10px] font-black uppercase text-slate-500">Template Name *</Label>
                <Input required value={formName} onChange={e => setFormName(e.target.value)} className="h-9 text-xs" />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-[10px] font-black uppercase text-slate-500">Page / Card Layout</Label>
                  <Select value={formLayout} onValueChange={setFormLayout}>
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="CR80_Card">CR80 Plastic Card (85.6 × 54 mm)</SelectItem>
                      <SelectItem value="A4_Portrait">A4 Sheet - Portrait</SelectItem>
                      <SelectItem value="A4_Landscape">A4 Sheet - Landscape</SelectItem>
                      <SelectItem value="Vertical">Vertical Pass</SelectItem>
                      <SelectItem value="Horizontal">Horizontal Pass</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <Label className="text-[10px] font-black uppercase text-slate-500">Primary Header Title</Label>
                  <Input value={formTitle} onChange={e => setFormTitle(e.target.value)} className="h-9 text-xs" />
                </div>
              </div>

              <div className="space-y-1">
                <Label className="text-[10px] font-black uppercase text-slate-500">Subtitle / Institution Name</Label>
                <Input value={formSubtitle} onChange={e => setFormSubtitle(e.target.value)} className="h-9 text-xs" />
              </div>

              <div className="space-y-1">
                <Label className="text-[10px] font-black uppercase text-slate-500">Body Content / Certificate Text</Label>
                <Textarea
                  rows={3}
                  value={formBody}
                  onChange={e => setFormBody(e.target.value)}
                  placeholder="Use tags like {{name}}, {{admissionNo}}, {{class}}, {{date}}"
                  className="text-xs font-mono"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-[10px] font-black uppercase text-slate-500">Signatory 1 Title</Label>
                  <Input value={formSignatory1} onChange={e => setFormSignatory1(e.target.value)} className="h-9 text-xs" />
                </div>
                <div className="space-y-1">
                  <Label className="text-[10px] font-black uppercase text-slate-500">Signatory 2 Title</Label>
                  <Input value={formSignatory2} onChange={e => setFormSignatory2(e.target.value)} className="h-9 text-xs" />
                </div>
              </div>

              <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border">
                <div className="space-y-0.5">
                  <p className="font-bold text-slate-900 dark:text-slate-100">QR Code & Verification Watermark</p>
                  <p className="text-[10px] text-muted-foreground">Generates verifiable scan links on document</p>
                </div>
                <input
                  type="checkbox"
                  checked={formShowQr}
                  onChange={e => setFormShowQr(e.target.checked)}
                  className="h-4 w-4 rounded text-purple-600 cursor-pointer"
                />
              </div>

              <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border">
                <div className="space-y-0.5">
                  <p className="font-bold text-slate-900 dark:text-slate-100">Set as Default Template</p>
                  <p className="text-[10px] text-muted-foreground">Automatically selected for new print generations</p>
                </div>
                <input
                  type="checkbox"
                  checked={formIsDefault}
                  onChange={e => setFormIsDefault(e.target.checked)}
                  className="h-4 w-4 rounded text-purple-600 cursor-pointer"
                />
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" size="sm" onClick={() => setIsEditorOpen(false)} className="rounded-xl text-xs">
                Cancel
              </Button>
              <Button type="submit" size="sm" className="rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs">
                Save Template
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
