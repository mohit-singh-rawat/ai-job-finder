import axios from 'axios';
import { env } from '../../config/env.js';
import { JobSource, normalizeWorkplace } from './base.js';
import { requestProvider } from './provider-request.js';
import { providerLocationQueries } from './search-terms.js';
import { normalizeLocation } from '../matching/location-normalizer.js';

const ENDPOINT = 'https://ub.api.brightdata.com/request';
const MAX_SEARCH_REQUESTS = 5;

function asList(value) {
  return Array.isArray(value) ? value : value ? [value] : [];
}

function locationText(value) {
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value.map(locationText).filter(Boolean).join(', ');
  if (!value || typeof value !== 'object') return '';
  return [value.city, value.state, value.region, value.country, value.name]
    .filter((part) => typeof part === 'string' && part.trim())
    .join(', ');
}

function uniqueTerms(values, limit = 8) {
  const found = new Set();
  return values.map((value) => String(value || '').replace(/\s+/g, ' ').trim())
    .filter((value) => {
      const key = value.toLowerCase();
      if (!value || found.has(key)) return false;
      found.add(key);
      return true;
    }).slice(0, limit);
}

function getTag(tags = [], name) {
  if (!Array.isArray(tags)) return null;
  const wanted = String(name || '').toLowerCase();
  return tags.find((tag) => String(tag?.name || '').toLowerCase() === wanted)?.value || null;
}

function parseSalary(value) {
  if (!value) return null;
  const text = String(value).toLowerCase().replace(/,/g, '').trim();
  const numbers = [...text.matchAll(/(\d+(?:\.\d+)?)/g)].map((match) => Number(match[1]));
  if (!numbers.length) return null;

  const isCrore = /\d+(?:\.\d+)?\s*(?:cr(?:ore)?s?)(?![a-z])/i.test(text);
  const isLakh = /\d+(?:\.\d+)?\s*(?:lpa|l(?:ac|akh)?)(?![a-z])/i.test(text) ||
    /\b(?:lacs?|lakhs?)\b/i.test(text);
  const isThousand = /\d+(?:\.\d+)?\s*k(?![a-z])/i.test(text);
  const multiplier = isCrore ? 10000000 : isLakh ? 100000 : isThousand ? 1000 : 1;
  const interval = /lpa|per annum|annual|annually|yearly|year|\/yr\b/i.test(text)
    ? 'year'
    : /monthly|per month|month|\/mo\b/i.test(text)
      ? 'month'
      : /hourly|per hour|hour|\/hr\b/i.test(text)
        ? 'hour'
        : 'unknown';
  const currency = /₹|\binr\b|\brs\.?|\blpa\b|\blacs?\b|\blakhs?\b|\bcr(?:ore)?s?\b/i.test(text)
    ? 'INR'
    : /\busd\b|\$/i.test(text)
      ? 'USD'
      : /€|\beur\b/i.test(text)
        ? 'EUR'
        : /£|\bgbp\b/i.test(text)
          ? 'GBP'
          : null;

  return {
    minimum: numbers[0] * multiplier,
    maximum: (numbers[1] ?? numbers[0]) * multiplier,
    interval,
    currency,
  };
}

function extractExperience(text = '') {
  const range = String(text).match(/\b(\d{1,2})\s*(?:-|–|—|to)\s*(\d{1,2})\s*(?:years?|yrs?)\b/i);
  if (range) return { minimum: Number(range[1]), maximum: Number(range[2]) };

  const single = String(text).match(/\b(\d{1,2})\s*\+?\s*(?:years?|yrs?)\b/i);
  return single ? { minimum: Number(single[1]), maximum: undefined } : null;
}

