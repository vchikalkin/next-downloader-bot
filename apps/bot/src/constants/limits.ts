export const MAX_VIDEO_DURATION_SECONDS = 180;
/** Telegram Bot API upload budget (~50MB) without local mode. */
export const MAX_DOWNLOAD_BYTES = 50 * 1024 * 1024;
export const PLUS_MAX_VIDEO_DURATION_SECONDS = 30 * 60;
export const PLUS_MAX_DOWNLOAD_BYTES = 500 * 1024 * 1024;
export const FREE_DOWNLOAD_TIMEOUT_MS = 120_000;
/** 500 MB on a slow CDN still needs more than two minutes. */
export const PLUS_DOWNLOAD_TIMEOUT_MS = 10 * 60_000;
export const PLUS_YOUTUBE_MAX_HEIGHT = 720;
/** SaveAPI fallback when no format is 720p or lower. */
export const PLUS_YOUTUBE_FALLBACK_MAX_HEIGHT = 1080;
export const TRIAL_DAYS = 3;
export const ADMIN_GRANT_DAYS = 7;
export const MONTH_SUBSCRIPTION_SECONDS = 2_592_000;

export type PlanName = 'free' | 'plus';

export interface PlanLimits {
  maxBytes: number;
  maxDurationSeconds: number;
  plan: PlanName;
  timeoutMs: number;
}

export const freeLimits: PlanLimits = {
  maxBytes: MAX_DOWNLOAD_BYTES,
  maxDurationSeconds: MAX_VIDEO_DURATION_SECONDS,
  plan: 'free',
  timeoutMs: FREE_DOWNLOAD_TIMEOUT_MS,
};

export const plusLimits: PlanLimits = {
  maxBytes: PLUS_MAX_DOWNLOAD_BYTES,
  maxDurationSeconds: PLUS_MAX_VIDEO_DURATION_SECONDS,
  plan: 'plus',
  timeoutMs: PLUS_DOWNLOAD_TIMEOUT_MS,
};
