import { countryNameForCode, normalizeCountryCode } from '../matching/location-normalizer.js';

function uniqueTerms(values, limit) {
  const found = new Set();
  return values.map((value) => String(value || '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim())
    .filter((value) => {
      const key = value.toLowerCase();
      if (!value || found.has(key)) return false;
      found.add(key);
      return true;
    }).slice(0, limit);
}

export function filterValues(value) {
  const values = Array.isArray(value) ? value : typeof value === 'string' ? value.split(',') : [];
  return [...new Set(values.map((item) => String(item || '').trim()).filter(Boolean))];
}

export function selectedLocationTerms(filters = {}) {
  const countries = filterValues(filters.countries || filters.country).map(countryNameForCode).filter(Boolean);
  const states = filterValues(filters.states || filters.state).map((value) => {
    const parts = value.split('|');
    return parts.length > 1 ? parts.slice(1).join('|').trim() : value;
  });
  const cities = filterValues(filters.cities || filters.city);
  return [...countries, ...states, ...cities];
}

export function providerLocationQueries(filters = {}, maxCountries = 5) {
  const selectedCountries = filterValues(filters.countries || filters.country)
    .map(normalizeCountryCode).filter(Boolean);
  const countries = [...new Set(selectedCountries)];
  const selected = countries.length ? countries : [null];
  const queries = selected.slice(0, maxCountries).map((countryCode) => {
    const states = filterValues(filters.states || filters.state).filter((value) => {
      const [stateCountry] = value.split('|');
      return !stateCountry || !countryCode || normalizeCountryCode(stateCountry) === countryCode;
    });
    const scopedFilters = { ...filters, countries: countryCode ? [countryCode] : [], states };
    return {
      countryCode,
      location: selectedLocationTerms(scopedFilters).join(', '),
    };
  });
  return {
    queries,
    warning: countries.length > maxCountries
      ? `This provider can search up to ${maxCountries} selected countries per request; other enabled providers may cover the rest.`
      : '',
  };
}

export function buildProviderSearchQuery(profile, hint = '') {
  const roles = uniqueTerms([
    ...(profile?.preferences?.jobTitles || []),
    profile?.currentDesignation,
    hint,
  ], 3);
  const skills = uniqueTerms([
    ...Object.values(profile?.skills || {}).flatMap((values) => Array.isArray(values) ? values : []),
    ...(profile?.projects || []).flatMap((project) => project.technologies || []),
  ], 5);
  return [...roles, ...skills].join(' ').slice(0, 180);
}
