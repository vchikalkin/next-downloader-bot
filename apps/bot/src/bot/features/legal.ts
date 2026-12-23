import { Composer } from 'grammy';
import { PAYSUPPORT_TEXT, SUPPORT_TEXT, TERMS_TEXT } from '@/constants/i18n';
import type { Context } from '../context';
import { logHandle } from '../helpers/logging';

const composer = new Composer<Context>();
const feature = composer.chatType('private');

feature.command('terms', logHandle('command-terms'), (ctx) =>
  ctx.reply(ctx.t(TERMS_TEXT), { parse_mode: 'HTML' }),
);
feature.command('paysupport', logHandle('command-paysupport'), (ctx) =>
  ctx.reply(ctx.t(PAYSUPPORT_TEXT)),
);
feature.command('support', logHandle('command-support'), (ctx) => ctx.reply(ctx.t(SUPPORT_TEXT)));

export { composer as legal };
