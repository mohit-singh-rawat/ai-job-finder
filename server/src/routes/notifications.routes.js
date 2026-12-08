import { Router } from 'express';
import { Notification } from '../models/index.js';
import { ah, requireAuth, validId } from '../middleware/index.js';

const r = Router();
r.use(requireAuth);
r.get('/', ah(async (req, res) => {
  const [items, unread] = await Promise.all([
    Notification.find({ userId: req.user._id }).sort({ createdAt: -1 }).limit(100),
    Notification.countDocuments({ userId: req.user._id, isRead: false }),
  ]);
  res.json({ items, unread });
}));
r.patch('/:id/read', validId(), ah(async (req, res) => {
  await Notification.updateOne({ _id: req.params.id, userId: req.user._id }, { $set: { isRead: true } });
  res.json({ message: 'ok' });
}));
r.post('/read-all', ah(async (req, res) => {
  await Notification.updateMany({ userId: req.user._id, isRead: false }, { $set: { isRead: true } });
  res.json({ message: 'ok' });
}));
export default r;