'use client';

import * as React from 'react';
import { v4 as uuidv4 } from 'uuid';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { IndianRupee, ShieldCheck } from 'lucide-react';

type OverrideHead = { id: string; name: string; dueAmount: number; isTransport?: boolean };
type Props = {
  student: { id: string; name: string; admissionNo?: string; classId?: string; section?: string; branchId?: string };
  feeHeads: OverrideHead[];
  trigger?: React.ReactNode;
  onSaved?: () => void;
};

const money = (n: number) => new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(n);

export function OutstandingFeeOverrideDialog({ student, feeHeads, trigger, onSaved }: Props) {
  const { toast } = useToast();
  const [open, setOpen] = React.useState(false);
  const [mode, setMode] = React.useState<'full' | 'partial'>('full');
  const [selected, setSelected] = React.useState<string[]>([]);
  const [amount, setAmount] = React.useState('');
  const [reason, setReason] = React.useState('');
  const [saving, setSaving] = React.useState(false);
  const outstanding = feeHeads.reduce((sum, h) => sum + Math.max(0, Number(h.dueAmount) || 0), 0);
  const eligibleHeads = feeHeads.filter(h => Number(h.dueAmount) > 0);
  const selectedHeads = eligibleHeads.filter(h => selected.includes(h.id));
  const selectedTotal = selectedHeads.reduce((sum, h) => sum + Number(h.dueAmount), 0);
  const requestedAmount = mode === 'full' ? outstanding : Number(amount);
  const canSubmit = outstanding > 0 && reason.trim().length >= 5 && Number.isFinite(requestedAmount) && requestedAmount > 0 && requestedAmount <= (mode === 'full' ? outstanding : selectedTotal) && selectedHeads.length > 0;

  React.useEffect(() => {
    if (open) {
      setSelected(eligibleHeads.map(h => h.id));
      setAmount(String(outstanding));
      setMode('full');
      setReason('');
    }
  }, [open, outstanding]);

  const submit = async () => {
    if (!canSubmit) return;
    setSaving(true);
    try {
      const token = await (await import('firebase/auth')).getAuth().currentUser?.getIdToken();
      if (!token) throw new Error('Please sign in again to continue.');
      const items = selectedHeads.map(h => ({ headId: h.id, headName: h.name, outstandingAmount: Number(h.dueAmount) }));
      const response = await fetch('/api/fees/outstanding-overrides', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ requestId: uuidv4(), studentId: student.id, mode, amount: requestedAmount, reason: reason.trim(), items }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || 'Could not save fee override.');
      toast({ title: 'Fee override recorded', description: `₹${money(requestedAmount)} recorded as a fee waiver with an audit trail.` });
      setOpen(false);
      onSaved?.();
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Override failed', description: error?.message || 'Please try again.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger || <Button variant="outline">Override outstanding fees</Button>}</DialogTrigger>
      <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><ShieldCheck className="h-5 w-5 text-emerald-700" /> Override outstanding fees</DialogTitle>
          <DialogDescription>Record a fee waiver for {student.name} ({student.admissionNo || student.id}). This is not a payment or receipt.</DialogDescription>
        </DialogHeader>
        <div className="rounded-xl bg-slate-50 p-3 space-y-1">
          <div className="text-xs text-slate-500">Current computed outstanding (includes transport when present)</div>
          <div className="text-2xl font-black">₹{money(outstanding)}</div>
        </div>
        <div className="space-y-2">
          <Label>Override type</Label>
          <div className="flex gap-2">
            <Button type="button" variant={mode === 'full' ? 'default' : 'outline'} onClick={() => { setMode('full'); setAmount(String(outstanding)); setSelected(eligibleHeads.map(h => h.id)); }}>Full outstanding</Button>
            <Button type="button" variant={mode === 'partial' ? 'default' : 'outline'} onClick={() => setMode('partial')}>Partial / selected heads</Button>
          </div>
        </div>
        <div className="space-y-2">
          <Label>Fee heads to include</Label>
          <div className="max-h-48 overflow-y-auto rounded-lg border p-3 space-y-3">
            {eligibleHeads.map(head => (
              <label key={head.id} className="flex items-center justify-between gap-3 text-sm">
                <span className="flex items-center gap-2"><Checkbox checked={selected.includes(head.id)} onCheckedChange={v => setSelected(old => v ? [...old, head.id] : old.filter(id => id !== head.id))} />{head.name}{head.isTransport ? <span className="text-xs text-sky-700">(Transport)</span> : null}</span>
                <span className="font-semibold">₹{money(head.dueAmount)}</span>
              </label>
            ))}
            {!eligibleHeads.length ? <p className="text-sm text-slate-500">Compute dues first. No outstanding fee heads are available.</p> : null}
          </div>
        </div>
        {mode === 'partial' ? <div className="space-y-2"><Label htmlFor="override-amount">Waiver amount (max ₹{money(selectedTotal)})</Label><div className="relative"><IndianRupee className="absolute left-3 top-3 h-4 w-4 text-slate-400" /><Input id="override-amount" type="number" min="1" max={selectedTotal} className="pl-9" value={amount} onChange={e => setAmount(e.target.value)} /></div></div> : null}
        <div className="space-y-2">
          <Label htmlFor="override-reason">Mandatory reason / sanction reference</Label>
          <Textarea id="override-reason" value={reason} onChange={e => setReason(e.target.value)} placeholder="Enter justification and sanction reference (minimum 5 characters)." />
        </div>
        <p className="text-xs text-amber-700">Original fee demands and historical receipts remain unchanged. The waiver is stored separately with requester, approver, timestamp and branch audit details.</p>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)} disabled={saving}>Cancel</Button>
          <Button onClick={submit} disabled={!canSubmit || saving}>{saving ? 'Saving…' : 'Record fee override'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
