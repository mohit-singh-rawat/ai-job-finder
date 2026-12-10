import { Router } from 'express';
import fs from 'node:fs/promises';
import multer from 'multer';
import { z } from 'zod';
import { env } from '../config/env.js';
import { CandidateProfile, Resume } from '../models/index.js';
import { ah, validate, requireAuth, validId, HttpError } from '../middleware/index.js';
import {
  detectType,
  extractText,
  removeFile,
  resolveResumePdfPath,
  storeResumePdf,
} from '../services/resume/resume.service.js';
import * as ai from '../services/ai/ai.service.js';
import { searchConfiguredFeedJobs } from '../services/ai/profile-job-search.service.js';

const r = Router();
r.use(requireAuth);
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: env.UPLOAD_MAX_SIZE_MB * 1024 * 1024, files: 1 } });
const runningResumeSearches = new Set();

function startResumeSearch(user, profile) {
  const userId = String(user._id);
  if (runningResumeSearches.has(userId)) return false;

  runningResumeSearches.add(userId);
  setImmediate(() => {
    searchConfiguredFeedJobs({ user, profile })
      .then((results) => {
        console.log(`Background resume job search completed: ${results.savedCount} listings saved`);
      })
      .catch((error) => {
        console.error('Background resume job search failed', error);
      })
      .finally(() => runningResumeSearches.delete(userId));
  });
  return true;
}

const arr = z.array(z.string().trim().max(100)).max(100);
const url = z.string().max(500).refine((v) => !v || /^https?:\/\//i.test(v), 'Must start with http(s)://');
export const profileSchema = z.object({
  personalInfo: z.object({ fullName: z.string().max(200), email: z.string().max(200), location: z.string().max(200),
    phone: z.string().max(40), portfolioUrl: url, githubUrl: url, linkedinUrl: url }).partial(),
  currentDesignation: z.string().max(200),
  totalExperience: z.number().min(0).max(60),
  professionalSummary: z.string().max(3000),
  skills: z.object({ frontend: arr, backend: arr, database: arr, tools: arr, softSkills: arr }).partial(),
  projects: z.array(z.object({ name: z.string().max(200), description: z.string().max(2000).optional(), technologies: arr.optional(), projectUrl: url.optional() })).max(50),
  education: z.array(z.record(z.any())).max(20),
  certifications: z.array(z.record(z.any())).max(30),
  currentSalary: z.number().min(0).nullable(),
  preferences: z.object({ jobTitles: arr, locations: arr, excludedLocations: arr,
    remotePreference: z.enum(['remote', 'hybrid', 'onsite', 'any']), employmentTypes: arr,
    locationScope: z.enum(['any', 'india', 'outside_india']),
    expectedSalary: z.number().min(0).nullable(), salaryCurrency: z.string().max(5),
    minimumMatchScore: z.number().min(0).max(100) }).partial(),
}).partial();

function flatten(obj) {            // one-level dotted $set so partial nested updates don't wipe siblings
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    if (['personalInfo', 'skills', 'preferences'].includes(k)) for (const [k2, v2] of Object.entries(v)) out[`${k}.${k2}`] = v2;
    else out[k] = v;
  }
  return out;
}

async function saveAnalysisToProfile(user, data) {
  const profile = (await CandidateProfile.findOne({ userId: user._id })) || new CandidateProfile({ userId: user._id });
  profile.personalInfo.fullName ||= data.fullName;
  profile.personalInfo.email ||= data.email || user.email;
  profile.personalInfo.phone ||= data.phone;
  profile.professionalSummary = data.professionalSummary;
  profile.totalExperience = data.totalExperience;
  Object.assign(profile.skills, data.skills);
  profile.projects = data.projects;
  profile.education = data.education;
  if (!profile.preferences.jobTitles?.length) profile.preferences.jobTitles = data.preferredRoles;
  await profile.save();
  return profile;
}

