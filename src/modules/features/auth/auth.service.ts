import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { Database } from '../../../database/database.module';
import { bearerHash, token, tokenHash } from '../../../shared/auth/tokens';
import type { CredentialsDto } from './dto/credentials.dto';
import { AuthRepository } from './repository/auth.repository';

function deriveKey(password: string, salt: string) {
  return new Promise<Buffer>((resolve, reject) => scrypt(password, salt, 64, (error, key) => {
    if (error) reject(error);
    else resolve(key);
  }));
}

@Injectable()
export class AuthService {
  constructor(private readonly db: Database, private readonly repository: AuthRepository) {}

  async register({ email, password }: CredentialsDto) {
    const salt = randomBytes(16).toString('hex');
    const key = await deriveKey(password, salt);
    return this.db.transaction(async client => {
      const account = await this.repository.createAccount(client, email, `${salt}:${key.toString('hex')}`);
      if (!account) throw new ConflictException('An account with that email already exists');

      const session = token('ses');
      await this.repository.insertSession(tokenHash(session), account.id, client);
      return { accountId: account.id, sessionToken: session };
    });
  }

  async signIn({ email, password }: CredentialsDto) {
    const account = await this.repository.findAccount(email);
    const [salt, expected] = (account?.password_hash ?? `${'0'.repeat(32)}:${'0'.repeat(128)}`).split(':');
    const key = await deriveKey(password, salt);
    if (!timingSafeEqual(key, Buffer.from(expected, 'hex')) || !account) {
      throw new UnauthorizedException('Invalid email or password');
    }
    const session = token('ses');
    await this.repository.insertSession(tokenHash(session), account.id);
    return { accountId: account.id, sessionToken: session };
  }

  async accountId(authorization?: string) {
    const id = await this.repository.findSessionAccount(bearerHash(authorization, 'ses'));
    if (!id) throw new UnauthorizedException();
    return id;
  }
}
