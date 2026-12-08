import assert from 'node:assert/strict';
import test from 'node:test';
import { resumeSchema } from '../src/services/ai/ai.schemas.js';

test('resume extraction accepts phone and email and defaults them when absent', () => {
  const parsed = resumeSchema.parse({
    totalExperience: 3,
    skills: {},
    email: 'person@example.com',
    phone: '+1 555 0100',
  });

  assert.equal(parsed.email, 'person@example.com');
  assert.equal(parsed.phone, '+1 555 0100');

  const withoutContact = resumeSchema.parse({ totalExperience: 0, skills: {} });
  assert.equal(withoutContact.email, '');
  assert.equal(withoutContact.phone, '');
});