r.post('/upload', upload.single('resume'), validate(z.object({ provider: z.enum(['claude', 'gemini']).optional() })), ah(async (req, res) => {
  if (!req.file) throw new HttpError(400, 'No file uploaded (field name: resume)');
  const t = detectType(req.file.buffer);
  if (!t) throw new HttpError(415, 'Only real PDF or DOCX files are accepted');
  const text = await extractText(req.file.buffer, t.ext);
  const settings = {
    ...req.user.settings?.toObject?.(),
    ...(req.body.provider ? { aiProvider: req.body.provider } : {}),
    ...(req.body.provider === 'gemini' ? { fallbackProvider: 'none' } : {}),
  };
  let analysis;
  try {
    analysis = await ai.analyzeResume(text, settings);
  } catch (error) {
    throw new HttpError(502, error.message);
  }

  const p = await saveAnalysisToProfile(req.user, analysis.data);

  const storageKey = t.ext === 'pdf' ? await storeResumePdf(req.file.buffer) : undefined;
  let doc;
  try {
    doc = await Resume.create({
      userId: req.user._id,
      fileName: req.file.originalname.slice(0, 200),
      storageKey,
      mimeType: t.mime,
      fileSize: req.file.size,
      analysisStatus: 'analyzed',
      aiProvider: analysis.provider,
    });
  } catch (error) {
    if (storageKey) await removeFile(storageKey);
    throw error;
  }
  const old = await Resume.find({ userId: req.user._id, _id: { $ne: doc._id } }).select('+storageKey');
  for (const previous of old) {
    await removeFile(previous.storageKey);
    await previous.deleteOne();
  }
  const searchStarted = startResumeSearch(req.user, p);
  const jobSearch = {
    status: 'running',
    message: searchStarted
      ? 'Resume analyzed and saved. Free job discovery is running in the background; results will appear in Jobs shortly.'
      : 'Resume analyzed and saved. A free job discovery run is already in progress; check Jobs shortly.',
  };
  const resumeResponse = doc.toObject();
  delete resumeResponse.storageKey;
  delete resumeResponse.extractedText;
  res.status(201).json({ resume: resumeResponse, profile: p, provider: analysis.provider, jobSearch });
}));

r.get('/', ah(async (req, res) => {
  const [profile, resume] = await Promise.all([
    CandidateProfile.findOne({ userId: req.user._id }),
    Resume.findOne({ userId: req.user._id }).select('fileName mimeType fileSize analysisStatus aiProvider uploadedAt').sort({ uploadedAt: -1 }),
  ]);
  res.json({ profile, resume });
}));
r.get('/resume', ah(async (req, res) => res.json({
  resume: await Resume.findOne({ userId: req.user._id }).select('fileName mimeType fileSize analysisStatus aiProvider uploadedAt').sort({ uploadedAt: -1 }),
})));

r.get('/resume/file', ah(async (req, res) => {
  const resume = await Resume.findOne({ userId: req.user._id }).select('+storageKey').sort({ uploadedAt: -1 });
  if (!resume || resume.mimeType !== 'application/pdf' || !resume.storageKey) {
    throw new HttpError(404, 'No stored PDF resume is available. Upload the PDF again to preview it.');
  }

  let contents;
  try {
    contents = await fs.readFile(resolveResumePdfPath(resume.storageKey));
  } catch (error) {
    if (error.code === 'ENOENT') {
      throw new HttpError(404, 'The saved PDF file is missing. Upload the PDF again to preview it.');
    }
    throw error;
  }

  res.set({
    'Content-Type': 'application/pdf',
    'Content-Length': contents.length,
    'Content-Disposition': 'inline; filename="resume.pdf"',
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
  }).send(contents);
}));

r.post('/analyze', validate(z.object({ provider: z.enum(['claude', 'gemini']).optional() })), ah(async (req, res) => {
  const resume = await Resume.findOne({ userId: req.user._id }).select('+extractedText').sort({ uploadedAt: -1 });
  if (!resume) throw new HttpError(400, 'Upload a resume first');
  if (!resume.extractedText) throw new HttpError(400, 'Resume text is not retained. Upload the file again to analyze it.');
  resume.analysisStatus = 'analyzing'; await resume.save();
  try {
    const settings = { ...req.user.settings?.toObject?.(), ...(req.body.provider ? { aiProvider: req.body.provider } : {}) };
    const { data: d, provider } = await ai.analyzeResume(resume.extractedText, settings);
    const p = await saveAnalysisToProfile(req.user, d);
    resume.analysisStatus = 'analyzed'; resume.aiProvider = provider; await resume.save();
    res.json({ profile: p, provider });
  } catch (e) {
    resume.analysisStatus = 'failed'; await resume.save();
    throw new HttpError(502, e.message);
  }
}));

r.put('/profile', validate(profileSchema), ah(async (req, res) => {
  const p = await CandidateProfile.findOneAndUpdate(
    { userId: req.user._id }, { $set: flatten(req.body), $setOnInsert: { userId: req.user._id } },
    { upsert: true, new: true, runValidators: true });
  res.json({ profile: p });
}));

r.delete('/resume/:id', validId(), ah(async (req, res) => {
  const doc = await Resume.findOne({ _id: req.params.id, userId: req.user._id }).select('+storageKey');
  if (!doc) throw new HttpError(404, 'Resume not found');
  await removeFile(doc.storageKey); await doc.deleteOne();
  res.json({ message: 'Resume deleted' });
}));

export default r;