/** Retry must refund a paid Plus charge that never granted. Already refunded stays put. */
export function shouldRefundFailedPlus(
  recorded: 'duplicate' | 'inserted',
  status: string | null,
): boolean {
  return recorded === 'inserted' || status === 'paid';
}
