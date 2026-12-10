import { Router } from 'express';
import axios from 'axios';
import { z } from 'zod';
import { env } from '../config/env.js';
import { CandidateProfile, SearchRun } from '../models/index.js';
import { ah, requireAuth, validate, HttpError } from '../middleware/index.js';
import { runDailySearch, isRunning } from '../jobs/dailyJobSearch.js';
import { FreeJobSourcesUnavailableError, ProfileSearchError, searchAndScoreProfileJobs } from '../services/ai/profile-job-search.service.js';
import { runJobDiscovery } from '../services/ai/job-discovery.service.js';
import { providerStatuses, setProviderEnabled, testProvider } from '../services/job-sources/provider-catalog.js';
import { groundedSearchFailureMessage } from '../services/ai/gemini-search-errors.js';

const r = Router();
r.use(requireAuth);
const activeDiscovery = new Set();
const filterValues = z.array(z.string().trim().max(100)).max(50).default([]);
const jobSearchBody = z.object({
  filters: z.object({
    q: z.string().trim().max(150).optional(),
    company: z.string().trim().max(150).optional(),
    location: z.string().trim().max(150).optional(),
    countries: filterValues,
    states: filterValues,
    cities: filterValues,
    workModes: filterValues,
    sources: filterValues,
    minScore: z.coerce.number().min(0).max(100).optional(),
    minSalary: z.coerce.number().min(0).optional(),
    minExperience: z.coerce.number().min(0).max(60).optional(),
    maxExperience: z.coerce.number().min(0).max(60).optional(),
    sort: z.enum(['score', 'newest']).optional(),
    page: z.coerce.number().int().min(1).max(100).optional(),
  }).default({}),
});

r.get('/providers', ah(async (req, res) => res.json({ providers: await providerStatuses() })));

r.put('/providers/:type', validate(z.object({ enabled: z.boolean() })), ah(async (req, res) => {
  try {
    res.json({ providers: await setProviderEnabled(req.params.type, req.body.enabled) });
  } catch (error) {
    throw new HttpError(400, error.message);
  }
}));

r.post('/providers/:type/test', ah(async (req, res) => {
  try {
    res.json(await testProvider(req.params.type));
  } catch (error) {
    throw new HttpError(502, error.message);
  }
}));

r.post('/jobs', validate(jobSearchBody), ah(async (req, res) => {
  const userId = String(req.user._id);
  if (activeDiscovery.has(userId)) throw new HttpError(409, 'A job search is already running for your account.');
  activeDiscovery.add(userId);
  try {
    const profile = await CandidateProfile.findOne({ userId: req.user._id });
    if (!profile) throw new HttpError(400, 'Upload a resume or complete your profile before searching jobs.');
    res.json(await runJobDiscovery({ user: req.user, profile, filters: req.body.filters }));
  } finally {
    activeDiscovery.delete(userId);
  }
}));

r.post('/web', validate(z.object({ query: z.string().trim().max(200).optional() })), ah(async (req, res) => {
  const profile = await CandidateProfile.findOne({ userId: req.user._id });
  if (!profile) throw new HttpError(400, 'Upload a resume or complete your profile before searching jobs.');
  try {
    res.json(await searchAndScoreProfileJobs({ user: req.user, profile, hint: req.body.query }));
  } catch (error) {
    if (error instanceof ProfileSearchError) throw new HttpError(400, error.message);
    if (error instanceof FreeJobSourcesUnavailableError) throw new HttpError(503, error.message);
    console.error('Gemini grounded job search failed', error);
    throw new HttpError(502, groundedSearchFailureMessage(error, env.GEMINI_SEARCH_MODEL));
  }
}));

r.get('/status', ah(async (req, res) => {
  const visibleRuns = { $or: [{ userId: req.user._id }, { userId: null }] };
  const [last, lastOk] = await Promise.all([
    SearchRun.findOne(visibleRuns).sort({ startedAt: -1 }),
    SearchRun.findOne({ ...visibleRuns, status: { $in: ['completed', 'partial'] } }).sort({ startedAt: -1 }),
  ]);
  res.json({ running: activeDiscovery.has(String(req.user._id)) || isRunning() || last?.status === 'running', last, lastSuccessful: lastOk?.completedAt,
    schedule: { cron: env.DAILY_SEARCH_CRON, timezone: env.APP_TIMEZONE, enabledInEnv: env.DAILY_SEARCH_ENABLED === 'true' },
    enabled: req.user.settings?.search?.enabled !== false });
}));

