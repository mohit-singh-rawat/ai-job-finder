import assert from 'node:assert/strict';
import test from 'node:test';
import {
  collectProviderResults,
  deduplicateListings,
  mapWithConcurrency,
  providerModeWarning,
} from '../src/services/ai/job-discovery.service.js';
import { matchesJobFilters, remoteEligibleFor } from '../src/services/matching/job-filters.js';
import { normalizeLocation } from '../src/services/matching/location-normalizer.js';
import { normalizeWorkplace } from '../src/services/job-sources/base.js';
import JobicySource from '../src/services/job-sources/jobicy.service.js';
import JoobleSource from '../src/services/job-sources/jooble.service.js';
import SerpApiSource from '../src/services/job-sources/serpapi.service.js';
import AdzunaSource from '../src/services/job-sources/adzuna.service.js';
import BrightDataSource, {
  buildBrightDataRequestPayload,
  buildBrightDataSearchPlans,
  buildBrightDataSearchUrl,
  extractBrightDataJobs,
} from '../src/services/job-sources/brightdata.service.js';
import OpenAIWebSearchSource, {
  buildOpenAIJobSearchInput,
  parseOpenAIJobResponse,
} from '../src/services/job-sources/openai-web-search.service.js';
import { providerLocationQueries } from '../src/services/job-sources/search-terms.js';

test('normalizes Chandigarh, Delhi, and Ludhiana without confusing nearby states', () => {
  const chandigarh = normalizeLocation('Chandigarh, Punjab, India');
  const delhi = normalizeLocation('New Delhi, Haryana');
  const ludhiana = normalizeLocation('Ludhiana, India');

  assert.deepEqual([chandigarh.countryCode, chandigarh.state, chandigarh.city], ['IN', 'Chandigarh', 'Chandigarh']);
  assert.deepEqual([delhi.countryCode, delhi.state, delhi.city], ['IN', 'Delhi', 'Delhi']);
  assert.deepEqual([ludhiana.countryCode, ludhiana.state, ludhiana.city], ['IN', 'Punjab', 'Ludhiana']);
  assert.equal(normalizeLocation('Srinagar, Jammu and Kashmir').countryCode, 'IN');
  assert.equal(normalizeLocation('Remote role in an unspecified region').countryCode, null);
});

test('normalizes work modes without treating missing disclosure as on-site', () => {
  assert.equal(normalizeWorkplace('work_from_home'), 'remote');
  assert.equal(normalizeWorkplace('hybrid'), 'hybrid');
  assert.equal(normalizeWorkplace('on-site'), 'onsite');
  assert.equal(normalizeWorkplace(undefined, { description: 'This is an in-office role.' }), 'onsite');
  assert.equal(normalizeWorkplace(undefined, { location: 'Austin, TX' }), 'unknown');
});

test('applies multiple country, state, city, and work-mode filters', () => {
  const job = {
    title: 'Frontend Engineer',
    company: { name: 'Example' },
    location: 'Ludhiana, Punjab, India',
    workplaceType: 'onsite',
    locationNormalized: normalizeLocation('Ludhiana, Punjab, India'),
    source: { name: 'greenhouse', type: 'ats' },
  };
  assert.equal(matchesJobFilters(job, {
    countries: ['IN', 'CA'],
    states: ['IN|Punjab', 'IN|Haryana'],
    cities: ['Ludhiana', 'Amritsar'],
    workModes: ['onsite'],
    sources: ['greenhouse'],
  }), true);
  assert.equal(matchesJobFilters(job, { countries: ['CA'] }), false);
  assert.equal(matchesJobFilters(job, { workModes: ['remote'] }), false);
  assert.equal(matchesJobFilters(job, { location: 'Punjab' }), true);
  assert.equal(matchesJobFilters(job, { location: 'Toronto' }), false);
});

test('matches role keywords across title word order and intervening words', () => {
  const job = { title: 'Senior MERN Stack Developer' };
  assert.equal(matchesJobFilters(job, { q: 'Mern Developer' }), true);
  assert.equal(matchesJobFilters(job, { q: 'Mern Designer' }), false);
});

test('keeps applicant-eligible remote jobs when a city or state is selected', () => {
  const job = {
    title: 'MERN Stack Developer',
    location: 'Remote - India',
    workplaceType: 'remote',
    locationNormalized: normalizeLocation('Remote - India', {
      workplaceType: 'remote',
      remoteEligibilityCountries: ['IN'],
    }),
  };
  const filters = {
    q: 'Mern Developer',
    location: 'Chandigarh',
    countries: ['IN'],
    states: ['IN|Chandigarh'],
    cities: ['Chandigarh'],
  };

  assert.equal(matchesJobFilters(job, filters), true);
  assert.equal(matchesJobFilters({ ...job, locationNormalized: normalizeLocation('Remote - US', {
    workplaceType: 'remote',
    remoteEligibilityCountries: ['US'],
  }) }, filters), false);
});

