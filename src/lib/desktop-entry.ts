export const DESKTOP_LAUNCHER_PATH = '/desktop-launcher';

/** Web-only portal entries and the public chooser have a single desktop destination. */
export function getDesktopEntryRedirect(path: string): string | null {
  const pathname = path.split(/[?#]/, 1)[0].replace(/\/+$/, '') || '/';
  if (pathname === '/' || pathname === '/login' ||
      /^\/(?:login|dashboard)\/(?:head-office|student|super-admin)(?:\/|$)/.test(pathname)) {
    return DESKTOP_LAUNCHER_PATH;
  }
  return null;
}
