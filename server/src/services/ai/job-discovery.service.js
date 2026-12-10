import { env } from '../../config/env.js';
import { Job, JobSource, SearchRun } from '../../models/index.js';
import { matchJob } from '../matching/matching.service.js';
import { filterJobsByLocation, matchesJobFilters } from '../matching/job-filters.js';
import { normalizeCountryCode } from '../matching/location-normalizer.js';
import { upsertJob } from '../matching/deduplication.service.js';
import { createSource } from '../job-sources/source.factory.js';
import { discoverySources, recordProviderRequest } from '../job-sources/provider-catalog.js';
import { safeProviderError } from '../job-sources/provider-request.js';
import { buildProviderSearchQuery, filterValues, selectedLocationTerms } from '../job-sources/search-terms.js';
import { passesSearchConfig } from '../job-sources/search-filter.js';
import { errorStatus, hash, sleep } from '../../utils/text.js';

function canonicalUrl(value) {
  try {
    const url = new URL(value);
    url.hash = '';
    url.hostname = url.hostname.toLowerCase().replace(/^www\./, '');
    url.pathname = url.pathname.replace(/\/+$/, '') || '/';
    for (const key of [...url.searchParams.keys()]) {
      if (/^(utm_.+|fbclid|gclid|ref|source)$/i.test(key)) url.searchParams.delete(key);
    }
    url.searchParams.sort();
    return url.toString();
  } catch {
    return '';
  }
}

export function deduplicateListings(jobs) {
  const seen = new Set();
  const unique = [];
  for (const job of jobs) {
    const company = String(job.company?.name || '').trim().toLowerCase();
    const title = String(job.title || '').trim().toLowerCase();
    const location = String(job.location || '').trim().toLowerCase();
    const url = canonicalUrl(job.applyUrl || job.jobUrl);
    const keys = [
      job.source?.externalId ? `id:${job.source.name}:${job.source.boardId || ''}:${job.source.externalId}` : '',
      url ? `url:${url}` : '',
      company && title ? `fallback:${hash([company, title, location].join('|'))}` : '',
    ].filter(Boolean);
    if (keys.some((key) => seen.has(key))) continue;
    keys.forEach((key) => seen.add(key));
    unique.push(job);
  }
  return unique;
}

export function providerModeWarning(source, filters = {}) {
  const modes = filterValues(filters.workModes || filters.workplaceType).map((mode) => mode.toLowerCase());
  const unsupportedModes = modes.filter((mode) => mode !== 'remote');
  if (!unsupportedModes.length || !['remoteok', 'jobicy'].includes(source.type)) return null;
  const labels = unsupportedModes.map((mode) => mode === 'onsite' ? 'on-site' : mode);
  return `${source.name} only provides remote listings and cannot supply ${labels.join(' / ')} jobs.`;
}

function filterQuery(profile, filters) {
  const locations = selectedLocationTerms(filters);
  const providerQuery = buildProviderSearchQuery(profile, [filters.q, filters.company, filters.location].filter(Boolean).join(' '));
  const modes = filterValues(filters.workModes).map((mode) => ({ onsite: 'on-site' }[mode] || mode));
  const experience = filters.minExperience && filters.maxExperience
    ? `${filters.minExperience}-${filters.maxExperience} years experience`
    : filters.maxExperience
      ? `up to ${filters.maxExperience} years experience`
      : filters.minExperience
        ? `${filters.minExperience}+ years experience`
        : '';
  const hint = [filters.q, filters.company, filters.location, ...locations, ...modes].filter(Boolean).join(' ');
  return [providerQuery, ...modes, experience].filter(Boolean).join(' ').slice(0, 240) || hint || 'software developer jobs';
}

async function fetchWithRetry(source, query, filters, profile) {
  const adapter = createSource(source);
  let lastError;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      return { adapter, jobs: await adapter.fetchJobs({ query, filters, profile }) };
    } catch (error) {
      lastError = error;
      if (error.providerSafe) throw error;
      const status = errorStatus(error);
      if (status && status < 500 && status !== 429) break;
      if (attempt < 1) await sleep(400);
    }
  }
  if (lastError?.response || lastError?.code) throw safeProviderError(source.name, lastError);
  throw lastError;
}

function providerKey(source) {
  return source._id ? `source:${source._id}` : `provider:${source.type}`;
}

function makeSearchStats(statuses) {
  return new Map(statuses.map((status) => [
    status.id ? `source:${status.id}` : `provider:${status.type}`,
    {
      name: status.name,
      provider: status.type,
      configured: status.configured,
      enabled: status.enabled,
      searched: false,
      fetched: 0,
      error: null,
      warnings: [],
    },
  ]));
}

function providerErrorText(source, error) {
  if (error?.providerSafe) return error.message;
  if (error?.response || error?.code) return safeProviderError(source.name, error).message;
  return String(error?.message || 'Provider request failed').slice(0, 300);
}

