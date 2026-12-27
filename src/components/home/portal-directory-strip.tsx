'use client';

import * as React from 'react';
import Link from 'next/link';
import { PORTAL_REGISTRY, type PortalId } from '@/lib/portal-registry';
import { ArrowRight, ShieldCheck } from 'lucide-react';

type Tier = 'Central Governance' | 'Institutional Operations' | 'Self-Service' | 'Platform Technical';

const PORTAL_META: Record<PortalId, { loginHref: string; tier: Tier; note: string }> = {
  secretary_education: {
    loginHref: '/login/admin',
    tier: 'Central Governance',
    note: 'Central oversight & final approval gate (≥ ₹5,000).',
  },
  assistant_director: {
    loginHref: '/login/admin',
    tier: 'Central Governance',
    note: 'Academic oversight, progress reviews & assigned leaves.',
  },
  auditor: {
    loginHref: '/login/admin',
    tier: 'Central Governance',
    note: 'Financial verification, reconciliation & audit trail.',
  },
  head_office: {
    loginHref: '/login/admin',
    tier: 'Central Governance',
    note: 'Central office operations, budgets & authorized controls.',
  },
  principal: {
    loginHref: '/login/branch',
    tier: 'Institutional Operations',
    note: 'School leadership, first-stage reviews & academic control.',
  },
  branch: {
    loginHref: '/login/branch',
    tier: 'Institutional Operations',
    note: 'Daily finance, fees, attendance, purchases & reports.',
  },
  staff: {
    loginHref: '/login/staff',
    tier: 'Self-Service',
    note: 'Personal payslips, attendance, leave requests & timetable.',
  },
  student: {
    loginHref: '/login/student',
    tier: 'Self-Service',
    note: 'Timetable, assignments, exams & fee payment portal.',
  },
  developer: {
    loginHref: '/login/super-admin',
    tier: 'Platform Technical',
    note: 'Technical diagnostics & governance only (zero operational approvals).',
  },
};

const ORDER: PortalId[] = [
  'secretary_education',
  'assistant_director',
  'auditor',
  'head_office',
  'principal',
  'branch',
  'staff',
  'student',
  'developer',
];

/**
 * Unified 9-Role Sovereign Portal Directory derived directly from PORTAL_REGISTRY.
 * Never grants permissions on click — opens existing verified login routes only.
 */
export function PortalDirectoryStrip() {
  return (
    <section
      id="all-portals-directory"
      className="relative z-10 border-y border-[#d4a843]/25 bg-[#061321] py-16 text-[#f4f0e7]"
      aria-label="All 9 canonical SGPC Ledger portals"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-widest text-[#f5d98b]">
              <ShieldCheck className="h-3.5 w-3.5" />
              Canonical 9-Role Registry · <span lang="pa">ਪੋਰਟਲ ਡਾਇਰੈਕਟਰੀ</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-black tracking-tight">
              Every Role. <span className="font-serif italic font-normal text-[#f5d98b]">Dedicated Command Centre.</span>
            </h2>
          </div>
          <p className="max-w-md text-xs text-[#9ab0bf]">
            Synced directly with <code>PORTAL_REGISTRY</code>. Access is enforced server-side upon sign-in; Developer Portal carries zero operational approval authority.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {ORDER.map((id) => {
            const def = PORTAL_REGISTRY[id];
            const meta = PORTAL_META[id];
            return (
              <Link
                key={id}
                href={meta.loginHref}
                className="group relative flex flex-col justify-between gap-3 rounded-2xl border border-white/10 bg-[#0b2842]/70 p-5 backdrop-blur-md transition-all duration-200 hover:-translate-y-1 hover:border-[#d4a843]/60 hover:bg-[#0f3454]/80 hover:shadow-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#d4a843]"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full border border-[#d4a843]/35 bg-[#d4a843]/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#f5d98b]">
                      {meta.tier}
                    </span>
                    <ArrowRight className="h-4 w-4 text-[#d4a843] transition-transform duration-200 group-hover:translate-x-1" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-white">{def.label}</h3>
                    <p className="text-xs text-[#f5d98b]/85" lang="pa">{def.labelPunjabi}</p>
                  </div>
                  <p className="text-xs text-[#b8c8d1] leading-relaxed">{meta.note}</p>
                </div>
                <div className="font-mono text-[10px] uppercase tracking-wider text-[#9ab0bf]">
                  Sign in → {meta.loginHref}
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}
