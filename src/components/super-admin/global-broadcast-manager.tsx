'use client';

import React, { useState, useEffect } from 'react';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { useFirestore } from '@/firebase/provider';
import { useData } from '@/context/data-context';
import { useToast } from '@/hooks/use-toast';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Badge } from '@/components/ui/badge';
import { Radio, AlertTriangle, Bell, ShieldAlert, Sparkles, Send, Trash2, CheckCircle2 } from 'lucide-react';
import { GlobalBroadcast } from '@/components/layout/global-broadcast-banner';

export function GlobalBroadcastManager() {
  const db = useFirestore();
  const { toast } = useToast();
  const { currentUser, isSuperAdmin } = useData();

  const [active, setActive] = useState(false);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [severity, setSeverity] = useState<'info' | 'warning' | 'critical'>('warning');
  const [expiresHours, setExpiresHours] = useState('24');
  const [isSaving, setIsSaving] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);

  useEffect(() => {
    if (!db) return;
    getDoc(doc(db, 'system_settings', 'global_broadcast'))
      .then((snap) => {
        if (snap.exists()) {
          const data = snap.data() as GlobalBroadcast;
          setActive(data.active || false);
          setTitle(data.title || '');
          setMessage(data.message || '');
          setSeverity(data.severity || 'warning');
          setLastUpdated(data.issuedAt || null);
        }
      })
      .catch((err) => console.warn('[GlobalBroadcastManager] Error loading broadcast:', err));
  }, [db]);

  const handleSaveBroadcast = async (shouldActivate: boolean) => {
    if (!db) return;
    if (shouldActivate && (!title.trim() || !message.trim())) {
      toast({
        title: 'Validation Error',
        description: 'Please provide both a title and message for the broadcast banner.',
        variant: 'destructive',
      });
      return;
    }

    setIsSaving(true);
    try {
      const now = new Date();
      let expiresAt: string | undefined = undefined;
      const hoursNum = parseInt(expiresHours, 10);
      if (!isNaN(hoursNum) && hoursNum > 0) {
        expiresAt = new Date(now.getTime() + hoursNum * 3600 * 1000).toISOString();
      }

      const payload: GlobalBroadcast = {
        active: shouldActivate,
        title: title.trim(),
        message: message.trim(),
        severity,
        expiresAt,
        issuedAt: now.toISOString(),
        issuedBy: currentUser?.email || 'Super Admin',
      };

      await setDoc(doc(db, 'system_settings', 'global_broadcast'), payload, { merge: true });
      setActive(shouldActivate);
      setLastUpdated(now.toISOString());

      toast({
        title: shouldActivate ? 'Global Broadcast Dispatched' : 'Broadcast Terminated',
        description: shouldActivate
          ? 'Urgent banner is now visible across all connected branch terminals.'
          : 'Active broadcast banner has been deactivated.',
      });
    } catch (err: unknown) {
      toast({
        title: 'Error Saving Broadcast',
        description: (err instanceof Error ? err.message : String(err)) || 'Could not update broadcast settings.',
        variant: 'destructive',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const applyPreset = (presetTitle: string, presetMsg: string, presetSeverity: 'info' | 'warning' | 'critical', hours: string) => {
    setTitle(presetTitle);
    setMessage(presetMsg);
    setSeverity(presetSeverity);
    setExpiresHours(hours);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-slate-900/60 p-6 rounded-2xl border border-slate-800">
        <div>
          <div className="flex items-center gap-2">
            <Radio className="h-5 w-5 text-amber-400 animate-pulse" />
            <h3 className="text-lg font-black text-white uppercase tracking-wider">
              Emergency Broadcast & Institutional Alert System
            </h3>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Dispatch urgent notices, financial freeze announcements, or scheduled maintenance alerts to all logged-in staff in real time.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Badge
            variant="outline"
            className={active ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40 px-3 py-1' : 'bg-slate-800 text-slate-400 border-slate-700 px-3 py-1'}
          >
            {active ? 'BROADCAST LIVE' : 'TRANSMITTER IDLE'}
          </Badge>

          {active && (
            <Button
              variant="destructive"
              size="sm"
              onClick={() => handleSaveBroadcast(false)}
              disabled={isSaving}
              className="font-bold text-xs"
            >
              <Trash2 className="h-3.5 w-3.5 mr-1.5" />
              Kill Broadcast
            </Button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Composer Form */}
        <div className="lg:col-span-7 space-y-6">
          <Card className="bg-slate-900/40 border-slate-800 text-slate-100">
            <CardHeader>
              <CardTitle className="text-base font-black uppercase tracking-wider flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-primary" />
                Compose Announcement
              </CardTitle>
              <CardDescription className="text-xs text-slate-400">
                Choose severity level, target message, and auto-expiration window.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label className="text-xs font-bold uppercase text-slate-300">Severity Tier</Label>
                <div className="grid grid-cols-3 gap-3">
                  <button
                    type="button"
                    onClick={() => setSeverity('info')}
                    className={`flex items-center justify-center gap-2 p-3 rounded-xl border text-xs font-bold transition-all ${
                      severity === 'info'
                        ? 'bg-indigo-950/80 border-indigo-500 text-indigo-200 ring-2 ring-indigo-500/30'
                        : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Bell className="h-4 w-4 text-indigo-400" />
                    Notice (Info)
                  </button>
                  <button
                    type="button"
                    onClick={() => setSeverity('warning')}
                    className={`flex items-center justify-center gap-2 p-3 rounded-xl border text-xs font-bold transition-all ${
                      severity === 'warning'
                        ? 'bg-amber-950/80 border-amber-500 text-amber-200 ring-2 ring-amber-500/30'
                        : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <AlertTriangle className="h-4 w-4 text-amber-400" />
                    Warning
                  </button>
                  <button
                    type="button"
                    onClick={() => setSeverity('critical')}
                    className={`flex items-center justify-center gap-2 p-3 rounded-xl border text-xs font-bold transition-all ${
                      severity === 'critical'
                        ? 'bg-red-950/80 border-red-500 text-red-200 ring-2 ring-red-500/30'
                        : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <ShieldAlert className="h-4 w-4 text-red-400" />
                    Critical Lock
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <Label className="text-xs font-bold uppercase text-slate-300">Broadcast Title / Headline</Label>
                <Input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., FISCAL YEAR-END AUDIT FREEZE"
                  className="bg-slate-950/80 border-slate-800 text-white font-bold"
                />
              </div>

              <div className="space-y-2">
                <Label className="text-xs font-bold uppercase text-slate-300">Detailed Message Body</Label>
                <Textarea
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="e.g., All cash vouchers and purchase approvals are paused until 5:00 PM for central ledger balancing."
                  rows={3}
                  className="bg-slate-950/80 border-slate-800 text-slate-200 text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label className="text-xs font-bold uppercase text-slate-300">Auto-Expire Duration</Label>
                  <select
                    value={expiresHours}
                    onChange={(e) => setExpiresHours(e.target.value)}
                    className="w-full h-10 px-3 rounded-md bg-slate-950 border border-slate-800 text-xs text-slate-200"
                  >
                    <option value="2">2 Hours</option>
                    <option value="6">6 Hours</option>
                    <option value="12">12 Hours</option>
                    <option value="24">24 Hours (1 Day)</option>
                    <option value="72">72 Hours (3 Days)</option>
                    <option value="168">7 Days (1 Week)</option>
                    <option value="0">Never (Manual Dismiss)</option>
                  </select>
                </div>

                <div className="flex flex-col justify-end">
                  <Button
                    onClick={() => handleSaveBroadcast(true)}
                    disabled={isSaving}
                    className="w-full bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-slate-950 font-black tracking-wide"
                  >
                    <Send className="h-4 w-4 mr-2" />
                    {isSaving ? 'Broadcasting...' : 'Deploy Global Alert'}
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Quick Presets */}
          <div className="space-y-2">
            <Label className="text-xs font-bold uppercase tracking-wider text-slate-400">Quick Alert Templates</Label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => applyPreset('FINANCIAL AUDIT FREEZE', 'Central treasury audit underway. New vouchers and salary submissions are temporarily on hold.', 'critical', '6')}
                className="p-3 text-left rounded-xl bg-slate-900/60 hover:bg-slate-850 border border-slate-800 text-xs transition"
              >
                <div className="font-bold text-red-400">Audit Freeze</div>
                <div className="text-[11px] text-slate-400 line-clamp-2 mt-0.5">Pause vouchers and disbursements for audit.</div>
              </button>

              <button
                type="button"
                onClick={() => applyPreset('SCHEDULED SERVER MAINTENANCE', 'System update scheduled tonight at 11:00 PM IST. Please finalize all pending entries beforehand.', 'warning', '12')}
                className="p-3 text-left rounded-xl bg-slate-900/60 hover:bg-slate-850 border border-slate-800 text-xs transition"
              >
                <div className="font-bold text-amber-400">Maintenance</div>
                <div className="text-[11px] text-slate-400 line-clamp-2 mt-0.5">Notify users of upcoming downtime window.</div>
              </button>

              <button
                type="button"
                onClick={() => applyPreset('MONTH-END SALARY NOTIFICATION', 'Salary slips for the current month have been generated. Branch managers must review and sign.', 'info', '48')}
                className="p-3 text-left rounded-xl bg-slate-900/60 hover:bg-slate-850 border border-slate-800 text-xs transition"
              >
                <div className="font-bold text-indigo-400">Payroll Ready</div>
                <div className="text-[11px] text-slate-400 line-clamp-2 mt-0.5">Alert branches that monthly payroll is finalized.</div>
              </button>
            </div>
          </div>
        </div>

        {/* Live Preview & Status */}
        <div className="lg:col-span-5 space-y-6">
          <Card className="bg-slate-900/40 border-slate-800 text-slate-100">
            <CardHeader>
              <CardTitle className="text-base font-black uppercase tracking-wider">Live Banner Preview</CardTitle>
              <CardDescription className="text-xs text-slate-400">
                This is exactly how all branch managers, accountants, and staff see the alert banner on their screens.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div
                className={`p-4 rounded-xl border backdrop-blur-md transition-all ${
                  severity === 'critical'
                    ? 'bg-red-950/80 border-red-500/50 text-red-200'
                    : severity === 'warning'
                    ? 'bg-amber-950/80 border-amber-500/50 text-amber-200'
                    : 'bg-indigo-950/80 border-indigo-500/50 text-indigo-200'
                }`}
              >
                <div className="flex items-start gap-3">
                  {severity === 'critical' ? (
                    <ShieldAlert className="h-5 w-5 text-red-400 shrink-0 mt-0.5 animate-pulse" />
                  ) : severity === 'warning' ? (
                    <AlertTriangle className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
                  ) : (
                    <Bell className="h-5 w-5 text-indigo-400 shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded-full bg-white/20 text-white">
                        {severity.toUpperCase()}
                      </span>
                      <span className="text-xs font-black truncate">{title || 'ANNOUNCEMENT HEADLINE'}</span>
                    </div>
                    <p className="text-xs opacity-90">
                      {message || 'Broadcast message details will appear here.'}
                    </p>
                  </div>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-slate-950/80 border border-slate-800 space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>Current Status:</span>
                  <span className={active ? 'text-emerald-400 font-bold' : 'text-slate-500'}>
                    {active ? 'Active & Visible' : 'Inactive'}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>Last Dispatched:</span>
                  <span className="text-slate-200 font-mono text-[11px]">
                    {lastUpdated ? new Date(lastUpdated).toLocaleString() : 'Never'}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>Target Audience:</span>
                  <span className="text-slate-200 font-bold">All 100% Connected Users</span>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
