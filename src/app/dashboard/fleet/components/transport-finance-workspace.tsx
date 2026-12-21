'use client';

import * as React from 'react';
import { useMemo, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Calculator, IndianRupee, Route } from 'lucide-react';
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
  routes?: any[];
  vehicles?: any[];
}

export function TransportFinanceWorkspace({
  students,
  fuelLogs,
  maintenanceLogs,
  privateVans,
  feeReceipts = [],
  routes = [],
  vehicles = [],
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

  const routeBreakdowns = useMemo(() => {
    const vehicleById = new Map(vehicles.map((v) => [v.id, v]));
    const activeStudents = students.filter(isActiveTransportStudent);

    return routes
      .filter((r) => r.status !== 'Inactive' && r.status !== 'Archived')
      .map((r) => {
        const routeStudents = activeStudents.filter((s) => s.transportRouteId === r.id);
        const totalDemand = routeStudents.reduce(
          (sum, s) =>
            sum +
            Math.max(
              0,
              Number(s.transportFare || s.monthlyTransportFee || 0) -
                Number(s.transportConcession || s.transportDiscount || 0)
            ),
          0
        );
        const avgFare =
          routeStudents.length > 0
            ? Math.round(totalDemand / routeStudents.length)
            : Number(r.bothSideFare || r.fare || 1000);
        const v = r.vehicleId ? vehicleById.get(r.vehicleId) : undefined;
        const vCost = Number(v?.monthlyContractAmount || v?.contractAmount || 22000);
        const vFuel = fuelLogs
          .filter((f) => f.vehicleId === r.vehicleId)
          .reduce((s, f) => s + Number(f.totalCost || f.amount || 0), 0);
        const vMaint = maintenanceLogs
          .filter((m) => m.vehicleId === r.vehicleId)
          .reduce((s, m) => s + Number(m.cost || 0), 0);
        const other = vFuel + vMaint;
        const calc = calculateRouteViability({
          payingStudents: routeStudents.length,
          monthlyFarePerStudent: avgFare,
          primaryVehicleOrContractCost: vCost,
          otherMonthlyOperatingCosts: other,
        });

        return {
          id: r.id,
          routeName: r.routeName || r.name || r.id,
          vehicleReg: v?.registrationNumber || v?.vehicleNumber || 'Unassigned',
          studentCount: routeStudents.length,
          avgFare,
          vCost,
          other,
          ...calc,
        };
      });
  }, [routes, vehicles, students, fuelLogs, maintenanceLogs]);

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

      {routeBreakdowns.length > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Route className="h-4 w-4 text-orange-600" />
              Live Route-by-Route Viability &amp; Demand
            </CardTitle>
            <CardDescription>
              Click &quot;Load&quot; on any route to simulate adjustments in the calculator above
            </CardDescription>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-slate-50">
                  <TableHead>Route</TableHead>
                  <TableHead>Vehicle</TableHead>
                  <TableHead className="text-right">Students</TableHead>
                  <TableHead className="text-right">Expected Demand</TableHead>
                  <TableHead className="text-right">Operating Cost</TableHead>
                  <TableHead className="text-right">Surplus / Deficit</TableHead>
                  <TableHead>Simulate</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {routeBreakdowns.map((rb) => (
                  <TableRow key={rb.id}>
                    <TableCell className="text-xs font-medium">{rb.routeName}</TableCell>
                    <TableCell className="text-xs">{rb.vehicleReg}</TableCell>
                    <TableCell className="text-right font-mono text-xs">{rb.studentCount}</TableCell>
                    <TableCell className="text-right font-mono text-xs">
                      ₹{rb.expectedMonthlyDemand.toLocaleString('en-IN')}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs">
                      ₹{rb.estimatedOperatingCost.toLocaleString('en-IN')}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs">
                      <Badge variant={rb.estimatedSurplusOrDeficit >= 0 ? 'default' : 'destructive'} className="text-[10px]">
                        ₹{rb.estimatedSurplusOrDeficit.toLocaleString('en-IN')}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-xs"
                        onClick={() => {
                          setPayingStudents(rb.studentCount);
                          setMonthlyFare(rb.avgFare);
                          setContractCost(rb.vCost);
                          setOtherCosts(rb.other);
                        }}
                      >
                        Load
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
