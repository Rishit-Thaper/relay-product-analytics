import { UnauthorizedException } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';

type OpaqueTokenPrefix = 'ses' | 'ing' | 'ref';

export function token(prefix: OpaqueTokenPrefix) {
  return `${prefix}_${randomBytes(32).toString('base64url')}`;
}

export function tokenHash(value: string) {
  return createHash('sha256').update(value).digest('hex');
}

export function bearerToken(header?: string) {
  const value = /^Bearer (\S+)$/i.exec(header ?? '')?.[1];
  if (!value) throw new UnauthorizedException();
  return value;
}

export function bearerHash(header: string | undefined, prefix: OpaqueTokenPrefix) {
  const value = bearerToken(header);
  if (!new RegExp(`^${prefix}_[A-Za-z0-9_-]{43}$`).test(value)) throw new UnauthorizedException();
  return tokenHash(value);
}
