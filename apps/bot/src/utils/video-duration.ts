import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { ERR_VIDEO_DURATION_EXCEEDED } from '@/constants/i18n';
import { MAX_VIDEO_DURATION_SECONDS } from '@/constants/limits';

const execFileAsync = promisify(execFile);
const FFPROBE_TIMEOUT_MS = 15_000;

/** Fail-closed: unknown duration must not download. */
export function assertMaxVideoDuration(durationSeconds: number | null): void {
  if (durationSeconds === null || durationSeconds > MAX_VIDEO_DURATION_SECONDS) {
    throw new Error(ERR_VIDEO_DURATION_EXCEEDED);
  }
}

export async function probeDurationSeconds(filePath: string): Promise<number | null> {
  try {
    const { stdout } = await execFileAsync(
      'ffprobe',
      [
        '-v',
        'error',
        '-show_entries',
        'format=duration',
        '-of',
        'default=noprint_wrappers=1:nokey=1',
        filePath,
      ],
      { timeout: FFPROBE_TIMEOUT_MS },
    );
    const parsed = Number(stdout.trim());

    return Number.isFinite(parsed) ? parsed : null;
  } catch {
    return null;
  }
}
