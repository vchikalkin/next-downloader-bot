import { Redis } from 'ioredis';
import { env } from '@/config/env';
import { logger } from '@/utils/logger';

export const redis = new Redis({
  // Queued commands stall Telegram updates while Redis is down.
  commandTimeout: 200,
  enableOfflineQueue: false,
  host: env.REDIS_HOST,
  password: env.REDIS_PASSWORD,
  port: env.REDIS_PORT,
});

redis.on('error', (error) => {
  logger.error(error);
});
