'use client';

/**
 * AttendanceSettingsPanel
 * ─────────────────────────────────────────────────────────────────────────────
 * A self-contained, easy-to-use card for configuring attendance calculation
 * rules. Extracted from the giant attendance-tab.tsx so each section is clear,
 * labelled, and accessible on its own settings tab.
 *
 * Settings persisted (in priority order):
 *  1. Firestore: system_settings/biometric_policy_<branchId>
 *  2. Firestore: system_settings/biometric_config_<branchId>.timeLimits
 *  3. POST /api/biometric/config
 *  4. localStorage (offline fallback)
 */

import * as React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { useData } from '@/context/data-context';
import { useFirestore } from '@/firebase';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import {
  Clock,
  Sun,
  CalendarDays,
  Fingerprint,
  Save,
  RotateCcw,
  CheckCircle2,
  AlertTriangle,
  Timer,
  ArrowRightLeft,
  CalendarX2,
  Info,
} from 'lucide-react';
import { cn } from '@/lib/utils';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface AttendancePolicy {
  // Basic rules
  halfDayThresholdHours: number;
  singlePunchPolicy: 'half_day' | 'present' | 'absent';
  considerSundaysAsOff: boolean;
  includeHolidays: boolean;
  // Time-limit enforcement
  enforceTimeLimits: boolean;
  maxInTime: string;          // "HH:MM" — after this = late / half-day trigger
  halfDayInTimeCutoff: string; // "HH:MM" — after this = definitely half-day
  minOutTime: string;          // "HH:MM" — must leave after this for full credit
  minFullDayHours: number;
  minHalfDayHours: number;
  // Metadata
  updatedAt?: string;
  updatedBy?: string;
}

const DEFAULT_POLICY: AttendancePolicy = {
  halfDayThresholdHours:   4,
  singlePunchPolicy:       'half_day',
  considerSundaysAsOff:    true,
  includeHolidays:         true,
  enforceTimeLimits:       false,
  maxInTime:               '09:30',
  halfDayInTimeCutoff:     '11:00',
  minOutTime:              '17:00',
  minFullDayHours:         7,
  minHalfDayHours:         4,
};

// ─── Helpers ─────────────────────────────────────────────────────────────────

function SectionHeader({ icon: Icon, title, description, accent = 'blue' }: {
  icon: any;
  title: string;
  description: string;
  accent?: 'blue' | 'amber' | 'emerald' | 'violet';
}) {
  const colors: Record<string, string> = {
    blue:    'bg-blue-100 text-blue-700',
    amber:   'bg-amber-100 text-amber-700',
    emerald: 'bg-emerald-100 text-emerald-700',
    violet:  'bg-violet-100 text-violet-700',
  };
  return (
    <div className="flex items-start gap-3 mb-4">
      <div className={cn('p-2 rounded-xl shrink-0', colors[accent])}>
        <Icon className="h-4 w-4" />
      </div>
      <div>
        <p className="text-sm font-black text-slate-900">{title}</p>
        <p className="text-xs text-muted-foreground font-medium">{description}</p>
      </div>
    </div>
  );
}

