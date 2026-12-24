import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { withLargeDownloadSlot } from '@/plus/large-download';
import { mediaRoot } from '@/plus/media-dir';
import { currentLimits } from '@/plus/plan-context';
import { isSizeLimitError, sizeLimitError } from '../product-limit';
import { retry } from '../retry';
import { downloadUrlToFile } from './http';
import type { StreamRef } from './types';

const DOWNLOAD_ATTEMPTS = 3;

function describeFetchError(error: unknown): string {
  if (!(error instanceof Error)) {
    return String(error);
  }

  if (error.name === 'AbortError') {
    return 'download timed out';
  }

  if (error.cause instanceof Error) {
    return `${error.message} (${error.cause.message})`;
  }

  if (typeof error.cause === 'string') {
    return `${error.message} (${error.cause})`;
  }

  return error.message;
}

async function fetchToFile(
  url: string,
  filePath: string,
  headers: Record<string, string>,
  attempts: number,
): Promise<void> {
  try {
    await retry(() => downloadUrlToFile(url, filePath, headers, currentLimits().timeoutMs), {
      retries: attempts,
      /** Size limit / hard fail — retrying the same URL will not help. */
      retryCondition: (error) => {
        return !(
          error instanceof Error &&
          (error.message.includes('exceeds') || error.message.includes('410'))
        );
      },
    });
  } catch (error) {
    if (isSizeLimitError(error)) {
      throw error;
    }

    throw new Error(describeFetchError(error));
  }
}

export async function downloadToTempFile(
  stream: StreamRef,
  extension = 'mp4',
  attempts = DOWNLOAD_ATTEMPTS,
): Promise<string> {
  return withLargeDownloadSlot(async () => {
    const dir = await mkdtemp(join(mediaRoot(), 'extract-'));
    const filePath = join(dir, `media.${extension}`);

    try {
      await fetchToFile(stream.url, filePath, stream.headers, attempts);

      return filePath;
    } catch (error) {
      await rm(dir, { force: true, recursive: true }).catch(() => undefined);
      throw error;
    }
  });
}

/** Try the best URL first. If that file is over the plan limit, take the next smaller one. */
export async function downloadFirstFitting(
  urls: string[],
  headers: Record<string, string>,
  extension = 'mp4',
  attempts = DOWNLOAD_ATTEMPTS,
): Promise<string> {
  let lastError: unknown;

  for (const url of urls) {
    try {
      return await downloadToTempFile({ headers, url }, extension, attempts);
    } catch (error) {
      if (!isSizeLimitError(error)) {
        throw error;
      }

      lastError = error;
    }
  }

  if (lastError instanceof Error) {
    throw lastError;
  }

  throw sizeLimitError(currentLimits().maxBytes);
}
