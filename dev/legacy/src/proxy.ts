import { NextRequest, NextResponse } from 'next/server';
import { SESSION_COOKIE } from '@legacy/lib/session-cookie';

/** The local reference still validates its own password session at each server entry. */
export default function proxy(request: NextRequest) {
  const localBypass = process.env.NODE_ENV !== 'production' && process.env.SKIP_AUTH === 'true';
  const response =
    localBypass || request.cookies.has(SESSION_COOKIE)
      ? NextResponse.next()
      : NextResponse.redirect(new URL('/login', request.url));
  response.headers.set('Cache-Control', 'private, no-store');
  return response;
}

export const config = {
  matcher: ['/admin/users/:path*'],
};
