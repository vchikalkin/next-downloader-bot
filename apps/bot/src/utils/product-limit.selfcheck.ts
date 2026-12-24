import assert from 'node:assert/strict';
import { ERR_FILE_TOO_BIG, ERR_FILE_TOO_BIG_PLUS } from '@/constants/i18n';
import { PLUS_MAX_DOWNLOAD_BYTES } from '@/constants/limits';
import { plusUnlocksSize, sizeLimitError, sizeLimitReplyKey } from './product-limit';

const knownFit = sizeLimitError(50, 80);
const knownOverPlus = sizeLimitError(50, PLUS_MAX_DOWNLOAD_BYTES + 1);
const unknown = sizeLimitError(50);

assert.equal(plusUnlocksSize(knownFit), true);
assert.equal(plusUnlocksSize(knownOverPlus), false);
assert.equal(plusUnlocksSize(unknown), true);
assert.equal(plusUnlocksSize(new Error('network down')), false);
assert.equal(sizeLimitReplyKey(knownFit, 'free'), ERR_FILE_TOO_BIG);
assert.equal(sizeLimitReplyKey(knownOverPlus, 'free'), ERR_FILE_TOO_BIG_PLUS);
assert.equal(sizeLimitReplyKey(unknown, 'free'), ERR_FILE_TOO_BIG);
assert.equal(sizeLimitReplyKey(unknown, 'plus'), ERR_FILE_TOO_BIG_PLUS);
