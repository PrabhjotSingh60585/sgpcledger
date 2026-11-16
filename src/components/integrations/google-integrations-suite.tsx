'use client';

import * as React from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useLanguage } from '@/context/language-context';
import {
  Globe,
  Mail,
  HardDrive,
  FileCheck2,
  Calendar,
  FileText,
  CheckSquare,
  Sparkles,
  ShieldCheck,
  ExternalLink,
  Layers,
} from 'lucide-react';
import { GmailConnectionCentre } from '@/components/gmail/gmail-connection-centre';
import { GmailCommunicationHub } from '@/components/gmail/gmail-communication-hub';
import { BankEmailReconciliationDesk } from '@/components/banking/bank-email-reconciliation-desk';
import { GmailDakIntelligenceDesk } from '@/components/communication/gmail-dak-intelligence-desk';
import { GoogleDriveHub } from '@/components/integrations/google-drive-hub';
import { GoogleFormsIntegrationCard } from '@/app/dashboard/surveys/google-forms-integration-card';

export function GoogleIntegrationsSuite() {
  const { isPunjabi } = useLanguage();
  const searchParams = useSearchParams();
  const router = useRouter();
  
  const initialTab = searchParams.get('tab') || 'gmail_centre';
  const [activeTab, setActiveTab] = React.useState<string>(initialTab);

  React.useEffect(() => {
    const tab = searchParams.get('tab');
    if (tab) {
      setActiveTab(tab);
    }
  }, [searchParams]);

  const handleTabChange = (val: string) => {
    setActiveTab(val);
    const params = new URLSearchParams(searchParams.toString());
    params.set('tab', val);
    router.replace(`/dashboard/google-integrations?${params.toString()}`);
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-slate-950 via-indigo-950 to-slate-900 border border-white/10 shadow-2xl p-6 md:p-8 text-white">
        <div className="absolute top-0 right-0 p-8 opacity-10 pointer-events-none">
          <Globe className="h-44 w-44" />
        </div>
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/20 border border-blue-400/30 text-blue-300 text-xs font-semibold uppercase tracking-wider">
              <Sparkles className="h-3.5 w-3.5 text-amber-300" />
              {isPunjabi ? 'ਸ਼੍ਰੋਮਣੀ ਗੁਰਦੁਆਰਾ ਪ੍ਰਬੰਧਕ ਕਮੇਟੀ • ਗੂਗਲ ਵਰਕਸਪੇਸ' : 'SGPC Institutional Google Workspace Suite'}
            </div>
            <h1 className="text-2xl md:text-4xl font-extrabold tracking-tight flex items-center gap-3">
              <Globe className="h-8 w-8 text-sky-400" />
              {isPunjabi ? 'ਗੂਗਲ ਇੰਟੀਗ੍ਰੇਸ਼ਨ ਸੈਂਟਰ' : 'Google Integration Suite'}
            </h1>
            <p className="text-sm md:text-base text-slate-300 max-w-2xl">
              {isPunjabi
                ? 'ਸੰਸਥਾਗਤ ਜੀਮੇਲ, ਗੂਗਲ ਡਰਾਈਵ ਸਟੋਰੇਜ, ਗੂਗਲ ਫਾਰਮ, ਗੂਗਲ ਡੌਕਸ, ਟਾਸਕ ਅਤੇ ਨੋਟਸ ਨੂੰ ਇੱਕ ਥਾਂ ਤੋਂ ਸੰਚਾਲਿਤ ਕਰੋ।'
                : 'Centralised gateway for Institutional Gmail, Google Drive Storage, Google Forms, Calendar, Official Docs, Tasks & Keep Notes across SGPC.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Badge className="border border-emerald-300/30 bg-emerald-400/15 text-emerald-200 text-xs py-1 px-3">
              <ShieldCheck className="h-3.5 w-3.5 mr-1 text-emerald-300" />
              Single OAuth 2.0 Consent
            </Badge>
          </div>
        </div>

        {/* Feature quick badges */}
        <div className="mt-6 pt-4 border-t border-white/10 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="p-3 rounded-2xl bg-white/5 border border-white/10">
            <div className="flex items-center gap-2 font-bold text-sky-300">
              <Mail className="h-4 w-4" /> Gmail &amp; Inward Mail
            </div>
            <p className="text-[11px] text-slate-300 mt-1">Official inbox, bank recon &amp; DAK</p>
          </div>
          <div className="p-3 rounded-2xl bg-white/5 border border-white/10">
            <div className="flex items-center gap-2 font-bold text-emerald-300">
              <HardDrive className="h-4 w-4" /> Google Drive
            </div>
            <p className="text-[11px] text-slate-300 mt-1">Secure cloud archive &amp; PDF sync</p>
          </div>
          <div className="p-3 rounded-2xl bg-white/5 border border-white/10">
            <div className="flex items-center gap-2 font-bold text-purple-300">
              <FileCheck2 className="h-4 w-4" /> Google Forms
            </div>
            <p className="text-[11px] text-slate-300 mt-1">Institutional surveys &amp; responses</p>
          </div>
          <div className="p-3 rounded-2xl bg-white/5 border border-white/10">
            <div className="flex items-center gap-2 font-bold text-amber-300">
              <FileText className="h-4 w-4" /> Docs, Tasks &amp; Notes
            </div>
            <p className="text-[11px] text-slate-300 mt-1">Letter exports, follow-ups &amp; reminders</p>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={handleTabChange} className="space-y-6">
        <TabsList className="bg-slate-100 dark:bg-slate-900 p-1.5 rounded-2xl h-auto flex flex-wrap gap-1">
          <TabsTrigger
            value="gmail_centre"
            className="rounded-xl px-4 py-2.5 font-bold text-xs gap-2 data-[state=active]:bg-white dark:data-[state=active]:bg-slate-800 data-[state=active]:shadow-md"
          >
            <Mail className="h-4 w-4 text-sky-500" />
            {isPunjabi ? 'ਜੀਮੇਲ ਕੁਨੈਕਸ਼ਨ ਸੈਂਟਰ' : 'Gmail Connection & Settings'}
          </TabsTrigger>
          <TabsTrigger
            value="gmail_inbox"
            className="rounded-xl px-4 py-2.5 font-bold text-xs gap-2 data-[state=active]:bg-white dark:data-[state=active]:bg-slate-800 data-[state=active]:shadow-md"
          >
            <Layers className="h-4 w-4 text-indigo-500" />
            {isPunjabi ? 'ਈਮੇਲ ਸੰਚਾਰ ਤੇ ਇਨਬਾਕਸ' : 'Email Operations & Hub'}
          </TabsTrigger>
          <TabsTrigger
            value="google_drive"
            className="rounded-xl px-4 py-2.5 font-bold text-xs gap-2 data-[state=active]:bg-white dark:data-[state=active]:bg-slate-800 data-[state=active]:shadow-md"
          >
            <HardDrive className="h-4 w-4 text-emerald-500" />
            {isPunjabi ? 'ਗੂਗਲ ਡਰਾਈਵ ਸਟੋਰੇਜ' : 'Google Drive Storage'}
          </TabsTrigger>
          <TabsTrigger
            value="google_forms"
            className="rounded-xl px-4 py-2.5 font-bold text-xs gap-2 data-[state=active]:bg-white dark:data-[state=active]:bg-slate-800 data-[state=active]:shadow-md"
          >
            <FileCheck2 className="h-4 w-4 text-purple-500" />
            {isPunjabi ? 'ਗੂਗਲ ਫਾਰਮ ਇੰਟੀਗ੍ਰੇਸ਼ਨ' : 'Google Forms Control'}
          </TabsTrigger>
          <TabsTrigger
            value="banking_recon"
            className="rounded-xl px-4 py-2.5 font-bold text-xs gap-2 data-[state=active]:bg-white dark:data-[state=active]:bg-slate-800 data-[state=active]:shadow-md"
          >
            <CheckSquare className="h-4 w-4 text-amber-500" />
            {isPunjabi ? 'ਬੈਂਕ ਈਮੇਲ ਮੇਲ' : 'Bank Reconciliation'}
          </TabsTrigger>
          <TabsTrigger
            value="dak_intelligence"
            className="rounded-xl px-4 py-2.5 font-bold text-xs gap-2 data-[state=active]:bg-white dark:data-[state=active]:bg-slate-800 data-[state=active]:shadow-md"
          >
            <FileText className="h-4 w-4 text-teal-500" />
            {isPunjabi ? 'ਡਾਕ ਇੰਟੈਲੀਜੈਂਸ' : 'DAK Intelligence'}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="gmail_centre" className="space-y-4 m-0">
          <GmailConnectionCentre />
        </TabsContent>

        <TabsContent value="gmail_inbox" className="space-y-4 m-0">
          <GmailCommunicationHub />
        </TabsContent>

        <TabsContent value="google_drive" className="space-y-4 m-0">
          <GoogleDriveHub />
        </TabsContent>

        <TabsContent value="google_forms" className="space-y-4 m-0">
          <div className="space-y-4">
            <GoogleFormsIntegrationCard />
            <Card className="rounded-2xl border-slate-200 dark:border-slate-800">
              <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center justify-between">
                  <span>Google Forms Institutional Management</span>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => router.push('/dashboard/surveys')}
                    className="gap-1.5 font-bold text-xs rounded-xl"
                  >
                    Open Google Forms Manager <ExternalLink className="h-3.5 w-3.5" />
                  </Button>
                </CardTitle>
                <CardDescription className="text-xs">
                  All surveys and institutional forms are published directly through Google Forms API with real-time response synchronization.
                </CardDescription>
              </CardHeader>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="banking_recon" className="space-y-4 m-0">
          <BankEmailReconciliationDesk />
        </TabsContent>

        <TabsContent value="dak_intelligence" className="space-y-4 m-0">
          <GmailDakIntelligenceDesk />
        </TabsContent>
      </Tabs>
    </div>
  );
}
