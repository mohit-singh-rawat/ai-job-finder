import { cleanHtml, hash, parseExperience, safeUrl } from '../../utils/text.js';
import { detectSkills } from '../../utils/skills.js';

function sourceName(hostname) {
  const host = hostname.toLowerCase().replace(/^www\./, '');
  if (host === 'linkedin.com' || host.endsWith('.linkedin.com')) return 'LinkedIn';
  if (host === 'indeed.com' || host.endsWith('.indeed.com')) return 'Indeed';
  return host;
}

function uniqueSkills(skills) {
  return [...new Set((skills || []).filter((skill) => typeof skill === 'string').map((skill) => skill.trim()).filter(Boolean))];
}

export function normalizeGroundedJob(item) {
  const jobUrl = safeUrl(item.sourceUrl);
  if (!jobUrl || !item.title || !item.company) return null;

  const url = new URL(jobUrl);
  const hostname = url.hostname.toLowerCase().replace(/^www\./, '');
  const summary = item.summary || '';
  const detectedSkills = detectSkills(`${item.title}. ${summary}`);
  const listedRequiredSkills = detectSkills((item.requiredSkills || []).join(', ')).required;
  const listedPreferredSkills = detectSkills((item.preferredSkills || []).join(', ')).required;
  const parsedDate = item.postedAt ? new Date(item.postedAt) : null;
  const publishedAt = parsedDate && !Number.isNaN(parsedDate.getTime()) ? parsedDate : undefined;
  const workplaceType = (item.workplaceType || 'Unknown').toLowerCase();
  const skills = {
    required: uniqueSkills(listedRequiredSkills.length ? listedRequiredSkills : detectedSkills.required),
    preferred: uniqueSkills(listedPreferredSkills.length ? listedPreferredSkills : detectedSkills.preferred),
  };

  return {
    title: item.title,
    company: { name: item.company },
    source: { name: sourceName(hostname), type: 'web', boardId: hostname, externalId: hash(jobUrl) },
    description: cleanHtml(summary),
    descriptionText: summary,
    skills,
    location: item.location || '',
    workplaceType: ['remote', 'hybrid', 'onsite'].includes(workplaceType) ? workplaceType : 'unknown',
    experience: parseExperience(summary),
    publishedAt,
    jobUrl,
    applyUrl: jobUrl,
    contentHash: hash([item.title, item.company, item.location, summary, jobUrl].join('|')),
    dedupeKey: hash([item.company, item.title, item.location].join('|').toLowerCase()),
  };
}
