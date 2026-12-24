import './instrument';
import { run } from '@grammyjs/runner';
import * as sentry from '@sentry/node';
import { createBot } from './bot';
import { isExpectedTelegramChatError } from './bot/helpers/telegram-errors';
import { env as environment } from './config/env';
import { closeDb, migrate } from './plus/db';
import { ensureMediaRoot, sweepStaleDownloads } from './plus/media-dir';
import { logger } from './utils/logger';
import { redis } from './utils/redis';

async function main() {
  await ensureMediaRoot();
  await sweepStaleDownloads();

  try {
    await migrate();
  } catch (error) {
    sentry.captureException(error);
    logger.error(error);
  }

  const bot = createBot({
    apiRoot: environment.TELEGRAM_API_ROOT,
    token: environment.BOT_TOKEN,
  });

  bot.catch((error) => {
    if (!isExpectedTelegramChatError(error.error)) {
      sentry.captureException(error.error);
    }

    logger.error('Grammy bot error:');
    logger.error(`Message: ${error.message}`);
    logger.error(error.error);
  });

  // Default runner concurrency is 500. Download work stays capped at 8 in withDownloadSlot.
  // Extra runner slots let Plus waiters and commands proceed while those 8 downloads run.
  const runner = run(bot, { sink: { concurrency: 32 } });

  async function gracefulShutdown(signal: string) {
    logger.info(`Received ${signal}, starting graceful shutdown...`);

    try {
      await runner.stop();
      logger.info('Bot stopped');

      redis.disconnect();
      logger.info('Redis disconnected');

      await closeDb();
      logger.info('Database disconnected');

      await sentry.close(2000);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);

      logger.error(`Error during graceful shutdown: ${message}`);
    }
  }

  process.once('SIGINT', () => {
    gracefulShutdown('SIGINT').catch((error: unknown) => {
      logger.error(error);
    });
  });
  process.once('SIGTERM', () => {
    gracefulShutdown('SIGTERM').catch((error: unknown) => {
      logger.error(error);
    });
  });

  process.on('unhandledRejection', (reason) => {
    sentry.captureException(reason);
    logger.error(`Unhandled Rejection: ${String(reason)}`);
  });

  process.on('uncaughtException', (error) => {
    sentry.captureException(error);
    logger.error(`Uncaught Exception: ${String(error)}`);
    // Process state is undefined after uncaught — flush Sentry then die.
    sentry
      .close(2000)
      .catch(() => undefined)
      .finally(() => {
        process.exit(1);
      });
  });

  logger.info('Bot started');
}

main().catch((error: unknown) => {
  logger.error(error);
  process.exit(1);
});
