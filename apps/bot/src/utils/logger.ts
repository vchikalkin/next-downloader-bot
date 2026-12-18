import createLogger from 'pino';
import { redactSecrets, redactSecretsInUnknown } from './redact-secrets';

export const logger = createLogger({
  hooks: {
    logMethod(args, method) {
      method.apply(
        this,
        args.map((arg) => {
          if (typeof arg === 'string') {
            return redactSecrets(arg);
          }

          return redactSecretsInUnknown(arg);
        }) as typeof args,
      );
    },
  },
  serializers: {
    err(error: unknown) {
      const serialized = createLogger.stdSerializers.err(
        error instanceof Error ? error : new Error(String(error)),
      );

      return redactSecretsInUnknown(serialized) as typeof serialized;
    },
  },
  transport: {
    level: process.env.NODE_ENV === 'production' ? 'info' : 'debug',
    options: {
      colorize: true,
      translateTime: true,
    },
    target: 'pino-pretty',
  },
});
