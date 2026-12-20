'use client';

import React, { useState, useEffect } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useData } from '@/context/data-context';
import { HardDrive, Info, Settings2 } from 'lucide-react';
import { DesktopDirectBiometricHub } from './desktop-direct-biometric-hub';
import { OfflineBiometricImporter } from './offline-biometric-importer';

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
        <DesktopDirectBiometricHub
          currentBranchId={activeBranchId}
          attendanceMonth={attendanceMonth}
          attendanceYear={attendanceYear}
          onAttendancePeriodChange={onAttendancePeriodChange}
          onPunchesPulled={onPunchesPulled}
        />
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-purple-200 bg-purple-50/70 px-4 py-3 text-xs text-purple-950">
            <div className="flex items-center gap-2.5">
              <Info className="h-4 w-4 text-purple-700 shrink-0" />
              <span>
                <b>Web App Mode:</b> Direct machine polling is available in the <b>SGPC Ledger Desktop App</b>.
                For cloud attendance, configure your third-party platform to POST punches to the SGPC webhook;
                matched punches automatically update the shared attendance data used by Salary and Academics.
                Ambiguous staff matches remain available for review; offline USB and file import are also available below.
              </span>
            </div>
            <div className="flex items-center gap-2">
              {onOpenApiSettings && (
                <Button type="button" size="sm" variant="outline" onClick={onOpenApiSettings} className="h-8 gap-1.5 border-purple-300 bg-white text-purple-900">
                  <Settings2 className="h-3.5 w-3.5" /> Third-Party API Setup
                </Button>
              )}
              <Badge className="bg-white text-purple-800 border-purple-300 font-bold gap-1.5">
                <HardDrive className="h-3.5 w-3.5" /> Web • Cloud Push / Offline Import
              </Badge>
            </div>
          </div>

          <OfflineBiometricImporter
            attendanceMonth={attendanceMonth}
            attendanceYear={attendanceYear}
            onAttendancePeriodChange={onAttendancePeriodChange}
            onImported={async (records) => {
              if (onPunchesPulled) await onPunchesPulled(records, records);
            }}
          />
        </div>
      )}
    </div>
  );
}

export default UnifiedBiometricSetupHub;
