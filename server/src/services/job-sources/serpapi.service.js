import axios from 'axios';
import { env } from '../../config/env.js';
import { JobSource } from './base.js';
import { requestProvider } from './provider-request.js';
import { providerLocationQueries } from './search-terms.js';

export default class SerpApiSource extends JobSource {
  provider = 'serpapi';

  async fetchJobs({ query = '', filters = {} } = {}) {
    if (!env.SERPAPI_API_KEY) throw new Error('SERPAPI_API_KEY is not configured');
    this.warnings = [];
    const { queries, warning } = providerLocationQueries(filters);
    if (warning) this.warnings.push(warning);
    const responses = await Promise.all(queries.map(async ({ countryCode, location }) => {
      try {
        const { data } = await requestProvider('SerpApi', () => axios.get('https://serpapi.com/search.json', {
          params: {
            engine: 'google_jobs',
            q: query || 'software jobs',
            ...(location ? { location } : {}),
            api_key: env.SERPAPI_API_KEY,
          },
          timeout: 12000,
          maxContentLength: 20 * 1024 * 1024,
        }));
        if (!Array.isArray(data.jobs_results)) throw new Error('SerpApi returned an invalid Google Jobs response');
        return { countryCode, jobs: data.jobs_results, error: null };
      } catch (error) {
        return { countryCode, jobs: [], error };
      }
    }));
    const failed = responses.filter((response) => response.error);
    this.warnings.push(...failed.map(({ countryCode, error }) =>
      `SerpApi search failed${countryCode ? ` for ${countryCode}` : ''}: ${error.message}`));
    if (failed.length === responses.length) {
      const error = new Error(this.warnings.join(' '));
      error.providerSafe = true;
      throw error;
    }
    return responses.flatMap(({ countryCode, jobs }) =>
      jobs.map((job) => this.normalizeJob(job, countryCode)).filter(Boolean));
  }

  normalizeJob(job, countryCode = null) {
    const extensions = job.detected_extensions || {};
    const applyUrl = job.apply_options?.find((option) => option.link)?.link || job.share_link;
    return this.build({
      externalId: job.job_id || applyUrl,
      title: job.title,
      companyName: job.company_name,
      location: job.location,
      text: job.description,
      jobUrl: applyUrl,
      applyUrl,
      publishedAt: extensions.posted_at,
      employmentType: extensions.schedule_type,
      workplaceType: extensions.work_from_home ? 'remote' : job.workplace_type,
      isRemote: extensions.work_from_home,
      worldwideRemote: /\b(worldwide|anywhere|global)\b/i.test(job.location || ''),
      countryCode,
    });
  }
}
