import assert from 'node:assert/strict';
import { shouldRefundFailedPlus } from './refund-failed';

assert.equal(shouldRefundFailedPlus('inserted', 'paid'), true);
assert.equal(shouldRefundFailedPlus('inserted', null), true);
assert.equal(shouldRefundFailedPlus('duplicate', 'paid'), true);
assert.equal(shouldRefundFailedPlus('duplicate', 'refunded'), false);
assert.equal(shouldRefundFailedPlus('duplicate', null), false);
