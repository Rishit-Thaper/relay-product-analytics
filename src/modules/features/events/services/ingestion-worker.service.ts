import type { Database } from '../../../../database/database.module';

const MAX_FAILURES = 3;

export async function processBatch(db: Database, batchId: string) {
  await db.transaction(async client => {
    // Both ingestion and promotion lock the project before touching pending events.
    // This keeps a retry from slipping between the pending and published records.
    const project = await client.query<{ id: string }>(`
      SELECT id FROM projects
      WHERE id = (SELECT project_id FROM ingestion_batches WHERE id = $1)
      FOR NO KEY UPDATE
    `, [batchId]);
    if (!project.rowCount) return;

    const result = await client.query<{ failures: number }>(`
      SELECT failures FROM ingestion_batches
      WHERE id = $1 AND processed_at IS NULL AND failed_at IS NULL
        AND (retry_at IS NULL OR retry_at <= statement_timestamp())
      FOR UPDATE
    `, [batchId]);
    const batch = result.rows[0];
    if (!batch) return;

    await client.query('SAVEPOINT promoting');
    try {
      await client.query(`
        INSERT INTO events (project_id, event_id, name, actor_id, occurred_at, received_at, properties)
        SELECT project_id, event_id, name, actor_id, occurred_at,
               (SELECT received_at FROM ingestion_batches WHERE id = $1), properties
        FROM pending_events WHERE batch_id = $1
        ON CONFLICT (project_id, event_id) DO NOTHING
      `, [batchId]);
      await client.query('DELETE FROM pending_events WHERE batch_id = $1', [batchId]);
      await client.query(`
        UPDATE ingestion_batches
        SET processed_at = clock_timestamp(), retry_at = NULL, last_error_code = NULL
        WHERE id = $1
      `, [batchId]);
    } catch (error) {
      await client.query('ROLLBACK TO SAVEPOINT promoting');
      const code = typeof error === 'object' && error && 'code' in error
        ? String(error.code).slice(0, 16) : 'unknown';
      const failures = batch.failures + 1;
      await client.query(`
        UPDATE ingestion_batches
        SET failures = $2, last_error_code = $3,
            failed_at = CASE WHEN $4::boolean THEN statement_timestamp() END,
            retry_at = statement_timestamp() + $5::int * interval '1 second',
            next_dispatch_at = statement_timestamp() + $5::int * interval '1 second'
        WHERE id = $1
      `, [batchId, failures, code, failures >= MAX_FAILURES, 2 ** (failures - 1)]);
      console.warn('Ingestion batch processing failed', { batchId, code, failures });
    }
  });
}
