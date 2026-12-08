// TODO: Define the Job model.
import mongoose from 'mongoose';
const s = new mongoose.Schema({
  title: { type: String, required: true, index: true },
  company: { name: { type: String, index: true }, website: String, logo: String },
  source: { name: String, type: { type: String }, externalId: String, boardId: String },
  description: String, descriptionText: String,
  skills: { required: [String], preferred: [String] },
  location: String,
  workplaceType: { type: String, default: 'unknown' },
  locationNormalized: {
    country: String, countryCode: String, state: String, stateCode: String, city: String,
    remoteEligibilityCountries: [String], worldwideRemote: { type: Boolean, default: false },
  },
  employmentType: String,
  salary: { minimum: Number, maximum: Number, currency: String, interval: String },
  experience: { minimum: Number, maximum: Number },
  publishedAt: { type: Date, index: true },
  expiresAt: Date, jobUrl: String, applyUrl: String,
  contentHash: String, dedupeKey: { type: String, index: true },
  firstSeenAt: Date, lastSeenAt: Date,
  isActive: { type: Boolean, default: true, index: true },
}, { timestamps: true });
s.index({ 'source.name': 1, 'source.boardId': 1, 'source.externalId': 1 }, { unique: true });
export default mongoose.model('Job', s);