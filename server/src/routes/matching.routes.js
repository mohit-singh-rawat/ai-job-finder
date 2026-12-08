import { Router } from 'express';
import { z } from 'zod';
import { Job, JobMatch, CandidateProfile } from '../models/index.js';
import { ah, requireAuth, validId, validate, HttpError } from '../middleware/index.js';
import { matchJob } from '../services/matching/matching.service.js';

const r = Router();
r.use(requireAuth);
let recalculating = false;

const needProfile = async (userId) => {
  const p = await CandidateProfile.findOne({ userId });
  if (!p) throw new HttpError(400, 'Create your profile first (upload + analyze a resume)');
  return p;
};

r.post('/analyze/:jobId', validId('jobId'), ah(async (req, res) => {
  const [profile, job] = await Promise.all([needProfile(req.user._id), Job.findById(req.params.jobId)]);
  if (!job) throw new HttpError(404, 'Job not found');
  const { match, aiError } = await matchJob({ user: req.user, profile, job, useAi: true });
  res.json({ match, aiError });
}));

r.post('/recalculate', validate(z.object({ useAi: z.boolean().optional() })), ah(async (req, res) => {
  if (recalculating) throw new HttpError(409, 'Recalculation already running');
  const profile = await needProfile(req.user._id);
  recalculating = true;
  (async () => {
    try {
      for (const job of await Job.find({ isActive: true }).limit(2000))
        await matchJob({ user: req.user, profile, job, useAi: false });
    } catch (e) { console.error('recalc failed', e.message); } finally { recalculating = false; }
  })();
  res.status(202).json({ message: 'Recalculation started (rule-based; existing AI explanations are kept)' });
}));

r.get('/:jobId', validId('jobId'), ah(async (req, res) => {
  const match = await JobMatch.findOne({ userId: req.user._id, jobId: req.params.jobId });
  if (!match) throw new HttpError(404, 'No match found');
  res.json({ match });
}));

export default r;