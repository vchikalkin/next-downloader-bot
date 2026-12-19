import assert from 'node:assert/strict';
import { retryDelay } from './net';

const hugeSeconds = new Response(null, { headers: { 'retry-after': '86400' } });

assert.equal(retryDelay(hugeSeconds, 1), 10_000);

const shortSeconds = new Response(null, { headers: { 'retry-after': '2' } });

assert.equal(retryDelay(shortSeconds, 1), 2000);

const farDate = new Date(Date.now() + 86_400_000).toUTCString();
const hugeDate = new Response(null, { headers: { 'retry-after': farDate } });

assert.equal(retryDelay(hugeDate, 1), 10_000);
assert.equal(retryDelay(new Response(null), 1), 500);
