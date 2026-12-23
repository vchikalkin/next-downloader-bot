import type { Api } from 'grammy';
import { applyPaidPlus, getUserFromDb } from './access';
import { parsePayload } from './catalog';
import { query } from './db';

interface RecordPaymentInput {
  amount: number;
  chargeId: string;
  currency: string;
  kind: string;
  payload: string;
  telegramId: number;
}

export async function recordPayment(input: RecordPaymentInput): Promise<'duplicate' | 'inserted'> {
  const result = await query(
    `
      INSERT INTO payments (
        telegram_payment_charge_id, telegram_id, payload, amount, currency, kind, status
      )
      VALUES ($1, $2, $3, $4, $5, $6, 'paid')
      ON CONFLICT (telegram_payment_charge_id) DO NOTHING
      RETURNING telegram_payment_charge_id
    `,
    [input.chargeId, input.telegramId, input.payload, input.amount, input.currency, input.kind],
  );

  return result.rowCount === 1 ? 'inserted' : 'duplicate';
}

export async function getPaymentStatus(chargeId: string): Promise<string | null> {
  const result = await query<{ status: string }>(
    'SELECT status FROM payments WHERE telegram_payment_charge_id = $1',
    [chargeId],
  );

  return result.rows[0]?.status ?? null;
}

export async function markRefunded(chargeId: string): Promise<void> {
  await query(`UPDATE payments SET status = 'refunded' WHERE telegram_payment_charge_id = $1`, [
    chargeId,
  ]);
}

interface DeliverPaidPlusInput {
  api: Api;
  chargeId: string;
  expirationUnix?: number;
  payload: string;
  telegramId: number;
}

export async function deliverPaidPlus(input: DeliverPaidPlusInput): Promise<Date> {
  const parsed = parsePayload(input.payload);

  if (parsed?.kind !== 'plus') {
    throw new Error('not a plus payment');
  }

  const user = await getUserFromDb(input.telegramId);

  if (parsed.months !== 1 && user?.monthlyChargeId) {
    await input.api.editUserStarSubscription(input.telegramId, user.monthlyChargeId, true);
  }

  const granted = await applyPaidPlus(
    input.telegramId,
    parsed.months,
    parsed.months === 1 ? input.chargeId : null,
    input.expirationUnix,
  );

  if (!granted.plusUntil) {
    throw new Error('plus grant failed');
  }

  return granted.plusUntil;
}
