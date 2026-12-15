const assert = require('node:assert/strict');
const { test } = require('node:test');
const { createAnalytics } = require('@relay/analytics-sdk');

const options = {
  endpoint: 'https://analytics.example.test/v1/events/batch',
  ingestKey: 'ing_' + 'a'.repeat(43),
  actorId: 'test-actor',
  flushIntervalMs: 60_000,
};

test('SDK retries a transient failure with the same batch and event IDs', async t => {
  const requests = [];
  t.mock.method(globalThis, 'fetch', async (url, request) => {
    requests.push(request.body);
    assert.equal(url, options.endpoint);
    assert.equal(request.headers.Authorization, `Bearer ${options.ingestKey}`);
    return new Response(null, { status: requests.length === 1 ? 503 : 202 });
  });
  const sdk = createAnalytics(options);
  const properties = { color: 'sage' };
  const first = sdk.track('product_viewed', properties);
  properties.color = 'black';
  const second = sdk.track('checkout_started');
  await sdk.flush();
  assert.equal(requests.length, 2);
  assert.equal(requests[0], requests[1]);
  const { events } = JSON.parse(requests[0]);
  assert.deepEqual(events.map(event => event.eventId), [first, second]);
  assert.equal(events[0].properties.color, 'sage');
});

test('SDK splits batches based on encoded byte length', async t => {
  const sizes = [];
  t.mock.method(globalThis, 'fetch', async (_url, request) => {
    sizes.push(Buffer.byteLength(request.body));
    return new Response(null, { status: 202 });
  });
  const sdk = createAnalytics(options);
  sdk.track('product_viewed', { description: 'é'.repeat(75_000) });
  sdk.track('product_viewed', { description: 'é'.repeat(75_000) });
  await sdk.flush();
  assert.equal(sizes.length, 2);
  assert.ok(sizes.every(size => size <= 256 * 1024));
});

test('SDK rejects permanently failed delivery without retrying it', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 401 }));
  const sdk = createAnalytics(options);
  sdk.track('product_viewed');
  await assert.rejects(sdk.flush(), /HTTP 401/);
  assert.equal(fetch.mock.callCount(), 1);
});

test('SDK keeps the same browser actor after a project rotates its key', async t => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const storage = new Map();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) },
  });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete globalThis.localStorage;
  });
  const seen = [];
  t.mock.method(globalThis, 'fetch', async (_url, request) => {
    seen.push(JSON.parse(request.body).events[0].actorId);
    return new Response(null, { status: 202 });
  });
  for (const [ingestKey, projectId] of [
    [options.ingestKey, undefined],
    [options.ingestKey, 'storefront'],
    ['ing_' + 'b'.repeat(43), 'storefront'],
    ['ing_' + 'c'.repeat(43), 'separate-project'],
  ]) {
    const sdk = createAnalytics({ ...options, actorId: undefined, ingestKey, projectId });
    sdk.track('product_viewed');
    await sdk.flush();
  }
  assert.deepEqual(seen.slice(0, 3), [seen[0], seen[0], seen[0]]);
  assert.notEqual(seen[3], seen[0]);
});
