import assert from 'node:assert/strict';
import {
  defaultPlusPrices,
  donateAmount,
  parsePayload,
  parseStarPrice,
  plusCheckoutOk,
  plusPayload,
} from './catalog';

assert.equal(defaultPlusPrices['1'], 150);
assert.equal(plusPayload('12', 1100), 'plus:12:1100');
assert.deepEqual(parsePayload('plus:1'), { kind: 'plus', months: 1, period: '1' });
assert.deepEqual(parsePayload('plus:3:400'), { kind: 'plus', months: 3, period: '3', stars: 400 });
assert.equal(parsePayload('plus:2'), null);
assert.equal(parsePayload('plus:3:0'), null);
assert.equal(parsePayload('plus:3:400:1'), null);
assert.equal(donateAmount('donate:250'), 250);
assert.equal(parseStarPrice('200'), 200);
assert.equal(parseStarPrice('0'), null);
assert.equal(parseStarPrice('10.5'), null);
assert.equal(parseStarPrice('10001'), null);

const month = { enabled: true, period: '1' as const, stars: 200 };
const prepaid = { enabled: true, period: '3' as const, stars: 500 };

assert.equal(
  plusCheckoutOk({
    amount: 400,
    monthlyChargeId: null,
    payload: 'plus:3:400',
    tariff: prepaid,
  }),
  true,
);
assert.equal(
  plusCheckoutOk({
    amount: 400,
    monthlyChargeId: null,
    payload: 'plus:3',
    tariff: prepaid,
  }),
  false,
);
assert.equal(
  plusCheckoutOk({
    amount: 500,
    monthlyChargeId: null,
    payload: 'plus:3',
    tariff: prepaid,
  }),
  true,
);
assert.equal(
  plusCheckoutOk({
    amount: 400,
    monthlyChargeId: null,
    payload: 'plus:3:400',
    tariff: { ...prepaid, enabled: false },
  }),
  false,
);
assert.equal(
  plusCheckoutOk({
    amount: 400,
    monthlyChargeId: null,
    payload: 'plus:3:400',
    tariff: { ...prepaid, stars: 500 },
  }),
  true,
);
assert.equal(
  plusCheckoutOk({
    amount: 150,
    monthlyChargeId: 'ch_1',
    payload: 'plus:1',
    tariff: { ...month, enabled: false },
  }),
  true,
);
assert.equal(
  plusCheckoutOk({
    amount: 150,
    isRenewal: false,
    monthlyChargeId: 'ch_1',
    payload: 'plus:1:150',
    tariff: { ...month, enabled: false },
  }),
  false,
);
assert.equal(
  plusCheckoutOk({
    amount: 150,
    isRenewal: true,
    monthlyChargeId: null,
    payload: 'plus:1:150',
    tariff: { ...month, enabled: false },
  }),
  true,
);
assert.equal(
  plusCheckoutOk({
    amount: 400,
    monthlyChargeId: null,
    payload: 'plus:3:400',
    tariff: { ...prepaid, enabled: false },
  }),
  false,
);
assert.equal(
  plusCheckoutOk({
    amount: 200,
    monthlyChargeId: null,
    payload: 'plus:1:200',
    tariff: month,
  }),
  true,
);
assert.equal(
  plusCheckoutOk({
    amount: 1,
    monthlyChargeId: 'ch_1',
    payload: 'plus:1:150',
    tariff: month,
  }),
  false,
);
assert.equal(
  plusCheckoutOk({
    amount: 150,
    monthlyChargeId: 'ch_1',
    payload: 'plus:1:150',
    tariff: month,
  }),
  true,
);
assert.equal(
  plusCheckoutOk({
    amount: 0,
    monthlyChargeId: 'ch_1',
    payload: 'plus:1',
    tariff: month,
  }),
  false,
);