test('filters disclosed job experience against both minimum and maximum search ranges', () => {
  const job = { experience: { minimum: 1, maximum: 2 } };
  assert.equal(matchesJobFilters(job, { minExperience: 3 }), false);
  assert.equal(matchesJobFilters(job, { maxExperience: 0 }), false);
  assert.equal(matchesJobFilters({ experience: {} }, { minExperience: 3 }), true);
});

test('compares monthly salaries with annual salary thresholds and skips unknown periods', () => {
  const monthly = { salary: { minimum: 50000, maximum: 50000, interval: 'month', currency: 'INR' } };
  const annual = { salary: { minimum: 600000, maximum: 600000, interval: 'year', currency: 'INR' } };
  const hourly = { salary: { minimum: 500, maximum: 500, interval: 'hour', currency: 'INR' } };

  assert.equal(matchesJobFilters(monthly, { minSalary: 600000 }), true);
  assert.equal(matchesJobFilters(monthly, { minSalary: 600001 }), false);
  assert.equal(matchesJobFilters(annual, { minSalary: 600000 }), true);
  assert.equal(matchesJobFilters(hourly, { minSalary: 100000 }), false);
});

test('keeps international remote jobs out of India unless eligibility is explicit', () => {
  const india = normalizeLocation('Remote - United States', { workplaceType: 'remote' });
  const worldwide = normalizeLocation('Remote - Worldwide', { workplaceType: 'remote' });
  const indiaEligible = normalizeLocation('Remote - Europe', {
    workplaceType: 'remote',
    remoteEligibilityCountries: ['India'],
  });

  assert.equal(remoteEligibleFor({ workplaceType: 'remote', locationNormalized: india }, ['IN']), false);
  assert.equal(remoteEligibleFor({ workplaceType: 'remote', locationNormalized: worldwide }, ['IN']), true);
  assert.equal(remoteEligibleFor({ workplaceType: 'remote', locationNormalized: indiaEligible }, ['IN']), true);
  const excluded = normalizeLocation('Remote - Europe', {
    workplaceType: 'remote',
    description: 'Remote role; India is not eligible.',
  });
  assert.equal(remoteEligibleFor({ workplaceType: 'remote', locationNormalized: excluded }, ['IN']), false);
  assert.equal(normalizeLocation('Remote - Europe', {
    workplaceType: 'remote',
    description: 'A global company with a remote role in Europe.',
  }).worldwideRemote, false);
});

test('normalizes public remote listings and preserves worldwide eligibility', () => {
  const source = new JobicySource({ name: 'Jobicy', boardId: 'public' });
  const job = source.normalizeJob({
    id: 'job-1',
    jobTitle: 'Developer',
    companyName: 'Example',
    jobGeo: 'Remote - Worldwide',
    jobDescription: 'Remote role for global candidates',
    url: 'https://jobicy.com/jobs/job-1',
  });
  assert.equal(job.workplaceType, 'remote');
  assert.equal(job.locationNormalized.worldwideRemote, true);
});

test('normalizes Jooble, SerpApi, and Adzuna records with source-country hints', () => {
  const jooble = new JoobleSource({ name: 'Jooble', boardId: 'public' }).normalizeJob({
    id: 'jooble-1', title: 'Engineer', company: 'Example', location: 'Toronto, Ontario',
    link: 'https://example.com/jooble-1',
  }, 'CA');
  const serp = new SerpApiSource({ name: 'SerpApi', boardId: 'public' }).normalizeJob({
    job_id: 'serp-1', title: 'Engineer', company_name: 'Example', location: 'Austin, TX',
    share_link: 'https://example.com/serp-1',
  }, 'US');
  const adzuna = new AdzunaSource({ name: 'Adzuna', boardId: 'public' }).normalizeJob({
    id: 'adzuna-1', title: 'Engineer', company: { display_name: 'Example' },
    location: { display_name: 'Pune' }, redirect_url: 'https://example.com/adzuna-1',
  }, 'IN');

  assert.equal(jooble.locationNormalized.countryCode, 'CA');
  assert.equal(serp.locationNormalized.countryCode, 'US');
  assert.equal(adzuna.locationNormalized.countryCode, 'IN');
});

