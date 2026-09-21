'use client';

import * as React from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import SalaryStructuresTab from './salary-structures-tab';
import GroupsTab from './groups-tab';
import ShiftsTab from './shifts-tab';
import RoleManagementTab from '../user-management/role-management-tab';
import { Briefcase, Layers, Clock, FileText } from 'lucide-react';

export default function ManageTab() {
  return (
    <Tabs defaultValue="salary-structures" className="space-y-10">
        <div className="flex justify-center border-b">
            <TabsList className="bg-transparent h-auto p-0 gap-10">
                <TabsTrigger value="salary-structures" className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent px-2 pb-4 font-black uppercase text-[10px] tracking-widest flex items-center gap-2">
                    <FileText className="h-4 w-4" />
                    Salary Structures
                </TabsTrigger>
                <TabsTrigger value="employee-groups" className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent px-2 pb-4 font-black uppercase text-[10px] tracking-widest flex items-center gap-2">
                    <Layers className="h-4 w-4" />
                    Employee Groups
                </TabsTrigger>
                <TabsTrigger value="designations" className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent px-2 pb-4 font-black uppercase text-[10px] tracking-widest flex items-center gap-2">
                    <Briefcase className="h-4 w-4" />
                    Designations
                </TabsTrigger>
                <TabsTrigger value="shifts" className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent px-2 pb-4 font-black uppercase text-[10px] tracking-widest flex items-center gap-2">
                    <Clock className="h-4 w-4" />
                    Shifts
                </TabsTrigger>
            </TabsList>
        </div>

        <TabsContent value="salary-structures" className="m-0 focus-visible:ring-0">
            <SalaryStructuresTab />
        </TabsContent>
        <TabsContent value="employee-groups" className="m-0 focus-visible:ring-0">
            <GroupsTab />
        </TabsContent>
        <TabsContent value="designations" className="m-0 focus-visible:ring-0">
            <RoleManagementTab />
        </TabsContent>
        <TabsContent value="shifts" className="m-0 focus-visible:ring-0">
            <ShiftsTab />
        </TabsContent>
    </Tabs>
  );
}
