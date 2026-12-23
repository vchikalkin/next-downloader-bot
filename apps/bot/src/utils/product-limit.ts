import { ERR_STREAM, ERR_VIDEO_DURATION_EXCEEDED } from '@/constants/i18n';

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
