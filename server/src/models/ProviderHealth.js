import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  provider: { type: String, required: true, unique: true },
  isEnabled: { type: Boolean, default: true },
  lastRequestedAt: Date,
  lastSuccessfulAt: Date,
  lastError: String,
  totalRequests: { type: Number, default: 0 },
  dailyRequests: { type: Number, default: 0 },
  dailyWindowStart: Date,
}, { timestamps: true });

export default mongoose.model('ProviderHealth', schema);
