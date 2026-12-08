import assert from 'node:assert/strict';
import test from 'node:test';
import { passesSearchConfig } from '../src/services/job-sources/search-filter.js';

test('filters feed jobs by case-insensitive title keywords', () => {
  assert.equal(passesSearchConfig({ title: 'Frontend Engineer', location: 'Remote' }, { keywords: ['FRONTEND'] }), true);
  assert.equal(passesSearchConfig({ title: 'Backend Engineer', location: 'Remote' }, { keywords: ['frontend'] }), false);
});

test('filters by configured locations and accepts remote workplace type', () => {
  assert.equal(passesSearchConfig({ title: 'Engineer', location: 'New York, NY' }, { locations: ['new york'] }), true);
  assert.equal(passesSearchConfig({ title: 'Engineer', location: 'Anywhere', workplaceType: 'remote' }, { locations: ['remote'] }), true);
  assert.equal(passesSearchConfig({ title: 'Engineer', location: 'New York' }, { locations: ['London'] }), false);
});
