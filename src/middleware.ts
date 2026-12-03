import { NextResponse, type NextRequest } from 'next/server';
import { getDesktopEntryRedirect } from '@/lib/desktop-entry';

/**
 * Web visibility policy.
 *
 * The product overview homepage is public and indexable. Signup and setup
 * remain restricted on the public web deployment.
 *
 * Local development servers are exempt: they are identified by a loopback
 * host header and keep the full experience.
 */

function isLocalHost(hostHeader: string | null): boolean {
  if (!hostHeader) return true; // No host header (defensive) → treat as local
  const hostname = hostHeader
    .toLowerCase()
    .replace(/:\d+$/, '') // strip port
    .replace(/^\[|\]$/g, ''); // strip IPv6 brackets
  return (
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname === '::1' ||
    hostname === ''
  );
}

export function middleware(request: NextRequest) {
  // Local development -> no restrictions.
  const host = request.headers.get('host');
  if (isLocalHost(host)) {
    if (/\bElectron\//i.test(request.headers.get('user-agent') || '')) {
      const destination = getDesktopEntryRedirect(request.nextUrl.pathname);
      if (destination) {
        const url = new URL(destination, request.url);
        if (host) url.host = host;
        return NextResponse.redirect(url, 307);
      }
    }
    return NextResponse.next();
  }

  const { pathname } = request.nextUrl;

  // P0-013 & P1-015: Never expose setup bootstrap or mock/QA fixtures on non-local hosts.
  if (
    pathname.startsWith('/api/setup') ||
    pathname.startsWith('/google-sign-in-mock') ||
    pathname.startsWith('/__excel_qa')
  ) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }

  // Keep account creation and first-run setup private; the product homepage is public.
  if (pathname === '/signup' || pathname === '/setup') {
    const url = request.nextUrl.clone();
    url.pathname = '/login';
    url.search = '';
    // 307 (temporary) so the redirect can be lifted without browser caching issues
    return NextResponse.redirect(url, 307);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/',
    '/login/:path*',
    '/dashboard/head-office/:path*',
    '/dashboard/student/:path*',
    '/dashboard/super-admin/:path*',
    '/signup',
    '/setup',
    '/api/setup/:path*',
    '/google-sign-in-mock/:path*',
    '/__excel_qa/:path*',
  ],
};
