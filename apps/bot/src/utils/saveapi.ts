import { asString, createNet, isRecord } from './extract';
import { sleep } from './retry';

const saveApiBase = 'https://api.saveapi.org/v1';
const saveApiJsonTimeoutMs = 60_000;
const saveApiNet = createNet(undefined, saveApiJsonTimeoutMs);

/** Instagram is a fallback: one paid resolve, then stop. */
export const instagramSaveApiAttempts = 1;
/** Pinterest is a fallback: one paid resolve, then stop. */
export const pinterestSaveApiAttempts = 1;
/** TikTok is a fallback: one paid resolve, then stop. */
export const tiktokSaveApiAttempts = 1;
/** YouTube SaveAPI: one attempt, then yt-dlp. */
export const youtubeSaveApiAttempts = 1;

export function saveApiKey(): string | undefined {
  // ponytail: read process.env so selfcheck can import helpers without loading env schema
  return process.env.SAVEAPI_ORG_API_KEY?.trim() || undefined;
}

function saveApiErrorCode(payload: Record<string, unknown>): string | null {
  return isRecord(payload.error) ? asString(payload.error.code) : null;
}

function retryAfterMs(response: Response, attempt: number): number {
  const retryAfter = Number(response.headers.get('retry-after'));

  if (Number.isFinite(retryAfter) && retryAfter >= 0) {
    return Math.min(retryAfter * 1000, 10_000);
  }

  return Math.min(500 * 2 ** (attempt - 1), 10_000);
}

function isRetryableSaveApiFailure(status: number, code: string | null): boolean {
  if (code === 'QUOTA_EXCEEDED') {
    return false;
  }

  return status === 429 || status === 408 || status >= 500;
}

export async function saveApiJson(
  path: string,
  params: Record<string, string>,
  attempts: number,
): Promise<Record<string, unknown>> {
  const key = saveApiKey();

  if (!key) {
    throw new Error('saveapi key missing');
  }

  const url = new URL(`${saveApiBase}${path}`);

  for (const [name, value] of Object.entries(params)) {
    url.searchParams.set(name, value);
  }

  let lastError: Error | undefined;

  for (let attempt = 1; attempt <= attempts; attempt = attempt + 1) {
    let response: Response;

    try {
      response = await saveApiNet(
        url.href,
        { headers: { Authorization: `Bearer ${key}` } },
        1,
      );
    } catch (error) {
      lastError = error instanceof Error ? error : new Error('saveapi request failed');

      if (attempt < attempts) {
        await sleep(Math.min(500 * 2 ** (attempt - 1), 10_000));
        continue;
      }

      throw lastError;
    }

    const payload: unknown = await response.json().catch(() => null);

    if (!isRecord(payload)) {
      lastError = new Error(`saveapi invalid json (${String(response.status)})`);
    } else if (payload.success === true) {
      return payload;
    } else {
      const code = saveApiErrorCode(payload);

      lastError = new Error(`saveapi failed: ${code ?? String(response.status)}`);

      if (attempt < attempts && isRetryableSaveApiFailure(response.status, code)) {
        await sleep(retryAfterMs(response, attempt));
        continue;
      }

      throw lastError;
    }

    if (attempt < attempts && (response.status === 429 || response.status >= 500)) {
      await sleep(retryAfterMs(response, attempt));
      continue;
    }

    throw lastError;
  }

  throw lastError ?? new Error('saveapi request failed');
}
