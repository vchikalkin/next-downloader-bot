import assert from 'node:assert/strict';
import { withDownloadSlot } from './download-slot';

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((next) => {
    resolve = next;
  });

  return { promise, resolve };
}

const holds = Array.from({ length: 8 }, () => deferred());
const entered = deferred();
let started = 0;

const running = holds.map((hold) => {
  return withDownloadSlot(async () => {
    started = started + 1;

    if (started === 8) {
      entered.resolve();
    }

    await hold.promise;
  });
});

await entered.promise;

let isNinthStarted = false;
const ninth = withDownloadSlot(() => {
  isNinthStarted = true;

  return Promise.resolve();
});

await Promise.resolve();
assert.equal(isNinthStarted, false);

holds[0]?.resolve();
await ninth;
assert.equal(isNinthStarted, true);

for (const hold of holds.slice(1)) {
  hold.resolve();
}

await Promise.all(running);