export function buildBrightDataSearchUrl(query, { countryCode, location } = {}, filters = {}) {
  const searchTerms = [];
  const addTerm = (value) => {
    const term = String(value || '').replace(/\s+/g, ' ').trim();
    if (term && !searchTerms.some((existing) => existing.toLowerCase() === term.toLowerCase())) {
      searchTerms.push(term);
    }
  };
  const title = String(filters.q || '').trim();
  if (title && !String(query || '').toLowerCase().includes(title.toLowerCase())) addTerm(title);
  addTerm(query || title || 'software developer');
  addTerm(filters.company);

  const hasMinExperience = filters.minExperience !== undefined &&
    filters.minExperience !== null && String(filters.minExperience).trim() !== '';
  const hasMaxExperience = filters.maxExperience !== undefined &&
    filters.maxExperience !== null && String(filters.maxExperience).trim() !== '';
  const minExperience = Number(filters.minExperience);
  const maxExperience = Number(filters.maxExperience);
  if (hasMinExperience && Number.isFinite(minExperience) &&
      hasMaxExperience && Number.isFinite(maxExperience)) {
    addTerm(`${minExperience}-${maxExperience} years experience`);
  } else if (hasMaxExperience && Number.isFinite(maxExperience)) {
    addTerm(`0-${maxExperience} years experience`);
  } else if (hasMinExperience && Number.isFinite(minExperience)) {
    addTerm(`${minExperience}+ years experience`);
  }
  addTerm('jobs');
  addTerm(location);

  const googleUrl = new URL('https://www.google.com/search');
  googleUrl.searchParams.set('q', searchTerms.join(' '));
  googleUrl.searchParams.set('ibp', 'htl;jobs');
  googleUrl.searchParams.set('hl', 'en');
  googleUrl.searchParams.set('brd_json', '1');
  const requestedPage = Number.parseInt(filters.page, 10);
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
  googleUrl.searchParams.set('start', String((page - 1) * 10));
  if (countryCode) googleUrl.searchParams.set('gl', countryCode.toLowerCase());
  return googleUrl.toString();
}

export function buildBrightDataRequestPayload({ zone, query, countryCode, location, filters = {} }) {
  return {
    zone,
    url: buildBrightDataSearchUrl(query, { countryCode, location }, filters),
    format: 'raw',
  };
}

export function buildBrightDataSearchPlans({ query = '', filters = {}, profile = null } = {}) {
  const candidateTitles = uniqueTerms([
    filters.q,
    ...(Array.isArray(filters.jobTitles) ? filters.jobTitles : []),
    ...(profile?.preferences?.jobTitles || []),
    profile?.currentDesignation,
  ], 5);
  const skills = uniqueTerms([
    ...Object.values(profile?.skills || {}).flatMap((values) => Array.isArray(values) ? values : []),
    ...(profile?.projects || []).flatMap((project) => project.technologies || []),
  ], 6);
  const titlePhrases = candidateTitles.map((title) => {
    const titleWords = new Set(title.toLowerCase().split(/\W+/).filter(Boolean));
    const relevantSkills = skills.filter((skill) => !titleWords.has(skill.toLowerCase())).slice(0, 2);
    return [title, ...relevantSkills].join(' ');
  });
  const phrases = uniqueTerms([
    ...titlePhrases,
    skills.length ? `${skills.slice(0, 3).join(' ')} developer` : '',
    ...(!candidateTitles.length ? [query] : []),
  ], 8);
  const modes = (Array.isArray(filters.workModes) ? filters.workModes : [])
    .map((mode) => {
      const normalized = String(mode).toLowerCase();
      return { onsite: 'on-site' }[normalized] || normalized;
    });
  const modeTerms = modes.length ? modes : [''];
  const variants = uniqueTerms(phrases.flatMap((phrase) =>
    modeTerms.map((mode) => [mode, phrase].filter(Boolean).join(' '))), 24);
  const { queries: locationQueries, warning } = providerLocationQueries(filters);
  const extraLocation = String(filters.location || '').trim();
  const inferredCountryCode = normalizeLocation(extraLocation).countryCode ||
    normalizeLocation(profile?.personalInfo?.location || '').countryCode ||
    normalizeLocation(locationQueries[0]?.location || '').countryCode;
  const locations = locationQueries.map((locationQuery) => ({
    ...locationQuery,
    countryCode: locationQuery.countryCode || inferredCountryCode,
    location: uniqueTerms([locationQuery.location, extraLocation], 2).join(', '),
  }));
  const plans = locations.map((locationQuery) => ({
    ...locationQuery,
    query: variants[0] || query || 'software developer',
  }));
  for (let variantIndex = 1; variantIndex < variants.length && plans.length < MAX_SEARCH_REQUESTS; variantIndex++) {
    for (const locationQuery of locations) {
      if (plans.length >= MAX_SEARCH_REQUESTS) break;
      plans.push({ ...locationQuery, query: variants[variantIndex] });
    }
  }
  if (plans.length > MAX_SEARCH_REQUESTS) {
    plans.length = MAX_SEARCH_REQUESTS;
  }
  const planWarning = variants.length * locations.length > plans.length
    ? `Bright Data search is limited to ${MAX_SEARCH_REQUESTS} Google Jobs queries per search.`
    : '';
  return { plans, warning: [warning, planWarning].filter(Boolean).join(' ') };
}

