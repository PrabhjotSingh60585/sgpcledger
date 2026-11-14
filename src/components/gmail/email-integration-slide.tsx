'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Mail, ShieldCheck, Inbox, Landmark, FileText, Settings2 } from 'lucide-react';
import { GmailConnectionCentre } from './gmail-connection-centre';
import { GmailCommunicationHub } from './gmail-communication-hub';
import { BankEmailReconciliationDesk } from '@/components/banking/bank-email-reconciliation-desk';
import { GmailDakIntelligenceDesk } from '@/components/communication/gmail-dak-intelligence-desk';

type IntegrationSection = 'connections' | 'inbox' | 'banking' | 'dak';
const integrationSections: IntegrationSection[] = ['connections', 'inbox', 'banking', 'dak'];

export function EmailIntegrationSlide({ initialSection = 'connections', openComposeOnMount = false, onComposeRequestHandled }: { initialSection?: IntegrationSection; openComposeOnMount?: boolean; onComposeRequestHandled?: () => void }) {
  const [activeSection, setActiveSection] = React.useState<IntegrationSection>(initialSection);
  React.useEffect(() => setActiveSection(initialSection), [initialSection]);
  return (
    <div className="space-y-6">
      <div className="rounded-2xl border bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900 p-5 text-white shadow-sm sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-3xl space-y-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-sky-200"><Mail className="h-4 w-4"/> Institutional Services</div>
            <h1 className="text-2xl font-black tracking-tight sm:text-3xl">Gmail Integration & Control Centre</h1>
            <p className="text-sm leading-6 text-slate-300">Manage institutional Gmail connections, communication, bank transaction review, and official inward/outward Dak from one dedicated workspace.</p>
          </div>
          <Badge className="border border-emerald-300/30 bg-emerald-400/15 text-emerald-200">Gmail API workspace</Badge>
        </div>
        <div className="mt-5 grid gap-3 sm:grid-cols-4">
          {[
            { icon: ShieldCheck, title: 'Account security', detail: 'OAuth connections and access logs' },
            { icon: Inbox, title: 'Email operations', detail: 'Date-filtered mail and sync' },
            { icon: Landmark, title: 'Bank reconciliation', detail: 'Review credits and receipts' },
            { icon: FileText, title: 'Official Dak', detail: 'Inward and outward registers' },
          ].map((item) => (
            <div key={item.title} className="rounded-xl border border-white/10 bg-white/5 p-3">
              <item.icon className="mb-2 h-5 w-5 text-sky-300"/>
              <div className="text-sm font-bold">{item.title}</div>
              <div className="mt-1 text-xs text-slate-300">{item.detail}</div>
            </div>
          ))}
        </div>
      </div>

      <Tabs
        value={activeSection}
        onValueChange={(value) => {
          if (integrationSections.includes(value as IntegrationSection)) {
            setActiveSection(value as IntegrationSection);
          }
        }}
        className="space-y-4"
      >
        <TabsList className="grid h-auto w-full grid-cols-2 gap-1 rounded-xl p-1 sm:grid-cols-4">
          <TabsTrigger value="connections" className="gap-2 py-2.5"><Settings2 className="h-4 w-4"/> Connections & Settings</TabsTrigger>
          <TabsTrigger value="inbox" className="gap-2 py-2.5"><Inbox className="h-4 w-4"/> Email & Communication</TabsTrigger>
          <TabsTrigger value="banking" className="gap-2 py-2.5"><Landmark className="h-4 w-4"/> Bank Reconciliation</TabsTrigger>
          <TabsTrigger value="dak" className="gap-2 py-2.5"><FileText className="h-4 w-4"/> Dak Intelligence</TabsTrigger>
        </TabsList>
        <TabsContent value="connections" className="mt-0"><GmailConnectionCentre /></TabsContent>
        <TabsContent value="inbox" className="mt-0"><GmailCommunicationHub autoCompose={openComposeOnMount} onAutoComposeHandled={onComposeRequestHandled} /></TabsContent>
        <TabsContent value="banking" className="mt-0"><BankEmailReconciliationDesk /></TabsContent>
        <TabsContent value="dak" className="mt-0"><GmailDakIntelligenceDesk /></TabsContent>
      </Tabs>
      <Card className="border-amber-200 bg-amber-50/70 dark:border-amber-900 dark:bg-amber-950/20">
        <CardHeader className="pb-2"><CardTitle className="text-sm">Financial control reminder</CardTitle><CardDescription>Emails are evidence and workflow inputs, not independent proof of cleared funds. Confirm bank credits against the bank statement before issuing receipts or posting journals.</CardDescription></CardHeader>
        <CardContent className="pt-0 text-xs text-muted-foreground">Use the date-range controls in each workspace to restrict mail searches, bank reconciliation and Dak processing to the relevant period.</CardContent>
      </Card>
    </div>
  );
}
