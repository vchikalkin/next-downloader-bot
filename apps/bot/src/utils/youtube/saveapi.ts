import { MAX_DOWNLOAD_BYTES } from '@/constants/limits';
import { asNumber, asString, createNet, downloadToTempFile, isRecord } from '../extract';
import { sleep } from '../retry';
import { assertMaxVideoDuration } from '../video-duration';

const saveApiBase = 'https://api.saveapi.org/v1';
const saveApiJsonTimeoutMs = 60_000;
const saveApiJsonAttempts = 3;
const preferredMaxHeight = 480;
/** Cap at 480p: Telegram budget is ~50MB and 720p is heavier than Shorts need. */
const saveApiNet = createNet(undefined, saveApiJsonTimeoutMs);

export interface YoutubeFormatSize {
  fileSize: number | null;
  quality: string;
}

export function saveApiKey(): string | undefined {
  // ponytail: read process.env so selfcheck can import helpers without loading env schema
  return process.env.SAVEAPI_ORG_API_KEY?.trim() || undefined;
}

function qualityHeight(quality: string): number | null {
  const height = Number.parseInt(quality, 10);

  return Number.isFinite(height) ? height : null;
}

function fitsSize(fileSize: number | null, maxBytes: number): boolean {
  return fileSize === null || fileSize <= maxBytes;
}

interface QualityPick {
  height: number;
  quality: string;
}

function pickBestQuality(
  formats: YoutubeFormatSize[],
  maxBytes: number,
  match: (height: number) => boolean,
  preferHigher: boolean,
): string | null {
  let best: QualityPick | null = null;

  for (const format of formats) {
    const height = qualityHeight(format.quality);

    if (height === null || !match(height) || !fitsSize(format.fileSize, maxBytes)) {
      continue;
    }

    if (
      best === null ||
      (preferHigher ? height > best.height : height < best.height)
    ) {
      best = { height, quality: format.quality };
    }
  }

  return best?.quality ?? null;
}

/** Prefer 480p; drop lower if needed. Use 720p+ only when nothing at or below 480p exists. */
export function pickYoutubeQuality(
  formats: YoutubeFormatSize[],
  maxBytes = MAX_DOWNLOAD_BYTES,
): string {
  if (formats.length === 0) {
    return '480p';
  }

  const atMostPreferred = pickBestQuality(
    formats,
    maxBytes,
    (height) => height <= preferredMaxHeight,
    true,
  );

  if (atMostPreferred) {
    return atMostPreferred;
  }

  const hasPreferredOrLower = formats.some((format) => {
    const height = qualityHeight(format.quality);

    return height !== null && height <= preferredMaxHeight;
  });

  if (!hasPreferredOrLower) {
    const higher = pickBestQuality(
      formats,
      maxBytes,
      (height) => height > preferredMaxHeight,
      false,
    );

    if (higher) {
      return higher;
    }
  }

  throw new Error(`download failed: exceeds ${String(maxBytes)} bytes`);
}

function parseFormats(value: unknown): YoutubeFormatSize[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const formats: YoutubeFormatSize[] = [];

  for (const item of value) {
    if (!isRecord(item)) {
      continue;
    }

    const quality = asString(item.quality);

    if (!quality) {
      continue;
    }

    formats.push({ fileSize: asNumber(item.file_size), quality });
  }

  return formats;
}

function saveApiErrorCode(payload: Record<string, unknown>): string | null {
  return isRecord(payload.error) ? asString(payload.error.code) : null;
}

function retryAfterMs(response: Response, attempt: number): number {
  const retryAfter = Number(response.headers.get('retry-after'));

  if (Number.isFinite(retryAfter) && retryAfter >= 0) {
    return retryAfter * 1000;
  }

  return Math.min(500 * 2 ** (attempt - 1), 10_000);
}

function isRetryableSaveApiFailure(status: number, code: string | null): boolean {
  if (code === 'QUOTA_EXCEEDED') {
    return false;
  }

  return status === 429 || status === 408 || status >= 500;
}

async function saveApiJson(path: string, params: Record<string, string>): Promise<Record<string, unknown>> {
  const key = saveApiKey();

  if (!key) {
    throw new Error('saveapi key missing');
  }

  const url = new URL(`${saveApiBase}${path}`);

  for (const [name, value] of Object.entries(params)) {
    url.searchParams.set(name, value);
  }

  let lastError: Error | undefined;

  for (let attempt = 1; attempt <= saveApiJsonAttempts; attempt = attempt + 1) {
    let response: Response;

    try {
      response = await saveApiNet(
        url.href,
        { headers: { Authorization: `Bearer ${key}` } },
        1,
      );
    } catch (error) {
      lastError = error instanceof Error ? error : new Error('saveapi request failed');

      if (attempt < saveApiJsonAttempts) {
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

      if (attempt < saveApiJsonAttempts && isRetryableSaveApiFailure(response.status, code)) {
        await sleep(retryAfterMs(response, attempt));
        continue;
      }

      throw lastError;
    }

    if (attempt < saveApiJsonAttempts && (response.status === 429 || response.status >= 500)) {
      await sleep(retryAfterMs(response, attempt));
      continue;
    }

    throw lastError;
  }

  throw lastError ?? new Error('saveapi request failed');
}

function knownDurationSeconds(...values: unknown[]): number | null {
  for (const value of values) {
    const duration = asNumber(value);

    if (duration !== null) {
      return duration;
    }
  }

  return null;
}

function assertSaveApiDuration(durationSeconds: number | null): void {
  if (durationSeconds === null) {
    throw new Error('saveapi duration unknown');
  }

  assertMaxVideoDuration(durationSeconds);
}

export async function downloadYoutubeViaSaveApi(url: string): Promise<string> {
  const info = await saveApiJson('/youtube/info', { url });
  const infoDuration = knownDurationSeconds(info.duration_seconds);

  if (infoDuration !== null) {
    assertMaxVideoDuration(infoDuration);
  }

  const quality = pickYoutubeQuality(parseFormats(info.formats));

  for (let attempt = 1; attempt <= 2; attempt = attempt + 1) {
    const created = await saveApiJson('/youtube/create', { quality, url });
    const fileUrl = asString(created.url);

    if (!fileUrl) {
      throw new Error('saveapi missing download url');
    }

    assertSaveApiDuration(knownDurationSeconds(created.duration_seconds, info.duration_seconds));

    try {
      return await downloadToTempFile({ headers: {}, url: fileUrl });
    } catch (error) {
      const isExpired = error instanceof Error && error.message.includes('410');

      if (attempt === 1 && isExpired) {
        continue;
      }

      throw error;
    }
  }

  throw new Error('saveapi download failed');
}
