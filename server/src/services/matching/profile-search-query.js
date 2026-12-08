function cleanTerm(value) {
  return typeof value === 'string'
    ? value.replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 80)
    : '';
}

function uniqueTerms(values, limit) {
  const seen = new Set();
  return values.map(cleanTerm).filter((value) => {
    const key = value.toLowerCase();
    if (!value || seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, limit);
}

export function buildProfileSearchQuery(profile, hint = '') {
  if (!profile) return '';

  const preferences = profile.preferences || {};
  const titles = uniqueTerms([...(preferences.jobTitles || []), profile.currentDesignation], 5);
  const skills = uniqueTerms([
    ...Object.values(profile.skills || {}).flatMap((values) => Array.isArray(values) ? values : []),
    ...(profile.projects || []).flatMap((project) => project.technologies || []),
  ], 10);
  if (!titles.length && !skills.length) return '';

  const locations = uniqueTerms(
    preferences.locations?.length ? preferences.locations : [profile.personalInfo?.location],
    3,
  );
  const parts = [
    titles.length ? `Roles: ${titles.join(', ')}` : '',
    skills.length ? `Skills: ${skills.join(', ')}` : '',
    locations.length ? `Preferred locations: ${locations.join(', ')}` : '',
    preferences.remotePreference && preferences.remotePreference !== 'any'
      ? `Workplace preference: ${preferences.remotePreference}`
      : '',
    preferences.locationScope && preferences.locationScope !== 'any'
      ? `Job location scope: ${preferences.locationScope === 'india' ? 'India only' : 'outside India only'}`
      : '',
    Number.isFinite(profile.totalExperience)
      ? `Experience: ${profile.totalExperience} years`
      : '',
    cleanTerm(hint) ? `Additional search preference: ${cleanTerm(hint)}` : '',
  ];
  return parts.filter(Boolean).join('. ').slice(0, 800);
}
