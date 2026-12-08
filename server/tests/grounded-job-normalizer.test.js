import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeGroundedJob } from '../src/services/matching/grounded-job-normalizer.js';

test('normalizes and attributes a cited LinkedIn job for matching', () => {
  const job = normalizeGroundedJob({
    title: 'Frontend Engineer',
    company: 'Acme',
    location: 'Remote',
    workplaceType: 'Remote',
    summary: 'Required: React and TypeScript. <script>alert(1)</script>',
    requiredSkills: ['react.js', 'TypeScript'],
    preferredSkills: [],
    sourceUrl: 'https://www.linkedin.com/jobs/view/123',
  });

  assert.equal(job.source.name, 'LinkedIn');
  assert.equal(job.source.type, 'web');
  assert.equal(job.workplaceType, 'remote');
  assert.deepEqual(job.skills.required, ['typescript', 'react']);
  assert.doesNotMatch(job.description, /<script/i);
  assert.equal(job.jobUrl, 'https://www.linkedin.com/jobs/view/123');
});

test('rejects unsafe or incomplete job URLs', () => {
  assert.equal(normalizeGroundedJob({
    title: 'Engineer',
    company: 'Acme',
    sourceUrl: 'javascript:alert(1)',
  }), null);
});
