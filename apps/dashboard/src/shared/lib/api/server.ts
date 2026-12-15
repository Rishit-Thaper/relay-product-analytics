import 'server-only';
import { z } from 'zod';
import { messages } from '@/shared/constants/messages';

export class UpstreamError extends Error {
  constructor(readonly status: number, readonly body: unknown) { super('Analytics API request failed'); }
}

export async function apiServerRequest<T>(
  path: string, method: 'GET' | 'POST', schema: z.ZodType<T>, token?: string, body?: unknown,
) {
  const api = process.env.ANALYTICS_API_URL ?? 'http://127.0.0.1:4000';
  const upstream = await fetch(`${api}/v1/${path}`, {
    method,
    cache: 'no-store',
    signal: AbortSignal.timeout(8000),
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  const data: unknown = await upstream.json();
  if (!upstream.ok) throw new UpstreamError(upstream.status, data);
  const parsed = schema.safeParse(data);
  if (!parsed.success) throw new UpstreamError(502, { message: messages.badResponse });
  return { data: parsed.data, status: upstream.status };
}
