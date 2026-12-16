import assert from 'node:assert/strict';
import { isAllowedGendownloadUrl, pickGendownloadMp4Url } from './gendownload';

assert.equal(isAllowedGendownloadUrl('https://dl.gendownload.com/api/stream?t=abc&i=4'), true);
assert.equal(isAllowedGendownloadUrl('https://gendownload.com/api/stream?t=abc&i=0'), true);
assert.equal(isAllowedGendownloadUrl('http://dl.gendownload.com/api/stream?t=abc&i=4'), false);
assert.equal(isAllowedGendownloadUrl('https://evil.example/api/stream?t=abc&i=4'), false);
assert.equal(isAllowedGendownloadUrl('not a url'), false);

assert.equal(
  pickGendownloadMp4Url([
    { ext: 'mp4', label: '1080p', type: 'video', url: 'https://dl.gendownload.com/api/stream?t=a&i=0' },
    { ext: 'mp4', label: '720p', type: 'video', url: 'https://dl.gendownload.com/api/stream?t=a&i=1' },
    { ext: 'mp4', label: '360p', type: 'video', url: 'https://dl.gendownload.com/api/stream?t=a&i=4' },
    { ext: 'mp4', label: '240p', type: 'video', url: 'https://dl.gendownload.com/api/stream?t=a&i=5' },
    { ext: 'mp3', label: 'Audio', type: 'audio', url: 'https://dl.gendownload.com/api/stream?t=a&i=7' },
  ]),
  'https://dl.gendownload.com/api/stream?t=a&i=1',
);

assert.equal(
  pickGendownloadMp4Url([
    { ext: 'mp4', label: '240p', type: 'video', url: 'https://dl.gendownload.com/api/stream?t=b&i=0' },
    { ext: 'mp4', label: '144p', type: 'video', url: 'https://dl.gendownload.com/api/stream?t=b&i=1' },
  ]),
  'https://dl.gendownload.com/api/stream?t=b&i=0',
);

assert.equal(
  pickGendownloadMp4Url([
    { ext: 'mp4', label: '720p', type: 'video', url: 'https://evil.example/video.mp4' },
    { ext: 'mp4', label: '480p', type: 'video', url: 'https://dl.gendownload.com/api/stream?t=c&i=3' },
  ]),
  'https://dl.gendownload.com/api/stream?t=c&i=3',
);

assert.equal(pickGendownloadMp4Url([]), null);
assert.equal(pickGendownloadMp4Url(null), null);
