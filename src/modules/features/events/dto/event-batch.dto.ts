import { Expose, Transform, Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsDateString, IsObject, IsString, IsUUID, Length, Matches, ValidateNested } from 'class-validator';
import { IsDatabaseText, Trim } from '../../../../shared/validation/validation';

class SubmittedEventDto {
  @IsUUID()
  eventId!: string;

  @Trim() @IsString() @Length(1, 100) @IsDatabaseText()
  name!: string;

  @Trim() @IsString() @Length(1, 200) @IsDatabaseText()
  actorId!: string;

  @IsDateString({ strict: true })
  @Matches(/^(?!0000)\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d+)?)?Z$/)
  occurredAt!: string;

  @Transform(({ obj }) => obj.properties === undefined ? {} : obj.properties)
  @IsObject()
  properties: Record<string, unknown> = {};
}

export class EventBatchDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => SubmittedEventDto)
  events!: SubmittedEventDto[];
}

export class EventAcceptanceDto {
  @Expose() accepted!: number;
}
