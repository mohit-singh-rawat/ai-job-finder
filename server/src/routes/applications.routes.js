import { Router } from 'express';
import { z } from 'zod';
import { Application, STATUSES } from '../models/index.js';
import { ah, requireAuth, validId, validate, HttpError } from '../middleware/index.js';
import { str } from '../utils/text.js';

const r = Router();
r.use(requireAuth);
const status = z.enum(STATUSES);
const fields = {
  status: status.optional(), appliedAt: z.coerce.date().nullable().optional(),
  notes: z.string().max(5000).optional(), interviewDate: z.coerce.date().nullable().optional(),
};

r.get('/', ah(async (req, res) => {
  const q = { userId: req.user._id };
  if (STATUSES.includes(str(req.query.status))) q.status = req.query.status;
  const items = await Application.find(q).sort({ lastUpdatedAt: -1 })
    .populate('jobId', 'title company location locationNormalized workplaceType applyUrl publishedAt firstSeenAt').lean();
  res.json({ items: items.map(({ jobId, ...a }) => ({ ...a, job: jobId })) });
}));

r.post('/', validate(z.object({ jobId: z.string().length(24), ...fields })), ah(async (req, res) => {
  const { jobId, ...rest } = req.body;
  if (rest.status === 'applied' && !rest.appliedAt) rest.appliedAt = new Date();
  const a = await Application.findOneAndUpdate({ userId: req.user._id, jobId },
    { $set: { ...rest, lastUpdatedAt: new Date() } }, { upsert: true, new: true, setDefaultsOnInsert: true });
  res.status(201).json({ application: a });
}));

r.put('/:id', validId(), validate(z.object(fields)), ah(async (req, res) => {
  const set = { ...req.body, lastUpdatedAt: new Date() };
  if (set.status === 'applied' && set.appliedAt === undefined) set.appliedAt = new Date();
  const a = await Application.findOneAndUpdate({ _id: req.params.id, userId: req.user._id }, { $set: set }, { new: true });
  if (!a) throw new HttpError(404, 'Not found');
  res.json({ application: a });
}));

r.delete('/:id', validId(), ah(async (req, res) => {
  await Application.deleteOne({ _id: req.params.id, userId: req.user._id });
  res.json({ message: 'Deleted' });
}));

export default r;