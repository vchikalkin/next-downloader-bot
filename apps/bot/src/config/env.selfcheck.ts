import assert from 'node:assert/strict';

process.env.ADMIN_TELEGRAM_ID = '1';
process.env.BOT_TOKEN = 'selfcheck';
process.env.DATABASE_URL = 'postgres://selfcheck';
process.env.DONATE_LINK = 'https://example.com';
process.env.REDIS_PASSWORD = 'selfcheck';
process.env.TELEGRAM_API_ROOT = 'http://localhost:8081';

const { envSchema } = await import('./env');

const defaults = envSchema.parse({
  ADMIN_TELEGRAM_ID: '1',
  BOT_TOKEN: 'selfcheck',
  DATABASE_URL: 'postgres://selfcheck',
  DONATE_LINK: 'https://example.com',
  REDIS_PASSWORD: 'selfcheck',
  TELEGRAM_API_ROOT: 'http://localhost:8081',
});

assert.equal(defaults.RATE_LIMIT, 2);
assert.equal(defaults.RATE_LIMIT_TIME, 3000);
assert.equal(defaults.REDIS_PORT, 6379);
assert.equal(defaults.TELEGRAM_LOCAL, false);

const parsed = envSchema.parse({
  ADMIN_TELEGRAM_ID: '42',
  BOT_TOKEN: 'selfcheck',
  DATABASE_URL: 'postgres://selfcheck',
  DONATE_LINK: 'https://example.com',
  RATE_LIMIT: '4',
  RATE_LIMIT_TIME: '1500',
  REDIS_PASSWORD: 'selfcheck',
  REDIS_PORT: '6380',
  TELEGRAM_API_ROOT: 'http://localhost:8081',
  TELEGRAM_LOCAL: '1',
});

assert.equal(parsed.RATE_LIMIT, 4);
assert.equal(parsed.RATE_LIMIT_TIME, 1500);
assert.equal(parsed.REDIS_PORT, 6380);
assert.equal(parsed.ADMIN_TELEGRAM_ID, 42);
assert.equal(parsed.TELEGRAM_LOCAL, true);

assert.equal(
  envSchema.safeParse({
    BOT_TOKEN: 'selfcheck',
    DONATE_LINK: 'https://example.com',
    RATE_LIMIT: 'abc',
    REDIS_PASSWORD: 'selfcheck',
    TELEGRAM_API_ROOT: 'http://localhost:8081',
  }).success,
  false,
);
