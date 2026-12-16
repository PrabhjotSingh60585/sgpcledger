import {
  INVENTORY_18_REGISTERS,
  type InventoryRegisterDefinition,
} from '@/lib/inventory/inventory-register-service';
import {
  groupStockByUnit,
  type StockQuantityByUnit,
} from '@/lib/inventory/inventory-v3-engine';
import {
  TRANSPORT_13_REGISTERS,
  type TransportRegisterDefinition,
} from '@/lib/transport/transport-register-service';
import {
  isActiveTransportStudent,
  sumActualTransportFeeReceipts,
  computeTransportFinancialPosition,
} from '@/lib/transport/transport-financial-engine';
import {
  calculateExactGrantBalances,
  matchesGrantCanonicalId,
  isGrantLegacyNameCandidate,
} from '@/lib/grant-financial-engine';
import { matchesBranchKeys, resolveBranchKeys } from '@/lib/branch-alias-resolver';
import type {
  Advance,
  Bill,
  Branch,
  Expense,
  GrantAllocation,
  Party,
  PurchaseOrder,
  PurchasePermission,
  StoreItem,
} from '@/lib/types';

export type InstitutionReadinessStatus =
  | 'Verified'
  | 'Pending'
  | 'Action required'
  | 'Unknown/Incomplete'
  | 'Stale'
  | 'Failed'
  | 'Not applicable';

export interface InventoryInstitutionRow {
  branchId: string;
  branchName: string;
  readinessStatus: InstitutionReadinessStatus;
  stockByUnit: StockQuantityByUnit[];
  stockValuation: number;
  fixedAssetAcquisitionCost: number;
  accumulatedDepreciation: number;
  netBookValue: number;
  unverifiedReceiptsCount: number;
  unresolvedVarianceCount: number;
  transfersInTransitCount: number;
  overdueVerification: boolean;
  lastVerifiedSync: string | null;
}

export interface TransportInstitutionRow {
  branchId: string;
  branchName: string;
  readinessStatus: InstitutionReadinessStatus;
  activeVehicles: number;
  offRoadVehicles: number;
  activeRoutes: number;
  allocatedStudents: number;
  actualFeeReceived: number;
  netFeeDemand: number;
  collectionRatePercent: number | null;
  verifiedOperatingCost: number;
  netOperatingResult: number;
  fuelLiters: number;
  verifiedDistanceKm: number;
  costPerKm: number | null;
  missingOrExpiredDocsCount: number;
  unclosedLogbooksCount: number;
  allVehiclesClosed: boolean;
  lastVerifiedSync: string | null;
}

export interface GrantInstitutionRow {
  branchId: string;
  branchName: string;
  readinessStatus: InstitutionReadinessStatus;
  grantCount: number;
  sanctionedAmount: number;
  allocatedAmount: number;
  verifiedReceivedAmount: number;
  pendingVerificationReceipts: number;
  postedEligibleUtilization: number;
  outstandingAdvances: number;
  committedAmount: number;
  restrictedUnspentBalance: number;
  availableUncommittedBalance: number;
  utilizationPercent: number | null;
  overdueUcCount: number;
  legacyUnresolvedCount: number;
  legacyUnresolvedAmount: number;
  lastVerifiedSync: string | null;
}

export const ADMIN_ITG_REGISTER_CATALOG: {
  inventory: InventoryRegisterDefinition[];
  transport: TransportRegisterDefinition[];
} = {
  inventory: INVENTORY_18_REGISTERS,
  transport: TRANSPORT_13_REGISTERS,
};

function getBranchDisplayName(branch: Branch): string {
  return String(branch.name || (branch as Record<string, unknown>).branchName || branch.id);
}

function getRecordBranchId(record: Record<string, unknown>): string {
  return String(record?.branchId || record?.schoolId || record?.institutionId || '').trim();
}

export function assertAdminItgMutationAllowed(params: {
  selectedBranchId: string;
  authorizedBranchIds?: string[] | null;
  actorUid?: string | null;
  requesterUid?: string | null;
  amount?: number;
  isAllScopeMutation?: boolean;
}): { allowed: boolean; reason?: string; requiresSecretaryStage: boolean } {
  const amount = Number(params.amount || 0);
  const requiresSecretaryStage = amount >= 5000;

  if (params.isAllScopeMutation || params.selectedBranchId === 'ALL') {
    return {
      allowed: false,
      reason: 'ALL-institution view is aggregate and read-only for operational mutations. Select a specific institution.',
      requiresSecretaryStage,
    };
  }

  if (
    Array.isArray(params.authorizedBranchIds) &&
    params.authorizedBranchIds.length > 0 &&
    !params.authorizedBranchIds.includes(params.selectedBranchId)
  ) {
    return {
      allowed: false,
      reason: `Institution ${params.selectedBranchId} is outside your authorized scope.`,
      requiresSecretaryStage,
    };
  }

  if (params.actorUid && params.requesterUid && params.actorUid === params.requesterUid) {
    return {
      allowed: false,
      reason: 'Self-approval is prohibited by institutional governance policy.',
      requiresSecretaryStage,
    };
  }

  return { allowed: true, requiresSecretaryStage };
}

