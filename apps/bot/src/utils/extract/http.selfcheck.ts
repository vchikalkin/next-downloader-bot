import assert from 'node:assert/strict';
import { mediaFetch, readResponseBuffer } from './http';

const small = new Response(Buffer.from('photo-bytes'), {
  headers: { 'content-length': '11' },
});

const smallBytes = await readResponseBuffer(small, 50);

assert.equal(smallBytes.toString(), 'photo-bytes');

const declaredTooBig = new Response(Buffer.from('tiny'), {
  headers: { 'content-length': '100' },
});

await assert.rejects(
  () => readResponseBuffer(declaredTooBig, 50),
  (error: unknown) => {
    return (
      error instanceof Error &&
      error.message.includes('exceeds') &&
      'fileBytes' in error &&
      error.fileBytes === 100
    );
  },
);

const streamedTooBig = new Response(Buffer.alloc(80));

await assert.rejects(() => readResponseBuffer(streamedTooBig, 50), /exceeds/u);

const manualRedirect = await mediaFetch('http://github.com/', { redirect: 'manual' });
const manualLocation = manualRedirect.headers.get('location');

assert.ok([301, 302, 303, 307, 308].includes(manualRedirect.status));
assert.ok(manualLocation);
assert.equal(new URL(manualLocation, 'http://github.com/').protocol, 'https:');
await manualRedirect.body?.cancel();

const followedRedirect = await mediaFetch('http://github.com/');

assert.equal(followedRedirect.ok, true);
assert.equal(new URL(followedRedirect.url).protocol, 'https:');
await followedRedirect.body?.cancel();
