import { Router } from 'express';
import { Job, JobMatch, Application } from '../models/index.js';
import { ah, requireAuth, validId, HttpError } from '../middleware/index.js';
import { listMatches } from '../services/matching/query.service.js';
import { escapeRegex } from '../utils/text.js';

const r = Router();
r.use(requireAuth);

r.get('/', ah(async (req, res) => res.json(await listMatches(req.user._id, req.query))));
r.get('/today', ah(async (req, res) =>
  res.json(await listMatches(req.user._id, { sort: 'newest', ...req.query }, { since: new Date(Date.now() - 24 * 3600 * 1000) }))));
r.get('/top-matches', ah(async (req, res) =>
  res.json(await listMatches(req.user._id, { ...req.query, minScore: 80, limit: req.query.limit || 20 }))));

r.get('/:id', validId(), ah(async (req, res) => {
  const job = await Job.findById(req.params.id);
  if (!job) throw new HttpError(404, 'Job not found');
  const [match, application] = await Promise.all([
    JobMatch.findOne({ userId: req.user._id, jobId: job._id }),
    Application.findOne({ userId: req.user._id, jobId: job._id }),
  ]);
  const first = job.title.split(/\s+/).slice(0, 2).join(' ');
  const similar = await listMatches(req.user._id, { limit: 5, q: first });
  res.json({ job, match, application, similar: similar.items.filter((m) => String(m.jobId) !== String(job._id)) });
}));

r.post('/:id/save', validId(), ah(async (req, res) => {
  if (!(await Job.exists({ _id: req.params.id }))) throw new HttpError(404, 'Job not found');
  await Application.updateOne({ userId: req.user._id, jobId: req.params.id },
    { $setOnInsert: { status: 'saved', lastUpdatedAt: new Date() } }, { upsert: true });
  res.json({ message: 'Saved' });
}));
r.delete('/:id/save', validId(), ah(async (req, res) => {
  await Application.deleteOne({ userId: req.user._id, jobId: req.params.id, status: 'saved' });
  res.json({ message: 'Removed' });
}));
r.post('/:id/ignore', validId(), ah(async (req, res) => {
  await JobMatch.updateOne({ userId: req.user._id, jobId: req.params.id }, { $set: { ignored: true } });
  res.json({ message: 'Ignored' });
}));

export default r;