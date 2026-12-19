import { MAX_DOWNLOAD_BYTES } from '@/constants/limits';
import { asNumber, asString, downloadToTempFile, isRecord } from '../extract';
import { saveApiJson } from '../saveapi';
import { assertMaxVideoDuration } from '../video-duration';

const preferredMaxHeight = 480;
/** Cap at 480p: Telegram budget is ~50MB and 720p is heavier than Shorts need. */

export interface YoutubeFormatSize {
  fileSize: number | null;
  quality: string;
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
