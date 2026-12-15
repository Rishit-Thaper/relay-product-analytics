import type { Database } from '../../../../database/database.module';

export async function leaseBatches(db: Database) {
  const result = await db.pool.query<{ id: string }>(`
    WITH due AS (
      SELECT id FROM ingestion_batches
      WHERE processed_at IS NULL AND failed_at IS NULL AND next_dispatch_at <= statement_timestamp()
      ORDER BY next_dispatch_at, id
      LIMIT 100
      FOR UPDATE SKIP LOCKED
    )
    UPDATE ingestion_batches AS batch
    SET next_dispatch_at = statement_timestamp() + interval '10 seconds'
    FROM due WHERE batch.id = due.id
    RETURNING batch.id
  `);
  return result.rows;
}
