export function passesSearchConfig(job, cfg = {}) {
  const keywords = (cfg.keywords || []).map((keyword) => keyword.toLowerCase());
  if (keywords.length && !keywords.some((keyword) => job.title.toLowerCase().includes(keyword))) return false;

  const locations = (cfg.locations || []).map((location) => location.toLowerCase());
  if (!locations.length) return true;
  const jobLocation = (job.location || '').toLowerCase();
  return locations.some((location) => jobLocation.includes(location)) ||
    (locations.includes('remote') && job.workplaceType === 'remote');
}
