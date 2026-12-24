/** One date format for every Plus message: 22.01.2027. */
export function formatPlusDate(date: Date): string {
  const day = String(date.getUTCDate()).padStart(2, '0');
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const year = String(date.getUTCFullYear());

  return `${day}.${month}.${year}`;
}

export function addUtcDays(from: Date, days: number): Date {
  return new Date(from.getTime() + days * 24 * 60 * 60 * 1000);
}

export function addUtcMonths(from: Date, months: number): Date {
  const next = new Date(from);

  next.setUTCMonth(next.getUTCMonth() + months);

  return next;
}

export function laterDate(left: Date, right: Date): Date {
  return left.getTime() >= right.getTime() ? left : right;
}

export function stackedUntil(current: Date | null, months: number, now = new Date()): Date {
  const start = current && current.getTime() > now.getTime() ? current : now;

  return addUtcMonths(start, months);
}
