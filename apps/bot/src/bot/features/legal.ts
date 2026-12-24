import { Composer } from 'grammy';
import { PAYSUPPORT_TEXT, SUPPORT_TEXT } from '@/constants/i18n';
import { termsMessage } from '@/plus/offer-copy';
import { listTariffs } from '@/plus/tariffs';
import type { Context } from '../context';
import { logHandle } from '../helpers/logging';
import { replyPlusError } from './plus-reply';

const composer = new Composer<Context>();
const feature = composer.chatType('private');

feature.command('terms', logHandle('command-terms'), async (ctx) => {
  try {
    await ctx.reply(termsMessage((key, vars) => ctx.t(key, vars), await listTariffs()), {
      parse_mode: 'HTML',
    });
  } catch (error) {
    await replyPlusError(ctx, error);
  }
});
feature.command('paysupport', logHandle('command-paysupport'), (ctx) =>
  ctx.reply(ctx.t(PAYSUPPORT_TEXT)),
);
feature.command('support', logHandle('command-support'), (ctx) => ctx.reply(ctx.t(SUPPORT_TEXT)));

export { composer as legal };
