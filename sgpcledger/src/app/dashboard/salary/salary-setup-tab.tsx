'use client';

import * as React from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import SalaryStructuresTab from './salary-structures-tab';
import ApplyStructuresTab from './apply-structures-tab';
import GroupsTab from './groups-tab';
import ApplyGroupsTab from './apply-groups-tab';
import ShiftsTab from './shifts-tab';
import ApplyShiftsTab from './apply-shifts-tab';
import RoleManagementTab from '../user-management/role-management-tab';
import { FileText, Layers, Clock, Briefcase, Sparkles, CheckSquare, Settings2, SlidersHorizontal } from 'lucide-react';
import { cn } from '@/lib/utils';

export default function SalarySetupTab() {
  const [activeSubTab, setActiveSubTab] = React.useState('structures');

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/80 shadow-xs">
        <div>
          <h2 className="text-lg font-black uppercase tracking-tight text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <SlidersHorizontal className="h-5 w-5 text-primary" />
            Salary Setup & Bulk Assignment
          </h2>
          <p className="text-xs font-semibold text-muted-foreground">
            Configure salary formulas, allowances, employee groups, shifts, and bulk-assign them across all staff.
          </p>
        </div>
      </div>

      <Tabs value={activeSubTab} onValueChange={setActiveSubTab} className="space-y-6">
        <div className="w-full overflow-x-auto no-scrollbar border-b pb-2">
          <TabsList className="bg-slate-100/90 dark:bg-slate-800/90 p-1.5 rounded-2xl h-auto gap-2 flex-wrap">
            <TabsTrigger
              value="structures"
              className={cn(
                "rounded-xl px-4 py-2 font-black text-xs uppercase tracking-wider flex items-center gap-2 transition-all",
                "data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-primary data-[state=active]:shadow-sm"
              )}
            >
              <FileText className="h-4 w-4" />
              Salary Structures
            </TabsTrigger>

            <TabsTrigger
              value="apply-structures"
              className={cn(
                "rounded-xl px-4 py-2 font-black text-xs uppercase tracking-wider flex items-center gap-2 transition-all",
                "data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-primary data-[state=active]:shadow-sm"
              )}
            >
              <CheckSquare className="h-4 w-4 text-emerald-600" />
              Bulk Assign Structure
            </TabsTrigger>

            <TabsTrigger
              value="groups"
              className={cn(
                "rounded-xl px-4 py-2 font-black text-xs uppercase tracking-wider flex items-center gap-2 transition-all",
                "data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-primary data-[state=active]:shadow-sm"
              )}
            >
              <Layers className="h-4 w-4" />
              Employee Groups
            </TabsTrigger>

            <TabsTrigger
              value="apply-groups"
              className={cn(
                "rounded-xl px-4 py-2 font-black text-xs uppercase tracking-wider flex items-center gap-2 transition-all",
                "data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-primary data-[state=active]:shadow-sm"
              )}
            >
              <CheckSquare className="h-4 w-4 text-indigo-600" />
              Assign Groups
            </TabsTrigger>

            <TabsTrigger
              value="shifts"
              className={cn(
                "rounded-xl px-4 py-2 font-black text-xs uppercase tracking-wider flex items-center gap-2 transition-all",
                "data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-primary data-[state=active]:shadow-sm"
              )}
            >
              <Clock className="h-4 w-4" />
              Shifts
            </TabsTrigger>

            <TabsTrigger
              value="apply-shifts"
              className={cn(
                "rounded-xl px-4 py-2 font-black text-xs uppercase tracking-wider flex items-center gap-2 transition-all",
                "data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-primary data-[state=active]:shadow-sm"
              )}
            >
              <CheckSquare className="h-4 w-4 text-amber-600" />
              Assign Shifts
            </TabsTrigger>

            <TabsTrigger
              value="designations"
              className={cn(
                "rounded-xl px-4 py-2 font-black text-xs uppercase tracking-wider flex items-center gap-2 transition-all",
                "data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-primary data-[state=active]:shadow-sm"
              )}
            >
              <Briefcase className="h-4 w-4" />
              Designations
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="structures" className="m-0 focus-visible:ring-0">
          <SalaryStructuresTab />
        </TabsContent>

        <TabsContent value="apply-structures" className="m-0 focus-visible:ring-0">
          <ApplyStructuresTab />
        </TabsContent>

        <TabsContent value="groups" className="m-0 focus-visible:ring-0">
          <GroupsTab />
        </TabsContent>

        <TabsContent value="apply-groups" className="m-0 focus-visible:ring-0">
          <ApplyGroupsTab />
        </TabsContent>

        <TabsContent value="shifts" className="m-0 focus-visible:ring-0">
          <ShiftsTab />
        </TabsContent>

        <TabsContent value="apply-shifts" className="m-0 focus-visible:ring-0">
          <ApplyShiftsTab />
        </TabsContent>

        <TabsContent value="designations" className="m-0 focus-visible:ring-0">
          <RoleManagementTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}
