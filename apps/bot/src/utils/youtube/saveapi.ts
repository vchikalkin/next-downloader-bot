import { rm } from 'node:fs/promises';
import { dirname } from 'node:path';
import { ERR_STREAM } from '@/constants/i18n';
import { PLUS_YOUTUBE_MAX_HEIGHT, PLUS_YOUTUBE_SHORTS_MAX_HEIGHT } from '@/constants/limits';
import { currentLimits } from '@/plus/plan-context';
import { asNumber, asString, downloadToTempFile, isRecord } from '../extract';
import { sizeLimitError } from '../product-limit';
import { saveApiJson, saveApiKey, youtubeSaveApiAttempts } from '../saveapi';
import { assertMaxVideoDuration, probeDurationSeconds } from '../video-duration';

/** Cap at 480p: Telegram budget is ~50MB and 720p is heavier than Shorts need. */
const preferredMaxHeight = 480;

export interface YoutubeFormatSize {
  fileSize: number | null;
  quality: string;
}

export { saveApiKey };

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

function smallestOverLimit(formats: YoutubeFormatSize[], maxBytes: number): number | null {
  let smallest: number | null = null;

  for (const format of formats) {
    if (format.fileSize === null || format.fileSize <= maxBytes) {
      continue;
    }

    if (smallest === null || format.fileSize < smallest) {
      smallest = format.fileSize;
    }
  }

  return smallest;
}

function plusMaxHeight(isShort: boolean): number {
  return isShort ? PLUS_YOUTUBE_SHORTS_MAX_HEIGHT : PLUS_YOUTUBE_MAX_HEIGHT;
}

export function isSaveApiShort(info: Record<string, unknown>, url: string): boolean {
  if (info.is_short === true) {
    return true;
  }

  if (info.is_short === false) {
    return false;
  }

  // shortcut: URL /shorts/ misses watch and youtu.be Shorts; SaveAPI is_short is the real signal
  return /\/shorts\//iu.test(url);
}

/** Prefer 480p; drop lower if needed. Use 720p+ only when nothing at or below 480p exists. */
export function pickYoutubeQuality(
  formats: YoutubeFormatSize[],
  maxBytes = currentLimits().maxBytes,
  plus = currentLimits().plan === 'plus',
  isShort = false,
): string {
  if (plus) {
    const maxHeight = plusMaxHeight(isShort);

    if (formats.length === 0) {
      return isShort ? '720p' : '1080p';
    }

    const best = pickBestQuality(
      formats,
      maxBytes,
      (height) => height <= maxHeight,
      true,
    );

    if (best) {
      return best;
    }

    const hasCappedOrLower = formats.some((format) => {
      const height = qualityHeight(format.quality);

      return height !== null && height <= maxHeight;
    });

    if (!hasCappedOrLower) {
      const higher = pickBestQuality(
        formats,
        maxBytes,
        (height) => height > maxHeight && height <= PLUS_YOUTUBE_MAX_HEIGHT,
        false,
      );

      if (higher) {
        return higher;
      }
    }

    throw sizeLimitError(maxBytes, smallestOverLimit(formats, maxBytes));
  }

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

  throw sizeLimitError(maxBytes, smallestOverLimit(formats, maxBytes));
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

function isLiveInfo(info: Record<string, unknown>): boolean {
  if (info.is_live === true || info.live === true) {
    return true;
  }

  const status = asString(info.live_status)?.toLowerCase();

  return ['is_live', 'is_upcoming', 'post_live'].includes(status ?? '');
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

export async function downloadYoutubeViaSaveApi(url: string): Promise<string> {
  const info = await saveApiJson('/youtube/info', { url }, youtubeSaveApiAttempts);

  if (isLiveInfo(info)) {
    throw new Error(ERR_STREAM);
  }

  const infoDuration = knownDurationSeconds(info.duration_seconds);

  if (infoDuration !== null) {
    assertMaxVideoDuration(infoDuration);
  }

  const quality = pickYoutubeQuality(
    parseFormats(info.formats),
    currentLimits().maxBytes,
    currentLimits().plan === 'plus',
    isSaveApiShort(info, url),
  );
  const created = await saveApiJson('/youtube/create', { quality, url }, youtubeSaveApiAttempts);
  const fileUrl = asString(created.url);

  if (!fileUrl) {
    throw new Error('saveapi missing download url');
  }

  const knownDuration = knownDurationSeconds(created.duration_seconds, info.duration_seconds);

  if (knownDuration !== null) {
    assertMaxVideoDuration(knownDuration);
  }

  const filePath = await downloadToTempFile({ headers: {}, url: fileUrl }, 'mp4', youtubeSaveApiAttempts);

  await assertUnknownDuration(filePath, knownDuration);

  return filePath;
}

export async function assertUnknownDuration(
  filePath: string,
  knownDuration: number | null,
  probe: (path: string) => Promise<number | null> = probeDurationSeconds,
): Promise<void> {
  if (knownDuration !== null) {
    return;
  }

  try {
    assertMaxVideoDuration(await probe(filePath));
  } catch (error) {
    await rm(dirname(filePath), { force: true, recursive: true }).catch(() => undefined);
    throw error;
  }
}
