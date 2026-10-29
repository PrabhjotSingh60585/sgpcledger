'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { useFirestore } from '@/firebase/provider';
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Palette, Save, RotateCcw, ShieldCheck, Building2, Eye, Sliders, Sparkles, Wand2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { ReportDesignerClient } from './report-designer-client';
import { applyBrandingToAllTemplates } from '@/lib/report-designer/template-store';

type Customization = {
  schoolName: string;
  schoolCode: string;
  address: string;
  phone: string;
  email: string;
  logoUrl: string;
  theme: 'blue' | 'green' | 'indigo' | 'maroon';
  footerText: string;
  documents: { accentColor: string; fontSize: number; borderStyle: 'single' | 'double' | 'none'; showLogo: boolean; showAddress: boolean; headerText: string; documentFooter: string; principalTitle: string; teacherTitle: string; idCardWidthMm: number; idCardHeightMm: number };
};

const defaults: Customization = {
  schoolName: '',
  schoolCode: '',
  address: '',
  phone: '',
  email: '',
  logoUrl: '',
  theme: 'blue',
  footerText: 'Managed by SGPC Institutional Directorate',
  documents: { accentColor: '#1e3a8a', fontSize: 12, borderStyle: 'double', showLogo: true, showAddress: true, headerText: 'OFFICIAL SCHOOL DOCUMENT', documentFooter: 'Managed by SGPC Institutional Directorate', principalTitle: 'Principal / Authorized Signatory', teacherTitle: 'Class Teacher', idCardWidthMm: 86, idCardHeightMm: 54 },
};

const themes: Record<Customization['theme'], string> = {
  blue: 'bg-blue-800',
  green: 'bg-emerald-800',
  indigo: 'bg-indigo-800',
  maroon: 'bg-rose-900',
};

