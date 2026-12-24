/**
 * SGPC Ledger – Transport 3.0: Financial Engine, Contractor Settlement & Route Viability
 *
 * Uses authoritative Fee Hub, Purchase, Salary, and Vendor records without
 * creating duplicate accounting entries.
 */

/** A student is on transport unless explicitly removed; legacy fare fields alone are not enough. */
export function isActiveTransportStudent(student: any): boolean {
  if (!student) return false;
  if (student.transportEnrolled === false) return false;
  return Boolean(
    student.transportEnrolled ||
    Number(student.transportFee || 0) > 0 ||
    Number(student.monthlyTransportFee || 0) > 0 ||
    student.transportRouteId
  );
}

/**
 * Sums actual realized transport fee receipts. Gross demand is never included.
 * Void/cancelled/refunded receipts are excluded.
 */
export function sumActualTransportFeeReceipts(receipts: any[] | null | undefined): number {
  if (!Array.isArray(receipts)) return 0;
  return receipts.reduce((sum, receipt: any) => {
    const status = String(receipt?.status || '').trim().toLowerCase();
    if (['cancelled', 'canceled', 'void', 'reversed', 'refunded'].includes(status)) return sum;
    const allocations = Array.isArray(receipt?.feeAllocations)
      ? receipt.feeAllocations
      : Array.isArray(receipt?.allocations)
        ? receipt.allocations
        : [];
    const allocatedTransport = allocations
      .filter((entry: any) => String(entry?.feeHead || entry?.head || entry?.name || '').toLowerCase().includes('transport'))
      .reduce((s: number, entry: any) => s + Number(entry?.amount || entry?.allocatedAmount || 0), 0);
    if (allocatedTransport > 0) return sum + allocatedTransport;
    const head = String(receipt?.feeHead || receipt?.head || receipt?.category || receipt?.purpose || '').toLowerCase();
    if (head.includes('transport')) return sum + Number(receipt?.amount || 0);
    if (receipt?.transportFee !== undefined) return sum + Number(receipt.transportFee || 0);
    return sum;
  }, 0);
}

export interface TransportFinancialPosition {
  periodLabel: string;
  grossFeeDemand: number;
  concessionsAndAdjustments: number;
  netFeeDemand: number;
  actualFeeReceived: number;
  outstandingFees: number;
  fuelExpenditure: number;
  maintenanceExpenditure: number;
  contractorCosts: number;
  driverSalaryCosts: number;
  insuranceAndPermits: number;
  recognisedOperatingCost: number;
  collectionLessOperatingCost: number;
  collectionCoveragePercent: number;
}

export function computeTransportFinancialPosition(input: {
  periodLabel: string;
  grossFeeDemand: number;
  concessionsAndAdjustments: number;
  actualFeeReceived: number;
  fuelExpenditure: number;
  maintenanceExpenditure: number;
  contractorCosts: number;
  driverSalaryCosts: number;
  insuranceAndPermits: number;
}): TransportFinancialPosition {
  const netFeeDemand = Math.max(0, input.grossFeeDemand - input.concessionsAndAdjustments);
  const outstandingFees = Math.max(0, netFeeDemand - input.actualFeeReceived);
  const recognisedOperatingCost =
    input.fuelExpenditure +
    input.maintenanceExpenditure +
    input.contractorCosts +
    input.driverSalaryCosts +
    input.insuranceAndPermits;
  const collectionLessOperatingCost = input.actualFeeReceived - recognisedOperatingCost;
  const collectionCoveragePercent =
    recognisedOperatingCost > 0
      ? Math.round((input.actualFeeReceived / recognisedOperatingCost) * 100)
      : 0;

  return {
    periodLabel: input.periodLabel,
    grossFeeDemand: input.grossFeeDemand,
    concessionsAndAdjustments: input.concessionsAndAdjustments,
    netFeeDemand,
    actualFeeReceived: input.actualFeeReceived,
    outstandingFees,
    fuelExpenditure: input.fuelExpenditure,
    maintenanceExpenditure: input.maintenanceExpenditure,
    contractorCosts: input.contractorCosts,
    driverSalaryCosts: input.driverSalaryCosts,
    insuranceAndPermits: input.insuranceAndPermits,
    recognisedOperatingCost,
    collectionLessOperatingCost,
    collectionCoveragePercent,
  };
}

export interface ContractorSettlementSummary {
  approvedMonthlyContract: number;
  authorisedAdditionalServices: number;
  contractualDeductions: number;
  netPayable: number;
  verifiedBankPayment: number;
  outstandingPayable: number;
}

export function calculateContractorSettlement(params: {
  approvedMonthlyContract: number;
  authorisedAdditionalServices: number;
  contractualDeductions: number;
  verifiedBankPayment: number;
}): ContractorSettlementSummary {
  const netPayable = Math.max(
    0,
    params.approvedMonthlyContract +
      params.authorisedAdditionalServices -
      params.contractualDeductions
  );
  const outstandingPayable = Math.max(0, netPayable - params.verifiedBankPayment);
  return {
    approvedMonthlyContract: params.approvedMonthlyContract,
    authorisedAdditionalServices: params.authorisedAdditionalServices,
    contractualDeductions: params.contractualDeductions,
    netPayable,
    verifiedBankPayment: params.verifiedBankPayment,
    outstandingPayable,
  };
}

export interface RouteViabilityEstimate {
  expectedMonthlyDemand: number;
  expectedCollectedRevenue: number;
  estimatedOperatingCost: number;
  estimatedSurplusOrDeficit: number;
  breakEvenStudents: number;
  breakEvenMonthlyFare: number;
  operatingCostPerStudent: number;
}

export function calculateRouteViability(params: {
  payingStudents: number;
  monthlyFarePerStudent: number;
  collectionRatePercent?: number;
  primaryVehicleOrContractCost: number;
  otherMonthlyOperatingCosts: number;
}): RouteViabilityEstimate {
  const rate = (params.collectionRatePercent ?? 100) / 100;
  const expectedMonthlyDemand = params.payingStudents * params.monthlyFarePerStudent;
  const expectedCollectedRevenue = Math.round(expectedMonthlyDemand * rate);
  const estimatedOperatingCost =
    params.primaryVehicleOrContractCost + params.otherMonthlyOperatingCosts;
  const estimatedSurplusOrDeficit = expectedCollectedRevenue - estimatedOperatingCost;
  const breakEvenStudents =
    params.monthlyFarePerStudent > 0
      ? Math.ceil(estimatedOperatingCost / params.monthlyFarePerStudent)
      : 0;
  const breakEvenMonthlyFare =
    params.payingStudents > 0
      ? Math.ceil(estimatedOperatingCost / params.payingStudents)
      : 0;
  const operatingCostPerStudent =
    params.payingStudents > 0
      ? Math.round(estimatedOperatingCost / params.payingStudents)
      : 0;

  return {
    expectedMonthlyDemand,
    expectedCollectedRevenue,
    estimatedOperatingCost,
    estimatedSurplusOrDeficit,
    breakEvenStudents,
    breakEvenMonthlyFare,
    operatingCostPerStudent,
  };
}
