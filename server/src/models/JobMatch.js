// TODO: Define the JobMatch model.
import mongoose from 'mongoose';
const { Schema } = mongoose;
const s = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  jobId: { type: Schema.Types.ObjectId, ref: 'Job', required: true },
  matchScore: Number, label: String,
  scores: { skills: Number, experience: Number, jobTitle: Number, location: Number, salary: Number, projectRelevance: Number },
  matchedSkills: [String], missingSkills: [String],
  explanation: String, concerns: [String],
  excluded: { type: Boolean, default: false },
  ignored: { type: Boolean, default: false },
  aiUsed: { type: Boolean, default: false },
  aiProvider: String, model: String,
  comparison: Schema.Types.Mixed,
  analyzedAt: Date,
}, { timestamps: true });
s.index({ userId: 1, jobId: 1 }, { unique: true });
s.index({ userId: 1, matchScore: -1 });
export default mongoose.model('JobMatch', s);