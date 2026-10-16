import { NextResponse, type NextRequest } from 'next/server';

/**
 * Web visibility policy.
 *
 * The public home landing page and the account/registration pages are
 * intentionally NOT exposed on the public web deployment — visitors are sent
 * straight to the Institutional Clearance Portal (login).
 *
 * The desktop (Electron) offline standalone engine and local development
 * server are exempt: they are identified by a loopback host header
 * (127.0.0.1:34567 / localhost) and keep the full experience, including the
 * home landing page, since they never face the public internet.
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
  // Desktop standalone engine & local dev → no restrictions
  if (isLocalHost(request.headers.get('host'))) {
    return NextResponse.next();
  }

  const { pathname } = request.nextUrl;

  // Hidden on web: public home landing page, registration and account setup
  if (pathname === '/' || pathname === '/signup' || pathname === '/setup') {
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
