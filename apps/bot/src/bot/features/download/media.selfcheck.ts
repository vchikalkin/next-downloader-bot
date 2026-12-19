import assert from 'node:assert/strict';
import { parseCachedPhotoIds } from './photo-cache';

assert.deepEqual(parseCachedPhotoIds(JSON.stringify(['a', 'b'])), ['a', 'b']);
assert.equal(parseCachedPhotoIds(null), null);
assert.equal(parseCachedPhotoIds('[]'), null);
assert.equal(parseCachedPhotoIds('{"id":"a"}'), null);
assert.equal(parseCachedPhotoIds('["a", 1]'), null);
assert.equal(parseCachedPhotoIds('not-json'), null);
