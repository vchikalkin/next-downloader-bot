import assert from 'node:assert/strict';
import { isRedisReady } from './redis-ready';

assert.equal(isRedisReady('ready'), true);
assert.equal(isRedisReady('connect'), false);
assert.equal(isRedisReady('connecting'), false);
assert.equal(isRedisReady('reconnecting'), false);
assert.equal(isRedisReady('close'), false);
assert.equal(isRedisReady('end'), false);
assert.equal(isRedisReady('wait'), false);
