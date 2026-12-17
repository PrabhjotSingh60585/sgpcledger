'use client';

import React, { useRef, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { useData } from '@/context/data-context';
import { Upload, CheckCircle2, HardDrive } from 'lucide-react';
import type { BiometricRecord } from '@/lib/types';
import {
  parseUniversalAttendanceFile,
  getBiometricRecordPeriods,
  filterBiometricRecordsByPeriod,
  matchEmployee,
} from '@/lib/attendance-parser';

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

export interface OfflineBiometricImporterProps {
  attendanceMonth: number;
  attendanceYear: number;
  onAttendancePeriodChange?: (month: number, year: number) => void;
  onImported?: (records: BiometricRecord[]) => void | Promise<void>;
}

export function OfflineBiometricImporter({
  attendanceMonth,
  attendanceYear,
  onAttendancePeriodChange,
  onImported,
}: OfflineBiometricImporterProps) {
  const { toast } = useToast();
  const { employees = [], saveBiometricData, updateEmployee } = useData();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [usbFile, setUsbFile] = useState<File | null>(null);
  const [isParsingUsb, setIsParsingUsb] = useState<boolean>(false);
  const [usbSummary, setUsbSummary] = useState<string | null>(null);
  const [availableUsbPeriods, setAvailableUsbPeriods] = useState<UsbImportPeriod[]>([]);
  const [parsedUsbRecords, setParsedUsbRecords] = useState<BiometricRecord[]>([]);
  const [usbMatches, setUsbMatches] = useState<UsbBiometricMatch[]>([]);
  const [usbMatchDialogOpen, setUsbMatchDialogOpen] = useState<boolean>(false);
  const [isSavingUsb, setIsSavingUsb] = useState<boolean>(false);

  const handleUsbFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUsbFile(file);
    await importUsbFile(file, attendanceMonth, attendanceYear);
    e.target.value = '';
  };

  const importUsbFile = async (file: File, targetMonth: number, targetYear: number) => {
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
        setUsbSummary(
          `File contains ${parseResult.records.length} punches, but none for ${targetMonth}/${targetYear}. Select one of the discovered periods below.`
        );
        setIsParsingUsb(false);
        return;
      }

      setParsedUsbRecords(targetRecords);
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
      setUsbSummary(`Parsed ${targetRecords.length} punches across ${matches.length} unique terminal/staff IDs.`);
    } catch (err: unknown) {
      toast({ title: 'Import Failed', description: (err instanceof Error ? err.message : String(err)), variant: 'destructive' });
    } finally {
      setIsParsingUsb(false);
    }
  };

  const handleSaveUsbMappings = async () => {
    setIsSavingUsb(true);
    try {
      for (const m of usbMatches) {
        if (m.employeeId && m.employeeId !== SKIP_BIOMETRIC_ID) {
          const emp = employees.find((e) => e.id === m.employeeId);
          if (emp && String(emp.biometricId).trim() !== m.biometricId) {
            await updateEmployee(emp.id, { biometricId: m.biometricId });
          }
        }
      }

      const skippedIds = new Set(
        usbMatches.filter((m) => m.employeeId === SKIP_BIOMETRIC_ID).map((m) => m.biometricId)
      );
      const recordsToSave = parsedUsbRecords.filter(
        (r) => !skippedIds.has(String(r.sourceBiometricId || r.employeeId || '').trim())
      );

      await saveBiometricData(recordsToSave);
      toast({
        title: 'Offline Attendance Imported',
        description: `Successfully imported and synchronized ${recordsToSave.length} records for ${attendanceMonth}/${attendanceYear}.`,
      });

      setUsbMatchDialogOpen(false);
      setUsbFile(null);
      if (onImported) await onImported(recordsToSave);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('sgpc-attendance-updated'));
      }
    } catch (err: unknown) {
      toast({ title: 'Save Failed', description: (err instanceof Error ? err.message : String(err)), variant: 'destructive' });
    } finally {
      setIsSavingUsb(false);
    }
  };

  return (
    <>
      <Card className="rounded-3xl border-purple-200 shadow-sm overflow-hidden bg-white">
        <CardHeader className="bg-gradient-to-r from-purple-50/80 to-white border-b border-purple-100 pb-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-purple-100 text-purple-700">
                <HardDrive className="h-5 w-5" />
              </div>
              <div>
                <CardTitle className="text-base text-slate-900 font-black">
                  Offline USB &amp; File Attendance Importer
                </CardTitle>
                <CardDescription className="text-xs">
                  Import exported attendance files from USB flash drives, ZKTeco attlog.dat, RealTime text/log exports, Excel sheets, CSV, or PDF reports.
                </CardDescription>
              </div>
            </div>
            <Badge className="bg-purple-100 text-purple-800 border-purple-200 text-xs font-bold">
              Offline Method Active
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="p-6 space-y-5">
          <div
            onClick={() => fileInputRef.current?.click()}
            className="border-2 border-dashed border-purple-300 hover:border-purple-500 bg-purple-50/30 hover:bg-purple-50/60 rounded-3xl p-10 text-center cursor-pointer transition-all space-y-3"
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".dat,.txt,.log,.tsv,.csv,.xlsx,.xls,.pdf"
              onChange={handleUsbFileChange}
              className="hidden"
            />
            <div className="h-14 w-14 bg-purple-100 text-purple-700 rounded-2xl flex items-center justify-center mx-auto shadow-sm">
              <Upload className="h-7 w-7" />
            </div>
            <div>
              <p className="text-sm font-black text-slate-900">
                {isParsingUsb
                  ? 'Parsing biometric file...'
                  : usbFile
                  ? usbFile.name
                  : 'Click to select attendance report / biometric USB log file'}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Supports ZKTeco <code className="text-purple-700 font-mono font-bold">attlog.dat</code>, RealTime <code className="text-purple-700 font-mono font-bold">.txt/.log</code>, Excel <code className="text-purple-700 font-mono font-bold">.xlsx</code>, CSV, and PDF reports
              </p>
            </div>
          </div>

          {availableUsbPeriods.length > 0 && (
            <div className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50 p-4">
              <p className="text-sm font-bold text-amber-950">File contains punches for detected periods:</p>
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
                      onAttendancePeriodChange?.(period.month, period.year);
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
      </Card>

      <Dialog open={usbMatchDialogOpen} onOpenChange={setUsbMatchDialogOpen}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Match Biometric Terminal IDs to Staff</DialogTitle>
            <DialogDescription>
              Review staff matches for each device ID found in the file. Confirming links each employee&apos;s Biometric ID and saves attendance records.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2">
            {usbMatches.map((match) => (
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
            ))}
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
  );
}
