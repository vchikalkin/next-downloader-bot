import * as sentry from '@sentry/node';
import { ADMIN_GRANT_DAYS, type PlanName, TRIAL_DAYS } from '@/constants/limits';
import { logger } from '@/utils/logger';
import { redis } from '@/utils/redis';
import { isRedisReady } from '@/utils/redis-ready';
import { addUtcDays, laterDate, stackedUntil } from './dates';
import { query } from './db';
import {
  decodeUserCache,
  encodeUserCache,
  isPlusActive,
  readCacheRaw,
  TTL_USER_SECONDS,
  userCacheKey,
  withUserCacheTimeout,
} from './user-cache';

export interface UserPlus {
  monthlyChargeId: string | null;
  plan: PlanName;
  plusKind: string | null;
  plusUntil: Date | null;
  telegramId: number;
  trialUsed: boolean;
}

interface UserRow {
  monthly_charge_id: string | null;
  plus_kind: string | null;
  plus_until: Date | null;
  telegram_id: string;
  trial_used_at: Date | null;
}

interface UserFields {
  monthlyChargeId: string | null;
  plusKind: string | null;
  plusUntil: Date | null;
  telegramId: number;
  trialUsed: boolean;
}

function toUser(row: UserRow): UserPlus {
  return userFromFields({
    monthlyChargeId: row.monthly_charge_id,
    plusKind: row.plus_kind,
    plusUntil: row.plus_until ? new Date(row.plus_until) : null,
    telegramId: Number(row.telegram_id),
    trialUsed: row.trial_used_at !== null,
  });
}

function userFromFields(fields: UserFields): UserPlus {
  const isActive = isPlusActive(fields.plusUntil);

  return {
    monthlyChargeId: fields.monthlyChargeId,
    plan: isActive ? 'plus' : 'free',
    plusKind: isActive ? fields.plusKind : null,
    plusUntil: fields.plusUntil,
    telegramId: fields.telegramId,
    trialUsed: fields.trialUsed,
  };
}

function canUseUserCache(): boolean {
  return isRedisReady(redis.status);
}

async function readUserRow(telegramId: number): Promise<UserPlus | null> {
  const result = await query<UserRow>(
    `
      SELECT telegram_id, plus_until, plus_kind, monthly_charge_id, trial_used_at
      FROM users
      WHERE telegram_id = $1
    `,
    [telegramId],
  );
  const row = result.rows[0];

  return row ? toUser(row) : null;
}

async function readUserCache(telegramId: number): Promise<UserPlus | null | undefined> {
  if (!canUseUserCache()) {
    return undefined;
  }

  const raw = await withUserCacheTimeout(
    readCacheRaw(() => redis.get(userCacheKey(telegramId))),
    undefined,
  );

  if (raw === undefined || raw === null) {
    return undefined;
  }

  const cached = decodeUserCache(raw);

  if (cached === undefined) {
    return undefined;
  }

  if (cached === null) {
    return null;
  }

  return userFromFields({
    monthlyChargeId: cached.monthlyChargeId,
    plusKind: cached.plusKind,
    plusUntil: cached.plusUntil ? new Date(cached.plusUntil) : null,
    telegramId,
    trialUsed: cached.trialUsed,
  });
}

async function writeUserCache(telegramId: number, user: UserPlus | null): Promise<void> {
  if (!canUseUserCache()) {
    return;
  }

  try {
    const wrote = await withUserCacheTimeout(
      redis.set(userCacheKey(telegramId), encodeUserCache(user), 'EX', TTL_USER_SECONDS),
      null,
    );

    if (wrote !== 'OK') {
      throw new Error('user cache set timed out');
    }
  } catch (error) {
    logger.error(error);
    sentry.captureException(error);
  }
}

async function dropUserCache(telegramId: number): Promise<void> {
  if (!canUseUserCache()) {
    return;
  }

  try {
    const isDropped = await withUserCacheTimeout(
      redis.del(userCacheKey(telegramId)).then(() => true),
      false,
    );

    if (!isDropped) {
      throw new Error('user cache delete timed out');
    }
  } catch (error) {
    logger.error(error);
    sentry.captureException(error);
  }
}

