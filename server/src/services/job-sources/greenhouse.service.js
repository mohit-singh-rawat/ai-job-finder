// TODO: Implement the Greenhouse job source.
import axios from 'axios';
import { JobSource, BOARD_RE } from './base.js';

export default class GreenhouseSource extends JobSource {
  provider = 'greenhouse';
  async fetchJobs() {
    if (!BOARD_RE.test(this.source.boardId)) throw new Error('Invalid board token');
    const { data } = await axios.get(`https://boards-api.greenhouse.io/v1/boards/${this.source.boardId}/jobs`, {
      params: { content: true }, timeout: 12000, maxContentLength: 50 * 1024 * 1024,
    });
    return (data.jobs || []).map((j) => this.normalizeJob(j)).filter(Boolean);
  }
  normalizeJob(j) {
    return this.build({
      externalId: j.id, title: j.title, location: j.location?.name, html: j.content,
      jobUrl: j.absolute_url, applyUrl: j.absolute_url, publishedAt: j.first_published || j.updated_at,
    });
  }
}