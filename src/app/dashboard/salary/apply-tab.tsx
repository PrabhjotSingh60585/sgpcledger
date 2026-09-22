
'use client';

import * as React from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import ApplyStructuresTab from './apply-structures-tab';
import ApplyGroupsTab from './apply-groups-tab';
import ApplyShiftsTab from './apply-shifts-tab';

export default function ApplyTab() {
  return (
    <Tabs defaultValue="apply-structure" className="space-y-4">
        <TabsList>
            <TabsTrigger value="apply-structure">Apply Salary Structure</TabsTrigger>
            <TabsTrigger value="apply-group">Assign to Group</TabsTrigger>
            <TabsTrigger value="apply-shift">Assign Shift</TabsTrigger>
        </TabsList>
        <TabsContent value="apply-structure">
            <ApplyStructuresTab />
        </TabsContent>
        <TabsContent value="apply-group">
            <ApplyGroupsTab />
        </TabsContent>
        <TabsContent value="apply-shift">
            <ApplyShiftsTab />
        </TabsContent>
    </Tabs>
  );
}
