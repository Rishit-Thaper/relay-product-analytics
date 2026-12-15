import { Injectable } from '@nestjs/common';
import type { PoolClient } from 'pg';
import { Database } from '../../../../database/database.module';
import { REFRESH_SESSION_SECONDS, ROTATION_RACE_SECONDS } from '../auth.config';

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

  async createRefreshSession(client: PoolClient, accountId: string) {
    const result = await client.query<{ id: string }>(
      `INSERT INTO refresh_sessions (account_id, expires_at)
       VALUES ($1, statement_timestamp() + $2::integer * interval '1 second') RETURNING id`,
      [accountId, REFRESH_SESSION_SECONDS],
    );
    return result.rows[0].id;
  }

  async insertRefreshToken(client: PoolClient, hash: string, sessionId: string) {
    await client.query('INSERT INTO refresh_tokens (token_hash, session_id) VALUES ($1, $2)', [hash, sessionId]);
  }

  async lockRefreshSession(client: PoolClient, hash: string) {
    const result = await client.query<{ id: string }>(
      `SELECT id FROM refresh_sessions
       WHERE id = (SELECT session_id FROM refresh_tokens WHERE token_hash = $1)
       FOR UPDATE`, [hash],
    );
    return result.rows[0]?.id;
  }

  async readRefreshToken(client: PoolClient, hash: string) {
    const result = await client.query<{ account_id: string; remaining: number; used: boolean; recently_used: boolean }>(
      `SELECT session.account_id,
              floor(extract(epoch FROM (session.expires_at - statement_timestamp())))::integer AS remaining,
              refresh.used_at IS NOT NULL AS used,
              coalesce(refresh.used_at > statement_timestamp() - $2::integer * interval '1 second', false) AS recently_used
       FROM refresh_tokens refresh
       JOIN refresh_sessions session ON session.id = refresh.session_id
       WHERE refresh.token_hash = $1 AND session.revoked_at IS NULL
         AND session.expires_at > statement_timestamp()`, [hash, ROTATION_RACE_SECONDS],
    );
    return result.rows[0];
  }

  async markUsed(client: PoolClient, hash: string) {
    await client.query('UPDATE refresh_tokens SET used_at = statement_timestamp() WHERE token_hash = $1', [hash]);
  }

  async revokeSession(client: PoolClient, sessionId: string) {
    await client.query(
      'UPDATE refresh_sessions SET revoked_at = statement_timestamp() WHERE id = $1 AND revoked_at IS NULL',
      [sessionId],
    );
  }

  async hasLiveSession(sessionId: string, accountId: string) {
    const result = await this.db.pool.query(
      `SELECT 1 FROM refresh_sessions
       WHERE id = $1 AND account_id = $2 AND revoked_at IS NULL AND expires_at > statement_timestamp()`,
      [sessionId, accountId],
    );
    return Boolean(result.rowCount);
  }

  async findLegacySessionAccount(tokenHash: string) {
    const result = await this.db.pool.query<{ account_id: string }>(
      'SELECT account_id FROM sessions WHERE token_hash = $1 AND expires_at > now()', [tokenHash],
    );
    return result.rows[0]?.account_id;
  }

  async deleteLegacySession(hash: string) {
    await this.db.pool.query('DELETE FROM sessions WHERE token_hash = $1', [hash]);
  }
}
