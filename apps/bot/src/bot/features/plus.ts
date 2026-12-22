import { Composer, InlineKeyboard } from 'grammy';
import { env } from '@/config/env';
import {
  PERIOD_3,
  PERIOD_6,
  PERIOD_MONTH,
  PERIOD_YEAR,
  PLUS_ACCEPT,
  PLUS_ACTIVATED,
  PLUS_ACTIVE,
  PLUS_INVOICE_MONTH,
  PLUS_INVOICE_PREPAID,
  PLUS_INVOICE_TITLE,
  PLUS_PAY,
  PLUS_TEXT,
  TERMS_BUTTON,
  TERMS_TEXT,
  TRIAL_BUTTON,
} from '@/constants/i18n';
import { MONTH_SUBSCRIPTION_SECONDS } from '@/constants/limits';
import { startTrial, upsertUser, type UserPlus } from '@/plus/access';
import { plusPayload, type PlusPeriod, plusPrices } from '@/plus/catalog';
import { formatPlusDate } from '@/plus/dates';
import { isDatabaseUnavailableError } from '@/plus/db';
import type { Context } from '../context';
import { logHandle } from '../helpers/logging';
import { replyPlusError } from './plus-reply';

const composer = new Composer<Context>();
const feature = composer.chatType('private');

function periodButtons(ctx: Context, user: UserPlus): InlineKeyboard {
  const keyboard = new InlineKeyboard()
    .text(ctx.t(PERIOD_MONTH), 'plus:ask:1')
    .row()
    .text(ctx.t(PERIOD_3), 'plus:ask:3')
    .row()
    .text(ctx.t(PERIOD_6), 'plus:ask:6')
    .row()
    .text(ctx.t(PERIOD_YEAR), 'plus:ask:12');

  if (!user.trialUsed && user.plan !== 'plus') {
    keyboard.row().text(ctx.t(TRIAL_BUTTON), 'plus:trial');
  }

  keyboard.row().text(ctx.t(TERMS_BUTTON), 'plus:terms');

  return keyboard;
}

export async function sendPlusOffer(ctx: Context): Promise<void> {
  if (!ctx.from) {
    return;
  }

  try {
    const user = await upsertUser(ctx.from.id, ctx.from.username);
    const lines = [ctx.t(PLUS_TEXT)];

    if (user.plan === 'plus' && user.plusUntil) {
      lines.unshift(ctx.t(PLUS_ACTIVE, { date: formatPlusDate(user.plusUntil) }));
    }

    await ctx.reply(lines.join('\n\n'), { reply_markup: periodButtons(ctx, user) });
  } catch (error) {
    await replyPlusError(ctx, error);
  }
}

async function sendPrepaidInvoice(ctx: Context, period: PlusPeriod): Promise<void> {
  const months = Number(period);

  await ctx.replyWithInvoice(
    ctx.t(PLUS_INVOICE_TITLE),
    ctx.t(PLUS_INVOICE_PREPAID, { months }),
    plusPayload(period),
    'XTR',
    [{ amount: plusPrices[period], label: ctx.t(PLUS_INVOICE_TITLE) }],
    { provider_token: '', start_parameter: 'plus' },
  );
}

async function sendMonthInvoice(ctx: Context): Promise<void> {
  const link = await ctx.api.createInvoiceLink(
    ctx.t(PLUS_INVOICE_TITLE),
    ctx.t(PLUS_INVOICE_MONTH),
    plusPayload('1'),
    '',
    'XTR',
    [{ amount: plusPrices['1'], label: ctx.t(PLUS_INVOICE_TITLE) }],
    { subscription_period: MONTH_SUBSCRIPTION_SECONDS },
  );

  await ctx.reply(ctx.t(PLUS_INVOICE_MONTH), {
    reply_markup: new InlineKeyboard().url(ctx.t(PLUS_PAY, { price: plusPrices['1'] }), link),
  });
}

feature.command('plus', logHandle('command-plus'), sendPlusOffer);

feature.callbackQuery('plus:terms', logHandle('plus-terms'), async (ctx) => {
  await ctx.answerCallbackQuery();
  await ctx.reply(ctx.t('terms-text'));
});

feature.callbackQuery(/^plus:ask:([136]|12)$/u, logHandle('plus-ask'), async (ctx) => {
  await ctx.answerCallbackQuery();
  const period = ctx.match[1] as PlusPeriod;

  await ctx.reply(ctx.t(TERMS_TEXT), {
    reply_markup: new InlineKeyboard().text(ctx.t(PLUS_ACCEPT), `plus:ok:${period}`),
  });
});

feature.callbackQuery(/^plus:ok:([136]|12)$/u, logHandle('plus-ok'), async (ctx) => {
  await ctx.answerCallbackQuery();
  const period = ctx.match[1] as PlusPeriod;

  try {
    if (period === '1') {
      await sendMonthInvoice(ctx);

      return;
    }

    await sendPrepaidInvoice(ctx, period);
  } catch (error) {
    await replyPlusError(ctx, error);
  }
});

feature.callbackQuery('plus:trial', logHandle('plus-trial'), async (ctx) => {
  await ctx.answerCallbackQuery();

  try {
    await upsertUser(ctx.from.id, ctx.from.username);
    const user = await startTrial(ctx.from.id);

    if (!user.plusUntil) {
      throw new Error('trial failed');
    }

    await ctx.reply(ctx.t(PLUS_ACTIVATED, { date: formatPlusDate(user.plusUntil) }));
  } catch (error) {
    if (isDatabaseUnavailableError(error)) {
      await replyPlusError(ctx, error);

      return;
    }

    await sendPlusOffer(ctx);
  }
});

export { composer as plus };

export function isAdmin(userId: number | undefined): boolean {
  return userId === env.ADMIN_TELEGRAM_ID;
}
