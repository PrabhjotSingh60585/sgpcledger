'use client';

import * as React from 'react';
import Link from 'next/link';
import { useData } from '@/context/data-context';
import { useFirestore } from '@/firebase/provider';
import { collection, doc, onSnapshot, query, setDoc, updateDoc, where } from 'firebase/firestore';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { useNextgenCapabilities } from '@/hooks/use-nextgen-capabilities';
import { isCapabilityActionAvailable } from '@/lib/nextgen/capability-registry';
import { buildPurchaseRequestDraftFromQuote } from '@/lib/nextgen/integration-handoff';
import { CapabilityOffCard } from '@/components/nextgen/capability-off-card';
import {
  aggregateMarketDemand,
  compareMarketQuotes,
  quoteTotals,
  validateMarketRfq,
  type MarketQuote,
  type MarketRfq,
  type MarketRfqItem,
} from '@/lib/nextgen/procurement-market';
import { Award, ClipboardList, Loader2, Plus, ShoppingCart, Trash2, Trophy } from 'lucide-react';

type ItemRow = { id: string; description: string; quantity: string; unit: string };

function newItem(): ItemRow {
  return {
    id: `itm_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    description: '',
    quantity: '1',
    unit: 'unit',
  };
}

function datePlus(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
}

function rupee(value: number | null): string {
  return value === null ? 'Unavailable' : `₹${value.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

export function MarketClient() {
  const { currentBranchId, currentUser, currentUserProfile, parties = [] } = useData();
  const db = useFirestore();
  const { toast } = useToast();
  const { rawFlags, loading: capabilityLoading, error: capabilityError } = useNextgenCapabilities();
  const marketReadAllowed = isCapabilityActionAvailable('market', 'read', rawFlags);

  const [rfqs, setRfqs] = React.useState<MarketRfq[]>([]);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [createOpen, setCreateOpen] = React.useState(false);
  const [title, setTitle] = React.useState('');
  const [dueDate, setDueDate] = React.useState(datePlus(14));
  const [items, setItems] = React.useState<ItemRow[]>([newItem()]);
  const [invited, setInvited] = React.useState<string[]>([]);
  const [rfqErrors, setRfqErrors] = React.useState<string[]>([]);
  const [savingRfq, setSavingRfq] = React.useState(false);

  const [quoteOpen, setQuoteOpen] = React.useState(false);
  const [quoteVendor, setQuoteVendor] = React.useState('');
  const [quoteDelivery, setQuoteDelivery] = React.useState('');
  const [quoteValidUntil, setQuoteValidUntil] = React.useState('');
  const [quoteNotes, setQuoteNotes] = React.useState('');
  const [prices, setPrices] = React.useState<Record<string, string>>({});
  const [quoteErrors, setQuoteErrors] = React.useState<string[]>([]);
  const [savingQuote, setSavingQuote] = React.useState(false);

  const vendors = React.useMemo(
    () => (parties || []).filter((party) => party.type === 'Vendor' || party.tabCategory === 'vendors'),
    [parties]
  );

  React.useEffect(() => {
    if (!db || !currentBranchId) {
      setRfqs([]);
      return;
    }
    const marketQuery = query(collection(db, 'market_rfqs'), where('branchId', '==', currentBranchId));
    const unsubscribe = onSnapshot(
      marketQuery,
      (snapshot) => {
        const list = snapshot.docs.map((entry) => ({ id: entry.id, ...(entry.data() as Omit<MarketRfq, 'id'>) }));
        list.sort((left, right) => String(right.dueDate || '').localeCompare(String(left.dueDate || '')));
        setRfqs(list);
        setLoadError(null);
      },
      (error) => setLoadError(error.message)
    );
    return () => unsubscribe();
  }, [db, currentBranchId]);

  const selected = React.useMemo(() => rfqs.find((rfq) => rfq.id === selectedId) || null, [rfqs, selectedId]);
  const comparison = React.useMemo(() => (selected ? compareMarketQuotes(selected) : null), [selected]);
  const demand = React.useMemo(() => aggregateMarketDemand(rfqs), [rfqs]);
  const awardedVendor = selected?.awardedVendorName || null;

  const createRfq = async () => {
    const payload: MarketRfq = {
      title: title.trim(),
      dueDate,
      items: items.map<MarketRfqItem>((item) => ({
        id: item.id,
        description: item.description.trim(),
        quantity: Number(item.quantity),
        unit: item.unit.trim() || 'unit',
      })),
      invitedVendors: invited,
      status: 'Open',
    };
    const check = validateMarketRfq(payload);
    if (!check.valid) {
      setRfqErrors(check.errors);
      return;
    }
    if (!db || !currentBranchId) {
      setRfqErrors(['No branch is selected, so the RFQ cannot be saved.']);
      return;
    }
    setSavingRfq(true);
    try {
      const id = doc(collection(db, 'market_rfqs')).id;
      await setDoc(doc(db, 'market_rfqs', id), {
        ...payload,
        id,
        branchId: currentBranchId,
        quotes: [],
        createdAt: new Date().toISOString(),
        createdBy: currentUser?.uid || '',
        createdByName: currentUserProfile?.displayName || '',
      });
      toast({ title: 'RFQ saved', description: `${payload.items.length} item(s) invited to ${invited.length} vendor(s).` });
      setCreateOpen(false);
      setSelectedId(id);
      setTitle('');
      setDueDate(datePlus(14));
      setItems([newItem()]);
      setInvited([]);
      setRfqErrors([]);
    } catch (error) {
      setRfqErrors([error instanceof Error ? error.message : 'The RFQ could not be saved.']);
    } finally {
      setSavingRfq(false);
    }
  };

  const openQuote = () => {
    if (!selected) return;
    const names = selected.invitedVendors || [];
    setQuoteVendor(names.find((name) => !(selected.quotes || []).some((quote) => quote.vendorName === name)) || names[0] || '');
    setQuoteDelivery('');
    setQuoteValidUntil('');
    setQuoteNotes('');
    setPrices(Object.fromEntries((selected.items || []).map((item) => [item.id, ''])));
    setQuoteErrors([]);
    setQuoteOpen(true);
  };

  const saveQuote = async () => {
    if (!selected || !db) return;
    const quote: MarketQuote = {
      vendorName: quoteVendor.trim(),
      deliveryDays: quoteDelivery === '' ? null : Number(quoteDelivery),
      validUntil: quoteValidUntil || undefined,
      notes: quoteNotes.trim() || undefined,
      lines: (selected.items || []).map((item) => ({
        itemId: item.id,
        unitPrice: prices[item.id] === '' || prices[item.id] === undefined ? null : Number(prices[item.id]),
      })),
    };
    const errors: string[] = [];
    if (!quote.vendorName) errors.push('Choose the vendor who sent this quotation.');
    if (quote.deliveryDays !== null && (!Number.isFinite(quote.deliveryDays) || quote.deliveryDays < 0)) {
      errors.push('Delivery days must be a number of zero or more.');
    }
    const existingVendor = (selected.quotes || []).some((entry) => entry.vendorName === quote.vendorName);
    if (existingVendor) errors.push('This vendor already has a quotation on this RFQ.');
    if (errors.length > 0) {
      setQuoteErrors(errors);
      return;
    }

    const totals = quoteTotals(selected, quote);
    setSavingQuote(true);
    try {
      await updateDoc(doc(db, 'market_rfqs', selected.id as string), {
        quotes: [...(selected.quotes || []), quote],
        updatedAt: new Date().toISOString(),
      });
      toast({
        title: totals.complete ? 'Quotation saved' : 'Quotation saved as incomplete',
        description: totals.complete
          ? `${quote.vendorName}: ${rupee(totals.total)}`
          : `Missing price for: ${totals.missingPrices.join(', ')}. It cannot win the comparison until priced.`,
      });
      setQuoteOpen(false);
    } catch (error) {
      setQuoteErrors([error instanceof Error ? error.message : 'The quotation could not be saved.']);
    } finally {
      setSavingQuote(false);
    }
  };

  const award = async (vendorName: string) => {
    if (!selected || !db) return;
    try {
      await updateDoc(doc(db, 'market_rfqs', selected.id as string), {
        status: 'Awarded',
        awardedVendorName: vendorName,
        awardedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
      toast({
        title: 'Preferred quote selected',
        description: `${vendorName} is recorded as the preferred quotation. Prepare the purchase request draft for formal approval; no order was placed.`,
      });
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Preferred quote could not be saved',
        description: error instanceof Error ? error.message : 'Try again.',
      });
    }
  };

  const preparePurchaseRequest = async () => {
    if (!selected || !db || !currentBranchId) return;
    const preferredName = (selected as { awardedVendorName?: string }).awardedVendorName;
    if (!preferredName) return;
    const existingPrId = (selected as { linkedPurchaseOrderId?: string }).linkedPurchaseOrderId;
    if (existingPrId) {
      toast({
        title: 'Purchase request draft already linked',
        description: `Draft ${existingPrId} is already prepared for ${preferredName}. Open Purchase Centre to submit for approval.`,
      });
      return;
    }
    const quoteRow = (selected.quotes || []).find((q) => q.vendorName === preferredName);
    const quoteTotal = quoteRow ? quoteTotals(selected, quoteRow).total || 0 : 0;
    const matchedVendor = (parties || []).find((p) => String(p.name || '').trim().toLowerCase() === preferredName.trim().toLowerCase());
    const { draftId, handoffKey, payload } = buildPurchaseRequestDraftFromQuote({
      rfqId: selected.id as string,
      rfqTitle: selected.title,
      branchId: currentBranchId,
      vendorId: matchedVendor?.id || null,
      vendorName: preferredName,
      items: (selected.items || []).map((item) => ({
        description: item.description,
        quantity: item.quantity,
        unit: item.unit,
        unitRate: quoteRow?.lines?.find((line) => line.itemId === item.id)?.unitPrice ?? 0,
      })),
      quoteTotal,
      actorUid: currentUser?.uid || '',
    });
    try {
      await setDoc(doc(db, 'purchase_orders', draftId), payload, { merge: true });
      await updateDoc(doc(db, 'market_rfqs', selected.id as string), {
        linkedPurchaseOrderId: draftId,
        handoffKey,
        updatedAt: new Date().toISOString(),
      });
      toast({
        title: 'Purchase request draft prepared',
        description: `Created draft ${draftId} for ${preferredName}. Submit it through the ordinary approval chain.`,
      });
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Could not prepare purchase request',
        description: error instanceof Error ? error.message : 'Try again.',
      });
    }
  };

  if (capabilityLoading || !marketReadAllowed) {
    return (
      <CapabilityOffCard
        title="Demand and Quotation Desk"
        capabilityId="market"
        loading={capabilityLoading}
        error={capabilityError}
      />
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black uppercase tracking-tight text-slate-900 dark:text-white">
            Demand and Quotation Desk
          </h1>
          <p className="mt-1 text-xs font-medium text-muted-foreground">
            Collect demand, invite vendors and compare complete quotations. A marked quote still needs a purchase request
            and approval; this desk never places an order.
          </p>
        </div>
        <Button size="sm" onClick={() => setCreateOpen(true)}>
          <Plus className="mr-1.5 h-4 w-4" /> New RFQ
        </Button>
      </div>

      {loadError && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
          RFQs could not be loaded: {loadError}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm font-bold">
              <ClipboardList className="h-4 w-4 text-teal-700" /> Requests for quotation
            </CardTitle>
            <CardDescription className="text-[11px]">{rfqs.length} in this branch</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {rfqs.length === 0 && <p className="text-[11px] text-muted-foreground">No RFQ yet in this branch.</p>}
            {rfqs.map((rfq) => (
              <button
                key={rfq.id}
                type="button"
                onClick={() => setSelectedId(rfq.id as string)}
                className={`w-full rounded-xl border p-2 text-left transition ${
                  rfq.id === selectedId ? 'border-teal-500 bg-teal-50/60' : 'hover:bg-muted/40'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-800">{rfq.title}</span>
                  <Badge variant="outline" className="text-[9px]">{rfq.status || 'Open'}</Badge>
                </div>
                <div className="mt-0.5 text-[10px] text-slate-500">
                  Due {rfq.dueDate} · {(rfq.items || []).length} item(s) · {(rfq.quotes || []).length} quote(s)
                </div>
              </button>
            ))}
          </CardContent>
        </Card>

        <div className="space-y-4">
          {!selected ? (
            <Card>
              <CardContent className="py-10 text-center text-xs text-muted-foreground">
                Select an RFQ to record quotations and compare vendors.
              </CardContent>
            </Card>
          ) : (
            <>
              <Card>
                <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2 pb-2">
                  <div>
                    <CardTitle className="text-sm font-bold">{selected.title}</CardTitle>
                    <CardDescription className="text-[11px]">
                      Due {selected.dueDate} · Invited: {(selected.invitedVendors || []).join(', ') || 'none recorded'}
                      {awardedVendor ? ` · Preferred: ${awardedVendor}` : ''}
                    </CardDescription>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {awardedVendor && (
                      (selected as { linkedPurchaseOrderId?: string }).linkedPurchaseOrderId ? (
                        <Button asChild size="sm" variant="default">
                          <Link href="/dashboard/bill-management">
                            Open Purchase Request ({(selected as { linkedPurchaseOrderId?: string }).linkedPurchaseOrderId})
                          </Link>
                        </Button>
                      ) : (
                        <Button size="sm" variant="default" onClick={() => void preparePurchaseRequest()}>
                          Prepare Purchase Request Draft
                        </Button>
                      )
                    )}
                    <Button size="sm" variant="outline" onClick={openQuote} disabled={selected.status === 'Awarded'}>
                      <Plus className="mr-1.5 h-3.5 w-3.5" /> Add quotation
                    </Button>
                  </div>
                </CardHeader>
                <CardContent>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="text-[10px] uppercase">Vendor</TableHead>
                        <TableHead className="text-[10px] uppercase">Total</TableHead>
                        <TableHead className="text-[10px] uppercase">Delivery</TableHead>
                        <TableHead className="text-[10px] uppercase">Status</TableHead>
                        <TableHead className="text-right text-[10px] uppercase">Action</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {!comparison || comparison.rows.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={5} className="py-6 text-center text-[11px] text-muted-foreground">
                            No quotation yet.
                          </TableCell>
                        </TableRow>
                      ) : (
                        comparison.rows.map((row) => (
                          <TableRow key={row.vendorName}>
                            <TableCell className="text-xs font-bold">
                              {row.vendorName}
                              {row.complete && row.total === comparison.lowestTotal && (
                                <Trophy className="ml-1 inline h-3 w-3 text-amber-600" />
                              )}
                            </TableCell>
                            <TableCell className="text-xs">{rupee(row.total)}</TableCell>
                            <TableCell className="text-xs">{row.deliveryDays === null ? 'Not given' : `${row.deliveryDays} day(s)`}</TableCell>
                            <TableCell className="text-[10px]">
                              {row.complete ? (
                                <span className="text-emerald-700">Complete</span>
                              ) : (
                                <span className="text-amber-800">Incomplete: {row.missingPrices.join(', ')}</span>
                              )}
                            </TableCell>
                            <TableCell className="text-right">
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 text-[10px]"
                                disabled={!row.complete || selected.status === 'Awarded'}
                                onClick={() => void award(row.vendorName)}
                              >
                                <Award className="mr-1 h-3 w-3" /> Mark preferred
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                  {comparison && comparison.completeCount >= 2 && (
                    <p className="mt-2 text-[11px] text-muted-foreground">
                      Lowest complete quote {rupee(comparison.lowestTotal)}; spread against the highest{' '}
                      {rupee(comparison.highestTotal)} ({rupee(comparison.savings)}).{' '}
                      {comparison.incompleteCount > 0 && `${comparison.incompleteCount} incomplete quote(s) excluded.`}
                    </p>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-bold">RFQ items</CardTitle>
                </CardHeader>
                <CardContent className="space-y-1">
                  {(selected.items || []).map((item) => (
                    <div key={item.id} className="flex items-center justify-between rounded-lg border bg-white p-2 text-[11px]">
                      <span className="font-semibold text-slate-700">{item.description}</span>
                      <span className="text-slate-500">
                        {item.quantity} {item.unit}
                      </span>
                    </div>
                  ))}
                </CardContent>
              </Card>
            </>
          )}
        </div>
      </div>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-sm font-bold">
            <ShoppingCart className="h-4 w-4 text-teal-700" /> Open demand across RFQs
          </CardTitle>
          <CardDescription className="text-[11px]">
            Quantities from open RFQs only. An awarded or closed RFQ leaves this list.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-[10px] uppercase">Item</TableHead>
                <TableHead className="text-[10px] uppercase">Unit</TableHead>
                <TableHead className="text-[10px] uppercase">Total quantity</TableHead>
                <TableHead className="text-[10px] uppercase">RFQs</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {demand.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={4} className="py-6 text-center text-[11px] text-muted-foreground">
                    No open demand recorded.
                  </TableCell>
                </TableRow>
              ) : (
                demand.map((row) => (
                  <TableRow key={`${row.description}-${row.unit}`}>
                    <TableCell className="text-xs font-semibold">{row.description}</TableCell>
                    <TableCell className="text-xs">{row.unit}</TableCell>
                    <TableCell className="text-xs">{row.quantity.toLocaleString('en-IN')}</TableCell>
                    <TableCell className="text-xs">{row.rfqCount}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold">New request for quotation</DialogTitle>
            <DialogDescription className="text-xs">
              Describe the demand and invite vendors. Each vendor may send one quotation.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="grid gap-2 sm:grid-cols-[1fr_160px]">
              <div className="space-y-1">
                <Label className="text-xs font-bold">Title</Label>
                <Input value={title} onChange={(event) => setTitle(event.target.value)} className="h-9 text-xs" placeholder="Kitchen utensils for langar hall" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-bold">Due date</Label>
                <Input type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} className="h-9 text-xs" />
              </div>
            </div>

            <div className="space-y-2">
              <Label className="text-xs font-bold">Items</Label>
              {items.map((item, index) => (
                <div key={item.id} className="grid grid-cols-[1fr_70px_70px_28px] gap-1.5">
                  <Input
                    value={item.description}
                    onChange={(event) =>
                      setItems((current) => current.map((entry, position) => (position === index ? { ...entry, description: event.target.value } : entry)))
                    }
                    placeholder="Item description"
                    className="h-8 text-xs"
                  />
                  <Input
                    type="number"
                    min={0}
                    value={item.quantity}
                    onChange={(event) =>
                      setItems((current) => current.map((entry, position) => (position === index ? { ...entry, quantity: event.target.value } : entry)))
                    }
                    className="h-8 text-xs"
                  />
                  <Input
                    value={item.unit}
                    onChange={(event) =>
                      setItems((current) => current.map((entry, position) => (position === index ? { ...entry, unit: event.target.value } : entry)))
                    }
                    placeholder="unit"
                    className="h-8 text-xs"
                  />
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className="h-8 w-8"
                    onClick={() => setItems((current) => (current.length === 1 ? current : current.filter((_, position) => position !== index)))}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ))}
              <Button type="button" size="sm" variant="outline" className="h-7 text-[10px]" onClick={() => setItems((current) => [...current, newItem()])}>
                <Plus className="mr-1 h-3 w-3" /> Add item
              </Button>
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-bold">Invited vendors</Label>
              {vendors.length === 0 ? (
                <p className="text-[11px] text-muted-foreground">
                  No vendor is in this branch party list. Add a vendor in Parties first.
                </p>
              ) : (
                <div className="grid max-h-32 grid-cols-1 gap-1 overflow-y-auto rounded-lg border p-2 sm:grid-cols-2">
                  {vendors.map((vendor) => (
                    <label key={vendor.id} className="flex items-center gap-2 text-[11px]">
                      <input
                        type="checkbox"
                        checked={invited.includes(vendor.name)}
                        onChange={(event) =>
                          setInvited((current) =>
                            event.target.checked ? [...current, vendor.name] : current.filter((name) => name !== vendor.name)
                          )
                        }
                      />
                      {vendor.name}
                    </label>
                  ))}
                </div>
              )}
            </div>

            {rfqErrors.length > 0 && (
              <ul className="space-y-1 rounded-lg border border-rose-200 bg-rose-50 p-2 text-[11px] text-rose-800">
                {rfqErrors.map((error) => (
                  <li key={error}>{error}</li>
                ))}
              </ul>
            )}
            <DialogFooter>
              <Button type="button" size="sm" variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
              <Button type="button" size="sm" disabled={savingRfq} onClick={() => void createRfq()}>
                {savingRfq && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />} Save RFQ
              </Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={quoteOpen} onOpenChange={setQuoteOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold">Vendor quotation</DialogTitle>
            <DialogDescription className="text-xs">
              Leave a price blank when the vendor did not quote it. The quote then stays incomplete and cannot win.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="space-y-1">
                <Label className="text-xs font-bold">Vendor</Label>
                <select
                  value={quoteVendor}
                  onChange={(event) => setQuoteVendor(event.target.value)}
                  className="h-9 w-full rounded-md border bg-white px-2 text-xs"
                >
                  <option value="">Choose vendor</option>
                  {(selected?.invitedVendors || []).map((name) => (
                    <option key={name} value={name}>{name}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-bold">Delivery days</Label>
                <Input type="number" min={0} value={quoteDelivery} onChange={(event) => setQuoteDelivery(event.target.value)} className="h-9 text-xs" />
              </div>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="space-y-1">
                <Label className="text-xs font-bold">Valid until</Label>
                <Input type="date" value={quoteValidUntil} onChange={(event) => setQuoteValidUntil(event.target.value)} className="h-9 text-xs" />
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-bold">Unit prices (₹)</Label>
              {(selected?.items || []).map((item) => (
                <div key={item.id} className="grid grid-cols-[1fr_110px] items-center gap-2">
                  <span className="text-[11px] text-slate-700">
                    {item.description} <span className="text-slate-400">({item.quantity} {item.unit})</span>
                  </span>
                  <Input
                    type="number"
                    min={0}
                    value={prices[item.id] ?? ''}
                    onChange={(event) => setPrices((current) => ({ ...current, [item.id]: event.target.value }))}
                    className="h-8 text-xs"
                    placeholder="blank"
                  />
                </div>
              ))}
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-bold">Notes (optional)</Label>
              <Textarea value={quoteNotes} onChange={(event) => setQuoteNotes(event.target.value)} rows={2} className="text-xs" />
            </div>

            {quoteErrors.length > 0 && (
              <ul className="space-y-1 rounded-lg border border-rose-200 bg-rose-50 p-2 text-[11px] text-rose-800">
                {quoteErrors.map((error) => (
                  <li key={error}>{error}</li>
                ))}
              </ul>
            )}
            <DialogFooter>
              <Button type="button" size="sm" variant="outline" onClick={() => setQuoteOpen(false)}>Cancel</Button>
              <Button type="button" size="sm" disabled={savingQuote} onClick={() => void saveQuote()}>
                {savingQuote && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />} Save quotation
              </Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
