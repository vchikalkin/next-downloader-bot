import pg from 'pg';
import { env } from '@/config/env';
import { logger } from '@/utils/logger';

const { Pool } = pg;

function sslOption(url: string): pg.ConnectionConfig['ssl'] {
  if (url.includes('sslmode=disable')) {
    return undefined;
  }

  if (url.includes('sslmode=require') || url.includes('aivencloud.com')) {
    return { rejectUnauthorized: true };
  }

  return undefined;
}

export const pool = new Pool({
  connectionString: env.DATABASE_URL,
  connectionTimeoutMillis: 5_000,
  max: 4,
  ssl: sslOption(env.DATABASE_URL),
});

pool.on('error', (error) => {
  logger.error(error);
});

export function databaseUnavailableError(cause: unknown): Error {
  const error = new Error('database unavailable');

  error.name = 'DatabaseUnavailableError';
  error.cause = cause;

  return error;
}

export function isDatabaseUnavailableError(error: unknown): boolean {
  return error instanceof Error && error.name === 'DatabaseUnavailableError';
}

export function sentryError(error: unknown): unknown {
  if (error instanceof Error && error.cause) {
    return error.cause;
  }

  return error;
}

export async function query<T extends pg.QueryResultRow>(
  text: string,
  values: unknown[] = [],
): Promise<pg.QueryResult<T>> {
  try {
    return await pool.query<T>(text, values);
  } catch (error) {
    throw databaseUnavailableError(error);
  }
}

export async function migrate(): Promise<void> {
  await query(`
    CREATE TABLE IF NOT EXISTS users (
      telegram_id BIGINT PRIMARY KEY,
      username TEXT,
      trial_used_at TIMESTAMPTZ,
      plus_until TIMESTAMPTZ,
      plus_kind TEXT,
      monthly_charge_id TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `);
  await query(`
    CREATE TABLE IF NOT EXISTS payments (
      telegram_payment_charge_id TEXT PRIMARY KEY,
      telegram_id BIGINT NOT NULL,
      payload TEXT NOT NULL,
      amount INTEGER NOT NULL,
      currency TEXT NOT NULL,
      kind TEXT NOT NULL,
      status TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `);
  await query(`
    CREATE TABLE IF NOT EXISTS admin_grants (
      id BIGSERIAL PRIMARY KEY,
      admin_id BIGINT NOT NULL,
      telegram_id BIGINT NOT NULL,
      plus_until TIMESTAMPTZ NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `);
  await query('CREATE INDEX IF NOT EXISTS users_plus_until_idx ON users (plus_until)');
  await query('CREATE INDEX IF NOT EXISTS payments_created_at_idx ON payments (created_at)');
}

export async function closeDb(): Promise<void> {
  await pool.end();
}
