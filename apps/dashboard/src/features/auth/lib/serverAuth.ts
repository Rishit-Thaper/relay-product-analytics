import 'server-only';
import type { NextRequest, NextResponse } from 'next/server';

const SESSION_COOKIE = 'relay_session';
const SESSION_SECONDS = 24 * 60 * 60;

export function getServerSession(request: NextRequest) {
  return request.cookies.get(SESSION_COOKIE)?.value;
}

export function setSession(request: NextRequest, response: NextResponse, token: string) {
  response.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true, sameSite: 'strict', path: '/', maxAge: SESSION_SECONDS,
    secure: request.nextUrl.protocol === 'https:' || request.headers.get('x-forwarded-proto') === 'https',
  });
}

export function clearSession(response: NextResponse) {
  response.cookies.delete(SESSION_COOKIE);
}
