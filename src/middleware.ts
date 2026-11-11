import { NextResponse, type NextRequest } from 'next/server';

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
  if (isLocalHost(request.headers.get('host'))) {
    return NextResponse.next();
  }

  const { pathname } = request.nextUrl;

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
  matcher: ['/', '/signup', '/setup'],
};
