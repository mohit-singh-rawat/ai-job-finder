import assert from 'node:assert/strict';
import test from 'node:test';
import { normalize } from 'ats-jobs';
import { createSource } from '../src/services/job-sources/source.factory.js';

const fixtures = {
  lever: [{
    id: 'lever-1',
    text: 'Software Engineer',
    categories: { location: 'Remote', commitment: 'Full-time' },
    descriptionPlain: 'Build reliable software systems.',
    hostedUrl: 'https://jobs.lever.co/example/lever-1',
    applyUrl: 'https://jobs.lever.co/example/lever-1',
    createdAt: '2026-01-02T00:00:00Z',
    workplaceType: 'remote',
    salaryRange: { min: 80000, max: 100000, currency: 'USD', interval: 'yearly' },
  }],
  greenhouse: [{
    id: 2,
    title: 'Platform Engineer',
    location: { name: 'Toronto, Canada' },
    content: '<p>Build and operate cloud platforms.</p>',
    absolute_url: 'https://boards.greenhouse.io/example/jobs/2',
    first_published: '2026-01-03T00:00:00Z',
  }],
  ashby: [{
    title: 'Product Engineer',
    jobUrl: 'https://jobs.ashbyhq.com/example/ashby-3',
    applyUrl: 'https://jobs.ashbyhq.com/example/ashby-3',
    descriptionPlain: 'Develop customer-facing products.',
    location: 'Remote',
    isRemote: true,
    publishedAt: '2026-01-04T00:00:00Z',
    compensation: {
      summaryComponents: [{
        compensationType: 'Salary',
        minValue: 90000,
        maxValue: 110000,
        currencyCode: 'USD',
        interval: 'YEAR',
      }],
    },
  }],
};

test('maps ats-jobs results to the project job shape for supported ATS providers', () => {
  for (const [type, rawJobs] of Object.entries(fixtures)) {
    const source = createSource({ type, name: 'Example Co', boardId: 'example' });
    const [job] = normalize(type, rawJobs, 'Example Co').map((result) => source.normalizeJob(result));

    assert.ok(job, `${type} job should be accepted`);
    assert.equal(job.source.name, type);
    assert.equal(job.source.boardId, 'example');
    assert.equal(job.company.name, 'Example Co');
    assert.ok(job.title);
    assert.ok(job.descriptionText);
    assert.match(job.applyUrl, /^https:\/\//);
  }

  const [leverJob] = normalize('lever', fixtures.lever).map((result) =>
    createSource({ type: 'lever', name: 'Example Co', boardId: 'example' }).normalizeJob(result));
  assert.equal(leverJob.salary.interval, 'year');
  assert.equal(leverJob.workplaceType, 'remote');
});

test('rejects invalid board IDs before making an ATS request', async () => {
  const source = createSource({ type: 'lever', name: 'Example Co', boardId: 'example/path' });
  await assert.rejects(source.fetchJobs(), /Invalid lever board ID/);
});
