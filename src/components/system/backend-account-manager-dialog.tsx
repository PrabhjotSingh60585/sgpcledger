'use client';

import * as React from 'react';
import Link from 'next/link';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { useData } from '@/context/data-context';
import { ExternalLink, Search, ShieldCheck, UserPlus, Users } from 'lucide-react';

export function BackendAccountManagerDialog({ open: externalOpen, onOpenChange }: { open?: boolean; onOpenChange?: (open: boolean) => void } = {}) {
  const [internalOpen, setInternalOpen] = React.useState(false);
  const open = externalOpen ?? internalOpen;
  const setOpen = onOpenChange || setInternalOpen;
  const { allUsers = [] } = useData();
  const [search, setSearch] = React.useState('');
  const users = React.useMemo(() => {
    const query = search.trim().toLowerCase();
    return allUsers.filter(user => !query || [user.displayName, user.email, user.role, user.branchName].some(value => String(value || '').toLowerCase().includes(query)));
  }, [allUsers, search]);

  return <Dialog open={open} onOpenChange={setOpen}>
    {!externalOpen && <DialogTrigger asChild><Button variant="outline" size="sm" className="h-10 gap-2 rounded-xl border-sky-200 font-bold text-sky-800"><Users className="h-4 w-4" />Account Management</Button></DialogTrigger>}
    <DialogContent className="max-h-[90vh] max-w-3xl overflow-hidden rounded-3xl p-0">
      <DialogHeader className="border-b bg-gradient-to-r from-sky-50 to-indigo-50 p-6">
        <DialogTitle className="flex items-center gap-2 text-xl font-black"><Users className="h-5 w-5 text-sky-700" />Account Management</DialogTitle>
        <DialogDescription>Find existing accounts or add staff through the guided onboarding workflow. Existing records remain intact.</DialogDescription>
      </DialogHeader>
      <div className="space-y-4 overflow-y-auto p-6">
        <div className="grid gap-3 sm:grid-cols-2">
          <Link href="/dashboard/user-management?tab=onboard" onClick={() => setOpen(false)}><Button className="h-12 w-full justify-start gap-2 bg-sky-700 text-white hover:bg-sky-800"><UserPlus className="h-4 w-4" />Add or onboard an account</Button></Link>
          <Link href="/dashboard/user-management?tab=members" onClick={() => setOpen(false)}><Button variant="outline" className="h-12 w-full justify-start gap-2"><ShieldCheck className="h-4 w-4" />Manage roles and access</Button></Link>
        </div>
        <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4"><div className="rounded-xl bg-white p-2 text-sky-800"><Users className="h-5 w-5" /></div><div><p className="text-sm font-black text-slate-900">{allUsers.length} registered accounts</p><p className="text-xs text-slate-600">Use search to locate an account, then open its profile in User Management.</p></div></div>
        <div className="relative"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><Input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search name, email, role or branch…" className="h-11 rounded-xl pl-10" /></div>
        <div className="max-h-[42vh] divide-y overflow-y-auto rounded-2xl border border-slate-200">
          {users.length ? users.map(user => <div key={user.uid} className="flex flex-wrap items-center justify-between gap-3 p-4"><div className="min-w-0"><p className="truncate text-sm font-bold text-slate-900">{user.displayName || user.email || 'Unnamed account'}</p><p className="truncate text-xs text-slate-500">{user.email || user.uid}</p></div><div className="flex items-center gap-2"><Badge variant="outline">{user.role || 'user'}</Badge><Link href={`/dashboard/user-management?tab=members&search=${encodeURIComponent(user.email || user.uid)}`} onClick={() => setOpen(false)}><Button size="sm" variant="outline" className="gap-1.5">Open profile <ExternalLink className="h-3.5 w-3.5" /></Button></Link></div></div>) : <p className="p-8 text-center text-sm text-slate-500">No accounts match this search.</p>}
        </div>
      </div>
    </DialogContent>
  </Dialog>;
}
