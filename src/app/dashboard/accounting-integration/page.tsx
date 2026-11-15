'use client';

import * as React from 'react';
import { useState } from 'react';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Layers, FileSpreadsheet, Radio, GitMerge, BookOpen, History, HelpCircle, FileCode } from 'lucide-react';
import TallyIntegrationPage from '@/app/dashboard/accounts/tally-integration/page';
import { FinancialManagementCentre } from '@/components/finance-centre/financial-management-centre';

export default function AccountingIntegrationDashboardPage() {
  const [integrationMode, setIntegrationMode] = useState<'15_slides' | 'tally_import'>('15_slides');

  return (
    <div className="space-y-6 pb-20 max-w-[1600px] mx-auto text-slate-900 animate-in fade-in duration-300">
      {/* Top Header Mode Switcher: 15 Slides ERP Integration vs Tally Import Desk */}
      <div className="bg-white/95 backdrop-blur-md p-3 rounded-3xl border border-slate-200/90 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 pl-2">
          <div className="h-10 w-10 rounded-2xl bg-gradient-to-tr from-emerald-500 to-teal-700 text-white flex items-center justify-center font-black shadow-md shadow-emerald-500/20">
            <Layers className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-base font-black text-slate-900 tracking-tight">
              Accounting Integration Centre
            </h1>
            <p className="text-xs text-slate-500 font-medium">
              15-Slide Master ERP Integration Engine • TallyPrime Live Gateway &amp; Ledger Mapping Desk
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-2xl border border-slate-200">
          <button
            type="button"
            onClick={() => setIntegrationMode('15_slides')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all ${
              integrationMode === '15_slides'
                ? 'bg-slate-900 text-white shadow-md'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/70'
            }`}
          >
            <Layers className="h-3.5 w-3.5 text-emerald-400" />
            <span>15 Operational Slides (ERP)</span>
          </button>
          <button
            type="button"
            onClick={() => setIntegrationMode('tally_import')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all ${
              integrationMode === 'tally_import'
                ? 'bg-orange-600 text-white shadow-md'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/70'
            }`}
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-amber-200" />
            <span>Tally Import &amp; Sync Desk</span>
          </button>
        </div>
      </div>

      {/* Primary Slide Content */}
      {integrationMode === '15_slides' ? (
        <div className="space-y-6">
          <FinancialManagementCentre />
        </div>
      ) : (
        <div className="space-y-6">
          <TallyIntegrationPage />
        </div>
      )}
    </div>
  );
}