export async function mapWithConcurrency(items, concurrency, callback) {
  const results = new Array(items.length);
  let nextIndex = 0;
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (nextIndex < items.length) {
      const index = nextIndex++;
      results[index] = await callback(items[index], index);
    }
  });
  await Promise.all(workers);
  return results;
}

export async function collectProviderResults(sources, { query, filters, profile, fetchSource = fetchWithRetry } = {}) {
  return Promise.all(sources.map(async (source) => {
    try {
      const result = await fetchSource(source, query, filters, profile);
      return { source, jobs: Array.isArray(result.jobs) ? result.jobs : result, adapter: result.adapter, error: null };
    } catch (error) {
      return { source, jobs: [], error: providerErrorText(source, error) };
    }
  }));
}

function selectedSourceFilters(filters) {
  return {
    ...filters,
    countries: filterValues(filters.countries || filters.country).map((value) => normalizeCountryCode(value) || value),
    states: filterValues(filters.states || filters.state),
    cities: filterValues(filters.cities || filters.city),
    workModes: filterValues(filters.workModes || filters.workplaceType),
    sources: filterValues(filters.sources || filters.source),
  };
}

export async function runJobDiscovery({ user, profile, filters = {} }) {
  const startedAt = new Date();
  const normalizedFilters = selectedSourceFilters(filters);
  const query = filterQuery(profile, normalizedFilters);
  const { sources: enabledSources, statuses } = await discoverySources();
  const selectedProviders = new Set(normalizedFilters.sources.map((value) => value.toLowerCase()));
  const sources = selectedProviders.size
    ? enabledSources.filter((source) => selectedProviders.has(source.type.toLowerCase()) ||
      selectedProviders.has(source.name.toLowerCase()))
    : enabledSources;
  const statsMap = makeSearchStats(statuses);
  const run = await SearchRun.create({
    userId: user._id,
    startedAt,
    status: 'running',
    trigger: 'manual-filtered',
    timezone: env.APP_TIMEZONE,
  });
  const warnings = [];
  const errors = [];
  if (selectedProviders.size && !sources.length) warnings.push('None of the selected providers are configured and enabled.');
  const hasRequestedFilters = [
    normalizedFilters.q,
    normalizedFilters.company,
    normalizedFilters.location,
    normalizedFilters.minScore,
    normalizedFilters.minSalary,
    normalizedFilters.minExperience,
    normalizedFilters.maxExperience,
    ...normalizedFilters.countries,
    ...normalizedFilters.states,
    ...normalizedFilters.cities,
    ...normalizedFilters.workModes,
  ].some(Boolean);
  const localFilterTypes = new Set(['remoteok', 'jobicy', 'greenhouse', 'lever', 'ashby', 'custom']);
  if (hasRequestedFilters) {
    for (const source of sources.filter((item) => localFilterTypes.has(item.type))) {
      const notice = 'This source does not apply all selected filters upstream; results are filtered locally after retrieval.';
      const stat = statsMap.get(providerKey(source));
      if (stat) stat.warnings.push(notice);
      warnings.push(`${source.name}: ${notice}`);
    }
  }
  for (const source of sources) {
    const notice = providerModeWarning(source, normalizedFilters);
    if (!notice) continue;
    const stat = statsMap.get(providerKey(source));
    if (stat) stat.warnings.push(notice);
    warnings.push(notice);
  }
  const collected = await collectProviderResults(sources, { query, filters: normalizedFilters, profile });
  const rawJobs = [];
  let successfulProviders = 0;

  for (const result of collected) {
    const stat = statsMap.get(providerKey(result.source));
    if (stat) {
      stat.searched = true;
      stat.fetched = result.jobs.length;
      if (result.error) stat.error = result.error;
      if (result.adapter?.warnings?.length) stat.warnings.push(...result.adapter.warnings);
    }
    if (result.error) {
      errors.push({ source: result.source.name, message: result.error });
      warnings.push(`${result.source.name}: ${result.error}`);
      if (result.source._id) {
        await JobSource.updateOne({ _id: result.source._id }, { $set: { lastError: result.error.slice(0, 500) } });
      } else {
        await recordProviderRequest(result.source.type, result.error);
      }
      continue;
    }

    successfulProviders++;
    rawJobs.push(...result.jobs.filter((job) => passesSearchConfig(job, result.source.searchConfig)));
    if (result.source._id) {
      await JobSource.updateOne(
        { _id: result.source._id },
        { $set: { lastSuccessfulSync: new Date() }, $unset: { lastError: 1 } },
      );
    } else {
      await recordProviderRequest(result.source.type);
    }
    if (stat && result.adapter?.warnings?.length) warnings.push(...result.adapter.warnings);
  }

  for (const status of statuses) {
    if (!status.configured) warnings.push(`${status.name} is not configured; add ${status.keyName || 'its server-side credentials'} to enable it.`);
  }
  if (!enabledSources.length) warnings.push('No job providers are enabled. Enable a public feed, configure API credentials, or add a company board.');
  if (selectedProviders.size && !sources.length) warnings.push('Select an enabled provider or clear the provider selection to search all enabled sources.');

  const deduplicated = deduplicateListings(rawJobs);
  let jobsDiscovered = 0;
  let duplicatesSkipped = 0;
  const persistedResults = await mapWithConcurrency(deduplicated, 8, async (listing) => {
    if (!listing.source?.name || !listing.source?.externalId) {
      warnings.push(`${listing.title || 'A listing'} was skipped because the source ID is missing.`);
      return null;
    }
    const saved = await upsertJob(listing);
    if (!saved.id) return null;
    return {
      id: saved.id,
      discovered: saved.status === 'new',
      duplicate: saved.status === 'duplicate',
    };
  });
  jobsDiscovered = persistedResults.filter((result) => result?.discovered).length;
  duplicatesSkipped = persistedResults.filter((result) => result?.duplicate).length;
  const savedIds = persistedResults.map((result) => result?.id).filter(Boolean);
  const persisted = savedIds.length ? await Job.find({ _id: { $in: savedIds } }) : [];

  const filtersBeforeScore = { ...normalizedFilters, minScore: '' };
  const { byCountry, filtered: candidates } = filterJobsByLocation(persisted, filtersBeforeScore, profile);
  const scoredResults = await mapWithConcurrency(candidates, 8, async (job) => {
    const { match } = await matchJob({ user, profile, job, useAi: false });
    if (match.excluded) return null;
    job.matchScore = match.matchScore;
    return { job, match };
  });
  const scored = scoredResults.filter(Boolean);
  scored.sort((a, b) => b.match.matchScore - a.match.matchScore);
  const aiCandidates = scored.filter((entry) => entry.match.matchScore >= 40)
    .slice(0, Math.min(env.AI_MAX_PER_RUN, 2));
  const aiResults = await Promise.all(aiCandidates.map(async (candidate) => {
    const result = await matchJob({ user, profile, job: candidate.job, useAi: true });
    candidate.match = result.match;
    candidate.job.matchScore = result.match.matchScore;
    return result;
  }));
  const aiFailures = aiResults.filter((result) => result.aiError).length;
  if (aiFailures) warnings.push(`${aiFailures} job match(es) used rule-based scores because AI matching was unavailable.`);

  const minScore = Number(normalizedFilters.minScore);
  const finalResults = scored
    .filter(({ match }) => !normalizedFilters.minScore || !Number.isFinite(minScore) || match.matchScore >= minScore)
    .sort((a, b) => normalizedFilters.sort === 'newest'
      ? new Date(b.job.publishedAt || b.job.firstSeenAt) - new Date(a.job.publishedAt || a.job.firstSeenAt)
      : b.match.matchScore - a.match.matchScore);
  const providerStats = [...statsMap.values()];
  const totalFetched = collected.reduce((sum, result) => sum + result.jobs.length, 0);
  if (totalFetched && byCountry.length === 0) {
    warnings.push('Jobs were fetched but removed by the selected country or remote-eligibility filters.');
  } else if (totalFetched && candidates.length === 0) {
    warnings.push(`${byCountry.length} job(s) passed the selected country check, but none matched the remaining title, company, city/state, work-mode, salary, or experience filters.`);
  } else if (totalFetched && finalResults.length === 0) {
    warnings.push(`${candidates.length} job(s) matched the selected search filters, but none met the minimum match score or profile preferences.`);
  }
  else if (!totalFetched && successfulProviders) warnings.push('Enabled providers completed successfully but returned no listings for this search.');
  if (collected.length && !successfulProviders) warnings.push('All enabled providers failed. Review their provider-specific errors below.');

  const completedAt = new Date();
  const status = !successfulProviders ? (sources.length ? 'failed' : 'partial') : errors.length ? 'partial' : 'completed';
  const totalAfterFiltering = finalResults.length;
  const runSummary = {
    userId: user._id,
    completedAt,
    status,
    sourcesChecked: sources.length,
    jobsDiscovered,
    duplicatesSkipped,
    jobsMatched: scored.length,
    totalFetched,
    totalAfterDeduplication: deduplicated.length,
    totalAfterCountryFiltering: byCountry.length,
    totalAfterSearchFilters: candidates.length,
    totalAfterFiltering,
    providerStats,
    warnings,
    errors,
  };
  await SearchRun.updateOne({ _id: run._id }, { $set: runSummary });

  return {
    totalFetched,
    totalAfterDeduplication: deduplicated.length,
    totalAfterFiltering,
    totalAfterCountryFiltering: byCountry.length,
    totalAfterSearchFilters: candidates.length,
    providers: providerStats,
    warnings,
    searchedAt: completedAt,
    lastSuccessfulSearchAt: successfulProviders ? completedAt : null,
    savedCount: jobsDiscovered,
    items: finalResults.map(({ job, match }) => ({
      jobId: String(job._id),
      title: job.title,
      company: job.company?.name || '',
      location: job.location || 'Not specified',
      workplaceType: job.workplaceType || 'unknown',
      matchScore: match.matchScore,
      sourceName: job.source?.name || '',
      sourceUrl: job.applyUrl || job.jobUrl,
    })),
    query,
  };
}
