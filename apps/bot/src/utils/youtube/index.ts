import * as sentry from '@sentry/node';
import { isProductLimitError } from '../product-limit';
import { downloadToFile } from '../yt-dlp';
import { downloadYoutubeViaSaveApi, saveApiKey } from './saveapi';

export async function getYoutubeDownloadUrl(url: string) {
  if (saveApiKey()) {
    try {
      const downloadedPath = await downloadYoutubeViaSaveApi(url);

      return { filePath: downloadedPath };
    } catch (error) {
      // Duration and streams are product limits, not a SaveAPI outage.
      if (isProductLimitError(error)) {
        throw error;
      }

      sentry.captureException(error);
    }
  }

  const filePath = await downloadToFile(url);

  return { filePath };
}
