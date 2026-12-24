import assert from 'node:assert/strict';
import {
  decodeUserCache,
  encodeUserCache,
  isPlusActive,
  readCacheRaw,
  TTL_USER_SECONDS,
  userCacheKey,
  withUserCacheTimeout,
} from './user-cache';

assert.equal(TTL_USER_SECONDS, 300);
assert.equal(userCacheKey(42), 'plus:user:42');
assert.equal(encodeUserCache(null), 'null');
assert.equal(decodeUserCache('null'), null);
assert.equal(decodeUserCache('{'), undefined);
assert.equal(decodeUserCache('{"trialUsed":"no"}'), undefined);

const encoded = encodeUserCache({
  monthlyChargeId: 'ch_1',
  plusKind: 'month',
  plusUntil: new Date('2026-12-01T00:00:00.000Z'),
  trialUsed: true,
});

assert.deepEqual(decodeUserCache(encoded), {
  monthlyChargeId: 'ch_1',
  plusKind: 'month',
  plusUntil: '2026-12-01T00:00:00.000Z',
  trialUsed: true,
});

const expiredUntil = decodeUserCache(encoded)?.plusUntil;

assert.equal(expiredUntil !== undefined && expiredUntil !== null, true);
assert.equal(isPlusActive(expiredUntil ?? null, Date.parse('2026-12-23T00:00:00.000Z')), false);
assert.equal(isPlusActive('2026-12-30T00:00:00.000Z', Date.parse('2026-12-23T00:00:00.000Z')), true);
assert.equal(isPlusActive(null), false);

assert.equal(await readCacheRaw(() => Promise.resolve('null')), 'null');
assert.equal(await readCacheRaw(() => Promise.resolve(null)), null);
assert.equal(
  await readCacheRaw(() => Promise.reject(new Error('redis down'))),
  undefined,
);
assert.equal(await withUserCacheTimeout(Promise.resolve('ok'), 'timeout'), 'ok');
assert.equal(
  await withUserCacheTimeout(
    new Promise<string>((resolve) => {
      setTimeout(() => {
        resolve('late');
      }, 250);
    }),
    'timeout',
  ),
  'timeout',
);
