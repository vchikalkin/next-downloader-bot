import * as sentry from '@sentry/node';
import { redactSecretsInUnknown } from './utils/redact-secrets';

// tsup define → production; local: NODE_ENV or unset → development
const isProd =
  process.env.SENTRY_BUILD_ENV === 'production' || process.env.NODE_ENV === 'production';

sentry.init({
  dsn: process.env.SENTRY_DSN,
  enabled: Boolean(process.env.SENTRY_DSN),
  environment: isProd ? 'production' : 'development',
  tracesSampleRate: isProd ? 0.1 : 1.0,
  /** Telegram puts the bot token in the URL path, so Sentry's key-name scrubber misses it. */
  beforeBreadcrumb(breadcrumb) {
    return redactSecretsInUnknown(breadcrumb) as typeof breadcrumb;
  },
  beforeSend(event) {
    return redactSecretsInUnknown(event) as typeof event;
  },
  beforeSendSpan(span) {
    return redactSecretsInUnknown(span) as typeof span;
  },
});
