import assert from 'node:assert/strict';
import { assertPublicHttpUrl } from './public-url';

await assert.rejects(() => assertPublicHttpUrl('http://127.0.0.1/secret'), /blocked url/u);
await assert.rejects(() => assertPublicHttpUrl('http://localhost/'), /blocked url/u);
await assert.rejects(() => assertPublicHttpUrl('http://redis:6379/'), /blocked url/u);
await assert.rejects(() => assertPublicHttpUrl('http://telegram-bot-api:8081/'), /blocked url/u);
await assert.rejects(() => assertPublicHttpUrl('http://192.168.0.10/'), /blocked url/u);
await assert.rejects(() => assertPublicHttpUrl('http://10.0.0.5/'), /blocked url/u);
await assert.rejects(() => assertPublicHttpUrl('file:///etc/passwd'), /blocked url/u);

const publicIp = await assertPublicHttpUrl('https://1.1.1.1/');

assert.equal(publicIp.hostname, '1.1.1.1');
