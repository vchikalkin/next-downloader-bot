import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import {
  ERR_VIDEO_DURATION_EXCEEDED,
  ERR_VIDEO_DURATION_UNKNOWN,
  ERR_VIDEO_TOO_LONG,
} from '@/constants/i18n';
import { PLUS_MAX_VIDEO_DURATION_SECONDS } from '@/constants/limits';
import { currentLimits } from '@/plus/plan-context';

const execFileAsync = promisify(execFile);
const FFPROBE_TIMEOUT_MS = 15_000;

interface VideoDurationError extends Error {
  durationSeconds: number | null;
}

function videoDurationError(durationSeconds: number | null): VideoDurationError {
  return Object.assign(new Error(ERR_VIDEO_DURATION_EXCEEDED), { durationSeconds });
}

function durationSecondsOf(error: unknown): number | null {
  if (
    !(error instanceof Error) ||
    error.message !== ERR_VIDEO_DURATION_EXCEEDED ||
    !('durationSeconds' in error)
  ) {
    return null;
  }

  return typeof error.durationSeconds === 'number' ? error.durationSeconds : null;
}

/** Fail-closed: unknown duration must not download. */
export function assertMaxVideoDuration(durationSeconds: number | null): void {
  if (durationSeconds === null || durationSeconds > currentLimits().maxDurationSeconds) {
    throw videoDurationError(durationSeconds);
  }
}

export function plusUnlocksDuration(error: unknown): boolean {
  const durationSeconds = durationSecondsOf(error);

  return durationSeconds !== null && durationSeconds <= PLUS_MAX_VIDEO_DURATION_SECONDS;
}

export function durationReplyKey(error: unknown): string {
  const durationSeconds = durationSecondsOf(error);

  if (durationSeconds === null) {
    return ERR_VIDEO_DURATION_UNKNOWN;
  }

  if (durationSeconds > PLUS_MAX_VIDEO_DURATION_SECONDS) {
    return ERR_VIDEO_TOO_LONG;
  }

  return ERR_VIDEO_DURATION_EXCEEDED;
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
