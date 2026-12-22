import { Composer, InlineKeyboard } from 'grammy';
import { env } from '@/config/env';
import {
  DONATE_CARD_BUTTON,
  DONATE_INVOICE_TEXT,
  DONATE_INVOICE_TITLE,
  DONATE_TEXT,
} from '@/constants/i18n';
import { type DonateAmount,donateAmounts, donatePayload } from '@/plus/catalog';
import type { Context } from '../context';
import { logHandle } from '../helpers/logging';

const composer = new Composer<Context>();
const feature = composer.chatType('private');

function donateKeyboard(ctx: Context): InlineKeyboard {
  return new InlineKeyboard()
    .url(ctx.t(DONATE_CARD_BUTTON), env.DONATE_LINK)
    .row()
    .text('50 ★', 'donate:50')
    .text('100 ★', 'donate:100')
    .row()
    .text('250 ★', 'donate:250')
    .text('500 ★', 'donate:500');
}

export async function sendDonateOffer(ctx: Context): Promise<void> {
  await ctx.reply(ctx.t(DONATE_TEXT), { reply_markup: donateKeyboard(ctx) });
}

feature.command('donate', logHandle('command-donate'), sendDonateOffer);

feature.callbackQuery(/^donate:(50|100|250|500)$/u, logHandle('donate-stars'), async (ctx) => {
  await ctx.answerCallbackQuery();
  const amount = Number(ctx.match[1]) as DonateAmount;

  if (!donateAmounts.includes(amount)) {
    return;
  }

  await ctx.replyWithInvoice(
    ctx.t(DONATE_INVOICE_TITLE),
    ctx.t(DONATE_INVOICE_TEXT, { amount }),
    donatePayload(amount),
    'XTR',
    [{ amount, label: ctx.t(DONATE_INVOICE_TITLE) }],
    { provider_token: '', start_parameter: 'donate' },
  );
});

export { composer as donate };
