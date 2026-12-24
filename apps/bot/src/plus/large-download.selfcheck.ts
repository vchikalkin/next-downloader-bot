import assert from 'node:assert/strict';
import { withLargeDownloadSlot } from './large-download';
import { runWithPlan } from './plan-context';

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((next) => {
    resolve = next;
  });

  return { promise, resolve };
}

await runWithPlan('plus', async () => {
  const firstEntered = deferred();
  const firstHold = deferred();
  const order: string[] = [];

  const first = withLargeDownloadSlot(async () => {
    order.push('first-start');
    firstEntered.resolve();
    await firstHold.promise;
    order.push('first-end');
  });

  await firstEntered.promise;

  const second = withLargeDownloadSlot(() => {
    order.push('second-start');

    return Promise.resolve();
  });

  await Promise.resolve();
  assert.deepEqual(order, ['first-start']);

  firstHold.resolve();
  await Promise.all([first, second]);
  assert.deepEqual(order, ['first-start', 'first-end', 'second-start']);
});

await runWithPlan('plus', async () => {
  const firstEntered = deferred();
  const firstHold = deferred();
  let isSecondStarted = false;

  const first = withLargeDownloadSlot(async () => {
    firstEntered.resolve();
    await firstHold.promise;
    throw new Error('first failed');
  });

  await firstEntered.promise;

  const second = withLargeDownloadSlot(() => {
    isSecondStarted = true;

    return Promise.resolve();
  });

  firstHold.resolve();
  await assert.rejects(first, /first failed/u);
  await second;
  assert.equal(isSecondStarted, true);
});

await runWithPlan('plus', async () => {
  const order: string[] = [];

  await withLargeDownloadSlot(async () => {
    order.push('outer');
    await withLargeDownloadSlot(() => {
      order.push('inner');

      return Promise.resolve();
    });
  });

  assert.deepEqual(order, ['outer', 'inner']);
});

await runWithPlan('free', async () => {
  const bothEntered = deferred();
  const firstHold = deferred();
  const secondHold = deferred();
  let entered = 0;

  const markEntered = () => {
    entered = entered + 1;

    if (entered === 2) {
      bothEntered.resolve();
    }
  };

  const first = withLargeDownloadSlot(async () => {
    markEntered();
    await firstHold.promise;
  });
  const second = withLargeDownloadSlot(async () => {
    markEntered();
    await secondHold.promise;
  });

  await bothEntered.promise;
  firstHold.resolve();
  secondHold.resolve();
  await Promise.all([first, second]);
});
