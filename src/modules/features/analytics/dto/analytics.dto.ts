import { Expose, Transform, Type } from 'class-transformer';
import { IsDateString, IsInt, IsString, Length, Matches, Max, Min, ValidateIf } from 'class-validator';
import { EventResponseDto } from '../../../../shared/dto/response';
import { IsDatabaseText, Trim } from '../../../../shared/validation/validation';

const UTC_DATE = /^(?!0000)\d{4}-\d{2}-\d{2}$/;

export class DateRangeDto {
  @Matches(UTC_DATE) @IsDateString({ strict: true }) from!: string;
  @Matches(UTC_DATE) @IsDateString({ strict: true }) to!: string;
}

export class TrendsQueryDto extends DateRangeDto {
  @Trim() @IsString() @Length(1, 100) @IsDatabaseText() event!: string;
}

export class FunnelQueryDto extends DateRangeDto {
  @Trim() @IsString() @Length(1, 100) @IsDatabaseText() first!: string;
  @Trim() @IsString() @Length(1, 100) @IsDatabaseText() second!: string;
  @ValidateIf((_dto, value) => value !== undefined)
  @Trim() @IsString() @Length(1, 100) @IsDatabaseText() third?: string;
  @Transform(({ value }) => typeof value === 'string' ? Number(value) : value)
  @IsInt() @Min(1) @Max(168)
  windowHours = 24;
}

export class JourneyQueryDto {
  @Trim() @IsString() @Length(1, 200) @IsDatabaseText() actor!: string;
}

class DayDto {
  @Expose() date!: string;
  @Expose() count!: number;
}

class FunnelStepDto {
  @Expose() event!: string;
  @Expose() actors!: number;
}

export class EventNamesResponseDto {
  @Expose() names!: string[];
}

export class TrendsResponseDto {
  @Expose() event!: string;
  @Expose() from!: string;
  @Expose() to!: string;
  @Expose() @Type(() => DayDto) days!: DayDto[];
}

export class FunnelResponseDto {
  @Expose() from!: string;
  @Expose() to!: string;
  @Expose() windowHours!: number;
  @Expose() @Type(() => FunnelStepDto) steps!: FunnelStepDto[];
}

export class JourneyResponseDto {
  @Expose() actorId!: string;
  @Expose() @Type(() => EventResponseDto) events!: EventResponseDto[];
  @Expose() truncated!: boolean;
}
