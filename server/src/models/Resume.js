// TODO: Define the Resume model.
import mongoose from 'mongoose';
const s = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  fileName: String, storageKey: { type: String, select: false }, mimeType: String, fileSize: Number,
  extractedText: { type: String, select: false },
  analysisStatus: { type: String, enum: ['pending', 'analyzing', 'analyzed', 'failed'], default: 'pending' },
  aiProvider: String,
}, { timestamps: { createdAt: 'uploadedAt', updatedAt: false } });
export default mongoose.model('Resume', s);