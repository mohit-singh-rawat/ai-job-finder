import axios from 'axios';
import { JobSource } from './base.js';
import { fetchCachedPublicData } from './public-api-cache.js';

export default class RemoteOkSource extends JobSource {
  provider = 'remoteok';

  async fetchJobs() {
    const jobs = await fetchCachedPublicData('remoteok', async () => {
      const { data } = await axios.get('https://remoteok.com/api', {
        headers: { Accept: 'application/json', 'User-Agent': 'ai-job-finder/1.0' },
        timeout: 12000,
        maxContentLength: 20 * 1024 * 1024,
      });
      if (!Array.isArray(data)) throw new Error('Remote OK returned an invalid jobs feed');
      return data.filter((job) => job.id && job.position && job.url);
    });
    return jobs.map((job) => this.normalizeJob(job)).filter(Boolean);
  }

  normalizeJob(job) {
    return this.build({
      externalId: job.id || job.slug,
      title: job.position,
      companyName: job.company,
      companyLogo: job.company_logo || undefined,
      location: job.location || 'Remote',
      html: job.description,
      jobUrl: job.url,
      applyUrl: job.url,
      publishedAt: job.date,
      workplaceType: 'remote',
      employmentType: job.type,
    });
  }
}
