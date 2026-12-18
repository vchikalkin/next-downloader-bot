const telegramBotTokenInUrl = /\/bot\d+:[\w-]+/gu;

export function redactSecrets(value: string): string {
  return value.replaceAll(telegramBotTokenInUrl, '/bot<REDACTED>');
}

export function redactSecretsInUnknown(value: unknown): unknown {
  if (typeof value === 'string') {
    return redactSecrets(value);
  }

  if (Array.isArray(value)) {
    for (let index = 0; index < value.length; index = index + 1) {
      value[index] = redactSecretsInUnknown(value[index]);
    }

    return value;
  }

  // Error.message and Error.stack are not enumerable, so Object.keys misses them.
  if (value instanceof Error) {
    value.message = redactSecrets(value.message);

    if (typeof value.stack === 'string') {
      value.stack = redactSecrets(value.stack);
    }

    if ('cause' in value) {
      value.cause = redactSecretsInUnknown(value.cause);
    }
  }

  if (typeof value === 'object' && value !== null) {
    const record = value as Record<string, unknown>;

    for (const key of Object.keys(record)) {
      record[key] = redactSecretsInUnknown(record[key]);
    }
  }

  return value;
}
