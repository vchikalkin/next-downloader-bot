import { chmod, mkdir, mkdtemp, readdir, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const STALE_MS = 2 * 60 * 60 * 1000;

export function mediaRoot(): string {
  return process.env.MEDIA_DIR?.trim() || tmpdir();
}

/** Mkdtemp is 0700. Local Bot API runs as uid 101 and must enter the dir. */
export async function createMediaTempDir(prefix: string): Promise<string> {
  const dir = await mkdtemp(join(mediaRoot(), prefix));

  await chmod(dir, 0o755);

  return dir;
}

export async function ensureMediaRoot(): Promise<void> {
  await mkdir(mediaRoot(), { recursive: true });
}

export async function sweepStaleDownloads(): Promise<void> {
  const root = mediaRoot();
  const entries = await readdir(root, { withFileTypes: true }).catch(() => []);
  const cutoff = Date.now() - STALE_MS;

  for (const entry of entries) {
    if (!entry.isDirectory()) {
      continue;
    }

    if (!/^(?:extract|yt-dlp)-/u.test(entry.name)) {
      continue;
    }

    const path = join(root, entry.name);
    const info = await stat(path).catch(() => null);

    if (info && info.mtimeMs < cutoff) {
      await rm(path, { force: true, recursive: true }).catch(() => undefined);
    }
  }
}
