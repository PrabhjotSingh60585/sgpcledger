/**
 * SGPC Ledger Desktop 3.2 – Per-User Desktop Layout, Density & Theme Preferences
 */

export type DesktopLayoutMode = 'upper' | 'lower' | 'focus';
export type DesktopShortcutBarPosition = 'lower' | 'upper' | 'hidden';
export type DesktopThemePreset = 'navy' | 'light' | 'dark' | 'slate' | 'heritage' | 'system';
export type DesktopRowDensity = 'comfortable' | 'compact' | 'dense';

export interface SavedWorkspaceTab {
  path: string;
  label: string;
  pinned?: boolean;
}

export interface DesktopPreferences {
  layoutMode: DesktopLayoutMode;
  shortcutBarPosition: DesktopShortcutBarPosition;
  theme: DesktopThemePreset;
  rowDensity: DesktopRowDensity;
  reducedMotion: boolean;
  zoomFactor: number;
  showWorkspaceTabs: boolean;
  showStatusBar: boolean;
  pinnedCommandCodes: string[];
  recentCommandCodes: string[];
  savedTabs: SavedWorkspaceTab[];
  customShortcuts?: Record<string, string>;
  splitScreenPath?: string | null;
  tabOpeningSoundEnabled?: boolean;
}

export const DEFAULT_DESKTOP_PREFERENCES: DesktopPreferences = {
  layoutMode: 'upper',
  shortcutBarPosition: 'lower',
  theme: 'navy',
  rowDensity: 'comfortable',
  reducedMotion: false,
  zoomFactor: 1,
  showWorkspaceTabs: true,
  showStatusBar: true,
  pinnedCommandCodes: ['DB', 'FC', 'SC', 'TS'],
  recentCommandCodes: [],
  savedTabs: [],
  customShortcuts: {},
  splitScreenPath: null,
  tabOpeningSoundEnabled: false,
};

export function isElectronDesktopRuntime(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean((window as any).electronAPI);
}

export function resolveDesktopTheme(
  preset: DesktopThemePreset,
  prefersDark: boolean
): Exclude<DesktopThemePreset, 'system'> {
  if (preset === 'system') return prefersDark ? 'dark' : 'light';
  return preset;
}

export function sanitizeDesktopInternalPath(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.startsWith('/\\')) return null;
  if (/[\u0000-\u001F\u007F]/.test(trimmed)) return null;
  try {
    const parsed = new URL(trimmed, 'https://sgpc.local');
    if (parsed.origin !== 'https://sgpc.local') return null;
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return null;
  }
}

export function restoreWorkspaceTabs(
  savedTabs: SavedWorkspaceTab[],
  currentRoute: string,
  resolveLabel: (route: string) => string
): SavedWorkspaceTab[] {
  const MAX_UNPINNED = 12;
  const seen = new Set<string>();
  const valid: SavedWorkspaceTab[] = [];

  for (const tab of savedTabs || []) {
    const safePath = sanitizeDesktopInternalPath(tab?.path);
    if (!safePath || seen.has(safePath)) continue;
    seen.add(safePath);
    valid.push({ path: safePath, label: tab.label || resolveLabel(safePath), pinned: Boolean(tab.pinned) });
  }

  const safeCurrent = sanitizeDesktopInternalPath(currentRoute);
  if (safeCurrent && !seen.has(safeCurrent)) {
    seen.add(safeCurrent);
    valid.push({ path: safeCurrent, label: resolveLabel(safeCurrent), pinned: false });
  }

  const pinned = valid.filter((t) => t.pinned);
  const unpinned = valid.filter((t) => !t.pinned).slice(-MAX_UNPINNED);
  return [...pinned, ...unpinned];
}

export function loadDesktopPreferences(userId?: string): DesktopPreferences {
  if (typeof window === 'undefined') return DEFAULT_DESKTOP_PREFERENCES;
  try {
    const key = `sgpc_desktop_prefs_v3_${userId || 'default'}`;
    const raw = window.localStorage.getItem(key);
    if (!raw) return DEFAULT_DESKTOP_PREFERENCES;
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_DESKTOP_PREFERENCES,
      ...parsed,
      pinnedCommandCodes: Array.isArray(parsed?.pinnedCommandCodes)
        ? parsed.pinnedCommandCodes
        : DEFAULT_DESKTOP_PREFERENCES.pinnedCommandCodes,
      recentCommandCodes: Array.isArray(parsed?.recentCommandCodes) ? parsed.recentCommandCodes : [],
      savedTabs: Array.isArray(parsed?.savedTabs) ? parsed.savedTabs : [],
      splitScreenPath: sanitizeDesktopInternalPath(parsed?.splitScreenPath),
      tabOpeningSoundEnabled: parsed?.tabOpeningSoundEnabled === true,
    };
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
