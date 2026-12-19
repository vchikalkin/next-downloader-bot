import { rm } from 'node:fs/promises';
import { dirname } from 'node:path';
import { ERR_INVALID_INSTAGRAM_RESPONSE, ERR_VIDEO_DURATION_EXCEEDED } from '@/constants/i18n';
import { asNumber, asString, browserUserAgent, downloadToTempFile, isRecord } from './extract';
import { instagramSaveApiAttempts, saveApiJson } from './saveapi';
import { assertMaxVideoDuration, probeDurationSeconds } from './video-duration';

/** Same target as the built-in Instagram resolver. */
const preferredWidth = 720;

export interface InstagramSaveApiMedia {
  caption?: string;
  durationSeconds: number | null;
  images: string[];
  videoUrl: string | null;
}

interface SaveApiVideoCandidate {
  url: string;
  width: number | null;
}

function pickSaveApiVideoUrl(videos: SaveApiVideoCandidate[]): string | null {
  if (videos.length === 0) {
    return null;
  }

  let best = videos[0] ?? null;

  for (const candidate of videos) {
    if (candidate.width === null || candidate.width <= 0) {
      continue;
    }

    const bestWidth = best?.width ?? null;

    if (
      bestWidth === null ||
      bestWidth <= 0 ||
      Math.abs(candidate.width - preferredWidth) < Math.abs(bestWidth - preferredWidth)
    ) {
      best = candidate;
    }
  }

  return best?.url ?? null;
}

export function parseInstagramSaveApiMedia(payload: Record<string, unknown>): InstagramSaveApiMedia {
  const medias = Array.isArray(payload.medias) ? payload.medias : [];
  const images: string[] = [];
  const videos: SaveApiVideoCandidate[] = [];

  for (const item of medias) {
    if (!isRecord(item)) {
      continue;
    }

    const mediaUrl = asString(item.url);
    const mediaType = asString(item.type);

    if (!mediaUrl || !mediaType) {
      continue;
    }

    if (mediaType === 'video') {
      videos.push({ url: mediaUrl, width: asNumber(item.width) });
      continue;
    }

    if (mediaType === 'image') {
      images.push(mediaUrl);
    }
  }

  const videoUrl = pickSaveApiVideoUrl(videos);

  const meta = isRecord(payload.meta) ? payload.meta : null;
  const caption = meta ? (asString(meta.text) ?? asString(meta.title) ?? undefined) : undefined;

  return {
    caption,
    durationSeconds: meta ? asNumber(meta.duration) : null,
    images,
    videoUrl,
  };
}

export function shouldFallbackInstagramToSaveApi(error: unknown, hasSaveApiKey: boolean): boolean {
  if (!hasSaveApiKey || !(error instanceof Error)) {
    return false;
  }

  if (error.message === ERR_VIDEO_DURATION_EXCEEDED) {
    return false;
  }

  if (error.message.startsWith('download failed') && error.message.includes('exceeds')) {
    return false;
  }

  return (
    error.message === ERR_INVALID_INSTAGRAM_RESPONSE ||
    error.message === 'download timed out' ||
    error.message.startsWith('download failed') ||
    error.message.startsWith('fetch failed')
  );
}

export async function downloadInstagramViaSaveApi(url: string): Promise<{
  caption?: string;
  filePath?: string;
  images: string[];
}> {
  const payload = await saveApiJson('/instagram', { url }, instagramSaveApiAttempts);
  const media = parseInstagramSaveApiMedia(payload);

  if (media.videoUrl) {
    if (media.durationSeconds !== null) {
      assertMaxVideoDuration(media.durationSeconds);
    }

    const filePath = await downloadToTempFile(
      {
        headers: { 'user-agent': browserUserAgent() },
        url: media.videoUrl,
      },
      'mp4',
      instagramSaveApiAttempts,
    );

    if (media.durationSeconds === null) {
      try {
        assertMaxVideoDuration(await probeDurationSeconds(filePath));
      } catch (error) {
        await rm(dirname(filePath), { force: true, recursive: true }).catch(() => undefined);
        throw error;
      }
    }

    return { caption: media.caption, filePath, images: [] };
  }

  if (media.images.length === 0) {
    throw new Error(ERR_INVALID_INSTAGRAM_RESPONSE);
  }

  return { caption: media.caption, images: media.images };
}
