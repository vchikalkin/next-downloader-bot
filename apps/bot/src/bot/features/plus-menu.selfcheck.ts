import assert from 'node:assert/strict';
import { GrammyError } from 'grammy';
import { isGoneMenuError, isSameMenuError, isUneditableMenuError } from './plus-menu';

function grammyError(description: string): GrammyError {
  return new GrammyError(
    `Call to 'editMessageText' failed! (400: ${description})`,
    { description, error_code: 400, ok: false },
    'editMessageText',
    {},
  );
}

assert.equal(isSameMenuError(grammyError('Bad Request: message is not modified')), true);
assert.equal(isSameMenuError(grammyError('Bad Request: message to edit not found')), false);
assert.equal(isSameMenuError(new Error('network down')), false);
assert.equal(isGoneMenuError(grammyError('Bad Request: message to delete not found')), true);
assert.equal(isGoneMenuError(grammyError('Bad Request: message is not modified')), false);
assert.equal(isUneditableMenuError(grammyError('Bad Request: message to edit not found')), true);
assert.equal(isUneditableMenuError(grammyError('Bad Request: message is not modified')), false);
