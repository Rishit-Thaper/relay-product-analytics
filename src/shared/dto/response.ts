import { Expose, Transform, plainToInstance } from 'class-transformer';

export function response<T>(dto: new () => T, value: object): T {
  return plainToInstance(dto, value, { excludeExtraneousValues: true });
}

export class EventResponseDto {
  @Expose() eventId!: string;
  @Expose() name!: string;
  @Expose() actorId!: string;
  @Expose() occurredAt!: string | Date;
  @Expose() receivedAt!: string | Date;
  @Expose() @Transform(({ obj }) => obj.properties) properties!: Record<string, unknown>;
}
