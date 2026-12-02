'use client';

import * as React from 'react';
import { useMemo, useState } from 'react';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  ShieldAlert,
  Search,
  CheckCircle2,
  AlertTriangle,
  Scale,
  ExternalLink,
} from 'lucide-react';
import {
  parseProductSpecifications,
  type MarketBenchmarkResult,
} from '@/lib/procurement/market-intelligence-engine';
import {
  evaluatePurchasePriceFirewall,
  evaluateThreeWayMatch,
  scanProcurementRisks,
} from '@/lib/procurement/purchase-price-firewall';
import { useToast } from '@/hooks/use-toast';

export function MarketIntelligenceTab() {
  const { toast } = useToast();
  const { purchaseOrders = [], bills = [] } = useData();

  const [itemQuery, setItemQuery] = useState('A4 Copier Paper 75 GSM 500 Sheets Ream');
  const [proposedRate, setProposedRate] = useState(340);
  const [quantity, setQuantity] = useState(100);
  const [benchmarkRateInput, setBenchmarkRateInput] = useState<number>(265);
  const [benchmarkResult, setBenchmarkResult] = useState<MarketBenchmarkResult | null>(null);
  const [liveApiConfigured, setLiveApiConfigured] = useState<boolean | null>(null);
  const [isSearching, setIsSearching] = useState(false);

  // 3-way match inspector state
  const [poQty, setPoQty] = useState(100);
  const [grnQty, setGrnQty] = useState(95);
  const [invQty, setInvQty] = useState(100);

  const parsedSpec = useMemo(() => parseProductSpecifications(itemQuery), [itemQuery]);

  const firewallEval = useMemo(
    () =>
      evaluatePurchasePriceFirewall({
        proposedUnitRate: proposedRate,
        benchmarkUnitRate: benchmarkResult?.medianBenchmarkPrice ?? benchmarkRateInput,
        quantity,
        category: parsedSpec.category,
      }),
    [proposedRate, benchmarkResult, benchmarkRateInput, quantity, parsedSpec.category]
  );

  const threeWayMatch = useMemo(
    () =>
      evaluateThreeWayMatch({
        poQty,
        poAmount: poQty * (benchmarkRateInput || proposedRate),
        grnQty,
        grnAmount: grnQty * (benchmarkRateInput || proposedRate),
        invoiceQty: invQty,
        invoiceAmount: invQty * (benchmarkRateInput || proposedRate),
      }),
    [poQty, grnQty, invQty, benchmarkRateInput, proposedRate]
  );

  const riskAlerts = useMemo(
    () =>
      scanProcurementRisks({
        orders: (purchaseOrders || []).map((po: any) => ({
          id: po.id,
          purpose: po.purpose,
          vendorId: po.vendorId || po.partyId,
          amount: Number(po.purchaseDetails?.totalBillAmount || po.totalAmount || 0),
          date: String(po.createdAt || '').slice(0, 10),
        })),
        bills: (bills || []).map((b: any) => ({
          id: b.id,
          billNumber: b.billNumber || b.billNo,
          vendorId: b.vendorId || b.partyId,
          amount: Number(b.totalAmount || b.amount || 0),
        })),
      }),
    [purchaseOrders, bills]
  );

  const handleVerifyMarketRate = async () => {
    setIsSearching(true);
    try {
      const res = await fetch('/api/procurement/market-rate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: itemQuery }),
      });
      const data = await res.json();
      if (data?.success && data?.benchmark) {
        setBenchmarkResult(data.benchmark);
        setLiveApiConfigured(Boolean(data.liveApiConfigured));
        if (data.benchmark.medianBenchmarkPrice) {
          setBenchmarkRateInput(data.benchmark.medianBenchmarkPrice);
        }
        toast({
          title: data.liveApiConfigured ? 'Live Market Rates Fetched' : 'Specification Parsed',
          description:
            data.benchmark.status === 'Verified'
              ? `Median benchmark: ₹${data.benchmark.medianBenchmarkPrice}`
              : data.benchmark.reason || 'Configure SERPAPI_API_KEY on server for live web rates.',
        });
      }
    } catch {
      toast({ variant: 'destructive', title: 'Market Rate Check Failed' });
    } finally {
      setIsSearching(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* 1. SMIE Live Market Rate Verification & Price Firewall */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-indigo-600" />
            SGPC Market Intelligence Engine (SMIE) &amp; Purchase Price Firewall
          </CardTitle>
          <CardDescription>
            Verifies specifications (English, Punjabi, Hindi), computes median market benchmark, and blocks overpriced purchases above threshold
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-5 gap-3 items-end">
            <div className="md:col-span-2">
              <Label className="text-xs">Product Description &amp; Specs</Label>
              <Input
                value={itemQuery}
                onChange={(e) => setItemQuery(e.target.value)}
                placeholder="e.g. A4 Paper 75 GSM 500 Sheets Ream"
                className="h-9 text-xs"
              />
            </div>
            <div>
              <Label className="text-xs">Proposed Vendor Rate (₹)</Label>
              <Input
                type="number"
                value={proposedRate}
                onChange={(e) => setProposedRate(Number(e.target.value))}
                className="h-9 text-xs"
              />
            </div>
            <div>
              <Label className="text-xs">Benchmark / Market Rate (₹)</Label>
              <Input
                type="number"
                value={benchmarkRateInput}
                onChange={(e) => setBenchmarkRateInput(Number(e.target.value))}
                className="h-9 text-xs"
              />
            </div>
            <div className="flex gap-2">
              <div className="w-20">
                <Label className="text-xs">Qty</Label>
                <Input
                  type="number"
                  value={quantity}
                  onChange={(e) => setQuantity(Number(e.target.value))}
                  className="h-9 text-xs"
                />
              </div>
              <Button
                size="sm"
                className="h-9 text-xs mt-auto flex-1"
                disabled={isSearching}
                onClick={handleVerifyMarketRate}
              >
                <Search className="h-3.5 w-3.5 mr-1" />
                {isSearching ? 'Checking...' : 'Verify Rate'}
              </Button>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 text-xs">
            <Badge variant="outline">Category: {parsedSpec.category}</Badge>
            <Badge variant="outline">Unit: {parsedSpec.unit}</Badge>
            {parsedSpec.gsm && <Badge variant="outline">GSM: {parsedSpec.gsm}</Badge>}
            {parsedSpec.packCount && <Badge variant="outline">Pack: {parsedSpec.packCount}</Badge>}
            {liveApiConfigured === false && (
              <Badge variant="secondary">Server SERPAPI_API_KEY not configured — using verified benchmark input</Badge>
            )}
          </div>

          <div
            className={`rounded-lg border p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs ${
              firewallEval.blocked
                ? 'bg-red-50 border-red-200 text-red-900'
                : firewallEval.requiresJustification
                  ? 'bg-amber-50 border-amber-200 text-amber-900'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-900'
            }`}
          >
            <div className="space-y-1">
              <div className="font-bold flex items-center gap-1.5">
                {firewallEval.blocked ? (
                  <AlertTriangle className="h-4 w-4" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" />
                )}
                Risk Level: {firewallEval.riskLevel} · Variance:{' '}
                {firewallEval.variancePercent !== null ? `${firewallEval.variancePercent}%` : 'Unverified'}
              </div>
              <div>{firewallEval.actionRequired}</div>
            </div>
            <div className="text-right">
              <div className="text-[11px] opacity-80">Potential Excess Expenditure</div>
              <div className="text-lg font-bold font-mono">
                ₹{firewallEval.potentialExcessExpenditure.toLocaleString('en-IN')}
              </div>
            </div>
          </div>

          {benchmarkResult && benchmarkResult.comparableOffers.length > 0 && (
            <div className="rounded-md border overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-slate-50">
                    <TableHead>Source / Seller</TableHead>
                    <TableHead>Matched Specs</TableHead>
                    <TableHead className="text-right">Normalized Unit Price</TableHead>
                    <TableHead>Link</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {benchmarkResult.comparableOffers.map((o) => (
                    <TableRow key={o.id}>
                      <TableCell className="text-xs font-medium">{o.sellerName} ({o.sourceName})</TableCell>
                      <TableCell className="text-xs">{o.matchedSpecs}</TableCell>
                      <TableCell className="text-right font-mono text-xs">₹{o.normalizedUnitPrice.toLocaleString('en-IN')}</TableCell>
                      <TableCell className="text-xs">
                        {o.sourceUrl ? (
                          <a href={o.sourceUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-blue-600 hover:underline">
                            Source <ExternalLink className="h-3 w-3" />
                          </a>
                        ) : '—'}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* 2. Three-Way Matching & Procurement Risk Scanner */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <Scale className="h-4 w-4 text-emerald-600" />
              3-Way Matching Gate (PO vs GRN vs Invoice)
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <div className="grid grid-cols-3 gap-2">
              <div>
                <Label className="text-[11px]">PO Qty</Label>
                <Input type="number" value={poQty} onChange={(e) => setPoQty(Number(e.target.value))} className="h-8 text-xs" />
              </div>
              <div>
                <Label className="text-[11px]">GRN Received Qty</Label>
                <Input type="number" value={grnQty} onChange={(e) => setGrnQty(Number(e.target.value))} className="h-8 text-xs" />
              </div>
              <div>
                <Label className="text-[11px]">Invoice Qty</Label>
                <Input type="number" value={invQty} onChange={(e) => setInvQty(Number(e.target.value))} className="h-8 text-xs" />
              </div>
            </div>
            <div
              className={`rounded-md border p-3 ${
                threeWayMatch.paymentBlocked
                  ? 'bg-red-50 border-red-200 text-red-800'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-800'
              }`}
            >
              {threeWayMatch.paymentBlocked
                ? threeWayMatch.reason
                : '3-Way Match Verified — Eligible for payment release.'}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Procurement Risk &amp; Anomaly Scanner</CardTitle>
            <CardDescription>
              Detects split purchase orders (&gt;= ₹25,000) and duplicate invoice numbers for audit review
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {riskAlerts.length === 0 ? (
              <div className="rounded-md border bg-emerald-50 border-emerald-200 p-3 text-emerald-800">
                No split purchase orders or duplicate invoice numbers detected in active records.
              </div>
            ) : (
              riskAlerts.slice(0, 6).map((alert) => (
                <div key={alert.id} className="rounded-md border bg-amber-50 border-amber-200 p-2.5 text-amber-900">
                  <span className="font-bold">[{alert.type}]</span> {alert.message}
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
