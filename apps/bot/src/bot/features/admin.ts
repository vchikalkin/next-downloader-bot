import { Composer, InlineKeyboard } from 'grammy';
import {
  ADMIN_GRANT_HELP,
  ADMIN_GRANTED,
  ADMIN_STATS,
  ADMIN_TARIFF_ASK_PRICE,
  ADMIN_TARIFF_BAD_PRICE,
  ADMIN_TARIFF_CONFIRM_OFF,
  ADMIN_TARIFF_DISABLE,
  ADMIN_TARIFF_EDIT,
  ADMIN_TARIFF_ENABLE,
  ADMIN_TARIFF_LIST_OFF,
  ADMIN_TARIFF_NAME_3,
  ADMIN_TARIFF_NAME_6,
  ADMIN_TARIFF_NAME_MONTH,
  ADMIN_TARIFF_NAME_YEAR,
  ADMIN_TARIFF_OFF,
  ADMIN_TARIFF_ON,
  ADMIN_TARIFF_PRICE,
  ADMIN_TARIFFS_TITLE,
  ADMIN_USERS_CREATED,
  ADMIN_USERS_EMPTY,
  ADMIN_USERS_FREE,
  ADMIN_USERS_GRANT,
  ADMIN_USERS_GRANTS,
  ADMIN_USERS_ID,
  ADMIN_USERS_KIND,
  ADMIN_USERS_KIND_ADMIN,
  ADMIN_USERS_KIND_MONTH,
  ADMIN_USERS_KIND_PREPAID,
  ADMIN_USERS_KIND_TRIAL,
  ADMIN_USERS_KIND_YEAR,
  ADMIN_USERS_MISSING,
  ADMIN_USERS_NEXT,
  ADMIN_USERS_NO_USERNAME,
  ADMIN_USERS_PAYMENT,
  ADMIN_USERS_PAYMENT_DONATE,
  ADMIN_USERS_PAYMENT_PLUS,
  ADMIN_USERS_PAYMENTS,
  ADMIN_USERS_PAYMENTS_EMPTY,
  ADMIN_USERS_PLUS_ENDED,
  ADMIN_USERS_PLUS_UNTIL,
  ADMIN_USERS_PREV,
  ADMIN_USERS_RENEW_NO,
  ADMIN_USERS_RENEW_YES,
  ADMIN_USERS_STATUS_PAID,
  ADMIN_USERS_STATUS_REFUNDED,
  ADMIN_USERS_TITLE,
  ADMIN_USERS_TRIAL_NO,
  ADMIN_USERS_TRIAL_YES,
  ADMIN_USERS_USERNAME,
  PLUS_BACK,
} from '@/constants/i18n';
import {
  adminGrant,
  countUserGrants,
  countUsers,
  getAdminUser,
  listUserPayments,
  listUsers,
  stats,
  upsertUser,
} from '@/plus/access';
import { parseStarPrice, type PlusPeriod } from '@/plus/catalog';
import { formatPlusDate } from '@/plus/dates';
import { getTariff, listTariffs, setTariffEnabled, setTariffPrice } from '@/plus/tariffs';
import type { Context } from '../context';
import { logHandle } from '../helpers/logging';
import {
  parseTariffsCallback,
  tariffBackKeyboard,
  tariffCardKeyboard,
  tariffCardText,
  tariffConfirmOffKeyboard,
  tariffsListKeyboard,
  type TariffsMenuCopy,
} from './admin-tariffs';
import {
  clampUsersPage,
  parseUsersCallback,
  userDetailKeyboard,
  userDetailText,
  usersBackKeyboard,
  usersListKeyboard,
  usersListText,
  type UsersMenuCopy,
  usersPageCount,
  usersPageSize,
} from './admin-users';
import { isAdmin } from './plus';
import { isSameMenuError, isUneditableMenuError } from './plus-menu';
import { replyPlusError } from './plus-reply';

const composer = new Composer<Context>();
const feature = composer.chatType('private');
const html = { parse_mode: 'HTML' as const };

interface PriceWait {
  messageId: number;
  period: PlusPeriod;
}

let priceWait: PriceWait | null = null;
const grantInFlight = new Map<number, Promise<string>>();

export function clearTariffPriceWait(): void {
  priceWait = null;
}

