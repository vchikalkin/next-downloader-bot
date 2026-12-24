import { Composer } from 'grammy';
import type { Context } from '@/bot/context';
import { logHandle } from '@/bot/helpers/logging';
import { MSG_WELCOME } from '@/constants/i18n';
import { sendDonateOffer } from './donate';
import { sendPlusOffer } from './plus';

const composer = new Composer<Context>();

const feature = composer.chatType('private');

feature.command('start', logHandle('command-start'), async (ctx) => {
  const payload = typeof ctx.match === 'string' ? ctx.match : '';

  if (payload === 'donate') {
    await sendDonateOffer(ctx);

    return;
  }

  if (payload === 'plus') {
    await sendPlusOffer(ctx);

    return;
  }

  await ctx.reply(ctx.t(MSG_WELCOME));
});

export { composer as welcome };
