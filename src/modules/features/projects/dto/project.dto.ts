import { Expose, Transform, Type } from 'class-transformer';
import { IsInt, IsString, Length, Max, Min } from 'class-validator';
import { EventResponseDto } from '../../../../shared/dto/response';
import { IsDatabaseText, Trim } from '../../../../shared/validation/validation';

export class CreateProjectDto {
  @Trim()
  @IsString()
  @Length(1, 80)
  @IsDatabaseText()
  name!: string;
}

export class RecentEventsQueryDto {
  @Transform(({ value }) => typeof value === 'string' ? Number(value) : value)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 25;
}

export class ProjectResponseDto {
  @Expose() id!: string;
  @Expose() name!: string;
  @Expose() createdAt!: Date;
}

export class CreatedProjectResponseDto extends ProjectResponseDto {
  @Expose() ingestKey!: string;
}

export class ProjectsResponseDto {
  @Expose() @Type(() => ProjectResponseDto) projects!: ProjectResponseDto[];
}

export class RotatedKeyResponseDto {
  @Expose() projectId!: string;
  @Expose() ingestKey!: string;
}

class IngestionStatusDto {
  @Expose() pendingBatches!: number;
  @Expose() failedBatches!: number;
  @Expose() oldestPendingSeconds!: number | null;
}

export class RecentEventsResponseDto {
  @Expose() @Type(() => EventResponseDto) events!: EventResponseDto[];
  @Expose() @Type(() => IngestionStatusDto) ingestion!: IngestionStatusDto;
}
