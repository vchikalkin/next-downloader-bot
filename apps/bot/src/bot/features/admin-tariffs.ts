import { InlineKeyboard } from 'grammy';
import { isPlusPeriod, type PlusPeriod, type PlusTariff } from '@/plus/catalog';

export interface TariffsMenuCopy {
  back: string;
  confirmOff: (name: string) => string;
  disable: string;
  editPrice: string;
  enable: string;
  listOff: string;
  name: (period: PlusPeriod) => string;
  off: string;
  on: string;
  price: (stars: number) => string;
  title: string;
}

export type TariffsCallback =
  | { type: 'list' }
  | { period: PlusPeriod; type: 'card' }
  | { period: PlusPeriod; type: 'price' }
  | { period: PlusPeriod; type: 'ask-off' }
  | { period: PlusPeriod; type: 'off' }
  | { period: PlusPeriod; type: 'on' };

export function parseTariffsCallback(data: string): TariffsCallback | null {
  if (data === 'at:l') {
    return { type: 'list' };
  }

  const match = data.match(/^at:([tpxdo]):([136]|12)$/u);

  if (!match?.[1] || !match[2] || !isPlusPeriod(match[2])) {
    return null;
  }

  const period = match[2];

  if (match[1] === 't') {
    return { period, type: 'card' };
  }

  if (match[1] === 'p') {
    return { period, type: 'price' };
  }

  if (match[1] === 'x') {
    return { period, type: 'ask-off' };
  }

  if (match[1] === 'd') {
    return { period, type: 'off' };
  }

  return { period, type: 'on' };
}

export function tariffListLabel(tariff: PlusTariff, copy: TariffsMenuCopy): string {
  const base = `★ ${copy.name(tariff.period)} · ${String(tariff.stars)}`;

  return tariff.enabled ? base : `${base} · ${copy.listOff}`;
}

export function tariffsListKeyboard(tariffs: PlusTariff[], copy: TariffsMenuCopy): InlineKeyboard {
  const keyboard = new InlineKeyboard();

  for (const tariff of tariffs) {
    keyboard.text(tariffListLabel(tariff, copy), `at:t:${tariff.period}`).row();
  }

  return keyboard;
}

export function tariffCardText(tariff: PlusTariff, copy: TariffsMenuCopy): string {
  return [
    copy.name(tariff.period),
    copy.price(tariff.stars),
    tariff.enabled ? copy.on : copy.off,
  ].join('\n');
}

export function tariffCardKeyboard(tariff: PlusTariff, copy: TariffsMenuCopy): InlineKeyboard {
  const keyboard = new InlineKeyboard().text(copy.editPrice, `at:p:${tariff.period}`).row();

  if (tariff.enabled) {
    keyboard.text(copy.disable, `at:x:${tariff.period}`).row();
  } else {
    keyboard.text(copy.enable, `at:o:${tariff.period}`).row();
  }

  return keyboard.text(copy.back, 'at:l');
}

export function tariffBackKeyboard(copy: TariffsMenuCopy, period: PlusPeriod): InlineKeyboard {
  return new InlineKeyboard().text(copy.back, `at:t:${period}`);
}

export function tariffConfirmOffKeyboard(copy: TariffsMenuCopy, period: PlusPeriod): InlineKeyboard {
  return new InlineKeyboard()
    .text(copy.disable, `at:d:${period}`)
    .row()
    .text(copy.back, `at:t:${period}`);
}
