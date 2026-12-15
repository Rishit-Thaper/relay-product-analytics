import 'server-only';
import type { NextRequest, NextResponse } from 'next/server';
import type { SessionResponse } from '../schemas/auth';

const ACCESS_COOKIE = 'relay_session';
const REFRESH_COOKIE = 'relay_refresh';
const REFRESH_PATH = '/api/console';

function cookieOptions(request: NextRequest) {
  return {
    httpOnly: true, sameSite: 'strict' as const,
    secure: request.nextUrl.protocol === 'https:' || request.headers.get('x-forwarded-proto') === 'https',
  };
}

export function getServerSession(request: NextRequest) {
  return request.cookies.get(ACCESS_COOKIE)?.value;
}

export function getRefreshToken(request: NextRequest) {
  return request.cookies.get(REFRESH_COOKIE)?.value;
}

export function setSession(request: NextRequest, response: NextResponse, tokens: SessionResponse) {
  const options = cookieOptions(request);
  response.cookies.set(ACCESS_COOKIE, tokens.accessToken, { ...options, path: '/', maxAge: tokens.expiresIn });
  response.cookies.set(REFRESH_COOKIE, tokens.refreshToken, {
    ...options, path: REFRESH_PATH, maxAge: tokens.refreshExpiresIn,
  });
}

export function clearSession(request: NextRequest, response: NextResponse) {
  const options = { ...cookieOptions(request), maxAge: 0 };
  response.cookies.set(ACCESS_COOKIE, '', { ...options, path: '/' });
  response.cookies.set(REFRESH_COOKIE, '', { ...options, path: REFRESH_PATH });
}
