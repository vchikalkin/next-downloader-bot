import assert from 'node:assert/strict';
import { cluster } from 'radashi';
import { mediaCacheKeys } from './cache-keys';
import { parseCachedPhotoIds, shouldSendPhotoAlbum } from './photo-cache';

assert.equal(shouldSendPhotoAlbum(1), false);
assert.equal(shouldSendPhotoAlbum(2), true);
assert.equal(shouldSendPhotoAlbum(10), true);
assert.deepEqual(
  cluster(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k'], 10).map((chunk) =>
    shouldSendPhotoAlbum(chunk.length),
  ),
  [true, false],
);

assert.deepEqual(parseCachedPhotoIds(JSON.stringify(['a', 'b'])), ['a', 'b']);
assert.equal(parseCachedPhotoIds(null), null);
assert.equal(parseCachedPhotoIds('[]'), null);
assert.equal(parseCachedPhotoIds('{"id":"a"}'), null);
assert.equal(parseCachedPhotoIds('["a", 1]'), null);
assert.equal(parseCachedPhotoIds('not-json'), null);

const url = 'https://www.youtube.com/watch?v=dQw4w9wgGcQ';
const free = mediaCacheKeys(url, 'free');
const plus = mediaCacheKeys(url, 'plus');

assert.notEqual(free.video, plus.video);
assert.equal(free.video.startsWith('video:free:'), true);
assert.equal(plus.video.startsWith('video:plus:s720:'), true);
