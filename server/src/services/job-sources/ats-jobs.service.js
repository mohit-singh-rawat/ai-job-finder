import { getJobs } from 'ats-jobs';
import { JobSource, BOARD_RE } from './base.js';

const salaryIntervals = {
  HOUR: 'hour',
  DAY: 'day',
  WEEK: 'week',
  MONTH: 'month',
  YEAR: 'year',
};

export default class AtsJobsSource extends JobSource {
  constructor(source) {
    super(source);
    this.provider = source.type;
  }

  async fetchJobs() {
    if (!BOARD_RE.test(this.source.boardId)) throw new Error(`Invalid ${this.provider} board ID`);
    const jobs = await getJobs(this.provider, this.source.boardId, { company: this.source.name });
    return jobs.map((job) => this.normalizeJob(job)).filter(Boolean);
  }

  normalizeJob(job) {
    const hasSalary = Number.isFinite(job.compensationMin) || Number.isFinite(job.compensationMax);
    const interval = salaryIntervals[job.compensationInterval];
    return this.build({
      externalId: job.jobId,
      title: job.title,
      companyName: job.company,
      location: job.location === 'Unknown' ? '' : job.location,
      html: job.description || '',
      text: job.description || '',
      jobUrl: job.jobUrl,
      applyUrl: job.applyUrl,
      publishedAt: job.publishedAt,
      employmentType: job.employmentType,
      workplaceType: job.remote ? 'remote' : undefined,
      salary: hasSalary ? {
        minimum: job.compensationMin ?? undefined,
        maximum: job.compensationMax ?? undefined,
        currency: job.compensationCurrency || undefined,
        interval,
      } : undefined,
    });
  }
}
