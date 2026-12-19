import assert from 'node:assert/strict';
import { readResponseBuffer } from './http';

const small = new Response(Buffer.from('photo-bytes'), {
  headers: { 'content-length': '11' },
});

const smallBytes = await readResponseBuffer(small, 50);

assert.equal(smallBytes.toString(), 'photo-bytes');

const declaredTooBig = new Response(Buffer.from('tiny'), {
  headers: { 'content-length': '100' },
});

await assert.rejects(() => readResponseBuffer(declaredTooBig, 50), /exceeds/u);

const streamedTooBig = new Response(Buffer.alloc(80));

await assert.rejects(() => readResponseBuffer(streamedTooBig, 50), /exceeds/u);
