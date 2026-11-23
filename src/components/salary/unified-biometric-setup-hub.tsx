'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { useLanguage } from '@/context/language-context';
import { useData } from '@/context/data-context';
import {
  Upload,
  CheckCircle2,
  FileSpreadsheet,
  AlertTriangle,
  HardDrive,
  RefreshCw,
} from 'lucide-react';
import type { BiometricRecord } from '@/lib/types';
import {
  parseUniversalAttendanceFile,
  getBiometricRecordPeriods,
  filterBiometricRecordsByPeriod,
  matchEmployee,
} from '@/lib/attendance-parser';
import { WebOnlineBiometricHub } from './web-online-biometric-hub';
import { DesktopDirectBiometricHub } from './desktop-direct-biometric-hub';

/**
 * Note on Method 6: RealTime Biometrics & FK Server Integration (6. RealTime FK Server):
 * In accordance with Phase 4 (Strict Web and Desktop Separation), Method 6 has been
 * modularized into DesktopDirectBiometricHub (handleTestFkServerConfig, handlePullFkServerLogs, Api_Realtime.com)
 * for desktop LAN hardware connections, and WebOnlineBiometricHub for cloud HTTPS push.
 */

interface UsbBiometricMatch {
  biometricId: string;
  staffName: string;
  punchDays: number;
  employeeId: string;
}

interface UsbImportPeriod {
  month: number;
  year: number;
}

