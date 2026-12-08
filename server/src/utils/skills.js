import { SKILLS } from '../constants/skills.js';
import { escapeRegex } from './text.js';

export const SKILL_DEFS = SKILLS.map((s) => {
  const aliases = s.split('|');
  return { name: aliases[0], re: new RegExp(`(?<![a-z0-9+#.])(?:${aliases.map(escapeRegex).join('|')})(?![a-z0-9+#])`, 'i') };
});

const PREF_MARKER = /\b(nice to have|preferred qualifications|preferred skills|bonus points|good to have|is a plus|are a plus)\b/i;

export function detectSkills(text = '') {
  const i = text.search(PREF_MARKER);
  const head = i >= 0 ? text.slice(0, i) : text;
  const tail = i >= 0 ? text.slice(i) : '';
  const required = SKILL_DEFS.filter((d) => d.re.test(head)).map((d) => d.name);
  const preferred = SKILL_DEFS.filter((d) => d.re.test(tail) && !required.includes(d.name)).map((d) => d.name);
  return { required, preferred };
}

export function candidateSkillSet(profile) {
  const s = profile.skills || {};
  const text = [
    ...(s.frontend || []), ...(s.backend || []), ...(s.database || []), ...(s.tools || []),
    ...(profile.projects || []).flatMap((p) => p.technologies || []),
  ].join(', ');
  return new Set(SKILL_DEFS.filter((d) => d.re.test(text)).map((d) => d.name));
}