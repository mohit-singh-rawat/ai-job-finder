import assert from 'node:assert/strict';
import test from 'node:test';
import Resume from '../src/models/Resume.js';

test('legacy file paths and extracted text are excluded from normal resume queries', () => {
  assert.equal(Resume.schema.path('storageKey').options.select, false);
  assert.equal(Resume.schema.path('extractedText').options.select, false);
});