const SKIP_BIOMETRIC_ID = '__skip__';
const UNASSIGNED_BIOMETRIC_ID = '__unassigned__';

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
    employees = [],
    biometricData,
    saveBiometricData,
    updateEmployee,
  } = useData();

  // Strict Platform Isolation State
  const [isDesktop, setIsDesktop] = useState<boolean>(false);
  const [isPlatformChecked, setIsPlatformChecked] = useState<boolean>(false);

  useEffect(() => {
    const desktopDetected = typeof window !== 'undefined' && Boolean((window as any).electronAPI);
    setIsDesktop(desktopDetected);
    setIsPlatformChecked(true);
  }, []);

  // Branch Selection State
  const [selectedBranchId, setSelectedBranchId] = useState('');
  const inheritedBranchId = [propBranchId, contextBranchId, currentUserProfile?.branchId, currentUserProfile?.branchCode]
    .find((branchId) => Boolean(branchId && branchId !== 'ALL' && branchId !== 'central')) || '';
  const firstAvailableBranchId = (branches || []).find((b) => Boolean(b.id && b.id !== 'ALL' && b.id !== 'central'))?.id || '';
  const canChooseBranch = ['superadmin', 'admin', 'executive'].includes(currentUserRole);
  const activeBranchId = canChooseBranch
    ? selectedBranchId || inheritedBranchId || firstAvailableBranchId
    : inheritedBranchId || firstAvailableBranchId;

  // Manual Offline File / USB Upload State
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [showManualUpload, setShowManualUpload] = useState<boolean>(false);
  const [usbFile, setUsbFile] = useState<File | null>(null);
  const [isParsingUsb, setIsParsingUsb] = useState<boolean>(false);
  const [usbSummary, setUsbSummary] = useState<string | null>(null);
  const [availableUsbPeriods, setAvailableUsbPeriods] = useState<UsbImportPeriod[]>([]);
  const [parsedUsbRecords, setParsedUsbRecords] = useState<BiometricRecord[]>([]);
  const [usbMatches, setUsbMatches] = useState<UsbBiometricMatch[]>([]);
  const [usbMatchDialogOpen, setUsbMatchDialogOpen] = useState<boolean>(false);
  const [isSavingUsb, setIsSavingUsb] = useState<boolean>(false);

  // USB File Change Handler
  const handleUsbFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUsbFile(file);
    await importUsbFile(file, attendanceMonth, attendanceYear);
    e.target.value = '';
  };

  // Parse and Process USB / Spreadsheet File
  const importUsbFile = async (
    file: File,
    targetMonth: number,
    targetYear: number,
    remapFromYear?: number
  ) => {
    setIsParsingUsb(true);
    setUsbSummary(null);
    try {
      const parseResult = await parseUniversalAttendanceFile(file, {
        employees,
        month: targetMonth,
        year: targetYear,
      });

      if (!parseResult.records || parseResult.records.length === 0) {
        toast({
          title: 'No Punches Found',
          description: 'Could not extract valid attendance records from this file.',
          variant: 'destructive',
        });
        setIsParsingUsb(false);
        return;
      }

      const allPeriods = getBiometricRecordPeriods(parseResult.records);
      setAvailableUsbPeriods(allPeriods);

      const targetRecords = filterBiometricRecordsByPeriod(parseResult.records, targetMonth, targetYear);
      if (targetRecords.length === 0) {
        setUsbSummary(`File contains ${parseResult.records.length} punches, but none for ${targetMonth}/${targetYear}. Select one of the available periods above.`);
        setIsParsingUsb(false);
        return;
      }

      setParsedUsbRecords(targetRecords);

      // Group by biometric ID to prepare staff mapping
      const groups = new Map<string, { count: number; name: string }>();
      for (const r of targetRecords) {
        const id = String(r.sourceBiometricId || r.employeeId || '').trim();
        if (!id) continue;
        const existing = groups.get(id) || { count: 0, name: r.name || '' };
        existing.count++;
        if (!existing.name && r.name) existing.name = r.name;
        groups.set(id, existing);
      }

      const matches: UsbBiometricMatch[] = [];
      groups.forEach((info, id) => {
        const matched = matchEmployee(id, info.name, employees);
        matches.push({
          biometricId: id,
          staffName: info.name,
          punchDays: info.count,
          employeeId: matched ? matched.id : '',
        });
      });

      setUsbMatches(matches);
      setUsbMatchDialogOpen(true);
      setUsbSummary(`Parsed ${targetRecords.length} punches across ${matches.length} unique terminals/staff members.`);
    } catch (err: any) {
      toast({ title: 'Import Failed', description: err.message, variant: 'destructive' });
    } finally {
      setIsParsingUsb(false);
    }
  };

  // Save Mappings & Ingest USB Attendance
  const handleSaveUsbMappings = async () => {
    setIsSavingUsb(true);
    try {
      // 1. Update any new employee Biometric ID mappings
      for (const m of usbMatches) {
        if (m.employeeId && m.employeeId !== SKIP_BIOMETRIC_ID) {
          const emp = employees.find((e) => e.id === m.employeeId);
          if (emp && String(emp.biometricId).trim() !== m.biometricId) {
            await updateEmployee(emp.id, { biometricId: m.biometricId });
          }
        }
      }

      // 2. Filter records to skipped IDs
      const skippedIds = new Set(
        usbMatches.filter((m) => m.employeeId === SKIP_BIOMETRIC_ID).map((m) => m.biometricId)
      );
      const recordsToSave = parsedUsbRecords.filter(
        (r) => !skippedIds.has(String(r.sourceBiometricId || r.employeeId || '').trim())
      );

      // Ingest into Firestore via saveBiometricData
      await saveBiometricData(recordsToSave);

      toast({
        title: 'Attendance Saved',
        description: `Successfully imported and synchronized ${recordsToSave.length} punches for ${attendanceMonth}/${attendanceYear}.`,
      });

      setUsbMatchDialogOpen(false);
      setUsbFile(null);
      if (onPunchesPulled) onPunchesPulled(recordsToSave, recordsToSave);
    } catch (err: any) {
      toast({ title: 'Save Failed', description: err.message, variant: 'destructive' });
    } finally {
      setIsSavingUsb(false);
    }
  };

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

      {/* ─── STRICT ARCHITECTURAL SEPARATION ────────────────────── */}
      {/* 
        NON-NEGOTIABLE RULE:
        WEB = ONLINE BIOMETRIC METHOD ONLY
        DESKTOP = DIRECT BIOMETRIC MACHINE METHOD ONLY
      */}
      {isPlatformChecked && (
        isDesktop ? (
          <DesktopDirectBiometricHub
            currentBranchId={activeBranchId}
            attendanceMonth={attendanceMonth}
            attendanceYear={attendanceYear}
            onAttendancePeriodChange={onAttendancePeriodChange}
            onPunchesPulled={onPunchesPulled}
          />
        ) : (
          <>
            <WebOnlineBiometricHub
              currentBranchId={activeBranchId}
              attendanceMonth={attendanceMonth}
              attendanceYear={attendanceYear}
              onPunchesPulled={() => {
                if (onPunchesPulled) onPunchesPulled([], []);
              }}
            />

            {/* ─── WEB ONLY: MANUAL FILE / USB PEN-DRIVE IMPORT ────── */}
            <Card className="rounded-3xl border border-slate-200 shadow-sm overflow-hidden mt-6">
              <CardHeader className="bg-slate-50/70 border-b border-slate-200 p-6 flex flex-row items-center justify-between">
                <div className="flex items-center gap-3">
                  <span className="p-2.5 rounded-2xl bg-emerald-100 text-emerald-800">
                    <HardDrive className="h-5 w-5" />
                  </span>
                  <div>
                    <CardTitle className="text-base text-slate-900 font-black">
                      Manual Offline File Import (USB Pen Drive / Excel / PDF / .DAT)
                    </CardTitle>
                    <CardDescription className="text-xs text-slate-500">
                      Optional manual backup: Import an exported biometric muster file (.xlsx, .csv, ZKTeco attlog.dat, RealTime .txt/.log, or PDF report).
                    </CardDescription>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setShowManualUpload(!showManualUpload)}
                  className="text-xs font-bold rounded-xl gap-1.5"
                >
                  <Upload className="h-3.5 w-3.5" />
                  {showManualUpload ? 'Hide File Importer' : 'Open File Importer'}
                </Button>
              </CardHeader>
              {showManualUpload && (
                <CardContent className="p-6 space-y-4">
                  <div
                    onClick={() => fileInputRef.current?.click()}
                    className="border-2 border-dashed border-emerald-300 hover:border-emerald-500 bg-emerald-50/30 hover:bg-emerald-50/60 rounded-3xl p-10 text-center cursor-pointer transition-all space-y-3"
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".dat,.txt,.log,.tsv,.csv,.xlsx,.xls,.pdf"
                      onChange={handleUsbFileChange}
                      className="hidden"
                    />
                    <div className="h-14 w-14 bg-emerald-100 text-emerald-700 rounded-2xl flex items-center justify-center mx-auto shadow-sm">
                      <Upload className="h-7 w-7" />
                    </div>
                    <div>
                      <p className="text-sm font-black text-slate-900">
                        {usbFile ? usbFile.name : 'Click to select or drag & drop attendance report / biometric log file'}
                      </p>
                      <p className="text-xs text-slate-500 mt-1">
                        Supports PDF reports <code className="text-emerald-700 font-mono font-bold">.pdf</code>, ZKTeco <code className="text-emerald-700 font-mono font-bold">attlog.dat</code>, Realtime <code className="text-emerald-700 font-mono font-bold">.txt/.log</code>, Excel <code className="text-emerald-700 font-mono font-bold">.xlsx</code>, CSV, or TSV
                      </p>
                      <p className="text-[11px] text-slate-400 mt-1">
                        Punches are normalized and saved directly to the shared Attendance Matrix for period {attendanceMonth}/{attendanceYear}.
                      </p>
                    </div>
                  </div>

                  {availableUsbPeriods.length > 0 && (
                    <div className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50 p-4">
                      <div>
                        <p className="text-sm font-bold text-amber-950">File contains punches for other months:</p>
                        <p className="mt-1 text-xs text-amber-800">
                          Choose one of the discovered months to switch the Attendance Matrix and import:
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {availableUsbPeriods.map((period) => (
                          <Button
                            key={`${period.year}-${period.month}`}
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={!usbFile || isParsingUsb}
                            onClick={() => {
                              if (!usbFile) return;
                              onAttendancePeriodChange(period.month, period.year);
                              void importUsbFile(usbFile, period.month, period.year);
                            }}
                            className="border-amber-300 bg-white font-bold text-amber-900 hover:bg-amber-100 text-xs"
                          >
                            Import {new Date(period.year, period.month - 1).toLocaleString('en', { month: 'long', year: 'numeric' })}
                          </Button>
                        ))}
                      </div>
                    </div>
                  )}

                  {usbSummary && (
                    <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                      <span className="text-xs font-bold text-emerald-800">{usbSummary}</span>
                    </div>
                  )}
                </CardContent>
              )}
            </Card>

            {/* ─── USB / SPREADSHEET STAFF MATCHING DIALOG ───────── */}
            <Dialog open={usbMatchDialogOpen} onOpenChange={setUsbMatchDialogOpen}>
              <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                  <DialogTitle>Match Biometric Terminal IDs to Staff</DialogTitle>
                  <DialogDescription>
                    Review staff matches for each device ID found in the file. Confirming links each employee&apos;s Biometric ID and synchronizes punches directly to the Attendance Matrix.
                  </DialogDescription>
                </DialogHeader>

                <div className="space-y-3 py-2">
                  {usbMatches.map((match) => {
                    return (
                      <div
                        key={match.biometricId}
                        className="grid gap-3 rounded-xl border border-slate-200 p-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] sm:items-center bg-slate-50/50"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-slate-900">
                            Terminal Biometric ID: <span className="font-mono text-indigo-700">{match.biometricId}</span>
                          </p>
                          <p className="truncate text-xs text-slate-600">Name in file: {match.staffName || 'N/A'}</p>
                          <p className="text-[11px] text-slate-500 font-semibold">{match.punchDays} punches</p>
                        </div>
                        <Select
                          value={match.employeeId || UNASSIGNED_BIOMETRIC_ID}
                          onValueChange={(employeeId) =>
                            setUsbMatches((current) =>
                              current.map((item) =>
                                item.biometricId === match.biometricId
                                  ? { ...item, employeeId: employeeId === UNASSIGNED_BIOMETRIC_ID ? '' : employeeId }
                                  : item
                              )
                            )
                          }
                        >
                          <SelectTrigger className="text-xs bg-white">
                            <SelectValue placeholder="Select staff member" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value={UNASSIGNED_BIOMETRIC_ID}>Select staff member</SelectItem>
                            <SelectItem value={SKIP_BIOMETRIC_ID}>Skip this device ID</SelectItem>
                            {employees.map((emp) => (
                              <SelectItem key={emp.id} value={emp.id} className="text-xs">
                                {emp.name} {emp.biometricId ? `• Bio ID: ${emp.biometricId}` : ''}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    );
                  })}
                </div>

                <DialogFooter className="gap-2 sm:gap-0">
                  <Button variant="outline" onClick={() => setUsbMatchDialogOpen(false)} disabled={isSavingUsb}>
                    Cancel
                  </Button>
                  <Button
                    onClick={handleSaveUsbMappings}
                    disabled={isSavingUsb || usbMatches.length === 0}
                    className="bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs"
                  >
                    {isSavingUsb ? 'Saving & Calculating Attendance...' : 'Confirm Matches & Sync Attendance'}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </>
        )
      )}
    </div>
  );
}

export default UnifiedBiometricSetupHub;
