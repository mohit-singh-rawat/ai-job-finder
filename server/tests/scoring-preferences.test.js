import assert from 'node:assert/strict';
import test from 'node:test';
import { exclusionReason, scoreDeterministic } from '../src/services/matching/scoring.service.js';

const profileWith = (preferences) => ({
  preferences,
  skills: {},
  projects: [],
});

test('excludes known jobs outside the selected India location scope', () => {
  const indiaOnly = profileWith({ locationScope: 'india' });
  const outsideIndiaOnly = profileWith({ locationScope: 'outside_india' });

  assert.equal(exclusionReason(indiaOnly, { location: 'New York, USA' }), 'Outside India');
  assert.equal(exclusionReason(outsideIndiaOnly, { location: 'Chandigarh, India' }), 'In India');
  assert.equal(exclusionReason(indiaOnly, { location: 'Chandigarh, India' }), null);
});

test('allows explicitly worldwide remote jobs but rejects unspecified eligibility for India', () => {
  const indiaOnly = profileWith({ locationScope: 'india' });

  assert.equal(exclusionReason(indiaOnly, { location: 'Remote / Worldwide', workplaceType: 'remote' }), null);
  assert.equal(exclusionReason(indiaOnly, { location: '', workplaceType: 'remote' }), 'Remote eligibility for India is not confirmed');
});

test('excludes known work-mode mismatches but leaves unknown listings eligible', () => {
  const remoteOnly = profileWith({ remotePreference: 'remote' });

  assert.match(exclusionReason(remoteOnly, { workplaceType: 'onsite' }), /prefers remote/);
  assert.equal(exclusionReason(remoteOnly, { workplaceType: 'unknown' }), null);
});

test('scores preferred city matches above nonmatching locations', () => {
  const profile = profileWith({ locations: ['Chandigarh'] });
  const matching = scoreDeterministic(profile, { title: 'Engineer', location: 'Chandigarh, India' });
  const other = scoreDeterministic(profile, { title: 'Engineer', location: 'Pune, India' });

  assert.equal(matching.scores.location, 100);
  assert.equal(other.scores.location, 30);
});
