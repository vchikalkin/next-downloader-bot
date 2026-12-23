import { Composer, InlineKeyboard } from 'grammy';
import {
  ADMIN_GRANT_HELP,
  ADMIN_GRANTED,
  ADMIN_STATS,
  ADMIN_USERS_CREATED,
  ADMIN_USERS_EMPTY,
  ADMIN_USERS_FREE,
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
import { formatPlusDate } from '@/plus/dates';
import type { Context } from '../context';
import { logHandle } from '../helpers/logging';
import {
  clampUsersPage,
  parseUsersCallback,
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
    usersBackKeyboard(copy, page),
  );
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

    await renderUserDetail(ctx, parsed.telegramId, parsed.page);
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
    const user = await adminGrant(ctx.from.id, target, await telegramUsername(ctx, target));

    if (!user.plusUntil) {
      throw new Error('grant failed');
    }

    await ctx.reply(ctx.t(ADMIN_GRANTED, { date: formatPlusDate(user.plusUntil), id: target }));
  } catch (error) {
    await replyPlusError(ctx, error);
  }
});

export { composer as admin };
