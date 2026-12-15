import { BadRequestException, Injectable } from '@nestjs/common';
import { DAY_MS } from '../../../shared/validation/validation';
import { ProjectsService } from '../projects/projects.service';
import type { DateRangeDto, FunnelQueryDto, TrendsQueryDto } from './dto/analytics.dto';
import { AnalyticsRepository } from './repository/analytics.repository';

const JOURNEY_LIMIT = 100;

function validateRange({ from, to }: DateRangeDto) {
  const days = (Date.parse(to) - Date.parse(from)) / DAY_MS;
  if (days < 0 || days >= 90) {
    const message = 'Choose an ordered date range of at most 90 days';
    throw new BadRequestException({ message, issues: [{ path: ['to'], message }] });
  }
}

@Injectable()
export class AnalyticsService {
  constructor(private readonly projects: ProjectsService, private readonly repository: AnalyticsRepository) {}

  async eventNames(ownerId: string, projectId: string) {
    await this.projects.requireOwner(ownerId, projectId);
    return { names: await this.repository.eventNames(projectId) };
  }

  async trends(ownerId: string, projectId: string, query: TrendsQueryDto) {
    await this.projects.requireOwner(ownerId, projectId);
    validateRange(query);
    const { event, from, to } = query;
    return { event, from, to, days: await this.repository.trends(projectId, query) };
  }

  async funnel(ownerId: string, projectId: string, query: FunnelQueryDto) {
    await this.projects.requireOwner(ownerId, projectId);
    validateRange(query);
    const { first, second, third, from, to, windowHours } = query;
    const counts = await this.repository.funnel(projectId, query);
    const steps = [{ event: first, actors: counts.entered }, { event: second, actors: counts.second }];
    if (third) steps.push({ event: third, actors: counts.third });
    return { from, to, windowHours, steps };
  }

  async journey(ownerId: string, projectId: string, actorId: string) {
    await this.projects.requireOwner(ownerId, projectId);
    const latest = await this.repository.journey(projectId, actorId, JOURNEY_LIMIT + 1);
    return { actorId, events: latest.slice(0, JOURNEY_LIMIT).reverse(), truncated: latest.length > JOURNEY_LIMIT };
  }
}
