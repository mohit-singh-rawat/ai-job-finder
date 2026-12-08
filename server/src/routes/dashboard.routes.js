import { Router } from 'express';
import { Job, JobMatch, Application, SearchRun, AIUsage } from '../models/index.js';
import { ah, requireAuth } from '../middleware/index.js';
import { listMatches } from '../services/matching/query.service.js';
import { providerStatus } from '../services/ai/ai.service.js';

const r = Router();
r.use(requireAuth);

r.get('/', ah(async (req, res) => {
  const userId = req.user._id;
  const dayAgo = new Date(Date.now() - 24 * 3600 * 1000);
  const monthAgo = new Date(Date.now() - 30 * 24 * 3600 * 1000);
  const mine = { userId, ignored: { $ne: true }, excluded: { $ne: true } };

  const [total, newToday, high, saved, applied, avg, perDay, dist, bySource, byLocation, byStatus, recent, lastRun, lastAi] = await Promise.all([
    JobMatch.countDocuments(mine),
    Job.countDocuments({ firstSeenAt: { $gte: dayAgo }, isActive: true }),
    JobMatch.countDocuments({ ...mine, matchScore: { $gte: 80 } }),
    Application.countDocuments({ userId, status: 'saved' }),
    Application.countDocuments({ userId, status: { $in: ['applied', 'interview', 'selected', 'rejected'] } }),
    JobMatch.aggregate([{ $match: mine }, { $group: { _id: null, v: { $avg: '$matchScore' } } }]),
    Job.aggregate([{ $match: { firstSeenAt: { $gte: monthAgo } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$firstSeenAt', timezone: 'Asia/Kolkata' } }, count: { $sum: 1 } } }, { $sort: { _id: 1 } }]),
    JobMatch.aggregate([{ $match: mine }, { $bucket: { groupBy: '$matchScore', boundaries: [0, 50, 65, 80, 90, 101], default: 'other', output: { count: { $sum: 1 } } } }]),
    Job.aggregate([{ $match: { isActive: true } }, { $group: { _id: '$source.name', count: { $sum: 1 } } }, { $sort: { count: -1 } }]),
    Job.aggregate([{ $match: { isActive: true, location: { $nin: [null, ''] } } }, { $group: { _id: '$location', count: { $sum: 1 } } }, { $sort: { count: -1 } }, { $limit: 8 }]),
    Application.aggregate([{ $match: { userId } }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
    listMatches(userId, { sort: 'newest', limit: 8 }),
    SearchRun.findOne().sort({ startedAt: -1 }),
    AIUsage.findOne().sort({ createdAt: -1 }),
  ]);
  const labels = { 0: '<50', 50: '50-64', 65: '65-79', 80: '80-89', 90: '90+' };
  res.json({
    stats: { total, newToday, high, saved, applied, avgScore: Math.round(avg[0]?.v || 0) },
    charts: {
      perDay: perDay.map((d) => ({ day: d._id, count: d.count })),
      scoreDist: dist.filter((d) => d._id !== 'other').map((d) => ({ label: labels[d._id], count: d.count })),
      bySource: bySource.map((d) => ({ name: d._id || 'unknown', count: d.count })),
      byLocation: byLocation.map((d) => ({ name: d._id, count: d.count })),
      byStatus: byStatus.map((d) => ({ name: d._id, count: d.count })),
    },
    recent: recent.items,
    lastRun, ai: { configured: providerStatus(), lastStatus: lastAi?.status, lastAt: lastAi?.createdAt },
  });
}));
export default r;