import { z } from 'zod';

export const envSchema = z.object({
  BOT_TOKEN: z.string(),
  COOKIES_FILE: z.string().optional(),
  DONATE_LINK: z.string(),
  RATE_LIMIT: z.coerce.number().int().positive().default(2),
  RATE_LIMIT_TIME: z.coerce.number().int().positive().default(3000),
  REDIS_HOST: z.string().default('redis'),
  REDIS_PASSWORD: z.string(),
  REDIS_PORT: z.coerce.number().int().positive().default(6379),
  SAVEAPI_ORG_API_KEY: z.string().optional(),
  SENTRY_DSN: z.string().optional(),
  TELEGRAM_API_ROOT: z.string(),
  YTDLP_PATH: z.string().optional(),
});

export const env = envSchema.parse(process.env);
