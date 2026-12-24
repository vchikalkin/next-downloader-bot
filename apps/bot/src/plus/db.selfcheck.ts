import assert from 'node:assert/strict';

process.env.ADMIN_TELEGRAM_ID = '42';
process.env.BOT_TOKEN = 'selfcheck';
process.env.DATABASE_URL = 'postgres://selfcheck';
process.env.DONATE_LINK = 'https://example.com';
process.env.REDIS_PASSWORD = 'selfcheck';
process.env.TELEGRAM_API_ROOT = 'http://localhost:8081';

const { isTransientDatabaseConnectError } = await import('./db');

assert.equal(
  isTransientDatabaseConnectError(new Error('Connection terminated due to connection timeout')),
  true,
);
assert.equal(isTransientDatabaseConnectError(new Error('timeout expired')), true);
assert.equal(
  isTransientDatabaseConnectError(new Error('timeout exceeded when trying to connect')),
  true,
);
assert.equal(isTransientDatabaseConnectError(new Error('relation "users" does not exist')), false);
assert.equal(isTransientDatabaseConnectError(new Error('database unavailable')), false);
assert.equal(isTransientDatabaseConnectError(new Error('read ECONNRESET')), true);
assert.equal(
  isTransientDatabaseConnectError(Object.assign(new Error('read failed'), { code: 'ECONNRESET' })),
  true,
);
assert.equal(
  isTransientDatabaseConnectError(new Error('Connection terminated unexpectedly')),
  true,
);
