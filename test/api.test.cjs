const assert = require('node:assert/strict');
const { createHash, randomBytes, randomUUID } = require('node:crypto');
const { test } = require('node:test');
const { Client } = require('pg');
const { JwtService } = require('@nestjs/jwt');
const { setTimeout: delay } = require('node:timers/promises');
const migrate = require('../db/migrate.cjs');
const { createApp } = require('../dist/main.js');
const { Database } = require('../dist/database/database.module.js');
const { startIngestionWorker } = require('../dist/worker.js');
const { leaseBatches } = require('../dist/modules/features/events/repository/ingestion.repository.js');
const { replayFailedBatch } = require('../scripts/replay-batch.cjs');

test('Analytics API against real PostgreSQL and Redis', async t => {
  assert.ok(process.env.TEST_DATABASE_URL, 'Set TEST_DATABASE_URL to a PostgreSQL database');
  const redis = process.env.TEST_REDIS_URL;
  assert.ok(redis, 'Set TEST_REDIS_URL to a Redis instance');
  const url = new URL(process.env.TEST_DATABASE_URL);
  const admin = new Client({ connectionString: url.href });
  await admin.connect();
  t.after(() => admin.end());

  const schema = `test_${randomUUID().replaceAll('-', '')}`;
  await admin.query(`CREATE SCHEMA ${schema}`);
  url.searchParams.set('options', `-c search_path=${schema} -c timezone=America/Los_Angeles`);
  process.env.DATABASE_URL = url.href;
  process.env.JWT_ACCESS_SECRET = 'relay-local-integration-test-signing-secret';
  await migrate(url.href);
  await migrate(url.href);

  const app = await createApp(false);
  const db = app.get(Database);
  let runtime = startIngestionWorker(db, redis, schema);
  t.after(async () => {
    await runtime?.close();
    await app.close();
    const cleanup = new Client({ connectionString: process.env.TEST_DATABASE_URL });
    await cleanup.connect();
    try { await cleanup.query(`DROP SCHEMA ${schema} CASCADE`); }
    finally { await cleanup.end(); }
  });
  await app.listen(0, '127.0.0.1');
  const base = await app.getUrl();

  async function request(path, { token, body, status } = {}) {
    const response = await fetch(base + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: {
        ...(token && { Authorization: `Bearer ${token}` }),
        ...(body !== undefined && { 'Content-Type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = await response.json();
    const expected = Array.isArray(status) ? status : [status ?? 200];
    assert.ok(expected.includes(response.status), `HTTP ${response.status} did not match ${expected}`);
    return { data, headers: response.headers, status: response.status };
  }

  async function register(email) {
    const credentials = { email, password: 'example password for local tests' };
    await request('/v1/auth/register', { body: credentials, status: 201 });
    const { data } = await request('/v1/auth/sign-in', { body: credentials });
    return data.accessToken;
  }

  async function project(token, name) {
    const { data } = await request('/v1/projects', { token, body: { name }, status: 201 });
    return data;
  }

  function submit(token, events, status = 202) {
    return request('/v1/events/batch', { token, body: { events }, status });
  }

  function recent(token, id, status = 200) {
    return request(`/v1/projects/${id}/events`, { token, status });
  }

  async function waitFor(read, check) {
    const deadline = Date.now() + 15_000;
    for (;;) {
      const result = await read();
      if (check(result)) return result;
      if (Date.now() >= deadline) assert.fail('Timed out waiting for the expected ingestion state');
      await delay(50);
    }
  }

  function waitForEvents(token, id, count) {
    return waitFor(async () => (await recent(token, id)).data, data => data.events.length >= count &&
      data.ingestion.pendingBatches === 0);
  }

  const event = {
    eventId: randomUUID(), actorId: 'shopper-1', name: 'product_viewed',
    occurredAt: '2026-01-01T15:00:00.000Z', properties: { productId: '101', price: 12.5 },
  };

  await request('/health');
  const owner = await register('owner@example.test');
  const otherOwner = await register('other@example.test');
  const storefront = await project(owner, 'Storefront');
  const other = await project(otherOwner, 'Other project');

  await t.test('rotates hashed refresh tokens and revokes their session on replay', async () => {
    const { data: first } = await request('/v1/auth/register', {
      body: { email: 'rotation@example.test', password: 'example password for local tests' }, status: 201,
    });
    const jwt = app.get(JwtService);
    const claims = jwt.verify(first.accessToken);
    assert.equal(claims.sub, first.accountId);
    assert.equal(claims.exp - claims.iat, 900);
    assert.equal(first.sessionToken, first.accessToken);
    assert.equal(first.refreshExpiresIn, 7 * 24 * 60 * 60);

    const hash = createHash('sha256').update(first.refreshToken).digest('hex');
    const stored = await db.pool.query('SELECT token_hash FROM refresh_tokens WHERE session_id = $1', [claims.sid]);
    assert.deepEqual(stored.rows, [{ token_hash: hash }]);

    await request('/v1/projects', { token: first.refreshToken, status: 401 });
    await request('/v1/auth/refresh', { token: first.accessToken, body: {}, status: 401 });
    const rotations = await Promise.all([
      request('/v1/auth/refresh', { token: first.refreshToken, body: {}, status: [200, 409] }),
      request('/v1/auth/refresh', { token: first.refreshToken, body: {}, status: [200, 409] }),
    ]);
    assert.deepEqual(rotations.map(rotation => rotation.status).sort(), [200, 409]);
    const replacement = rotations.find(rotation => rotation.status === 200).data;
    assert.notEqual(replacement.refreshToken, first.refreshToken);
    assert.notEqual(replacement.accessToken, first.accessToken);
    assert.equal(jwt.verify(replacement.accessToken).sid, claims.sid);
    await request('/v1/projects', { token: replacement.accessToken });

    await db.pool.query("UPDATE refresh_tokens SET used_at = now() - interval '11 seconds' WHERE token_hash = $1", [hash]);
    await request('/v1/auth/refresh', { token: first.refreshToken, body: {}, status: 401 });
    await request('/v1/auth/refresh', { token: replacement.refreshToken, body: {}, status: 401 });
    await request('/v1/projects', { token: replacement.accessToken, status: 401 });
    await request('/v1/projects', { token: first.accessToken, status: 401 });
  });

  await t.test('rejects expired access and refresh credentials and revokes tokens on sign-out', async () => {
    const credentials = { email: 'expiry@example.test', password: 'example password for local tests' };
    const { data: first } = await request('/v1/auth/register', { body: credentials, status: 201 });
    const jwt = app.get(JwtService);
    const { sub, sid } = jwt.verify(first.accessToken);
    const expired = jwt.sign({ sub, sid }, { expiresIn: -1 });
    await request('/v1/projects', { token: expired, status: 401 });
    await request('/v1/projects', { token: first.accessToken });
    await db.pool.query("UPDATE refresh_sessions SET expires_at = now() - interval '1 second' WHERE id = $1", [sid]);
    await request('/v1/auth/refresh', { token: first.refreshToken, body: {}, status: 401 });

    const { data: second } = await request('/v1/auth/sign-in', { body: credentials });
    await request('/v1/auth/sign-out', { token: second.refreshToken, body: {} });
    await request('/v1/auth/sign-out', { token: second.refreshToken, body: {} });
    await request('/v1/projects', { token: second.accessToken, status: 401 });
    await request('/v1/auth/refresh', { token: second.refreshToken, body: {}, status: 401 });
  });

  await t.test('honors legacy sessions until expiry or explicit sign-out', async () => {
    const token = 'ses_' + randomBytes(32).toString('base64url');
    const hash = createHash('sha256').update(token).digest('hex');
    await db.pool.query(`INSERT INTO sessions (token_hash, account_id, expires_at)
      SELECT $1, id, now() + interval '1 minute' FROM accounts WHERE email = 'owner@example.test'`, [hash]);
    await request('/v1/projects', { token });
    await request('/v1/auth/sign-out', { token, body: {} });
    await request('/v1/projects', { token, status: 401 });
  });

  await t.test('rejects invalid batches atomically', async () => {
    await submit(storefront.ingestKey, [event, { ...event, eventId: 'invalid' }], 400);
    await submit(storefront.ingestKey, Array.from({ length: 101 }, () => event), 400);
    await submit(storefront.ingestKey, [{ ...event, properties: { text: 'x'.repeat(270_000) } }], 413);
    assert.deepEqual((await recent(owner, storefront.id)).data.events, []);
  });

  await t.test('keeps one event across concurrent retries and preserves its original data', async () => {
    const responses = await Promise.all([
      submit(storefront.ingestKey, [event, event]),
      submit(storefront.ingestKey, [event]),
      submit(storefront.ingestKey, [event]),
    ]);
    assert.deepEqual(responses.map(response => response.data.accepted), [2, 1, 1]);
    await submit(storefront.ingestKey, [{ ...event, name: 'purchase_completed' }]);

    const data = await waitForEvents(owner, storefront.id, 1);
    assert.equal(data.events.length, 1);
    const { receivedAt, occurredAt, ...storedEvent } = data.events[0];
    assert.deepEqual(storedEvent, {
      eventId: event.eventId, actorId: event.actorId, name: event.name, properties: event.properties,
    });
    assert.equal(new Date(occurredAt).toISOString(), event.occurredAt);
    assert.ok(Number.isFinite(Date.parse(receivedAt)));
  });

  await t.test('separates owner credentials from ingest keys and isolates projects', async () => {
    await recent(storefront.ingestKey, storefront.id, 401);
    await submit(owner, [event], 401);
    await recent(otherOwner, storefront.id, 404);
    await request(`/v1/projects/${storefront.id}/rotate-key`, {
      token: otherOwner, body: {}, status: 404,
    });
    await submit(other.ingestKey, [event]);
    assert.equal((await waitForEvents(otherOwner, other.id, 1)).events.length, 1);
    const { data } = await request('/v1/projects', { token: owner });
    assert.deepEqual(data.projects.map(({ id }) => id), [storefront.id]);
    assert.equal('ingestKey' in data.projects[0], false);
  });

  await t.test('rotates a key and rejects the old key', async () => {
    const { data } = await request(`/v1/projects/${storefront.id}/rotate-key`, { token: owner, body: {} });
    await submit(storefront.ingestKey, [event], 401);
    await submit(data.ingestKey, [{ ...event, eventId: randomUUID(), name: 'checkout_started' }]);
    await waitForEvents(owner, storefront.id, 2);
    const response = await request(`/v1/projects/${storefront.id}/events?limit=1`, { token: owner });
    assert.equal(response.data.events[0].name, 'checkout_started');
    assert.equal(response.data.events.length, 1);
  });

  await t.test('enforces project rate limits and sends Retry-After', async () => {
    const setLimit = () => admin.query(
      `UPDATE ${schema}.projects SET rate_window = date_trunc('minute', now()), rate_count = 120
       WHERE id = $1 RETURNING extract(second from now()) AS seconds`, [other.id],
    );
    const limit = await setLimit();
    if (Number(limit.rows[0].seconds) > 58) {
      await new Promise(resolve => setTimeout(resolve, 2200));
      await setLimit();
    }
    const response = await submit(other.ingestKey, [{ ...event, eventId: randomUUID() }], 429);
    assert.ok(Number(response.headers.get('retry-after')) >= 1);
    assert.equal((await recent(otherOwner, other.id)).data.events.length, 1);
  });

  await t.test('applies the first-entry, ordering, and conversion-window rules', async () => {
    const analytics = await project(owner, 'Analytics fixture');
    const make = (actorId, name, occurredAt) => ({ eventId: randomUUID(), actorId, name, occurredAt });
    const log = (actor, names) => names.map(([name, at]) => make(actor, name, `2026-01-${at}:00Z`));
    const [view, checkout, purchase] = ['product_viewed', 'checkout_started', 'purchase_completed'];
    const fixture = [
      ...log('A', [[view, '01T00:00'], ['unrelated', '01T00:15'], [checkout, '01T00:30'], [purchase, '01T00:45']]),
      ...log('B', [[view, '01T07:00'], [purchase, '01T07:01'], [checkout, '01T07:30']]),
      ...log('C', [[view, '01T08:00'], [checkout, '01T08:00'], [view, '01T21:00'], [checkout, '02T09:00']]),
      ...log('D', [[view, '01T23:30'], [purchase, '02T23:30']]),
      ...log('outside', [[view, '02T00:00']]),
    ];
    await submit(analytics.ingestKey, fixture);
    await submit(analytics.ingestKey, [fixture[3], ...log('D', [[checkout, '01T23:45']])]);
    await waitForEvents(owner, analytics.id, fixture.length + 1);
    const another = await project(otherOwner, 'Another analytics fixture');
    await submit(another.ingestKey, log('B', [[purchase, '01T08:00']]));

    const prefix = `/v1/projects/${analytics.id}`;
    const range = 'from=2026-01-01&to=2026-01-01';
    const funnel = `${prefix}/funnel?${range}&first=${view}&second=${checkout}`;
    const { data } = await request(`${funnel}&third=${purchase}`, { token: owner });
    assert.deepEqual(data.steps.map(step => step.actors), [4, 3, 2]);
    assert.equal(data.windowHours, 24);
    const twoSteps = await request(funnel, { token: owner });
    assert.deepEqual(twoSteps.data.steps.map(step => step.actors), [4, 3]);
    const shortWindow = await request(`${funnel}&third=${purchase}&windowHours=1`, { token: owner });
    assert.deepEqual(shortWindow.data.steps.map(step => step.actors), [4, 3, 1]);
    const repeatedStep = await request(`${prefix}/funnel?${range}&first=${view}&second=${view}`, { token: owner });
    assert.deepEqual(repeatedStep.data.steps.map(step => step.actors), [4, 1]);

    const trend = await request(`${prefix}/trends?event=${view}&from=2025-12-31&to=2026-01-02`, { token: owner });
    assert.deepEqual(trend.data.days, [
      { date: '2025-12-31', count: 0 }, { date: '2026-01-01', count: 5 }, { date: '2026-01-02', count: 1 },
    ]);
    const journey = await request(`${prefix}/journey?actor=D`, { token: owner });
    assert.deepEqual(journey.data.events.map(event => event.name), [view, checkout, purchase]);
    assert.equal(journey.data.truncated, false);
    const eventNames = await request(`${prefix}/event-names`, { token: owner });
    assert.deepEqual(eventNames.data.names, [checkout, view, purchase, 'unrelated']);
    await request(`${funnel}&third=${purchase}`, { token: otherOwner, status: 404 });
    await request(`${prefix}/journey?actor=D`, { token: analytics.ingestKey, status: 401 });
    await request(`${prefix}/trends?event=${view}&from=2026-01-01&to=2026-04-01`, { token: owner, status: 400 });
  });

  await t.test('accepts durably while the worker is off and recovers a lost dispatch lease', async () => {
    const target = await project(owner, 'Worker recovery fixture');
    await runtime.close();
    runtime = undefined;
    const first = { ...event, eventId: randomUUID() };
    const second = { ...event, eventId: randomUUID(), name: 'checkout_started' };
    await submit(target.ingestKey, [first, { ...first, name: 'purchase_completed' }, second]);
    await submit(target.ingestKey, [{ ...first, name: 'purchase_completed' }]);
    const { data: during } = await recent(owner, target.id);
    assert.equal(during.events.length, 0);
    assert.equal(during.ingestion.pendingBatches, 1);

    const batch = await db.pool.query('SELECT id, received_at FROM ingestion_batches WHERE project_id = $1', [target.id]);
    const id = batch.rows[0].id;
    assert.ok((await leaseBatches(db)).some(row => row.id === id));
    assert.ok(!(await leaseBatches(db)).some(row => row.id === id));
    await db.pool.query("UPDATE ingestion_batches SET next_dispatch_at = now() - interval '1 second' WHERE id = $1", [id]);
    runtime = startIngestionWorker(db, redis, schema);

    const recovered = await waitForEvents(owner, target.id, 2);
    assert.deepEqual(recovered.events.map(row => row.eventId).sort(), [first.eventId, second.eventId].sort());
    assert.equal(recovered.events.find(row => row.eventId === first.eventId).name, first.name);
    assert.ok(recovered.events.every(row => Date.parse(row.receivedAt) === batch.rows[0].received_at.getTime()));
    const staged = await db.pool.query('SELECT count(*) FROM pending_events WHERE batch_id = $1', [id]);
    assert.equal(Number(staged.rows[0].count), 0);
  });

  await t.test('retries failed publication, retains the batch and replays it after repair', async () => {
    const target = await project(owner, 'Replay fixture');
    await db.pool.query(`
      CREATE FUNCTION test_reject_actor() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        IF NEW.actor_id = 'test-failed-actor' THEN RAISE EXCEPTION 'worker fixture error'; END IF;
        RETURN NEW;
      END;
      $$;
      CREATE TRIGGER test_worker_error BEFORE INSERT ON events
        FOR EACH ROW EXECUTE FUNCTION test_reject_actor();
    `);
    const rows = [
      { ...event, eventId: randomUUID() },
      { ...event, actorId: 'test-failed-actor', eventId: randomUUID() },
    ];
    await submit(target.ingestKey, rows);
    const failed = await waitFor(async () => (await recent(owner, target.id)).data,
      data => data.ingestion.failedBatches === 1);
    assert.equal(failed.events.length, 0);
    assert.equal(failed.ingestion.pendingBatches, 0);
    const { rows: [batch] } = await db.pool.query(
      'SELECT id, failures FROM ingestion_batches WHERE project_id = $1', [target.id]);
    assert.equal(batch.failures, 3);
    await db.pool.query('DROP TRIGGER test_worker_error ON events');
    assert.equal(await replayFailedBatch(db.pool, batch.id), true);
    assert.equal(await replayFailedBatch(db.pool, batch.id), false);
    const replayed = await waitForEvents(owner, target.id, 2);
    assert.equal(replayed.events.length, 2);
    assert.equal(replayed.ingestion.failedBatches, 0);
  });
});
