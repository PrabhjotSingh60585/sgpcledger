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
import { Palette, Save, RotateCcw, ShieldCheck, Building2, Eye } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

type Customization = { schoolName: string; schoolCode: string; address: string; phone: string; email: string; logoUrl: string; theme: 'blue' | 'green' | 'indigo' | 'maroon'; footerText: string };
const defaults: Customization = { schoolName: '', schoolCode: '', address: '', phone: '', email: '', logoUrl: '', theme: 'blue', footerText: 'Managed by SGPC' };
const themes: Record<Customization['theme'], string> = { blue: 'bg-blue-800', green: 'bg-emerald-800', indigo: 'bg-indigo-800', maroon: 'bg-rose-900' };

export default function SchoolCustomizationPage() {
  const db = useFirestore();
  const { currentUser, currentUserProfile, currentUserRole, currentBranchId, selectedUserIdForAdmin } = useData();
  const { toast } = useToast();
  const branchId = selectedUserIdForAdmin || currentBranchId || currentUserProfile?.branchId || '';
  const [form, setForm] = React.useState<Customization>(defaults);
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [loaded, setLoaded] = React.useState(false);
  const role = String(currentUserRole || '').toLowerCase();
  const canEdit = ['superadmin', 'admin', 'branch', 'principal', 'executive', 'assistant_director', 'head_office'].includes(role) && Boolean(branchId);

  React.useEffect(() => {
    let cancelled = false;
    async function load() {
      if (!db || !branchId) { setLoading(false); return; }
      try {
        const snap = await getDoc(doc(db, 'system_settings', 'school_customization_' + branchId));
        if (cancelled) return;
        if (snap.exists()) setForm({ ...defaults, ...(snap.data().settings || {}) });
      } catch (error) {
        console.error('Unable to load branch customization settings', error);
        if (!cancelled) toast({ title: 'Could not load customization', description: 'Check your access and try again.', variant: 'destructive' });
      } finally { if (!cancelled) { setLoading(false); setLoaded(true); } }
    }
    load();
    return () => { cancelled = true; };
  }, [db, branchId, toast]);

  const update = <K extends keyof Customization>(key: K, value: Customization[K]) => setForm(prev => ({ ...prev, [key]: value }));
  const save = async () => {
    if (!db || !branchId || !currentUser?.uid || !canEdit) return;
    if (form.schoolName.trim().length < 2) { toast({ title: 'School name required', description: 'Enter the official school display name.', variant: 'destructive' }); return; }
    if (form.logoUrl && !/^https:\/\//i.test(form.logoUrl)) { toast({ title: 'Invalid logo URL', description: 'Use a secure HTTPS image URL.', variant: 'destructive' }); return; }
    if (form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) { toast({ title: 'Check email address', variant: 'destructive' }); return; }
    setSaving(true);
    try {
      await setDoc(doc(db, 'system_settings', 'school_customization_' + branchId), {
        settings: { ...form, schoolName: form.schoolName.trim(), address: form.address.trim(), phone: form.phone.trim(), email: form.email.trim(), logoUrl: form.logoUrl.trim(), footerText: form.footerText.trim() },
        branchId, updatedAt: serverTimestamp(), updatedBy: currentUser.uid, schemaVersion: 1,
      }, { merge: true });
      setLoaded(true);
      toast({ title: 'School customization saved', description: 'These settings are stored for the selected branch.' });
    } catch (error) {
      console.error('Unable to save branch customization settings', error);
      toast({ title: 'Save failed', description: 'The database rejected this change. Verify branch permissions and security rules.', variant: 'destructive' });
    } finally { setSaving(false); }
  };
  const reset = () => setForm(defaults);

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 p-4 md:p-8">
      <div className="rounded-3xl bg-gradient-to-r from-slate-950 via-indigo-950 to-violet-900 p-6 text-white md:p-8">
        <div className="flex items-center gap-3"><Palette className="h-7 w-7 text-violet-300" /><Badge variant="secondary">Branch settings</Badge></div>
        <h1 className="mt-3 text-2xl font-black md:text-4xl">School Customization Centre</h1>
        <p className="mt-2 max-w-3xl text-sm text-slate-200">Manage the selected school's identity and supported branding preferences. Settings are stored per branch and do not modify student or accounting records.</p>
      </div>
      <Alert><ShieldCheck className="h-4 w-4" /><AlertTitle>Branch-scoped settings</AlertTitle><AlertDescription>Only configure details you are authorised to change. Central SGPC policy and mandatory identity requirements must remain in force. These settings are saved here; they are not yet automatically applied to every document renderer.</AlertDescription></Alert>
      {!branchId && <Alert variant="destructive"><AlertDescription>No active branch could be resolved. Select or sign in to an authorised branch.</AlertDescription></Alert>}
      {!canEdit && <Alert variant="destructive"><AlertDescription>Your current role is read-only for this customization module.</AlertDescription></Alert>}
      <div className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><Building2 className="h-5 w-5" />School identity</CardTitle><CardDescription>These values are stored in the selected branch's customization settings.</CardDescription></CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2 sm:col-span-2"><Label htmlFor="schoolName">School display name *</Label><Input id="schoolName" value={form.schoolName} onChange={e => update('schoolName', e.target.value)} placeholder="Official school name" disabled={!canEdit || loading} /></div>
              <div className="space-y-2"><Label htmlFor="schoolCode">School / branch code</Label><Input id="schoolCode" value={form.schoolCode} onChange={e => update('schoolCode', e.target.value)} placeholder="School code" disabled={!canEdit || loading} /></div>
              <div className="space-y-2"><Label htmlFor="phone">Contact phone</Label><Input id="phone" value={form.phone} onChange={e => update('phone', e.target.value)} placeholder="Official phone" disabled={!canEdit || loading} /></div>
              <div className="space-y-2 sm:col-span-2"><Label htmlFor="address">School address</Label><Input id="address" value={form.address} onChange={e => update('address', e.target.value)} placeholder="School address" disabled={!canEdit || loading} /></div>
              <div className="space-y-2"><Label htmlFor="email">Contact email</Label><Input id="email" type="email" value={form.email} onChange={e => update('email', e.target.value)} placeholder="school@example.org" disabled={!canEdit || loading} /></div>
              <div className="space-y-2"><Label htmlFor="logoUrl">Logo image URL (HTTPS)</Label><Input id="logoUrl" value={form.logoUrl} onChange={e => update('logoUrl', e.target.value)} placeholder="https://..." disabled={!canEdit || loading} /></div>
              <div className="space-y-2"><Label htmlFor="footerText">Document footer text</Label><Input id="footerText" value={form.footerText} onChange={e => update('footerText', e.target.value)} placeholder="Footer text" disabled={!canEdit || loading} /></div>
              <div className="space-y-2"><Label htmlFor="theme">Approved theme</Label><select id="theme" className="h-10 w-full rounded-md border bg-background px-3" value={form.theme} onChange={e => update('theme', e.target.value as Customization['theme'])} disabled={!canEdit || loading}>{Object.keys(themes).map(theme => <option key={theme} value={theme}>{theme[0].toUpperCase()+theme.slice(1)}</option>)}</select></div>
            </div>
            <div className="flex flex-wrap gap-2 pt-2">
              <Button onClick={save} disabled={!canEdit || loading || saving}><Save className="mr-2 h-4 w-4" />{saving ? 'Saving…' : 'Save branch settings'}</Button>
              <Button variant="outline" onClick={reset} disabled={!canEdit || saving}><RotateCcw className="mr-2 h-4 w-4" />Reset form</Button>
            </div>
            <p className="text-xs text-muted-foreground">{loading ? 'Loading saved settings…' : loaded ? 'Settings loaded. Save changes to persist them.' : 'No saved customization found; default values are shown.'}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><Eye className="h-5 w-5" />Live preview</CardTitle><CardDescription>Preview only. This does not change application-wide branding until connected to supported renderers.</CardDescription></CardHeader>
          <CardContent>
            <div className="overflow-hidden rounded-2xl border">
              <div className={themes[form.theme] + ' p-5 text-white'}>
                <div className="flex items-center gap-3">
                  {form.logoUrl ? <img src={form.logoUrl} alt="School logo preview" className="h-14 w-14 rounded-lg bg-white object-contain p-1" onError={e => { e.currentTarget.style.visibility = 'hidden'; }} /> : <div className="flex h-14 w-14 items-center justify-center rounded-lg bg-white/15"><Building2 className="h-7 w-7" /></div>}
                  <div><p className="text-xs uppercase tracking-widest opacity-75">School identity</p><h2 className="font-bold">{form.schoolName || 'Your School Name'}</h2><p className="text-xs opacity-80">{form.schoolCode || 'School code'}</p></div>
                </div>
              </div>
              <div className="space-y-2 bg-background p-5 text-sm"><p>{form.address || 'School address will appear here'}</p><p>{form.phone || 'Contact phone'} {form.email ? ' · ' + form.email : ''}</p><div className="border-t pt-3 text-xs text-muted-foreground">{form.footerText || 'Document footer'}</div></div>
            </div>
            <p className="mt-4 text-xs text-muted-foreground">User: {currentUserProfile?.name || currentUser?.displayName || 'Signed-in user'} · Branch: {branchId || 'Not selected'}</p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
