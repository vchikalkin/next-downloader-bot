import { spawnSync } from 'node:child_process';
import { readdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

async function collectSelfchecks(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const found: string[] = [];

  for (const entry of entries) {
    const path = join(dir, entry.name);

    if (entry.isDirectory()) {
      found.push(...(await collectSelfchecks(path)));
      continue;
    }

    if (entry.name.endsWith('.selfcheck.ts')) {
      found.push(path);
    }
  }

  return found;
}

const srcDir = dirname(fileURLToPath(import.meta.url));
const files: string[] = await collectSelfchecks(srcDir);

if (files.length === 0) {
  throw new Error('no selfchecks found');
}

for (const file of files) {
  const result = spawnSync(process.execPath, ['--import', 'tsx', file], {
    stdio: 'inherit',
  });

  if (result.status !== 0) {
    throw new Error(`selfcheck failed: ${file}`);
  }
}
