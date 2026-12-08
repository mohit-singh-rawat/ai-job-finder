import assert from 'node:assert/strict';
import test from 'node:test';
import { createFreePublicSources, createSource } from '../src/services/job-sources/source.factory.js';
import JobicySource from '../src/services/job-sources/jobicy.service.js';
import RemoteOkSource from '../src/services/job-sources/remoteok.service.js';
import { fetchCachedPublicData } from '../src/services/job-sources/public-api-cache.js';

test('registers free public sources without requiring API credentials', () => {
  const sources = createFreePublicSources();

  assert.deepEqual(sources.map((source) => source.type), ['remoteok', 'jobicy']);
  assert.equal(createSource(sources[0]).provider, 'remoteok');
  assert.equal(createSource(sources[1]).provider, 'jobicy');
});

test('deduplicates concurrent public feed fetches and caches results', async () => {
  const key = `cache-test-${Date.now()}-${Math.random()}`;
  let fetchCount = 0;
  let resolveFetch;
  const fetcher = () => {
    fetchCount++;
    return new Promise((resolve) => { resolveFetch = resolve; });
  };
  const first = fetchCachedPublicData(key, fetcher);
  const second = fetchCachedPublicData(key, fetcher);
  resolveFetch([{ id: 'one' }]);

  assert.deepEqual(await first, [{ id: 'one' }]);
  assert.deepEqual(await second, [{ id: 'one' }]);
  assert.equal(fetchCount, 1);
});

test('normalizes Remote OK API listings and preserves provider attribution', () => {
  const source = new RemoteOkSource({ name: 'Remote OK', boardId: 'public' });
  const job = source.normalizeJob({
    id: 'remote-123',
    position: 'Frontend Engineer',
    company: 'Example Co',
    location: 'Worldwide',
    description: '<p>React developer</p>',
    url: 'https://remoteok.com/remote-jobs/remote-123',
    date: '2026-12-07T10:00:00Z',
  });

  assert.equal(job.title, 'Frontend Engineer');
  assert.equal(job.company.name, 'Example Co');
  assert.equal(job.source.name, 'remoteok');
  assert.equal(job.applyUrl, 'https://remoteok.com/remote-jobs/remote-123');
});

test('normalizes Jobicy API listings and retains Jobicy source URLs', () => {
  const source = new JobicySource({ name: 'Jobicy', boardId: 'public' });
  const job = source.normalizeJob({
    id: 456,
    jobTitle: 'Full Stack Developer',
    companyName: 'Example Co',
    jobGeo: 'Remote - Worldwide',
    jobDescription: '<p>React and Node.js</p>',
    url: 'https://jobicy.com/jobs/456-example',
    pubDate: '2026-12-07T10:00:00Z',
    salaryMin: 70000,
    salaryMax: 90000,
    salaryCurrency: 'USD',
    salaryPeriod: 'yearly',
  });

  assert.equal(job.company.name, 'Example Co');
  assert.equal(job.source.name, 'jobicy');
  assert.equal(job.applyUrl, 'https://jobicy.com/jobs/456-example');
  assert.deepEqual(job.salary, { minimum: 70000, maximum: 90000, currency: 'USD', interval: 'year' });
});
