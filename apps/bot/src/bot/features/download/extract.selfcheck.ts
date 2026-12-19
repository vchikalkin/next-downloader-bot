import assert from 'node:assert/strict';
import { extractDownloadableUrls, mediaIdentity } from './extract';

const text =
  'see https://www.instagram.com/reel/ABC123/ and https://www.youtube.com/watch?v=dQw4w9WgXcQ later';

const links = extractDownloadableUrls(text);

assert.equal(links.length, 2);
assert.ok(links.every((link) => link.url));
assert.ok(links.some((link) => link.url.includes('instagram.com')));
assert.ok(links.some((link) => link.url.includes('youtube.com')));
assert.deepEqual(extractDownloadableUrls('no links here'), []);

const tiktok =
  'https://www.tiktok.com/@user/video/7123456789012345678?is_from_webapp=1&sender_device=pc';

assert.deepEqual(extractDownloadableUrls(tiktok, [{ length: tiktok.length, offset: 0, type: 'url' }]), [
  { url: tiktok },
]);

const withQuery = 'https://www.instagram.com/reel/ABC123/?igsh=xyz';
const withoutSlash = 'https://www.instagram.com/reel/ABC123';

assert.equal(extractDownloadableUrls(`${withoutSlash} ${withQuery}`).length, 1);

assert.equal(
  extractDownloadableUrls(
    'https://www.instagram.com/reel/ABC123/ https://www.instagram.com/reel/ABC123XYZ/',
  ).length,
  2,
);

const watchA = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';
const watchB = 'https://www.youtube.com/watch?v=oHg5SJYRHA0';

assert.equal(extractDownloadableUrls(`${watchA} ${watchB}`).length, 2);
assert.equal(mediaIdentity(watchA), 'youtube:dQw4w9WgXcQ');
assert.equal(mediaIdentity(watchB), 'youtube:oHg5SJYRHA0');
assert.notEqual(mediaIdentity(watchA), mediaIdentity(watchB));
assert.equal(mediaIdentity(`${watchA}&t=12`), mediaIdentity(watchA));
assert.equal(mediaIdentity('https://youtu.be/dQw4w9WgXcQ'), mediaIdentity(watchA));
assert.equal(
  mediaIdentity('https://www.tiktok.com/@user/video/7123456789012345678?is_from_webapp=1'),
  'tiktok:7123456789012345678',
);
assert.equal(mediaIdentity(withoutSlash), mediaIdentity(withQuery));

// Callers take [0] only
assert.equal(links[0]?.url.includes('instagram.com'), true);