test('builds separate provider locations for multi-country and state searches', () => {
  const { queries, warning } = providerLocationQueries({
    countries: ['IN', 'CA'],
    states: ['IN|Punjab', 'CA|Ontario'],
    cities: ['Ludhiana', 'Toronto'],
  });
  assert.deepEqual(queries.map((query) => query.countryCode), ['IN', 'CA']);
  assert.match(queries[0].location, /India.*Punjab.*Ludhiana.*Toronto/);
  assert.doesNotMatch(queries[0].location, /Ontario/);
  assert.match(queries[1].location, /Canada.*Ontario.*Ludhiana.*Toronto/);
  assert.equal(warning, '');
});

test('normalizes Bright Data Google Jobs results and only uses confirmed remote eligibility', () => {
  const source = new BrightDataSource({ name: 'Bright Data Google Jobs', boardId: 'public' });
  const onsite = source.normalizeJob({
    job_id: 'google-job-1',
    title: 'Frontend Engineer',
    company_name: 'Example',
    location: 'Chandigarh, India',
    description: 'Build React applications.',
    url: 'https://example.com/careers/frontend-engineer',
  }, 'IN');
  const remote = source.normalizeJob({
    job_id: 'google-job-2',
    title: 'Remote Engineer',
    company_name: 'Example',
    location: 'Remote',
    workplace_type: 'remote',
    description: 'Work from anywhere in the world.',
    url: 'https://example.com/jobs/remote-engineer',
  }, 'IN');

  assert.equal(onsite.locationNormalized.countryCode, 'IN');
  assert.equal(onsite.source.name, 'brightdata');
  assert.equal(remote.locationNormalized.countryCode, null);
  assert.equal(remote.locationNormalized.worldwideRemote, true);

  const unknownLocation = source.normalizeJob({
    job_id: 'google-job-3',
    title: 'Engineer',
    company_name: 'Example',
    location: 'Austin, TX',
    url: 'https://example.com/jobs/austin-engineer',
  }, 'IN');
  assert.equal(unknownLocation.locationNormalized.countryCode, null);
});

test('normalizes Bright Data salary, experience, and work mode tags', () => {
  const source = new BrightDataSource({ name: 'Bright Data Google Jobs', boardId: 'public' });
  const job = source.normalizeJob({
    job_id: 'google-job-salary',
    title: 'On-site Software Engineer',
    company_name: 'Example',
    location: 'Pune, India',
    description: 'Build backend services with 3–5 years experience.',
    tags: [
      { name: 'Salary', value: '₹8L–₹15L a year' },
      { name: 'Employment type', value: 'Full-time' },
    ],
    apply_link: 'https://example.com/jobs/engineer',
  });

  assert.deepEqual(job.salary, { minimum: 800000, maximum: 1500000, interval: 'year', currency: 'INR' });
  assert.deepEqual(job.experience, { minimum: 3, maximum: 5 });
  assert.equal(job.employmentType, 'Full-time');
  assert.equal(job.workplaceType, 'onsite');
  assert.equal(source.normalizeJob({
    job_id: 'google-job-monthly',
    title: 'Engineer',
    tags: [{ name: 'Salary', value: '₹50k per month' }],
    apply_link: 'https://example.com/jobs/monthly',
  }).salary.interval, 'month');
  assert.equal(source.normalizeJob({
    job_id: 'google-job-unknown-mode',
    title: 'Engineer',
    description: 'Build software.',
    apply_link: 'https://example.com/jobs/unknown-mode',
  }).workplaceType, 'unknown');
});

test('builds a Bright Data Google Jobs query from selected search filters', () => {
  const url = new URL(buildBrightDataSearchUrl(
    'React Developer JavaScript Redux',
    { countryCode: 'IN', location: 'India, Chandigarh' },
    { q: 'React Developer', minExperience: 1, maxExperience: 3 },
  ));

  assert.equal(url.searchParams.get('ibp'), 'htl;jobs');
  assert.equal(url.searchParams.get('brd_json'), '1');
  assert.equal(url.searchParams.get('gl'), 'in');
  assert.equal(url.searchParams.get('hl'), 'en');
  assert.equal(url.searchParams.get('start'), '0');
  assert.match(url.searchParams.get('q'), /React Developer JavaScript Redux/);
  assert.match(url.searchParams.get('q'), /1-3 years experience/);
  assert.match(url.searchParams.get('q'), /India, Chandigarh/);
});

