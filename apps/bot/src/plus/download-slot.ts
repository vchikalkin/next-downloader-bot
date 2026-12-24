// shortcut: eight downloads at once, same cap as the bot runner used before Plus waiters.
const downloadSlot = {
  active: 0,
  limit: 8,
  waiters: [] as (() => void)[],
};

function acquireDownloadSlot(): Promise<void> {
  if (downloadSlot.active < downloadSlot.limit) {
    downloadSlot.active = downloadSlot.active + 1;

    return Promise.resolve();
  }

  return new Promise((resolve) => {
    downloadSlot.waiters.push(resolve);
  });
}

function releaseDownloadSlot(): void {
  const next = downloadSlot.waiters.shift();

  if (next) {
    next();

    return;
  }

  downloadSlot.active = downloadSlot.active - 1;
}

export async function withDownloadSlot<T>(fn: () => Promise<T>): Promise<T> {
  await acquireDownloadSlot();

  try {
    return await fn();
  } finally {
    releaseDownloadSlot();
  }
}
