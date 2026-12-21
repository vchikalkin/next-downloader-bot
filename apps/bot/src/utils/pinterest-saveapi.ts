import { rm } from 'node:fs/promises';
import { dirname } from 'node:path';
import { ERR_INVALID_PINTEREST_RESPONSE, ERR_VIDEO_DURATION_EXCEEDED } from '@/constants/i18n';
import { browserUserAgent, downloadToTempFile } from './extract';
import { parseInstagramSaveApiMedia } from './instagram-saveapi';
import { pinterestSaveApiAttempts, saveApiJson } from './saveapi';
import { assertMaxVideoDuration, probeDurationSeconds } from './video-duration';

export function shouldFallbackPinterestToSaveApi(error: unknown, hasSaveApiKey: boolean): boolean {
  if (!hasSaveApiKey) {
    return false;
  }

  return !(error instanceof Error && error.message === ERR_VIDEO_DURATION_EXCEEDED);
}

export async function downloadPinterestViaSaveApi(url: string): Promise<{
  caption?: string;
  filePath?: string;
  images: string[];
}> {
  const payload = await saveApiJson('/pinterest', { url }, pinterestSaveApiAttempts);
  // SaveAPI uses the same medias[] / meta shape for Instagram and Pinterest.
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
      pinterestSaveApiAttempts,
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
    throw new Error(ERR_INVALID_PINTEREST_RESPONSE);
  }

  return { caption: media.caption, images: media.images };
}
