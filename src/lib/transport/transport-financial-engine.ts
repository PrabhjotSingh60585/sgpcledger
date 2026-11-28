/**
 * SGPC Ledger – Transport 3.0: Financial Engine, Contractor Settlement & Route Viability
 *
 * Uses authoritative Fee Hub, Purchase, Salary, and Vendor records without
 * creating duplicate accounting entries.
 */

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
