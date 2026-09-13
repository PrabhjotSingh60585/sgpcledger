'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { setActiveOfflineSession } from '@/lib/offline-auth';
import { useToast } from '@/hooks/use-toast';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { 
  Users, 
  ShieldCheck, 
  Building2, 
  UserCheck, 
  Receipt, 
  Package, 
  Check, 
  ArrowRightLeft,
  Sparkles,
  Zap
} from 'lucide-react';
import { cn } from '@/lib/utils';
import type { UserProfile } from '@/lib/types';

export interface TestingPersona {
  uid: string;
  displayName: string;
  email: string;
  role: 'superadmin' | 'branch' | 'user';
  designation: string;
  subheader: string;
  branchId: string;
  branchName: string;
  badgeLabel: string;
  badgeColor: string;
  icon: any;
  capabilities: string;
}

export const OFFICIAL_TEST_PERSONAS: TestingPersona[] = [
  {
    uid: 'prabhjotsinghmusic-superadmin',
    displayName: 'Prabhjot Singh (Super Admin)',
    email: 'prabhjotsinghmusic@gmail.com',
    role: 'superadmin',
    designation: 'Supreme System Architect & Super Administrator',
    subheader: 'Supreme Central Authority (Zero Branch Lock)',
    branchId: '',
    branchName: 'Supreme Central Governance (No Branch Affiliation)',
    badgeLabel: '1. Super Admin',
    badgeColor: 'bg-amber-600 text-white',
    icon: ShieldCheck,
    capabilities: 'Master System Governance, Global SMTP, Database & Security Lockout Controls',
  },
  {
    uid: '8zH7VYp5CzOTFTowKJiwcPf9f023',
    displayName: 'Japal Singh (Super Admin)',
    email: 'babaajapalsingh@gmail.com',
    role: 'superadmin',
    designation: 'Central IT Director & Super Administrator',
    subheader: 'SGPC Headquarters Amritsar',
    branchId: 'sgpc-central-hq',
    branchName: 'Central SGPC Secretariat Amritsar',
    badgeLabel: '1. Super Admin',
    badgeColor: 'bg-amber-600 text-white',
    icon: ShieldCheck,
    capabilities: 'Master System Governance, Global SMTP, Database & Security Lockout Controls',
  },
  {
    uid: 'branch-mgr-amritsar-001',
    displayName: 'Principal Gurmeet Singh',
    email: 'principal.amritsar@sgpc.org',
    role: 'branch',
    designation: 'Institutional Principal & Branch Head',
    subheader: 'Sri Guru Ram Das Institute Branch',
    branchId: 'branch-amritsar-01',
    branchName: 'SGRD Amritsar Branch #01',
    badgeLabel: '2. Branch Admin',
    badgeColor: 'bg-blue-600 text-white',
    icon: Building2,
    capabilities: 'Branch-Level Authorizations, Budgets, and Executive Override of HR Duties',
  },
  {
    uid: 'hr-officer-amritsar-002',
    displayName: 'Harpreet Kaur (HR Officer)',
    email: 'hr.officer@sgpc.org',
    role: 'user',
    designation: 'Head of HR & Establishment',
    subheader: 'Staff Registry & Leaves Verification',
    branchId: 'branch-amritsar-01',
    branchName: 'SGRD Amritsar Branch #01',
    badgeLabel: '3. HR & Duty Holder',
    badgeColor: 'bg-emerald-600 text-white',
    icon: UserCheck,
    capabilities: 'Stage 1 Leave Verifications, Staff Service Books, Profile Update Audits',
  },
  {
    uid: 'accounts-officer-amritsar-003',
    displayName: 'Manmohan Singh (Finance Head)',
    email: 'accounts.head@sgpc.org',
    role: 'user',
    designation: 'Chief Accounts Officer',
    subheader: 'Double-Entry Ledgers & Budget Allocations',
    branchId: 'branch-amritsar-01',
    branchName: 'SGRD Amritsar Branch #01',
    badgeLabel: '4. Accounts Officer',
    badgeColor: 'bg-purple-600 text-white',
    icon: Receipt,
    capabilities: 'Vouchers, Bank Reconciliation, Purchase Order Bill Settlements, Salary Payroll',
  },
  {
    uid: 'store-keeper-amritsar-004',
    displayName: 'Kulwinder Singh (Store In-Charge)',
    email: 'store.keeper@sgpc.org',
    role: 'user',
    designation: 'Store Keeper & Procurement Clerk',
    subheader: 'Procurement Requisitions & Store GRN',
    branchId: 'branch-amritsar-01',
    branchName: 'SGRD Amritsar Branch #01',
    badgeLabel: '5. Staff / Store',
    badgeColor: 'bg-rose-600 text-white',
    icon: Package,
    capabilities: 'Submits Leave Applications, Creates PO Requisitions, Logs Goods Receipt Notes',
  },
];

