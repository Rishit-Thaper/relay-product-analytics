import { Controller, Get } from '@nestjs/common';
import { Database } from '../../../database/database.module';

@Controller()
export class HealthController {
  constructor(private readonly db: Database) {}

  @Get()
  index() {
    return { service: 'Product Analytics API', health: '/health', ingestion: '/v1/events/batch' };
  }

  @Get('health')
  async health() {
    await this.db.checkEventStorage();
    return { status: 'ok' };
  }
}
