import axios from 'axios';
import { env } from '../../config/env.js';
import { normalizeCountryCode } from '../matching/location-normalizer.js';
import { JobSource } from './base.js';
import { requestProvider } from './provider-request.js';
import { filterValues, selectedLocationTerms } from './search-terms.js';

const SUPPORTED_COUNTRIES = new Set(['au', 'br', 'ca', 'de', 'fr', 'in', 'it', 'nl', 'nz', 'pl', 'ru', 'sg', 'za', 'gb', 'us']);

export default class AdzunaSource extends JobSource {
  provider = 'adzuna';

  async fetchJobs({ query = '', filters = {} } = {}) {
    if (!env.ADZUNA_APP_ID || !env.ADZUNA_APP_KEY) throw new Error('ADZUNA_APP_ID and ADZUNA_APP_KEY are required');
    const requested = filterValues(filters.countries || filters.country).map(normalizeCountryCode).filter(Boolean);
    const supportedRequested = requested.filter((code) => SUPPORTED_COUNTRIES.has(code.toLowerCase()));
    this.warnings = requested.filter((code) => !SUPPORTED_COUNTRIES.has(code.toLowerCase()))
      .map((code) => `Adzuna does not support ${code}; other enabled providers will still search it.`);
    if (supportedRequested.length > 5) {
      this.warnings.push('Adzuna searches up to five selected countries per request; other enabled providers may cover the rest.');
    }
    const countries = (requested.length ? supportedRequested : ['IN'])
      .map((code) => code.toLowerCase())
      .slice(0, 5);
    if (!countries.length) return [];
    const location = selectedLocationTerms({ ...filters, countries: [] }).join(', ');
    let failedRequests = 0;
    const results = await Promise.all(countries.map(async (countryCode) => {
      try {
        const { data } = await requestProvider('Adzuna', () => axios.get(
          `https://api.adzuna.com/v1/api/jobs/${countryCode}/search/1`,
          {
            params: {
              app_id: env.ADZUNA_APP_ID,
              app_key: env.ADZUNA_APP_KEY,
              results_per_page: 50,
              what: query || 'software jobs',
              ...(location ? { where: location } : {}),
            },
            timeout: 12000,
            maxContentLength: 20 * 1024 * 1024,
          },
        ));
        if (!Array.isArray(data.results)) throw new Error(`Adzuna returned an invalid response for ${countryCode}`);
        return data.results.map((job) => this.normalizeJob(job, countryCode)).filter(Boolean);
      } catch (error) {
        failedRequests++;
        this.warnings.push(error.message);
        return [];
      }
    }));
    if (failedRequests === countries.length) {
      throw new Error(this.warnings.join('; '));
    }
    return results.flat();
  }

  normalizeJob(job, countryCode) {
    const salary = Number.isFinite(job.salary_min) || Number.isFinite(job.salary_max)
      ? { minimum: job.salary_min, maximum: job.salary_max, currency: undefined, interval: 'year' }
      : undefined;
    return this.build({
      externalId: job.id,
      title: job.title,
      companyName: job.company?.display_name,
      location: job.location?.display_name,
      text: job.description,
      jobUrl: job.redirect_url,
      applyUrl: job.redirect_url,
      publishedAt: job.created,
      employmentType: job.contract_time,
      salary,
      countryCode: countryCode.toUpperCase(),
    });
  }
}
