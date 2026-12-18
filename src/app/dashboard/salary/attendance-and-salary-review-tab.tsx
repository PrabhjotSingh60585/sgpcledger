'use client';

import * as React from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import AttendanceSheetReportPage from '../reports/attendance-sheet/page';
import SalaryBillReportPageWrapper from '../reports/salary-bill/page';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export default function AttendanceAndSalaryReviewTab() {
  return (
    <Card className="rounded-[2.5rem] border-none shadow-xl overflow-hidden text-slate-900">
      <CardHeader className="bg-primary/5 border-b py-6 px-8">
        <CardTitle className="text-xl font-black">Internal Branch Audit (Active Cycle)</CardTitle>
        <CardDescription className="font-medium text-sm text-muted-foreground">
          Analyze and verify the current cycle&apos;s data. Note: Finalized/Approved records are visible in the global &quot;Reports&quot; hub.
        </CardDescription>
      </CardHeader>
      <CardContent className="p-8">
        <Tabs defaultValue="attendance-report" className="w-full space-y-8">
            <div className="flex justify-center border-b">
                <TabsList className="bg-transparent h-auto p-0 gap-10">
                    <TabsTrigger value="attendance-report" className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent px-2 pb-2 font-black uppercase text-[10px] tracking-widest">Attendance Sheet</TabsTrigger>
                    <TabsTrigger value="salary-bill-report" className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent px-2 pb-2 font-black uppercase text-[10px] tracking-widest">Salary Bill Audit</TabsTrigger>
                </TabsList>
            </div>
            <TabsContent value="attendance-report" className="m-0 focus-visible:ring-0">
                <AttendanceSheetReportPage isReviewMode={true} />
            </TabsContent>
            <TabsContent value="salary-bill-report" className="m-0 focus-visible:ring-0">
                <SalaryBillReportPageWrapper isReviewMode={true} />
            </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
}
