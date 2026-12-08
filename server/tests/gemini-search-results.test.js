import assert from 'node:assert/strict';
import test from 'node:test';
import { parseGroundedJobs } from '../src/services/ai/gemini-search-results.js';

test('only returns jobs linked to verified Google Search citations', () => {
  const text = JSON.stringify({
    items: [
      { title: 'Engineer', company: 'Acme', sourceUrl: 'https://jobs.example/engineer' },
      { title: 'Unverified', company: 'Fake Co', sourceUrl: 'https://fake.example/job' },
      { title: 'Unsafe', company: 'Bad Co', sourceUrl: 'javascript:alert(1)' },
    ],
  });
  const { items, citations } = parseGroundedJobs(text, [
    { web: { uri: 'https://jobs.example/engineer', title: 'Acme Careers' } },
  ]);

  assert.equal(items.length, 1);
  assert.equal(items[0].sourceTitle, 'Acme Careers');
  assert.equal(items[0].location, 'Not specified');
  assert.equal(citations.length, 1);
});

test('requires a grounded source before returning job listings', () => {
  assert.throws(
    () => parseGroundedJobs('{"items":[]}', []),
    /no verifiable source links/,
  );
});

test('accepts citations from Interactions API output annotations', () => {
  const { items, citations } = parseGroundedJobs(
    JSON.stringify({ items: [{ title: 'Engineer', company: 'Acme', sourceUrl: 'https://jobs.example/engineer' }] }),
    [{ type: 'url_citation', url: 'https://jobs.example/engineer', title: 'Acme Careers' }],
  );

  assert.equal(items.length, 1);
  assert.equal(citations[0].title, 'Acme Careers');
});
