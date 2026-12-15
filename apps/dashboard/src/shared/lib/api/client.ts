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

export async function apiRequest<T>(path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  const response = await fetch('/api/console/' + path, {
    signal,
    credentials: 'same-origin',
    ...(body === undefined ? {} : {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    }),
  });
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
