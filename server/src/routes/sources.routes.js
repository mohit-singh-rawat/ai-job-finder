import { Router } from 'express';
import { z } from 'zod';
import { JobSource } from '../models/index.js';
import { ah, requireAuth, validId, validate, HttpError } from '../middleware/index.js';
import { createSource } from '../services/job-sources/source.factory.js';
import { safeProviderError } from '../services/job-sources/provider-request.js';

const r = Router();
r.use(requireAuth);
const arr = z.array(z.string().trim().max(100)).max(30);
const body = z.object({
  name: z.string().min(1).max(100),
  type: z.enum(['greenhouse', 'lever', 'ashby', 'custom']),
  boardId: z.string().min(1).max(500),
  isEnabled: z.boolean().optional(),
  searchConfig: z.object({ keywords: arr.default([]), locations: arr.default([]) }).optional(),
});

r.get('/', ah(async (req, res) => res.json({ items: await JobSource.find().sort({ name: 1 }) })));
r.post('/', validate(body), ah(async (req, res) => {
  try { res.status(201).json({ source: await JobSource.create(req.body) }); }
  catch (e) { if (e.code === 11000) throw new HttpError(409, 'That board is already added'); throw e; }
}));
r.put('/:id', validId(), validate(body.partial()), ah(async (req, res) => {
  const s = await JobSource.findByIdAndUpdate(req.params.id, { $set: req.body }, { new: true });
  if (!s) throw new HttpError(404, 'Not found');
  res.json({ source: s });
}));
r.delete('/:id', validId(), ah(async (req, res) => { await JobSource.findByIdAndDelete(req.params.id); res.json({ message: 'Removed' }); }));
r.post('/:id/test', validId(), ah(async (req, res) => {
  const s = await JobSource.findById(req.params.id);
  if (!s) throw new HttpError(404, 'Not found');
  try {
    const jobs = await createSource(s).fetchJobs();
    await JobSource.updateOne({ _id: s._id }, { $set: { lastSuccessfulSync: new Date() }, $unset: { lastError: 1 } });
    res.json({ ok: true, count: jobs.length, sample: jobs.slice(0, 3).map((j) => j.title) });
  } catch (e) {
    const message = e.response || e.code ? safeProviderError(s.name, e).message : e.message;
    await JobSource.updateOne({ _id: s._id }, { $set: { lastError: String(message).slice(0, 500) } });
    res.json({ ok: false, error: message });
  }
}));

export default r;