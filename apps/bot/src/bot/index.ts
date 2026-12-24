import { Bot } from 'grammy';
import { autoChatAction } from '@grammyjs/auto-chat-action';
import { limit } from '@grammyjs/ratelimiter';
import { sequentialize } from '@grammyjs/runner';
import * as sentry from '@sentry/node';
import { env } from '@/config/env';
import { ERR_LIMIT_EXCEEDED } from '@/constants/i18n';
import { logger } from '@/utils/logger';
import { redis } from '@/utils/redis';
import { isRedisReady } from '@/utils/redis-ready';
import type { Context } from './context';
import * as features from './features';
import { clearTariffPriceWait } from './features/admin';
import { errorHandler } from './handlers/errors';
import { downloadRequestKey } from './helpers/rate-limit';
import { i18n } from './i18n';
import * as middlewares from './middlewares';
import { ensureAdminMenu, setCommands } from './settings/commands';
import { setInfo } from './settings/info';

interface CreateBotOptions {
  apiRoot: string;
  token: string;
}

export function createBot({ apiRoot, token }: CreateBotOptions) {
  const bot = new Bot<Context>(token, {
    client: {
      apiRoot,
    },
  });

  bot.use(middlewares.sentry);
  bot.use(
    sequentialize((ctx) => {
      if (ctx.callbackQuery?.data?.startsWith('au:') && ctx.chat) {
        return `admin-users:${String(ctx.chat.id)}`;
      }

      if (ctx.callbackQuery?.data?.startsWith('at:') && ctx.chat) {
        return `admin-tariffs:${String(ctx.chat.id)}`;
      }

      return undefined;
    }),
  );
  bot.use(i18n);

  bot.use(async (context, next) => {
    const text = context.message && 'text' in context.message ? context.message.text : undefined;

    if (
      context.chat?.type === 'private' &&
      context.from?.id === env.ADMIN_TELEGRAM_ID &&
      (text?.startsWith('/') || context.callbackQuery)
    ) {
      clearTariffPriceWait();
    }

    await next();
  });

  bot.use(async (context, next) => {
    context.logger = logger.child({
      update_id: context.update.update_id,
    });
    await next();
  });

  bot.use(async (context, next) => {
    try {
      await ensureAdminMenu(context);
    } catch (error: unknown) {
      sentry.captureException(error);
      context.logger.error(error);
    }

    await next();
  });

  const downloadLimit = limit({
    keyGenerator: downloadRequestKey,
    limit: env.RATE_LIMIT,
    onLimitExceeded: (ctx) => {
      ctx.reply(ctx.t(ERR_LIMIT_EXCEEDED)).catch(() => undefined);
    },
    storageClient: redis,
    timeFrame: env.RATE_LIMIT_TIME,
  });

  bot.use(async (context, next) => {
    if (!isRedisReady(redis.status)) {
      await next();

      return;
    }

    try {
      await downloadLimit(context, next);
    } catch (error) {
      sentry.captureException(error);
      context.logger.error(error);
      await next();
    }
  });

  setInfo(bot).catch((error: unknown) => {
    sentry.captureException(error);
    logger.error(error);
  });
  setCommands(bot).catch((error: unknown) => {
    sentry.captureException(error);
    logger.error(error);
  });

  const protectedBot = bot.errorBoundary(errorHandler);

  protectedBot.use(middlewares.updateLogger);
  protectedBot.use(autoChatAction(bot.api));

  protectedBot.use(features.payments);
  protectedBot.use(features.welcome);
  protectedBot.use(features.plus);
  protectedBot.use(features.donate);
  protectedBot.use(features.legal);
  protectedBot.use(features.admin);
  protectedBot.use(features.download);
  protectedBot.use(features.unhandled);

  return bot;
}
