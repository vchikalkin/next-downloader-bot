export const plusPrices = {
  '1': 150,
  '3': 400,
  '6': 700,
  '12': 1100,
} as const;

export type PlusPeriod = keyof typeof plusPrices;

export const donateAmounts = [50, 100, 250, 500] as const;

export type DonateAmount = (typeof donateAmounts)[number];

const plusPeriods: readonly string[] = ['1', '3', '6', '12'];
const donateAmountList: readonly number[] = donateAmounts;

export function plusPayload(period: PlusPeriod): string {
  return `plus:${period}`;
}

export function donatePayload(amount: DonateAmount): string {
  return `donate:${String(amount)}`;
}

export function parsePayload(
  payload: string,
):
  | { amount: DonateAmount; kind: 'donate' }
  | { kind: 'plus'; months: 1 | 3 | 6 | 12; period: PlusPeriod }
  | null {
  if (payload.startsWith('plus:')) {
    const period = payload.slice(5);

    if (plusPeriods.includes(period)) {
      return { kind: 'plus', months: Number(period) as 1 | 3 | 6 | 12, period: period as PlusPeriod };
    }
  }

  if (payload.startsWith('donate:')) {
    const amount = Number(payload.slice(7));

    if (donateAmountList.includes(amount)) {
      return { amount: amount as DonateAmount, kind: 'donate' };
    }
  }

  return null;
}

export function expectedAmount(payload: string): number | null {
  const parsed = parsePayload(payload);

  if (!parsed) {
    return null;
  }

  return parsed.kind === 'plus' ? plusPrices[parsed.period] : parsed.amount;
}
