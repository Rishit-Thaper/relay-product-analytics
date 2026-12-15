import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { isUUID } from 'class-validator';
import { randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import type { PoolClient } from 'pg';
import { Database } from '../../../database/database.module';
import { bearerHash, bearerToken, token, tokenHash } from '../../../shared/auth/tokens';
import { ACCESS_TOKEN_SECONDS, REFRESH_SESSION_SECONDS } from './auth.config';
import type { CredentialsDto } from './dto/credentials.dto';
import { AuthRepository } from './repository/auth.repository';

type AccessClaims = { sub: string; sid: string };

function deriveKey(password: string, salt: string) {
  return new Promise<Buffer>((resolve, reject) => scrypt(password, salt, 64, (error, key) => {
    if (error) reject(error);
    else resolve(key);
  }));
}

@Injectable()
export class AuthService {
  constructor(
    private readonly db: Database,
    private readonly repository: AuthRepository,
    private readonly jwt: JwtService,
  ) {}

  private async issueTokens(client: PoolClient, accountId: string, sessionId: string, refreshExpiresIn: number) {
    const refreshToken = token('ref');
    await this.repository.insertRefreshToken(client, tokenHash(refreshToken), sessionId);

    const expiresIn = Math.min(ACCESS_TOKEN_SECONDS, refreshExpiresIn);
    const accessToken = this.jwt.sign({ sub: accountId, sid: sessionId }, { expiresIn, jwtid: randomUUID() });
    return { accountId, accessToken, refreshToken, expiresIn, refreshExpiresIn, sessionToken: accessToken };
  }

  private async createSession(client: PoolClient, accountId: string) {
    const id = await this.repository.createRefreshSession(client, accountId);
    return this.issueTokens(client, accountId, id, REFRESH_SESSION_SECONDS);
  }

  async register({ email, password }: CredentialsDto) {
    const salt = randomBytes(16).toString('hex');
    const key = await deriveKey(password, salt);
    return this.db.transaction(async client => {
      const account = await this.repository.createAccount(client, email, `${salt}:${key.toString('hex')}`);
      if (!account) throw new ConflictException('An account with that email already exists');
      return this.createSession(client, account.id);
    });
  }

  async signIn({ email, password }: CredentialsDto) {
    const account = await this.repository.findAccount(email);
    const [salt, expected] = (account?.password_hash ?? `${'0'.repeat(32)}:${'0'.repeat(128)}`).split(':');
    const key = await deriveKey(password, salt);
    if (!timingSafeEqual(key, Buffer.from(expected, 'hex')) || !account) {
      throw new UnauthorizedException('Invalid email or password');
    }
    return this.db.transaction(client => this.createSession(client, account.id));
  }

  async refresh(authorization?: string) {
    const hash = bearerHash(authorization, 'ref');
    const result = await this.db.transaction(async client => {
      const sessionId = await this.repository.lockRefreshSession(client, hash);
      if (!sessionId) return { kind: 'invalid' } as const;

      // Read token state after taking the family lock so a concurrent rotation is visible.
      const current = await this.repository.readRefreshToken(client, hash);
      if (!current || current.remaining < 1) return { kind: 'invalid' } as const;
      if (current.used) {
        if (current.recently_used) return { kind: 'concurrent' } as const;
        await this.repository.revokeSession(client, sessionId);
        return { kind: 'invalid' } as const;
      }

      await this.repository.markUsed(client, hash);
      const tokens = await this.issueTokens(client, current.account_id, sessionId, current.remaining);
      return { kind: 'success', tokens } as const;
    });

    if (result.kind === 'success') return result.tokens;
    if (result.kind === 'concurrent') {
      throw new ConflictException({ code: 'REFRESH_ALREADY_ROTATED', message: 'Refresh token was already rotated' });
    }
    throw new UnauthorizedException();
  }

  async signOut(authorization?: string) {
    const value = bearerToken(authorization);
    if (value.startsWith('ses_')) {
      await this.repository.deleteLegacySession(bearerHash(authorization, 'ses'));
    } else {
      const hash = bearerHash(authorization, 'ref');
      await this.db.transaction(async client => {
        const id = await this.repository.lockRefreshSession(client, hash);
        if (id) await this.repository.revokeSession(client, id);
      });
    }
    return { signedOut: true };
  }

  async accountId(authorization?: string) {
    const value = bearerToken(authorization);
    if (value.startsWith('ses_')) {
      const account = await this.repository.findLegacySessionAccount(bearerHash(authorization, 'ses'));
      if (account) return account;
      throw new UnauthorizedException();
    }

    let claims: AccessClaims;
    try { claims = this.jwt.verify<AccessClaims>(value); }
    catch { throw new UnauthorizedException(); }

    if (isUUID(claims.sub) && isUUID(claims.sid) && await this.repository.hasLiveSession(claims.sid, claims.sub)) {
      return claims.sub;
    }
    throw new UnauthorizedException();
  }
}
