import { Module } from '@nestjs/common';
import { EventsController } from './events.controller';
import { EventsService } from './events.service';
import { IngestKeyGuard } from './guards/ingest-key.guard';
import { EventsRepository } from './repository/events.repository';

@Module({ controllers: [EventsController], providers: [EventsRepository, EventsService, IngestKeyGuard] })
export class EventsModule {}
