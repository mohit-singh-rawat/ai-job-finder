// TODO: Define the AIUsage model.
import mongoose from 'mongoose';
const s = new mongoose.Schema({
  provider: String, model: String, operation: String,
  inputTokens: Number, outputTokens: Number,
  status: String, errorCode: String,
}, { timestamps: { createdAt: true, updatedAt: false } });
export default mongoose.model('AIUsage', s);