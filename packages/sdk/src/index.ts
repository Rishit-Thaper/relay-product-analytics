export type JsonValue = null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue };

export interface AnalyticsOptions {
  endpoint: string;
  ingestKey: string;
  actorId?: string;
  projectId?: string;
  batchSize?: number;
  flushIntervalMs?: number;
  onError?: (error: Error) => void;
}

const MAX_BATCH_BYTES = 256 * 1024;
const MAX_QUEUED_EVENTS = 1000;
const MAX_ATTEMPTS = 3;
const encoder = new TextEncoder();
const envelopeBytes = encoder.encode('{"events":[]}').length;

function browserActorId(ingestKey: string, projectId?: string) {
  const id = crypto.randomUUID();
  try {
    const legacyKey = `relay.actor.${ingestKey.slice(-12)}`;
    const projectKey = projectId ? `relay.actor.project.${projectId}` : legacyKey;
    const stored = localStorage.getItem(projectKey);
    if (stored) return stored;
    const actor = localStorage.getItem(legacyKey) ?? id;
    localStorage.setItem(projectKey, actor);
    return actor;
  } catch {
    // Browsers that block storage still get an ID for this instance.
  }
  return id;
}

function validateText(value: string, limit: number, field: string) {
  const text = value.trim();
  if (!text || text.length > limit || text.includes('\0')) {
    throw new Error(`${field} must have 1–${limit} characters and contain no null characters`);
  }
  return text;
}

class DeliveryError extends Error {
  constructor(readonly status: number, readonly retryAfter: string | null) {
    super(`Analytics request failed (HTTP ${status})`);
  }
}

function retryDelay(error: unknown, attempt: number) {
  const backoff = 250 * (2 ** attempt);
  if (!(error instanceof DeliveryError)) return backoff;
  if (![408, 429].includes(error.status) && error.status < 500) return null;
  if (!error.retryAfter) return backoff;
  const seconds = Number(error.retryAfter);
  const delay = Number.isFinite(seconds)
    ? seconds * 1000
    : Date.parse(error.retryAfter) - Date.now();
  if (!Number.isFinite(delay)) return backoff;
  return delay > 60_000 ? null : Math.max(backoff, delay);
}

async function sendBatch(options: AnalyticsOptions, events: string[]) {
  const body = `{"events":[${events.join(',')}]}`;
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await fetch(options.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${options.ingestKey}` },
        body,
        signal: AbortSignal.timeout(8000),
      });
      const error = response.status === 202 ? null : new DeliveryError(response.status, response.headers.get('Retry-After'));
      await response.body?.cancel();
      if (error) throw error;
      return;
    } catch (error) {
      const delay = retryDelay(error, attempt);
      if (attempt + 1 === MAX_ATTEMPTS || delay === null) throw error;
      await new Promise(resolve => setTimeout(resolve, delay));
    }
  }
}

export function createAnalytics(options: AnalyticsOptions) {
  const configuration = { ...options };
  if (!/^ing_[A-Za-z0-9_-]{43}$/.test(configuration.ingestKey)) {
    throw new Error('A valid project ingestion key is required');
  }
  const actorId = validateText(configuration.actorId ?? browserActorId(configuration.ingestKey, configuration.projectId), 200, 'Actor ID');
  const batchSize = configuration.batchSize ?? 20;
  const flushInterval = configuration.flushIntervalMs ?? 1000;
  if (!Number.isInteger(batchSize) || batchSize < 1 || batchSize > 100) {
    throw new Error('Batch size must be an integer from 1 to 100');
  }
  if (!Number.isFinite(flushInterval) || flushInterval < 0) {
    throw new Error('Flush interval must be a finite positive delay or zero');
  }

  const queue: { serialized: string; bytes: number }[] = [];
  let timer: ReturnType<typeof setTimeout> | undefined;
  let activeFlush: Promise<void> | undefined;

  function takeBatch() {
    const batch: string[] = [];
    let bytes = envelopeBytes;
    while (queue.length && batch.length < batchSize) {
      const next = queue[0];
      const nextSize = next.bytes + (batch.length ? 1 : 0);
      if (bytes + nextSize > MAX_BATCH_BYTES) break;
      batch.push(queue.shift()!.serialized);
      bytes += nextSize;
    }
    return batch;
  }

  async function drain() {
    let firstError: unknown;
    while (queue.length) {
      try {
        await sendBatch(configuration, takeBatch());
      } catch (error) {
        firstError ??= error;
      }
    }
    if (firstError) throw firstError;
  }

  function flush(): Promise<void> {
    clearTimeout(timer);
    timer = undefined;
    activeFlush ??= drain().finally(() => { activeFlush = undefined; });
    return activeFlush;
  }

  function flushInBackground() {
    void flush().catch(error => configuration.onError?.(
      error instanceof Error ? error : new Error(String(error)),
    ));
  }

  function track(name: string, properties: Record<string, JsonValue> = {}) {
    if (queue.length >= MAX_QUEUED_EVENTS) throw new Error('Analytics queue is full');
    const eventId = crypto.randomUUID();
    const serialized = JSON.stringify({
      eventId, name: validateText(name, 100, 'Event name'), actorId,
      occurredAt: new Date().toISOString(), properties,
    });
    const bytes = encoder.encode(serialized).length;
    if (bytes + envelopeBytes > MAX_BATCH_BYTES) throw new Error('Event exceeds the ingestion size limit');

    queue.push({ serialized, bytes });
    if (queue.length >= batchSize) flushInBackground();
    else timer ??= setTimeout(flushInBackground, flushInterval);
    return eventId;
  }

  return { track, flush };
}
