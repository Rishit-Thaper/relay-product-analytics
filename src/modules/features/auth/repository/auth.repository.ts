import { Injectable } from '@nestjs/common';
import type { Pool, PoolClient } from 'pg';
import { Database } from '../../../../database/database.module';

@Injectable()
export class AuthRepository {
  constructor(private readonly db: Database) {}

  async createAccount(client: PoolClient, email: string, passwordHash: string) {
    const result = await client.query<{ id: string }>(
      `INSERT INTO accounts (email, password_hash) VALUES ($1, $2)
       ON CONFLICT (email) DO NOTHING RETURNING id`, [email, passwordHash],
    );
    return result.rows[0];
  }

  async findAccount(email: string) {
    const result = await this.db.pool.query<{ id: string; password_hash: string }>(
      'SELECT id, password_hash FROM accounts WHERE email = $1', [email],
    );
    return result.rows[0];
  }

  async insertSession(tokenHash: string, accountId: string, client: PoolClient | Pool = this.db.pool) {
    await client.query(
      `INSERT INTO sessions (token_hash, account_id, expires_at)
       VALUES ($1, $2, now() + interval '24 hours')`, [tokenHash, accountId],
    );
  }

  async findSessionAccount(tokenHash: string) {
    const result = await this.db.pool.query<{ account_id: string }>(
      'SELECT account_id FROM sessions WHERE token_hash = $1 AND expires_at > now()', [tokenHash],
    );
    return result.rows[0]?.account_id;
  }
}
