import { Composer } from 'grammy';
import * as sentry from '@sentry/node';
import { DONATE_THANKS, PAY_FAILED_REFUND, PLUS_ACTIVATED } from '@/constants/i18n';
import { getUserFromDb } from '@/plus/access';
import { expectedAmount, parsePayload } from '@/plus/catalog';
import { formatPlusDate } from '@/plus/dates';
import { sentryError } from '@/plus/db';
import { deliverPaidPlus, getPaymentStatus, markRefunded, recordPayment } from '@/plus/payments';
import type { Context } from '../context';
import { logHandle } from '../helpers/logging';
import { clearPlusUi } from './plus';
import { replyPlusError } from './plus-reply';

const composer = new Composer<Context>();

composer.on('pre_checkout_query', logHandle('pre-checkout'), async (ctx) => {
  const payload = ctx.preCheckoutQuery.invoice_payload;
  const amount = expectedAmount(payload);
  const isCheckoutOk =
    ctx.preCheckoutQuery.currency === 'XTR' &&
    amount !== null &&
    ctx.preCheckoutQuery.total_amount === amount;

  if (!isCheckoutOk) {
    await ctx.answerPreCheckoutQuery(false, ctx.t('err-generic'));

    return;
  }

  await ctx.answerPreCheckoutQuery(true);
});

composer.on('message:successful_payment', logHandle('successful-payment'), async (ctx) => {
  const payment = ctx.message.successful_payment;
  const parsed = parsePayload(payment.invoice_payload);
  const telegramId = ctx.from.id;

  if (!parsed || payment.currency !== 'XTR') {
    return;
  }

  if (expectedAmount(payment.invoice_payload) !== payment.total_amount) {
    return;
  }

  let isGranted = false;

  try {
    const recorded = await recordPayment({
      amount: payment.total_amount,
      chargeId: payment.telegram_payment_charge_id,
      currency: payment.currency,
      kind: parsed.kind,
      payload: payment.invoice_payload,
      telegramId,
    });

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
