import assert from 'node:assert/strict';
import { expectedAmount, parsePayload } from './catalog';
import { addUtcMonths, formatPlusDate, laterDate, stackedUntil } from './dates';

assert.equal(formatPlusDate(new Date('2027-01-22T15:04:00Z')), '22.01.2027');
assert.equal(parsePayload('plus:1')?.kind, 'plus');
assert.equal(expectedAmount('plus:12'), 1100);
assert.equal(expectedAmount('donate:250'), 250);
assert.equal(parsePayload('plus:2'), null);
assert.equal(parsePayload('donate:10'), null);

const now = new Date('2026-12-22T00:00:00Z');
const stacked = stackedUntil(new Date('2027-01-22T00:00:00Z'), 3, now);

assert.equal(stacked.toISOString().startsWith('2027-04-22'), true);
assert.equal(laterDate(now, stacked).getTime(), stacked.getTime());
assert.equal(addUtcMonths(now, 1).getUTCMonth(), 0);
