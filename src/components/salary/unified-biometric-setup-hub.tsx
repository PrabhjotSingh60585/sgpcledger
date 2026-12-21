'use client';

import React, { useState, useEffect } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useData } from '@/context/data-context';
import { CalendarDays, Cloud, HardDrive, Info, Settings2 } from 'lucide-react';
import { DesktopDirectBiometricHub } from './desktop-direct-biometric-hub';
import { OfflineBiometricImporter } from './offline-biometric-importer';
import { BiometricDataPullCentre } from './biometric-data-pull-centre';

/**
 * Unified Biometric Setup Hub:
 * - Web App (browser): Supports third-party cloud webhook setup and Offline USB & File Import.
 * - Desktop App (Electron): Renders the single consolidated Online Biometric Pull Center
 *   (with all SDK_Php_Mongo & LAN setting parameters + live auto-refreshing data)
 *   alongside the preserved Offline USB & File Import method.
 */
export interface UnifiedBiometricSetupHubProps {
  currentBranchId?: string;
  attendanceMonth: number;
  attendanceYear: number;
  onAttendancePeriodChange: (month: number, year: number) => void;
  onPunchesPulled?: (punches: any[], dataTable: any[]) => void | Promise<void>;
  onOpenApiSettings?: () => void;
}

export function UnifiedBiometricSetupHub({
  currentBranchId: propBranchId,
  attendanceMonth,
  attendanceYear,
  onAttendancePeriodChange,
  onPunchesPulled,
  onOpenApiSettings,
}: UnifiedBiometricSetupHubProps) {
  const {
    currentBranchId: contextBranchId,
    currentUserProfile,
    currentUserRole,
    branches = [],
  } = useData();

  const [isDesktop, setIsDesktop] = useState<boolean>(false);

  useEffect(() => {
    const desktopDetected = typeof window !== 'undefined' && Boolean((window as any).electronAPI);
    setIsDesktop(desktopDetected);
  }, []);

  const [selectedBranchId, setSelectedBranchId] = useState('');
  const inheritedBranchId =
    [propBranchId, contextBranchId, currentUserProfile?.branchId, currentUserProfile?.branchCode].find((branchId) =>
      Boolean(branchId && branchId !== 'ALL' && branchId !== 'central')
    ) || '';
  const firstAvailableBranchId =
    (branches || []).find((b) => Boolean(b.id && b.id !== 'ALL' && b.id !== 'central'))?.id || '';
  const canChooseBranch = ['superadmin', 'admin', 'executive'].includes(currentUserRole);
  const activeBranchId = canChooseBranch
    ? selectedBranchId || inheritedBranchId || firstAvailableBranchId
    : inheritedBranchId || firstAvailableBranchId;

  return (
    <div className="space-y-6">
      {canChooseBranch && branches.length > 1 && (
        <div className="flex items-center justify-between p-4 bg-slate-50 rounded-2xl border border-slate-200">
          <div className="space-y-0.5">
            <span className="text-xs font-bold text-slate-800 uppercase tracking-wider block">Branch Attendance Scope</span>
            <span className="text-xs text-slate-500">Select the institutional branch for biometric import or sync.</span>
          </div>
          <Select value={activeBranchId} onValueChange={setSelectedBranchId}>
            <SelectTrigger className="w-64 font-bold text-xs bg-white">
              <SelectValue placeholder="Select Branch" />
            </SelectTrigger>
            <SelectContent>
              {branches.map((b) => (
                <SelectItem key={b.id} value={b.id} className="text-xs font-medium">
                  {b.name} ({b.id})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      {isDesktop ? (
        <div className="space-y-6">
          <DesktopDirectBiometricHub
            currentBranchId={activeBranchId}
            attendanceMonth={attendanceMonth}
            attendanceYear={attendanceYear}
            onAttendancePeriodChange={onAttendancePeriodChange}
            onPunchesPulled={onPunchesPulled}
          />
          <BiometricDataPullCentre
            currentBranchId={activeBranchId}
            onPullCompleted={async () => {
              if (onPunchesPulled) await onPunchesPulled([], []);
            }}
          />
        </div>
      ) : (
        <Tabs defaultValue="api" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <TabsList className="inline-flex h-auto gap-1.5 rounded-2xl border bg-card p-1.5 shadow-sm">
              <TabsTrigger
                value="api"
                className="gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold whitespace-nowrap transition-colors data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm"
              >
                <Cloud className="h-3.5 w-3.5" /> API Biometric (Cloud Push)
              </TabsTrigger>
              <TabsTrigger
                value="pull"
                className="gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold whitespace-nowrap transition-colors data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm"
              >
                <CalendarDays className="h-3.5 w-3.5" /> Biometric Data Pull Centre
              </TabsTrigger>
              <TabsTrigger
                value="offline"
                className="gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold whitespace-nowrap transition-colors data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm"
              >
                <HardDrive className="h-3.5 w-3.5" /> Offline Biometric (USB / File)
              </TabsTrigger>
            </TabsList>
            <Badge variant="outline" className="border-purple-200 bg-purple-50 text-purple-900 font-semibold gap-1.5">
              <Info className="h-3.5 w-3.5" /> Separated for quick access
            </Badge>
          </div>

          <TabsContent value="api" className="space-y-4 mt-0">
            <Card className="rounded-2xl border-purple-200 bg-purple-50/50">
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <CardTitle className="flex items-center gap-2 text-base text-purple-950">
                      <Cloud className="h-4 w-4 text-purple-700" />
                      Online API Biometric (RealTime Cloud Webhook)
                    </CardTitle>
                    <CardDescription className="text-xs text-purple-900/80 mt-1">
                      Configure your third-party biometric cloud platform to POST punches to the SGPC webhook.
                      Matched punches automatically sync to Salary and Academics using your planned Shift timings,
                      late-arrival cutoffs, and half-day rules.
                    </CardDescription>
                  </div>
                  {onOpenApiSettings && (
                    <Button
                      type="button"
                      size="sm"
                      onClick={onOpenApiSettings}
                      className="h-9 gap-1.5 bg-purple-700 hover:bg-purple-800 text-white"
                    >
                      <Settings2 className="h-3.5 w-3.5" /> Open API / Webhook Setup
                    </Button>
                  )}
                </div>
              </CardHeader>
              <CardContent className="pt-0 text-xs text-purple-950/80">
                Direct LAN machine polling is available in the <b>SGPC Ledger Desktop App</b>.
                On the web, use this API webhook connection for automated cloud sync or switch to the{' '}
                <b>Offline Biometric (USB / File)</b> tab to upload exported logs directly.
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="pull" className="space-y-4 mt-0">
            <BiometricDataPullCentre
              currentBranchId={activeBranchId}
              onPullCompleted={async () => {
                if (onPunchesPulled) await onPunchesPulled([], []);
              }}
            />
          </TabsContent>

          <TabsContent value="offline" className="space-y-4 mt-0">
            <OfflineBiometricImporter
              attendanceMonth={attendanceMonth}
              attendanceYear={attendanceYear}
              onAttendancePeriodChange={onAttendancePeriodChange}
              onImported={async (records) => {
                if (onPunchesPulled) await onPunchesPulled(records, records);
              }}
            />
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}

export default UnifiedBiometricSetupHub;
