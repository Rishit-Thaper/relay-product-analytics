const { readFile, readdir } = require('node:fs/promises');
const { join } = require('node:path');
const { Client } = require('pg');

async function migrate(connectionString) {
  if (!connectionString) throw new Error('DATABASE_URL is required');
  const client = new Client({ connectionString });
  await client.connect();

  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(482637149)');
    await client.query('CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY)');
    const applied = await client.query('SELECT name FROM schema_migrations');
    const appliedNames = new Set(applied.rows.map(row => row.name));
    const directory = join(__dirname, 'migrations');
    const files = (await readdir(directory)).filter(file => file.endsWith('.sql')).sort();

    for (const file of files) {
      if (appliedNames.has(file)) continue;
      await client.query(await readFile(join(directory, file), 'utf8'));
      await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [file]);
      console.log('Applied migration', file);
    }

    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    await client.end();
  }
}

if (require.main === module) {
  migrate(process.env.DATABASE_URL).catch(error => {
    console.error('Migration failed', error.message);
    process.exitCode = 1;
  });
}

module.exports = migrate;
