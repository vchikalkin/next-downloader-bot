import { rm } from 'node:fs/promises';
import { dirname } from 'node:path';
import { ERR_INVALID_TIKTOK_RESPONSE } from '@/constants/i18n';
import { browserUserAgent, downloadFirstFitting } from './extract';
import { parseInstagramSaveApiMedia } from './instagram-saveapi';
import { isProductLimitError } from './product-limit';
import { saveApiJson, tiktokSaveApiAttempts } from './saveapi';
import { assertMaxVideoDuration, probeDurationSeconds } from './video-duration';

export function shouldFallbackTiktokToSaveApi(error: unknown, hasSaveApiKey: boolean): boolean {
  if (!hasSaveApiKey) {
    return false;
  }

  return !isProductLimitError(error);
}

export async function downloadTiktokViaSaveApi(url: string): Promise<{
  caption?: string;
  filePath?: string;
  images: string[];
}> {
  const payload = await saveApiJson('/tiktok', { url }, tiktokSaveApiAttempts);
  // SaveAPI uses the same medias[] / meta shape for Instagram, Pinterest, and TikTok.
  const media = parseInstagramSaveApiMedia(payload);

  if (media.videoUrl) {
    if (media.durationSeconds !== null) {
      assertMaxVideoDuration(media.durationSeconds);
    }

    const filePath = await downloadFirstFitting(
      media.videoUrls,
      { 'user-agent': browserUserAgent() },
      'mp4',
      tiktokSaveApiAttempts,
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
    throw new Error(ERR_INVALID_TIKTOK_RESPONSE);
  }

  return { caption: media.caption, images: media.images };
}
