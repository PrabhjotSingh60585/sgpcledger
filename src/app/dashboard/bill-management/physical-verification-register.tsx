'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { useToast } from '@/hooks/use-toast';
import type { PurchaseOrder } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ClipboardCheck, AlertTriangle, CheckCircle2, KeyRound, Search } from 'lucide-react';

function VerificationRow({ po }: { po: PurchaseOrder }) {
  const { updatePurchaseOrder, currentUser, currentUserProfile } = useData();
  const { toast } = useToast();
  const [enteredKey, setEnteredKey] = React.useState('');
  const [remarks, setRemarks] = React.useState('');
  const [supplierConfirmationRef, setSupplierConfirmationRef] = React.useState('');
  const [receiptEvidenceRef, setReceiptEvidenceRef] = React.useState('');
  const [auditChecks, setAuditChecks] = React.useState({
    vendorIdentityMatched: false,
    invoiceNumberMatched: false,
    invoiceAmountMatched: false,
    poItemsMatched: false,
    originalPagesComplete: false,
    originalPaperCompared: false,
    goodsOrServiceReceiptConfirmed: false,
    supplierConfirmationReceived: false,
  });
  const [saving, setSaving] = React.useState(false);
  const verification = po.physicalVerification;
  const history = po.physicalVerificationHistory || [];
  const actorName = currentUserProfile?.displayName || currentUserProfile?.name || currentUser?.email || 'Internal Auditor';

  const record = async (status: 'Verified' | 'Discrepancy') => {
    if (!currentUser?.uid) return;
    if (!enteredKey.trim()) {
      toast({ variant: 'destructive', title: 'Security key required', description: 'Enter the 8-digit key written on the original physical bill.' });
      return;
    }
    if (status === 'Verified' && enteredKey.trim() !== po.physicalVerificationKey) {
      toast({ variant: 'destructive', title: 'Key mismatch', description: 'The entered key does not match this approved online bill. Record a discrepancy instead.' });
      return;
    }
    if (status === 'Verified') {
      const missing = Object.entries(auditChecks).filter(([, checked]) => !checked).map(([key]) => ({
        vendorIdentityMatched: 'Vendor identity',
        invoiceNumberMatched: 'Invoice number',
        invoiceAmountMatched: 'Invoice amount',
        poItemsMatched: 'PO items/quantities',
        originalPagesComplete: 'All original pages',
        originalPaperCompared: 'Original paper comparison',
        goodsOrServiceReceiptConfirmed: 'Goods/service receipt evidence',
        supplierConfirmationReceived: 'Independent supplier confirmation',
      } as Record<string, string>)[key]);
      if (missing.length || !supplierConfirmationRef.trim() || !receiptEvidenceRef.trim()) {
        toast({ variant: 'destructive', title: 'Audit evidence incomplete', description: [...missing, !supplierConfirmationRef.trim() ? 'Supplier confirmation reference' : '', !receiptEvidenceRef.trim() ? 'GRN/service completion reference' : ''].filter(Boolean).join(', ') });
        return;
      }
    }
    setSaving(true);
    try {
      const timestamp = new Date().toISOString();
      const entry = {
        id: globalThis.crypto?.randomUUID?.() || `audit-${Date.now()}`,
        status,
        actorId: currentUser.uid,
        actorName,
        enteredKey: enteredKey.trim(),
        remarks: remarks.trim(),
        timestamp,
      };
      await updatePurchaseOrder(po.id, po.branchId, {
        physicalVerification: {
          status,
          verifiedBy: currentUser.uid,
          verifiedByName: actorName,
          verifiedAt: timestamp,
          enteredKey: enteredKey.trim(),
          remarks: remarks.trim(),
          auditChecks: status === 'Verified' ? auditChecks : verification?.auditChecks,
          supplierConfirmationRef: status === 'Verified' ? supplierConfirmationRef.trim() : verification?.supplierConfirmationRef,
          receiptEvidenceRef: status === 'Verified' ? receiptEvidenceRef.trim() : verification?.receiptEvidenceRef,
        },
        physicalVerificationHistory: [...history, entry],
      });
      toast({ title: status === 'Verified' ? 'Physical bill verified' : 'Discrepancy recorded', description: status === 'Verified' ? 'The original paper matched the approved online bill.' : 'The discrepancy has been added to the permanent verification history.' });
      setEnteredKey('');
      setRemarks('');
      if (status === 'Verified') {
        setSupplierConfirmationRef('');
        setReceiptEvidenceRef('');
        setAuditChecks({ vendorIdentityMatched: false, invoiceNumberMatched: false, invoiceAmountMatched: false, poItemsMatched: false, originalPagesComplete: false, originalPaperCompared: false, goodsOrServiceReceiptConfirmed: false, supplierConfirmationReceived: false });
      }
    } catch (error: unknown) {
      toast({ variant: 'destructive', title: 'Could not save verification', description: (error instanceof Error ? error.message : String(error)) || 'Please try again.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card className="rounded-2xl border shadow-sm">
      <CardContent className="p-4 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="font-bold text-sm">{po.purpose}</p>
            <p className="text-xs text-muted-foreground">PO: {po.id.slice(0, 8).toUpperCase()} · {po.purchaseDetails?.billNumber || 'Bill number not recorded'} · ₹{Number(po.purchaseDetails?.totalBillAmount || po.purchaseDetails?.items?.reduce((sum, item) => sum + item.quantity * item.rate, 0) || 0).toLocaleString('en-IN')}</p>
          </div>
          <Badge variant={verification?.status === 'Verified' ? 'default' : verification?.status === 'Discrepancy' ? 'destructive' : 'secondary'}>
            {verification?.status || 'Pending'}
          </Badge>
        </div>
        <div className="rounded-xl bg-muted/50 p-3 flex items-center justify-between gap-3">
          <div>
            <p className="text-[10px] uppercase tracking-wider font-bold text-muted-foreground">Permanent 8-digit physical audit key</p>
            <p className="font-mono text-xl font-black tracking-[0.2em]">{po.physicalVerificationKey || 'Legacy bill – no key generated'}</p>
          </div>
          <KeyRound className="h-5 w-5 text-muted-foreground shrink-0" />
        </div>
        {verification?.verifiedAt && (
          <p className="text-xs text-muted-foreground">
            Last action: {verification.status} by {verification.verifiedByName || 'Auditor'} · {new Date(verification.verifiedAt).toLocaleString('en-IN')}
            {verification.remarks ? ` · ${verification.remarks}` : ''}
          </p>
        )}
        {po.physicalVerificationKey ? (
          <>
          <div className="rounded-xl border p-3 space-y-3">
            <div>
              <p className="text-sm font-semibold">Independent bill-integrity checklist</p>
              <p className="text-xs text-muted-foreground">A matching handwritten key alone is not proof of authenticity. Complete every check before marking the original verified.</p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm">
              {([
                ['vendorIdentityMatched', 'Vendor identity / GSTIN matches verified vendor details'],
                ['invoiceNumberMatched', 'Invoice number and date match the submitted record'],
                ['invoiceAmountMatched', 'Taxable value, GST and total amount match the approved bill'],
                ['poItemsMatched', 'Items, quantities and rates match the purchase order'],
                ['originalPagesComplete', 'Every page of the original invoice and attachments is present'],
                ['originalPaperCompared', 'Original paper visually compared with the uploaded scan'],
                ['goodsOrServiceReceiptConfirmed', 'Goods received (GRN) or service completion independently confirmed'],
                ['supplierConfirmationReceived', 'Supplier independently confirmed invoice authenticity'],
              ] as const).map(([key, label]) => (
                <label key={key} className="flex items-start gap-2 rounded-lg bg-muted/40 p-2 cursor-pointer">
                  <input type="checkbox" className="mt-1" checked={auditChecks[key]} onChange={e => setAuditChecks(prev => ({ ...prev, [key]: e.target.checked }))} />
                  <span>{label}</span>
                </label>
              ))}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div><label className="text-xs font-semibold">Supplier confirmation reference</label><Input value={supplierConfirmationRef} onChange={e => setSupplierConfirmationRef(e.target.value)} placeholder="Official email / call log / IRN verification ref" /></div>
              <div><label className="text-xs font-semibold">GRN or service completion reference</label><Input value={receiptEvidenceRef} onChange={e => setReceiptEvidenceRef(e.target.value)} placeholder="GRN number / completion report reference" /></div>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-[1fr_1fr_auto_auto] gap-2">
            <Input value={enteredKey} onChange={e => setEnteredKey(e.target.value.replace(/\\D/g, '').slice(0, 8))} inputMode="numeric" maxLength={8} placeholder="Enter key from original bill" className="font-mono tracking-widest" />
            <Input value={remarks} onChange={e => setRemarks(e.target.value)} placeholder="Audit remarks (optional)" />
            <Button disabled={saving || enteredKey.length !== 8} onClick={() => void record('Verified')} className="gap-1"><CheckCircle2 className="h-4 w-4" /> Match verified</Button>
            <Button disabled={saving || enteredKey.length !== 8} variant="destructive" onClick={() => void record('Discrepancy')} className="gap-1"><AlertTriangle className="h-4 w-4" /> Flag mismatch</Button>
          </div>
          </>
        ) : (
          <p className="text-xs text-amber-700">This is a legacy purchase order created before security keys were introduced. It remains visible for manual audit; no key can be retroactively invented.</p>
        )}
        {history.length > 0 && (
          <details className="text-xs">
            <summary className="cursor-pointer font-semibold text-muted-foreground">Verification history ({history.length})</summary>
            <div className="mt-2 space-y-2">
              {history.slice().reverse().map(item => (
                <div key={item.id} className="border-l-2 pl-3 py-1">
                  <p className="font-semibold">{item.status} · {item.actorName} · {new Date(item.timestamp).toLocaleString('en-IN')}</p>
                  <p className="text-muted-foreground">Entered key: {item.enteredKey}{item.remarks ? ` · ${item.remarks}` : ''}</p>
                </div>
              ))}
            </div>
          </details>
        )}
      </CardContent>
    </Card>
  );
}

export function PhysicalVerificationRegister({ purchaseOrders }: { purchaseOrders: PurchaseOrder[] }) {
  const { currentUserRole, currentUserProfile } = useData();
  const [query, setQuery] = React.useState('');
  const role = String(currentUserProfile?.role || '').toLowerCase();
  const designation = String(currentUserProfile?.designation || '').toLowerCase();
  const isAuditor = currentUserRole === 'admin' || role === 'admin' ||
    role === 'auditor' || designation.includes('internal auditor');
  if (!isAuditor) return null;
  const paid = (purchaseOrders || []).filter(po => po.status === 'Paid');
  const filtered = paid.filter(po => {
    const q = query.trim().toLowerCase();
    return !q || po.purpose.toLowerCase().includes(q) || po.id.toLowerCase().includes(q) || (po.purchaseDetails?.billNumber || '').toLowerCase().includes(q) || (po.physicalVerificationKey || '').includes(q);
  });
  const pending = paid.filter(po => !po.physicalVerification || po.physicalVerification.status === 'Pending').length;
  const verified = paid.filter(po => po.physicalVerification?.status === 'Verified').length;
  const discrepancies = paid.filter(po => po.physicalVerification?.status === 'Discrepancy').length;

  return (
    <section className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Awaiting physical audit</p><p className="text-2xl font-black tabular-nums">{pending}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Verified originals</p><p className="text-2xl font-black tabular-nums">{verified}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Discrepancies flagged</p><p className="text-2xl font-black tabular-nums">{discrepancies}</p></CardContent></Card>
      </div>
      <Card className="rounded-2xl">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-lg"><ClipboardCheck className="h-5 w-5" /> Post-Payment Physical Verification Register</CardTitle>
          <CardDescription>Verify the original paper after payment. This register never blocks or delays online approval or payment.</CardDescription>
          <div className="relative pt-2"><Search className="absolute left-3 top-[1.15rem] h-4 w-4 text-muted-foreground" /><Input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search purpose, PO, bill number or key..." className="pl-9" /></div>
        </CardHeader>
        <CardContent className="space-y-3">
          {filtered.length ? filtered.map(po => <VerificationRow key={po.id} po={po} />) : <p className="py-8 text-center text-sm text-muted-foreground">No paid bills found for this filter.</p>}
        </CardContent>
      </Card>
    </section>
  );
}
