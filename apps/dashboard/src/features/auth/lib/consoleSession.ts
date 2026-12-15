import 'server-only';
import type { NextRequest } from 'next/server';
import { json, parseBody, proxyError } from '@/app/api/_lib/proxyToNest';
import { messages } from '@/shared/constants/messages';
import { apiServerRequest, UpstreamError } from '@/shared/lib/api/server';
import { credentialsSchema, sessionResponseSchema, signOutResponseSchema } from '../schemas/auth';
import { clearSession, getRefreshToken, getServerSession, setSession } from './serverAuth';

export async function authenticate(request: NextRequest, path: string) {
  try {
    const body = await parseBody(request, credentialsSchema);
    const { data, status } = await apiServerRequest(path, 'POST', sessionResponseSchema, undefined, body);
    const reply = json({ accountId: data.accountId }, status);
    setSession(request, reply, data);
    return reply;
  } catch (error) {
    return proxyError(error);
  }
}

export async function refreshSession(request: NextRequest) {
  const token = getRefreshToken(request);
  if (!token) return json({ message: messages.signInRequired }, 401);

  try {
    const { data } = await apiServerRequest('auth/refresh', 'POST', sessionResponseSchema, token);
    const reply = json({ accountId: data.accountId });
    setSession(request, reply, data);
    return reply;
  } catch (error) {
    const reply = proxyError(error);
    if (error instanceof UpstreamError && error.status === 401) clearSession(request, reply);
    return reply;
  }
}

export async function signOut(request: NextRequest) {
  const access = getServerSession(request);
  const token = getRefreshToken(request) ?? (access?.startsWith('ses_') ? access : undefined);
  try {
    if (token) await apiServerRequest('auth/sign-out', 'POST', signOutResponseSchema, token);
    const reply = json({ signedOut: true });
    clearSession(request, reply);
    return reply;
  } catch (error) {
    return proxyError(error);
  }
}
