import { NextResponse, type NextRequest } from 'next/server';

// Optimistic check only: a visitor without a session cookie goes straight to /login instead of
// loading a page whose API calls all return 401. The API still validates the session itself.
// shortcut: reads the API's cookie because both run on localhost (cookies ignore ports); on
// separate domains, put the API behind the web origin (a rewrite) so the cookie is shared.
export function proxy(request: NextRequest) {
  if (request.cookies.has('session')) return NextResponse.next();
  const url = new URL('/login', request.url);
  url.searchParams.set('next', request.nextUrl.pathname);
  return NextResponse.redirect(url);
}

export const config = {
  // Every page except /login, Next's assets and files with an extension (favicon, images).
  matcher: ['/((?!login|_next/|.*\\.).*)'],
};
