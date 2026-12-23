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
  PLUS_BACK,
  PLUS_INVOICE_MONTH,
  PLUS_INVOICE_PREPAID,
  PLUS_INVOICE_TITLE,
  PLUS_LEAD,
  PLUS_LINE_3,
  PLUS_LINE_6,
  PLUS_LINE_MONTH,
  PLUS_LINE_TRIAL,
  PLUS_LINE_YEAR,
  PLUS_PAY,
  PLUS_TITLE,
  TERMS_BUTTON,
  TERMS_TEXT,
  TRIAL_BUTTON,
} from '@/constants/i18n';
import { MONTH_SUBSCRIPTION_SECONDS } from '@/constants/limits';
import { startTrial, upsertUser, type UserPlus } from '@/plus/access';
import { type ActiveTariff,activeTariff } from '@/plus/active-tariff';
import { plusPayload, type PlusPeriod, plusPrices } from '@/plus/catalog';
import { formatPlusDate } from '@/plus/dates';
import { isDatabaseUnavailableError } from '@/plus/db';
import { redis } from '@/utils/redis';
import type { Context } from '../context';
import { logHandle } from '../helpers/logging';
import { isGoneMenuError, isSameMenuError, isUneditableMenuError } from './plus-menu';
import { replyPlusError } from './plus-reply';

const composer = new Composer<Context>();
const feature = composer.chatType('private');
const html = { parse_mode: 'HTML' as const };
const plusUiTtlSeconds = 48 * 60 * 60;

function plusUiKey(telegramId: number): string {
  return `plus:ui:${String(telegramId)}`;
}

async function rememberPlusUi(telegramId: number, messageId: number): Promise<void> {
  try {
    await redis.set(plusUiKey(telegramId), String(messageId), 'EX', plusUiTtlSeconds);
  } catch {
    // Payment still works if Redis is down.
  }
}

export async function clearPlusUi(ctx: Context, telegramId: number): Promise<void> {
  if (!ctx.chatId) {
    return;
  }

  try {
    const stored = await redis.get(plusUiKey(telegramId));

    if (!stored) {
      return;
    }

    try {
      await ctx.api.deleteMessage(ctx.chatId, Number(stored));
    } catch (error) {
      if (!isGoneMenuError(error)) {
        return;
      }
    }

    await redis.del(plusUiKey(telegramId));
  } catch {
    // Payment still succeeds if Redis is down.
  }
}

async function showMenu(
  ctx: Context,
  text: string,
  replyMarkup: InlineKeyboard,
): Promise<void> {
  if (ctx.callbackQuery?.message && ctx.from) {
    try {
      await ctx.editMessageText(text, { ...html, reply_markup: replyMarkup });
      await rememberPlusUi(ctx.from.id, ctx.callbackQuery.message.message_id);

      return;
    } catch (error) {
      if (isSameMenuError(error)) {
        await rememberPlusUi(ctx.from.id, ctx.callbackQuery.message.message_id);

        return;
      }

      if (!isUneditableMenuError(error)) {
        throw error;
      }
    }
  }

  const sent = await ctx.reply(text, { ...html, reply_markup: replyMarkup });

  if (ctx.from) {
    await rememberPlusUi(ctx.from.id, sent.message_id);
  }
}

function tariffLine(ctx: Context, key: string, active: boolean): string {
  const line = ctx.t(key);

  return active ? `<b>${line}</b>` : line;
}

function plusOfferBody(ctx: Context, user: UserPlus): string {
  const active = user.plan === 'plus' ? activeTariff(user.plusKind) : null;
  const line = (key: string, tariff: ActiveTariff) => tariffLine(ctx, key, active === tariff);

  return [
    ctx.t(PLUS_LEAD),
    '',
    line(PLUS_LINE_MONTH, 'month'),
    line(PLUS_LINE_3, '3'),
    line(PLUS_LINE_6, '6'),
    line(PLUS_LINE_YEAR, '12'),
    '',
    line(PLUS_LINE_TRIAL, 'trial'),
  ].join('\n');
}

