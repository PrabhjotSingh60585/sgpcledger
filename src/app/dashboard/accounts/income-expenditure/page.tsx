'use client';

import * as React from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ArrowLeft, TrendingUp, ShieldCheck, FileSpreadsheet, BookOpen } from 'lucide-react';
import { IncomeExpenditureStatement } from '@/components/accounts/income-expenditure-statement';

export default function IncomeExpenditurePage() {
  return (
    <div className="space-y-6 text-slate-900 pb-16">
      {/* HEADER */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b pb-5">
        <div>
          <div className="flex items-center gap-3">
            <Link href="/dashboard/accounts">
              <Button
                variant="outline"
                size="icon"
                className="h-10 w-10 rounded-2xl border-slate-300 hover:bg-slate-100 shadow-sm"
              >
                <ArrowLeft className="h-4 w-4" />
              </Button>
            </Link>
            <div className="h-10 w-10 rounded-2xl bg-amber-500/20 text-amber-600 flex items-center justify-center font-black shadow-inner">
              ੴ
            </div>
            <div>
              <h1 className="text-2xl md:text-3xl font-black uppercase tracking-tight text-slate-900">
                Profit & Loss / Income & Expenditure Statement
              </h1>
              <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest">
                ਆਮਦਨ ਅਤੇ ਖਰਚਾ ਲੇਖਾ • Profit & Loss using the integrated live financial flow
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link href="/dashboard/accounts/reports#ledger-statement">
            <Button
              variant="outline"
              size="sm"
              className="h-9 px-3 rounded-xl font-black text-xs border-violet-300 text-violet-800 bg-violet-50 hover:bg-violet-100 gap-1.5 shadow-sm"
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span>Open Full Ledger</span>
            </Button>
          </Link>
          <Badge
            variant="outline"
            className="border-emerald-500/40 text-emerald-800 bg-emerald-50 text-xs font-black uppercase px-3 py-1.5 shadow-sm"
          >
            <ShieldCheck className="h-3.5 w-3.5 mr-1.5 text-emerald-600" />
            Automatic Transaction Integration (Zero Duplication)
          </Badge>
          <Link href="/dashboard/accounts/excel-ledger">
            <Button
              variant="outline"
              size="sm"
              className="h-9 px-3 rounded-xl font-black text-xs border-emerald-300 text-emerald-800 bg-emerald-50 hover:bg-emerald-100 gap-1.5 shadow-sm"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
              <span>In-App Excel Studio</span>
            </Button>
          </Link>
        </div>
      </div>

      {/* CORE INTEGRATED STATEMENT */}
      <IncomeExpenditureStatement />
    </div>
  );
}
