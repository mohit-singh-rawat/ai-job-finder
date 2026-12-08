import axios from 'axios';
import { JobSource } from './base.js';
import { fetchCachedPublicData } from './public-api-cache.js';

export default class JobicySource extends JobSource {
  provider = 'jobicy';

  async fetchJobs() {
    const jobs = await fetchCachedPublicData('jobicy', async () => {
      const { data } = await axios.get('https://jobicy.com/api/jobs', {
        params: { count: 100 },
        headers: { Accept: 'application/json', 'User-Agent': 'ai-job-finder/1.0' },
        timeout: 12000,
        maxContentLength: 20 * 1024 * 1024,
      });
      if (!Array.isArray(data.jobs)) throw new Error('Jobicy returned an invalid jobs feed');
      return data.jobs.filter((job) => job.id && job.jobTitle && job.url);
    });
    return jobs.map((job) => this.normalizeJob(job)).filter(Boolean);
  }

  normalizeJob(job) {
    const hasSalary = Number.isFinite(job.salaryMin) || Number.isFinite(job.salaryMax);
    return this.build({
      externalId: job.id || job.jobSlug,
      title: job.jobTitle,
      companyName: job.companyName,
      companyLogo: job.companyLogo || undefined,
      location: job.jobGeo || 'Remote',
      html: job.jobDescription || job.jobExcerpt,
      jobUrl: job.url,
      applyUrl: job.url,
      publishedAt: job.pubDate,
      workplaceType: 'remote',
      employmentType: Array.isArray(job.jobType) ? job.jobType.join(', ') : job.jobType,
      salary: hasSalary ? {
        minimum: job.salaryMin,
        maximum: job.salaryMax,
        currency: job.salaryCurrency,
        interval: /month/i.test(job.salaryPeriod || '') ? 'month' : /hour/i.test(job.salaryPeriod || '') ? 'hour' : 'year',
      } : undefined,
    });
  }
}
