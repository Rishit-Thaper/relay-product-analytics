const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { setTimeout: delay } = require('node:timers/promises');
const { Client } = require('pg');
const migrate = require('../db/migrate.cjs');
const { createApp } = require('../dist/main.js');
const { Database } = require('../dist/database/database.module.js');
const { startIngestionWorker } = require('../dist/worker.js');

const BATCHES = 100;
const EVENTS_PER_BATCH = 50;
const CONCURRENCY = 8;

function percentiles(values) {
  const ordered = values.toSorted((left, right) => left - right);
  const at = quantile => Number(ordered[Math.ceil(ordered.length * quantile) - 1].toFixed(2));
  return { p50: at(0.5), p95: at(0.95) };
}

async function runBenchmark(app, database) {
  const base = await app.getUrl();
  const project = async (path, body, token, status) => {
    const response = await fetch(base + path, {
      method: 'POST', body: JSON.stringify(body),
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    });
    const data = await response.json();
    assert.equal(response.status, status, JSON.stringify(data));
    return data;
  };
  const account = await project('/v1/auth/register', {
    email: 'ingestion-benchmark@example.test', password: 'local benchmark password',
  }, undefined, 201);
  const { id, ingestKey } = await project('/v1/projects', { name: 'Ingestion benchmark' }, account.accessToken, 201);
  const bodies = Array.from({ length: BATCHES }, (_, batch) => ({
    events: Array.from({ length: EVENTS_PER_BATCH }, (_, index) => ({
      eventId: randomUUID(), name: 'product_viewed', actorId: `actor-${batch * EVENTS_PER_BATCH + index}`,
      occurredAt: new Date().toISOString(),
    })),
  }));

  const acceptance = [];
  const start = performance.now();
  await Promise.all(Array.from({ length: CONCURRENCY }, async (_, lane) => {
    for (let index = lane; index < BATCHES; index += CONCURRENCY) {
      const began = performance.now();
      const accepted = await project('/v1/events/batch', bodies[index], ingestKey, 202);
      assert.equal(accepted.accepted, EVENTS_PER_BATCH);
      acceptance.push(performance.now() - began);
    }
  }));
  const ackElapsed = performance.now() - start;

  let completion = [];
  const deadline = Date.now() + 30_000;
  while (completion.length !== BATCHES) {
    const result = await database.pool.query(`
      SELECT extract(epoch FROM processed_at - received_at)::float8 * 1000 AS ms
      FROM ingestion_batches WHERE project_id = $1 AND processed_at IS NOT NULL
    `, [id]);
    completion = result.rows.map(row => row.ms);
    if (Date.now() >= deadline) assert.fail('Worker did not publish all benchmark batches within 30 seconds');
    if (completion.length !== BATCHES) await delay(25);
  }
  const published = await database.pool.query('SELECT count(*)::int AS events FROM events WHERE project_id = $1', [id]);
  const eventCount = BATCHES * EVENTS_PER_BATCH;
  assert.equal(published.rows[0].events, eventCount);

  console.log(JSON.stringify({
    batches: BATCHES, events: eventCount, concurrency: CONCURRENCY,
    acceptanceHttpMs: percentiles(acceptance),
    acceptedEventsPerSecond: Math.round(eventCount * 1000 / ackElapsed),
    receiptToWorkerCompletionMs: percentiles(completion),
  }, null, 2));
}

async function main() {
  const { BENCHMARK_DATABASE_URL, BENCHMARK_REDIS_URL } = process.env;
  if (!BENCHMARK_DATABASE_URL || !BENCHMARK_REDIS_URL) {
    throw new Error('Set BENCHMARK_DATABASE_URL and BENCHMARK_REDIS_URL to local or dedicated services');
  }
  const schema = `ingest_benchmark_${randomUUID().replaceAll('-', '')}`;
  const url = new URL(BENCHMARK_DATABASE_URL);
  url.searchParams.set('options', `-c search_path=${schema}`);
  const admin = new Client({ connectionString: BENCHMARK_DATABASE_URL });
  await admin.connect();
  try {
    await admin.query(`CREATE SCHEMA ${schema}`);
    await migrate(url.href);
    process.env.DATABASE_URL = url.href;
    process.env.JWT_ACCESS_SECRET ??= 'relay-local-ingestion-benchmark-only-secret';
    const app = await createApp(false);
    const db = app.get(Database);
    const runtime = startIngestionWorker(db, BENCHMARK_REDIS_URL, schema);
    try {
      await app.listen(0, '127.0.0.1');
      await runBenchmark(app, db);
    } finally {
      try { await runtime.close(); }
      finally { await app.close(); }
    }
  } finally {
    try { await admin.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`); }
    finally { await admin.end(); }
  }
}

main().catch(error => {
  console.error('Ingestion benchmark failed', error.message);
  process.exitCode = 1;
});