test('requests raw structured Google Jobs data from Bright Data', () => {
  const payload = buildBrightDataRequestPayload({
    zone: 'serp_api1',
    query: 'MERN Developer',
    countryCode: 'IN',
    location: 'India, Chandigarh',
    filters: { q: 'MERN Developer' },
  });

  assert.equal(payload.format, 'raw');
  assert.equal(payload.zone, 'serp_api1');
  assert.equal(new URL(payload.url).searchParams.get('brd_json'), '1');
  assert.equal(new URL(payload.url).searchParams.get('start'), '0');

  const pageFourPayload = buildBrightDataRequestPayload({
    zone: 'serp_api1',
    query: 'MERN Developer',
    countryCode: 'IN',
    location: 'India, Chandigarh',
    filters: { q: 'MERN Developer', page: 4 },
  });
  assert.equal(new URL(pageFourPayload.url).searchParams.get('start'), '30');
});

test('infers India for a Chandigarh-only filter and includes query and location in the request URL', () => {
  const filters = { q: 'Web Developer', location: 'Chandigarh' };
  const { plans } = buildBrightDataSearchPlans({ filters });
  const url = new URL(buildBrightDataSearchUrl(plans[0].query, plans[0], filters));

  assert.equal(plans[0].countryCode, 'IN');
  assert.equal(url.searchParams.get('gl'), 'in');
  assert.match(url.searchParams.get('q'), /Web Developer/);
  assert.match(url.searchParams.get('q'), /Chandigarh/);
});

test('builds bounded, targeted Bright Data searches from candidate roles, skills, locations, and work modes', () => {
  const filters = {
    q: 'React Developer',
    countries: ['IN'],
    cities: ['Chandigarh'],
    workModes: ['remote', 'hybrid', 'onsite'],
    minExperience: 1,
    maxExperience: 3,
  };
  const { plans, warning } = buildBrightDataSearchPlans({
    filters,
    profile: {
      preferences: { jobTitles: ['React Developer', 'Frontend Developer'] },
      skills: { frontend: ['React', 'Redux', 'JavaScript'] },
    },
  });

  assert.equal(plans.length, 5);
  assert.deepEqual(plans.slice(0, 3).map((plan) => plan.query.split(' ')[0]), ['remote', 'hybrid', 'on-site']);
  assert.ok(plans.every((plan) => plan.countryCode === 'IN' && plan.location.includes('Chandigarh')));
  const url = new URL(buildBrightDataSearchUrl(plans[0].query, plans[0], filters));
  assert.equal(url.searchParams.get('gl'), 'in');
  assert.match(url.searchParams.get('q'), /1-3 years experience/);
  assert.match(url.searchParams.get('q'), /React Developer/);
  assert.match(warning, /limited to 5/);
});

test('accepts structured Google Jobs data and excludes unrelated organic results', () => {
  const results = extractBrightDataJobs({
    jobs_results: [{ title: 'Engineer', url: 'https://example.com/jobs/engineer' }],
    organic: [{ title: 'Career advice', link: 'https://example.com/blog/careers' }],
  });
  assert.equal(results.length, 1);
  assert.equal(results[0].title, 'Engineer');
  const nested = extractBrightDataJobs({ jobs: { items: [{ title: 'Nested Engineer' }] } });
  assert.equal(nested.length, 1);
  assert.equal(nested[0].title, 'Nested Engineer');

  const organic = extractBrightDataJobs({
    organic: [
      { title: 'Engineer', link: 'https://example.com/careers/engineer' },
      { title: 'Career advice', link: 'https://example.com/blog/careers' },
    ],
  });
  assert.deepEqual(organic.map((result) => result.title), ['Engineer']);
});

test('builds a privacy-limited OpenAI web search prompt from job terms and selected filters', () => {
  const prompt = buildOpenAIJobSearchInput({
    query: 'React Developer JavaScript Chandigarh India',
    filters: {
      countries: ['IN'],
      states: ['IN|Chandigarh'],
      cities: ['Chandigarh'],
      workModes: ['onsite'],
      minSalary: 80000,
      minExperience: 1,
      maxExperience: 3,
    },
  });

  assert.match(prompt, /React Developer JavaScript Chandigarh India/);
  assert.match(prompt, /"countries":\["IN"\]/);
  assert.match(prompt, /"states":\["IN\|Chandigarh"\]/);
  assert.match(prompt, /"workModes":\["onsite"\]/);
  assert.match(prompt, /"minSalary":80000/);
  assert.match(prompt, /Do not invent/);
});

