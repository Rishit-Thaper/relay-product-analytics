const { Client } = require('pg');
const { isUUID } = require('class-validator');

async function replayFailedBatch(client, id) {
  const result = await client.query(`
    UPDATE ingestion_batches
    SET failed_at = NULL, failures = 0, last_error_code = NULL,
        retry_at = NULL, next_dispatch_at = statement_timestamp()
    WHERE id = $1 AND failed_at IS NOT NULL AND processed_at IS NULL
    RETURNING id
  `, [id]);
  return Boolean(result.rowCount);
}

async function main() {
  const id = process.argv[2];
  if (!isUUID(id)) throw new Error('A valid batch ID is required');
  const { DATABASE_URL: connectionString } = process.env;
  if (!connectionString) throw new Error('DATABASE_URL is required');
  const client = new Client({ connectionString });
  await client.connect();
  try {
    if (!await replayFailedBatch(client, id)) throw new Error('No failed batch matched that ID');
    console.log('Scheduled batch for replay', id);
  } finally {
    await client.end();
  }
}

if (require.main === module) {
  main().catch(error => {
    console.error('Replay failed', error.message);
    process.exitCode = 1;
  });
}

module.exports = { replayFailedBatch };
