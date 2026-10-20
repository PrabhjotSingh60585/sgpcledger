'use client';

import * as React from 'react';
import { useSearchParams } from 'next/navigation';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Contact,
  Ticket,
  ScrollText,
  Palette,
  Sparkles,
  Printer,
  Layout,
  ShieldCheck,
} from 'lucide-react';
import { IdCardsHub } from '@/components/academics/id-cards-hub';
import { BusPassHub } from '@/components/academics/bus-pass-hub';
import { CertificatesHub } from '@/components/academics/certificates-hub';
import { ThemeDesignStudio, AcademicTemplate } from '@/components/academics/theme-design-studio';
import { useData } from '@/context/data-context';
import { useLanguage } from '@/context/language-context';

export function CredentialsBureauHub() {
  const searchParams = useSearchParams();
  const urlTab = searchParams.get('tab');
  const { isPunjabi } = useLanguage();
  const { currentUserProfile } = useData();

  // Navigation tabs: ID Cards, Bus Pass, Certificates
  const [activeTab, setActiveTab] = React.useState<string>(
    urlTab === 'bus_pass' || urlTab === 'bus-pass'
      ? 'bus_pass'
      : urlTab === 'certificates' || urlTab === 'certificate'
      ? 'certificates'
      : 'id_cards'
  );

  // Theme & Template Studio Modal
  const [isStudioOpen, setIsStudioOpen] = React.useState(false);
  const [studioInitialTab, setStudioInitialTab] = React.useState<'id_card' | 'bus_pass' | 'certificate'>('id_card');

  const openStudioFor = (type: 'id_card' | 'bus_pass' | 'certificate') => {
    setStudioInitialTab(type);
    setIsStudioOpen(true);
  };

  return (
    <div className="space-y-6">
      {/* Unified Banner */}
      <div className="rounded-3xl border border-indigo-500/20 bg-gradient-to-r from-blue-950 via-indigo-950 to-slate-900 p-6 md:p-8 text-white shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <Badge className="bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 text-xs font-bold">
              Institutional Credentials Bureau
            </Badge>
            <Badge className="bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[10px] font-bold flex items-center gap-1">
              <ShieldCheck className="h-3 w-3" /> QR-Verified Engine
            </Badge>
          </div>
          <h1 className="text-2xl md:text-3xl font-black tracking-tight text-white">
            {isPunjabi ? 'ਆਈ.ਡੀ ਕਾਰਡ, ਬੱਸ ਪਾਸ ਅਤੇ ਸਰਟੀਫਿਕੇਟ' : 'ID Cards, Bus Pass & Certificates'}
          </h1>
          <p className="text-xs md:text-sm text-white/80 max-w-2xl font-medium">
            Unified designer, batch issuance, and verification registry for student &amp; staff Smart ID Cards, commuter bus passes, and official certificates.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <Button
            onClick={() => openStudioFor(activeTab === 'bus_pass' ? 'bus_pass' : activeTab === 'certificates' ? 'certificate' : 'id_card')}
            className="h-10 rounded-2xl bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 text-white font-bold text-xs gap-2 shadow-lg"
          >
            <Palette className="h-4 w-4" />
            <span>Theme Studio (Template Designer)</span>
          </Button>
        </div>
      </div>

      {/* Main Tab Navigation */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
        <div className="overflow-x-auto no-scrollbar">
          <TabsList className="bg-slate-100 dark:bg-slate-800 p-1.5 rounded-2xl h-13 border flex items-center gap-1.5 min-w-[500px]">
            <TabsTrigger
              value="id_cards"
              className="flex-1 rounded-xl h-10 px-5 text-xs md:text-sm font-black gap-2 data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-indigo-600 data-[state=active]:shadow-md transition-all"
            >
              <Contact className="h-4 w-4 text-indigo-500" />
              <span>{isPunjabi ? 'ਆਈ.ਡੀ ਕਾਰਡ ਟੈਂਪਲੇਟਸ' : 'ID Card Templates'}</span>
            </TabsTrigger>

            <TabsTrigger
              value="bus_pass"
              className="flex-1 rounded-xl h-10 px-5 text-xs md:text-sm font-black gap-2 data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-amber-600 data-[state=active]:shadow-md transition-all"
            >
              <Ticket className="h-4 w-4 text-amber-500" />
              <span>{isPunjabi ? 'ਬੱਸ ਪਾਸ ਟੈਂਪਲੇਟਸ' : 'Bus Pass Templates'}</span>
            </TabsTrigger>

            <TabsTrigger
              value="certificates"
              className="flex-1 rounded-xl h-10 px-5 text-xs md:text-sm font-black gap-2 data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-rose-600 data-[state=active]:shadow-md transition-all"
            >
              <ScrollText className="h-4 w-4 text-rose-500" />
              <span>{isPunjabi ? 'ਸਰਟੀਫਿਕੇਟ ਟੈਂਪਲੇਟਸ' : 'Certificate Templates'}</span>
            </TabsTrigger>
          </TabsList>
        </div>

        {/* Tab 1: ID Cards */}
        <TabsContent value="id_cards" className="m-0 focus-visible:ring-0">
          <IdCardsHub />
        </TabsContent>

        {/* Tab 2: Bus Pass */}
        <TabsContent value="bus_pass" className="m-0 focus-visible:ring-0">
          <BusPassHub />
        </TabsContent>

        {/* Tab 3: Certificates */}
        <TabsContent value="certificates" className="m-0 focus-visible:ring-0">
          <CertificatesHub initialTab="templates" />
        </TabsContent>
      </Tabs>

      {/* Embedded Theme Studio Modal */}
      <ThemeDesignStudio
        open={isStudioOpen}
        onOpenChange={setIsStudioOpen}
        initialTab={studioInitialTab}
        branchId={currentUserProfile?.branchId}
      />
    </div>
  );
}
