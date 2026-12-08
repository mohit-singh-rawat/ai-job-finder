// TODO: Implement match scoring.
import { candidateSkillSet } from '../../utils/skills.js';
import { normalizeLocation } from './location-normalizer.js';

export const WEIGHTS = { skills: 0.35, experience: 0.2, jobTitle: 0.15, projectRelevance: 0.15, location: 0.1, salary: 0.05 };
const STOP = new Set(['the', 'and', 'of', 'for', 'in', 'at', 'a', 'an', 'ii', 'iii']);
const tokens = (t = '') => new Set(t.toLowerCase().replace(/[^a-z0-9+#. ]/g, ' ').split(/\s+/).filter((w) => w.length > 1 && !STOP.has(w)));
const INDIA_LOCATION = /\b(india|bharat|chandigarh|punjab|haryana|mohali|panchkula|gurugram|gurgaon|new delhi|delhi|bengaluru|bangalore|mumbai|pune|hyderabad|chennai|kolkata|jaipur|lucknow|dehradun|ahmedabad|surat|indore|bhopal|kochi|cochin|thiruvananthapuram|visakhapatnam|coimbatore|noida|uttar pradesh|uttarakhand|himachal pradesh|maharashtra|karnataka|telangana|tamil nadu|west bengal|rajasthan|kerala|gujarat|andhra pradesh|odisha|bihar|assam|goa|jharkhand|chhattisgarh|madhya pradesh)\b/i;
const OUTSIDE_INDIA_LOCATION = /\b(usa|u\.s\.a\.?|united states(?: of america)?|canada|united kingdom|uk|england|scotland|wales|ireland|australia|new zealand|singapore|germany|france|netherlands|sweden|switzerland|spain|italy|portugal|poland|norway|denmark|finland|belgium|austria|uae|united arab emirates|dubai|saudi arabia|qatar|japan|south korea|china|hong kong|taiwan|israel|turkey|brazil|mexico|south africa|europe|emea|americas)\b/i;
const GLOBAL_LOCATION = /\b(remote|worldwide|global|anywhere)\b/i;

// Unknown (null) categories are skipped and weights renormalized — unknown != failed.
export function weighted(scores) {
  let sum = 0, w = 0;
  for (const [k, wt] of Object.entries(WEIGHTS)) {
    if (typeof scores[k] === 'number') { sum += scores[k] * wt; w += wt; }
  }
  return w ? Math.round(sum / w) : 0;
}

export function labelFor(s) {
  return s >= 90 ? 'Excellent match' : s >= 80 ? 'Strong match' : s >= 65 ? 'Potential match' : s >= 50 ? 'Low match' : 'Not recommended';
}

function experienceScore(profile, job) {
  const min = job.experience?.minimum;
  if (typeof min !== 'number') return null;
  const have = profile.totalExperience || 0;
  const max = job.experience?.maximum;
  if (have >= min) return max && have > max + 3 ? 85 : 100;
  return Math.max(0, 100 - (min - have) * 30);
}

function titleScore(profile, job) {
  const prefs = profile.preferences?.jobTitles || [];
  if (!prefs.length) return null;
  const jt = job.title.toLowerCase(), jtok = tokens(job.title);
  return Math.round(Math.max(...prefs.map((p) => {
    if (jt.includes(p.toLowerCase())) return 100;
    const pt = tokens(p);
    if (!pt.size) return 0;
    let hit = 0; pt.forEach((t) => jtok.has(t) && hit++);
    return (hit / pt.size) * 100;
  })));
}

function locationScore(profile, job) {
  const prefs = (profile.preferences?.locations || []).map((l) => l.toLowerCase());
  const rp = profile.preferences?.remotePreference || 'any';
  const scope = profile.preferences?.locationScope || 'any';
  const loc = (job.location || '').toLowerCase();
  const wt = String(job.workplaceType || 'unknown').toLowerCase();
  const indiaLocation = INDIA_LOCATION.test(loc);
  const outsideIndiaLocation = OUTSIDE_INDIA_LOCATION.test(loc);
  if (prefs.some((l) => l !== 'remote' && loc.includes(l))) return 100;
  if ((scope === 'india' && indiaLocation) || (scope === 'outside_india' && outsideIndiaLocation)) return 100;
  if (rp !== 'any' && wt === rp) return 100;
  if (wt === 'remote' && (rp === 'remote' || rp === 'any' || prefs.includes('remote'))) {
    return scope === 'any' && !prefs.length ? 100 : 60;
  }
  if (scope !== 'any' && !indiaLocation && !outsideIndiaLocation && GLOBAL_LOCATION.test(loc)) return 60;
  if (!prefs.length && rp === 'any' && scope === 'any') return null;
  if (!loc && wt === 'unknown') return null;
  if (rp === 'remote' && wt !== 'remote') return 30;
  return prefs.length || scope !== 'any' ? 30 : null;
}

function salaryScore(profile, job) {
  const exp = profile.preferences?.expectedSalary, cur = profile.preferences?.salaryCurrency;
  const s = job.salary;
  if (!exp || !s?.maximum || s.interval !== 'year' || (s.currency && cur && s.currency.toUpperCase() !== cur.toUpperCase())) return null;
  return Math.min(100, Math.round((s.maximum / exp) * 100));
}

export function exclusionReason(profile, job) {
  const p = profile.preferences || {};
  const loc = (job.location || '').toLowerCase();
  const workplace = String(job.workplaceType || 'unknown').toLowerCase();
  const preferredWorkplace = p.remotePreference || 'any';
  if (preferredWorkplace !== 'any' && ['remote', 'hybrid', 'onsite'].includes(workplace) && workplace !== preferredWorkplace) {
    return `Work mode excluded (prefers ${preferredWorkplace})`;
  }

  const locationScope = p.locationScope || 'any';
  const normalizedLocation = job.locationNormalized || normalizeLocation(job.location || '', {
    workplaceType: job.workplaceType,
    description: job.descriptionText,
  });
  if (locationScope === 'india' && normalizedLocation.countryCode && normalizedLocation.countryCode !== 'IN') return 'Outside India';
  if (locationScope === 'india' && normalizedLocation.countryCode === 'IN' && OUTSIDE_INDIA_LOCATION.test(loc)) return 'Outside India';
  if (locationScope === 'outside_india' && INDIA_LOCATION.test(loc)) return 'In India';
  const candidateLocation = normalizeLocation(profile.personalInfo?.location || '').countryCode;
  const indiaApplicant = locationScope === 'india' || candidateLocation === 'IN';
  if (workplace === 'remote' && indiaApplicant) {
    const eligible = normalizedLocation.remoteEligibilityCountries || [];
    if (!normalizedLocation.worldwideRemote && !eligible.includes('IN') && normalizedLocation.countryCode !== 'IN') {
      return 'Remote eligibility for India is not confirmed';
    }
  }
  if ((p.excludedLocations || []).some((l) => l && loc.includes(l.toLowerCase()))) return 'Location excluded';
  if (p.employmentTypes?.length && job.employmentType &&
      !p.employmentTypes.some((e) => job.employmentType.toLowerCase().includes(e.toLowerCase()))) return 'Employment type excluded';
  return null;
}

export function scoreDeterministic(profile, job) {
  const cand = candidateSkillSet(profile);
  const req = job.skills?.required || [], pref = job.skills?.preferred || [];
  const matchedReq = req.filter((s) => cand.has(s));
  return {
    scores: {
      skills: req.length ? Math.round((matchedReq.length / req.length) * 100) : null,
      experience: experienceScore(profile, job),
      jobTitle: titleScore(profile, job),
      location: locationScore(profile, job),
      salary: salaryScore(profile, job),
      projectRelevance: null,
    },
    matchedSkills: [...matchedReq, ...pref.filter((s) => cand.has(s))],
    missingSkills: req.filter((s) => !cand.has(s)),   // "not found in profile", not "definitely absent"
    requiredCount: req.length,
  };
}