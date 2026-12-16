import { logger } from '../logger';
import { downloadToFile } from '../yt-dlp';
import { downloadYoutubeViaGendownload } from './gendownload';

export interface YoutubeDownloaders {
  gendownload: (url: string) => Promise<string>;
  ytdlp: (url: string) => Promise<string>;
}

const defaultDownloaders: YoutubeDownloaders = {
  gendownload: downloadYoutubeViaGendownload,
  ytdlp: downloadToFile,
};

export async function getYoutubeDownloadUrl(
  url: string,
  downloaders: YoutubeDownloaders = defaultDownloaders,
) {
  try {
    return { filePath: await downloaders.gendownload(url) };
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('err-')) {
      throw error;
    }

    logger.warn(
      { error: error instanceof Error ? error.message : String(error), url },
      'YouTube GenDownload failed, falling back to yt-dlp',
    );
  }

  return { filePath: await downloaders.ytdlp(url) };
}
