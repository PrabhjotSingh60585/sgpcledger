/**
 * SGPC Ledger Desktop 5.1 — Density & Typographic Scale Tokens
 */

import type { DesktopRowDensity } from './desktop-preferences';

export type Desktop51DensityMode = 'compact' | 'standard' | 'comfortable';

export interface DesktopDensityMetrics {
  mode: Desktop51DensityMode;
  legacyDensity: DesktopRowDensity;
  label: string;
  controlHeightPx: number;
  rowHeightPx: number;
  cellPaddingY: number;
  cellPaddingX: number;
  fontSizePx: number;
  headingSizePx: number;
  panelRadiusPx: number;
}

export const DESKTOP_DENSITY_PRESETS: Record<Desktop51DensityMode, DesktopDensityMetrics> = {
  compact: {
    mode: 'compact',
    legacyDensity: 'dense',
    label: 'Compact (28px)',
    controlHeightPx: 28,
    rowHeightPx: 28,
    cellPaddingY: 4,
    cellPaddingX: 8,
    fontSizePx: 12,
    headingSizePx: 16,
    panelRadiusPx: 3,
  },
  standard: {
    mode: 'standard',
    legacyDensity: 'compact',
    label: 'Standard (34px)',
    controlHeightPx: 34,
    rowHeightPx: 34,
    cellPaddingY: 6,
    cellPaddingX: 10,
    fontSizePx: 13,
    headingSizePx: 18,
    panelRadiusPx: 4,
  },
  comfortable: {
    mode: 'comfortable',
    legacyDensity: 'comfortable',
    label: 'Comfortable (40px)',
    controlHeightPx: 40,
    rowHeightPx: 40,
    cellPaddingY: 8,
    cellPaddingX: 12,
    fontSizePx: 14,
    headingSizePx: 20,
    panelRadiusPx: 4,
  },
};

export function resolveDesktopDensityMetrics(density?: DesktopRowDensity | Desktop51DensityMode | null): DesktopDensityMetrics {
  if (density === 'dense' || density === 'compact') {
    return density === 'dense' ? DESKTOP_DENSITY_PRESETS.compact : DESKTOP_DENSITY_PRESETS.standard;
  }
  if (density === 'comfortable') {
    return DESKTOP_DENSITY_PRESETS.comfortable;
  }
  if (density === 'standard') {
    return DESKTOP_DENSITY_PRESETS.standard;
  }
  return DESKTOP_DENSITY_PRESETS.standard;
}

export function map51DensityToLegacy(mode: Desktop51DensityMode): DesktopRowDensity {
  return DESKTOP_DENSITY_PRESETS[mode].legacyDensity;
}
