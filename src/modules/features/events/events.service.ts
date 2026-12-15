import { BadRequestException, Injectable, UnauthorizedException } from '@nestjs/common';
import { Database } from '../../../database/database.module';
import type { EventBatchDto } from './dto/event-batch.dto';
import { EventsRepository } from './repository/events.repository';

const MAX_BATCHES_PER_MINUTE = 120;

@Injectable()
export class EventsService {
  constructor(private readonly db: Database, private readonly repository: EventsRepository) {}

  async ingest(keyHash: string, { events }: EventBatchDto) {
    try {
      return await this.db.transaction(async client => {
        const projectId = await this.repository.lockProject(client, keyHash);
        if (!projectId) throw new UnauthorizedException();
        const retryAfter = await this.repository.chargeBatch(client, projectId, MAX_BATCHES_PER_MINUTE);
        if (retryAfter !== null) return { retryAfter } as const;
        await this.repository.stageEvents(client, projectId, events);
        return { accepted: events.length } as const;
      });
    } catch (error) {
      if (typeof error === 'object' && error && 'code' in error &&
        ['22007', '22008', '22P02', '22P05'].includes(String(error.code))) {
        throw new BadRequestException('Batch contains unsupported text or timestamps');
      }
      throw error;
    }
  }
}
