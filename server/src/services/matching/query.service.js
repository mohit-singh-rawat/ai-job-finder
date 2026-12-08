import { JobMatch } from '../../models/index.js';
import { escapeRegex, str } from '../../utils/text.js';
import { countryNameForCode, normalizeCountryCode } from './location-normalizer.js';
import { filterList, selectedStates } from './job-filters.js';

export function locationConditions(q = {}) {
  const rx = (value) => ({ $regex: escapeRegex(value), $options: 'i' });
  const conditions = [];
  if (str(q.location)) conditions.push({ $or: [{ 'job.location': rx(str(q.location)) }, { 'job.workplaceType': str(q.location).toLowerCase() }] });
  const countryCodes = filterList(q.countries || q.country).map(normalizeCountryCode).filter(Boolean);
  if (countryCodes.length) {
    conditions.push({
      $or: [
        { 'job.locationNormalized.countryCode': { $in: countryCodes } },
        { 'job.locationNormalized.remoteEligibilityCountries': { $in: countryCodes } },
        { 'job.locationNormalized.worldwideRemote': true },
        ...countryCodes.map((code) => ({ 'job.location': rx(countryNameForCode(code)) })),
      ],
    });
  }
  const states = selectedStates(q);
  if (states.length) {
    conditions.push({
      $or: states.flatMap((state) => [
        ...(state.countryCode ? [{ 'job.locationNormalized.countryCode': state.countryCode, 'job.locationNormalized.state': rx(state.name) }] : []),
        { 'job.locationNormalized.state': rx(state.name) },
        { 'job.location': rx(state.name) },
      ]),
    });
  }
  const cities = filterList(q.cities);
  if (cities.length) {
    conditions.push({
      $or: cities.flatMap((city) => [
        { 'job.locationNormalized.city': rx(city) },
        { 'job.location': rx(city) },
      ]),
    });
  }
  return conditions;
}

export async function listMatches(userId, q = {}, base = {}) {
  const page = Math.max(1, parseInt(q.page) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(q.limit) || 20));
  const m = { userId, ignored: { $ne: true }, excluded: { $ne: true }, ...base };
  const min = Number(q.minScore);
  if (q.minScore && Number.isFinite(min)) m.matchScore = { ...(m.matchScore || {}), $gte: min };

  const j = { 'job.isActive': true };
  const rx = (v) => ({ $regex: escapeRegex(v), $options: 'i' });
  if (str(q.q)) j['job.title'] = rx(str(q.q));
  if (str(q.company)) j['job.company.name'] = rx(str(q.company));
  const sources = filterList(q.sources || q.source);
  if (sources.length) {
    const regularSources = sources.filter((source) => source !== 'web');
    const sourceOr = [
      ...(sources.includes('web') ? [{ 'job.source.type': 'web' }] : []),
      ...(regularSources.length ? [{ 'job.source.name': { $in: regularSources } }] : []),
    ];
    if (sourceOr.length === 1) Object.assign(j, sourceOr[0]);
    else j.$or = sourceOr;
  }
  const modes = filterList(q.workModes || q.workplaceType);
  if (modes.length) j['job.workplaceType'] = { $in: modes };
  const and = locationConditions(q);
  const maxExp = Number(q.maxExperience), minSal = Number(q.minSalary);
  if (q.maxExperience && Number.isFinite(maxExp)) and.push({ $or: [{ 'job.experience.minimum': null }, { 'job.experience.minimum': { $lte: maxExp } }] });
  if (q.minSalary && Number.isFinite(minSal)) and.push({ 'job.salary.maximum': { $gte: minSal } });
  if (and.length) j.$and = and;
  if (base.since) { j['job.firstSeenAt'] = { $gte: base.since }; delete m.since; }

  const sort = q.sort === 'newest' ? { 'job.publishedAt': -1, 'job.firstSeenAt': -1 } : { matchScore: -1 };
  const [r] = await JobMatch.aggregate([
    { $match: m },
    { $lookup: { from: 'jobs', localField: 'jobId', foreignField: '_id', as: 'job' } },
    { $unwind: '$job' },
    { $match: j },
    { $sort: sort },
    { $project: { 'job.description': 0, 'job.descriptionText': 0 } },
    { $facet: { items: [{ $skip: (page - 1) * limit }, { $limit: limit }], total: [{ $count: 'n' }] } },
  ]);
  const total = r.total[0]?.n || 0;
  return { items: r.items, total, page, pages: Math.max(1, Math.ceil(total / limit)) };
}