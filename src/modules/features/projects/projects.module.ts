import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { ProjectsController } from './projects.controller';
import { ProjectsService } from './projects.service';
import { ProjectsRepository } from './repository/projects.repository';

@Module({
  imports: [AuthModule], controllers: [ProjectsController],
  providers: [ProjectsRepository, ProjectsService], exports: [ProjectsService],
})
export class ProjectsModule {}
