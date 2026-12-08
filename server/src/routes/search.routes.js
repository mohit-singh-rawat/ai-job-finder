import { Router } from 'express';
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
    maxExperience: z.coerce.number().min(0).max(60).optional(),
    sort: z.enum(['score', 'newest']).optional(),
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

r.put('/settings', validate(z.object({ enabled: z.boolean() })), ah(async (req, res) => {
  req.user.set('settings.search.enabled', req.body.enabled);
  await req.user.save();
  res.json({ enabled: req.body.enabled });
}));

export default r;