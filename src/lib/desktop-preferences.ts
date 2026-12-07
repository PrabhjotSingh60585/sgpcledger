/**
 * SGPC Ledger Desktop 3.2 – Per-User Desktop Layout, Density & Theme Preferences
 */

export type DesktopLayoutMode = 'upper' | 'lower' | 'focus';
export type DesktopShortcutBarPosition = 'lower' | 'upper' | 'hidden';
export type DesktopThemePreset = 'navy' | 'light' | 'dark' | 'slate' | 'heritage' | 'system';
export type ResolvedDesktopTheme = Exclude<DesktopThemePreset, 'system'>;
export type DesktopRowDensity = 'comfortable' | 'compact' | 'dense';

export function resolveDesktopTheme(preset: DesktopThemePreset, prefersDark: boolean): ResolvedDesktopTheme {
  return preset === 'system' ? (prefersDark ? 'dark' : 'light') : preset;
}

export interface SavedWorkspaceTab {
  path: string;
  label: string;
  pinned?: boolean;
}

/** Accept only same-app paths before using a saved workspace URL for navigation or embedding. */
export function sanitizeDesktopInternalPath(path: unknown): string | null {
  if (typeof path !== 'string' || !path.startsWith('/') || path.startsWith('//') || path.includes('\\') || /[\u0000-\u001f]/.test(path)) {
    return null;
  }
  try {
    const url = new URL(path, 'https://sgpc-ledger.local');
    if (url.origin !== 'https://sgpc-ledger.local') return null;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return null;
  }
}

export function restoreWorkspaceTabs(
  savedTabs: unknown,
  currentRoute: string,
  labelForPath: (path: string) => string = (path) => path
): SavedWorkspaceTab[] {
  const candidates = Array.isArray(savedTabs) ? savedTabs : [];
  const restored: SavedWorkspaceTab[] = [];
  const seen = new Set<string>();

  for (const candidate of candidates) {
    if (!candidate || typeof candidate !== 'object') continue;
    const path = sanitizeDesktopInternalPath((candidate as SavedWorkspaceTab).path);
    if (!path || seen.has(path)) continue;
    seen.add(path);
    const rawLabel = (candidate as SavedWorkspaceTab).label;
    restored.push({
      path,
      label: typeof rawLabel === 'string' && rawLabel.trim() ? rawLabel.slice(0, 160) : labelForPath(path),
      pinned: (candidate as SavedWorkspaceTab).pinned === true,
    });
  }

  const safeCurrentRoute = sanitizeDesktopInternalPath(currentRoute);
  if (safeCurrentRoute && !seen.has(safeCurrentRoute)) {
    restored.push({ path: safeCurrentRoute, label: labelForPath(safeCurrentRoute) });
  }

  const pinned = restored.filter((tab) => tab.pinned);
  const unpinned = restored.filter((tab) => !tab.pinned).slice(-12);
  return [...pinned, ...unpinned];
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