function SettingRow({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-3 border-b last:border-none">
      <div className="space-y-0.5 min-w-0">
        <p className="text-sm font-bold text-slate-800">{label}</p>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

export function AttendanceSettingsPanel() {
  const { currentBranchId, currentUser } = useData();
  const db = useFirestore();
  const { toast } = useToast();

  const [policy, setPolicy] = React.useState<AttendancePolicy>(DEFAULT_POLICY);
  const [isSaving, setIsSaving] = React.useState(false);
  const [isLoaded, setIsLoaded] = React.useState(false);
  const [hasChanges, setHasChanges] = React.useState(false);
  const savedRef = React.useRef<AttendancePolicy>(DEFAULT_POLICY);

  // Track changes
  const update = <K extends keyof AttendancePolicy>(key: K, value: AttendancePolicy[K]) => {
    setPolicy(prev => {
      const next = { ...prev, [key]: value };
      setHasChanges(JSON.stringify(next) !== JSON.stringify(savedRef.current));
      return next;
    });
  };

  // ── Load policy on mount ──────────────────────────────────────────────────
  React.useEffect(() => {
    if (!currentBranchId) return;
    let mounted = true;

    async function load() {
      // Tier 1: Firestore
      if (db) {
        try {
          const snap = await getDoc(doc(db, 'system_settings', `biometric_policy_${currentBranchId}`));
          if (snap.exists() && mounted) {
            const d = snap.data() as Partial<AttendancePolicy>;
            const loaded: AttendancePolicy = { ...DEFAULT_POLICY, ...d };
            setPolicy(loaded);
            savedRef.current = loaded;
            setIsLoaded(true);
            return;
          }
        } catch (_) {}
      }

      // Tier 2: localStorage
      try {
        const raw = localStorage.getItem(`sgpc_time_limits_${currentBranchId}`);
        if (raw && mounted) {
          const d = JSON.parse(raw) as Partial<AttendancePolicy>;
          const loaded: AttendancePolicy = { ...DEFAULT_POLICY, ...d };
          setPolicy(loaded);
          savedRef.current = loaded;
          setIsLoaded(true);
          return;
        }
      } catch (_) {}

      if (mounted) setIsLoaded(true);
    }

    load();
    return () => { mounted = false; };
  }, [currentBranchId, db]);

  // ── Save policy ───────────────────────────────────────────────────────────
  const handleSave = async () => {
    if (!currentUser) {
      toast({ variant: 'destructive', title: 'Sign-in Required', description: 'Sign in again before saving attendance settings.' });
      return;
    }
    if (!currentBranchId) {
      toast({ variant: 'destructive', title: 'Branch Required', description: 'Select a branch first.' });
      return;
    }
    setIsSaving(true);

    const payload: AttendancePolicy = {
      ...policy,
      updatedAt: new Date().toISOString(),
      updatedBy: currentUser?.uid || 'user',
    };

    try {
      // 1. localStorage (instant, offline-safe)
      try {
        localStorage.setItem(`sgpc_time_limits_${currentBranchId}`, JSON.stringify(payload));
      } catch (_) {}

      // 2. Firestore
      if (db) {
        await setDoc(doc(db, 'system_settings', `biometric_policy_${currentBranchId}`), payload, { merge: true });
        await setDoc(doc(db, 'system_settings', `biometric_config_${currentBranchId}`), { timeLimits: payload }, { merge: true });
      }

      // 3. API route (biometric bridge)
      let apiSyncError: string | null = null;
      try {
        const response = await fetch('/api/biometric/config', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${await currentUser.getIdToken()}`,
          },
          body: JSON.stringify({ branchId: currentBranchId, timeLimits: payload }),
        });
        if (!response.ok) {
          const result = await response.json().catch(() => null);
          throw new Error(result?.error || 'Biometric setup could not be synchronized.');
        }
      } catch (error) {
        console.error('Failed to synchronize biometric time-limit settings:', error);
        apiSyncError = error instanceof Error ? error.message : 'Biometric setup could not be synchronized.';
      }

      savedRef.current = payload;
      setPolicy(payload);
      setHasChanges(false);

      toast({
        title: apiSyncError ? 'Policy Saved with Setup Warning' : 'Settings Saved ✅',
        description: apiSyncError || (payload.enforceTimeLimits
          ? `Time limits active — morning cutoff ${payload.maxInTime}, half-day ${payload.halfDayInTimeCutoff}, out by ${payload.minOutTime}.`
          : 'Settings saved. Time-limit enforcement is currently OFF.'),
        variant: apiSyncError ? 'destructive' : undefined,
      });
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Save Failed', description: e.message });
    } finally {
      setIsSaving(false);
    }
  };

  const handleReset = () => {
    setPolicy(savedRef.current);
    setHasChanges(false);
  };

  if (!isLoaded) {
    return (
      <div className="flex h-40 items-center justify-center text-muted-foreground text-xs font-bold animate-pulse">
        Loading attendance settings…
      </div>
    );
  }

  return (
    <div className="space-y-6 w-full max-w-7xl">

      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h2 className="text-xl font-black text-slate-900 tracking-tight">Attendance Settings &amp; Time Limits</h2>
          <p className="text-sm text-muted-foreground font-medium">
            Configure how biometric punches are converted to attendance records, half-day cutoffs, and payroll.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {hasChanges && (
            <Badge variant="outline" className="text-amber-700 border-amber-400 bg-amber-50 font-bold text-xs gap-1">
              <AlertTriangle className="h-3 w-3" /> Unsaved changes
            </Badge>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={handleReset}
            disabled={!hasChanges || isSaving}
            className="h-9 rounded-xl font-bold text-xs gap-1.5"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Discard
          </Button>
          <Button
            size="sm"
            onClick={handleSave}
            disabled={isSaving}
            className="h-9 rounded-xl font-black text-xs gap-1.5"
          >
            {isSaving ? (
              <span className="flex items-center gap-1"><span className="animate-spin">⏳</span> Saving…</span>
            ) : (
              <><Save className="h-3.5 w-3.5" /> Save Settings</>
            )}
          </Button>
        </div>
      </div>

      {/* ── 2-Column Rules & Cutoffs Layout (Fills Widescreen Cleanly) ───────── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 w-full items-start">
        {/* ── Section 1: Basic Attendance Rules ──────────────────────────────── */}
        <Card className="rounded-2xl border shadow-sm flex flex-col justify-between">
          <CardHeader className="pb-2 pt-5 px-6">
            <SectionHeader
              icon={CalendarDays}
              title="Basic Attendance Rules"
              description="Define how daily presence is calculated from punch data."
              accent="blue"
            />
          </CardHeader>
          <CardContent className="px-6 pb-5 space-y-4">

            <SettingRow
              label="Sundays Off"
              hint="Count all Sundays as weekly-off (no deduction) in the salary calculation."
            >
              <Switch
                id="att-sundays-off"
                checked={policy.considerSundaysAsOff}
                onCheckedChange={v => update('considerSundaysAsOff', v)}
              />
            </SettingRow>

            <SettingRow
              label="Public Holidays Off"
              hint="Mark gazetted Punjab / SGPC holidays as paid days (no deduction)."
            >
              <Switch
                id="att-holidays-off"
                checked={policy.includeHolidays}
                onCheckedChange={v => update('includeHolidays', v)}
              />
            </SettingRow>

            <SettingRow
              label="Half-Day Threshold"
              hint="Minimum hours of work that count as a half-day. Staff below this threshold will be marked Absent."
            >
              <div className="flex items-center gap-2">
                <Input
                  id="att-halfday-hours"
                  type="number"
                  min={1}
                  max={12}
                  value={policy.halfDayThresholdHours}
                  onChange={e => update('halfDayThresholdHours', Number(e.target.value))}
                  className="w-20 h-9 text-center font-bold rounded-xl border"
                />
                <span className="text-xs text-muted-foreground font-bold">hrs</span>
              </div>
            </SettingRow>

            <SettingRow
              label="Single Punch Policy"
              hint="What to record when only one punch (in or out) is captured for the day."
            >
              <Select
                value={policy.singlePunchPolicy}
                onValueChange={v => update('singlePunchPolicy', v as AttendancePolicy['singlePunchPolicy'])}
              >
                <SelectTrigger className="w-36 h-9 rounded-xl font-bold text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-xl">
                  <SelectItem value="half_day" className="font-bold text-xs">Mark as Half Day</SelectItem>
                  <SelectItem value="present" className="font-bold text-xs">Mark as Present</SelectItem>
                  <SelectItem value="absent" className="font-bold text-xs">Mark as Absent</SelectItem>
                </SelectContent>
              </Select>
            </SettingRow>

            <div className="p-3.5 rounded-xl bg-blue-50/60 border border-blue-200/80 text-blue-900 text-xs">
              <p className="font-black text-[11px] uppercase tracking-wider mb-1 text-blue-800">Rule Logic Preview</p>
              <p className="text-[11px] leading-relaxed">
                Staff with single punch get marked as <strong>{policy.singlePunchPolicy.replace('_', ' ')}</strong>.
                Work hours below <strong>{policy.halfDayThresholdHours}h</strong> count as Absent.
              </p>
            </div>

          </CardContent>
        </Card>

        {/* ── Section 2: Time-Limit Enforcement ──────────────────────────────── */}
        <Card className={cn(
          'rounded-2xl border shadow-sm transition-all duration-300 flex flex-col',
          policy.enforceTimeLimits ? 'border-amber-300 bg-amber-50/30' : ''
        )}>
          <CardHeader className="pb-2 pt-5 px-6">
            <SectionHeader
              icon={Timer}
              title="Time-Limit Enforcement"
              description="Enforce strict clock-in / clock-out cutoffs. Leave OFF to use only hours-based rules."
              accent="amber"
            />
            <div className="flex items-center gap-3 mt-1">
              <Switch
                id="att-enforce-time"
                checked={policy.enforceTimeLimits}
                onCheckedChange={v => update('enforceTimeLimits', v)}
              />
              <Label htmlFor="att-enforce-time" className="font-black text-sm cursor-pointer">
                {policy.enforceTimeLimits ? (
                  <span className="text-amber-700 flex items-center gap-1"><CheckCircle2 className="h-3.5 w-3.5" /> Enforcement ON</span>
                ) : (
                  <span className="text-muted-foreground">Enforcement OFF</span>
                )}
              </Label>
            </div>
          </CardHeader>

          {policy.enforceTimeLimits && (
            <CardContent className="px-6 pb-5 space-y-3">

              <SettingRow
                label="Morning Cutoff (Max In-Time)"
                hint="Staff arriving after this time will be flagged as late. Used with half-day logic."
              >
                <Input
                  type="time"
                  value={policy.maxInTime}
                  onChange={e => update('maxInTime', e.target.value)}
                  className="w-32 h-9 font-bold rounded-xl border text-center"
                />
              </SettingRow>

              <SettingRow
                label="Half-Day Arrival Cutoff"
                hint="Staff arriving after this time are automatically marked half-day, regardless of hours worked."
              >
                <Input
                  type="time"
                  value={policy.halfDayInTimeCutoff}
                  onChange={e => update('halfDayInTimeCutoff', e.target.value)}
                  className="w-32 h-9 font-bold rounded-xl border text-center"
                />
              </SettingRow>

              <SettingRow
                label="Minimum Out-Time"
                hint="Staff leaving before this time cannot receive full-day credit."
              >
                <Input
                  type="time"
                  value={policy.minOutTime}
                  onChange={e => update('minOutTime', e.target.value)}
                  className="w-32 h-9 font-bold rounded-xl border text-center"
                />
              </SettingRow>

              <SettingRow
                label="Minimum Hours for Full Day"
                hint="Total working hours required for a full-day presence (after applying in/out times)."
              >
                <div className="flex items-center gap-2">
                  <Input
                    type="number"
                    min={1}
                    max={12}
                    value={policy.minFullDayHours}
                    onChange={e => update('minFullDayHours', Number(e.target.value))}
                    className="w-20 h-9 text-center font-bold rounded-xl border"
                  />
                  <span className="text-xs text-muted-foreground font-bold">hrs</span>
                </div>
              </SettingRow>

              <SettingRow
                label="Minimum Hours for Half Day"
                hint="Total working hours that qualify as a half-day instead of absent."
              >
                <div className="flex items-center gap-2">
                  <Input
                    type="number"
                    min={1}
                    max={12}
                    value={policy.minHalfDayHours}
                    onChange={e => update('minHalfDayHours', Number(e.target.value))}
                    className="w-20 h-9 text-center font-bold rounded-xl border"
                  />
                  <span className="text-xs text-muted-foreground font-bold">hrs</span>
                </div>
              </SettingRow>

              {/* Visual summary */}
              <div className="mt-3 p-4 rounded-xl bg-amber-50 border border-amber-200 space-y-2">
                <p className="text-[10px] font-black uppercase tracking-widest text-amber-700">Active Policy Summary</p>
                <div className="grid grid-cols-2 gap-2 text-xs font-bold text-amber-900">
                  <span>Late after</span>            <span>{policy.maxInTime}</span>
                  <span>Half-day if after</span>     <span>{policy.halfDayInTimeCutoff}</span>
                  <span>Must leave after</span>      <span>{policy.minOutTime}</span>
                  <span>Full day min</span>           <span>{policy.minFullDayHours} hrs</span>
                  <span>Half day min</span>           <span>{policy.minHalfDayHours} hrs</span>
                </div>
              </div>
            </CardContent>
          )}

          {!policy.enforceTimeLimits && (
            <CardContent className="px-6 pb-5">
              <div className="flex items-start gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200">
                <Info className="h-4 w-4 text-slate-400 mt-0.5 shrink-0" />
                <p className="text-xs text-muted-foreground font-medium leading-relaxed">
                  Time-limit enforcement is <strong>OFF</strong>. Attendance is determined purely
                  by the half-day threshold ({policy.halfDayThresholdHours}h) and single-punch policy.
                  Enable the switch above to activate strict institutional morning/evening cutoffs.
                </p>
              </div>
            </CardContent>
          )}
        </Card>
      </div>

      {/* ── Quick Reference ─────────────────────────────────────────────────── */}
      <Card className="rounded-2xl border border-dashed shadow-none bg-slate-50">
        <CardContent className="px-6 py-4">
          <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-3">
            Attendance Status Key
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-bold">
            {[
              { code: 'P',   label: 'Present',       color: 'bg-emerald-100 text-emerald-800' },
              { code: 'HD',  label: 'Half Day',       color: 'bg-yellow-100 text-yellow-800' },
              { code: 'OD',  label: 'On Duty',        color: 'bg-blue-100 text-blue-800' },
              { code: 'WO',  label: 'Weekly Off',     color: 'bg-slate-100 text-slate-700' },
              { code: 'H',   label: 'Holiday',        color: 'bg-violet-100 text-violet-800' },
              { code: 'A',   label: 'Absent',         color: 'bg-red-100 text-red-800' },
              { code: 'LWP', label: 'Leave W/o Pay',  color: 'bg-orange-100 text-orange-800' },
              { code: 'CL',  label: 'Casual Leave',   color: 'bg-teal-100 text-teal-800' },
            ].map(({ code, label, color }) => (
              <div key={code} className={cn('flex items-center gap-1.5 px-2 py-1.5 rounded-lg', color)}>
                <span className="font-black text-[10px]">{code}</span>
                <span className="text-[10px]">{label}</span>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

    </div>
  );
}
