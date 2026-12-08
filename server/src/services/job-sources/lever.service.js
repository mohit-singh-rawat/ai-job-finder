// TODO: Implement the Lever job source.
import axios from 'axios';
import { JobSource, BOARD_RE } from './base.js';

const WP = { remote: 'remote', hybrid: 'hybrid', 'on-site': 'onsite', onsite: 'onsite' };

export default class LeverSource extends JobSource {
  provider = 'lever';
  async fetchJobs() {
    if (!BOARD_RE.test(this.source.boardId)) throw new Error('Invalid Lever site');
    const { data } = await axios.get(`https://api.lever.co/v0/postings/${this.source.boardId}`, {
      params: { mode: 'json' }, timeout: 12000, maxContentLength: 50 * 1024 * 1024,
    });
    return (Array.isArray(data) ? data : []).map((j) => this.normalizeJob(j)).filter(Boolean);
  }
  normalizeJob(j) {
    const sr = j.salaryRange;
    const lists = (j.lists || []).map((l) => `${l.text} ${l.content}`).join(' ');
    return this.build({
      externalId: j.id, title: j.text, location: j.categories?.location || j.categories?.allLocations?.[0],
      html: `${j.description || ''} ${lists} ${j.additional || ''}`,
      text: j.descriptionPlain,
      jobUrl: j.hostedUrl, applyUrl: j.applyUrl || j.hostedUrl, publishedAt: j.createdAt,
      employmentType: j.categories?.commitment,
      workplaceType: WP[String(j.workplaceType || '').toLowerCase()],
      salary: sr ? { minimum: sr.min, maximum: sr.max, currency: sr.currency, interval: /hour/i.test(sr.interval) ? 'hour' : /month/i.test(sr.interval) ? 'month' : 'year' } : undefined,
    });
  }
}