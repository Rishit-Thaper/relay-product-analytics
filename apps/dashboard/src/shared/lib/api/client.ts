import { messages } from '@/shared/constants/messages';

export class ConsoleError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

export function friendlyErrorMessage(error: unknown, fallback: string = messages.invalidRequest) {
  if (!(error instanceof ConsoleError)) return fallback;
  if (error.status === 400) return error.message;
  if (error.status === 401) return messages.signInRequired;
  if (error.status === 404) return messages.projectMissing;
  if (error.status >= 500) return messages.unavailable;
  return fallback;
}

function send(path: string, body?: unknown, signal?: AbortSignal) {
  return fetch('/api/console/' + path, {
    signal,
    credentials: 'same-origin',
    ...(body === undefined ? {} : {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    }),
  });
}

type RefreshResult = 'refreshed' | 'concurrent' | 'expired';
let refreshInFlight: Promise<RefreshResult> | undefined;
let accessGeneration = 0;

function refreshAccess() {
  refreshInFlight ??= send('auth/refresh', {}).then((response): RefreshResult => {
    if (response.ok) {
      accessGeneration++;
      return 'refreshed';
    }
    if (response.status === 409) return 'concurrent';
    if (response.status === 401) return 'expired';
    throw new ConsoleError(messages.unavailable, response.status);
  }).finally(() => { refreshInFlight = undefined; });
  return refreshInFlight;
}

export async function apiRequest<T>(path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  const generation = accessGeneration;
  let response = await send(path, body, signal);
  if (response.status === 401 && (path === 'projects' || path.startsWith('projects/'))) {
    signal?.throwIfAborted();
    const refresh = generation === accessGeneration ? await refreshAccess() : 'refreshed';
    if (refresh === 'refreshed') response = await send(path, body, signal);
    if (refresh === 'concurrent') {
      // A different tab may be waiting for the Set-Cookie response from rotation.
      for (const waitMs of [150, 300, 600, 1200]) {
        await new Promise(resolve => setTimeout(resolve, waitMs));
        signal?.throwIfAborted();
        response = await send(path, body, signal);
        if (response.status !== 401) break;
      }
    }
  }
  const data = await response.json();
  if (!response.ok) {
    throw new ConsoleError(
      Array.isArray(data.issues) && data.issues[0]?.message
        ? data.issues[0].message
        : typeof data.message === 'string' ? data.message : messages.invalidRequest,
      response.status,
    );
  }
  return data;
}
