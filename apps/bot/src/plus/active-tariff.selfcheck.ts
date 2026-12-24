import assert from 'node:assert/strict';
import { activeTariff } from './active-tariff';

assert.equal(activeTariff('month'), 'month');
assert.equal(activeTariff('prepaid-3'), '3');
assert.equal(activeTariff('prepaid-6'), '6');
assert.equal(activeTariff('prepaid-12'), '12');
assert.equal(activeTariff('trial'), 'trial');
assert.equal(activeTariff('admin'), null);
assert.equal(activeTariff(null), null);
