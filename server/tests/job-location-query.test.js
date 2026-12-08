import assert from 'node:assert/strict';
import test from 'node:test';
import { locationConditions } from '../src/services/matching/query.service.js';

test('builds location filters from country and state independently', () => {
  const [country, state] = locationConditions({ country: 'India', state: 'Chandigarh' });

  assert.equal(country.$or.some((condition) => condition['job.locationNormalized.countryCode']?.$in?.includes('IN')), true);
  assert.equal(state.$or.some((condition) => condition['job.locationNormalized.state']?.$regex === 'Chandigarh'), true);
});

test('retains the legacy location filter alongside country and state filters', () => {
  const conditions = locationConditions({ location: 'Remote', country: 'India', state: 'Punjab' });

  assert.equal(conditions.length, 3);
  assert.equal(conditions[0].$or[1]['job.workplaceType'], 'remote');
  assert.equal(conditions[2].$or.some((condition) => condition['job.locationNormalized.state']?.$regex === 'Punjab'), true);
});
