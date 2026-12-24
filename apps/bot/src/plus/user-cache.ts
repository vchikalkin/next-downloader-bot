/** 5 minutes. Invalidation on write is the source of freshness; TTL only covers a missed DEL. */
export const TTL_USER_SECONDS = 5 * 60;

export interface CachedUserFields {
  monthlyChargeId: string | null;
  plusKind: string | null;
  plusUntil: string | null;
  trialUsed: boolean;
}

export function userCacheKey(telegramId: number): string {
  return `plus:user:${String(telegramId)}`;
}

export interface UserCacheSource {
  monthlyChargeId: string | null;
  plusKind: string | null;
  plusUntil: Date | null;
  trialUsed: boolean;
}

export function encodeUserCache(user: UserCacheSource | null): string {
  if (!user) {
    return 'null';
  }

  return JSON.stringify({
    monthlyChargeId: user.monthlyChargeId,
    plusKind: user.plusKind,
    plusUntil: user.plusUntil ? user.plusUntil.toISOString() : null,
    trialUsed: user.trialUsed,
  } satisfies CachedUserFields);
}

export function decodeUserCache(raw: string): CachedUserFields | null | undefined {
  if (raw === 'null') {
    return null;
  }

  try {
    const parsed: unknown = JSON.parse(raw);

    if (typeof parsed !== 'object' || parsed === null) {
      return undefined;
    }

    const value = parsed as Partial<CachedUserFields>;

    if (
      typeof value.trialUsed !== 'boolean' ||
      (value.monthlyChargeId !== null && typeof value.monthlyChargeId !== 'string') ||
      (value.plusKind !== null && typeof value.plusKind !== 'string') ||
      (value.plusUntil !== null && typeof value.plusUntil !== 'string')
    ) {
      return undefined;
    }

    return {
      monthlyChargeId: value.monthlyChargeId ?? null,
      plusKind: value.plusKind ?? null,
      plusUntil: value.plusUntil ?? null,
      trialUsed: value.trialUsed,
    };
  } catch {
    return undefined;
  }
}

export function isPlusActive(plusUntil: Date | string | null, now = Date.now()): boolean {
  if (!plusUntil) {
    return false;
  }

  const time = plusUntil instanceof Date ? plusUntil.getTime() : Date.parse(plusUntil);

  return Number.isFinite(time) && time > now;
}

/** Redis miss stays `null`. A thrown Redis error becomes `undefined` so the caller reads Postgres. */
export async function readCacheRaw(
  get: () => Promise<string | null>,
): Promise<string | null | undefined> {
  try {
    return await get();
  } catch {
    return undefined;
  }
}

/** Ioredis queues commands while Redis is down. Cache must not stall a download. */
export async function withUserCacheTimeout<T>(work: Promise<T>, fallback: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;

  work.catch(() => undefined);

  try {
    return await Promise.race([
      work,
      new Promise<T>((resolve) => {
        timer = setTimeout(() => {
          resolve(fallback);
        }, 200);
      }),
    ]);
  } finally {
    if (timer) {
      clearTimeout(timer);
    }
  }
}
