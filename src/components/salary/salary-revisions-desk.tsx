'use client';

import * as React from 'react';
import { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import {
  TrendingUp,
  History,
  Lock,
  Unlock,
  Plus,
  AlertTriangle,
  CheckCircle2,
  Calendar,
  Building2,
  DollarSign,
  Percent,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  SalaryRevisionRecord,
  SalaryHoldRecord,
  PayGroup,
  getStoredSalaryRevisions,
  saveStoredSalaryRevisions,
  getStoredSalaryHolds,
  saveStoredSalaryHolds,
} from '@/lib/payroll/payroll-processing-engine';

interface SalaryRevisionsDeskProps {
  currentUserProfile?: any;
}

export function SalaryRevisionsDesk({ currentUserProfile }: SalaryRevisionsDeskProps) {
  const { toast } = useToast();

  const [revisions, setRevisions] = useState<SalaryRevisionRecord[]>(() => getStoredSalaryRevisions());
  const [holds, setHolds] = useState<SalaryHoldRecord[]>(() => getStoredSalaryHolds());

  // New Revision Dialog
  const [isRevisionOpen, setIsRevisionOpen] = useState(false);
  const [revEmpName, setRevEmpName] = useState('');
  const [revDesignation, setRevDesignation] = useState('');
  const [revPayGroup, setRevPayGroup] = useState<PayGroup>('teaching');
  const [revPrevGross, setRevPrevGross] = useState('');
  const [revNewGross, setRevNewGross] = useState('');
  const [revEffectiveDate, setRevEffectiveDate] = useState(new Date().toISOString().slice(0, 10));
  const [revReason, setRevReason] = useState('');

  // New Hold Dialog
  const [isHoldOpen, setIsHoldOpen] = useState(false);
  const [holdEmpName, setHoldEmpName] = useState('');
  const [holdAmount, setHoldAmount] = useState('');
  const [holdReason, setHoldReason] = useState('');

  // Handle Add Revision
  const handleCreateRevision = () => {
    if (!revEmpName || !revNewGross) {
      toast({ title: 'Validation Error', description: 'Employee name and revised gross are required.', variant: 'destructive' });
      return;
    }

    const prev = Number(revPrevGross) || 0;
    const curr = Number(revNewGross) || 0;
    const diff = curr - prev;
    const pct = prev > 0 ? Number(((diff / prev) * 100).toFixed(1)) : 0;

    const newRev: SalaryRevisionRecord = {
      id: `REV-${Date.now().toString(36).toUpperCase()}`,
      employeeId: `EMP-REV-${Math.floor(Math.random() * 899 + 100)}`,
      employeeName: revEmpName.trim(),
      designation: revDesignation.trim() || 'Staff Member',
      payGroup: revPayGroup,
      effectiveDate: revEffectiveDate,
      previousGross: prev,
      revisedGross: curr,
      incrementPercentage: pct,
      arrearsAmount: Math.max(0, diff),
      reason: revReason.trim(),
      approvedBy: currentUserProfile?.displayName || 'Directorate of Education',
      createdAt: new Date().toISOString(),
    };

    const updated = [newRev, ...revisions];
    setRevisions(updated);
    saveStoredSalaryRevisions(updated);

    toast({ title: 'Salary Revision Recorded', description: `Increment of ${pct}% recorded for ${newRev.employeeName}.` });
    setIsRevisionOpen(false);
    setRevEmpName('');
  };

  // Handle Add Hold
  const handleCreateHold = () => {
    if (!holdEmpName || !holdAmount) {
      toast({ title: 'Validation Error', description: 'Employee name and hold amount are required.', variant: 'destructive' });
      return;
    }

    const newHold: SalaryHoldRecord = {
      id: `HOLD-${Date.now().toString(36).toUpperCase()}`,
      employeeId: `EMP-HOLD-${Math.floor(Math.random() * 899 + 100)}`,
      employeeName: holdEmpName.trim(),
      month: 5,
      year: 2026,
      holdAmount: Number(holdAmount),
      reason: holdReason.trim(),
      authorizedBy: currentUserProfile?.displayName || 'Principal & Manager',
      isReleased: false,
    };

    const updated = [newHold, ...holds];
    setHolds(updated);
    saveStoredSalaryHolds(updated);

    toast({ title: 'Salary Put on Hold 🔒', description: `₹${newHold.holdAmount.toLocaleString('en-IN')} held for ${newHold.employeeName}.` });
    setIsHoldOpen(false);
    setHoldEmpName('');
  };

  // Handle Release Hold
  const handleReleaseHold = (id: string) => {
    const updated = holds.map(h => {
      if (h.id === id) {
        return {
          ...h,
          isReleased: true,
          releasedAt: new Date().toISOString(),
          releasedBy: currentUserProfile?.displayName || 'Principal & Manager',
          releaseRemarks: 'Audit clearance verified and disbursed.',
        };
      }
      return h;
    });

    setHolds(updated);
    saveStoredSalaryHolds(updated);
    toast({ title: 'Salary Released 🟢', description: 'Held salary released for regular disbursement.' });
  };

  return (
    <div className="space-y-6">
      {/* 1. Revision History Card */}
      <Card className="rounded-3xl border-slate-200 shadow-sm overflow-hidden">
        <CardHeader className="bg-slate-50 border-b p-6 flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-base font-black text-slate-900 flex items-center gap-2">
              <History className="h-5 w-5 text-primary" /> Salary Revision History & Increment Log
            </CardTitle>
            <CardDescription className="text-xs text-slate-500 mt-1">
              Effective-dated scale enhancements, previous vs revised comparison, and arrears calculation.
            </CardDescription>
          </div>
          <Button
            type="button"
            onClick={() => setIsRevisionOpen(true)}
            className="bg-primary text-white rounded-xl text-xs font-bold shadow-md"
          >
            <Plus className="mr-1.5 h-3.5 w-3.5" /> Record Salary Revision
          </Button>
        </CardHeader>

        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-100 border-b text-slate-700 uppercase font-black text-[10px] tracking-wider">
                <tr>
                  <th className="py-3 px-4">Employee</th>
                  <th className="py-3 px-4">Pay Group</th>
                  <th className="py-3 px-4">Effective Date</th>
                  <th className="py-3 px-4 text-right">Previous Gross</th>
                  <th className="py-3 px-4 text-right">Revised Gross</th>
                  <th className="py-3 px-4 text-right">Hike (%)</th>
                  <th className="py-3 px-4 text-right">Monthly Arrears</th>
                  <th className="py-3 px-4">Approved By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium text-slate-800">
                {revisions.length === 0 && (
                  <tr>
                    <td colSpan={8} className="py-8 px-4 text-center text-slate-500">
                      No salary revisions recorded. Genuine revisions will appear here when saved.
                    </td>
                  </tr>
                )}
                {revisions.map(rev => (
                  <tr key={rev.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-bold text-slate-900">
                      <p>{rev.employeeName}</p>
                      <p className="text-[11px] text-slate-500 font-normal">{rev.designation}</p>
                    </td>
                    <td className="py-3 px-4">
                      <Badge variant="outline" className="text-[10px] font-bold uppercase">
                        {rev.payGroup}
                      </Badge>
                    </td>
                    <td className="py-3 px-4 text-slate-600 font-mono">
                      {rev.effectiveDate}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-slate-600">
                      ₹{rev.previousGross.toLocaleString('en-IN')}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-emerald-700">
                      ₹{rev.revisedGross.toLocaleString('en-IN')}
                    </td>
                    <td className="py-3 px-4 text-right font-bold text-emerald-600">
                      +{rev.incrementPercentage}%
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-black text-amber-700">
                      ₹{rev.arrearsAmount.toLocaleString('en-IN')}
                    </td>
                    <td className="py-3 px-4 text-slate-600">
                      {rev.approvedBy}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* 2. Salary Hold & Release Desk */}
      <Card className="rounded-3xl border-slate-200 shadow-sm overflow-hidden">
        <CardHeader className="bg-slate-50 border-b p-6 flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-base font-black text-slate-900 flex items-center gap-2">
              <Lock className="h-5 w-5 text-rose-600" /> Authorized Salary Hold & Release Desk
            </CardTitle>
            <CardDescription className="text-xs text-slate-500 mt-1">
              Stop or release individual staff disbursements pending disciplinary or documentation clearance.
            </CardDescription>
          </div>
          <Button
            type="button"
            onClick={() => setIsHoldOpen(true)}
            variant="outline"
            className="border-rose-300 text-rose-700 hover:bg-rose-50 rounded-xl text-xs font-bold"
          >
            <Lock className="mr-1.5 h-3.5 w-3.5" /> Place Salary on Hold
          </Button>
        </CardHeader>

        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-100 border-b text-slate-700 uppercase font-black text-[10px] tracking-wider">
                <tr>
                  <th className="py-3 px-4">Staff Member</th>
                  <th className="py-3 px-4">Reason for Hold</th>
                  <th className="py-3 px-4 text-right">Hold Amount</th>
                  <th className="py-3 px-4">Authorized By</th>
                  <th className="py-3 px-4 text-center">Status</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium text-slate-800">
                {holds.length > 0 ? (
                  holds.map(h => (
                    <tr key={h.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-bold text-slate-900">
                        {h.employeeName}
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        {h.reason}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-rose-600">
                        ₹{h.holdAmount.toLocaleString('en-IN')}
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        {h.authorizedBy}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <Badge
                          className={`text-[10px] font-black uppercase ${
                            h.isReleased ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white'
                          }`}
                        >
                          {h.isReleased ? 'RELEASED' : 'ON HOLD'}
                        </Badge>
                      </td>
                      <td className="py-3 px-4 text-right">
                        {!h.isReleased ? (
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => handleReleaseHold(h.id)}
                            className="h-7 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg shadow-xs"
                          >
                            <Unlock className="mr-1 h-3 w-3" /> Release
                          </Button>
                        ) : (
                          <span className="text-[11px] text-slate-400">Released by {h.releasedBy}</span>
                        )}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-slate-400">
                      Zero staff salaries currently on hold.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* New Revision Dialog */}
      <Dialog open={isRevisionOpen} onOpenChange={setIsRevisionOpen}>
        <DialogContent className="sm:max-w-md rounded-3xl">
          <DialogHeader>
            <DialogTitle className="text-base font-black text-slate-900">Record Salary Increment / Revision</DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Formally log pay scale enhancement with effective date and arrears calculation.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2 text-xs">
            <div className="space-y-1">
              <Label className="font-bold">Staff Member Name *</Label>
              <Input
                value={revEmpName}
                onChange={e => setRevEmpName(e.target.value)}
                placeholder="e.g. S. Gurmeet Singh"
                className="text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="font-bold">Pay Group</Label>
                <Select value={revPayGroup} onValueChange={(v: any) => setRevPayGroup(v)}>
                  <SelectTrigger className="text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="text-xs">
                    <SelectItem value="teaching">Teaching Faculty</SelectItem>
                    <SelectItem value="non_teaching">Non-Teaching Staff</SelectItem>
                    <SelectItem value="contractual">Contractual</SelectItem>
                    <SelectItem value="support_staff">Support Staff</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <Label className="font-bold">Effective Date</Label>
                <Input
                  type="date"
                  value={revEffectiveDate}
                  onChange={e => setRevEffectiveDate(e.target.value)}
                  className="text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="font-bold">Previous Gross (₹)</Label>
                <Input
                  type="number"
                  value={revPrevGross}
                  onChange={e => setRevPrevGross(e.target.value)}
                  className="text-xs font-mono"
                />
              </div>

              <div className="space-y-1">
                <Label className="font-bold">Revised Gross (₹) *</Label>
                <Input
                  type="number"
                  value={revNewGross}
                  onChange={e => setRevNewGross(e.target.value)}
                  className="text-xs font-mono text-emerald-700 font-bold"
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label className="font-bold">Increment Reason & Order Reference</Label>
              <Textarea
                rows={2}
                value={revReason}
                onChange={e => setRevReason(e.target.value)}
                placeholder="Institutional resolution / circular..."
                className="text-xs"
              />
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setIsRevisionOpen(false)} className="rounded-xl text-xs">
              Cancel
            </Button>
            <Button type="button" onClick={handleCreateRevision} className="bg-primary text-white rounded-xl text-xs font-bold">
              Save Revision
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* New Hold Dialog */}
      <Dialog open={isHoldOpen} onOpenChange={setIsHoldOpen}>
        <DialogContent className="sm:max-w-md rounded-3xl">
          <DialogHeader>
            <DialogTitle className="text-base font-black text-rose-700">Place Staff Salary on Hold</DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Withhold disbursement until authorized clearance is received.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2 text-xs">
            <div className="space-y-1">
              <Label className="font-bold">Staff Member Name *</Label>
              <Input
                value={holdEmpName}
                onChange={e => setHoldEmpName(e.target.value)}
                placeholder="Staff name..."
                className="text-xs"
              />
            </div>

            <div className="space-y-1">
              <Label className="font-bold">Hold Amount (₹) *</Label>
              <Input
                type="number"
                value={holdAmount}
                onChange={e => setHoldAmount(e.target.value)}
                className="text-xs font-mono"
              />
            </div>

            <div className="space-y-1">
              <Label className="font-bold">Detailed Audit Justification *</Label>
              <Textarea
                rows={2}
                value={holdReason}
                onChange={e => setHoldReason(e.target.value)}
                placeholder="Specify regulatory reason..."
                className="text-xs"
              />
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setIsHoldOpen(false)} className="rounded-xl text-xs">
              Cancel
            </Button>
            <Button type="button" onClick={handleCreateHold} className="bg-rose-600 text-white rounded-xl text-xs font-bold">
              Confirm Hold
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
