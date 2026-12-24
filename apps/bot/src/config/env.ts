import { z } from 'zod';

const truthy = new Set(['1', 'true', 'yes']);

export const envSchema = z.object({
  ADMIN_TELEGRAM_ID: z.coerce.number().int().positive(),
  BOT_TOKEN: z.string(),
  DATABASE_URL: z.string().min(1),
  DONATE_LINK: z.string(),
  MEDIA_DIR: z.string().optional(),
  RATE_LIMIT: z.coerce.number().int().positive().default(2),
  RATE_LIMIT_TIME: z.coerce.number().int().positive().default(3000),
  REDIS_HOST: z.string().default('redis'),
  REDIS_PASSWORD: z.string(),
  REDIS_PORT: z.coerce.number().int().positive().default(6379),
  SAVEAPI_ORG_API_KEY: z.string().optional(),
  SENTRY_DSN: z.string().optional(),
  TELEGRAM_API_ROOT: z.string(),
  TELEGRAM_LOCAL: z
    .string()
    .optional()
    .transform((value) => truthy.has((value ?? '').toLowerCase())),
  YTDLP_PATH: z.string().optional(),
});

export const env = envSchema.parse(process.env);
