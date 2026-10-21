'use client';

import { useState } from 'react';
import { Mail, FileText, Building2 } from 'lucide-react';
import { DispatchClient } from '@/app/dashboard/dispatch/dispatch-client';
import { OfficeNotesPanel } from '@/components/office/office-notes-panel';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export default function HeadOfficeDashboardPage() {
  const [activeTab, setActiveTab] = useState('notes');
  return <div className="mx-auto w-full max-w-[1600px] space-y-6 p-4 md:p-6">
    <Card className="overflow-hidden rounded-2xl border-violet-500/20">
      <CardHeader className="bg-gradient-to-r from-violet-500/10 via-indigo-500/5 to-transparent">
        <div className="flex items-center gap-3"><div className="rounded-xl bg-violet-500/10 p-3"><Building2 className="h-6 w-6 text-violet-600" /></div><div><CardTitle className="text-2xl">Head Office Portal</CardTitle><CardDescription>Institutional communication, official correspondence and office notes routed to Secretary Education.</CardDescription></div></div>
      </CardHeader>
    </Card>
    <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-5">
      <TabsList className="grid h-auto w-full max-w-lg grid-cols-2 rounded-xl p-1">
        <TabsTrigger value="notes" className="gap-2 py-3"><FileText className="h-4 w-4" />Office Notes</TabsTrigger>
        <TabsTrigger value="communication" className="gap-2 py-3"><Mail className="h-4 w-4" />All Communication</TabsTrigger>
      </TabsList>
      <TabsContent value="notes"><OfficeNotesPanel /></TabsContent>
      <TabsContent value="communication"><DispatchClient /></TabsContent>
    </Tabs>
  </div>;
}
