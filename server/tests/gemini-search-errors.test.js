import assert from 'node:assert/strict';
import test from 'node:test';
import { groundedSearchFailureMessage } from '../src/services/ai/gemini-search-errors.js';

test('explains Gemini Search access failures without exposing provider details', () => {
  const message = groundedSearchFailureMessage(
    { status: 403, message: 'private provider detail' },
    'gemini-3.5-flash-lite',
  );

  assert.match(message, /Check that the model and Google Search tool are enabled/);
  assert.match(message, /No paid model was selected/);
  assert.doesNotMatch(message, /private provider detail/);
});

test('identifies search models no longer available to the API project', () => {
  assert.match(
    groundedSearchFailureMessage({ status: 404 }, 'gemini-2.5-flash-lite'),
    /model gemini-2\.5-flash-lite is unavailable/,
  );
});

test('reports grounding quota limits distinctly', () => {
  assert.match(
    groundedSearchFailureMessage({ status: 429 }, 'gemini-3.5-flash-lite'),
    /quota or rate limit/,
  );
});
