// TODO: Implement the daily job search worker.
import { env } from '../config/env.js';
import { Job, JobMatch, JobSource, SearchRun, User, CandidateProfile, Notification } from '../models/index.js';
import { createSource } from '../services/job-sources/source.factory.js';
import { discoverySources, recordProviderRequest } from '../services/job-sources/provider-catalog.js';
import { passesSearchConfig } from '../services/job-sources/search-filter.js';
import { upsertJob } from '../services/matching/deduplication.service.js';
import { matchJob, AI_MIN_PRELIM } from '../services/matching/matching.service.js';
import { sendEmail, dailyEmailHtml } from '../services/notifications/email.service.js';
import { withRetry, sleep } from '../utils/text.js';

let running = false;
export const isRunning = () => running;

export async function runDailySearch({ trigger = 'scheduled' } = {}) {
  if (running) return { skipped: true, reason: 'A search is already running' };
  const recent = await SearchRun.findOne({ status: 'running', startedAt: { $gte: new Date(Date.now() - 30 * 60 * 1000) } });
  if (recent) return { skipped: true, reason: 'Another run is in progress' };

  running = true;
  const runStart = new Date();
  const run = await SearchRun.create({ startedAt: runStart, status: 'running', timezone: env.APP_TIMEZONE, trigger });
  const stats = { sourcesChecked: 0, jobsDiscovered: 0, duplicatesSkipped: 0, jobsMatched: 0 };
  const errors = [];

  try {
    // 1) collect jobs
    const { sources } = await discoverySources();
    for (const src of sources) {
      stats.sourcesChecked++;
      try {
        const adapter = createSource(src);
        const jobs = await withRetry(() => adapter.fetchJobs({ query: 'software developer jobs', filters: {} }), { tries: 3 });
        for (const n of jobs.filter((j) => passesSearchConfig(j, src.searchConfig))) {
          const r = await upsertJob(n);
          if (r.status === 'new') stats.jobsDiscovered++;
          else if (r.status === 'duplicate') stats.duplicatesSkipped++;
        }
        // only mark closed after a successful, non-empty fetch
        if (jobs.length) {
          await Job.updateMany(
            { 'source.name': adapter.provider, 'source.boardId': src.boardId, isActive: true, lastSeenAt: { $lt: runStart } },
            { $set: { isActive: false } }
          );
        }
        if (src._id) {
          await JobSource.updateOne({ _id: src._id }, { $set: { lastSuccessfulSync: new Date() }, $unset: { lastError: 1 } });
        } else {
          await recordProviderRequest(src.type);
        }
      } catch (e) {
        errors.push({ source: src.name, message: e.message });
        if (src._id) {
          await JobSource.updateOne({ _id: src._id }, { $set: { lastError: String(e.message).slice(0, 500) } });
        } else {
          await recordProviderRequest(src.type, e.message);
        }
      }
      await sleep(300);
    }

    // 2) match for each user (only jobs without a match → idempotent)
    for (const user of await User.find({ isActive: true })) {
      const profile = await CandidateProfile.findOne({ userId: user._id });
      if (!profile) continue;
      const done = await JobMatch.distinct('jobId', { userId: user._id });
      const pending = await Job.find({ isActive: true, _id: { $nin: done } }).sort({ publishedAt: -1 }).limit(500);
      let results = [];
      for (const job of pending) {
        const { match } = await matchJob({ user, profile, job, useAi: false });
        results.push({ job, m: match });
        stats.jobsMatched++;
      }
      // spend AI budget on the best candidates only
      results.sort((a, b) => b.m.matchScore - a.m.matchScore);
      let aiFailures = 0, aiError;
      for (const r of results.filter((x) => x.m.matchScore >= AI_MIN_PRELIM).slice(0, env.AI_MAX_PER_RUN)) {
        const out = await matchJob({ user, profile, job: r.job, useAi: true });
        r.m = out.match;
        if (out.aiError) { aiFailures++; aiError = out.aiError; if (aiFailures >= 3) break; }
      }
      results.sort((a, b) => b.m.matchScore - a.m.matchScore);
      const min = profile.preferences?.minimumMatchScore ?? 70;
      const highs = results.filter((r) => !r.m.excluded && r.m.matchScore >= min).slice(0, 10);

      const notes = highs.map(({ job, m }) => ({
        userId: user._id, type: 'high-match', relatedJobId: job._id,
        title: `${m.matchScore}% match: ${job.title}`, message: `${job.company?.name || ''} — ${job.location || 'Location n/a'}`,
      }));
      notes.push({ userId: user._id, type: 'search-summary', title: 'Daily search complete',
        message: `${stats.jobsDiscovered} new jobs, ${highs.length} above your ${min}% threshold.` });
      if (aiFailures) notes.push({ userId: user._id, type: 'provider-failure', title: 'AI provider problem', message: String(aiError).slice(0, 300) });
      if (errors.length) notes.push({ userId: user._id, type: 'source-failure', title: 'Some sources failed', message: errors.map((e) => e.source).join(', ') });
      await Notification.insertMany(notes);
      if (highs.length) await sendEmail({ to: user.email, subject: `${highs.length} new job matches`, html: dailyEmailHtml(highs) }).catch((e) => console.error('email failed', e.message));
    }

    const status = errors.length ? (errors.length >= stats.sourcesChecked && stats.sourcesChecked ? 'failed' : 'partial') : 'completed';
    await SearchRun.updateOne({ _id: run._id }, { $set: { ...stats, errors, status, completedAt: new Date() } });
    return { runId: run._id, status, ...stats };
  } catch (e) {
    await SearchRun.updateOne({ _id: run._id }, { $set: { ...stats, errors: [...errors, { message: e.message }], status: 'failed', completedAt: new Date() } });
    throw e;
  } finally {
    running = false;
  }
}