function grantTarget(ctx: Context): number | null {
  const text = ctx.message?.text ?? '';
  const idMatch = text.match(/^\/grant(?:@\w+)?\s+(\d+)\s*$/u);

  if (idMatch?.[1]) {
    return Number(idMatch[1]);
  }

  const reply = ctx.message?.reply_to_message;
  const origin = reply?.forward_origin;

  if (origin?.type === 'user') {
    return origin.sender_user.id;
  }

  if (reply?.from && !reply.from.is_bot) {
    return reply.from.id;
  }

  return null;
}

function usersCopy(ctx: Context): UsersMenuCopy {
  return {
    back: ctx.t(PLUS_BACK),
    created: (date) => ctx.t(ADMIN_USERS_CREATED, { date }),
    grant: ctx.t(ADMIN_USERS_GRANT),
    grants: (count) => ctx.t(ADMIN_USERS_GRANTS, { count }),
    id: (id) => ctx.t(ADMIN_USERS_ID, { id }),
    kind: (kind) => ctx.t(ADMIN_USERS_KIND, { kind }),
    kindAdmin: ctx.t(ADMIN_USERS_KIND_ADMIN),
    kindFree: ctx.t(ADMIN_USERS_FREE),
    kindMonth: ctx.t(ADMIN_USERS_KIND_MONTH),
    kindPrepaid: (months) => ctx.t(ADMIN_USERS_KIND_PREPAID, { months }),
    kindTrial: ctx.t(ADMIN_USERS_KIND_TRIAL),
    kindYear: ctx.t(ADMIN_USERS_KIND_YEAR),
    missing: ctx.t(ADMIN_USERS_MISSING),
    next: ctx.t(ADMIN_USERS_NEXT),
    noUsername: ctx.t(ADMIN_USERS_NO_USERNAME),
    payment: (amount, kind, status, date) => {
      return ctx.t(ADMIN_USERS_PAYMENT, { amount, date, kind, status });
    },
    paymentDonate: ctx.t(ADMIN_USERS_PAYMENT_DONATE),
    paymentPlus: ctx.t(ADMIN_USERS_PAYMENT_PLUS),
    payments: ctx.t(ADMIN_USERS_PAYMENTS),
    paymentsEmpty: ctx.t(ADMIN_USERS_PAYMENTS_EMPTY),
    statusPaid: ctx.t(ADMIN_USERS_STATUS_PAID),
    statusRefunded: ctx.t(ADMIN_USERS_STATUS_REFUNDED),
    plusEnded: (date) => ctx.t(ADMIN_USERS_PLUS_ENDED, { date }),
    plusUntil: (date) => ctx.t(ADMIN_USERS_PLUS_UNTIL, { date }),
    prev: ctx.t(ADMIN_USERS_PREV),
    renewNo: ctx.t(ADMIN_USERS_RENEW_NO),
    renewYes: ctx.t(ADMIN_USERS_RENEW_YES),
    title: ctx.t(ADMIN_USERS_TITLE),
    trialNo: ctx.t(ADMIN_USERS_TRIAL_NO),
    trialYes: (date) => ctx.t(ADMIN_USERS_TRIAL_YES, { date }),
    username: (username) => ctx.t(ADMIN_USERS_USERNAME, { username }),
  };
}

async function telegramUsername(ctx: Context, telegramId: number): Promise<string | undefined> {
  try {
    const chat = await ctx.api.getChat(telegramId);

    return chat.username;
  } catch {
    return undefined;
  }
}

function tariffsCopy(ctx: Context): TariffsMenuCopy {
  return {
    back: ctx.t(PLUS_BACK),
    confirmOff: (name) => ctx.t(ADMIN_TARIFF_CONFIRM_OFF, { name }),
    disable: ctx.t(ADMIN_TARIFF_DISABLE),
    editPrice: ctx.t(ADMIN_TARIFF_EDIT),
    enable: ctx.t(ADMIN_TARIFF_ENABLE),
    listOff: ctx.t(ADMIN_TARIFF_LIST_OFF),
    name: (period) => {
      if (period === '1') {
        return ctx.t(ADMIN_TARIFF_NAME_MONTH);
      }

      if (period === '3') {
        return ctx.t(ADMIN_TARIFF_NAME_3);
      }

      if (period === '6') {
        return ctx.t(ADMIN_TARIFF_NAME_6);
      }

      return ctx.t(ADMIN_TARIFF_NAME_YEAR);
    },
    off: ctx.t(ADMIN_TARIFF_OFF),
    on: ctx.t(ADMIN_TARIFF_ON),
    price: (stars) => ctx.t(ADMIN_TARIFF_PRICE, { price: stars }),
    title: ctx.t(ADMIN_TARIFFS_TITLE),
  };
}