export function buildAdminInventoryGovernanceSummary(params: {
  branches: Branch[];
  storeItems?: StoreItem[];
  fixedAssets?: Array<Record<string, unknown>>;
  stockTransfers?: Array<Record<string, unknown>>;
  purchaseOrders?: PurchaseOrder[];
  physicalVerifications?: Array<Record<string, unknown>>;
  selectedBranchId?: string;
}): {
  rows: InventoryInstitutionRow[];
  reportingCount: number;
  expectedCount: number;
} {
  const {
    branches,
    storeItems = [],
    fixedAssets = [],
    stockTransfers = [],
    purchaseOrders = [],
    physicalVerifications = [],
    selectedBranchId = 'ALL',
  } = params;

  const targetBranches =
    selectedBranchId && selectedBranchId !== 'ALL'
      ? branches.filter((b) => matchesBranchKeys(b, resolveBranchKeys(selectedBranchId, { branches })))
      : branches;

  const rows: InventoryInstitutionRow[] = targetBranches.map((branch) => {
    const keys = resolveBranchKeys(branch.id, { branches });
    const branchItems = storeItems.filter((item) => {
      const rec = item as unknown as Record<string, unknown>;
      return getRecordBranchId(rec) ? matchesBranchKeys(rec, keys) : false;
    });
    const branchAssets = fixedAssets.filter((asset) => {
      return getRecordBranchId(asset) ? matchesBranchKeys(asset, keys) : false;
    });
    const branchTransfers = stockTransfers.filter((tr) => {
      const fromId = String(tr.fromBranchId || tr.branchId || '');
      const toId = String(tr.toBranchId || '');
      return matchesBranchKeys({ branchId: fromId }, keys) || matchesBranchKeys({ branchId: toId }, keys);
    });
    const branchPOs = purchaseOrders.filter((po) => {
      const rec = po as unknown as Record<string, unknown>;
      return getRecordBranchId(rec) ? matchesBranchKeys(rec, keys) : false;
    });
    const branchVerifications = physicalVerifications.filter((pv) => {
      return getRecordBranchId(pv) ? matchesBranchKeys(pv, keys) : false;
    });

    const stockByUnit = groupStockByUnit(
      branchItems.map((i) => ({
        quantity: Number(i.quantity ?? 0),
        unit: i.unit || 'Pcs',
      }))
    );

    const stockValuation = branchItems.reduce(
      (sum, i) => sum + Number(i.quantity ?? 0) * Number((i as Record<string, unknown>).unitPrice ?? (i as Record<string, unknown>).rate ?? 0),
      0
    );

    const fixedAssetAcquisitionCost = branchAssets.reduce(
      (sum, a) => sum + Number(a.acquisitionCost ?? a.purchasePrice ?? a.originalCost ?? 0),
      0
    );
    const accumulatedDepreciation = branchAssets.reduce(
      (sum, a) => sum + Number(a.accumulatedDepreciation ?? 0),
      0
    );
    const netBookValue = fixedAssetAcquisitionCost - accumulatedDepreciation;

    const unverifiedReceiptsCount = branchPOs.filter((po) => {
      const st = String(po.status || '').toLowerCase();
      return st === 'ordered' || st === 'dispatched' || st === 'grn_pending';
    }).length;

    const unresolvedVarianceCount = branchVerifications.filter(
      (pv) => Number(pv.varianceCount ?? 0) !== 0 && String(pv.status || '').toLowerCase() !== 'closed'
    ).length;

    const transfersInTransitCount = branchTransfers.filter((tr) =>
      ['in_transit', 'dispatched', 'in transit'].includes(String(tr.status || '').toLowerCase())
    ).length;

    const overdueVerification = branchVerifications.some(
      (pv) => String(pv.status || '').toLowerCase() === 'overdue'
    );

    const hasSourceData = branchItems.length > 0 || branchAssets.length > 0 || branchPOs.length > 0;
    let readinessStatus: InstitutionReadinessStatus = 'Unknown/Incomplete';
    if (hasSourceData) {
      if (unresolvedVarianceCount > 0 || overdueVerification) {
        readinessStatus = 'Action required';
      } else if (unverifiedReceiptsCount > 0 || transfersInTransitCount > 0) {
        readinessStatus = 'Pending';
      } else {
        readinessStatus = 'Verified';
      }
    }

    const latestVerification = branchVerifications
      .map((pv) => String(pv.verifiedAt || pv.updatedAt || ''))
      .filter(Boolean)
      .sort()
      .pop() || null;

    return {
      branchId: branch.id,
      branchName: getBranchDisplayName(branch),
      readinessStatus,
      stockByUnit,
      stockValuation,
      fixedAssetAcquisitionCost,
      accumulatedDepreciation,
      netBookValue,
      unverifiedReceiptsCount,
      unresolvedVarianceCount,
      transfersInTransitCount,
      overdueVerification,
      lastVerifiedSync: latestVerification,
    };
  });

  return {
    rows,
    reportingCount: rows.filter((r) => r.readinessStatus !== 'Unknown/Incomplete').length,
    expectedCount: rows.length,
  };
}

