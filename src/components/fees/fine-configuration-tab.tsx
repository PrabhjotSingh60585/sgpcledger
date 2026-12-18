'use client';

import * as React from 'react';
import { collection, addDoc, updateDoc, deleteDoc, doc, onSnapshot, query, where, serverTimestamp } from 'firebase/firestore';
import { useFirestore } from '@/firebase/provider';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { AlertCircle, CalendarClock, Check, CircleDollarSign, Clock3, Pencil, Plus, ShieldCheck, Trash2 } from 'lucide-react';

type FinePolicy = {
  id: string; name: string; branchId: string; scope: string; classId: string; feeHead: string;
  trigger: string; graceDays: number; calculation: string; amount: number; intervalDays: number;
  maxFine: number; capPercent: number; startDate: string; endDate: string; enabled: boolean;
  allowWaiver: boolean; notifyParent: boolean; applyToExisting: boolean; description: string;
};

const emptyPolicy = (branchId: string): Omit<FinePolicy, 'id'> => ({
  name: '', branchId, scope: 'all', classId: 'all', feeHead: 'all', trigger: 'after_due_date',
  graceDays: 0, calculation: 'fixed_per_interval', amount: 50, intervalDays: 30, maxFine: 500,
  capPercent: 100, startDate: '', endDate: '', enabled: true, allowWaiver: true,
  notifyParent: false, applyToExisting: false, description: '',
});