async function renderTariffsList(ctx: Context): Promise<void> {
  const copy = tariffsCopy(ctx);
  const tariffs = await listTariffs();

  await showUsersMenu(ctx, copy.title, tariffsListKeyboard(tariffs, copy));
}

async function renderTariffCard(ctx: Context, period: PlusPeriod): Promise<void> {
  const copy = tariffsCopy(ctx);
  const tariff = await getTariff(period);

  if (!tariff) {
    await renderTariffsList(ctx);

    return;
  }

  await showUsersMenu(ctx, tariffCardText(tariff, copy), tariffCardKeyboard(tariff, copy));
}

async function showUsersMenu(
  ctx: Context,
  text: string,
  replyMarkup: InlineKeyboard,
): Promise<void> {
  if (ctx.callbackQuery?.message) {
    try {
      await ctx.editMessageText(text, { ...html, reply_markup: replyMarkup });

      return;
    } catch (error) {
      if (isSameMenuError(error)) {
        return;
      }

      if (!isUneditableMenuError(error)) {
        throw error;
      }
    }
  }

  await ctx.reply(text, { ...html, reply_markup: replyMarkup });
}

async function renderUsersPage(ctx: Context, page: number): Promise<void> {
  const copy = usersCopy(ctx);
  const total = await countUsers();

  if (total === 0) {
    await showUsersMenu(ctx, ctx.t(ADMIN_USERS_EMPTY), new InlineKeyboard());

    return;
  }

  const safePage = clampUsersPage(page, total);
  const pages = usersPageCount(total);
  const rows = await listUsers(usersPageSize, safePage * usersPageSize);

  await showUsersMenu(
    ctx,
    usersListText(copy, safePage, pages),
    usersListKeyboard(rows, safePage, pages, copy),
  );
}

async function renderUserDetail(ctx: Context, telegramId: number, page: number): Promise<void> {
  const copy = usersCopy(ctx);
  const user = await getAdminUser(telegramId);

  if (!user) {
    await showUsersMenu(ctx, copy.missing, usersBackKeyboard(copy, page));

    return;
  }

  const [payments, grants, username] = await Promise.all([
    listUserPayments(telegramId),
    countUserGrants(telegramId),
    user.username ? Promise.resolve(user.username) : telegramUsername(ctx, telegramId),
  ]);

  if (!user.username && username) {
    await upsertUser(telegramId, username);
    user.username = username;
  }

  await showUsersMenu(
    ctx,
    userDetailText(user, payments, grants, copy),
    userDetailKeyboard(copy, telegramId, page),
  );
}

async function grantPlusToUser(ctx: Context, target: number): Promise<string> {
  const pending = grantInFlight.get(target);

  if (pending) {
    return pending;
  }

  const work = (async () => {
    if (!ctx.from) {
      throw new Error('grant failed');
    }

    const user = await adminGrant(ctx.from.id, target, await telegramUsername(ctx, target));

    if (!user.plusUntil) {
      throw new Error('grant failed');
    }

    return formatPlusDate(user.plusUntil);
  })();

  grantInFlight.set(target, work);

  try {
    return await work;
  } finally {
    grantInFlight.delete(target);
  }
}

feature.command('stats', logHandle('command-stats'), async (ctx) => {
  if (!isAdmin(ctx.from.id)) {
    return;
  }

  try {
    const data = await stats();

    await ctx.reply(
      ctx.t(ADMIN_STATS, {
        grants: data.adminGrants,
        payments: data.payments,
        plusNow: data.plusNow,
        stars: data.paymentsStars,
        trials: data.trials,
        users: data.users,
      }),
    );
  } catch (error) {
    await replyPlusError(ctx, error);
  }
});

feature.command('users', logHandle('command-users'), async (ctx) => {
  if (!isAdmin(ctx.from.id)) {
    return;
  }

  try {
    await renderUsersPage(ctx, 0);
  } catch (error) {
    await replyPlusError(ctx, error);
  }
});