export function buildAdminTransportGovernanceSummary(params: {
  branches: Branch[];
  vehicles?: Array<Record<string, unknown>>;
  routes?: Array<Record<string, unknown>>;
  students?: Array<Record<string, unknown>>;
  receipts?: Array<Record<string, unknown>>;
  expenses?: Expense[];
  fuelEntries?: Array<Record<string, unknown>>;
  logbooks?: Array<Record<string, unknown>>;
  vehicleDocuments?: Array<Record<string, unknown>>;
  selectedBranchId?: string;
}): {
  rows: TransportInstitutionRow[];
  reportingCount: number;
  expectedCount: number;
} {
  const {
    branches,
    vehicles = [],
    routes = [],
    students = [],
    receipts = [],
    expenses = [],
    fuelEntries = [],
    logbooks = [],
    vehicleDocuments = [],
    selectedBranchId = 'ALL',
  } = params;

  const targetBranches =
    selectedBranchId && selectedBranchId !== 'ALL'
      ? branches.filter((b) => matchesBranchKeys(b, resolveBranchKeys(selectedBranchId, { branches })))
      : branches;

  const rows: TransportInstitutionRow[] = targetBranches.map((branch) => {
    const keys = resolveBranchKeys(branch.id, { branches });
    const branchVehicles = vehicles.filter((v) => matchesBranchKeys(v, keys));
    const branchRoutes = routes.filter((r) => matchesBranchKeys(r, keys));
    const branchStudents = students.filter((s) => matchesBranchKeys(s, keys));
    const branchReceipts = receipts.filter((r) => matchesBranchKeys(r, keys));
    const branchExpenses = expenses.filter((e) =>
      matchesBranchKeys(e as unknown as Record<string, unknown>, keys)
    );
    const branchFuel = fuelEntries.filter((f) => matchesBranchKeys(f, keys));
    const branchLogs = logbooks.filter((l) => matchesBranchKeys(l, keys));
    const branchDocs = vehicleDocuments.filter((d) => matchesBranchKeys(d, keys));

    const activeVehicles = branchVehicles.filter(
      (v) => !['off-road', 'off_road', 'inactive', 'condemned'].includes(String(v.status || '').toLowerCase())
    ).length;
    const offRoadVehicles = branchVehicles.length - activeVehicles;
    const activeRoutes = branchRoutes.filter(
      (r) => String(r.status || 'active').toLowerCase() !== 'inactive'
    ).length;

    const enrolledStudents = branchStudents.filter(isActiveTransportStudent);
    const actualFeeReceived = sumActualTransportFeeReceipts(branchReceipts);
    const grossFeeDemand = enrolledStudents.reduce(
      (sum, s) => sum + Number(s.transportFee ?? s.monthlyTransportFee ?? 0),
      0
    );

    const fuelExpenditure = branchFuel.reduce((sum, f) => sum + Number(f.amount ?? f.totalAmount ?? 0), 0);
    const fuelLiters = branchFuel.reduce((sum, f) => sum + Number(f.quantityLiters ?? f.liters ?? 0), 0);

    const maintenanceExpenditure = branchExpenses
      .filter((e) => String(e.category || '').toLowerCase().includes('maint') || String(e.category || '').toLowerCase().includes('repair'))
      .reduce((sum, e) => sum + Number(e.amount || 0), 0);
    const contractorCosts = branchExpenses
      .filter((e) => String(e.category || '').toLowerCase().includes('van') || String(e.category || '').toLowerCase().includes('contract'))
      .reduce((sum, e) => sum + Number(e.amount || 0), 0);
    const driverSalaryCosts = branchExpenses
      .filter((e) => String(e.category || '').toLowerCase().includes('driver') || String(e.category || '').toLowerCase().includes('salary'))
      .reduce((sum, e) => sum + Number(e.amount || 0), 0);
    const insuranceAndPermits = branchExpenses
      .filter((e) => String(e.category || '').toLowerCase().includes('insur') || String(e.category || '').toLowerCase().includes('permit'))
      .reduce((sum, e) => sum + Number(e.amount || 0), 0);

    const pos = computeTransportFinancialPosition({
      periodLabel: 'Current Scope',
      grossFeeDemand,
      concessionsAndAdjustments: 0,
      actualFeeReceived,
      fuelExpenditure,
      maintenanceExpenditure,
      contractorCosts,
      driverSalaryCosts,
      insuranceAndPermits,
    });

    const verifiedDistanceKm = branchLogs.reduce(
      (sum, l) => sum + Math.max(0, Number(l.closingOdometer ?? 0) - Number(l.openingOdometer ?? 0)),
      0
    );

    const collectionRatePercent =
      pos.netFeeDemand > 0 ? Math.round((pos.actualFeeReceived / pos.netFeeDemand) * 10000) / 100 : null;
    const costPerKm =
      verifiedDistanceKm > 0 ? Math.round((pos.recognisedOperatingCost / verifiedDistanceKm) * 100) / 100 : null;

    const missingOrExpiredDocsCount = branchDocs.filter((d) => {
      const st = String(d.status || '').toLowerCase();
      return st === 'expired' || st === 'missing' || !d.expiryDate;
    }).length;

    const unclosedLogbooksCount = branchLogs.filter(
      (l) => !['closed', 'verified', 'locked'].includes(String(l.status || '').toLowerCase())
    ).length;

    const allVehiclesClosed =
      branchVehicles.length > 0 &&
      unclosedLogbooksCount === 0 &&
      branchVehicles.every((v) => String(v.closingStatus || 'closed').toLowerCase() !== 'open');

    const hasSourceData = branchVehicles.length > 0 || branchLogs.length > 0 || branchFuel.length > 0;
    let readinessStatus: InstitutionReadinessStatus = 'Unknown/Incomplete';
    if (hasSourceData) {
      if (missingOrExpiredDocsCount > 0 || offRoadVehicles > 0) {
        readinessStatus = 'Action required';
      } else if (unclosedLogbooksCount > 0 || !allVehiclesClosed) {
        readinessStatus = 'Pending';
      } else {
        readinessStatus = 'Verified';
      }
    }

    return {
      branchId: branch.id,
      branchName: getBranchDisplayName(branch),
      readinessStatus,
      activeVehicles,
      offRoadVehicles,
      activeRoutes,
      allocatedStudents: enrolledStudents.length,
      actualFeeReceived: pos.actualFeeReceived,
      netFeeDemand: pos.netFeeDemand,
      collectionRatePercent,
      verifiedOperatingCost: pos.recognisedOperatingCost,
      netOperatingResult: pos.collectionLessOperatingCost,
      fuelLiters,
      verifiedDistanceKm,
      costPerKm,
      missingOrExpiredDocsCount,
      unclosedLogbooksCount,
      allVehiclesClosed,
      lastVerifiedSync: null,
    };
  });

  return {
    rows,
    reportingCount: rows.filter((r) => r.readinessStatus !== 'Unknown/Incomplete').length,
    expectedCount: rows.length,
  };
}

