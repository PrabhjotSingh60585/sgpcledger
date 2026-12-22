'use client';

import React, { useState } from 'react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useData } from '@/context/data-context';
import { BiometricCloudControlCentre } from './biometric-cloud-control-centre';

/**
 * Unified Biometric Setup Hub (Stable 1.0 — Single Cloud API Control Centre)
 *
 * Both Web and Desktop share the single canonical Cloud API (`/api/biometric/sync`).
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
    <div className="space-y-4">
      {canChooseBranch && branches.length > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
          <div className="space-y-0.5">
            <span className="block text-xs font-bold uppercase tracking-wider text-slate-800">
              Branch Attendance Scope
            </span>
            <span className="text-xs text-slate-500">
              Select the institutional branch for cloud biometric synchronization.
            </span>
          </div>
          <Select value={activeBranchId} onValueChange={setSelectedBranchId}>
            <SelectTrigger className="w-64 bg-white text-xs font-bold">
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

      <BiometricCloudControlCentre
        branchId={activeBranchId}
        attendanceMonth={attendanceMonth}
        attendanceYear={attendanceYear}
        onAttendancePeriodChange={onAttendancePeriodChange}
        onOpenApiSettings={onOpenApiSettings}
        onSyncCompleted={async () => {
          if (onPunchesPulled) await onPunchesPulled([], []);
        }}
      />
    </div>
  );
}

export default UnifiedBiometricSetupHub;
