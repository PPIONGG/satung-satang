import { type NextRequest, NextResponse } from 'next/server';
import { apiUrl } from '@/lib/api-url';

export function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname.replace(/^\/api/, '') || '/';
  return NextResponse.rewrite(new URL(path + request.nextUrl.search, apiUrl()));
}

export const config = {
  matcher: '/api/:path*',
};
