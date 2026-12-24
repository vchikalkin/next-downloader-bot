import { Composer, InlineKeyboard } from 'grammy';
import { env } from '@/config/env';
import {
  PLUS_ACCEPT,
  PLUS_ACTIVATED,
  PLUS_ACTIVE,
  PLUS_BACK,
  PLUS_INVOICE_MONTH,
  PLUS_INVOICE_PREPAID,
  PLUS_INVOICE_TITLE,
  PLUS_PAY,
  PLUS_TARIFF_OFF,
  PLUS_TITLE,
  TERMS_BUTTON,
  TRIAL_BUTTON,
} from '@/constants/i18n';
import { MONTH_SUBSCRIPTION_SECONDS } from '@/constants/limits';
import { startTrial, upsertUser, type UserPlus } from '@/plus/access';
import { plusPayload, type PlusPeriod, type PlusTariff } from '@/plus/catalog';
import { formatPlusDate } from '@/plus/dates';
import { isDatabaseUnavailableError } from '@/plus/db';
import { periodButtonKey, plusOfferBody, termsMessage } from '@/plus/offer-copy';
import { getTariff, listTariffs } from '@/plus/tariffs';
import { readCacheRaw, withUserCacheTimeout } from '@/plus/user-cache';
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
    await withUserCacheTimeout(
      redis.set(plusUiKey(telegramId), String(messageId), 'EX', plusUiTtlSeconds).then(() => true),
      false,
    );
  } catch {
    // Payment still works if Redis is down.
  }
}

export async function clearPlusUi(ctx: Context, telegramId: number): Promise<void> {
  if (!ctx.chatId) {
    return;
  }

  try {
    const stored = await withUserCacheTimeout(
      readCacheRaw(() => redis.get(plusUiKey(telegramId))),
      undefined,
    );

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

    await withUserCacheTimeout(redis.del(plusUiKey(telegramId)).then(() => true), false);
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

function periodButtons(ctx: Context, user: UserPlus, tariffs: PlusTariff[]): InlineKeyboard {
  const keyboard = new InlineKeyboard();
  const enabled = tariffs.filter((tariff) => tariff.enabled);

  for (const [index, tariff] of enabled.entries()) {
    keyboard.text(
      ctx.t(periodButtonKey(tariff.period), { price: tariff.stars }),
      `plus:ask:${tariff.period}`,
    );

    if (index % 2 === 1 || index === enabled.length - 1) {
      keyboard.row();
    }
  }

  if (!user.trialUsed && user.plan !== 'plus') {
    keyboard.text(ctx.t(TRIAL_BUTTON), 'plus:trial').row();
  }

  keyboard.text(ctx.t(TERMS_BUTTON), 'plus:terms');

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

async function rejectSoldOut(ctx: Context): Promise<void> {
  await ctx.answerCallbackQuery({ text: ctx.t(PLUS_TARIFF_OFF) });
  await sendPlusOffer(ctx);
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
    const tariffs = await listTariffs();
    const title =
      user.plan === 'plus' && user.plusUntil
        ? ctx.t(PLUS_ACTIVE, { date: formatPlusDate(user.plusUntil) })
        : ctx.t(PLUS_TITLE);

    await showMenu(
      ctx,
      `${title}\n${plusOfferBody((key, vars) => ctx.t(key, vars), tariffs, user.plusKind, user.plan)}`,
      periodButtons(ctx, user, tariffs),
    );
  } catch (error) {
    await replyPlusError(ctx, error);
  }
}

async function sendPrepaidInvoice(ctx: Context, tariff: PlusTariff): Promise<void> {
  const months = Number(tariff.period);

  const invoice = await ctx.replyWithInvoice(
    ctx.t(PLUS_INVOICE_TITLE),
    ctx.t(PLUS_INVOICE_PREPAID, { months }),
    plusPayload(tariff.period, tariff.stars),
    'XTR',
    [{ amount: tariff.stars, label: ctx.t(PLUS_INVOICE_TITLE) }],
    { provider_token: '', start_parameter: 'plus' },
  );

  if (ctx.from) {
    await rememberPlusUi(ctx.from.id, invoice.message_id);
  }
}

async function sendMonthInvoice(ctx: Context, tariff: PlusTariff): Promise<void> {
  const link = await ctx.api.createInvoiceLink(
    ctx.t(PLUS_INVOICE_TITLE),
    ctx.t(PLUS_INVOICE_MONTH),
    plusPayload('1', tariff.stars),
    '',
    'XTR',
    [{ amount: tariff.stars, label: ctx.t(PLUS_INVOICE_TITLE) }],
    { subscription_period: MONTH_SUBSCRIPTION_SECONDS },
  );

  await showMenu(
    ctx,
    ctx.t(PLUS_INVOICE_MONTH),
    new InlineKeyboard()
      .url(ctx.t(PLUS_PAY, { price: tariff.stars }), link)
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

  try {
    await showMenu(ctx, termsMessage((key, vars) => ctx.t(key, vars), await listTariffs()), termsButtons(ctx));
  } catch (error) {
    await replyPlusError(ctx, error);
  }
});

feature.callbackQuery(/^plus:ask:([136]|12)$/u, logHandle('plus-ask'), async (ctx) => {
  const period = ctx.match[1] as PlusPeriod;

  try {
    const tariff = await getTariff(period);

    if (!tariff?.enabled) {
      await rejectSoldOut(ctx);

      return;
    }

    await ctx.answerCallbackQuery();
    await showMenu(
      ctx,
      termsMessage((key, vars) => ctx.t(key, vars), await listTariffs()),
      termsButtons(ctx, period),
    );
  } catch (error) {
    await ctx.answerCallbackQuery().catch(() => undefined);
    await replyPlusError(ctx, error);
  }
});

feature.callbackQuery(/^plus:ok:([136]|12)$/u, logHandle('plus-ok'), async (ctx) => {
  const period = ctx.match[1] as PlusPeriod;

  try {
    const tariff = await getTariff(period);

    if (!tariff?.enabled) {
      await rejectSoldOut(ctx);

      return;
    }

    await ctx.answerCallbackQuery();

    if (period === '1') {
      await sendMonthInvoice(ctx, tariff);

      return;
    }

    await clearPlusUi(ctx, ctx.from.id);
    await sendPrepaidInvoice(ctx, tariff);
  } catch (error) {
    await ctx.answerCallbackQuery().catch(() => undefined);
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
