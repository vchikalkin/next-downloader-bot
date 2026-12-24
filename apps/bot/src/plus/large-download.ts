import { AsyncLocalStorage } from 'node:async_hooks';
import { MAX_DOWNLOAD_BYTES } from '@/constants/limits';
import { currentLimits } from './plan-context';

// shortcut: one Plus video download at a time, including files under 50 MB. Split when the VPS can take two large jobs.
const largeSlot = {
  busy: false,
  waiters: [] as (() => void)[],
};
const holdingLargeSlot = new AsyncLocalStorage<boolean>();

function acquireLargeSlot(): Promise<void> {
  if (!largeSlot.busy) {
    largeSlot.busy = true;

    return Promise.resolve();
  }

  return new Promise((resolve) => {
    largeSlot.waiters.push(resolve);
  });
}

function releaseLargeSlot(): void {
  const next = largeSlot.waiters.shift();

  if (next) {
    next();

    return;
  }

  largeSlot.busy = false;
}

export async function withLargeDownloadSlot<T>(fn: () => Promise<T>): Promise<T> {
  if (currentLimits().maxBytes <= MAX_DOWNLOAD_BYTES) {
    return fn();
  }

  if (holdingLargeSlot.getStore()) {
    return fn();
  }

  await acquireLargeSlot();

  try {
    return await holdingLargeSlot.run(true, fn);
  } finally {
    releaseLargeSlot();
  }
}
