import { Controller, Get, Param, ParseUUIDPipe, Query, UseGuards } from '@nestjs/common';
import { response } from '../../../shared/dto/response';
import { CurrentAccountId, SessionGuard } from '../auth/guards/session.guard';
import { AnalyticsService } from './analytics.service';
import {
  EventNamesResponseDto, FunnelQueryDto, FunnelResponseDto, JourneyQueryDto, JourneyResponseDto,
  TrendsQueryDto, TrendsResponseDto,
} from './dto/analytics.dto';

@Controller('v1/projects/:projectId')
@UseGuards(SessionGuard)
export class AnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  @Get('event-names')
  async eventNames(@CurrentAccountId() ownerId: string, @Param('projectId', ParseUUIDPipe) projectId: string) {
    return response(EventNamesResponseDto, await this.analytics.eventNames(ownerId, projectId));
  }

  @Get('trends')
  async trends(
    @CurrentAccountId() ownerId: string, @Param('projectId', ParseUUIDPipe) projectId: string,
    @Query() query: TrendsQueryDto,
  ) {
    return response(TrendsResponseDto, await this.analytics.trends(ownerId, projectId, query));
  }

  @Get('funnel')
  async funnel(
    @CurrentAccountId() ownerId: string, @Param('projectId', ParseUUIDPipe) projectId: string,
    @Query() query: FunnelQueryDto,
  ) {
    return response(FunnelResponseDto, await this.analytics.funnel(ownerId, projectId, query));
  }

  @Get('journey')
  async journey(
    @CurrentAccountId() ownerId: string, @Param('projectId', ParseUUIDPipe) projectId: string,
    @Query() { actor }: JourneyQueryDto,
  ) {
    return response(JourneyResponseDto, await this.analytics.journey(ownerId, projectId, actor));
  }
}
