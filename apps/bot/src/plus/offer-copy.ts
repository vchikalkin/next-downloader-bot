import {
  PERIOD_3,
  PERIOD_6,
  PERIOD_MONTH,
  PERIOD_YEAR,
  PLUS_LEAD,
  PLUS_LINE_3,
  PLUS_LINE_6,
  PLUS_LINE_MONTH,
  PLUS_LINE_TRIAL,
  PLUS_LINE_YEAR,
  PLUS_SALES_PAUSED,
  TERMS_TEXT,
} from '@/constants/i18n';
import { type ActiveTariff, activeTariff } from './active-tariff';
import type { PlusPeriod, PlusTariff } from './catalog';

type Translate = (key: string, vars?: Record<string, number | string>) => string;

const lineKeys: Record<PlusPeriod, string> = {
  '1': PLUS_LINE_MONTH,
  '3': PLUS_LINE_3,
  '6': PLUS_LINE_6,
  '12': PLUS_LINE_YEAR,
};

const buttonKeys: Record<PlusPeriod, string> = {
  '1': PERIOD_MONTH,
  '3': PERIOD_3,
  '6': PERIOD_6,
  '12': PERIOD_YEAR,
};

const activeByPeriod: Record<PlusPeriod, ActiveTariff> = {
  '1': 'month',
  '3': '3',
  '6': '6',
  '12': '12',
};

function plusLineKey(period: PlusPeriod): string {
  return lineKeys[period];
}

export function periodButtonKey(period: PlusPeriod): string {
  return buttonKeys[period];
}

export function plusOfferBody(
  t: Translate,
  tariffs: PlusTariff[],
  plusKind: string | null,
  plan: 'free' | 'plus',
): string {
  const active = plan === 'plus' ? activeTariff(plusKind) : null;
  const enabled = tariffs.filter((tariff) => tariff.enabled);
  const lines = [t(PLUS_LEAD), ''];

  if (enabled.length === 0) {
    lines.push(t(PLUS_SALES_PAUSED));
  } else {
    for (const tariff of enabled) {
      const line = t(plusLineKey(tariff.period), { price: tariff.stars });
      const isActive = active === activeByPeriod[tariff.period];

      lines.push(isActive ? `<b>${line}</b>` : line);
    }
  }

  lines.push('', t(PLUS_LINE_TRIAL));

  return lines.join('\n');
}

export function termsMessage(t: Translate, tariffs: PlusTariff[]): string {
  const enabled = tariffs.filter((tariff) => tariff.enabled);
  const plans =
    enabled.length === 0
      ? t(PLUS_SALES_PAUSED)
      : enabled.map((tariff) => t(plusLineKey(tariff.period), { price: tariff.stars })).join('\n');

  return t(TERMS_TEXT, { plans });
}
