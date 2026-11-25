'use client';

import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { useLanguage } from '@/context/language-context';
import { useData } from '@/context/data-context';
import { Radio, Cloud } from 'lucide-react';
import { WebOnlineBiometricHub } from './web-online-biometric-hub';
import { DesktopDirectBiometricHub } from './desktop-direct-biometric-hub';

/**
 * Unified Biometric Setup Hub:
 * Provides universal access across both Web and Desktop platforms to:
 * 1. Method 1: Direct RealTime Machine Wi-Fi / LAN Push (Native SDK Method) via /index.php
 * 2. Method 2: Offline File & USB Pen Drive Import (.dat, .txt, .log, .xlsx, .pdf)
 * 3. Optional Switcher: Legacy Cloud Webhook API
 */

export interface UnifiedBiometricSetupHubProps {
  currentBranchId?: string;
  attendanceMonth: number;
  attendanceYear: number;
  onAttendancePeriodChange: (month: number, year: number) => void;
  onPunchesPulled?: (punches: any[], dataTable: any[]) => void | Promise<void>;
}

export function UnifiedBiometricSetupHub({
  currentBranchId: propBranchId,
  attendanceMonth,
  attendanceYear,
  onAttendancePeriodChange,
  onPunchesPulled,
}: UnifiedBiometricSetupHubProps) {
  const { toast } = useToast();
  const { isPunjabi } = useLanguage();
  const {
    currentBranchId: contextBranchId,
    currentUser,
    currentUserProfile,
    currentUserRole,
    branches = [],
  } = useData();

  // Strict Platform Detection
  const [isDesktop, setIsDesktop] = useState<boolean>(false);
  const [isPlatformChecked, setIsPlatformChecked] = useState<boolean>(false);

  useEffect(() => {
    const desktopDetected = typeof window !== 'undefined' && Boolean((window as any).electronAPI);
    setIsDesktop(desktopDetected);
    setIsPlatformChecked(true);
  }, []);

  // Universal Mode Switcher: Active RealTime SDK & Offline (Default) vs Legacy Cloud Webhook
  const [setupMode, setSetupMode] = useState<'native-sdk' | 'cloud-webhook'>('native-sdk');

  // Branch Selection State
  const [selectedBranchId, setSelectedBranchId] = useState('');
  const inheritedBranchId = [propBranchId, contextBranchId, currentUserProfile?.branchId, currentUserProfile?.branchCode]
    .find((branchId) => Boolean(branchId && branchId !== 'ALL' && branchId !== 'central')) || '';
  const firstAvailableBranchId = (branches || []).find((b) => Boolean(b.id && b.id !== 'ALL' && b.id !== 'central'))?.id || '';
  const canChooseBranch = ['superadmin', 'admin', 'executive'].includes(currentUserRole);
  const activeBranchId = canChooseBranch
    ? selectedBranchId || inheritedBranchId || firstAvailableBranchId
    : inheritedBranchId || firstAvailableBranchId;

  return (
    <div className="space-y-6">
      {/* ─── BRANCH SELECTOR (For SuperAdmin / Multi-Branch) ─────── */}
      {canChooseBranch && branches.length > 1 && (
        <div className="flex items-center justify-between p-4 bg-slate-50 rounded-2xl border border-slate-200">
          <div className="space-y-0.5">
            <span className="text-xs font-bold text-slate-800 uppercase tracking-wider block">Branch Setup Scope</span>
            <span className="text-xs text-slate-500">Configure biometric terminals for a specific institutional branch.</span>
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

      {/* ─── REALTIME BIOMETRIC HARDWARE & DIRECT SYNC HUB (UNIVERSAL) ───────── */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-1">
        <div className="flex items-center gap-2">
          <Button
            type="button"
            size="sm"
            onClick={() => setSetupMode('native-sdk')}
            className={`text-xs font-bold rounded-xl gap-2 transition-all ${
              setupMode === 'native-sdk'
                ? 'bg-slate-900 text-white shadow-md'
                : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
            }`}
          >
            <Radio className="h-3.5 w-3.5 text-emerald-400" />
            RealTime Wi-Fi/LAN Push &amp; Offline Importer (Active SDK)
          </Button>

          <Button
            type="button"
            size="sm"
            onClick={() => setSetupMode('cloud-webhook')}
            className={`text-xs font-bold rounded-xl gap-2 transition-all ${
              setupMode === 'cloud-webhook'
                ? 'bg-slate-900 text-white shadow-md'
                : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
            }`}
          >
            <Cloud className="h-3.5 w-3.5 text-indigo-400" />
            Legacy Cloud Webhook API
          </Button>
        </div>

        <Badge variant="outline" className="text-[10px] font-bold text-slate-600 bg-slate-50 border-slate-300">
          {setupMode === 'native-sdk' ? '⚡ Native Push /index.php Active' : '☁️ Cloud API Key Mode'}
        </Badge>
      </div>

      {setupMode === 'native-sdk' ? (
        <DesktopDirectBiometricHub
          currentBranchId={activeBranchId}
          attendanceMonth={attendanceMonth}
          attendanceYear={attendanceYear}
          onAttendancePeriodChange={onAttendancePeriodChange}
          onPunchesPulled={onPunchesPulled}
        />
      ) : (
        <WebOnlineBiometricHub
          currentBranchId={activeBranchId}
          attendanceMonth={attendanceMonth}
          attendanceYear={attendanceYear}
          onPunchesPulled={() => {
            if (onPunchesPulled) onPunchesPulled([], []);
          }}
        />
      )}
    </div>
  );
}

export default UnifiedBiometricSetupHub;
