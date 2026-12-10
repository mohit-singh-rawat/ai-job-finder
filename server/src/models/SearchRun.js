// TODO: Define the SearchRun model.
import mongoose from 'mongoose';
const s = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
  startedAt: Date, completedAt: Date,
  status: { type: String, enum: ['running', 'completed', 'partial', 'failed'], default: 'running' },
  trigger: String,
  sourcesChecked: { type: Number, default: 0 }, jobsDiscovered: { type: Number, default: 0 },
  jobsMatched: { type: Number, default: 0 }, duplicatesSkipped: { type: Number, default: 0 },
  totalFetched: { type: Number, default: 0 },
  totalAfterDeduplication: { type: Number, default: 0 },
  totalAfterCountryFiltering: { type: Number, default: 0 },
  totalAfterSearchFilters: { type: Number, default: 0 },
  totalAfterFiltering: { type: Number, default: 0 },
  providerStats: [mongoose.Schema.Types.Mixed],
  warnings: [String],
  errors: [mongoose.Schema.Types.Mixed],
  timezone: String,
}, { suppressReservedKeysWarning: true });
export default mongoose.model('SearchRun', s);