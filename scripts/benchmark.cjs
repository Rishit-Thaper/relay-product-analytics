const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { Client } = require('pg');
const migrate = require('../db/migrate.cjs');
const { funnelQuery, trendsQuery, journeyQuery } = require('../dist/modules/features/analytics/repository/analytics.queries.js');

const RUNS = 9;
const FROM = '2026-01-01';
const TO = '2026-01-07';

async function medianExecutionMs(client, statement, params) {
  const times = [];
  for (let run = 0; run < RUNS; run++) {
    const result = await client.query('EXPLAIN (ANALYZE, TIMING OFF, BUFFERS, FORMAT JSON) ' + statement, params);
    times.push(result.rows[0]['QUERY PLAN'][0]['Execution Time']);
  }
  return times.sort((left, right) => left - right)[Math.floor(RUNS / 2)];
}

async function benchmark() {
  const connectionString = process.env.BENCHMARK_DATABASE_URL;
  if (!connectionString) throw new Error('Set BENCHMARK_DATABASE_URL to a local or dedicated benchmark database');
  const actors = Number(process.env.BENCHMARK_ACTORS ?? 25_000);
  if (!Number.isInteger(actors) || actors < 4 || actors > 500_000 || actors % 4) {
    throw new Error('BENCHMARK_ACTORS must be a multiple of 4 between 4 and 500,000');
  }

  const schema = `benchmark_${randomUUID().replaceAll('-', '')}`;
  const url = new URL(connectionString);
  url.searchParams.set('options', `-c search_path=${schema}`);
  const admin = new Client({ connectionString });
  await admin.connect();

  try {
    await admin.query(`CREATE SCHEMA ${schema}`);
    await migrate(url.href);
    const client = new Client({ connectionString: url.href });
    await client.connect();

    try {
      const { rows: [account] } = await client.query(
        "INSERT INTO accounts (email, password_hash) VALUES ('benchmark@example.test', 'unused') RETURNING id");
      const { rows: [project] } = await client.query(
        "INSERT INTO projects (owner_id, name, ingest_key_hash) VALUES ($1, 'Benchmark fixture', 'unused') RETURNING id",
        [account.id]);

      await client.query(`
        INSERT INTO events (project_id, event_id, name, actor_id, occurred_at, properties)
        SELECT $1, gen_random_uuid(),
          CASE
            WHEN step = 0 THEN 'product_viewed'
            WHEN step = 1 AND actor % 4 <> 0 THEN 'checkout_started'
            WHEN step = 2 AND actor % 4 IN (1, 2) THEN 'purchase_completed'
            ELSE 'other_event'
          END,
          'actor-' || actor,
          '2026-01-01T00:00:00Z'::timestamptz + (actor % 168) * interval '1 hour' +
            step * interval '1 minute',
          '{}'::jsonb
        FROM generate_series(1, $2::int) AS a(actor)
        CROSS JOIN generate_series(0, 3) AS s(step)
      `, [project.id, actors]);
      await client.query('VACUUM (ANALYZE) events');
      const version = await client.query('SHOW server_version');

      const funnelArgs = [project.id, 'product_viewed', FROM, TO, 'checkout_started', 'purchase_completed', 24];
      const trendArgs = [project.id, 'product_viewed', FROM, TO];
      const journeyArgs = [project.id, 'actor-1', 100];
      const funnel = await client.query(funnelQuery, funnelArgs);
      assert.deepEqual(funnel.rows[0], { entered: actors, second: actors * 0.75, third: actors * 0.5 });
      const trends = await client.query(trendsQuery, trendArgs);
      assert.equal(trends.rows.reduce((total, day) => total + day.count, 0), actors);
      assert.equal((await client.query(journeyQuery, journeyArgs)).rowCount, 4);

      console.log(JSON.stringify({
        postgres: version.rows[0].server_version,
        actors,
        events: actors * 4,
        outcome: funnel.rows[0],
        warmRunsPerQuery: RUNS,
        medianDatabaseMs: {
          dailyTrend: await medianExecutionMs(client, trendsQuery, trendArgs),
          checkoutFunnel: await medianExecutionMs(client, funnelQuery, funnelArgs),
          userJourney: await medianExecutionMs(client, journeyQuery, journeyArgs),
        },
      }, null, 2));
    } finally {
      await client.end();
    }
  } finally {
    try { await admin.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`); }
    finally { await admin.end(); }
  }
}

benchmark().catch(error => {
  console.error('Benchmark failed', error.message);
  process.exitCode = 1;
});
