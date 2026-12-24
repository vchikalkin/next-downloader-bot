/** Shared Redis callers skip or fail open unless the client is ready. */
export function isRedisReady(status: string): boolean {
  return status === 'ready';
}
