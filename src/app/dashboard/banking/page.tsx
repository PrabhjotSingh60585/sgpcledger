'use client';

import * as React from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { useLanguage } from '@/context/language-context';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card } from '@/components/ui/card';
import { Scale, FileCheck2, Landmark, Building2, Sparkles, CreditCard } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { BRSClient } from '@/app/dashboard/brs/brs-client';
import { ChequeRegisterClient } from '@/app/dashboard/cheque-register/cheque-register-client';
import MyBankDetailsClient from '@/app/dashboard/my-bank-details/page';
import { StatutoryPaymentDialog } from '@/components/salary/statutory-payment-dialog';
import { useData } from '@/context/data-context';

function BankingHubContent() {
  const { isPunjabi } = useLanguage();
  const { salaries } = useData();
  const searchParams = useSearchParams();
  const router = useRouter();

  const tabParam = searchParams.get('tab');
  const validTabs = ['accounts', 'cheques', 'brs'];
  const defaultTab = validTabs.includes(tabParam || '') ? (tabParam as string) : 'accounts';
  const [activeTab, setActiveTab] = React.useState<string>(defaultTab);
  const [statutoryOpen, setStatutoryOpen] = React.useState(false);

  const today = new Date();

  React.useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam);
    }
  }, [tabParam]);

  const handleTabChange = (val: string) => {
    setActiveTab(val);
    router.replace(`/dashboard/banking?tab=${val}`, { scroll: false });
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-16">
      {/* Top Header Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-slate-900 via-sky-950 to-slate-900 border border-white/10 shadow-2xl p-6 md:p-8 text-white">
        <div className="absolute top-0 right-0 p-8 opacity-10 pointer-events-none">
          <Landmark className="h-44 w-44" />
        </div>
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-500/20 border border-cyan-400/30 text-cyan-300 text-xs font-semibold uppercase tracking-wider">
              <Sparkles className="h-3.5 w-3.5 text-cyan-300" />
              {isPunjabi ? 'ਕੇਂਦਰੀ ਵਿੱਤੀ ਅਤੇ ਬੈਂਕਿੰਗ ਹੱਬ' : 'Institutional Banking & Treasury Hub'}
            </div>
            <h1 className="text-2xl md:text-4xl font-extrabold tracking-tight">
              {isPunjabi ? 'ਬੈਂਕਿੰਗ ਪ੍ਰਬੰਧਨ ਕੇਂਦਰ' : 'Unified Banking Hub'}
            </h1>
            <p className="text-sm md:text-base text-slate-300 max-w-2xl">
              {isPunjabi
                ? 'ਬੈਂਕ ਮਿਲਾਨ (BRS), ਚੈੱਕ ਰਜਿਸਟਰ ਅਤੇ ਸ਼ਾਖਾ ਬੈਂਕ ਖਾਤਿਆਂ ਦਾ ਸੰਪੂਰਨ ਏਕੀਕ੍ਰਿਤ ਪੋਰਟਲ।'
                : 'Workflow: Bank ledgers and balances sync from Tally. Import bank statements separately for reconciliation (BRS); statements do not create or edit accounts.'}
            </p>
          </div>

          <div className="shrink-0 flex flex-wrap gap-2">
            <Button asChild size="sm" variant="outline" className="border-cyan-400/40 bg-cyan-500/10 text-cyan-100 hover:bg-cyan-500/20">
              <Link href="/dashboard/pos"><CreditCard className="mr-2 h-4 w-4"/>Universal POS</Link>
            </Button>
            <Button
              size="sm"
              onClick={() => setStatutoryOpen(true)}
              className="bg-gradient-to-r from-purple-600 via-indigo-600 to-blue-700 hover:from-purple-700 hover:to-indigo-700 text-white font-black rounded-2xl h-11 px-5 shadow-lg gap-2 active:scale-95 transition-all text-xs"
            >
              <Landmark className="h-4 w-4 text-amber-300" />
              <span>Pay ESI, EPF & TDS (Govt Portals)</span>
            </Button>
          </div>
        </div>
      </div>

      <StatutoryPaymentDialog
        open={statutoryOpen}
        onOpenChange={setStatutoryOpen}
        salaries={salaries}
        month={today.getMonth() + 1}
        year={today.getFullYear()}
      />

      {/* Main Tabs */}
      <Tabs value={activeTab} onValueChange={handleTabChange} className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-3">
          <TabsList className="bg-slate-100 dark:bg-slate-900 p-1.5 rounded-2xl h-auto flex flex-wrap gap-1">
            <TabsTrigger
              value="accounts"
              className="rounded-xl px-4 py-2.5 font-bold text-xs gap-2 data-[state=active]:bg-white dark:data-[state=active]:bg-slate-800 data-[state=active]:shadow-md transition-all"
            >
              <Landmark className="h-4 w-4 text-blue-600" />
              {isPunjabi ? 'ਬੈਂਕ ਖਾਤੇ' : 'Bank Accounts'}
            </TabsTrigger>

            <TabsTrigger
              value="cheques"
              className="rounded-xl px-4 py-2.5 font-bold text-xs gap-2 data-[state=active]:bg-white dark:data-[state=active]:bg-slate-800 data-[state=active]:shadow-md transition-all"
            >
              <FileCheck2 className="h-4 w-4 text-rose-600" />
              {isPunjabi ? 'ਚੈੱਕ ਰਜਿਸਟਰ' : 'Cheques Register'}
            </TabsTrigger>


            <TabsTrigger
              value="brs"
              className="rounded-xl px-4 py-2.5 font-bold text-xs gap-2 data-[state=active]:bg-white dark:data-[state=active]:bg-slate-800 data-[state=active]:shadow-md transition-all"
            >
              <Scale className="h-4 w-4 text-cyan-600" />
              {isPunjabi ? 'ਬੈਂਕ ਮਿਲਾਨ (BRS)' : 'BRS Reconciliation'}
            </TabsTrigger>

          </TabsList>
        </div>

        <TabsContent value="brs" className="space-y-4 m-0 focus-visible:ring-0">
          <BRSClient />
        </TabsContent>

        <TabsContent value="cheques" className="space-y-4 m-0 focus-visible:ring-0">
          <ChequeRegisterClient />
        </TabsContent>

        <TabsContent value="accounts" className="space-y-4 m-0 focus-visible:ring-0">
          <MyBankDetailsClient />
        </TabsContent>
      </Tabs>
    </div>
  );
}

export default function BankingPage() {
  return (
    <React.Suspense fallback={<div className="p-8 text-center text-sm font-bold text-muted-foreground">Loading Banking Hub...</div>}>
      <BankingHubContent />
    </React.Suspense>
  );
}