export async function upsertUser(telegramId: number, username?: string): Promise<UserPlus> {
  const result = await query<UserRow>(
    `
      INSERT INTO users (telegram_id, username)
      VALUES ($1, $2)
      ON CONFLICT (telegram_id) DO UPDATE
        SET username = COALESCE(EXCLUDED.username, users.username),
            updated_at = now()
      RETURNING telegram_id, plus_until, plus_kind, monthly_charge_id, trial_used_at
    `,
    [telegramId, username ?? null],
  );
  const row = result.rows[0];

  if (!row) {
    throw new Error('user upsert failed');
  }

  await dropUserCache(telegramId);

  return toUser(row);
}

/** Postgres row. Payments must not use a cached Plus flag or monthly charge id. */
export async function getUserFromDb(telegramId: number): Promise<UserPlus | null> {
  return readUserRow(telegramId);
}

export async function getUser(telegramId: number): Promise<UserPlus | null> {
  const cached = await readUserCache(telegramId);

  if (cached !== undefined) {
    return cached;
  }

  const user = await readUserRow(telegramId);

  // shortcut: a concurrent fill can rewrite a stale row after DEL; TTL 5 min clears it.
  await writeUserCache(telegramId, user);

  return user;
}

export async function planFor(telegramId: number | undefined): Promise<PlanName> {
  if (!telegramId) {
    return 'free';
  }

  const user = await getUser(telegramId);

  return user?.plan ?? 'free';
}

export async function startTrial(telegramId: number): Promise<UserPlus> {
  const until = addUtcDays(new Date(), TRIAL_DAYS);
  const result = await query<UserRow>(
    `
      UPDATE users
      SET trial_used_at = now(),
          plus_until = $2,
          plus_kind = 'trial',
          monthly_charge_id = NULL,
          updated_at = now()
      WHERE telegram_id = $1
        AND trial_used_at IS NULL
        AND (plus_until IS NULL OR plus_until <= now())
      RETURNING telegram_id, plus_until, plus_kind, monthly_charge_id, trial_used_at
    `,
    [telegramId, until],
  );
  const row = result.rows[0];

  if (!row) {
    throw new Error('trial unavailable');
  }

  await dropUserCache(telegramId);

  return toUser(row);
}

export async function grantPlusUntil(
  telegramId: number,
  plusUntil: Date,
  kind: string,
  monthlyChargeId: string | null,
): Promise<UserPlus> {
  await upsertUser(telegramId);
  const result = await query<UserRow>(
    `
      UPDATE users
      SET plus_until = $2,
          plus_kind = $3,
          monthly_charge_id = $4,
          updated_at = now()
      WHERE telegram_id = $1
      RETURNING telegram_id, plus_until, plus_kind, monthly_charge_id, trial_used_at
    `,
    [telegramId, plusUntil, kind, monthlyChargeId],
  );
  const row = result.rows[0];

  if (!row) {
    throw new Error('plus grant failed');
  }

  await dropUserCache(telegramId);

  return toUser(row);
}

export function monthlyUntil(expirationUnix: number | undefined, now = new Date()): Date {
  if (expirationUnix && expirationUnix * 1000 > now.getTime()) {
    return new Date(expirationUnix * 1000);
  }

  return addUtcDays(now, 30);
}

export async function applyPaidPlus(
  telegramId: number,
  months: number,
  monthlyChargeId: string | null,
  expirationUnix?: number,
): Promise<UserPlus> {
  const user = await upsertUser(telegramId);
  const now = new Date();

  if (months === 1) {
    const until = laterDate(user.plusUntil && user.plusUntil > now ? user.plusUntil : now, monthlyUntil(expirationUnix, now));

    return grantPlusUntil(telegramId, until, 'month', monthlyChargeId);
  }

  const base = user.plusKind === 'trial' ? now : user.plusUntil;

  return grantPlusUntil(telegramId, stackedUntil(base, months, now), `prepaid-${String(months)}`, null);
}

export async function adminGrant(
  adminId: number,
  telegramId: number,
  username?: string,
): Promise<UserPlus> {
  const user = await upsertUser(telegramId, username);
  const now = new Date();
  const start = user.plusUntil && user.plusUntil.getTime() > now.getTime() ? user.plusUntil : now;
  const until = addUtcDays(start, ADMIN_GRANT_DAYS);
  const granted = await grantPlusUntil(telegramId, until, 'admin', user.monthlyChargeId);

  await query(
    'INSERT INTO admin_grants (admin_id, telegram_id, plus_until) VALUES ($1, $2, $3)',
    [adminId, telegramId, until],
  );

  return granted;
}

