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

const storyUrl = 'https://www.instagram.com/stories/someuser/1234567890/';
const storyLinks = extractDownloadableUrls(`watch ${storyUrl} please`);

assert.equal(storyLinks.length, 1);
assert.equal(storyLinks[0]?.url, storyUrl);
assert.equal(mediaIdentity(storyUrl), 'instagram:story:1234567890');
assert.equal(
  extractDownloadableUrls(
    'https://www.instagram.com/stories/someuser/1234567890/ https://www.instagram.com/stories/other/9876543210/',
  ).length,
  2,
);
assert.deepEqual(extractDownloadableUrls('https://www.instagram.com/stories/someuser/'), []);
assert.equal(
  extractDownloadableUrls('https://www.instagram.com/stories/highlights/17854360229135492/').length,
  1,
);
assert.equal(extractDownloadableUrls('https://www.instagram.com/reel/ABC123/').length, 1);

const shareUrl = 'https://www.instagram.com/share/KvbSQlwq4';
const shareLinks = extractDownloadableUrls(`watch ${shareUrl} please`);

assert.equal(shareLinks.length, 1);
assert.equal(shareLinks[0]?.url, shareUrl);
assert.equal(extractDownloadableUrls('https://www.instagram.com/share/KvbSQlwq4/').length, 1);
assert.equal(extractDownloadableUrls('https://instagram.com/share/p/BAKO-f_Mje').length, 1);
assert.equal(extractDownloadableUrls('https://www.instagram.com/share/reel/KvbSQlwq4?igsh=xyz').length, 1);
assert.equal(extractDownloadableUrls('https://www.instagram.com/share/reels/KvbSQlwq4/').length, 1);
assert.equal(mediaIdentity(shareUrl), 'instagram.com/share/KvbSQlwq4');
assert.notEqual(mediaIdentity(shareUrl), mediaIdentity('https://www.instagram.com/reel/DhLxf6HOnv5/'));
assert.equal(
  mediaIdentity('https://www.instagram.com/share/reel/KvbSQlwq4'),
  'instagram.com/share/reel/KvbSQlwq4',
);
assert.notEqual(
  mediaIdentity('https://www.instagram.com/share/reel/KvbSQlwq4'),
  mediaIdentity('https://www.instagram.com/reel/KvbSQlwq4/'),
);
assert.equal(
  mediaIdentity('https://www.instagram.com/share/p/BAKO-f_Mje'),
  'instagram.com/share/p/BAKO-f_Mje',
);
assert.notEqual(
  mediaIdentity('https://www.instagram.com/share/p/BAKO-f_Mje'),
  mediaIdentity('https://www.instagram.com/p/BAKO-f_Mje/'),
);

const pinUrl = 'https://www.pinterest.com/pin/189995678016913440/';
const pinItUrl = 'https://pin.it/1IDcxxi';
const countryPin = 'https://ru.pinterest.com/pin/664281013778109217/';
const slugPin = 'https://www.pinterest.co.uk/pin/origami--664281013778109217/';

assert.equal(extractDownloadableUrls(`watch ${pinUrl} please`).length, 1);
assert.equal(extractDownloadableUrls(pinItUrl).length, 1);
assert.equal(extractDownloadableUrls(countryPin).length, 1);
assert.equal(extractDownloadableUrls(slugPin).length, 1);
assert.equal(extractDownloadableUrls('https://www.pinterest.com/pin/1084663891475263837/sent/?sfo=1').length, 1);
assert.equal(extractDownloadableUrls('https://www.pinterest.com/nasa/board/').length, 0);
assert.equal(mediaIdentity(pinUrl), 'pinterest:189995678016913440');
assert.equal(mediaIdentity(countryPin), mediaIdentity('https://www.pinterest.com/pin/664281013778109217/'));
assert.equal(mediaIdentity(slugPin), 'pinterest:664281013778109217');
assert.equal(mediaIdentity(pinItUrl), 'pin.it/1IDcxxi');
assert.notEqual(mediaIdentity(pinItUrl), mediaIdentity('https://www.pinterest.com/pin/1084663891475263837/'));

// Callers take [0] only
assert.equal(links[0]?.url.includes('instagram.com'), true);
