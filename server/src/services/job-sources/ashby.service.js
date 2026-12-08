// TODO: Implement the Ashby job source.
import axios from 'axios';
import { JobSource, BOARD_RE } from './base.js';

const WP = { remote: 'remote', hybrid: 'hybrid', onsite: 'onsite' };

export default class AshbySource extends JobSource {
  provider = 'ashby';
  async fetchJobs() {
    if (!BOARD_RE.test(this.source.boardId)) throw new Error('Invalid Ashby board name');
    const { data } = await axios.get(`https://api.ashbyhq.com/posting-api/job-board/${this.source.boardId}`, {
      params: { includeCompensation: true }, timeout: 12000, maxContentLength: 50 * 1024 * 1024,
    });
    return (data.jobs || []).filter((j) => j.isListed !== false).map((j) => this.normalizeJob(j)).filter(Boolean);
  }
  normalizeJob(j) {
    let salary;
    try {
      const c = j.compensation?.compensationTiers?.[0]?.components?.find((x) => x.compensationType === 'Salary');
      if (c) salary = { minimum: c.minValue, maximum: c.maxValue, currency: c.currencyCode, interval: /year/i.test(c.interval) ? 'year' : /month/i.test(c.interval) ? 'month' : 'hour' };
    } catch { /* ignore */ }
    return this.build({
      externalId: j.id, title: j.title, location: j.location, html: j.descriptionHtml, text: j.descriptionPlain,
      jobUrl: j.jobUrl, applyUrl: j.applyUrl || j.jobUrl, publishedAt: j.publishedAt,
      employmentType: j.employmentType,
      workplaceType: j.isRemote ? 'remote' : WP[String(j.workplaceType || '').toLowerCase()],
      salary,
    });
  }
}