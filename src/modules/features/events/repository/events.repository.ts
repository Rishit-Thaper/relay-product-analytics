import { Injectable } from '@nestjs/common';
import type { PoolClient } from 'pg';
import type { EventBatchDto } from '../dto/event-batch.dto';

@Injectable()
export class EventsRepository {
  async lockProject(client: PoolClient, keyHash: string) {
    const project = await client.query<{ id: string }>(
      'SELECT id FROM projects WHERE ingest_key_hash = $1 FOR NO KEY UPDATE', [keyHash],
    );
    const projectId = project.rows[0]?.id;

    return projectId;
  }

  async chargeBatch(client: PoolClient, projectId: string, limit: number) {
    const rate = await client.query(
      `UPDATE projects SET
         rate_count = CASE WHEN rate_window = date_trunc('minute', statement_timestamp())
           THEN rate_count + 1 ELSE 1 END,
         rate_window = date_trunc('minute', statement_timestamp())
       WHERE id = $1
         AND (rate_window IS DISTINCT FROM date_trunc('minute', statement_timestamp()) OR rate_count < $2)`,
      [projectId, limit],
    );
    if (!rate.rowCount) {
      const time = await client.query<{ seconds: number }>(
        `SELECT CASE WHEN rate_window = date_trunc('minute', statement_timestamp())
            THEN 60 - floor(extract(second from statement_timestamp()))::int
            ELSE 1 END AS seconds
         FROM projects WHERE id = $1`,
        [projectId],
      );
      return time.rows[0].seconds;
    }

    return null;
  }

  async stageEvents(client: PoolClient, projectId: string, events: EventBatchDto['events']) {
    const batch = await client.query<{ id: string }>(
      'INSERT INTO ingestion_batches (project_id) VALUES ($1) RETURNING id', [projectId]);
    const batchId = batch.rows[0].id;
    const staged = await client.query(
      `INSERT INTO pending_events (batch_id, project_id, event_id, name, actor_id, occurred_at, properties)
       SELECT $3, $1, event."eventId", event.name, event."actorId", event."occurredAt", event.properties
       FROM jsonb_array_elements($2::jsonb) WITH ORDINALITY AS input(payload, position)
       CROSS JOIN LATERAL jsonb_to_record(input.payload) AS event(
         "eventId" uuid, name text, "actorId" text, "occurredAt" timestamptz, properties jsonb
       )
       WHERE NOT EXISTS (
         SELECT 1 FROM events WHERE project_id = $1 AND event_id = event."eventId"
       )
       ORDER BY input.position
       ON CONFLICT (project_id, event_id) DO NOTHING`,
      [projectId, JSON.stringify(events), batchId],
    );
    if (!staged.rowCount) {
      await client.query('DELETE FROM ingestion_batches WHERE id = $1', [batchId]);
    }
  }
}
