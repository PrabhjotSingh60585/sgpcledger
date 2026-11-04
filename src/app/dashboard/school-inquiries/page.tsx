'use client';

import * as React from 'react';
import { useUser } from '@/firebase';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Phone, RefreshCw, Search, Users, CalendarClock, Building2, CheckCircle2, Mail, ExternalLink, ShieldCheck } from 'lucide-react';
import Link from 'next/link';

export default function BranchInquiryDeskPage() {
  const { user } = useUser();
  const { currentUserRole, currentUserProfile } = useData();
  const [items, setItems] = React.useState<any[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [search, setSearch] = React.useState('');
  const [status, setStatus] = React.useState('all');
  const [selectedSchool, setSelectedSchool] = React.useState('all');
  const [saving, setSaving] = React.useState('');
  const [isCentral, setIsCentral] = React.useState(false);
  const [branchId, setBranchId] = React.useState('');

  const load = React.useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const token = await user.getIdToken();
      const res = await fetch('/api/school-inquiries', { 
        headers: { Authorization: 'Bearer ' + token }, 
        cache: 'no-store' 
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Unable to load enquiries');
      setItems(data.inquiries || []);
      setIsCentral(Boolean(data.isCentral));
      setBranchId(data.branchId || '');
    } catch (e) { 
      console.error(e); 
    } finally { 
      setLoading(false); 
    }
  }, [user]);

  React.useEffect(() => { 
    load(); 
  }, [load]);

  const updateStatus = async (item: any, next: string) => {
    if (!user) return;
    setSaving(item.id);
    try {
      const token = await user.getIdToken();
      const res = await fetch('/api/school-inquiries', { 
        method: 'PATCH', 
        headers: { 
          Authorization: 'Bearer ' + token, 
          'Content-Type': 'application/json' 
        }, 
        body: JSON.stringify({ 
          id: item.id, 
          status: next, 
          notes: item.notes || '' 
        }) 
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Update failed');
      setItems(prev => prev.map(row => row.id === item.id ? { ...row, status: next } : row));
    } catch (e: any) { 
      alert(e.message || 'Unable to update'); 
    } finally { 
      setSaving(''); 
    }
  };

  // Distinct schools in the inquiries for filtering
  const distinctSchools = React.useMemo(() => {
    const list = Array.from(new Set(items.map(i => i.schoolName).filter(Boolean)));
    return list.sort();
  }, [items]);

  const filtered = items.filter(item => {
    const matchesStatus = status === 'all' || item.status === status;
    const matchesSchool = selectedSchool === 'all' || item.schoolName === selectedSchool;
    const matchesSearch = [
      item.studentName,
      item.parentName,
      item.phone,
      item.schoolName,
      item.classApplyingFor,
      item.inquiryNo,
      item.branchId,
      item.city
    ].some(v => String(v || '').toLowerCase().includes(search.toLowerCase()));
    return matchesStatus && matchesSchool && matchesSearch;
  });

  const fresh = items.filter(i => i.status === 'New').length;
  const converted = items.filter(i => ['Admitted', 'Visit Scheduled', 'Contacted'].includes(i.status)).length;

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 p-4 md:p-8">
      {/* Header Banner */}
      <div className="rounded-3xl bg-gradient-to-r from-slate-950 via-indigo-950 to-sky-950 p-6 text-white md:p-8 border border-white/10 shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-2xl bg-sky-500/20 text-sky-400 flex items-center justify-center">
              <Users className="h-6 w-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <Badge variant="secondary" className="bg-sky-500/20 text-sky-200 border-sky-400/30 text-xs font-bold">
                  SGPC Admissions & Outreach
                </Badge>
                {isCentral ? (
                  <Badge className="bg-amber-500 text-slate-950 font-black text-xs">
                    Central Management View
                  </Badge>
                ) : (
                  <Badge className="bg-emerald-500 text-slate-950 font-black text-xs">
                    Branch Portal Desk
                  </Badge>
                )}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Link href="/school-enquiry" target="_blank">
              <Button size="sm" variant="outline" className="border-sky-400/40 text-sky-200 hover:bg-sky-500/20 text-xs font-bold gap-1.5 h-8">
                <ExternalLink className="h-3.5 w-3.5" /> Public Enquiry Form
              </Button>
            </Link>
            <Button size="sm" onClick={load} disabled={loading} className="bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs gap-1.5 h-8">
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
            </Button>
          </div>
        </div>
        <h1 className="mt-4 text-3xl font-black md:text-4xl text-white">School Enquiry Desk</h1>
        <p className="mt-2 text-sm text-slate-300 font-medium max-w-3xl">
          {isCentral 
            ? 'Unified central repository of admission inquiries from all 53 SGPC Institutions. Direct synchronization across Head Office, Management, and individual Branch Desks.'
            : `Branch Admission Desk. Review student inquiries received from the public portal routed directly to this school branch.`}
        </p>
      </div>

      {/* Metrics Row */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="border border-slate-200 dark:border-slate-800 shadow-sm">
          <CardContent className="p-5">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-400">Total Enquiries</p>
            <p className="text-3xl font-black text-slate-950 dark:text-white mt-1">{items.length}</p>
          </CardContent>
        </Card>
        <Card className="border border-slate-200 dark:border-slate-800 shadow-sm">
          <CardContent className="p-5">
            <p className="text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">New & Pending Enquiries</p>
            <p className="text-3xl font-black text-amber-600 dark:text-amber-400 mt-1">{fresh}</p>
          </CardContent>
        </Card>
        <Card className="border border-slate-200 dark:border-slate-800 shadow-sm">
          <CardContent className="p-5">
            <p className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">In Contact / Scheduled / Admitted</p>
            <p className="text-3xl font-black text-emerald-600 dark:text-emerald-400 mt-1">{converted}</p>
          </CardContent>
        </Card>
      </div>

      {/* Register & Filters */}
      <Card className="border border-slate-200 dark:border-slate-800 shadow-md">
        <CardHeader>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-xl font-black text-slate-950 dark:text-white">Admission Enquiry Register</CardTitle>
              <CardDescription className="text-slate-700 dark:text-slate-300 font-medium">
                Call parents directly, update interview/visit status, and record admission decisions.
              </CardDescription>
            </div>
            <div className="text-xs text-slate-600 dark:text-slate-400 font-bold">
              Showing {filtered.length} of {items.length} records
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-12">
            <div className="relative sm:col-span-6">
              <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
              <Input 
                className="pl-9 font-medium" 
                placeholder="Search by student, parent, phone, city, or inquiry #..." 
                value={search} 
                onChange={e => setSearch(e.target.value)}
              />
            </div>

            <div className="sm:col-span-3">
              <Select value={status} onValueChange={setStatus}>
                <SelectTrigger className="font-semibold">
                  <SelectValue placeholder="All Statuses" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all" className="font-bold">All Statuses</SelectItem>
                  {['New', 'Contacted', 'Visit Scheduled', 'Admitted', 'Not Interested', 'Closed'].map(s => (
                    <SelectItem key={s} value={s} className="font-medium">{s}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {isCentral && distinctSchools.length > 1 && (
              <div className="sm:col-span-3">
                <Select value={selectedSchool} onValueChange={setSelectedSchool}>
                  <SelectTrigger className="font-semibold truncate">
                    <SelectValue placeholder="Filter by School" />
                  </SelectTrigger>
                  <SelectContent className="max-h-72">
                    <SelectItem value="all" className="font-bold">All SGPC Institutions</SelectItem>
                    {distinctSchools.map(sch => (
                      <SelectItem key={sch} value={sch} className="font-medium text-xs">{sch}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>

          {loading ? (
            <div className="py-16 text-center text-sm font-bold text-slate-600 dark:text-slate-400 flex flex-col items-center justify-center gap-2">
              <RefreshCw className="h-6 w-6 animate-spin text-amber-500" />
              Loading enquiries...
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-16 text-center text-sm font-bold text-slate-600 dark:text-slate-400">
              No admission enquiries found matching the selected filters.
            </div>
          ) : (
            <div className="grid gap-3">
              {filtered.map(item => (
                <div 
                  key={item.id} 
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-4 shadow-sm hover:shadow-md transition-shadow"
                >
                  <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                    <div className="min-w-0 space-y-1.5 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-black text-base text-slate-950 dark:text-white">{item.studentName}</h3>
                        <Badge className={
                          item.status === 'New' 
                            ? 'bg-amber-500 text-slate-950 font-black' 
                            : item.status === 'Admitted'
                            ? 'bg-emerald-600 text-white font-bold'
                            : 'bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-200 font-bold'
                        }>
                          {item.status}
                        </Badge>
                        <span className="text-xs font-mono font-bold text-slate-600 dark:text-slate-400">
                          {item.inquiryNo}
                        </span>
                        {item.branchId && (
                          <Badge variant="outline" className="border-sky-400 text-sky-800 dark:text-sky-300 font-mono text-[10px]">
                            Branch: {item.branchId}
                          </Badge>
                        )}
                      </div>

                      <p className="text-sm text-slate-800 dark:text-slate-300 font-bold">
                        Parent: <span className="text-slate-950 dark:text-white">{item.parentName}</span> · Applying For Class: <span className="text-amber-800 dark:text-amber-400">{item.classApplyingFor}</span>
                      </p>

                      <div className="flex flex-wrap items-center gap-3 text-xs text-slate-700 dark:text-slate-300 font-semibold">
                        <span className="flex items-center gap-1 text-slate-900 dark:text-slate-100 font-bold">
                          <Building2 className="h-3.5 w-3.5 text-amber-500" /> {item.schoolName}
                        </span>
                        {item.city && <span>· {item.city}</span>}
                        {item.email && (
                          <span className="flex items-center gap-1 text-slate-600 dark:text-slate-400">
                            <Mail className="h-3.5 w-3.5" /> {item.email}
                          </span>
                        )}
                        <span>· {item.createdAt ? new Date(item.createdAt).toLocaleString() : ''}</span>
                      </div>

                      {item.message && (
                        <div className="mt-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 p-2.5 text-xs text-slate-800 dark:text-slate-200 font-medium border border-slate-200/60 dark:border-slate-700">
                          <span className="font-bold text-slate-900 dark:text-white">Note/Message:</span> {item.message}
                        </div>
                      )}
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2 pt-1 md:pt-0">
                      <Button asChild size="sm" className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold h-9">
                        <a href={'tel:' + item.phone}>
                          <Phone className="mr-1.5 h-4 w-4" /> Call {item.phone}
                        </a>
                      </Button>

                      <Select 
                        value={item.status} 
                        onValueChange={v => updateStatus(item, v)}
                        disabled={saving === item.id}
                      >
                        <SelectTrigger className="w-44 h-9 font-bold">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {['New', 'Contacted', 'Visit Scheduled', 'Admitted', 'Not Interested', 'Closed'].map(s => (
                            <SelectItem key={s} value={s} className="font-bold">{s}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