const money = (n: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(n);

export default function FineConfigurationTab() {
  const db = useFirestore();
  const { currentUserProfile, currentUserRole, classFees } = useData();
  const branchId = currentUserProfile?.branchId || currentUserProfile?.uid || '';
  const [policies, setPolicies] = React.useState<FinePolicy[]>([]);
  const [draft, setDraft] = React.useState<Omit<FinePolicy, 'id'>>(emptyPolicy(branchId));
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState('');
  const [notice, setNotice] = React.useState('');
  const [search, setSearch] = React.useState('');
  const isReadOnly = ['admin', 'superadmin', 'super-admin', 'auditor'].includes(String(currentUserRole || '').toLowerCase());

  React.useEffect(() => {
    if (!db || !branchId) return;
    const q = query(collection(db, 'feeFinePolicies'), where('branchId', '==', branchId));
    return onSnapshot(q, snap => setPolicies(snap.docs.map(d => ({ id: d.id, ...d.data() } as FinePolicy))),
      () => setError('Could not load fine policies. Check Firestore access and branch permissions.'));
  }, [db, branchId]);

  const set = <K extends keyof Omit<FinePolicy, 'id'>>(key: K, value: Omit<FinePolicy, 'id'>[K]) =>
    setDraft(prev => ({ ...prev, [key]: value }));
  const reset = () => { setDraft(emptyPolicy(branchId)); setEditingId(null); setError(''); setNotice(''); };
  const edit = (p: FinePolicy) => {
    const { id, ...rest } = p;
    setDraft({ ...emptyPolicy(branchId), ...rest }); setEditingId(id); setError(''); setNotice('');
  };
  const save = async () => {
    if (!db || !branchId) { setError('Your account is not mapped to a branch.'); return; }
    if (isReadOnly) { setError('This role is read-only for fine configuration.'); return; }
    if (!draft.name.trim() || !draft.amount || draft.amount < 0 || draft.graceDays < 0 || draft.intervalDays < 1) {
      setError('Enter a policy name, a valid non-negative amount, grace days, and interval of at least one day.'); return;
    }
    setSaving(true); setError(''); setNotice('');
    try {
      const payload = { ...draft, name: draft.name.trim(), updatedAt: serverTimestamp() };
      if (editingId) await updateDoc(doc(db, 'feeFinePolicies', editingId), payload);
      else await addDoc(collection(db, 'feeFinePolicies'), { ...payload, createdAt: serverTimestamp(), createdBy: currentUserProfile?.uid || '' });
      setNotice(editingId ? 'Fine policy updated.' : 'Fine policy created.'); reset();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save fine policy. Verify Firestore rules.');
    } finally { setSaving(false); }
  };
  const remove = async (p: FinePolicy) => {
    if (!db || isReadOnly || !confirm('Delete this fine policy? Existing posted fines should remain unchanged.')) return;
    try { await deleteDoc(doc(db, 'feeFinePolicies', p.id)); setNotice('Policy deleted. Existing posted fines are not automatically removed.'); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not delete policy.'); }
  };
  const preview = React.useMemo(() => {
    const base = Math.max(0, Number(draft.amount) || 0);
    const sampleOverdueDays = Math.max(0, 45 - (Number(draft.graceDays) || 0));
    const intervals = Math.max(1, Math.ceil(sampleOverdueDays / Math.max(1, Number(draft.intervalDays) || 1)));
    let value = draft.calculation === 'percentage_per_interval' ? 5000 * base / 100 * intervals
      : draft.calculation === 'percentage_once' ? 5000 * base / 100 : base * intervals;
    if (draft.maxFine > 0) value = Math.min(value, Number(draft.maxFine));
    if (draft.capPercent > 0) value = Math.min(value, 5000 * Number(draft.capPercent) / 100);
    return Math.max(0, value);
  }, [draft]);
  const visible = policies.filter(p => `${p.name} ${p.feeHead} ${p.scope}`.toLowerCase().includes(search.toLowerCase()));

  return <div className="space-y-6">
    <div className="rounded-3xl bg-gradient-to-r from-slate-900 to-slate-800 p-6 text-white">
      <div className="flex items-start gap-3"><div className="rounded-2xl bg-orange-500 p-3"><CircleDollarSign className="h-6 w-6" /></div><div>
        <p className="text-xs font-black uppercase tracking-widest text-orange-300">Fee Hub · Policy Controls</p>
        <h2 className="mt-1 text-2xl font-black">Fine Configuration</h2>
        <p className="mt-2 max-w-3xl text-sm text-slate-300">Configure late-payment rules by branch, class and fee head. Policy setup is separate from posting a fine to a student ledger.</p>
      </div></div>
      <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        {[['Total policies', policies.length], ['Active', policies.filter(p => p.enabled).length], ['Waiver enabled', policies.filter(p => p.allowWaiver).length], ['Disabled', policies.filter(p => !p.enabled).length]].map(([label, value]) =>
          <div key={String(label)} className="rounded-2xl border border-white/10 bg-white/5 p-3"><p className="text-xs text-slate-300">{label}</p><p className="mt-1 text-2xl font-black">{value}</p></div>)}
      </div>
    </div>
    {error && <div role="alert" className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{error}</div>}
    {notice && <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700"><Check className="mt-0.5 h-4 w-4 shrink-0" />{notice}</div>}
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(300px,0.8fr)]">
      <Card className="rounded-3xl">
        <CardHeader><CardTitle className="flex items-center gap-2"><CalendarClock className="h-5 w-5 text-orange-600" />{editingId ? 'Edit Fine Policy' : 'Create Fine Policy'}</CardTitle><CardDescription>Set trigger, calculation method, limits, scope and communication controls.</CardDescription></CardHeader>
        <CardContent className="space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="space-y-1 text-xs font-bold">Policy name<Input value={draft.name} onChange={e => set('name', e.target.value)} placeholder="e.g. Monthly late fee" /></label>
            <label className="space-y-1 text-xs font-bold">Trigger<Select value={draft.trigger} onValueChange={v => set('trigger', v)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="after_due_date">After fee due date</SelectItem><SelectItem value="after_grace_period">After grace period</SelectItem><SelectItem value="manual">Manual only</SelectItem><SelectItem value="installment_overdue">Overdue installment</SelectItem></SelectContent></Select></label>
            <label className="space-y-1 text-xs font-bold">Apply to<Select value={draft.scope} onValueChange={v => set('scope', v)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All students</SelectItem><SelectItem value="class">Selected class</SelectItem><SelectItem value="student_type">Student category</SelectItem><SelectItem value="fee_head">Selected fee head</SelectItem></SelectContent></Select></label>
            <label className="space-y-1 text-xs font-bold">Class / section<Select value={draft.classId} onValueChange={v => set('classId', v)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All classes</SelectItem>{(classFees || []).map(c => <SelectItem key={c.id} value={c.id}>{c.name}{c.section ? ` - ${c.section}` : ''}</SelectItem>)}</SelectContent></Select></label>
            <label className="space-y-1 text-xs font-bold">Fee head (optional)<Input value={draft.feeHead} onChange={e => set('feeHead', e.target.value)} placeholder="all or exact fee head" /></label>
            <label className="space-y-1 text-xs font-bold">Grace period (days)<Input type="number" min="0" value={draft.graceDays} onChange={e => set('graceDays', Math.max(0, Number(e.target.value)))} /></label>
            <label className="space-y-1 text-xs font-bold">Calculation method<Select value={draft.calculation} onValueChange={v => set('calculation', v)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="fixed_once">Fixed amount once</SelectItem><SelectItem value="fixed_per_interval">Fixed amount per interval</SelectItem><SelectItem value="percentage_once">Percentage of overdue amount once</SelectItem><SelectItem value="percentage_per_interval">Percentage per interval</SelectItem></SelectContent></Select></label>
            <label className="space-y-1 text-xs font-bold">{draft.calculation.startsWith('percentage') ? 'Rate (%)' : 'Fine amount (₹)'}<Input type="number" min="0" step="0.01" value={draft.amount} onChange={e => set('amount', Math.max(0, Number(e.target.value)))} /></label>
            <label className="space-y-1 text-xs font-bold">Repeat interval (days)<Input type="number" min="1" value={draft.intervalDays} onChange={e => set('intervalDays', Math.max(1, Number(e.target.value)))} /></label>
            <label className="space-y-1 text-xs font-bold">Maximum fine (₹; 0 = no cap)<Input type="number" min="0" value={draft.maxFine} onChange={e => set('maxFine', Math.max(0, Number(e.target.value)))} /></label>
            <label className="space-y-1 text-xs font-bold">Fine cap (% of overdue balance; 0 = no cap)<Input type="number" min="0" max="100" value={draft.capPercent} onChange={e => set('capPercent', Math.max(0, Math.min(100, Number(e.target.value))))} /></label>
            <label className="space-y-1 text-xs font-bold">Effective from<Input type="date" value={draft.startDate} onChange={e => set('startDate', e.target.value)} /></label>
            <label className="space-y-1 text-xs font-bold">Effective until (optional)<Input type="date" value={draft.endDate} onChange={e => set('endDate', e.target.value)} /></label>
          </div>
          <label className="block space-y-1 text-xs font-bold">Internal note / policy rationale<Input value={draft.description} onChange={e => set('description', e.target.value)} placeholder="Policy reference, approval note or circular number" /></label>
          <div className="grid gap-3 sm:grid-cols-2">
            {([['enabled','Policy enabled'],['allowWaiver','Allow waiver requests'],['notifyParent','Notify parent when fine is assessed'],['applyToExisting','Include already overdue fees']] as const).map(([key,label]) => <div key={key} className="flex items-center justify-between rounded-xl border p-3"><span className="text-sm font-semibold">{label}</span><Switch checked={draft[key]} onCheckedChange={v => set(key, v)} /></div>)}
          </div>
          <div className="flex flex-wrap gap-2"><Button disabled={saving || isReadOnly} onClick={save} className="rounded-xl bg-orange-600 hover:bg-orange-700">{saving ? 'Saving…' : <><Check className="mr-2 h-4 w-4" />{editingId ? 'Save changes' : 'Create policy'}</>}</Button>{editingId && <Button variant="outline" onClick={reset} className="rounded-xl">Cancel edit</Button>}</div>
          {isReadOnly && <p className="text-xs text-amber-700">Your current role is read-only here. Use an authorized branch operations account to change fine policies.</p>}
        </CardContent>
      </Card>
      <div className="space-y-6">
        <Card className="rounded-3xl border-orange-200 bg-orange-50/40"><CardHeader><CardTitle className="flex items-center gap-2"><Clock3 className="h-5 w-5 text-orange-600" />Live example preview</CardTitle><CardDescription>Illustrative only: ₹5,000 overdue for 45 days, after configured grace period.</CardDescription></CardHeader><CardContent><p className="text-3xl font-black text-slate-900">{money(preview)}</p><p className="mt-2 text-xs text-slate-600">Uses the selected method and configured caps. Actual assessment must use the student&apos;s actual overdue balance and due date.</p><div className="mt-4 rounded-xl bg-white p-3 text-xs text-slate-600"><p>Grace period: <b>{draft.graceDays} days</b></p><p>Repeat interval: <b>{draft.intervalDays} days</b></p><p>Maximum fine: <b>{draft.maxFine ? money(draft.maxFine) : 'No fixed cap'}</b></p></div></CardContent></Card>
        <Card className="rounded-3xl"><CardHeader><CardTitle className="flex items-center gap-2"><ShieldCheck className="h-5 w-5 text-emerald-600" />Governance & safeguards</CardTitle></CardHeader><CardContent className="space-y-3 text-sm text-slate-600"><p>• Fine rules are branch-scoped and stored separately from fee structures.</p><p>• Waiver permission and parent notification are configurable per policy.</p><p>• Editing a rule should not silently rewrite previously posted ledger entries.</p><p>• Configure Firestore security rules so only authorized branch roles can write policies; auditors should remain read-only.</p><p>• Preview is illustrative; policy activation alone does not post fines or trigger parent messages.</p></CardContent></Card>
      </div>
    </div>
    <Card className="rounded-3xl"><CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div><CardTitle>Configured Fine Policies</CardTitle><CardDescription>Live policies for this branch. Existing posted fines are not changed when a policy is edited or removed.</CardDescription></div><div className="w-full sm:w-64"><Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search policies…" /></div></CardHeader><CardContent><div className="space-y-3">{visible.length ? visible.map(p => <div key={p.id} className="flex flex-col gap-3 rounded-2xl border p-4 md:flex-row md:items-center md:justify-between"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><p className="font-bold">{p.name}</p><Badge variant={p.enabled ? 'default' : 'secondary'}>{p.enabled ? 'Active' : 'Disabled'}</Badge><Badge variant="outline">{p.calculation.replaceAll('_',' ')}</Badge></div><p className="mt-1 text-xs text-slate-500">{p.scope.replaceAll('_',' ')} · {p.feeHead || 'all fee heads'} · {p.graceDays} grace days · {p.intervalDays}-day interval</p><p className="mt-1 text-sm font-semibold">{p.calculation.startsWith('percentage') ? `${p.amount}%` : money(p.amount)} per {p.calculation.endsWith('once') ? 'assessment' : `${p.intervalDays} days`}</p></div><div className="flex shrink-0 gap-2"><Button variant="outline" size="sm" disabled={isReadOnly} onClick={() => edit(p)}><Pencil className="mr-1 h-3.5 w-3.5" />Edit</Button><Button variant="outline" size="sm" disabled={isReadOnly} onClick={() => remove(p)}><Trash2 className="mr-1 h-3.5 w-3.5" />Delete</Button></div></div>) : <div className="rounded-2xl border border-dashed p-8 text-center text-sm text-slate-500">No fine policies configured for this branch yet.</div>}</div></CardContent></Card>
  </div>;
}
