// TODO: Define the User model.
import mongoose from 'mongoose';
const s = new mongoose.Schema({
  name: String,
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password: { type: String, required: true, select: false },
  isActive: { type: Boolean, default: true },
  resetTokenHash: { type: String, select: false },
  resetTokenExpires: { type: Date, select: false },
  settings: {
    aiProvider: { type: String, enum: ['claude', 'gemini'] },
    fallbackProvider: { type: String, enum: ['claude', 'gemini', 'none'] },
    comparison: { type: Boolean, default: false },
    claudeModel: String,
    geminiModel: String,
    geminiMatchModel: String,
    search: { enabled: { type: Boolean, default: true } },
  },
}, { timestamps: true });
export default mongoose.model('User', s);