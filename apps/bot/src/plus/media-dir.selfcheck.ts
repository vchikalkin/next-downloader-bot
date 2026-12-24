import assert from 'node:assert/strict';
import { rm, stat } from 'node:fs/promises';
import { createMediaTempDir } from './media-dir';

const dir = await createMediaTempDir('extract-');

try {
  if (process.platform !== 'win32') {
    const info = await stat(dir);

    assert.equal(info.mode & 0o777, 0o755);
  }
} finally {
  await rm(dir, { force: true, recursive: true });
}
