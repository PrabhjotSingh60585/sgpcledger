'use client';

import * as React from 'react';
import AttendanceAndSalaryReviewTab from './attendance-and-salary-review-tab';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';

export default function AdvanceSalaryManagementTab() {
  return (
    <div className="space-y-6">
        <Accordion type="multiple" defaultValue={['reports']} className="w-full">
            <AccordionItem value="reports">
                <AccordionTrigger>
                    <h3 className="text-lg font-semibold">Multi-Month Reports</h3>
                </AccordionTrigger>
                <AccordionContent>
                     <AttendanceAndSalaryReviewTab />
                </AccordionContent>
            </AccordionItem>
        </Accordion>
    </div>
  );
}
