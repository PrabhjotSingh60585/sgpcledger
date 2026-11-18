'use client';

import type { FixedAsset } from './types';

/**
 * Bulk purge rules for the fixed-asset register.
 *
 * An asset can be locked so it is protected from deletion; "Delete All" only
 * removes unlocked assets, optionally restricted to a purchase-date range, so a
 * rollback cannot wipe records that were deliberately sealed.
 */

export type PurgeRange = { from?: string; to?: string };

export type PurgeSelection = {
  purgeable: FixedAsset[];
  locked: FixedAsset[];
  outOfRange: FixedAsset[];
};

export function isAssetLocked(asset: Pick<FixedAsset, 'isLocked'> | null | undefined): boolean {
  return Boolean(asset && asset.isLocked === true);
}

function purchaseDate(asset: FixedAsset): string {
  return String(asset.purchaseDate || '').slice(0, 10);
}

export function selectPurgeableAssets(assets: FixedAsset[], range: PurgeRange = {}): PurgeSelection {
  const from = String(range.from || '').slice(0, 10);
  const to = String(range.to || '').slice(0, 10);

  const selection: PurgeSelection = { purgeable: [], locked: [], outOfRange: [] };
  (assets || []).forEach(asset => {
    const date = purchaseDate(asset);
    const inRange = (!from || (date && date >= from)) && (!to || (date && date <= to));
    if (!inRange) {
      selection.outOfRange.push(asset);
      return;
    }
    if (isAssetLocked(asset)) {
      selection.locked.push(asset);
      return;
    }
    selection.purgeable.push(asset);
  });
  return selection;
}
