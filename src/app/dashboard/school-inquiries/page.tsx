'use client';

import * as React from 'react';
import { useUser } from '@/firebase';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Phone, RefreshCw, Search, Users, CalendarClock } from 'lucide-react';

export default function BranchInquiryDeskPage() {
  const { user } = useUser();
  const { currentUserRole } = useData();
  const [items, setItems] = React.useState<any[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [search, setSearch] = React.useState('');
  const [status, setStatus] = React.useState('all');
  const [saving, setSaving] = React.useState('');
  const load = React.useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const token = await user.getIdToken();
      const res = await fetch('/api/school-inquiries', { headers: { Authorization: 'Bearer ' + token }, cache: 'no-store' });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Unable to load enquiries');
      setItems(data.inquiries || []);
    } catch (e) { console.error(e); } finally { setLoading(false); }
  }, [user]);
  React.useEffect(() => { load(); }, [load]);
  const updateStatus = async (item: any, next: string) => {
    if (!user) return;
    setSaving(item.id);
    try {
      const token = await user.getIdToken();
      const res = await fetch('/api/school-inquiries', { method: 'PATCH', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify({ id: item.id, status: next, notes: item.notes || '' }) });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Update failed');
      setItems(prev => prev.map(row => row.id === item.id ? { ...row, status: next } : row));
    } catch (e: any) { alert(e.message || 'Unable to update'); } finally { setSaving(''); }
  };
  const filtered = items.filter(item => (status === 'all' || item.status === status) && [item.studentName,item.parentName,item.phone,item.schoolName,item.classApplyingFor,item.inquiryNo].some(v => String(v || '').toLowerCase().includes(search.toLowerCase())));
  const fresh = items.filter(i => i.status === 'New').length;
  return <div className="mx-auto w-full max-w-7xl space-y-6 p-4 md:p-8">
    <div className="rounded-3xl bg-gradient-to-r from-slate-950 via-indigo-950 to-sky-900 p-6 text-white md:p-8"><div className="flex items-center gap-3"><Users className="h-7 w-7 text-sky-300"/><Badge variant="secondary">Admissions & Outreach</Badge></div><h1 className="mt-3 text-3xl font-black md:text-4xl">School Enquiry Desk</h1><p className="mt-2 text-sm text-slate-200">Review public admission enquiries, call parents, record follow-up status and track outcomes.</p></div>
    <div className="grid gap-4 sm:grid-cols-3"><Card><CardContent className="p-5"><p className="text-xs text-muted-foreground">Total enquiries</p><p className="text-3xl font-black">{items.length}</p></CardContent></Card><Card><CardContent className="p-5"><p className="text-xs text-muted-foreground">New enquiries</p><p className="text-3xl font-black">{fresh}</p></CardContent></Card><Card><CardContent className="p-5"><p className="text-xs text-muted-foreground">Contacted / scheduled / admitted</p><p className="text-3xl font-black">{items.filter(i=>['Contacted','Visit Scheduled','Admitted'].includes(i.status)).length}</p></CardContent></Card></div>
    <Card><CardHeader><div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div><CardTitle>Enquiry register</CardTitle><CardDescription>Call directly from the phone number. Branch users see only enquiries routed to their branch.</CardDescription></div><Button variant="outline" onClick={load} disabled={loading}><RefreshCw className={'mr-2 h-4 w-4 '+(loading?'animate-spin':'')}/>Refresh</Button></div></CardHeader><CardContent className="space-y-4"><div className="flex flex-col gap-3 sm:flex-row"><div className="relative flex-1"><Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground"/><Input className="pl-9" placeholder="Search student, parent, phone, school..." value={search} onChange={e=>setSearch(e.target.value)}/></div><Select value={status} onValueChange={setStatus}><SelectTrigger className="sm:w-56"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="all">All statuses</SelectItem>{['New','Contacted','Visit Scheduled','Admitted','Not Interested','Closed'].map(s=><SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent></Select></div>
    {loading?<p className="py-12 text-center text-sm text-muted-foreground">Loading enquiries…</p>:filtered.length===0?<p className="py-12 text-center text-sm text-muted-foreground">No enquiries found.</p>:<div className="grid gap-3">{filtered.map(item=><div key={item.id} className="rounded-2xl border p-4"><div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between"><div className="min-w-0 space-y-1"><div className="flex flex-wrap items-center gap-2"><h3 className="font-bold">{item.studentName}</h3><Badge variant={item.status==='New'?'default':'secondary'}>{item.status}</Badge><span className="text-xs text-muted-foreground">{item.inquiryNo}</span></div><p className="text-sm text-muted-foreground">Parent: {item.parentName} · Class: {item.classApplyingFor}</p><p className="text-sm font-semibold">{item.schoolName}{item.city?' · '+item.city:''}</p><p className="text-xs text-muted-foreground">{item.email || 'No email provided'} · {item.createdAt ? new Date(item.createdAt).toLocaleString() : ''}</p>{item.message&&<p className="mt-2 whitespace-pre-wrap text-sm">{item.message}</p>}</div><div className="flex shrink-0 flex-wrap items-center gap-2"><Button asChild size="sm"><a href={'tel:'+item.phone}><Phone className="mr-2 h-4 w-4"/>Call {item.phone}</a></Button><Select value={item.status} onValueChange={v=>updateStatus(item,v)}><SelectTrigger className="w-44"><SelectValue/></SelectTrigger><SelectContent>{['New','Contacted','Visit Scheduled','Admitted','Not Interested','Closed'].map(s=><SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent></Select></div></div></div>)}</div>}</CardContent></Card>
  </div>;
}
