import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { response } from '../../../shared/dto/response';
import { CurrentAccountId, SessionGuard } from '../auth/guards/session.guard';
import {
  CreatedProjectResponseDto, CreateProjectDto, ProjectsResponseDto, RecentEventsQueryDto,
  RecentEventsResponseDto, RotatedKeyResponseDto,
} from './dto/project.dto';
import { ProjectsService } from './projects.service';

@Controller('v1/projects')
@UseGuards(SessionGuard)
export class ProjectsController {
  constructor(private readonly projects: ProjectsService) {}

  @Post()
  async create(@CurrentAccountId() accountId: string, @Body() body: CreateProjectDto) {
    return response(CreatedProjectResponseDto, await this.projects.create(accountId, body.name));
  }

  @Get()
  async list(@CurrentAccountId() accountId: string) {
    return response(ProjectsResponseDto, await this.projects.list(accountId));
  }

  @Post(':projectId/rotate-key')
  @HttpCode(200)
  async rotateKey(@CurrentAccountId() accountId: string, @Param('projectId', ParseUUIDPipe) projectId: string) {
    return response(RotatedKeyResponseDto, await this.projects.rotateKey(accountId, projectId));
  }

  @Get(':projectId/events')
  async recentEvents(
    @CurrentAccountId() accountId: string,
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Query() { limit }: RecentEventsQueryDto,
  ) {
    return response(RecentEventsResponseDto, await this.projects.recentEvents(accountId, projectId, limit));
  }
}
