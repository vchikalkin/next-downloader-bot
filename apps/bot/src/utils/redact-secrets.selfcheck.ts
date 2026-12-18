import assert from 'node:assert/strict';
import { redactSecrets, redactSecretsInUnknown } from './redact-secrets';

const leaked =
  "invalid json response body at http://telegram-bot-api:8081/bot123456:ABC-def_GHI/sendVideo reason: Unexpected end of JSON input";

assert.equal(
  redactSecrets(leaked),
  'invalid json response body at http://telegram-bot-api:8081/bot<REDACTED>/sendVideo reason: Unexpected end of JSON input',
);

assert.equal(
  redactSecrets('https://api.telegram.org/file/bot123456:ABC-def_GHI/videos/file.mp4'),
  'https://api.telegram.org/file/bot<REDACTED>/videos/file.mp4',
);

assert.equal(redactSecrets('no token here'), 'no token here');

const event = {
  breadcrumbs: [{ data: { url: 'http://telegram-bot-api:8081/bot123456:ABC-def_GHI/getMe' } }],
  exception: { values: [{ value: leaked }] },
};

redactSecretsInUnknown(event);

assert.equal(
  event.breadcrumbs[0]?.data.url,
  'http://telegram-bot-api:8081/bot<REDACTED>/getMe',
);
assert.equal(
  event.exception.values[0]?.value,
  'invalid json response body at http://telegram-bot-api:8081/bot<REDACTED>/sendVideo reason: Unexpected end of JSON input',
);

const error = new Error(leaked);

error.stack = `Error: ${leaked}`;
redactSecretsInUnknown(error);

assert.equal(
  error.message,
  'invalid json response body at http://telegram-bot-api:8081/bot<REDACTED>/sendVideo reason: Unexpected end of JSON input',
);
assert.equal(
  error.stack,
  'Error: invalid json response body at http://telegram-bot-api:8081/bot<REDACTED>/sendVideo reason: Unexpected end of JSON input',
);

const span = {
  name: 'POST telegram-bot-api',
  attributes: {
    'url.full': 'http://telegram-bot-api:8081/bot123456:ABC-def_GHI/sendVideo',
    'url.path': '/bot123456:ABC-def_GHI/sendVideo',
  },
};

redactSecretsInUnknown(span);

assert.equal(
  span.attributes['url.full'],
  'http://telegram-bot-api:8081/bot<REDACTED>/sendVideo',
);
assert.equal(span.attributes['url.path'], '/bot<REDACTED>/sendVideo');
