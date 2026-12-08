import { cleanHtml, toText, hash, safeUrl, parseExperience, detectWorkplace } from '../../utils/text.js';
import { detectSkills } from '../../utils/skills.js';
import { normalizeLocation } from '../matching/location-normalizer.js';

export class JobSource {
  provider = 'base';
  constructor(source) { this.source = source; }
  async fetchJobs() { throw new Error('fetchJobs must be implemented'); }
  normalizeJob() { throw new Error('normalizeJob must be implemented'); }

  build(r) {
    const applyUrl = safeUrl(r.applyUrl) || safeUrl(r.jobUrl);
    if (!r.externalId || !r.title || !applyUrl) return null;
    const text = toText(r.html || r.text || '').slice(0, 20000);
    const location = (r.location || '').trim();
    const company = r.companyName || this.source.name;
    const published = r.publishedAt ? new Date(r.publishedAt) : null;
    const workplaceType = normalizeWorkplace(r.workplaceType, {
      isRemote: r.isRemote,
      location,
      description: text,
    });
    const locationNormalized = normalizeLocation(location, {
      workplaceType,
      countryCode: r.countryCode,
      remoteEligibilityCountries: r.remoteEligibilityCountries,
      worldwideRemote: r.worldwideRemote,
      description: text,
    });
    return {
      title: String(r.title).trim(),
      company: {
        name: company,
        website: safeUrl(r.companyWebsite) || safeUrl(this.source.baseUrl) || undefined,
        logo: safeUrl(r.companyLogo) || undefined,
      },
      source: { name: this.provider, type: 'ats', externalId: String(r.externalId), boardId: this.source.boardId },
      description: r.html ? cleanHtml(r.html) : '',
      descriptionText: text,
      skills: detectSkills(`${r.title}. ${text}`),
      location,
      workplaceType,
      locationNormalized,
      employmentType: r.employmentType,
      salary: r.salary,
      experience: parseExperience(text),
      publishedAt: published && !isNaN(published) ? published : undefined,
      jobUrl: safeUrl(r.jobUrl) || applyUrl,
      applyUrl,
      contentHash: hash([r.title, company, location, text, workplaceType, JSON.stringify(locationNormalized)].join('|')),
      dedupeKey: hash([company, r.title, location].join('|').toLowerCase()),
    };
  }
}

export const BOARD_RE = /^[a-zA-Z0-9_.-]{1,100}$/;   // prevents path/host injection into API URLs

export function normalizeWorkplace(value, { isRemote = false, location = '', description = '' } = {}) {
  if (isRemote === true) return 'remote';
  const mode = String(value || '').toLowerCase().replace(/[_-]+/g, ' ');
  if (/^(remote|fully remote|work from home|wfh)$/.test(mode)) return 'remote';
  if (/^hybrid$/.test(mode)) return 'hybrid';
  if (/^(on ?site|in ?person|office)$/.test(mode)) return 'onsite';
  const detected = detectWorkplace(location, description);
  if (['remote', 'hybrid'].includes(detected)) return detected;
  return /\b(?:on[ -]?site|in[ -]?office|office[ -]based|work(?:ing)? from (?:the )?office|in[ -]?person)\b/i
    .test(`${location} ${description.slice(0, 1000)}`)
    ? 'onsite'
    : 'unknown';
}