'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { ArrowUpRight, Search } from 'lucide-react';
import { CENTRAL_SLIDE_REGISTRY } from '@/lib/central-permission-registry';
import type { GatewayCommand } from '@/lib/desktop-command-registry';
import { useLanguage } from '@/context/language-context';
import { useData } from '@/context/data-context';
import { resolvePortalIdSafe } from '@/lib/portal-registry';

const InstitutionalAnalytics = dynamic(() => import('./institutional-analytics'), {
  loading: () => <p role="status" className="p-4 text-sm">Loading institutional dashboard…</p>,
});

export function ExploreLedger({ commands, onSearch }: { commands: GatewayCommand[]; onSearch: () => void }) {
  const { isPunjabi } = useLanguage();
  const data = useData();
  const portal = resolvePortalIdSafe(data.currentUserRole, data.currentUserProfile?.role);
  const modules = new Map<string, GatewayCommand[]>();
  for (const command of commands) {
    if (command.category === 'home' || !command.path.startsWith('/dashboard')) continue;
    const group = modules.get(command.module) ?? [];
    group.push(command);
    modules.set(command.module, group);
  }
  return (
    <div className="space-y-6 py-5">
      {['auditor', 'branch', 'principal', 'secretary_education', 'assistant_director'].includes(portal) && (
        <InstitutionalAnalytics commands={commands} />
      )}
      <section aria-label="Explore SGPC Ledger" className="overflow-hidden rounded-lg border bg-card">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b bg-[#102b49] px-5 py-4 text-white">
          <div><h2 className="text-lg font-semibold">Explore SGPC Ledger</h2>
            <p className="text-sm text-slate-200">One platform for complete institutional management</p></div>
          <button type="button" onClick={onSearch} className="flex items-center gap-3 rounded-md border border-white/40 px-3 py-2 text-sm hover:bg-white/10 focus-visible:outline-amber-300">
            <Search size={15} /> Search SGPC Ledger <kbd>Ctrl+K</kbd>
          </button>
        </header>
        <div className="grid divide-y sm:grid-cols-2 xl:grid-cols-3">
          {Array.from(modules, ([module, features]) => {
            const command = features.find(feature => !feature.path.includes('?')) ?? features[0];
            const slide = CENTRAL_SLIDE_REGISTRY.find(item => item.primaryRoute === command.path);
            return <Link key={module} href={command.path} className="group flex items-start justify-between gap-3 border-b border-r p-4 hover:bg-muted focus-visible:ring-2 focus-visible:ring-inset">
              <div><h3 className="font-semibold">{isPunjabi ? command.punjabiLabel || module : module}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{slide?.description ?? features.slice(0, 3).map(item => isPunjabi ? item.punjabiLabel || item.label : item.label).join(' · ')}</p></div>
              <ArrowUpRight size={16} aria-hidden="true" className="mt-1 shrink-0 text-muted-foreground group-hover:text-primary" />
            </Link>;
          })}
        </div>
        <p className="px-5 py-3 text-xs text-muted-foreground">“Empowering institutions through technology, transparency and accountability.”</p>
      </section>
    </div>
  );
}
