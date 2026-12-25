import { rm } from 'node:fs/promises';
import { dirname } from 'node:path';
import { ERR_INVALID_INSTAGRAM_RESPONSE } from '@/constants/i18n';
import { currentLimits } from '@/plus/plan-context';
import { asNumber, asString, browserUserAgent, downloadFirstFitting, isRecord } from './extract';
import { isProductLimitError } from './product-limit';
import { instagramSaveApiAttempts, saveApiJson } from './saveapi';
import { assertMaxVideoDuration, probeDurationSeconds } from './video-duration';

/** Same target as the built-in Instagram resolver. */
const preferredWidth = 720;

export interface InstagramSaveApiMedia {
  caption?: string;
  durationSeconds: number | null;
  images: string[];
  videoUrl: string | null;
  videoUrls: string[];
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

    if (currentLimits().plan === 'plus') {
      if (bestWidth === null || bestWidth <= 0 || candidate.width > bestWidth) {
        best = candidate;
      }

      continue;
    }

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

function rankedSaveApiVideoUrls(videos: SaveApiVideoCandidate[]): string[] {
  const preferred = pickSaveApiVideoUrl(videos);

  if (currentLimits().plan !== 'plus') {
    return preferred ? [preferred] : [];
  }

  const ranked: SaveApiVideoCandidate[] = [];

  for (const candidate of videos) {
    const width = candidate.width ?? 0;
    const index = ranked.findIndex((current) => (current.width ?? 0) < width);

    if (index === -1) {
      ranked.push(candidate);
    } else {
      ranked.splice(index, 0, candidate);
    }
  }

  const urls: string[] = [];

  for (const candidate of ranked) {
    if (!urls.includes(candidate.url)) {
      urls.push(candidate.url);
    }
  }

  return urls;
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
  const videoUrls = rankedSaveApiVideoUrls(videos);

  const meta = isRecord(payload.meta) ? payload.meta : null;
  const caption = meta ? (asString(meta.text) ?? asString(meta.title) ?? undefined) : undefined;

  return {
    caption,
    durationSeconds: meta ? asNumber(meta.duration) : null,
    images,
    videoUrl,
    videoUrls,
  };
}

export function shouldFallbackInstagramToSaveApi(error: unknown, hasSaveApiKey: boolean): boolean {
  if (!hasSaveApiKey || !(error instanceof Error) || isProductLimitError(error)) {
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

    const filePath = await downloadFirstFitting(
      media.videoUrls,
      { 'user-agent': browserUserAgent() },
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
