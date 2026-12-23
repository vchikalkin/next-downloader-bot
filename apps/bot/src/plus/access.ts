import { ADMIN_GRANT_DAYS, type PlanName, TRIAL_DAYS } from '@/constants/limits';
import { addUtcDays, laterDate, stackedUntil } from './dates';
import { query } from './db';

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

function toUser(row: UserRow): UserPlus {
  const plusUntil = row.plus_until ? new Date(row.plus_until) : null;
  const isActive = plusUntil !== null && plusUntil.getTime() > Date.now();

  return {
    monthlyChargeId: row.monthly_charge_id,
    plan: isActive ? 'plus' : 'free',
    plusKind: isActive ? row.plus_kind : null,
    plusUntil,
    telegramId: Number(row.telegram_id),
    trialUsed: row.trial_used_at !== null,
  };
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

  return toUser(row);
}

export async function getUser(telegramId: number): Promise<UserPlus | null> {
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
