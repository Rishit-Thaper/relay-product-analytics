import { Injectable, NotFoundException } from '@nestjs/common';
import { token, tokenHash } from '../../../shared/auth/tokens';
import { ProjectsRepository } from './repository/projects.repository';

@Injectable()
export class ProjectsService {
  constructor(private readonly repository: ProjectsRepository) {}

  async create(ownerId: string, name: string) {
    const ingestKey = token('ing');
    const project = await this.repository.create(ownerId, name, tokenHash(ingestKey));
    return { ...project, ingestKey };
  }

  async list(ownerId: string) {
    return { projects: await this.repository.list(ownerId) };
  }

  async rotateKey(ownerId: string, projectId: string) {
    const ingestKey = token('ing');
    if (!await this.repository.rotateKey(ownerId, projectId, tokenHash(ingestKey))) {
      throw new NotFoundException('Project not found');
    }
    return { projectId, ingestKey };
  }

  async requireOwner(ownerId: string, projectId: string) {
    if (!await this.repository.isOwned(ownerId, projectId)) throw new NotFoundException('Project not found');
  }

  async recentEvents(ownerId: string, projectId: string, limit: number) {
    const feed = await this.repository.recentEvents(ownerId, projectId, limit);
    if (!feed) throw new NotFoundException('Project not found');
    return feed;
  }
}
