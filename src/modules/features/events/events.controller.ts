import { Body, Controller, HttpCode, HttpException, Post, Res, UseGuards } from '@nestjs/common';
import { response } from '../../../shared/dto/response';
import { EventAcceptanceDto, EventBatchDto } from './dto/event-batch.dto';
import { EventsService } from './events.service';
import { IngestKeyGuard, IngestKeyHash } from './guards/ingest-key.guard';

@Controller('v1/events')
@UseGuards(IngestKeyGuard)
export class EventsController {
  constructor(private readonly events: EventsService) {}

  @Post('batch')
  @HttpCode(202)
  async ingest(
    @IngestKeyHash() keyHash: string,
    @Body() body: EventBatchDto,
    @Res({ passthrough: true }) reply: { setHeader(name: string, value: number): void },
  ) {
    const result = await this.events.ingest(keyHash, body);
    if (result.retryAfter !== undefined) {
      reply.setHeader('Retry-After', result.retryAfter);
      throw new HttpException('Project rate limit exceeded', 429);
    }
    return response(EventAcceptanceDto, result);
  }
}
