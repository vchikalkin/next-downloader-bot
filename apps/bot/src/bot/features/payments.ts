import { Composer } from 'grammy';
import * as sentry from '@sentry/node';
import { DONATE_THANKS, PAY_FAILED_REFUND, PLUS_ACTIVATED, PLUS_TARIFF_OFF } from '@/constants/i18n';
import { getUserFromDb } from '@/plus/access';
import { parsePayload, plusCheckoutOk } from '@/plus/catalog';
import { formatPlusDate } from '@/plus/dates';
import { sentryError } from '@/plus/db';
import { deliverPaidPlus, getPaymentStatus, markRefunded, recordPayment } from '@/plus/payments';
import { shouldRefundFailedPlus } from '@/plus/refund-failed';
import { getTariff } from '@/plus/tariffs';
import type { Context } from '../context';
import { logHandle } from '../helpers/logging';
import { clearPlusUi } from './plus';
import { replyPlusError } from './plus-reply';

const composer = new Composer<Context>();

interface RenewalFlags {
  is_first_recurring?: true;
  is_recurring?: true;
}

function renewalState(payment: RenewalFlags): boolean | undefined {
  if (payment.is_first_recurring) {
    return false;
  }

  if (payment.is_recurring) {
    return true;
  }

  return undefined;
}

async function checkoutOk(
  payload: string,
  amount: number,
  telegramId: number,
  isRenewal?: boolean,
): Promise<'donate' | 'off' | 'ok' | 'reject'> {
  const parsed = parsePayload(payload);

  if (!parsed) {
    return 'reject';
  }

  if (parsed.kind === 'donate') {
    return parsed.amount === amount ? 'donate' : 'reject';
  }

  const [tariff, user] = await Promise.all([getTariff(parsed.period), getUserFromDb(telegramId)]);
  const isOk = plusCheckoutOk({
    amount,
    isRenewal,
    monthlyChargeId: user?.monthlyChargeId ?? null,
    payload,
    tariff,
  });

  if (isOk) {
    return 'ok';
  }

  return tariff && !tariff.enabled ? 'off' : 'reject';
}

composer.on('pre_checkout_query', logHandle('pre-checkout'), async (ctx) => {
  const payload = ctx.preCheckoutQuery.invoice_payload;

  try {
    const result = await checkoutOk(payload, ctx.preCheckoutQuery.total_amount, ctx.from.id);
    const isCheckoutOk = ctx.preCheckoutQuery.currency === 'XTR' && (result === 'ok' || result === 'donate');

    if (!isCheckoutOk) {
      await ctx.answerPreCheckoutQuery(false, ctx.t(result === 'off' ? PLUS_TARIFF_OFF : 'err-generic'));

      return;
    }

    await ctx.answerPreCheckoutQuery(true);
  } catch (error) {
    sentry.captureException(sentryError(error));
    await ctx.answerPreCheckoutQuery(false, ctx.t('err-generic'));
  }
});

composer.on('message:successful_payment', logHandle('successful-payment'), async (ctx) => {
  const payment = ctx.message.successful_payment;
  const parsed = parsePayload(payment.invoice_payload);
  const telegramId = ctx.from.id;

  if (!parsed || payment.currency !== 'XTR') {
    return;
  }

  let isGranted = false;

  try {
    const checkout = await checkoutOk(
      payment.invoice_payload,
      payment.total_amount,
      telegramId,
      renewalState(payment),
    );
    const recorded = await recordPayment({
      amount: payment.total_amount,
      chargeId: payment.telegram_payment_charge_id,
      currency: payment.currency,
      kind: parsed.kind,
      payload: payment.invoice_payload,
      telegramId,
    });

    if (checkout !== 'ok' && checkout !== 'donate') {
      if (parsed.kind === 'plus') {
        const status =
          recorded === 'inserted'
            ? 'paid'
            : await getPaymentStatus(payment.telegram_payment_charge_id);

        if (shouldRefundFailedPlus(recorded, status)) {
          await ctx.api.refundStarPayment(telegramId, payment.telegram_payment_charge_id);
          await markRefunded(payment.telegram_payment_charge_id);
        }

        await clearPlusUi(ctx, telegramId);
        await ctx.reply(ctx.t(checkout === 'off' ? PLUS_TARIFF_OFF : PAY_FAILED_REFUND));
      }

      return;
    }

    if (parsed.kind === 'donate') {
      await ctx.reply(ctx.t(DONATE_THANKS));

      return;
    }

    if (recorded === 'duplicate') {
      const status = await getPaymentStatus(payment.telegram_payment_charge_id);
      const user = await getUserFromDb(telegramId);

      if (status === 'refunded') {
        await ctx.reply(ctx.t(PAY_FAILED_REFUND));

        return;
      }

      if (user?.plan === 'plus' && user.plusUntil) {
        await clearPlusUi(ctx, telegramId);
        await ctx.reply(ctx.t(PLUS_ACTIVATED, { date: formatPlusDate(user.plusUntil) }));

        return;
      }
    }

    const until = await deliverPaidPlus({
      api: ctx.api,
      chargeId: payment.telegram_payment_charge_id,
      expirationUnix: payment.subscription_expiration_date,
      payload: payment.invoice_payload,
      telegramId,
    });

    isGranted = true;
    await clearPlusUi(ctx, telegramId);
    await ctx.reply(ctx.t(PLUS_ACTIVATED, { date: formatPlusDate(until) }));
  } catch (error) {
    sentry.captureException(sentryError(error));

    if (parsed.kind === 'plus' && !isGranted) {
      try {
        await ctx.api.refundStarPayment(telegramId, payment.telegram_payment_charge_id);
        await markRefunded(payment.telegram_payment_charge_id);
        await clearPlusUi(ctx, telegramId);
        await ctx.reply(ctx.t(PAY_FAILED_REFUND));

        return;
      } catch (refundError) {
        sentry.captureException(refundError);
      }
    }

    await replyPlusError(ctx, error);
  }
});

export { composer as payments };
