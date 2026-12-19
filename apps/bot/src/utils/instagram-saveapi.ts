import { ERR_INVALID_INSTAGRAM_RESPONSE, ERR_VIDEO_DURATION_EXCEEDED } from '@/constants/i18n';
import {
  asNumber,
  asString,
  browserUserAgent,
  downloadToTempFile,
  isRecord,
} from './extract';
import type { InstagramDownloadResult } from './instagram';
import { saveApiJson } from './saveapi';
import { assertMaxVideoDuration } from './video-duration';

export interface InstagramSaveApiMedia {
  caption?: string;
  images: string[];
  videoDuration: number | null;
  videoUrl: string | null;
}

/** True only when the current Instagram path failed to fetch media, not a product limit. */
export function isInstagramDownloadFailure(error: unknown): boolean {
  if (!(error instanceof Error) || error.message === ERR_VIDEO_DURATION_EXCEEDED) {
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

export function pickInstagramSaveApiMedia(payload: Record<string, unknown>): InstagramSaveApiMedia {
  const medias = Array.isArray(payload.medias) ? payload.medias.filter(isRecord) : [];
  const videos: string[] = [];
  const images: string[] = [];

  for (const item of medias) {
    const mediaUrl = asString(item.url);

    if (!mediaUrl) {
      continue;
    }

    const type = asString(item.type);

    if (type === 'video') {
      videos.push(mediaUrl);
    } else if (type === 'image') {
      images.push(mediaUrl);
    }
  }

  const meta = isRecord(payload.meta) ? payload.meta : null;
  const caption = meta ? (asString(meta.text) ?? asString(meta.title) ?? undefined) : undefined;
  const videoDuration = meta ? asNumber(meta.duration) : null;

  // Current Instagram path sends the first video and drops carousel photos.
  return {
    caption,
    images: videos.length > 0 ? [] : images,
    videoDuration,
    videoUrl: videos[0] ?? null,
  };
}

export async function downloadInstagramViaSaveApi(url: string): Promise<InstagramDownloadResult> {
  for (let attempt = 1; attempt <= 2; attempt = attempt + 1) {
    const picked = pickInstagramSaveApiMedia(await saveApiJson('/instagram', { url }));

    if (picked.videoUrl) {
      if (picked.videoDuration === null) {
        throw new Error('saveapi duration unknown');
      }

      assertMaxVideoDuration(picked.videoDuration);

      try {
        const filePath = await downloadToTempFile({
          headers: { 'user-agent': browserUserAgent() },
          url: picked.videoUrl,
        });

        return { caption: picked.caption, filePath, images: picked.images };
      } catch (error) {
        const isExpired =
          error instanceof Error &&
          (error.message.includes('410') || error.message.includes('403'));

        if (attempt === 1 && isExpired) {
          continue;
        }

        throw error;
      }
    }

    if (picked.images.length === 0) {
      throw new Error('saveapi missing instagram media');
    }

    return { caption: picked.caption, images: picked.images };
  }

  throw new Error('saveapi download failed');
}
