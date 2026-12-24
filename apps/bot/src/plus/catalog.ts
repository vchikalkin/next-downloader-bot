export const defaultPlusPrices = {
  '1': 150,
  '3': 400,
  '6': 700,
  '12': 1100,
} as const;

export type PlusPeriod = keyof typeof defaultPlusPrices;

export const plusPeriods: readonly PlusPeriod[] = ['1', '3', '6', '12'];

export const donateAmounts = [50, 100, 250, 500] as const;

export type DonateAmount = (typeof donateAmounts)[number];

const donateAmountList: readonly number[] = donateAmounts;

export const MIN_PLUS_STARS = 1;
export const MAX_PLUS_STARS = 10_000;

export interface PlusTariff {
  enabled: boolean;
  period: PlusPeriod;
  stars: number;
}

export function isPlusPeriod(value: string): value is PlusPeriod {
  return plusPeriods.includes(value as PlusPeriod);
}

export function isPlusStars(value: number): boolean {
  return Number.isInteger(value) && value >= MIN_PLUS_STARS && value <= MAX_PLUS_STARS;
}

export function plusPayload(period: PlusPeriod, stars: number): string {
  return `plus:${period}:${String(stars)}`;
}

export function donatePayload(amount: DonateAmount): string {
  return `donate:${String(amount)}`;
}

export function parsePayload(
  payload: string,
):
  | { amount: DonateAmount; kind: 'donate' }
  | { kind: 'plus'; months: 1 | 3 | 6 | 12; period: PlusPeriod; stars?: number }
  | null {
  if (payload.startsWith('plus:')) {
    const parts = payload.slice(5).split(':');
    const period = parts[0];

    if (!period || !isPlusPeriod(period) || parts.length > 2) {
      return null;
    }

    if (parts.length === 1) {
      return { kind: 'plus', months: Number(period) as 1 | 3 | 6 | 12, period };
    }

    const stars = Number(parts[1]);

    if (!isPlusStars(stars)) {
      return null;
    }

    return { kind: 'plus', months: Number(period) as 1 | 3 | 6 | 12, period, stars };
  }

  if (payload.startsWith('donate:')) {
    const amount = Number(payload.slice(7));

    if (donateAmountList.includes(amount)) {
      return { amount: amount as DonateAmount, kind: 'donate' };
    }
  }

  return null;
}

export function donateAmount(payload: string): number | null {
  const parsed = parsePayload(payload);

  return parsed?.kind === 'donate' ? parsed.amount : null;
}

export function parseStarPrice(text: string): number | null {
  const trimmed = text.trim();

  if (!/^\d+$/u.test(trimmed)) {
    return null;
  }

  const stars = Number(trimmed);

  return isPlusStars(stars) ? stars : null;
}

export interface PlusCheckoutInput {
  amount: number;
  isRenewal?: boolean;
  monthlyChargeId: string | null;
  payload: string;
  tariff: PlusTariff | null;
}

export function plusCheckoutOk(input: PlusCheckoutInput): boolean {
  const { amount, isRenewal, monthlyChargeId, payload, tariff } = input;
  const parsed = parsePayload(payload);

  if (parsed?.kind !== 'plus' || tariff?.period !== parsed.period) {
    return false;
  }

  const canRenewMonth =
    parsed.period === '1' &&
    (isRenewal === true || (isRenewal === undefined && Boolean(monthlyChargeId)));

  if (canRenewMonth) {
    if (parsed.stars !== undefined) {
      return amount === parsed.stars;
    }

    return isPlusStars(amount);
  }

  if (!tariff.enabled) {
    return false;
  }

  if (parsed.stars !== undefined) {
    return amount === parsed.stars;
  }

  return amount === tariff.stars;
}
