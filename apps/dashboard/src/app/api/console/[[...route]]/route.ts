import { NextRequest } from 'next/server';
import { eventNamesSchema, funnelResponseSchema, journeyResponseSchema, trendResponseSchema } from '@/features/analytics/schemas/analytics';
import { clearSession, setSession } from '@/features/auth/lib/serverAuth';
import { credentialsSchema, sessionResponseSchema } from '@/features/auth/schemas/auth';
import { createProjectSchema, createdProjectSchema, eventFeedSchema, projectsResponseSchema, rotatedKeySchema } from '@/features/projects/schemas/projects';
import { apiServerRequest } from '@/shared/lib/api/server';
import { json, parseBody, proxyError, proxyToNest } from '../../_lib/proxyToNest';

const projectPath = /^projects\/([a-f0-9-]{36})\/(events|rotate-key|event-names|trends|funnel|journey)$/;
const projectRoutes = {
  events: { method: 'GET', schema: eventFeedSchema, params: [] },
  'rotate-key': { method: 'POST', schema: rotatedKeySchema, params: [] },
  'event-names': { method: 'GET', schema: eventNamesSchema, params: [] },
  trends: { method: 'GET', schema: trendResponseSchema, params: ['event', 'from', 'to'] },
  funnel: { method: 'GET', schema: funnelResponseSchema, params: ['first', 'second', 'third', 'from', 'to', 'windowHours'] },
  journey: { method: 'GET', schema: journeyResponseSchema, params: ['actor'] },
} as const;

type Context = { params: Promise<{ route?: string[] }> };

async function authenticate(request: NextRequest, path: string) {
  try {
    const body = await parseBody(request, credentialsSchema);
    const { data, status } = await apiServerRequest(path, 'POST', sessionResponseSchema, undefined, body);
    const reply = json({ accountId: data.accountId }, status);
    setSession(request, reply, data.sessionToken);
    return reply;
  } catch (error) {
    return proxyError(error);
  }
}

async function handler(request: NextRequest, { params }: Context) {
  const path = (await params).route?.join('/') ?? '';
  const method = request.method;
  if (method === 'POST' && !request.headers.get('content-type')?.startsWith('application/json')) {
    return json({ message: 'Use application/json for requests' }, 415);
  }
  if (method === 'POST' && path === 'sign-out') {
    const reply = json({ signedOut: true });
    clearSession(reply);
    return reply;
  }
  if (method === 'POST' && (path === 'auth/register' || path === 'auth/sign-in')) {
    return authenticate(request, path);
  }
  if (path === 'projects') {
    if (method === 'POST') return proxyToNest(request, path, createdProjectSchema, createProjectSchema);
    return proxyToNest(request, path, projectsResponseSchema);
  }

  const match = projectPath.exec(path);
  if (!match) return json({ message: 'Route not found' }, 404);
  const operation = match[2] as keyof typeof projectRoutes;
  const spec = projectRoutes[operation];
  if (method !== spec.method) return json({ message: 'Route not found' }, 404);

  const forwarded = new URLSearchParams();
  if (operation === 'events') forwarded.set('limit', '25');
  for (const key of spec.params) {
    for (const value of request.nextUrl.searchParams.getAll(key)) forwarded.append(key, value);
  }
  return proxyToNest(request, path + (forwarded.size ? '?' + forwarded.toString() : ''), spec.schema);
}

export { handler as GET, handler as POST };
