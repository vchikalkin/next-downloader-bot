import { logger } from '../logger';
import { downloadToFile } from '../yt-dlp';
import { downloadYoutubeViaGendownload } from './gendownload';

export async function getYoutubeDownloadUrl(url: string) {
  try {
    return { filePath: await downloadYoutubeViaGendownload(url) };
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('err-')) {
      throw error;
    }

    logger.warn(
      { error: error instanceof Error ? error.message : String(error), url },
      'YouTube GenDownload failed, falling back to yt-dlp',
    );
  }

  return { filePath: await downloadToFile(url) };
}
