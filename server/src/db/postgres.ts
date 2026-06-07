// AI-assisted (Copilot): singleton pg Pool + ACID transaction helper.
// Human override: withTransaction guarantees BEGIN/COMMIT/ROLLBACK around the
//                 all-or-nothing payout write (RFC §3.2).
import pg from 'pg';
import { config } from '../config/index.js';

const { Pool } = pg;

export const pool = new Pool({ connectionString: config.DATABASE_URL });

export type PoolClient = pg.PoolClient;

/**
 * Run `fn` inside a single ACID transaction. Commits on success, rolls back on
 * any thrown error. Used for the 100-row distribution write so a partial payout
 * can never corrupt wallet balances.
 */
export async function withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function closePool(): Promise<void> {
  await pool.end();
}
