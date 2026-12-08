import { Job, JobSource } from '../../models/index.js';
import { matchJob } from '../matching/matching.service.js';
import { normalizeGroundedJob } from '../matching/grounded-job-normalizer.js';
import { buildProfileSearchQuery } from '../matching/profile-search-query.js';
import { upsertJob } from '../matching/deduplication.service.js';
import { createFreePublicSources, createSource } from '../job-sources/source.factory.js';
import { passesSearchConfig } from '../job-sources/search-filter.js';
import { withRetry } from '../../utils/text.js';
import { env } from '../../config/env.js';
import { searchJobs, SearchQuotaError } from './gemini-search.service.js';
import { groundedSearchFailureMessage } from './gemini-search-errors.js';
import { runJobDiscovery } from './job-discovery.service.js';

export class ProfileSearchError extends Error {}
export class FreeJobSourcesUnavailableError extends Error {}

async function applyAiMatches(candidates, { user, profile }) {
  let aiFailed = false;
  const topMatches = [...candidates]
    .sort((a, b) => b.item.matchScore - a.item.matchScore)
    .slice(0, env.AI_MAX_PER_RUN);

  for (const candidate of topMatches) {
    const { match, aiError } = await matchJob({ user, profile, job: candidate.job, useAi: true });
    candidate.item.matchScore = match.matchScore;
    candidate.item.matchLabel = match.label;
    if (aiError) aiFailed = true;
  }

  return {
    items: candidates.map(({ item }) => item),
    warning: aiFailed ? 'Some listings use rule-based scores because Gemini matching was unavailable.' : '',
  };
}

async function saveAndScoreGroundedJobs(results, { user, profile }) {
  const candidates = [];
  for (const result of results.items) {
    const normalized = normalizeGroundedJob(result);
    if (!normalized) continue;

    const stored = await upsertJob(normalized);
    if (!stored.id) throw new Error('Unable to save a grounded job listing');
    const job = await Job.findById(stored.id);
    if (!job) throw new Error('Saved job listing could not be loaded');

    const { match } = await matchJob({ user, profile, job, useAi: false });
    candidates.push({
      job,
      item: {
        ...result,
        jobId: String(job._id),
        matchScore: match.matchScore,
        matchLabel: match.label,
        sourceName: job.source.name,
      },
    });
  }
  const scored = await applyAiMatches(candidates, { user, profile });
  return {
    ...results,
    items: scored.items,
    savedCount: scored.items.length,
    warning: scored.warning || results.warning,
  };
}

async function searchFreeJobSources({ user, profile, query, groundingError, sources }) {
  const configuredSources = sources || await JobSource.find({ isEnabled: true }).sort({ name: 1 });
  const enabledSources = [...configuredSources, ...createFreePublicSources()];
  const groundingMessage = groundingError
    ? groundingError instanceof SearchQuotaError
      ? groundingError.message
      : groundedSearchFailureMessage(groundingError, env.GEMINI_SEARCH_MODEL)
    : '';
  if (!enabledSources.length) {
    throw new FreeJobSourcesUnavailableError(
      `${groundingMessage ? `${groundingMessage} ` : ''}No free job-board feeds are enabled. Add Greenhouse, Lever, Ashby, or a custom feed in Settings > Search.`,
    );
  }

  const fetched = await Promise.all(enabledSources.map(async (source) => {
    try {
      const jobs = await withRetry(() => createSource(source).fetchJobs(), { tries: 2, base: 400 });
      return { source, jobs };
    } catch (error) {
      return { source, error };
    }
  }));
  const candidates = [];
  const seen = new Set();
  const failedSources = [];
  let successfulSources = 0;

  for (const result of fetched) {
    if (result.error) {
      failedSources.push(result.source.name);
      if (result.source._id) {
        await JobSource.updateOne({ _id: result.source._id }, {
          $set: { lastError: String(result.error.message).slice(0, 500) },
        });
      }
      continue;
    }

    successfulSources++;
    if (result.source._id) {
      await JobSource.updateOne({ _id: result.source._id }, {
        $set: { lastSuccessfulSync: new Date() },
        $unset: { lastError: 1 },
      });
    }

    const jobs = result.jobs.filter((job) => passesSearchConfig(job, result.source.searchConfig)).slice(0, 50);
    for (const normalized of jobs) {
      const stored = await upsertJob(normalized);
      if (!stored.id) throw new Error('Unable to save a job from a configured feed');
      const job = await Job.findById(stored.id);
      if (!job) throw new Error('Saved feed job could not be loaded');
      const jobId = String(job._id);
      if (seen.has(jobId)) continue;
      seen.add(jobId);

      const { match } = await matchJob({ user, profile, job, useAi: false });
      const publishedAt = job.publishedAt && !Number.isNaN(new Date(job.publishedAt).getTime())
        ? new Date(job.publishedAt).toISOString().slice(0, 10)
        : '';
      candidates.push({
        job,
        item: {
          title: job.title,
          company: job.company?.name || result.source.name,
          location: job.location || 'Not specified',
          workplaceType: job.workplaceType || 'Unknown',
          summary: (job.descriptionText || '').slice(0, 1000),
          postedAt: publishedAt,
          sourceUrl: job.applyUrl || job.jobUrl,
          sourceTitle: result.source.displayName || job.source.name,
          jobId,
          matchScore: match.matchScore,
          matchLabel: match.label,
          sourceName: job.source.name,
        },
      });
      if (candidates.length >= 100) break;
    }
    if (candidates.length >= 100) break;
  }

  if (!successfulSources) {
    throw new FreeJobSourcesUnavailableError(
      `${groundingMessage ? `${groundingMessage} ` : ''}No public job APIs or configured feeds could be reached (${failedSources.join(', ')}). Check your connection and retry.`,
    );
  }

  const scored = await applyAiMatches(candidates, { user, profile });
  const warning = [
    groundingMessage
      ? `${groundingMessage} Showing results from free public job APIs and configured company feeds instead.`
      : 'Searched free public job APIs and enabled company feeds; listings were scored against your profile.',
    failedSources.length ? `Unavailable feeds: ${failedSources.join(', ')}.` : '',
    scored.warning,
  ].filter(Boolean).join(' ');
  const sortedItems = scored.items.sort((a, b) => b.matchScore - a.matchScore);
  return {
    items: sortedItems,
    citations: [],
    model: 'configured public job-board feeds',
    dailyLimit: null,
    remaining: null,
    query,
    savedCount: sortedItems.length,
    fallback: !!groundingError,
    warning,
  };
}

export async function searchConfiguredFeedJobs({ user, profile }) {
  const result = await runJobDiscovery({ user, profile, filters: {} });
  return { ...result, source: 'enabled_job_providers', savedCount: result.savedCount };
}

export async function searchAndScoreProfileJobs({ user, profile, hint = '' }) {
  const query = buildProfileSearchQuery(profile, hint);
  if (!query) {
    throw new ProfileSearchError('Your profile needs a target role or skills before job search can run.');
  }

  let results;
  try {
    results = await searchJobs(query);
  } catch (error) {
    if (!(error instanceof SearchQuotaError)) console.error('Grounded search unavailable; trying configured public feeds', error);
    return searchFreeJobSources({ user, profile, query, groundingError: error });
  }

  return { ...await saveAndScoreGroundedJobs(results, { user, profile }), query };
}
