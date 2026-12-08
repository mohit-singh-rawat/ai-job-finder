// TODO: Define the JobSource model.
import mongoose from 'mongoose';
const s = new mongoose.Schema({
  name: { type: String, required: true },                       // company name
  type: { type: String, enum: ['greenhouse', 'lever', 'ashby', 'custom'], required: true },
  boardId: { type: String, required: true },                    // board token / site / feed URL
  baseUrl: String,
  isEnabled: { type: Boolean, default: true },
  searchConfig: { locations: [String], keywords: [String] },
  lastSuccessfulSync: Date, lastError: String,
}, { timestamps: { createdAt: true, updatedAt: false } });
s.index({ type: 1, boardId: 1 }, { unique: true });
export default mongoose.model('JobSource', s);