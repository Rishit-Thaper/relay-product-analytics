import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { Transform } from 'class-transformer';
import { registerDecorator, ValidationError } from 'class-validator';

export const Trim = () => Transform(({ value }) => typeof value === 'string' ? value.trim() : value);
export const DAY_MS = 86_400_000;

export function IsDatabaseText(): PropertyDecorator {
  return (target, property) => registerDecorator({
    name: 'isDatabaseText',
    target: target.constructor,
    propertyName: String(property),
    options: { message: 'Must contain valid Unicode text without null characters' },
    validator: { validate: value => typeof value === 'string' && value.isWellFormed() && !value.includes('\u0000') },
  });
}

function issues(errors: ValidationError[], parent: (string | number)[] = []): { path: (string | number)[]; message: string }[] {
  return errors.flatMap(error => {
    const key = error.property;
    const path = key === undefined ? parent : [...parent, /^\d+$/.test(key) ? Number(key) : key];
    return [
      ...Object.values(error.constraints ?? {}).map(message => ({ path, message })),
      ...issues(error.children ?? [], path),
    ];
  });
}

export function requestValidation() {
  return new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    forbidUnknownValues: true,
    exceptionFactory: errors => new BadRequestException({ message: 'Invalid request', issues: issues(errors) }),
    transformOptions: { exposeUnsetFields: false },
  });
}
