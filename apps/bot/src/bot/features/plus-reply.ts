import * as sentry from '@sentry/node';
import { ERR_GENERIC } from '@/constants/i18n';
import { sentryError } from '@/plus/db';
import type { Context } from '../context';

export async function replyPlusError(ctx: Context, error: unknown): Promise<void> {
  sentry.captureException(sentryError(error));
  await ctx.reply(ctx.t(ERR_GENERIC));
}
