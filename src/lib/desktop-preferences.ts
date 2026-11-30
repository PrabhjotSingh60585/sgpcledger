/**
 * SGPC Ledger Desktop 3.0 – Per-User Desktop Layout & Theme Preferences
 */

export type DesktopLayoutMode = 'upper' | 'lower' | 'focus';
export type DesktopShortcutBarPosition = 'lower' | 'upper' | 'hidden';
export type DesktopThemePreset = 'navy' | 'light' | 'dark' | 'slate' | 'heritage' | 'system';
export type DesktopScaleMode = 'compact' | 'comfortable' | 'large';

export interface DesktopPreferences {
  layoutMode: DesktopLayoutMode;
  shortcutBarPosition: DesktopShortcutBarPosition;
  theme: DesktopThemePreset;
  scaleMode: DesktopScaleMode;
  showWorkspaceTabs: boolean;
  showStatusBar: boolean;
}

export const DEFAULT_DESKTOP_PREFERENCES: DesktopPreferences = {
  layoutMode: 'upper',
  shortcutBarPosition: 'lower',
  theme: 'navy',
  scaleMode: 'comfortable',
  showWorkspaceTabs: true,
  showStatusBar: true,
};

export function isElectronDesktopRuntime(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean((window as any).electronAPI);
}

export function loadDesktopPreferences(userId?: string): DesktopPreferences {
  if (typeof window === 'undefined') return DEFAULT_DESKTOP_PREFERENCES;
  try {
    const key = `sgpc_desktop_prefs_v3_${userId || 'default'}`;
    const raw = window.localStorage.getItem(key);
    if (!raw) return DEFAULT_DESKTOP_PREFERENCES;
    return { ...DEFAULT_DESKTOP_PREFERENCES, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_DESKTOP_PREFERENCES;
  }
}

export function saveDesktopPreferences(prefs: DesktopPreferences, userId?: string): void {
  if (typeof window === 'undefined') return;
  try {
    const key = `sgpc_desktop_prefs_v3_${userId || 'default'}`;
    window.localStorage.setItem(key, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}
