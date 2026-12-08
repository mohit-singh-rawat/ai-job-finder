// TODO: Implement job matching.
import { JobMatch } from '../../models/index.js';
import { scoreDeterministic, weighted, labelFor, exclusionReason } from './scoring.service.js';
import * as ai from '../ai/ai.service.js';

export const AI_MIN_PRELIM = 40;

function ruleExplanation(det, score, excluded) {
  if (excluded) return `Excluded by your preferences: ${excluded}.`;
  const parts = [];
  if (det.requiredCount) parts.push(`${det.matchedSkills.length} of ${det.requiredCount} detected skills found in your profile`);
  else parts.push('No specific skills could be detected in this posting');
  if (det.missingSkills.length) parts.push(`not found in your profile: ${det.missingSkills.slice(0, 6).join(', ')}`);
  return `Rule-based score ${score}/100 — ${parts.join('; ')}. Your resume may be incomplete, so check the full description.`;
}

export async function matchJob({ user, profile, job, useAi = false }) {
  const det = scoreDeterministic(profile, job);
  const excluded = exclusionReason(profile, job);
  const existing = await JobMatch.findOne({ userId: user._id, jobId: job._id }).lean();
  const scores = { ...det.scores };
  let matchScore = excluded ? 0 : weighted(scores);
  let explanation, concerns = [], meta = {}, aiError;

  if (!excluded && useAi && matchScore >= AI_MIN_PRELIM) {
    try {
      const r = await ai.analyzeJob({ profile, job, det, prelim: matchScore, settings: user.settings });
      scores.projectRelevance = r.data.projectRelevance;
      matchScore = weighted(scores);
      explanation = r.data.explanation; concerns = r.data.concerns;
      meta = { aiUsed: true, aiProvider: r.provider, model: r.model, comparison: r.comparison };
    } catch (e) { aiError = e.message; }
  }
  // keep earlier AI result when re-scoring without AI
  if (!meta.aiUsed && existing?.aiUsed) {
    scores.projectRelevance = existing.scores?.projectRelevance ?? null;
    if (!excluded) matchScore = weighted(scores);
    explanation = existing.explanation; concerns = existing.concerns || [];
  }
  explanation ||= ruleExplanation(det, matchScore, excluded);

  const match = await JobMatch.findOneAndUpdate(
    { userId: user._id, jobId: job._id },
    { $set: { matchScore, label: labelFor(matchScore), scores, matchedSkills: det.matchedSkills, missingSkills: det.missingSkills,
              explanation, concerns, excluded: !!excluded, ...meta, analyzedAt: new Date() } },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
  return { match, aiError };
}