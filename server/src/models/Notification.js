// TODO: Define the Notification model.
import mongoose from 'mongoose';
const s = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  title: String, message: String,
  type: { type: String, enum: ['high-match', 'search-summary', 'provider-failure', 'source-failure'] },
  relatedJobId: { type: mongoose.Schema.Types.ObjectId, ref: 'Job' },
  isRead: { type: Boolean, default: false },
}, { timestamps: { createdAt: true, updatedAt: false } });
export default mongoose.model('Notification', s);