import * as sentry from '@sentry/node';
import { ERR_VIDEO_DURATION_EXCEEDED } from '@/constants/i18n';
import { saveApiKey } from '../saveapi';
import { downloadToFile } from '../yt-dlp';
import { downloadYoutubeViaSaveApi } from './saveapi';

export async function getYoutubeDownloadUrl(url: string) {
  if (saveApiKey()) {
    try {
      const downloadedPath = await downloadYoutubeViaSaveApi(url);

      return { filePath: downloadedPath };
    } catch (error) {
      // Duration is a product limit, not a SaveAPI outage.
      if (error instanceof Error && error.message === ERR_VIDEO_DURATION_EXCEEDED) {
        throw error;
      }

      sentry.captureException(error);
    }
  }

  const filePath = await downloadToFile(url);

  return { filePath };
}