export default function SchoolCustomizationPage() {
  const db = useFirestore();
  const { currentUser, currentUserProfile, currentUserRole, currentBranchId, selectedUserIdForAdmin, branches } = useData();
  const { toast } = useToast();
  const branchId = selectedUserIdForAdmin || currentBranchId || currentUserProfile?.branchId || '';
  const [form, setForm] = React.useState<Customization>(defaults);
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [propagatingBranding, setPropagatingBranding] = React.useState(false);
  const [loaded, setLoaded] = React.useState(false);

  const role = String(currentUserRole || '').toLowerCase();
  const canEdit =
    ['superadmin', 'admin', 'branch', 'principal', 'executive', 'assistant_director', 'head_office'].includes(role) &&
    Boolean(branchId);

  React.useEffect(() => {
    let cancelled = false;
    async function load() {
      if (!db || !branchId) {
        setLoading(false);
        return;
      }
      try {
        const snap = await getDoc(doc(db, 'system_settings', 'school_customization_' + branchId));
        if (cancelled) return;
        // Resolve identity from the existing branch/settings records first. Customization
        // values already saved for this branch remain authoritative when populated.
        const branchRecord = ((branches || []) as any[]).find((item) =>
          [item?.id, item?.branchId, item?.branchCode, item?.code].some((value) => value && String(value) === String(branchId))
        ) || {};
        const branchSettings = (branchRecord.schoolSettings || branchRecord.settings || branchRecord.branding || {}) as Record<string, any>;
        const identityFromSettings: Partial<Customization> = {
          schoolName: branchRecord.schoolName || branchSettings.schoolName || branchRecord.branchName || branchRecord.name || currentUserProfile?.schoolName || currentUserProfile?.branchName || '',
          schoolCode: branchRecord.schoolCode || branchRecord.branchCode || branchRecord.code || branchSettings.schoolCode || currentUserProfile?.branchCode || '',
          address: branchRecord.schoolAddress || branchRecord.address || branchRecord.fullAddress || branchSettings.address || branchRecord.city || '',
          phone: branchRecord.schoolPhone || branchRecord.contactPhone || branchRecord.phone || branchSettings.phone || currentUserProfile?.phoneNumber || currentUserProfile?.phone || '',
          email: branchRecord.schoolEmail || branchRecord.contactEmail || branchRecord.email || branchSettings.email || currentUserProfile?.email || '',
          logoUrl: branchRecord.schoolLogoUrl || branchRecord.branchLogoUrl || branchRecord.logoUrl || branchRecord.logoURL || branchSettings.schoolLogoUrl || branchSettings.branchLogoUrl || branchSettings.logoUrl || '',
        };
        const saved = snap.exists() ? ((snap.data().settings || {}) as Partial<Customization>) : {};
        const firstValue = (savedValue: unknown, sourceValue: unknown, fallback = '') =>
          typeof savedValue === 'string' && savedValue.trim() ? savedValue : (typeof sourceValue === 'string' && sourceValue.trim() ? sourceValue : fallback);
        setForm({
          ...defaults,
          ...saved,
          schoolName: firstValue(saved.schoolName, identityFromSettings.schoolName),
          schoolCode: firstValue(saved.schoolCode, identityFromSettings.schoolCode),
          address: firstValue(saved.address, identityFromSettings.address),
          phone: firstValue(saved.phone, identityFromSettings.phone),
          email: firstValue(saved.email, identityFromSettings.email),
          logoUrl: firstValue(saved.logoUrl, identityFromSettings.logoUrl),
          theme: saved.theme || defaults.theme,
          footerText: firstValue(saved.footerText, undefined, defaults.footerText),
          documents: { ...defaults.documents, ...(saved.documents || {}) },
        });
      } catch (error) {
        console.error('Unable to load branch customization settings', error);
        if (!cancelled) {
          toast({
            title: 'Could not load customization',
            description: 'Check your access and try again.',
            variant: 'destructive',
          });
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
          setLoaded(true);
        }
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [db, branchId, branches, currentUserProfile, toast]);

  const update = <K extends keyof Customization>(key: K, value: Customization[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const save = async () => {
    if (!db || !branchId || !currentUser?.uid || !canEdit) return;
    if (form.schoolName.trim().length < 2) {
      toast({
        title: 'School name required',
        description: 'Enter the official school display name.',
        variant: 'destructive',
      });
      return;
    }
    if (form.logoUrl && !/^https:\/\//i.test(form.logoUrl)) {
      toast({
        title: 'Invalid logo URL',
        description: 'Use a secure HTTPS image URL.',
        variant: 'destructive',
      });
      return;
    }
    if (form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) {
      toast({ title: 'Check email address', variant: 'destructive' });
      return;
    }
    setSaving(true);
    try {
      await setDoc(
        doc(db, 'system_settings', 'school_customization_' + branchId),
        {
          settings: {
            ...form,
            schoolName: form.schoolName.trim(),
            address: form.address.trim(),
            phone: form.phone.trim(),
            email: form.email.trim(),
            logoUrl: form.logoUrl.trim(),
            footerText: form.footerText.trim(),
          },
          branchId,
          updatedAt: serverTimestamp(),
          updatedBy: currentUser.uid,
          schemaVersion: 1,
        },
        { merge: true }
      );
      setLoaded(true);

      // Keep report templates aligned with the same saved branch identity/logo.
      // A template-sync issue must not roll back or misreport the successful identity save.
      let reportSyncNote = '';
      try {
        const themeColors: Record<Customization['theme'], string> = {
          blue: '#1e3a8a',
          green: '#065f46',
          indigo: '#3730a3',
          maroon: '#881337',
        };
        await applyBrandingToAllTemplates(
          {
            schoolName: form.schoolName.trim(),
            branchName: branchId,
            logoUrl: form.logoUrl.trim(),
            address: form.address.trim(),
            phone: form.phone.trim(),
            email: form.email.trim(),
            headerBgColor: themeColors[form.theme] || '#1e3a8a',
            headerAccentColor: '#f59e0b',
          },
          branchId,
          { id: currentUser.uid, name: currentUserProfile?.name || 'Administrator' }
        );
        reportSyncNote = ' Report templates were also synced.';
      } catch (syncError) {
        console.error('Identity saved, but report branding sync needs retry', syncError);
        reportSyncNote = ' Open “Sync Identity to All Reports” to retry report branding sync.';
      }
      toast({
        title: 'School customization saved 🟢',
        description: 'Identity settings updated for the selected branch.' + reportSyncNote,
      });
    } catch (error) {
      console.error('Unable to save branch customization settings', error);
      toast({
        title: 'Save failed',
        description: 'The database rejected this change. Verify branch permissions.',
        variant: 'destructive',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleApplyBrandingToAllReports = async () => {
    if (!form.schoolName.trim()) {
      toast({
        title: 'School Name Required',
        description: 'Please set your School display name before syncing templates.',
        variant: 'destructive',
      });
      return;
    }
    setPropagatingBranding(true);
    try {
      const themeColors: Record<Customization['theme'], string> = {
        blue: '#1e3a8a',
        green: '#065f46',
        indigo: '#3730a3',
        maroon: '#881337',
      };

      const updatedCount = await applyBrandingToAllTemplates(
        {
          schoolName: form.schoolName.trim(),
          branchName: branchId,
          logoUrl: form.logoUrl.trim(),
          address: form.address.trim(),
          phone: form.phone.trim(),
          email: form.email.trim(),
          headerBgColor: themeColors[form.theme] || '#1e3a8a',
          headerAccentColor: '#f59e0b',
        },
        branchId,
        { id: currentUser?.uid || 'user', name: currentUserProfile?.name || 'Administrator' }
      );

      toast({
        title: 'Branding Synced to All Reports 🟢',
        description: `Successfully applied school identity to ${updatedCount > 0 ? updatedCount : 'all standard'} report templates!`,
      });
    } catch (err: any) {
      toast({
        title: 'Sync Failed',
        description: err.message,
        variant: 'destructive',
      });
    } finally {
      setPropagatingBranding(false);
    }
  };

  const reset = () => setForm(defaults);

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 p-4 md:p-8">
      {/* Top Banner */}
      <div className="rounded-3xl bg-gradient-to-r from-slate-950 via-indigo-950 to-violet-900 p-6 text-white md:p-8 shadow-sm">
        <div className="flex items-center gap-3">
          <Palette className="h-7 w-7 text-violet-300" />
          <Badge variant="secondary">Branch Customization & Report Engine</Badge>
        </div>
        <h1 className="mt-3 text-2xl font-black md:text-4xl">School Customization & Report Designer</h1>
        <p className="mt-2 max-w-3xl text-sm text-slate-200">
          Manage school identity, certified letterheads, and customize all Excel and PDF exports generated across all 10
          application modules with real-time live preview.
        </p>
      </div>

      <Alert>
        <ShieldCheck className="h-4 w-4" />
        <AlertTitle>Branch-Scoped Customization & Institutional Governance</AlertTitle>
        <AlertDescription>
          Every school branch maintains independent control over report columns, PDF typography, headers, footers, and
          signatories while preserving core financial auditability and central SGPC compliance.
        </AlertDescription>
      </Alert>

      {!branchId && (
        <Alert variant="destructive">
          <AlertDescription>No active branch could be resolved. Select or sign in to an authorised branch.</AlertDescription>
        </Alert>
      )}

      {/* Main Tabs Container */}
      <Tabs defaultValue="report_designer" className="space-y-6">
        <TabsList className="grid w-full grid-cols-1 sm:grid-cols-3 md:w-auto md:inline-flex">
          <TabsTrigger value="report_designer" className="flex items-center gap-2">
            <Sliders className="h-4 w-4 text-primary" /> Report Designer & Export Settings
          </TabsTrigger>
          <TabsTrigger value="school_identity" className="flex items-center gap-2">
            <Building2 className="h-4 w-4 text-violet-600" /> School Identity & Branding
          </TabsTrigger>
          <TabsTrigger value="document_customization" className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-600" /> ID Cards & Certificates
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: REPORT DESIGNER & EXPORT SETTINGS */}
        <TabsContent value="report_designer">
          <ReportDesignerClient
            branchId={branchId}
            canEdit={canEdit}
            schoolIdentity={{
              schoolName: form.schoolName,
              schoolCode: form.schoolCode,
              address: form.address,
              phone: form.phone,
              email: form.email,
              logoUrl: form.logoUrl,
              footerText: form.footerText,
              theme: form.theme,
              headerBgColor: ({
                blue: '#1e3a8a',
                green: '#065f46',
                indigo: '#3730a3',
                maroon: '#881337',
              } as const)[form.theme] || '#1e3a8a',
              headerAccentColor: '#f59e0b',
            }}
          />
        </TabsContent>


        <TabsContent value="document_customization">
          <Card>
            <CardHeader><CardTitle>ID Card & Certificate Designer</CardTitle><CardDescription>Customize the layout used for Bonafide, Transfer, Character, Student of the Month certificates and student ID cards. Settings are saved with this branch's school customization.</CardDescription></CardHeader>
            <CardContent className="space-y-5">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <div className="space-y-2"><Label>Accent colour</Label><Input type="color" value={form.documents.accentColor} onChange={e=>update('documents',{...form.documents,accentColor:e.target.value})}/></div>
                <div className="space-y-2"><Label>Certificate font size (8–18 pt)</Label><Input type="number" min="8" max="18" value={form.documents.fontSize} onChange={e=>update('documents',{...form.documents,fontSize:Math.max(8,Math.min(18,Number(e.target.value)||12))})}/></div>
                <div className="space-y-2"><Label>Border style</Label><select className="h-10 w-full rounded-md border bg-background px-3" value={form.documents.borderStyle} onChange={e=>update('documents',{...form.documents,borderStyle:e.target.value as 'single'|'double'|'none'})}><option value="single">Single line</option><option value="double">Double line</option><option value="none">No border</option></select></div>
                <div className="space-y-2"><Label>ID card width (mm)</Label><Input type="number" min="70" max="120" value={form.documents.idCardWidthMm} onChange={e=>update('documents',{...form.documents,idCardWidthMm:Math.max(70,Math.min(120,Number(e.target.value)||86))})}/></div>
                <div className="space-y-2"><Label>ID card height (mm)</Label><Input type="number" min="45" max="85" value={form.documents.idCardHeightMm} onChange={e=>update('documents',{...form.documents,idCardHeightMm:Math.max(45,Math.min(85,Number(e.target.value)||54))})}/></div>
                <div className="space-y-2"><Label>Header label</Label><Input value={form.documents.headerText} onChange={e=>update('documents',{...form.documents,headerText:e.target.value})}/></div>
                <div className="space-y-2"><Label>Document footer</Label><Input value={form.documents.documentFooter} onChange={e=>update('documents',{...form.documents,documentFooter:e.target.value})}/></div>
                <div className="space-y-2"><Label>Principal / signatory label</Label><Input value={form.documents.principalTitle} onChange={e=>update('documents',{...form.documents,principalTitle:e.target.value})}/></div>
                <div className="space-y-2"><Label>Teacher signature label</Label><Input value={form.documents.teacherTitle} onChange={e=>update('documents',{...form.documents,teacherTitle:e.target.value})}/></div>
              </div>
              <div className="flex flex-wrap gap-5"><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.documents.showLogo} onChange={e=>update('documents',{...form.documents,showLogo:e.target.checked})}/> Show school logo when available</label><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.documents.showAddress} onChange={e=>update('documents',{...form.documents,showAddress:e.target.checked})}/> Show address and contact details</label></div>
              <div className="rounded-xl border p-4" style={{borderColor:form.documents.accentColor}}><div className="flex items-center gap-3" style={{color:form.documents.accentColor}}>{form.documents.showLogo && form.logoUrl ? <img src={form.logoUrl} alt="School logo preview" className="h-12 w-12 object-contain"/> : null}<div><p className="text-xs uppercase tracking-widest">{form.documents.headerText}</p><p className="text-lg font-bold">{form.schoolName || 'School Name'}</p>{form.documents.showAddress ? <p className="text-xs">{form.address} {form.phone ? ' · '+form.phone : ''}</p> : null}</div></div><div className="my-4 border-t pt-3 text-sm">Certificate title and student details preview</div><div className="flex justify-between text-xs"><span>{form.documents.teacherTitle}</span><span>{form.documents.principalTitle}</span></div><div className="mt-3 border-t pt-2 text-xs text-muted-foreground">{form.documents.documentFooter}</div></div>
              <Button onClick={save} disabled={!canEdit || loading || saving}><Save className="mr-2 h-4 w-4"/>{saving ? 'Saving…' : 'Save ID Card & Certificate Settings'}</Button>
              <p className="text-xs text-muted-foreground">Design settings do not replace the approval and verification required before official certificates are issued.</p>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 2: SCHOOL IDENTITY & BRANDING */}
        <TabsContent value="school_identity">
          <div className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Building2 className="h-5 w-5" /> School Identity & Letterhead
                </CardTitle>
                <CardDescription>
                  School name, branch code, contact details, address and logo are automatically prefilled from existing branch/profile settings. Saved customization values take priority; edit and save only when a correction is needed.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2 sm:col-span-2">
                    <Label htmlFor="schoolName">School display name *</Label>
                    <Input
                      id="schoolName"
                      value={form.schoolName}
                      onChange={(e) => update('schoolName', e.target.value)}
                      placeholder="e.g. Guru Nanak Khalsa Senior Secondary School"
                      disabled={!canEdit || loading}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="schoolCode">School / branch code</Label>
                    <Input
                      id="schoolCode"
                      value={form.schoolCode}
                      onChange={(e) => update('schoolCode', e.target.value)}
                      placeholder="e.g. GNK-001"
                      disabled={!canEdit || loading}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="phone">Contact phone</Label>
                    <Input
                      id="phone"
                      value={form.phone}
                      onChange={(e) => update('phone', e.target.value)}
                      placeholder="+91 98765 43210"
                      disabled={!canEdit || loading}
                    />
                  </div>
                  <div className="space-y-2 sm:col-span-2">
                    <Label htmlFor="address">School address</Label>
                    <Input
                      id="address"
                      value={form.address}
                      onChange={(e) => update('address', e.target.value)}
                      placeholder="e.g. GT Road, Model Town, Jalandhar, Punjab"
                      disabled={!canEdit || loading}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="email">Contact email</Label>
                    <Input
                      id="email"
                      type="email"
                      value={form.email}
                      onChange={(e) => update('email', e.target.value)}
                      placeholder="principal@school.sgpc.org"
                      disabled={!canEdit || loading}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="logoUrl">Logo image URL (HTTPS)</Label>
                    <Input
                      id="logoUrl"
                      value={form.logoUrl}
                      onChange={(e) => update('logoUrl', e.target.value)}
                      placeholder="https://..."
                      disabled={!canEdit || loading}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="footerText">Document footer text</Label>
                    <Input
                      id="footerText"
                      value={form.footerText}
                      onChange={(e) => update('footerText', e.target.value)}
                      placeholder="Managed by SGPC Institutional Directorate"
                      disabled={!canEdit || loading}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="theme">Approved institutional theme</Label>
                    <select
                      id="theme"
                      className="h-10 w-full rounded-md border bg-background px-3"
                      value={form.theme}
                      onChange={(e) => update('theme', e.target.value as Customization['theme'])}
                      disabled={!canEdit || loading}
                    >
                      {Object.keys(themes).map((theme) => (
                        <option key={theme} value={theme}>
                          {theme[0].toUpperCase() + theme.slice(1)} Institutional Theme
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 pt-4 border-t">
                  <Button onClick={save} disabled={!canEdit || loading || saving}>
                    <Save className="mr-2 h-4 w-4" />
                    {saving ? 'Saving…' : 'Save Branch Identity'}
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={handleApplyBrandingToAllReports}
                    disabled={!canEdit || propagatingBranding}
                    className="bg-violet-100 text-violet-900 hover:bg-violet-200 dark:bg-violet-950 dark:text-violet-100"
                  >
                    <Wand2 className="mr-2 h-4 w-4 text-violet-600" />
                    {propagatingBranding ? 'Syncing...' : 'Sync Identity to All Reports'}
                  </Button>
                  <Button variant="outline" onClick={reset} disabled={!canEdit || saving}>
                    <RotateCcw className="mr-2 h-4 w-4" />
                    Reset
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">
                  {loading
                    ? 'Loading saved settings…'
                    : loaded
                    ? 'Settings loaded. Save changes to persist them.'
                    : 'No saved customization found; default values are shown.'}
                </p>
              </CardContent>
            </Card>

            {/* Right Card: Live Preview */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Eye className="h-5 w-5" /> Letterhead & Identity Preview
                </CardTitle>
                <CardDescription>
                  Real-time preview of this school's official header on letterheads and reports.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="overflow-hidden rounded-2xl border shadow-sm">
                  <div className={themes[form.theme] + ' p-5 text-white'}>
                    <div className="flex items-center gap-3">
                      {form.logoUrl ? (
                        <img
                          src={form.logoUrl}
                          alt="School logo preview"
                          className="h-14 w-14 rounded-lg bg-white object-contain p-1"
                          onError={(e) => {
                            e.currentTarget.style.visibility = 'hidden';
                          }}
                        />
                      ) : (
                        <div className="flex h-14 w-14 items-center justify-center rounded-lg bg-white/15">
                          <Building2 className="h-7 w-7" />
                        </div>
                      )}
                      <div>
                        <p className="text-xs uppercase tracking-widest opacity-75">SGPC INSTITUTION</p>
                        <h2 className="font-bold text-lg">{form.schoolName || 'Your School Display Name'}</h2>
                        <p className="text-xs opacity-80">{form.schoolCode || 'Branch Code: GNK-001'}</p>
                      </div>
                    </div>
                  </div>
                  <div className="space-y-2 bg-background p-5 text-sm">
                    <p className="text-slate-700 dark:text-slate-300">
                      {form.address || 'Official campus address will appear here'}
                    </p>
                    <p className="text-xs text-slate-500">
                      {form.phone || 'Contact Phone'} {form.email ? ' · ' + form.email : ''}
                    </p>
                    <div className="border-t pt-3 text-xs text-muted-foreground">
                      {form.footerText || 'Managed by SGPC Institutional Directorate'}
                    </div>
                  </div>
                </div>
                <p className="mt-4 text-xs text-muted-foreground">
                  User: {currentUserProfile?.name || currentUser?.displayName || 'Signed-in user'} · Branch:{' '}
                  {branchId || 'Not selected'}
                </p>
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
