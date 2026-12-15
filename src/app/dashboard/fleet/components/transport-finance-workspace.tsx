'use client';

import * as React from 'react';
import { useMemo, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Calculator, IndianRupee } from 'lucide-react';
import {
  computeTransportFinancialPosition,
  calculateRouteViability,
  isActiveTransportStudent,
  sumActualTransportFeeReceipts,
} from '@/lib/transport/transport-financial-engine';

interface TransportFinanceWorkspaceProps {
  students: any[];
  fuelLogs: any[];
  maintenanceLogs: any[];
  privateVans: any[];
  feeReceipts?: any[];
}

export function TransportFinanceWorkspace({
  students,
  fuelLogs,
  maintenanceLogs,
  privateVans,
  feeReceipts = [],
}: TransportFinanceWorkspaceProps) {
  const [payingStudents, setPayingStudents] = useState(32);
  const [monthlyFare, setMonthlyFare] = useState(1000);
  const [contractCost, setContractCost] = useState(22000);
  const [otherCosts, setOtherCosts] = useState(5000);

  const financialPosition = useMemo(() => {
    const transportStudents = students.filter(isActiveTransportStudent);
    const grossFeeDemand = transportStudents.reduce(
      (s, st) => s + Number(st.transportFee || st.monthlyTransportFee || 0),
      0
    );
    const concessionsAndAdjustments = transportStudents.reduce(
      (s, st) => s + Number(st.transportConcession || st.transportDiscount || 0),
      0
    );
    // Actual transport receipts only. Demand is never treated as cash received.
    const actualFeeReceived = sumActualTransportFeeReceipts(feeReceipts);
    const fuelExpenditure = fuelLogs.reduce(
      (s, f) => s + Number(f.totalCost || f.amount || 0),
      0
    );
    const maintenanceExpenditure = maintenanceLogs.reduce(
      (s, m) => s + Number(m.cost || 0),
      0
    );
    const contractorCosts = privateVans.reduce(
      (s, v) => s + Number(v.monthlyContractAmount || v.contractAmount || 0),
      0
    );

    return computeTransportFinancialPosition({
      periodLabel: 'Current Session',
      grossFeeDemand,
      concessionsAndAdjustments,
      actualFeeReceived,
      fuelExpenditure,
      maintenanceExpenditure,
      contractorCosts,
      driverSalaryCosts: 0,
      insuranceAndPermits: 0,
    });
  }, [students, fuelLogs, maintenanceLogs, privateVans, feeReceipts]);

  const viability = useMemo(
    () =>
      calculateRouteViability({
        payingStudents,
        monthlyFarePerStudent: monthlyFare,
        primaryVehicleOrContractCost: contractCost,
        otherMonthlyOperatingCosts: otherCosts,
      }),
    [payingStudents, monthlyFare, contractCost, otherCosts]
  );

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <IndianRupee className="h-4 w-4 text-emerald-600" />
            Transport Financial Position (Authoritative ERP Linked)
          </CardTitle>
          <CardDescription>
            Derived from Fee Hub, Purchase, Salary Desk, and Vendor contracts without duplicate ledger postings
          </CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-lg border p-3 bg-slate-50">
            <div className="text-xs text-slate-500">Transport Fee Demand</div>
            <div className="text-xl font-bold">
              ₹{financialPosition.netFeeDemand.toLocaleString('en-IN')}
            </div>
          </div>
          <div className="rounded-lg border p-3 bg-slate-50">
            <div className="text-xs text-slate-500">Recognised Operating Cost</div>
            <div className="text-xl font-bold text-rose-700">
              ₹{financialPosition.recognisedOperatingCost.toLocaleString('en-IN')}
            </div>
          </div>
          <div className="rounded-lg border p-3 bg-slate-50">
            <div className="text-xs text-slate-500">Collection − Operating Cost</div>
            <div className="text-xl font-bold text-emerald-700">
              ₹{financialPosition.collectionLessOperatingCost.toLocaleString('en-IN')}
            </div>
          </div>
          <div className="rounded-lg border p-3 bg-slate-50">
            <div className="text-xs text-slate-500">Cost Coverage</div>
            <div className="text-xl font-bold">{financialPosition.collectionCoveragePercent}%</div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Calculator className="h-4 w-4 text-indigo-600" />
            Interactive Route Viability Calculator
          </CardTitle>
          <CardDescription>
            Planning estimate only — does not alter approved fees or accounting ledgers
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <Label className="text-xs">Paying Students</Label>
              <Input
                type="number"
                value={payingStudents}
                onChange={(e) => setPayingStudents(Number(e.target.value))}
                className="h-8 text-xs"
              />
            </div>
            <div>
              <Label className="text-xs">Monthly Fare / Student (₹)</Label>
              <Input
                type="number"
                value={monthlyFare}
                onChange={(e) => setMonthlyFare(Number(e.target.value))}
                className="h-8 text-xs"
              />
            </div>
            <div>
              <Label className="text-xs">Contract / Vehicle Cost (₹)</Label>
              <Input
                type="number"
                value={contractCost}
                onChange={(e) => setContractCost(Number(e.target.value))}
                className="h-8 text-xs"
              />
            </div>
            <div>
              <Label className="text-xs">Other Operating Costs (₹)</Label>
              <Input
                type="number"
                value={otherCosts}
                onChange={(e) => setOtherCosts(Number(e.target.value))}
                className="h-8 text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
            <div className="rounded border p-2.5 bg-slate-50">
              <div className="text-slate-500">Expected Demand</div>
              <div className="font-bold text-sm">
                ₹{viability.expectedMonthlyDemand.toLocaleString('en-IN')}
              </div>
            </div>
            <div className="rounded border p-2.5 bg-slate-50">
              <div className="text-slate-500">Operating Cost</div>
              <div className="font-bold text-sm">
                ₹{viability.estimatedOperatingCost.toLocaleString('en-IN')}
              </div>
            </div>
            <div className="rounded border p-2.5 bg-slate-50">
              <div className="text-slate-500">Surplus / Deficit</div>
              <div className="font-bold text-sm">
                <Badge variant={viability.estimatedSurplusOrDeficit >= 0 ? 'default' : 'destructive'}>
                  ₹{viability.estimatedSurplusOrDeficit.toLocaleString('en-IN')}
                </Badge>
              </div>
            </div>
            <div className="rounded border p-2.5 bg-slate-50">
              <div className="text-slate-500">Break-even Students</div>
              <div className="font-bold text-sm">{viability.breakEvenStudents}</div>
            </div>
            <div className="rounded border p-2.5 bg-slate-50">
              <div className="text-slate-500">Break-even Fare</div>
              <div className="font-bold text-sm">₹{viability.breakEvenMonthlyFare}</div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