function periodButtons(ctx: Context, user: UserPlus): InlineKeyboard {
  const keyboard = new InlineKeyboard()
    .text(ctx.t(PERIOD_MONTH), 'plus:ask:1')
    .text(ctx.t(PERIOD_3), 'plus:ask:3')
    .row()
    .text(ctx.t(PERIOD_6), 'plus:ask:6')
    .text(ctx.t(PERIOD_YEAR), 'plus:ask:12');

  if (!user.trialUsed && user.plan !== 'plus') {
    keyboard.row().text(ctx.t(TRIAL_BUTTON), 'plus:trial');
  }

  keyboard.row().text(ctx.t(TERMS_BUTTON), 'plus:terms');

  return keyboard;
}

function termsButtons(ctx: Context, period?: PlusPeriod): InlineKeyboard {
  const keyboard = new InlineKeyboard();

  if (period) {
    keyboard.text(ctx.t(PLUS_ACCEPT), `plus:ok:${period}`).row();
  }

  keyboard.text(ctx.t(PLUS_BACK), 'plus:back');

  return keyboard;
}

export async function sendPlusOffer(ctx: Context): Promise<void> {
  if (!ctx.from) {
    return;
  }

  try {
    if (!ctx.callbackQuery) {
      await clearPlusUi(ctx, ctx.from.id);
    }

    const user = await upsertUser(ctx.from.id, ctx.from.username);
    const title =
      user.plan === 'plus' && user.plusUntil
        ? ctx.t(PLUS_ACTIVE, { date: formatPlusDate(user.plusUntil) })
        : ctx.t(PLUS_TITLE);

    await showMenu(ctx, `${title}\n${plusOfferBody(ctx, user)}`, periodButtons(ctx, user));
  } catch (error) {
    await replyPlusError(ctx, error);
  }
}

async function sendPrepaidInvoice(ctx: Context, period: PlusPeriod): Promise<void> {
  const months = Number(period);

  const invoice = await ctx.replyWithInvoice(
    ctx.t(PLUS_INVOICE_TITLE),
    ctx.t(PLUS_INVOICE_PREPAID, { months }),
    plusPayload(period),
    'XTR',
    [{ amount: plusPrices[period], label: ctx.t(PLUS_INVOICE_TITLE) }],
    { provider_token: '', start_parameter: 'plus' },
  );

  if (ctx.from) {
    await rememberPlusUi(ctx.from.id, invoice.message_id);
  }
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

  await showMenu(
    ctx,
    ctx.t(PLUS_INVOICE_MONTH),
    new InlineKeyboard()
      .url(ctx.t(PLUS_PAY, { price: plusPrices['1'] }), link)
      .row()
      .text(ctx.t(PLUS_BACK), 'plus:back'),
  );
}

feature.command('plus', logHandle('command-plus'), sendPlusOffer);

feature.callbackQuery('plus:back', logHandle('plus-back'), async (ctx) => {
  await ctx.answerCallbackQuery();
  await sendPlusOffer(ctx);
});

feature.callbackQuery('plus:terms', logHandle('plus-terms'), async (ctx) => {
  await ctx.answerCallbackQuery();
  await showMenu(ctx, ctx.t(TERMS_TEXT), termsButtons(ctx));
});

feature.callbackQuery(/^plus:ask:([136]|12)$/u, logHandle('plus-ask'), async (ctx) => {
  await ctx.answerCallbackQuery();
  const period = ctx.match[1] as PlusPeriod;

  await showMenu(ctx, ctx.t(TERMS_TEXT), termsButtons(ctx, period));
});

feature.callbackQuery(/^plus:ok:([136]|12)$/u, logHandle('plus-ok'), async (ctx) => {
  await ctx.answerCallbackQuery();
  const period = ctx.match[1] as PlusPeriod;

  try {
    if (period === '1') {
      await sendMonthInvoice(ctx);

      return;
    }

    await clearPlusUi(ctx, ctx.from.id);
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

    await showMenu(
      ctx,
      ctx.t(PLUS_ACTIVATED, { date: formatPlusDate(user.plusUntil) }),
      new InlineKeyboard(),
    );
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
