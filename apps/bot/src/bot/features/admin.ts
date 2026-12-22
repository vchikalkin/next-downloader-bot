import { Composer } from 'grammy';
import { ADMIN_GRANT_HELP, ADMIN_GRANTED, ADMIN_STATS } from '@/constants/i18n';
import { adminGrant, stats } from '@/plus/access';
import { formatPlusDate } from '@/plus/dates';
import type { Context } from '../context';
import { logHandle } from '../helpers/logging';
import { isAdmin } from './plus';
import { replyPlusError } from './plus-reply';

const composer = new Composer<Context>();
const feature = composer.chatType('private');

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
    const user = await adminGrant(ctx.from.id, target);

    if (!user.plusUntil) {
      throw new Error('grant failed');
    }

    await ctx.reply(ctx.t(ADMIN_GRANTED, { date: formatPlusDate(user.plusUntil), id: target }));
  } catch (error) {
    await replyPlusError(ctx, error);
  }
});

export { composer as admin };
