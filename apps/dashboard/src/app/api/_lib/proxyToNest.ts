import 'server-only';
import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { clearSession, getServerSession } from '@/features/auth/lib/serverAuth';
import { messages } from '@/shared/constants/messages';
import { apiServerRequest, UpstreamError } from '@/shared/lib/api/server';

export const NO_STORE_CACHE_CONTROL = 'private, no-store';

export function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { 'Cache-Control': NO_STORE_CACHE_CONTROL } });
}

export async function parseBody(request: NextRequest, schema: z.ZodType) {
  let input: unknown;
  try { input = await request.json(); }
  catch { throw new UpstreamError(400, { message: messages.invalidRequest }); }
  const result = schema.safeParse(input);
  if (!result.success) {
    const issues = result.error.issues.map(({ path, message }) => ({ path, message }));
    throw new UpstreamError(400, { message: messages.invalidRequest, issues });
  }
  return result.data;
}

export function proxyError(error: unknown) {
  return error instanceof UpstreamError ? json(error.body, error.status) : json({ message: messages.unavailable }, 502);
}

export async function proxyToNest(
  request: NextRequest, path: string, schema: z.ZodType, requestSchema?: z.ZodType,
) {
  const session = getServerSession(request);
  if (!session) return json({ message: messages.signInRequired }, 401);

  try {
    const method = request.method === 'POST' ? 'POST' : 'GET';
    const body = requestSchema ? await parseBody(request, requestSchema) : method === 'POST' ? {} : undefined;
    const result = await apiServerRequest(path, method, schema, session, body);
    return json(result.data, result.status);
  } catch (error) {
    const reply = proxyError(error);
    if (reply.status === 401) clearSession(reply);
    return reply;
  }
}