r.post('/run', ah(async (req, res) => {
  if (isRunning()) return res.status(409).json({ message: 'A search is already running' });
  runDailySearch({ trigger: 'manual' }).then((o) => o.skipped && console.log(o.reason)).catch((e) => console.error('manual run failed', e.message));
  res.status(202).json({ message: 'Search started' });
}));

r.get('/history', ah(async (req, res) => res.json({
  items: await SearchRun.find({ $or: [{ userId: req.user._id }, { userId: null }] }).sort({ startedAt: -1 }).limit(30),
})));

r.post('/brightdata-test', validate(z.object({
  q: z.string().trim().min(1, 'Job title is required').max(150),
  location: z.string().trim().max(150).default(''),
  company: z.string().trim().max(150).default(''),
  workModes: z.array(z.string()).default([]),
  countries: z.array(z.string()).default([]),
  states: z.array(z.string()).default([]),
  cities: z.array(z.string()).default([]),
  minExperience: z.coerce.number().optional(),
  maxExperience: z.coerce.number().optional(),
  page: z.coerce.number().int().min(1).default(1),
})), ah(async (req, res) => {
  if (!env.BRIGHTDATA_API_KEY || !env.BRIGHTDATA_SERP_ZONE) {
    throw new HttpError(503, 'BRIGHTDATA_API_KEY and BRIGHTDATA_SERP_ZONE are not configured');
  }
  const { q, location, company, workModes, countries, states, cities, minExperience, maxExperience, page } = req.body;

  const countryNames = { IN: 'India', US: 'USA', GB: 'UK', CA: 'Canada', AU: 'Australia', DE: 'Germany', SG: 'Singapore' };
  const countryNamesLower = Object.fromEntries(Object.entries(countryNames).map(([k, v]) => [k, v.toLowerCase()]));

  // Extract plain state names from "CC|StateName" format
  const stateNames = states.map((s) => s.includes('|') ? s.split('|')[1] : s);
  const countryLabels = countries.map((c) => countryNames[c.toUpperCase()] || c);
  const countryCode = countries[0]?.toLowerCase();

  // Build base query parts (everything except location)
  const baseParts = [];
  if (q) baseParts.push(q);
  if (company) baseParts.push(`at ${company}`);
  if (workModes.length) baseParts.push(workModes.map((m) => ({ onsite: 'on-site' }[m] || m)).join(' '));
  if (minExperience != null && maxExperience != null) baseParts.push(`${minExperience}-${maxExperience} years experience`);
  else if (minExperience != null) baseParts.push(`${minExperience}+ years experience`);
  else if (maxExperience != null) baseParts.push(`0-${maxExperience} years experience`);
  baseParts.push('jobs');
  if (!q && baseParts.length === 1) baseParts.unshift('software developer');

  // One search plan per state; if no states, one plan with country/location
  const locationSlots = stateNames.length
    ? stateNames.map((state) => [state, ...countryLabels].join(' '))
    : location
      ? [location]
      : countryLabels.length
        ? [countryLabels.join(' ')]
        : [''];

  const buildUrl = (locationSlot) => {
    const parts = [...baseParts];
    if (locationSlot) parts.push(locationSlot);
    const u = new URL('https://www.google.com/search');
    u.searchParams.set('q', parts.join(' '));
    u.searchParams.set('hl', 'en');
    u.searchParams.set('brd_json', '1');
    u.searchParams.set('start', String((page - 1) * 10));
    if (countryCode) u.searchParams.set('gl', countryCode);
    return u;
  };

  // Fire one request per location slot in parallel
  const requests = locationSlots.map((slot) => buildUrl(slot));
  console.info(`[BrightData] ${requests.length} request(s):`, requests.map((u) => u.searchParams.get('q')));

  const responses = await Promise.all(requests.map(async (googleUrl) => {
    try {
      const { data } = await axios.post('https://ub.api.brightdata.com/request',
        { zone: env.BRIGHTDATA_SERP_ZONE, url: googleUrl.toString(), format: 'raw' },
        { headers: { Authorization: `Bearer ${env.BRIGHTDATA_API_KEY}`, 'Content-Type': 'application/json' }, timeout: 90000, responseType: 'text' },
      );
      const raw = String(data || '');
      console.info(`[BrightData] response length=${raw.length} preview=${raw.slice(0, 300)}`);
      if (!raw.trim()) throw new HttpError(502, 'BrightData returned an empty response.');
      if (raw.trimStart().startsWith('<')) throw new HttpError(502, 'BrightData returned an HTML error page. Check BRIGHTDATA_API_KEY and BRIGHTDATA_SERP_ZONE.');
      try {
        return JSON.parse(raw);
      } catch {
        throw new HttpError(502, `BrightData returned invalid JSON: ${raw.slice(0, 300)}`);
      }
    } catch (e) {
      if (e instanceof HttpError) throw e;
      const status = e.response?.status;
      const raw = String(e.response?.data || '');
      console.error('[BrightData] request failed', status, e.message, raw.slice(0, 200));
      if (e.code === 'ECONNABORTED') throw new HttpError(504, 'BrightData request timed out. Try again or reduce the number of selected states.');
      if (raw.trimStart().startsWith('<')) throw new HttpError(502, `BrightData returned an HTML error page (HTTP ${status}). Check credentials.`);
      throw new HttpError(502, `BrightData error${status ? ` (${status})` : ''}: ${raw || e.message}`);
    }
  }));

  // Merge all jobs, deduplicate by title+company
  const seen = new Set();
  const allJobs = [];
  for (const parsed of responses) {
    const batch = [
      ...(parsed.jobs?.items || []),
      ...(Array.isArray(parsed.jobs) ? parsed.jobs : []),
      ...(parsed.jobs_results || []),
      ...(parsed.jobs_box?.items || []),
      ...(parsed.organic || []),
    ];
    for (const job of batch) {
      const key = `${(job.title || '').toLowerCase()}|${(job.company_name || job.company?.name || '').toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);
      allJobs.push(job);
    }
  }

  // Post-filter: job location must match at least one selected state/city (OR logic)
  const locationTerms = [
    ...stateNames.map((s) => s.toLowerCase()),
    ...cities.map((c) => c.toLowerCase()),
  ];
  const countryTermsLower = countries.map((c) => countryNamesLower[c.toUpperCase()] || c.toLowerCase());

  const filteredJobs = locationTerms.length
    ? allJobs.filter((job) => {
        const loc = String(job.location || job.location_name || job.job_location || '').toLowerCase();
        if (!loc) return true;
        return locationTerms.some((term) => loc.includes(term));
      })
    : countryTermsLower.length
      ? allJobs.filter((job) => {
          const loc = String(job.location || job.location_name || job.job_location || '').toLowerCase();
          if (!loc) return true;
          return countryTermsLower.some((term) => loc.includes(term));
        })
      : allJobs;

  console.info(`[BrightData] total=${allJobs.length} filtered=${filteredJobs.length} locationTerms=${JSON.stringify(locationTerms)}`);

  res.json({
    _query: requests.map((u) => u.searchParams.get('q')).join(' | '),
    _url: requests[0].toString(),
    _total: allJobs.length,
    _filtered: filteredJobs.length,
    jobs: filteredJobs,
    general: responses[0]?.general,
  });
}));

r.post('/brightdata-upsert', validate(z.object({
  title: z.string().min(1).max(200),
  company: z.string().max(200).default(''),
  location: z.string().max(200).default(''),
  applyUrl: z.string().max(1000).default(''),
  description: z.string().max(5000).default(''),
  employmentType: z.string().max(100).optional(),
  source: z.string().max(100).default('brightdata'),
  publishedAt: z.string().max(200).optional(),
})), ah(async (req, res) => {
  const { upsertJob } = await import('../services/matching/deduplication.service.js');
  const { title, company, location, applyUrl, description, employmentType, source, publishedAt } = req.body;
  const parsedDate = publishedAt ? new Date(publishedAt) : null;
  const result = await upsertJob({
    title,
    company: { name: company },
    location,
    applyUrl,
    jobUrl: applyUrl,
    descriptionText: description,
    employmentType,
    workplaceType: 'unknown',
    source: { name: source, type: 'web', externalId: applyUrl || `${title}-${company}` },
    isActive: true,
    ...(parsedDate && !isNaN(parsedDate) ? { publishedAt: parsedDate } : {}),
    firstSeenAt: new Date(),
    lastSeenAt: new Date(),
  });
  res.json({ jobId: result.id });
}));

r.put('/settings', validate(z.object({ enabled: z.boolean() })), ah(async (req, res) => {
  req.user.set('settings.search.enabled', req.body.enabled);
  await req.user.save();
  res.json({ enabled: req.body.enabled });
}));

export default r;