test('accepts OpenAI jobs only when their HTTPS listing URL is cited by web search', () => {
  const sourceUrl = 'https://careers.example.com/jobs/frontend-engineer';
  const response = {
    output: [
      { type: 'web_search_call' },
      {
        type: 'message',
        content: [{
          type: 'output_text',
          text: JSON.stringify({ jobs: [
            {
              title: 'Frontend Engineer',
              company: 'Example',
              location: 'Chandigarh, India',
              workplaceType: 'onsite',
              summary: 'Build React applications.',
              salary: { minimum: 80000, maximum: 120000, currency: 'INR', interval: 'year' },
              sourceUrl,
            },
            {
              title: 'Invented listing',
              company: 'Example',
              location: 'India',
              sourceUrl: 'https://uncited.example/jobs/1',
            },
          ] }),
          annotations: [{ type: 'url_citation', url: `${sourceUrl}?utm_source=search` }],
        }],
      },
    ],
  };

  const [job] = parseOpenAIJobResponse(response);
  assert.equal(job.title, 'Frontend Engineer');
  assert.equal(job.sourceUrl, sourceUrl);
  const normalized = new OpenAIWebSearchSource({ name: 'OpenAI Web Search', boardId: 'public' }).normalizeJob(job);
  assert.equal(normalized.source.name, 'openai');
  assert.equal(normalized.applyUrl, sourceUrl);
  assert.equal(normalized.locationNormalized.countryCode, 'IN');
  assert.equal(normalized.salary.maximum, 120000);
});

test('rejects OpenAI output without a live-search citation or valid JSON', () => {
  assert.throws(() => parseOpenAIJobResponse({
    output: [{ type: 'message', content: [{ type: 'output_text', text: '{"jobs":[]}' }] }],
  }), /did not perform a web search/);
  assert.throws(() => parseOpenAIJobResponse({
    output: [
      { type: 'web_search_call' },
      { type: 'message', content: [{ type: 'output_text', text: 'not JSON' }] },
    ],
  }), /invalid job-search response/);
});

test('deduplicates jobs by provider ID, canonical URL, and company/title/location', () => {
  const listing = (url, id, location = 'Chandigarh, India') => ({
    title: 'Engineer',
    company: { name: 'Example' },
    location,
    source: { name: 'jooble', externalId: id },
    jobUrl: url,
    applyUrl: url,
  });
  const jobs = deduplicateListings([
    listing('https://example.com/job/1?utm_source=feed', 'one'),
    listing('https://www.example.com/job/1#apply', 'two'),
    listing('https://other.example/job/2', 'three', 'Toronto, Canada'),
    listing('https://other.example/job/3', 'four', 'Toronto, Canada'),
  ]);
  assert.equal(jobs.length, 2);
});

test('bounds concurrent job processing and keeps results in input order', async () => {
  let active = 0;
  let maximumActive = 0;
  const results = await mapWithConcurrency([1, 2, 3, 4, 5], 2, async (value) => {
    active++;
    maximumActive = Math.max(maximumActive, active);
    await new Promise((resolve) => setTimeout(resolve, 5));
    active--;
    return value * 2;
  });

  assert.equal(maximumActive, 2);
  assert.deepEqual(results, [2, 4, 6, 8, 10]);
});

test('keeps provider failures isolated and exposes empty results explicitly', async () => {
  const sources = [{ name: 'Jooble', type: 'jooble' }, { name: 'Jobicy', type: 'jobicy' }];
  const results = await collectProviderResults(sources, {
    fetchSource: async (source) => {
      if (source.type === 'jooble') throw new Error('test outage');
      return [{ title: 'Developer' }];
    },
  });
  assert.equal(results[0].error, 'test outage');
  assert.equal(results[0].jobs.length, 0);
  assert.equal(results[1].error, null);
  assert.equal(results[1].jobs.length, 1);

  const empty = await collectProviderResults([sources[1]], { fetchSource: async () => [] });
  assert.deepEqual(empty[0].jobs, []);
  assert.equal(empty[0].error, null);
});

test('explains when remote-only providers cannot satisfy an on-site or hybrid search', () => {
  const remoteOk = { name: 'Remote OK', type: 'remoteok' };
  const jobicy = { name: 'Jobicy', type: 'jobicy' };
  const brightData = { name: 'Bright Data Google Jobs', type: 'brightdata' };

  assert.match(providerModeWarning(remoteOk, { workModes: ['onsite'] }), /only provides remote listings/);
  assert.match(providerModeWarning(jobicy, { workModes: ['hybrid'] }), /cannot supply hybrid jobs/);
  assert.equal(providerModeWarning(remoteOk, { workModes: ['remote'] }), null);
  assert.equal(providerModeWarning(brightData, { workModes: ['onsite'] }), null);
});
