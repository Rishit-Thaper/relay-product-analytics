import { Injectable } from '@nestjs/common';
import { Database } from '../../../../database/database.module';
import type { EventResponseDto } from '../../../../shared/dto/response';
import type { FunnelQueryDto, TrendsQueryDto } from '../dto/analytics.dto';
import { funnelQuery, journeyQuery, trendsQuery } from './analytics.queries';

@Injectable()
export class AnalyticsRepository {
  constructor(private readonly db: Database) {}

  async eventNames(projectId: string) {
    const result = await this.db.pool.query<{ name: string }>(
      'SELECT DISTINCT name FROM events WHERE project_id = $1 ORDER BY name LIMIT 100', [projectId]);
    return result.rows.map(row => row.name);
  }

  async trends(projectId: string, { event, from, to }: TrendsQueryDto) {
    const result = await this.db.pool.query<{ date: string; count: number }>(trendsQuery, [projectId, event, from, to]);
    return result.rows;
  }

  async funnel(projectId: string, { first, second, third, from, to, windowHours }: FunnelQueryDto) {
    const result = await this.db.pool.query<{ entered: number; second: number; third: number }>(
      funnelQuery, [projectId, first, from, to, second, third ?? null, windowHours]);
    return result.rows[0];
  }

  async journey(projectId: string, actorId: string, limit: number) {
    const result = await this.db.pool.query<EventResponseDto>(journeyQuery, [projectId, actorId, limit]);
    return result.rows;
  }
}
