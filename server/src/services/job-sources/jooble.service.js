import axios from 'axios';
import { env } from '../../config/env.js';
import { JobSource } from './base.js';
import { requestProvider } from './provider-request.js';
import { providerLocationQueries } from './search-terms.js';

export default class JoobleSource extends JobSource {
  provider = 'jooble';

  async fetchJobs({ query = '', filters = {} } = {}) {
    if (!env.JOOBLE_API_KEY) throw new Error('JOOBLE_API_KEY is not configured');
    this.warnings = [];
    const { queries, warning } = providerLocationQueries(filters);
    if (warning) this.warnings.push(warning);
    const responses = await Promise.all(queries.map(async ({ countryCode, location }) => {
      try {
        const { data } = await requestProvider('Jooble', () => axios.post(
          `https://jooble.org/api/${encodeURIComponent(env.JOOBLE_API_KEY)}`,
          { keywords: query || 'software jobs', location, page: 1 },
          { timeout: 12000, maxContentLength: 20 * 1024 * 1024 },
        ));
        if (!Array.isArray(data.jobs)) throw new Error('Jooble returned an invalid jobs response');
        return { countryCode, jobs: data.jobs, error: null };
      } catch (error) {
        return { countryCode, jobs: [], error };
      }
    }));
    const failed = responses.filter((response) => response.error);
    this.warnings.push(...failed.map(({ countryCode, error }) =>
      `Jooble search failed${countryCode ? ` for ${countryCode}` : ''}: ${error.message}`));
    if (failed.length === responses.length) {
      const error = new Error(this.warnings.join(' '));
      error.providerSafe = true;
      throw error;
    }
    return responses.flatMap(({ countryCode, jobs }) =>
      jobs.map((job) => this.normalizeJob(job, countryCode)).filter(Boolean));
  }

  normalizeJob(job, countryCode = null) {
    return this.build({
      externalId: job.id || job.link,
      title: job.title,
      companyName: job.company,
      location: job.location,
      text: job.snippet || job.description,
      jobUrl: job.link,
      applyUrl: job.link,
      publishedAt: job.updated,
      employmentType: job.type,
      workplaceType: job.workplaceType,
      isRemote: job.isRemote,
      countryCode,
    });
  }
}
