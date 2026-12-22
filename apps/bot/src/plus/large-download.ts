import { ERR_LARGE_FILE_BUSY } from '@/constants/i18n';
import { MAX_DOWNLOAD_BYTES } from '@/constants/limits';
import { currentLimits } from './plan-context';

// shortcut: one Plus video download at a time, including files under 50 MB. Split when the VPS can take two large jobs.
const largeSlot = { isBusy: false };

export async function withLargeDownloadSlot<T>(fn: () => Promise<T>): Promise<T> {
  if (currentLimits().maxBytes <= MAX_DOWNLOAD_BYTES) {
    return fn();
  }

  if (largeSlot.isBusy) {
    throw new Error(ERR_LARGE_FILE_BUSY);
  }

  largeSlot.isBusy = true;

  try {
    return await fn();
  } finally {
    // Node is single-threaded: acquire and release never overlap.
    // eslint-disable-next-line require-atomic-updates -- lock release after await
    largeSlot.isBusy = false;
  }
}
