// TODO: Implement job deduplication.
import { Job } from '../../models/index.js';

export async function upsertJob(n) {
  const key = { 'source.name': n.source.name, 'source.boardId': n.source.boardId, 'source.externalId': n.source.externalId };
  const existing = await Job.findOne(key).select('contentHash');
  if (existing) {
    const changed = existing.contentHash !== n.contentHash;
    await Job.updateOne({ _id: existing._id }, { $set: { ...(changed ? n : {}), lastSeenAt: new Date(), isActive: true } });
    return { status: changed ? 'updated' : 'unchanged', id: existing._id };
  }
  const dup = await Job.findOne({ dedupeKey: n.dedupeKey, isActive: true }).select('_id');
  if (dup) return { status: 'duplicate', id: dup._id };
  const job = await Job.create({ ...n, firstSeenAt: new Date(), lastSeenAt: new Date(), isActive: true });
  return { status: 'new', id: job._id };
}