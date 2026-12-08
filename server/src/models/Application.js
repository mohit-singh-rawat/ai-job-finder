// TODO: Define the Application model.
import mongoose from 'mongoose';
const { Schema } = mongoose;
export const STATUSES = ['interested', 'saved', 'applied', 'interview', 'rejected', 'selected', 'withdrawn'];
const s = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  jobId: { type: Schema.Types.ObjectId, ref: 'Job', required: true },
  status: { type: String, enum: STATUSES, default: 'interested' },
  appliedAt: Date, notes: String, interviewDate: Date, lastUpdatedAt: Date,
});
s.index({ userId: 1, jobId: 1 }, { unique: true });
export default mongoose.model('Application', s);