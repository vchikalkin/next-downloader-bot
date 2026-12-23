import {
  ERR_FILE_TOO_BIG,
  ERR_FILE_TOO_BIG_PLUS,
  ERR_STREAM,
  ERR_VIDEO_DURATION_EXCEEDED,
} from '@/constants/i18n';
import { type PlanName, PLUS_MAX_DOWNLOAD_BYTES } from '@/constants/limits';

interface SizeLimitError extends Error {
  fileBytes: number | null;
}

export function isProductLimitError(error: unknown): boolean {
  if (!(error instanceof Error)) {
    return false;
  }

  const { message } = error;

  return (
    message === ERR_VIDEO_DURATION_EXCEEDED ||
    message === ERR_STREAM ||
    message.includes('exceeds') ||
    message.includes('max-filesize')
  );
}

export function isSizeLimitError(error: unknown): boolean {
  return (
    error instanceof Error &&
    (error.message.includes('exceeds') || error.message.includes('max-filesize'))
  );
}

export function sizeLimitError(maxBytes: number, fileBytes: number | null = null): Error {
  return Object.assign(new Error(`download failed: exceeds ${String(maxBytes)} bytes`), {
    fileBytes,
  });
}

function fileBytesOf(error: unknown): number | null {
  if (!isSizeLimitError(error) || !('fileBytes' in (error as SizeLimitError))) {
    return null;
  }

  const { fileBytes } = error as SizeLimitError;

  return typeof fileBytes === 'number' ? fileBytes : null;
}

export function plusUnlocksSize(error: unknown): boolean {
  if (!isSizeLimitError(error)) {
    return false;
  }

  const fileBytes = fileBytesOf(error);

  return fileBytes === null || fileBytes <= PLUS_MAX_DOWNLOAD_BYTES;
}

export function sizeLimitReplyKey(error: unknown, plan: PlanName): string {
  const fileBytes = fileBytesOf(error);

  if (plan === 'plus' || (fileBytes !== null && fileBytes > PLUS_MAX_DOWNLOAD_BYTES)) {
    return ERR_FILE_TOO_BIG_PLUS;
  }

  return ERR_FILE_TOO_BIG;
}
