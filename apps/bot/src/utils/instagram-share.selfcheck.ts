import assert from 'node:assert/strict';
import { canonicalFromShareHtml, instagramShareHop } from './instagram';

const share = 'https://www.instagram.com/share/KvbSQlwq4';

assert.deepEqual(instagramShareHop('/reel/DhLxf6HOnv5/?igsh=xyz', share), {
  kind: 'media',
  url: 'https://www.instagram.com/reel/DhLxf6HOnv5/?igsh=xyz',
});
assert.deepEqual(
  instagramShareHop('https://www.instagram.com/p/BAKO-f_Mje/', share),
  { kind: 'media', url: 'https://www.instagram.com/p/BAKO-f_Mje/' },
);
assert.deepEqual(
  instagramShareHop('https://www.instagram.com/satakime/reel/DhLxf6HOnv5/', share),
  { kind: 'media', url: 'https://www.instagram.com/satakime/reel/DhLxf6HOnv5/' },
);
assert.deepEqual(instagramShareHop('https://www.instagram.com/share/KvbSQlwq4', 'https://instagram.com/share/KvbSQlwq4'), {
  kind: 'share',
  url: 'https://www.instagram.com/share/KvbSQlwq4',
});
assert.equal(instagramShareHop('https://evil.example/reel/DhLxf6HOnv5/', share), null);
assert.equal(
  instagramShareHop('https://www.instagram.com/accounts/login/?next=/reel/DhLxf6HOnv5/', share),
  null,
);
assert.equal(instagramShareHop('https://www.instagram.com/satakime/', share), null);

const canonicalHtml =
  '<html><head><link rel="canonical" href="https://www.instagram.com/reel/DhLxf6HOnv5/"></head></html>';
const canonical = canonicalFromShareHtml(canonicalHtml);

assert.equal(canonical, 'https://www.instagram.com/reel/DhLxf6HOnv5/');
assert.ok(canonical);
assert.deepEqual(instagramShareHop(canonical, share), {
  kind: 'media',
  url: 'https://www.instagram.com/reel/DhLxf6HOnv5/',
});

const ogHtml = '<html><head><meta property="og:url" content="https://www.instagram.com/p/BAKO-f_Mje/"></head></html>';

assert.equal(canonicalFromShareHtml(ogHtml), 'https://www.instagram.com/p/BAKO-f_Mje/');
assert.equal(canonicalFromShareHtml('<html><head></head></html>'), null);
