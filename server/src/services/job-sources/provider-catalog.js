import { env } from '../../config/env.js';
import { JobSource, ProviderHealth } from '../../models/index.js';
import { createSource } from './source.factory.js';

const definitions = [
  { type: 'remoteok', name: 'Remote OK', configured: true, isPublic: true },
  { type: 'jobicy', name: 'Jobicy', configured: true, isPublic: true },
  { type: 'jooble', name: 'Jooble', configured: Boolean(env.JOOBLE_API_KEY), keyName: 'JOOBLE_API_KEY' },
  { type: 'serpapi', name: 'SerpApi Google Jobs', configured: Boolean(env.SERPAPI_API_KEY), keyName: 'SERPAPI_API_KEY' },
  { type: 'adzuna', name: 'Adzuna', configured: Boolean(env.ADZUNA_APP_ID && env.ADZUNA_APP_KEY), keyName: 'ADZUNA_APP_ID and ADZUNA_APP_KEY' },
  { type: 'openai', name: 'OpenAI Web Search', configured: Boolean(env.OPENAI_API_KEY), keyName: 'OPENAI_API_KEY' },
  {
    type: 'brightdata',
    name: 'Bright Data Google Jobs',
    configured: Boolean(env.BRIGHTDATA_API_KEY && env.BRIGHTDATA_SERP_ZONE),
    keyName: 'BRIGHTDATA_API_KEY and BRIGHTDATA_SERP_ZONE',
  },
];

export async function providerStatuses() {
  const healthRows = await ProviderHealth.find().lean();
  const health = new Map(healthRows.map((row) => [row.provider, row]));
  const configuredSources = await JobSource.find().sort({ name: 1 }).lean();
  const builtIns = definitions.map((definition) => {
    const saved = health.get(definition.type);
    return {
      ...definition,
      enabled: definition.configured && saved?.isEnabled !== false,
      lastRequestedAt: saved?.lastRequestedAt || null,
      lastSuccessfulAt: saved?.lastSuccessfulAt || null,
      lastError: saved?.lastError || null,
      totalRequests: saved?.totalRequests || 0,
      dailyRequests: saved?.dailyRequests || 0,
    };
  });
  const companyFeeds = configuredSources.map((source) => ({
    type: source.type,
    name: source.name,
    configured: true,
    enabled: source.isEnabled,
    lastSuccessfulAt: source.lastSuccessfulSync || null,
    lastError: source.lastError || null,
    boardId: source.boardId,
    id: String(source._id),
  }));
  return [...builtIns, ...companyFeeds];
}

export async function discoverySources() {
  const statuses = await providerStatuses();
  const builtIns = statuses.filter((status) => status.id === undefined && status.enabled)
    .map((status) => ({
      name: status.name,
      displayName: status.name,
      type: status.type,
      boardId: 'public',
      searchConfig: {},
    }));
  const companyFeeds = (await JobSource.find({ isEnabled: true }).sort({ name: 1 })).map((source) => source.toObject());
  return { sources: [...builtIns, ...companyFeeds], statuses };
}

export async function setProviderEnabled(type, enabled) {
  const provider = definitions.find((definition) => definition.type === type);
  if (!provider) throw new Error('Unsupported built-in provider');
  if (enabled && !provider.configured) throw new Error(`${provider.keyName} is not configured on the server`);
  await ProviderHealth.findOneAndUpdate(
    { provider: type },
    { $set: { isEnabled: enabled } },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );
  return providerStatuses();
}

export async function testProvider(type) {
  const provider = definitions.find((definition) => definition.type === type);
  if (!provider) throw new Error('Unknown provider');
  if (!provider.configured) throw new Error(`${provider.keyName} is not configured on the server`);
  const source = createSource({ name: provider.name, type, boardId: 'public', searchConfig: {} });
  try {
    const jobs = await source.fetchJobs({ query: 'software developer jobs', filters: {} });
    await recordProviderRequest(type);
    return { ok: true, count: jobs.length, sample: jobs.slice(0, 3).map((job) => job.title) };
  } catch (error) {
    await recordProviderRequest(type, error.message);
    throw error;
  }
}

export async function recordProviderRequest(provider, error = null) {
  const now = new Date();
  const dayStart = new Date(now);
  dayStart.setHours(0, 0, 0, 0);
  await ProviderHealth.updateOne(
    { provider },
    { $setOnInsert: { isEnabled: true, dailyWindowStart: dayStart, dailyRequests: 0 } },
    { upsert: true },
  );
  const current = await ProviderHealth.findOne({ provider }).select('dailyWindowStart').lean();
  if (current?.dailyWindowStart?.getTime() !== dayStart.getTime()) {
    await ProviderHealth.updateOne({ provider }, { $set: { dailyWindowStart: dayStart, dailyRequests: 0 } });
  }
  await ProviderHealth.updateOne(
    { provider },
    {
      $set: {
        lastRequestedAt: now,
        ...(error ? { lastError: String(error).slice(0, 300) } : { lastSuccessfulAt: now, lastError: '' }),
      },
      $inc: { totalRequests: 1, dailyRequests: 1 },
    },
  );
}
