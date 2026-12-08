import { allCountries } from 'country-region-data';
import { escapeRegex } from '../../utils/text.js';

const countries = [...allCountries].sort(([a], [b]) => b.length - a.length);
const countryCodes = new Map(countries.map(([name, code]) => [code.toUpperCase(), name]));
const indiaCities = [
  { names: ['chandigarh'], city: 'Chandigarh', state: 'Chandigarh' },
  { names: ['ludhiana'], city: 'Ludhiana', state: 'Punjab' },
  { names: ['amritsar'], city: 'Amritsar', state: 'Punjab' },
  { names: ['jalandhar'], city: 'Jalandhar', state: 'Punjab' },
  { names: ['patiala'], city: 'Patiala', state: 'Punjab' },
  { names: ['mohali', 's.a.s. nagar'], city: 'Mohali', state: 'Punjab' },
  { names: ['panchkula'], city: 'Panchkula', state: 'Haryana' },
  { names: ['delhi', 'new delhi'], city: 'Delhi', state: 'Delhi' },
  { names: ['gurugram', 'gurgaon'], city: 'Gurugram', state: 'Haryana' },
  { names: ['bengaluru', 'bangalore'], city: 'Bengaluru', state: 'Karnataka' },
  { names: ['mumbai', 'bombay'], city: 'Mumbai', state: 'Maharashtra' },
  { names: ['pune'], city: 'Pune', state: 'Maharashtra' },
  { names: ['nagpur'], city: 'Nagpur', state: 'Maharashtra' },
  { names: ['hyderabad'], city: 'Hyderabad', state: 'Telangana' },
  { names: ['chennai', 'madras'], city: 'Chennai', state: 'Tamil Nadu' },
  { names: ['kolkata', 'calcutta'], city: 'Kolkata', state: 'West Bengal' },
  { names: ['jaipur'], city: 'Jaipur', state: 'Rajasthan' },
  { names: ['lucknow'], city: 'Lucknow', state: 'Uttar Pradesh' },
  { names: ['dehradun'], city: 'Dehradun', state: 'Uttarakhand' },
  { names: ['ahmedabad'], city: 'Ahmedabad', state: 'Gujarat' },
  { names: ['surat'], city: 'Surat', state: 'Gujarat' },
  { names: ['indore'], city: 'Indore', state: 'Madhya Pradesh' },
  { names: ['bhopal'], city: 'Bhopal', state: 'Madhya Pradesh' },
  { names: ['kochi', 'cochin'], city: 'Kochi', state: 'Kerala' },
  { names: ['coimbatore'], city: 'Coimbatore', state: 'Tamil Nadu' },
  { names: ['visakhapatnam', 'vizag'], city: 'Visakhapatnam', state: 'Andhra Pradesh' },
];

function hasTerm(value, term) {
  if (!value || !term) return false;
  return new RegExp(`(^|[^a-z0-9])${escapeRegex(term)}($|[^a-z0-9])`, 'i').test(value);
}

function findCountry(value) {
  const aliases = [
    { code: 'US', names: ['united states', 'united states of america', 'usa', 'u.s.a.', 'u.s.', 'us'] },
    { code: 'GB', names: ['united kingdom', 'great britain', 'uk'] },
    { code: 'AE', names: ['united arab emirates', 'uae'] },
  ];
  for (const alias of aliases) {
    if (alias.names.some((name) => hasTerm(value, name))) {
      return countries.find(([, code]) => code === alias.code);
    }
  }
  return countries.find(([name]) => hasTerm(value, name));
}

function findRegion(value, countryCode) {
  const country = countries.find(([, code]) => code === countryCode);
  if (!country) return null;
  return country[2].find(([name, code]) => hasTerm(value, name) || (code && hasTerm(value, code))) || null;
}

function countryIsExcluded(statement, name) {
  const index = statement.toLowerCase().indexOf(name.toLowerCase());
  if (index < 0) return false;
  const before = statement.slice(0, index);
  const after = statement.slice(index + name.length);
  return /\b(?:not\s+(?:eligible|available|supported|open|permitted)|never|excluding|except|outside|ineligible for)\b[^.!?\n]{0,60}$/i.test(before) ||
    /^\s*(?:(?:is|are)\s+)?(?:not|never|excluded|unavailable|ineligible|prohibited)\b/i.test(after);
}

