import { countryNameForCode, normalizeCountryCode, normalizeLocation } from './location-normalizer.js';

function list(value) {
  const items = Array.isArray(value) ? value : typeof value === 'string' ? value.split(',') : [];
  return [...new Set(items.map((item) => String(item || '').trim()).filter(Boolean))];
}

function hasValue(value) {
  return value !== undefined && value !== null && String(value).trim() !== '';
}

function annualSalaryMaximum(salary) {
  const maximum = Number(salary?.maximum);
  if (!Number.isFinite(maximum)) return null;
  const interval = String(salary.interval || '').toLowerCase();
  if (['year', 'yearly', 'annual', 'annually'].includes(interval)) return maximum;
  if (['month', 'monthly'].includes(interval)) return maximum * 12;
  return null;
}

function matchesAny(raw, values) {
  const normalized = String(raw || '').toLowerCase();
  return values.some((value) => normalized.includes(value.toLowerCase()));
}

function selectedStates(filters) {
  return list(filters.states || filters.state).map((value) => {
    const [countryCode, ...parts] = value.split('|');
    return parts.length
      ? { countryCode: normalizeCountryCode(countryCode), name: parts.join('|').trim() }
      : { countryCode: null, name: value };
  });
}

function applicantCountries(profile, filters) {
  const selected = list(filters.countries).map(normalizeCountryCode).filter(Boolean);
  if (selected.length) return selected;
  const candidateCountry = normalizeLocation(profile?.personalInfo?.location || '').countryCode;
  if (candidateCountry) return [candidateCountry];
  if (profile?.preferences?.locationScope === 'india') return ['IN'];
  return [];
}

function titleMatches(title, query) {
  const normalizedTitle = String(title || '').toLowerCase();
  const normalizedQuery = String(query || '').trim().toLowerCase();
  if (!normalizedQuery || normalizedTitle.includes(normalizedQuery)) return true;
  const terms = normalizedQuery.match(/[a-z0-9+#.]+/g) || [];
  return terms.length > 0 && terms.every((term) => normalizedTitle.includes(term));
}

export function remoteEligibleFor(job, countryCodes) {
  if (String(job.workplaceType || 'unknown').toLowerCase() !== 'remote' || !countryCodes.length) return true;
  const location = job.locationNormalized || normalizeLocation(job.location || '', {
    workplaceType: job.workplaceType,
    description: job.descriptionText,
  });
  if (location.worldwideRemote) return true;
  const eligible = new Set(location.remoteEligibilityCountries || []);
  if (location.countryCode) eligible.add(location.countryCode);
  return countryCodes.some((code) => eligible.has(code));
}

export function matchesJobFilters(job, filters = {}, profile = null) {
  const location = job.locationNormalized || normalizeLocation(job.location || '', {
    workplaceType: job.workplaceType,
    description: job.descriptionText,
  });
  const eligibleCountries = applicantCountries(profile, filters);
  const eligibleRemote = String(job.workplaceType || 'unknown').toLowerCase() === 'remote' &&
    eligibleCountries.length > 0 && remoteEligibleFor(job, eligibleCountries);
  const countries = list(filters.countries);
  const countryCodes = countries.map(normalizeCountryCode).filter(Boolean);
  if (countryCodes.length) {
    const countryMatches = countryCodes.includes(location.countryCode) ||
      countryCodes.some((code) => matchesAny(job.location, [countryNameForCode(code)])) ||
      countryCodes.some((code) => (location.remoteEligibilityCountries || []).includes(code)) ||
      location.worldwideRemote;
    if (!countryMatches) return false;
  }

  const states = selectedStates(filters);
  if (states.length && !eligibleRemote && !states.some((state) =>
    (!state.countryCode || !location.countryCode || state.countryCode === location.countryCode) &&
    (location.state?.toLowerCase() === state.name.toLowerCase() || matchesAny(job.location, [state.name])))) return false;

  const cities = list(filters.cities);
  if (cities.length && !eligibleRemote && !(cities.some((city) =>
    location.city?.toLowerCase() === city.toLowerCase() || matchesAny(job.location, [city])))) return false;

  const modes = list(filters.workModes).map((mode) => mode.toLowerCase());
  if (modes.length && !modes.includes(String(job.workplaceType || 'unknown').toLowerCase())) return false;
  const locationQuery = String(filters.location || '').trim().toLowerCase();
  if (locationQuery && !eligibleRemote && !String(job.location || '').toLowerCase().includes(locationQuery) &&
      locationQuery !== String(job.workplaceType || '').toLowerCase()) return false;
  if (!remoteEligibleFor(job, eligibleCountries)) return false;

  const sources = list(filters.sources || filters.source).map((source) => source.toLowerCase());
  if (sources.length) {
    const sourceName = String(job.source?.name || '').toLowerCase();
    const sourceType = String(job.source?.type || '').toLowerCase();
    if (!sources.includes(sourceName) && !sources.includes(sourceType)) return false;
  }

  const title = String(job.title || '').toLowerCase();
  const company = String(job.company?.name || '').toLowerCase();
  if (filters.q && !titleMatches(title, filters.q)) return false;
  if (filters.company && !company.includes(String(filters.company).toLowerCase())) return false;

  const minSalary = Number(filters.minSalary);
  if (hasValue(filters.minSalary) && Number.isFinite(minSalary)) {
    const annualMaximum = annualSalaryMaximum(job.salary);
    if (annualMaximum === null || annualMaximum < minSalary) return false;
  }
  const minExperience = Number(filters.minExperience);
  if (hasValue(filters.minExperience) && Number.isFinite(minExperience) &&
      job.experience?.maximum != null && job.experience.maximum < minExperience) return false;
  const maxExperience = Number(filters.maxExperience);
  if (hasValue(filters.maxExperience) && Number.isFinite(maxExperience) && job.experience?.minimum != null && job.experience.minimum > maxExperience) return false;
  const minScore = Number(filters.minScore);
  if (hasValue(filters.minScore) && Number.isFinite(minScore) && Number(job.matchScore) < minScore) return false;
  return true;
}

export function filterJobsByLocation(jobs, filters = {}, profile = null) {
  const byCountry = jobs.filter((job) => {
    const countryOnly = { countries: filters.countries };
    return matchesJobFilters(job, countryOnly, profile);
  });
  const filtered = jobs.filter((job) => matchesJobFilters(job, filters, profile));
  return { byCountry, filtered };
}

export { list as filterList, selectedStates };