export function extractBrightDataJobs(data) {
  const structured = [
    ...asList(data.jobs?.items),
    ...(Array.isArray(data.jobs) ? data.jobs : []),
    ...asList(data.jobs_results),
    ...asList(data.job_results),
    ...asList(data.jobs_box?.items),
    ...asList(data.jobs_box?.jobs),
    ...asList(data.jobs_box?.results),
  ];
  if (structured.length) return structured;

  return asList(data.organic).filter((result) => {
    try {
      const url = new URL(result.link || result.url);
      const segments = url.pathname.split('/').filter(Boolean);
      const hasJobPath = segments.some((segment, index) =>
        (/^(job|jobs|career|careers|vacancy|vacancies|position|positions)$/i.test(segment) && index < segments.length - 1) ||
        /^viewjob$/i.test(segment));
      const knownJobBoard = /(^|\.)(linkedin\.com|indeed\.com|lever\.co|greenhouse\.io|ashbyhq\.com|myworkdayjobs\.com)$/i.test(url.hostname);
      return hasJobPath || (knownJobBoard && segments.length > 1);
    } catch {
      return false;
    }
  });
}

export default class BrightDataSource extends JobSource {
  provider = 'brightdata';

  async fetchJobs({ query = '', filters = {}, profile = null } = {}) {
    if (!env.BRIGHTDATA_API_KEY || !env.BRIGHTDATA_SERP_ZONE) {
      throw new Error('BRIGHTDATA_API_KEY and BRIGHTDATA_SERP_ZONE are required');
    }
    this.warnings = [];
    const { plans, warning } = buildBrightDataSearchPlans({ query, filters, profile });
    if (warning) this.warnings.push(warning);
    const requestedPage = Number.parseInt(filters.page, 10);
    const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
    console.info(`[Bright Data] Search started: ${plans.length} plan(s), page ${page}.`);
    const results = await Promise.all(plans.map(async ({ countryCode, location, query: searchQuery }, index) => {
      const start = (page - 1) * 10;
      try {
        const requestPayload = buildBrightDataRequestPayload({
          zone: env.BRIGHTDATA_SERP_ZONE,
          query: searchQuery,
          countryCode,
          location,
          filters: { ...filters, page },
        });
        let attempt = 0;
        const response = await requestProvider('Bright Data', async () => {
          attempt++;
          console.info(`[Bright Data] Sending request ${index + 1}/${plans.length}, attempt ${attempt}/2 (country=${countryCode || 'default'}, start=${start}).`);
          try {
            return await axios.post(ENDPOINT, requestPayload, {
              headers: {
                Authorization: `Bearer ${env.BRIGHTDATA_API_KEY}`,
                'Content-Type': 'application/json',
              },
              timeout: 60000,
              maxContentLength: 20 * 1024 * 1024,
            });
          } catch (error) {
            console.error(`[Bright Data] Axios attempt ${attempt}/2 failed.`, {
              message: error.message,
              code: error.code || null,
              status: error.response?.status || null,
              endpoint: ENDPOINT,
              method: 'POST',
            });
            throw error;
          }
        });
        console.info(`[Bright Data] Response ${index + 1}/${plans.length} received (HTTP ${response.status}).`);
        let payload = response.data;
        if (typeof payload === 'string') {
          try {
            payload = JSON.parse(payload);
          } catch {
            throw new Error('Bright Data returned invalid JSON');
          }
        }
        if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
          throw new Error('Bright Data returned an invalid Google Jobs response');
        }
        const jobs = extractBrightDataJobs(payload);
        console.info(`[Bright Data] Response ${index + 1}/${plans.length} parsed (${jobs.length} job record(s)).`);
        return { countryCode, jobs, error: null };
      } catch (error) {
        console.error(`[Bright Data] Request ${index + 1}/${plans.length} failed (country=${countryCode || 'default'}, start=${start}, code=${error.code || 'n/a'}, status=${error.status || error.response?.status || 'n/a'}).`);
        return { countryCode, jobs: [], error };
      }
    }));

