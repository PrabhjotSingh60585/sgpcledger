'use client';

import * as React from 'react';
import {
  isElectronDesktopRuntime,
  loadDesktopPreferences,
  type DesktopPreferences,
} from '@/lib/desktop-preferences';
import { resolveDesktopDensityMetrics, type DesktopDensityMetrics } from '@/lib/desktop-density';

export interface DesktopRuntimeContextValue {
  isDesktop: boolean;
  prefs: DesktopPreferences;
  density: DesktopDensityMetrics;
  highContrast: boolean;
  setHighContrast: (enabled: boolean) => void;
  refreshRuntimeAttributes: () => void;
}

const DesktopRuntimeContext = React.createContext<DesktopRuntimeContextValue | null>(null);

export const DESKTOP_PREFS_UPDATED_EVENT = 'sgpc-desktop-prefs-updated';

/**
 * Provides trusted Electron runtime detection (`window.electronAPI?.isDesktop`)
 * and binds scoped desktop visual tokens onto `document.documentElement`.
 * Never inspects viewport size, user-agent, or unverified query strings.
 */
export function DesktopRuntimeProvider({ children }: { children: React.ReactNode }) {
  const [isDesktop, setIsDesktop] = React.useState<boolean>(false);
  const [prefs, setPrefs] = React.useState<DesktopPreferences>(() => loadDesktopPreferences());
  const [highContrast, setHighContrastState] = React.useState<boolean>(false);

  const syncRootAttributes = React.useCallback(
    (desktopActive: boolean, nextPrefs: DesktopPreferences, contrastActive: boolean) => {
      if (typeof document === 'undefined') return;
      const root = document.documentElement;
      if (!desktopActive) {
        delete root.dataset.sgpcDesktop;
        delete root.dataset.sgpcDensity;
        delete root.dataset.sgpcTheme;
        delete root.dataset.sgpcReducedMotion;
        delete root.dataset.sgpcContrast;
        return;
      }
      root.dataset.sgpcDesktop = '1';
      root.dataset.sgpcDensity =
        nextPrefs.rowDensity === 'dense'
          ? 'compact'
          : nextPrefs.rowDensity === 'compact'
          ? 'standard'
          : 'comfortable';
      root.dataset.sgpcTheme = nextPrefs.theme || 'navy';
      root.dataset.sgpcReducedMotion = nextPrefs.reducedMotion ? '1' : '0';
      root.dataset.sgpcContrast = contrastActive ? 'high' : 'normal';
    },
    []
  );

  const refreshRuntimeAttributes = React.useCallback(() => {
    const trustedDesktop = isElectronDesktopRuntime();
    setIsDesktop(trustedDesktop);
    const loaded = loadDesktopPreferences();
    setPrefs(loaded);
    const savedContrast =
      typeof window !== 'undefined' && window.localStorage?.getItem('sgpc_desktop_high_contrast') === '1';
    setHighContrastState(savedContrast);
    syncRootAttributes(trustedDesktop, loaded, savedContrast);
  }, [syncRootAttributes]);

  React.useEffect(() => {
    refreshRuntimeAttributes();
    const onUpdated = () => refreshRuntimeAttributes();
    window.addEventListener(DESKTOP_PREFS_UPDATED_EVENT, onUpdated);
    window.addEventListener('storage', onUpdated);
    return () => {
      window.removeEventListener(DESKTOP_PREFS_UPDATED_EVENT, onUpdated);
      window.removeEventListener('storage', onUpdated);
    };
  }, [refreshRuntimeAttributes]);

  const setHighContrast = React.useCallback(
    (enabled: boolean) => {
      setHighContrastState(enabled);
      try {
        window.localStorage?.setItem('sgpc_desktop_high_contrast', enabled ? '1' : '0');
      } catch {}
      syncRootAttributes(isDesktop, prefs, enabled);
    },
    [isDesktop, prefs, syncRootAttributes]
  );

  const density = React.useMemo(
    () => resolveDesktopDensityMetrics(prefs.rowDensity),
    [prefs.rowDensity]
  );

  const value = React.useMemo<DesktopRuntimeContextValue>(
    () => ({
      isDesktop,
      prefs,
      density,
      highContrast,
      setHighContrast,
      refreshRuntimeAttributes,
    }),
    [isDesktop, prefs, density, highContrast, setHighContrast, refreshRuntimeAttributes]
  );

  return <DesktopRuntimeContext.Provider value={value}>{children}</DesktopRuntimeContext.Provider>;
}

export function useDesktopRuntime(): DesktopRuntimeContextValue {
  const ctx = React.useContext(DesktopRuntimeContext);
  if (ctx) return ctx;
  const fallbackPrefs = loadDesktopPreferences();
  return {
    isDesktop: isElectronDesktopRuntime(),
    prefs: fallbackPrefs,
    density: resolveDesktopDensityMetrics(fallbackPrefs.rowDensity),
    highContrast: false,
    setHighContrast: () => {},
    refreshRuntimeAttributes: () => {},
  };
}
