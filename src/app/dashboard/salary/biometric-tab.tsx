'use client';

import * as React from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Cloud, Server } from 'lucide-react';

// Import the new cloud webhook pages we just created
import ApiIntegrationPage from '../biometric-attendance/api-integration/page';
import BiometricLogsPage from '../biometric-attendance/logs/page';

export default function BiometricTab() {
  return (
    <div className="space-y-6">
      <Alert className="bg-blue-50 text-blue-900 border-blue-200 dark:bg-blue-900/20 dark:text-blue-100 dark:border-blue-800">
        <Cloud className="h-4 w-4 text-blue-600 dark:text-blue-400" />
        <AlertTitle className="text-blue-800 dark:text-blue-300 font-semibold">Cloud Webhook Integration Active</AlertTitle>
        <AlertDescription className="text-blue-700/80 dark:text-blue-300/80 mt-1">
          The legacy Local Network MySQL integration has been replaced. You can now connect your 315F+ biometric devices directly to the cloud using the <strong>Active Parallel Third-party API Transfer</strong> feature in your Attendance.in software.
        </AlertDescription>
      </Alert>

      <Tabs defaultValue="api" className="w-full">
        <TabsList className="grid w-full grid-cols-2 max-w-[400px]">
          <TabsTrigger value="api">API Setup</TabsTrigger>
          <TabsTrigger value="logs">Live Logs</TabsTrigger>
        </TabsList>
        <TabsContent value="api" className="mt-6">
          <div className="border rounded-xl p-6 bg-card">
            <ApiIntegrationPage />
          </div>
        </TabsContent>
        <TabsContent value="logs" className="mt-6">
          <div className="border rounded-xl p-6 bg-card">
            <BiometricLogsPage />
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
