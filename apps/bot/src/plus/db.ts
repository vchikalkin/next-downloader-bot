import pg from 'pg';
import { env } from '@/config/env';
import { logger } from '@/utils/logger';
import { retry } from '@/utils/retry';
import { defaultPlusPrices } from './catalog';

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

export function isTransientDatabaseConnectError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  const code =
    error && typeof error === 'object' && 'code' in error && typeof error.code === 'string'
      ? error.code
      : '';

  return (
    /connection timeout|timeout expired|timeout exceeded when trying to connect|ECONNRESET|ECONNREFUSED|ETIMEDOUT|EPIPE|connection terminated unexpectedly|server closed the connection/iu.test(
      message,
    ) || ['ECONNRESET', 'ECONNREFUSED', 'ETIMEDOUT', 'EPIPE'].includes(code)
  );
}

export async function query<T extends pg.QueryResultRow>(
  text: string,
  values: unknown[] = [],
): Promise<pg.QueryResult<T>> {
  try {
    return await retry(() => pool.query<T>(text, values), {
      delayMs: 250,
      retries: 2,
      retryCondition: isTransientDatabaseConnectError,
    });
  } catch (error) {
    throw databaseUnavailableError(error);
  }
}

async function migrateQuery(text: string): Promise<void> {
  try {
    await retry(
      async () => {
        const client = await pool.connect();

        try {
          await client.query(text);
        } finally {
          // ponytail: pg 8.23.1 on Node 26 can stall a reused connection after these IF NOT EXISTS statements.
          client.release(true);
        }
      },
      {
        delayMs: 250,
        retries: 2,
        retryCondition: isTransientDatabaseConnectError,
      },
    );
  } catch (error) {
    throw databaseUnavailableError(error);
  }
}

export async function migrate(): Promise<void> {
  await migrateQuery(`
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
  await migrateQuery(`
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
  await migrateQuery(`
    CREATE TABLE IF NOT EXISTS admin_grants (
      id BIGSERIAL PRIMARY KEY,
      admin_id BIGINT NOT NULL,
      telegram_id BIGINT NOT NULL,
      plus_until TIMESTAMPTZ NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `);
  await migrateQuery(`
    CREATE TABLE IF NOT EXISTS plus_tariffs (
      period TEXT PRIMARY KEY,
      stars INTEGER NOT NULL CHECK (stars >= 1 AND stars <= 10000),
      enabled BOOLEAN NOT NULL DEFAULT true,
      sort SMALLINT NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `);
  await migrateQuery(`
    INSERT INTO plus_tariffs (period, stars, enabled, sort)
    VALUES
      ('1', ${String(defaultPlusPrices['1'])}, true, 1),
      ('3', ${String(defaultPlusPrices['3'])}, true, 2),
      ('6', ${String(defaultPlusPrices['6'])}, true, 3),
      ('12', ${String(defaultPlusPrices['12'])}, true, 4)
    ON CONFLICT (period) DO NOTHING
  `);
  await migrateQuery('CREATE INDEX IF NOT EXISTS users_plus_until_idx ON users (plus_until)');
  await migrateQuery('CREATE INDEX IF NOT EXISTS payments_created_at_idx ON payments (created_at)');
}

export async function closeDb(): Promise<void> {
  await pool.end();
}
