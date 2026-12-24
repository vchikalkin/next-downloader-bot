import assert from 'node:assert/strict';
import { plusOfferBody, termsMessage } from './offer-copy';

const t = (key: string, vars?: Record<string, number | string>) => {
  if (key === 'plus-lead') {
    return 'lead';
  }

  if (key === 'plus-sales-paused') {
    return 'paused';
  }

  if (key === 'plus-line-trial') {
    return 'trial';
  }

  if (key === 'plus-line-month') {
    return `month ${String(vars?.price)}`;
  }

  if (key === 'plus-line-3') {
    return `3m ${String(vars?.price)}`;
  }

  if (key === 'plus-line-6') {
    return `6m ${String(vars?.price)}`;
  }

  if (key === 'plus-line-year') {
    return `year ${String(vars?.price)}`;
  }

  if (key === 'terms-text') {
    return `terms\n${String(vars?.plans)}\ntrial`;
  }

  return key;
};

const tariffs = [
  { enabled: true, period: '1' as const, stars: 150 },
  { enabled: false, period: '3' as const, stars: 400 },
  { enabled: true, period: '6' as const, stars: 700 },
  { enabled: true, period: '12' as const, stars: 1100 },
];

assert.equal(
  plusOfferBody(t, tariffs, 'month', 'plus'),
  'lead\n\n<b>month 150</b>\n6m 700\nyear 1100\n\ntrial',
);
assert.equal(
  plusOfferBody(
    t,
    tariffs.map((tariff) => ({ ...tariff, enabled: false })),
    null,
    'free',
  ),
  'lead\n\npaused\n\ntrial',
);
assert.equal(termsMessage(t, tariffs), 'terms\nmonth 150\n6m 700\nyear 1100\ntrial');
assert.equal(
  termsMessage(
    t,
    tariffs.map((tariff) => ({ ...tariff, enabled: false })),
  ),
  'terms\npaused\ntrial',
);