export interface UserListItem {
  plusUntil: Date | null;
  telegramId: number;
  username: string | null;
}

export interface AdminUserDetail {
  createdAt: Date;
  monthlyRenew: boolean;
  plusKind: string | null;
  plusUntil: Date | null;
  telegramId: number;
  trialUsedAt: Date | null;
  username: string | null;
}

export interface UserPayment {
  amount: number;
  createdAt: Date;
  kind: string;
  status: string;
}

export async function countUsers(): Promise<number> {
  const result = await query<{ count: string }>('SELECT count(*) AS count FROM users');

  return Number(result.rows[0]?.count ?? 0);
}

export async function listUsers(limit: number, offset: number): Promise<UserListItem[]> {
  const result = await query<{
    plus_until: Date | null;
    telegram_id: string;
    username: string | null;
  }>(
    `
      SELECT telegram_id, username, plus_until
      FROM users
      ORDER BY telegram_id
      LIMIT $1 OFFSET $2
    `,
    [limit, offset],
  );

  return result.rows.map((row) => {
    return {
      plusUntil: row.plus_until ? new Date(row.plus_until) : null,
      telegramId: Number(row.telegram_id),
      username: row.username,
    };
  });
}

export async function getAdminUser(telegramId: number): Promise<AdminUserDetail | null> {
  const result = await query<{
    created_at: Date;
    monthly_charge_id: string | null;
    plus_kind: string | null;
    plus_until: Date | null;
    telegram_id: string;
    trial_used_at: Date | null;
    username: string | null;
  }>(
    `
      SELECT telegram_id, username, plus_until, plus_kind, monthly_charge_id, trial_used_at, created_at
      FROM users
      WHERE telegram_id = $1
    `,
    [telegramId],
  );
  const row = result.rows[0];

  if (!row) {
    return null;
  }

  return {
    createdAt: new Date(row.created_at),
    monthlyRenew: row.monthly_charge_id !== null,
    plusKind: row.plus_kind,
    plusUntil: row.plus_until ? new Date(row.plus_until) : null,
    telegramId: Number(row.telegram_id),
    trialUsedAt: row.trial_used_at ? new Date(row.trial_used_at) : null,
    username: row.username,
  };
}

export async function countUserGrants(telegramId: number): Promise<number> {
  const result = await query<{ count: string }>(
    'SELECT count(*) AS count FROM admin_grants WHERE telegram_id = $1',
    [telegramId],
  );

  return Number(result.rows[0]?.count ?? 0);
}

export async function listUserPayments(telegramId: number): Promise<UserPayment[]> {
  const result = await query<{
    amount: number;
    created_at: Date;
    kind: string;
    status: string;
  }>(
    `
      SELECT amount, kind, status, created_at
      FROM payments
      WHERE telegram_id = $1
      ORDER BY created_at DESC
      LIMIT 5
    `,
    [telegramId],
  );

  return result.rows.map((row) => {
    return {
      amount: row.amount,
      createdAt: new Date(row.created_at),
      kind: row.kind,
      status: row.status,
    };
  });
}

export async function stats(): Promise<{
  adminGrants: number;
  payments: number;
  paymentsStars: number;
  plusNow: number;
  trials: number;
  users: number;
}> {
  const result = await query<{
    admin_grants: string;
    payments: string;
    payments_stars: string;
    plus_now: string;
    trials: string;
    users: string;
  }>(`
    SELECT
      (SELECT count(*) FROM users) AS users,
      (SELECT count(*) FROM users WHERE plus_until > now()) AS plus_now,
      (SELECT count(*) FROM users WHERE trial_used_at IS NOT NULL) AS trials,
      (SELECT count(*) FROM payments WHERE status = 'paid') AS payments,
      (SELECT COALESCE(sum(amount), 0) FROM payments WHERE status = 'paid') AS payments_stars,
      (SELECT count(*) FROM admin_grants) AS admin_grants
  `);
  const row = result.rows[0];

  return {
    adminGrants: Number(row?.admin_grants ?? 0),
    payments: Number(row?.payments ?? 0),
    paymentsStars: Number(row?.payments_stars ?? 0),
    plusNow: Number(row?.plus_now ?? 0),
    trials: Number(row?.trials ?? 0),
    users: Number(row?.users ?? 0),
  };
}
