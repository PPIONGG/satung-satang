import { type NextRequest, NextResponse } from 'next/server';
import { apiUrl } from '@/lib/api-url';

/**
 * The browser calls the API at /api/* on the web's own origin, and this forwards
 * each request to the API service (ADR 0008). The session cookie therefore
 * belongs to one origin, and no CORS is needed. It runs on Node.js, so API_URL is
 * read at request time and one build serves both a laptop and Docker.
 */
export function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname.replace(/^\/api/, '') || '/';
  return NextResponse.rewrite(new URL(path + request.nextUrl.search, apiUrl()));
}

export const config = {
  matcher: '/api/:path*',
};