export function UserSwitcher() {
  const { currentUserProfile, allUsers, setSelectedUserIdForAdmin } = useData();
  const { toast } = useToast();
  const [open, setOpen] = React.useState(false);
  const [isSwitching, setIsSwitching] = React.useState(false);

  const currentEmail = currentUserProfile?.email?.toLowerCase() || '';
  const currentUid = currentUserProfile?.uid || '';

  const handleSelectPersona = (p: TestingPersona) => {
    setIsSwitching(true);
    try {
      const profile: UserProfile = {
        uid: p.uid,
        id: p.uid,
        displayName: p.displayName,
        name: p.displayName,
        email: p.email,
        role: p.role,
        designation: p.designation,
        subheader: p.subheader,
        branchId: p.branchId || undefined,
        branchName: p.branchName || undefined,
      };

      setActiveOfflineSession(profile);
      setSelectedUserIdForAdmin(null);

      toast({
        title: `Switched User: ${p.displayName}`,
        description: `Active Role: ${p.role.toUpperCase()} | ${p.designation}`,
      });

      setOpen(false);

      setTimeout(() => {
        if (typeof window !== 'undefined') {
          window.location.reload();
        }
      }, 300);
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Switch Failed', description: e.message });
      setIsSwitching(false);
    }
  };

  const handleSelectExistingUser = (user: UserProfile) => {
    setIsSwitching(true);
    try {
      setActiveOfflineSession(user);
      setSelectedUserIdForAdmin(null);

      toast({
        title: `Switched User: ${user.displayName || user.email}`,
        description: `Active Role: ${(user.role || 'user').toUpperCase()}`,
      });

      setOpen(false);

      setTimeout(() => {
        if (typeof window !== 'undefined') {
          window.location.reload();
        }
      }, 300);
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Switch Failed', description: e.message });
      setIsSwitching(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className="h-10 px-3 md:px-4 rounded-2xl border-primary/20 bg-primary/5 hover:bg-primary/10 text-primary font-black text-[10px] md:text-xs uppercase tracking-wider gap-2 shadow-sm shrink-0"
          title="Switch User Persona (Up to 5 Test Roles)"
        >
          <ArrowRightLeft className="h-4 w-4 text-primary" />
          <span className="hidden sm:inline">Switch User</span>
          <Badge variant="secondary" className="h-4 px-1.5 text-[9px] font-black bg-primary text-white border-none rounded-full">
            5 Roles
          </Badge>
        </Button>
      </DialogTrigger>

      <DialogContent className="sm:max-w-[620px] rounded-[2.5rem] p-6 md:p-8 border-none shadow-2xl bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 max-h-[90vh] overflow-y-auto custom-scrollbar">
        <DialogHeader className="space-y-2">
          <div className="flex items-center gap-3">
            <div className="h-11 w-11 rounded-2xl bg-primary/10 text-primary flex items-center justify-center shadow-inner">
              <Users className="h-6 w-6" />
            </div>
            <div>
              <Badge variant="outline" className="text-[9px] font-black uppercase tracking-widest text-primary border-primary/30">
                Workflow Testing Hub
              </Badge>
              <DialogTitle className="text-xl font-black uppercase tracking-tight text-slate-900 dark:text-white mt-0.5">
                Switch User Persona (5 Key Roles)
              </DialogTitle>
            </div>
          </div>
          <DialogDescription className="text-xs text-muted-foreground leading-relaxed">
            Instantly switch between institutional roles to test multi-role workflows live (e.g. Store Keeper PO Requisitions → HR Leave Verification → Branch Executive Override).
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 pt-4">
          <div className="space-y-2.5">
            <p className="text-[10px] font-black uppercase tracking-wider text-muted-foreground px-1">
              Official Institutional Test Personas (5)
            </p>

            <div className="space-y-2.5">
              {OFFICIAL_TEST_PERSONAS.map((p) => {
                const IconComponent = p.icon;
                const isActive = currentEmail === p.email.toLowerCase() || currentUid === p.uid;

                return (
                  <button
                    key={p.uid}
                    type="button"
                    disabled={isSwitching}
                    onClick={() => handleSelectPersona(p)}
                    className={cn(
                      "w-full text-left p-4 rounded-2xl border-2 transition-all flex items-start gap-4 group relative",
                      isActive
                        ? "border-primary bg-primary/5 shadow-md ring-2 ring-primary/20"
                        : "border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30 hover:border-primary/40 hover:bg-white dark:hover:bg-slate-800"
                    )}
                  >
                    <div className={cn(
                      "h-11 w-11 rounded-xl flex items-center justify-center shrink-0 shadow-sm transition-transform group-hover:scale-105",
                      isActive ? "bg-primary text-white" : "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border"
                    )}>
                      <IconComponent className="h-5 w-5" />
                    </div>

                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-black text-sm uppercase tracking-tight text-slate-900 dark:text-white">
                          {p.displayName}
                        </span>
                        <Badge className={cn("text-[9px] font-black uppercase px-2 py-0.5 border-none", p.badgeColor)}>
                          {p.badgeLabel}
                        </Badge>
                        {isActive && (
                          <Badge variant="outline" className="text-[9px] font-black uppercase px-2 py-0.5 border-primary text-primary bg-primary/10">
                            ✓ Currently Active
                          </Badge>
                        )}
                      </div>

                      <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        {p.designation} &bull; <span className="font-mono text-[11px] text-muted-foreground">{p.email}</span>
                      </p>

                      <p className="text-[11px] text-muted-foreground line-clamp-1">
                        {p.capabilities}
                      </p>
                    </div>

                    {isActive && (
                      <div className="h-6 w-6 rounded-full bg-primary text-white flex items-center justify-center shrink-0 self-center shadow">
                        <Check className="h-3.5 w-3.5 stroke-[3]" />
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Additional Registered Database Users (if any) */}
          {allUsers && allUsers.length > 0 && (
            <div className="space-y-2 pt-2 border-t">
              <p className="text-[10px] font-black uppercase tracking-wider text-muted-foreground px-1">
                Registered Database Accounts ({allUsers.length})
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto custom-scrollbar p-1">
                {allUsers.slice(0, 6).map((u) => {
                  const isActive = currentEmail === u.email?.toLowerCase() || currentUid === u.uid;
                  return (
                    <button
                      key={u.uid}
                      type="button"
                      disabled={isSwitching}
                      onClick={() => handleSelectExistingUser(u)}
                      className={cn(
                        "p-3 rounded-xl border text-left text-xs transition-all flex flex-col gap-1",
                        isActive
                          ? "border-primary bg-primary/10 font-bold"
                          : "border-slate-200 dark:border-slate-800 hover:border-primary/40 bg-white dark:bg-slate-900"
                      )}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-black text-xs uppercase truncate max-w-[160px]">
                          {u.displayName || u.name || u.email}
                        </span>
                        <Badge variant="secondary" className="text-[8px] font-black uppercase">
                          {u.role || 'user'}
                        </Badge>
                      </div>
                      <span className="text-[10px] text-muted-foreground truncate font-mono">
                        {u.email}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
