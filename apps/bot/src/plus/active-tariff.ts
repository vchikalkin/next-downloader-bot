export type ActiveTariff = 'month' | '3' | '6' | '12' | 'trial';

export function activeTariff(plusKind: string | null): ActiveTariff | null {
  if (plusKind === 'month') {
    return 'month';
  }

  if (plusKind === 'prepaid-3') {
    return '3';
  }

  if (plusKind === 'prepaid-6') {
    return '6';
  }

  if (plusKind === 'prepaid-12') {
    return '12';
  }

  if (plusKind === 'trial') {
    return 'trial';
  }

  return null;
}
