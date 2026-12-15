import { Module } from '@nestjs/common';
import { DatabaseModule } from './database/database.module';
import { AnalyticsModule } from './modules/features/analytics/analytics.module';
import { AuthModule } from './modules/features/auth/auth.module';
import { EventsModule } from './modules/features/events/events.module';
import { ProjectsModule } from './modules/features/projects/projects.module';
import { HealthController } from './modules/utilities/health/health.controller';

@Module({
  imports: [DatabaseModule, AuthModule, ProjectsModule, EventsModule, AnalyticsModule],
  controllers: [HealthController],
})
export class AppModule {}