function eligibilityFromText(text) {
  const remoteStatements = String(text || '').match(/(?:remote|work from|eligible|based in)[^.!?\n]{0,100}/gi) || [];
  const eligibleCountries = new Set();
  for (const statement of remoteStatements) {
    for (const [name, code] of countries) {
      if (!hasTerm(statement, name)) continue;
      if (!countryIsExcluded(statement, name)) eligibleCountries.add(code);
    }
    for (const [alias, code] of [['usa', 'US'], ['us', 'US'], ['uk', 'GB'], ['uae', 'AE']]) {
      if (!hasTerm(statement, alias)) continue;
      if (!countryIsExcluded(statement, alias)) eligibleCountries.add(code);
    }
  }
  return [...eligibleCountries];
}

export function normalizeLocation(rawLocation = '', {
  workplaceType = 'unknown',
  countryCode: countryHint = null,
  remoteEligibilityCountries = [],
  worldwideRemote = false,
  description = '',
} = {}) {
  const raw = String(rawLocation || '').trim();
  const explicitCountry = findCountry(raw);
  const city = (!explicitCountry || explicitCountry[1] === 'IN')
    ? indiaCities.find((entry) => entry.names.some((name) => hasTerm(raw, name)))
    : null;
  const indiaRegion = countries.find(([, code]) => code === 'IN')?.[2]
    .find(([name]) => hasTerm(raw, name)) || null;
  const country = explicitCountry ||
    (city ? countries.find(([, code]) => code === 'IN') : null) ||
    (indiaRegion ? countries.find(([, code]) => code === 'IN') : null) ||
    (countryHint ? countries.find(([, code]) => code === normalizeCountryCode(countryHint)) : null);
  const countryCode = country?.[1] || null;
  const region = countryCode
    ? (city?.state ? countries.find(([, code]) => code === countryCode)?.[2].find(([name]) => name === city.state) : findRegion(raw, countryCode))
    : null;
  const normalizedMode = String(workplaceType || 'unknown').toLowerCase();
  const isRemote = normalizedMode === 'remote';
  const globalLocation = /\b(worldwide|anywhere)\b/i.test(raw) || /^\s*global\s*$/i.test(raw);
  const explicitGlobalDescription = /\bwork from anywhere(?: in the world)?\b|\banywhere in the world\b|\b(?:remote|work from home)\b[^.!?\n]{0,40}\b(?:worldwide|anywhere|globally)\b|\b(?:worldwide|globally)\b[^.!?\n]{0,40}\b(?:remote|work from home)\b|\bopen to (?:applicants|candidates|employees) (?:worldwide|globally)\b/i.test(description);
  const explicitWorldwide = worldwideRemote === true || ['true', 'yes', 'worldwide'].includes(String(worldwideRemote).trim().toLowerCase());
  const isWorldwide = explicitWorldwide || (isRemote && (globalLocation || explicitGlobalDescription));
  const eligible = new Set(
    (Array.isArray(remoteEligibilityCountries) ? remoteEligibilityCountries : [])
      .map((item) => {
        const code = String(item || '').toUpperCase();
        if (countryCodes.has(code)) return code;
        return findCountry(String(item || ''))?.[1] || null;
      })
      .filter(Boolean),
  );
  if (isRemote && countryCode) eligible.add(countryCode);
  if (isRemote) eligibilityFromText(description).forEach((code) => eligible.add(code));

  return {
    country: country?.[0] || null,
    countryCode,
    state: region?.[0] || city?.state || null,
    stateCode: region?.[1] || null,
    city: city?.city || null,
    remoteEligibilityCountries: [...eligible],
    worldwideRemote: isWorldwide,
  };
}

export function normalizeCountryCode(value) {
  const code = String(value || '').toUpperCase();
  if (countryCodes.has(code)) return code;
  return findCountry(String(value || ''))?.[1] || null;
}

export function countryNameForCode(value) {
  const code = normalizeCountryCode(value);
  return code ? countryCodes.get(code) || countries.find(([, candidate]) => candidate === code)?.[0] || null : null;
}
