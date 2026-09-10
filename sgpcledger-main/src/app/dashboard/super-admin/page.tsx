'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ShieldCheck, Users, Database, Mail } from 'lucide-react';
import { useData } from '@/context/data-context';

export default function SuperAdminPage() {
  const router = useRouter();
  const { currentUserProfile, allUsers, isSuperAdmin } = useData();

  useEffect(() => {
    if (currentUserProfile && !isSuperAdmin) router.replace('/dashboard');
  }, [currentUserProfile, isSuperAdmin, router]);

  if (!isSuperAdmin) return null;

  const admins = allUsers.filter((user) => user.role === 'admin');
  const branches = allUsers.filter((user) => user.role === 'branch');
  const suspended = allUsers.filter((user) => user.status === 'suspended');
  const pending = allUsers.filter((user) => user.inviteStatus === 'pending');

  return (
    <div className="space-y-8">
      <div className="flex items-start gap-4">
        <div className="rounded-2xl bg-slate-900 p-3 text-white shadow-lg"><ShieldCheck className="h-7 w-7" /></div>
        <div>
          <p className="text-xs font-black uppercase tracking-[0.25em] text-primary">Restricted Control Plane</p>
          <h1 className="text-3xl font-black tracking-tight">Super Admin Dashboard</h1>
          <p className="text-muted-foreground">Global administration for {currentUserProfile?.email || 'the institution'}.</p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: 'Administrators', value: admins.length, icon: ShieldCheck },
          { label: 'Branches', value: branches.length, icon: Database },
          { label: 'Pending Invitations', value: pending.length, icon: Mail },
          { label: 'Suspended Users', value: suspended.length, icon: Users },
        ].map(({ label, value, icon: Icon }) => (
          <div key={label} className="rounded-2xl border bg-card p-5 shadow-sm">
            <Icon className="mb-4 h-5 w-5 text-primary" />
            <p className="text-3xl font-black">{value}</p>
            <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{label}</p>
          </div>
        ))}
      </div>

      <div className="rounded-2xl border bg-card p-6 shadow-sm">
        <h2 className="text-lg font-black">Administrative actions</h2>
        <p className="mt-2 text-sm text-muted-foreground">Use User Permissions for account provisioning and lifecycle management. Audit log and system configuration controls can be added here without exposing them to branch users.</p>
      </div>
    </div>
  );
}