    const failed = results.filter((result) => result.error);
    this.warnings.push(...failed.map(({ countryCode, error }) =>
      `Bright Data search failed${countryCode ? ` for ${countryCode}` : ''}: ${error.message}`));
    if (failed.length === results.length) {
      console.error(`[Bright Data] Search failed: all ${results.length} request(s) failed.`);
      const error = new Error(this.warnings.join(' '));
      error.providerSafe = true;
      throw error;
    }
    const jobs = results.flatMap(({ jobs: resultJobs }) => resultJobs.map((job) => this.normalizeJob(job)).filter(Boolean));
    console.info(`[Bright Data] Search completed: ${jobs.length} normalized job(s), ${failed.length} failed request(s).`);
    return jobs;
  }

  normalizeJob(job) {
    const applyOption = asList(job.apply_options).find((option) => option?.link || option?.url);
    const applyUrl = job.apply_url || job.apply_link || job.job_url || applyOption?.link || applyOption?.url ||
      job.url || job.link || job.share_link;
    const detected = job.detected_extensions || {};
    const title = job.title || job.job_title || job.position || '';
    const rawDescription = [
      job.description,
      job.snippet,
      job.summary,
      job.experience,
      ...asList(job.extensions).filter((extension) => typeof extension === 'string'),
    ].filter(Boolean).join(' ');
    const searchableText = `${title} ${rawDescription}`;
    const remote = detected.work_from_home === true ||
      String(detected.work_from_home || '').toLowerCase() === 'true' ||
      String(job.is_remote || '').toLowerCase() === 'true';
    const location = locationText(job.location || job.location_name || job.job_location);
    const rawWorkplace = getTag(job.tags, 'Work mode') || getTag(job.tags, 'Workplace type') ||
      job.workplace_type || job.work_mode || detected.workplace_type;
    const workplaceType = normalizeWorkplace(rawWorkplace, {
      isRemote: remote,
      location,
      description: searchableText,
    });
    const normalized = this.build({
      externalId: job.job_id || job.id || applyUrl,
      title,
      companyName: job.company?.name || job.company_name || job.employer_name || job.company || job.source,
      location: location || (workplaceType === 'remote' ? 'Remote' : ''),
      text: rawDescription,
      jobUrl: applyUrl,
      applyUrl,
      publishedAt: job.published_at || job.posted_at || job.date || detected.posted_at || getTag(job.tags, 'Posted'),
      employmentType: getTag(job.tags, 'Employment type') || job.employment_type || job.job_type || detected.schedule_type,
      workplaceType,
      isRemote: remote,
      remoteEligibilityCountries: job.remote_eligibility_countries || job.eligible_countries,
      worldwideRemote: job.worldwide_remote,
      salary: parseSalary(getTag(job.tags, 'Salary')),
    });
    if (normalized) {
      normalized.experience = extractExperience(searchableText) || normalized.experience;
    }
    return normalized;
  }
}
