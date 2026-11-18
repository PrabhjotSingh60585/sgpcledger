'use client';

import { format } from 'date-fns';

/**
 * Asset repair challans (gate passes) that move a fixed asset — and any store
 * item issued with it — out to a repair vendor and back again. The outward
 * challan is raised in Fixed Assets, the repair purchase order is created in
 * Bill Management, and the inward challan is issued once the repair bill is
 * approved.
 */
export type AssetRepairChallanStatus =
  | 'Outward Challan Issued'
  | 'Repair Bill Approved'
  | 'Inward Challan Issued';

export type AssetRepairChallan = {
  id: string;
  branchId?: string;
  assetId: string;
  assetTag: string;
  assetName: string;
  location?: string;
  storeItemId?: string;
  storeItemName?: string;
  quantity?: number;
  vendorId?: string;
  vendorName?: string;
  repairType: string;
  notes?: string;
  estimatedCost: number;
  outwardChallanNumber: string;
  outwardDate: string;
  gatePassNumber?: string;
  status: AssetRepairChallanStatus;
  purchaseOrderId?: string;
  billNumber?: string;
  billAmount?: number;
  billApprovedAt?: string;
  inwardChallanNumber?: string;
  inwardDate?: string;
  createdAt: string;
  updatedAt?: string;
};

export const REPAIR_CHALLAN_STORAGE_KEY = 'sgpc_asset_repair_challans';
export const REPAIR_CHALLAN_EVENT = 'sgpc:asset-repair-challans-updated';

export function getRepairChallans(): AssetRepairChallan[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(REPAIR_CHALLAN_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as AssetRepairChallan[]) : [];
  } catch (err) {
    console.error('[Repair Challans] Could not read challan register', err);
    return [];
  }
}

function persist(challans: AssetRepairChallan[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(REPAIR_CHALLAN_STORAGE_KEY, JSON.stringify(challans));
    window.dispatchEvent(new Event(REPAIR_CHALLAN_EVENT));
  } catch (err) {
    console.error('[Repair Challans] Could not save challan register', err);
  }
}

export function getRepairChallan(id: string): AssetRepairChallan | null {
  return getRepairChallans().find(challan => challan.id === id) || null;
}

function nextChallanNumber(prefix: 'OUT' | 'INW', challans: AssetRepairChallan[], date: string): string {
  const stamp = date.replace(/-/g, '');
  const field = prefix === 'OUT' ? 'outwardChallanNumber' : 'inwardChallanNumber';
  const sameDay = challans.filter(challan => String((challan as any)[field] || '').includes(stamp)).length;
  return `${prefix}/${stamp}/${String(sameDay + 1).padStart(3, '0')}`;
}

export function createOutwardRepairChallan(input: {
  assetId: string;
  assetTag: string;
  assetName: string;
  location?: string;
  storeItemId?: string;
  storeItemName?: string;
  quantity?: number;
  vendorId?: string;
  vendorName?: string;
  repairType: string;
  notes?: string;
  estimatedCost?: number;
  outwardDate?: string;
  gatePassNumber?: string;
  branchId?: string;
}): AssetRepairChallan {
  const challans = getRepairChallans();
  const outwardDate = input.outwardDate || format(new Date(), 'yyyy-MM-dd');
  const challan: AssetRepairChallan = {
    id: `rep-chal-${Date.now()}`,
    branchId: input.branchId || undefined,
    assetId: input.assetId,
    assetTag: input.assetTag,
    assetName: input.assetName,
    location: input.location,
    storeItemId: input.storeItemId || undefined,
    storeItemName: input.storeItemName || undefined,
    quantity: input.storeItemId ? Number(input.quantity) || 1 : undefined,
    vendorId: input.vendorId || undefined,
    vendorName: input.vendorName || undefined,
    repairType: input.repairType,
    notes: input.notes,
    estimatedCost: Math.round((Number(input.estimatedCost) || 0) * 100) / 100,
    outwardChallanNumber: nextChallanNumber('OUT', challans, outwardDate),
    outwardDate,
    gatePassNumber: input.gatePassNumber || undefined,
    status: 'Outward Challan Issued',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  persist([challan, ...challans]);
  return challan;
}

function updateChallan(id: string, patch: Partial<AssetRepairChallan>): AssetRepairChallan | null {
  const challans = getRepairChallans();
  const index = challans.findIndex(challan => challan.id === id);
  if (index < 0) return null;
  const updated: AssetRepairChallan = {
    ...challans[index],
    ...patch,
    updatedAt: new Date().toISOString(),
  };
  const next = [...challans];
  next[index] = updated;
  persist(next);
  return updated;
}

/** Links the repair purchase order created in Bill Management to its challan. */
export function linkRepairChallanToPurchaseOrder(
  id: string,
  purchaseOrderId: string
): AssetRepairChallan | null {
  if (!id || !purchaseOrderId) return null;
  return updateChallan(id, { purchaseOrderId });
}

/** Marks the repair bill approved and issues the inward challan in one step. */
export function approveRepairBillAndIssueInward(
  id: string,
  input: { billNumber?: string; billAmount?: number; inwardDate?: string }
): AssetRepairChallan | null {
  const challans = getRepairChallans();
  const inwardDate = input.inwardDate || format(new Date(), 'yyyy-MM-dd');
  const inwardChallanNumber = nextChallanNumber('INW', challans, inwardDate);
  return updateChallan(id, {
    status: 'Inward Challan Issued',
    billNumber: input.billNumber || undefined,
    billAmount:
      input.billAmount === undefined ? undefined : Math.round((Number(input.billAmount) || 0) * 100) / 100,
    billApprovedAt: new Date().toISOString(),
    inwardChallanNumber,
    inwardDate,
  });
}

/** Marks the bill approved without issuing the inward challan yet. */
export function markRepairBillApproved(
  id: string,
  input: { billNumber?: string; billAmount?: number }
): AssetRepairChallan | null {
  return updateChallan(id, {
    status: 'Repair Bill Approved',
    billNumber: input.billNumber || undefined,
    billAmount:
      input.billAmount === undefined ? undefined : Math.round((Number(input.billAmount) || 0) * 100) / 100,
    billApprovedAt: new Date().toISOString(),
  });
}

/** Issues the inward challan by hand (asset received back from the vendor). */
export function issueInwardChallan(
  id: string,
  input: { inwardDate?: string; inwardChallanNumber?: string }
): AssetRepairChallan | null {
  const challans = getRepairChallans();
  const inwardDate = input.inwardDate || format(new Date(), 'yyyy-MM-dd');
  const inwardChallanNumber =
    input.inwardChallanNumber?.trim() || nextChallanNumber('INW', challans, inwardDate);
  return updateChallan(id, {
    status: 'Inward Challan Issued',
    inwardChallanNumber,
    inwardDate,
  });
}
