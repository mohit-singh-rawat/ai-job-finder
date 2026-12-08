// TODO: Define the CandidateProfile model.
import mongoose from 'mongoose';
const { Schema } = mongoose;
const s = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  personalInfo: { fullName: String, email: String, phone: String, location: String, portfolioUrl: String, githubUrl: String, linkedinUrl: String },
  currentDesignation: String,
  totalExperience: { type: Number, default: 0 },
  professionalSummary: String,
  experience: [{ company: String, designation: String, years: Number, description: String }],
  skills: { frontend: [String], backend: [String], database: [String], tools: [String], softSkills: [String] },
  projects: [{ name: String, description: String, technologies: [String], projectUrl: String }],
  education: [Schema.Types.Mixed],
  certifications: [Schema.Types.Mixed],
  currentSalary: Number,
  preferences: {
    jobTitles: [String], locations: [String], excludedLocations: [String],
    remotePreference: { type: String, default: 'any' },
    locationScope: { type: String, enum: ['any', 'india', 'outside_india'], default: 'any' },
    employmentTypes: [String],
    expectedSalary: Number, salaryCurrency: { type: String, default: 'INR' },
    minimumMatchScore: { type: Number, default: 70 },
  },
}, { timestamps: true });
export default mongoose.model('CandidateProfile', s);