export function buildAdminGrantGovernanceSummary(params: {
  branches: Branch[];
  grants?: Party[];
  permissions?: PurchasePermission[];
  expenses?: Expense[];
  purchaseOrders?: PurchaseOrder[];
  advances?: Advance[];
  allocations?: GrantAllocation[];
  bills?: Bill[];
  selectedBranchId?: string;
}): {
  rows: GrantInstitutionRow[];
  reportingCount: number;
  expectedCount: number;
} {
  const {
    branches,
    grants = [],
    permissions = [],
    expenses = [],
    purchaseOrders = [],
    advances = [],
    allocations = [],
    bills = [],
    selectedBranchId = 'ALL',
  } = params;

  const targetBranches =
    selectedBranchId && selectedBranchId !== 'ALL'
      ? branches.filter((b) => matchesBranchKeys(b, resolveBranchKeys(selectedBranchId, { branches })))
      : branches;

  const rows: GrantInstitutionRow[] = targetBranches.map((branch) => {
    const keys = resolveBranchKeys(branch.id, { branches });
    const branchGrants = grants.filter((g) => {
      const rec = g as unknown as Record<string, unknown>;
      return g.type === 'Grant' && (getRecordBranchId(rec) ? matchesBranchKeys(rec, keys) : false);
    });

    let sanctionedAmount = 0;
    let allocatedAmount = 0;
    let verifiedReceivedAmount = 0;
    let pendingVerificationReceipts = 0;
    let postedEligibleUtilization = 0;
    let committedAmount = 0;
    let restrictedUnspentBalance = 0;
    let availableUncommittedBalance = 0;
    let overdueUcCount = 0;
    let legacyUnresolvedCount = 0;
    let legacyUnresolvedAmount = 0;

    for (const grant of branchGrants) {
      // Strictly filter linked records by canonical ID for certified Admin rollups
      const canonicalAdvances = advances.filter((a) =>
        matchesGrantCanonicalId(grant, a.grantId, a.partyId, a.budgetHeadId)
      );
      const canonicalExpenses = expenses.filter((e) =>
        matchesGrantCanonicalId(grant, e.grantId, e.partyId, e.budgetHeadId)
      );
      const canonicalPOs = purchaseOrders.filter((p) => {
        const rec = p as unknown as Record<string, unknown>;
        return matchesGrantCanonicalId(grant, p.grantId, rec.partyId as string | undefined, rec.budgetHeadId as string | undefined);
      });
      const canonicalPerms = permissions.filter((p) => {
        const rec = p as unknown as Record<string, unknown>;
        return matchesGrantCanonicalId(grant, p.grantId, rec.partyId as string | undefined, rec.budgetHeadId as string | undefined);
      });
      const canonicalBills = bills.filter((b) => {
        const rec = b as unknown as Record<string, unknown>;
        return matchesGrantCanonicalId(grant, rec.grantId as string | undefined, rec.partyId as string | undefined, b.budgetHeadId);
      });

      // Identify unresolved name-only legacy candidates for review (never included in certified figures)
      for (const exp of expenses) {
        const rec = exp as unknown as Record<string, unknown>;
        const hasCanonical = Boolean(exp.grantId || exp.partyId || exp.budgetHeadId);
        if (!hasCanonical && isGrantLegacyNameCandidate(grant, rec.budget as string | undefined, exp.description)) {
          legacyUnresolvedCount += 1;
          legacyUnresolvedAmount += Number(exp.amount || 0);
        }
      }

      const breakdown = calculateExactGrantBalances(
        grant,
        canonicalPerms,
        canonicalExpenses,
        canonicalPOs,
        canonicalAdvances,
        allocations,
        canonicalBills
      );

      sanctionedAmount += breakdown.sanctionedAmount;
      allocatedAmount += breakdown.allocatedAmount;
      verifiedReceivedAmount += breakdown.receivedAmount;
      pendingVerificationReceipts += Number(breakdown.pendingVerificationReceipts || 0);
      postedEligibleUtilization += breakdown.actualExpenditure;
      committedAmount += breakdown.committedAmount;
      restrictedUnspentBalance += breakdown.unspentCashBalance;
      availableUncommittedBalance += breakdown.availableUncommittedBalance;

      if (String((grant as Record<string, unknown>).ucStatus || '').toLowerCase() === 'overdue') {
        overdueUcCount += 1;
      }
    }

    const utilizationPercent =
      verifiedReceivedAmount > 0
        ? Math.round((postedEligibleUtilization / verifiedReceivedAmount) * 10000) / 100
        : null;

    const hasSourceData = branchGrants.length > 0;
    let readinessStatus: InstitutionReadinessStatus = 'Unknown/Incomplete';
    if (hasSourceData) {
      if (restrictedUnspentBalance < 0 || overdueUcCount > 0 || legacyUnresolvedCount > 0) {
        readinessStatus = 'Action required';
      } else if (pendingVerificationReceipts > 0) {
        readinessStatus = 'Pending';
      } else {
        readinessStatus = 'Verified';
      }
    }

    return {
      branchId: branch.id,
      branchName: getBranchDisplayName(branch),
      readinessStatus,
      grantCount: branchGrants.length,
      sanctionedAmount,
      allocatedAmount,
      verifiedReceivedAmount,
      pendingVerificationReceipts,
      postedEligibleUtilization,
      outstandingAdvances: 0,
      committedAmount,
      restrictedUnspentBalance,
      availableUncommittedBalance,
      utilizationPercent,
      overdueUcCount,
      legacyUnresolvedCount,
      legacyUnresolvedAmount,
      lastVerifiedSync: null,
    };
  });

  return {
    rows,
    reportingCount: rows.filter((r) => r.readinessStatus !== 'Unknown/Incomplete').length,
    expectedCount: rows.length,
  };
}