feature.callbackQuery(/^au:/u, logHandle('admin-users-menu'), async (ctx) => {
  await ctx.answerCallbackQuery();

  if (!isAdmin(ctx.from.id)) {
    return;
  }

  const parsed = parseUsersCallback(ctx.callbackQuery.data);

  if (!parsed) {
    return;
  }

  try {
    if (parsed.type === 'page') {
      await renderUsersPage(ctx, parsed.page);

      return;
    }

    if (parsed.type === 'grant') {
      await grantPlusToUser(ctx, parsed.telegramId);
      await renderUserDetail(ctx, parsed.telegramId, parsed.page);

      return;
    }

    await renderUserDetail(ctx, parsed.telegramId, parsed.page);
  } catch (error) {
    await replyPlusError(ctx, error);
  }
});

feature.command('tariffs', logHandle('command-tariffs'), async (ctx) => {
  if (!isAdmin(ctx.from.id)) {
    return;
  }

  priceWait = null;

  try {
    await renderTariffsList(ctx);
  } catch (error) {
    await replyPlusError(ctx, error);
  }
});

feature.callbackQuery(/^at:/u, logHandle('admin-tariffs-menu'), async (ctx) => {
  await ctx.answerCallbackQuery();

  if (!isAdmin(ctx.from.id)) {
    return;
  }

  const parsed = parseTariffsCallback(ctx.callbackQuery.data);

  if (!parsed) {
    return;
  }

  priceWait = null;

  try {
    if (parsed.type === 'list') {
      await renderTariffsList(ctx);

      return;
    }

    if (parsed.type === 'card') {
      await renderTariffCard(ctx, parsed.period);

      return;
    }

    if (parsed.type === 'price') {
      const messageId = ctx.callbackQuery.message?.message_id;

      if (!messageId) {
        await renderTariffCard(ctx, parsed.period);

        return;
      }

      priceWait = { messageId, period: parsed.period };
      await showUsersMenu(
        ctx,
        ctx.t(ADMIN_TARIFF_ASK_PRICE),
        tariffBackKeyboard(tariffsCopy(ctx), parsed.period),
      );

      return;
    }

    if (parsed.type === 'ask-off') {
      const copy = tariffsCopy(ctx);

      await showUsersMenu(
        ctx,
        copy.confirmOff(copy.name(parsed.period)),
        tariffConfirmOffKeyboard(copy, parsed.period),
      );

      return;
    }

    if (parsed.type === 'off') {
      await setTariffEnabled(parsed.period, false);
      await renderTariffCard(ctx, parsed.period);

      return;
    }

    await setTariffEnabled(parsed.period, true);
    await renderTariffCard(ctx, parsed.period);
  } catch (error) {
    await replyPlusError(ctx, error);
  }
});

feature.on('message:text', logHandle('admin-tariff-price'), async (ctx, next) => {
  if (!isAdmin(ctx.from.id) || !priceWait) {
    return next();
  }

  if (ctx.message.text.startsWith('/')) {
    priceWait = null;

    return next();
  }

  const stars = parseStarPrice(ctx.message.text);
  const wait = priceWait;

  if (stars === null) {
    await ctx.reply(ctx.t(ADMIN_TARIFF_BAD_PRICE));

    return;
  }

  priceWait = null;

  try {
    await setTariffPrice(wait.period, stars);
    const copy = tariffsCopy(ctx);
    const tariff = await getTariff(wait.period);

    if (!tariff) {
      await renderTariffsList(ctx);

      return;
    }

    try {
      await ctx.api.editMessageText(
        ctx.chat.id,
        wait.messageId,
        tariffCardText(tariff, copy),
        { ...html, reply_markup: tariffCardKeyboard(tariff, copy) },
      );
    } catch (error) {
      if (!isSameMenuError(error)) {
        await ctx.reply(tariffCardText(tariff, copy), {
          ...html,
          reply_markup: tariffCardKeyboard(tariff, copy),
        });
      }
    }
  } catch (error) {
    await replyPlusError(ctx, error);
  }
});

feature.command('grant', logHandle('command-grant'), async (ctx) => {
  if (!isAdmin(ctx.from.id)) {
    return;
  }

  const target = grantTarget(ctx);

  if (!target) {
    await ctx.reply(ctx.t(ADMIN_GRANT_HELP));

    return;
  }

  try {
    const date = await grantPlusToUser(ctx, target);

    await ctx.reply(ctx.t(ADMIN_GRANTED, { date, id: String(target) }));
  } catch (error) {
    await replyPlusError(ctx, error);
  }
});

export { composer as admin };
