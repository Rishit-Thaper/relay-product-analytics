import { UnauthorizedException } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';

export function token(prefix: 'ses' | 'ing') {
  return `${prefix}_${randomBytes(32).toString('base64url')}`;
}

export function tokenHash(value: string) {
  return createHash('sha256').update(value).digest('hex');
}

export function bearerHash(header: string | undefined, prefix: 'ses' | 'ing') {
  const value = /^Bearer ([a-z]+_[A-Za-z0-9_-]{43})$/i.exec(header ?? '')?.[1];
  if (!value?.startsWith(`${prefix}_`)) throw new UnauthorizedException();
  return tokenHash(value);
}
