import assert from 'node:assert/strict';
import {
  ERR_VIDEO_DURATION_EXCEEDED,
  ERR_VIDEO_DURATION_UNKNOWN,
  ERR_VIDEO_TOO_LONG,
} from '@/constants/i18n';
import { runWithPlan } from '@/plus/plan-context';
import { assertMaxVideoDuration, durationReplyKey, plusUnlocksDuration } from './video-duration';

function thrown(durationSeconds: number | null) {
  try {
    assertMaxVideoDuration(durationSeconds);
  } catch (error) {
    return error;
  }

  throw new Error('expected duration error');
}

await runWithPlan('free', () => {
  assert.doesNotThrow(() => {
    assertMaxVideoDuration(180);
  });

  const fourMinutes = thrown(240);

  assert.equal(fourMinutes instanceof Error && fourMinutes.message === ERR_VIDEO_DURATION_EXCEEDED, true);
  assert.equal(plusUnlocksDuration(fourMinutes), true);
  assert.equal(durationReplyKey(fourMinutes), ERR_VIDEO_DURATION_EXCEEDED);

  const twentyFiveMinutes = thrown(1500);

  assert.equal(plusUnlocksDuration(twentyFiveMinutes), true);
  assert.equal(durationReplyKey(twentyFiveMinutes), ERR_VIDEO_DURATION_EXCEEDED);

  const oneHour = thrown(3600);

  assert.equal(plusUnlocksDuration(oneHour), false);
  assert.equal(durationReplyKey(oneHour), ERR_VIDEO_TOO_LONG);

  const unknown = thrown(null);

  assert.equal(plusUnlocksDuration(unknown), false);
  assert.equal(durationReplyKey(unknown), ERR_VIDEO_DURATION_UNKNOWN);

  return Promise.resolve();
});

await runWithPlan('plus', () => {
  assert.doesNotThrow(() => {
    assertMaxVideoDuration(1800);
  });
  assert.equal(plusUnlocksDuration(thrown(1801)), false);
  assert.equal(durationReplyKey(thrown(1801)), ERR_VIDEO_TOO_LONG);
  assert.equal(durationReplyKey(thrown(null)), ERR_VIDEO_DURATION_UNKNOWN);

  return Promise.resolve();
});

assert.equal(plusUnlocksDuration(new Error(ERR_VIDEO_DURATION_EXCEEDED)), false);
