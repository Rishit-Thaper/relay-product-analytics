import { Injectable } from '@nestjs/common';
import { Database } from '../../../../database/database.module';
import type { EventResponseDto } from '../../../../shared/dto/response';
import type { ProjectResponseDto } from '../dto/project.dto';

@Injectable()
export class ProjectsRepository {
  constructor(private readonly db: Database) {}

  async create(ownerId: string, name: string, keyHash: string) {
    const result = await this.db.pool.query<ProjectResponseDto>(
      `INSERT INTO projects (owner_id, name, ingest_key_hash) VALUES ($1, $2, $3)
       RETURNING id, name, created_at AS "createdAt"`, [ownerId, name, keyHash]);
    return result.rows[0];
  }

  async list(ownerId: string) {
    const result = await this.db.pool.query<ProjectResponseDto>(
      `SELECT id, name, created_at AS "createdAt" FROM projects
       WHERE owner_id = $1 ORDER BY created_at DESC, id DESC`, [ownerId]);
    return result.rows;
  }

  async rotateKey(ownerId: string, projectId: string, keyHash: string) {
    const result = await this.db.pool.query(
      'UPDATE projects SET ingest_key_hash = $1 WHERE id = $2 AND owner_id = $3 RETURNING id',
      [keyHash, projectId, ownerId]);
    return Boolean(result.rowCount);
  }

  async isOwned(ownerId: string, projectId: string) {
    const result = await this.db.pool.query('SELECT id FROM projects WHERE id = $1 AND owner_id = $2', [projectId, ownerId]);
    return Boolean(result.rowCount);
  }

  async recentEvents(ownerId: string, projectId: string, limit: number) {
    const result = await this.db.pool.query<{
      events: EventResponseDto[];
      ingestion: { pendingBatches: number; failedBatches: number; oldestPendingSeconds: number | null };
    }>(
      `SELECT COALESCE(jsonb_agg(event ORDER BY received_at DESC, event_id DESC)
        FILTER (WHERE received_at IS NOT NULL), '[]'::jsonb) AS events,
        (SELECT jsonb_build_object(
          'pendingBatches', count(*) FILTER (WHERE failed_at IS NULL),
          'failedBatches', count(*) FILTER (WHERE failed_at IS NOT NULL),
          'oldestPendingSeconds', floor(extract(epoch FROM statement_timestamp() -
            (min(received_at) FILTER (WHERE failed_at IS NULL))))
         ) FROM ingestion_batches WHERE project_id = projects.id AND processed_at IS NULL) AS ingestion
       FROM projects
       LEFT JOIN LATERAL (
         SELECT received_at, event_id, jsonb_build_object(
           'eventId', event_id, 'name', name, 'actorId', actor_id,
           'occurredAt', occurred_at, 'receivedAt', received_at, 'properties', properties
         ) AS event
         FROM events WHERE project_id = projects.id
         ORDER BY received_at DESC, event_id DESC LIMIT $3
       ) recent ON true
       WHERE projects.id = $1 AND projects.owner_id = $2
       GROUP BY projects.id`,
      [projectId, ownerId, limit],
    );
    return result.rows[0];
  }
}
