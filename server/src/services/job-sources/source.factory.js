// TODO: Create job source adapters.
import AtsJobsSource from './ats-jobs.service.js';
import CustomFeedSource from './custom-feed.service.js';
import RemoteOkSource from './remoteok.service.js';
import JobicySource from './jobicy.service.js';
import JoobleSource from './jooble.service.js';
import SerpApiSource from './serpapi.service.js';
import AdzunaSource from './adzuna.service.js';
import BrightDataSource from './brightdata.service.js';
import OpenAIWebSearchSource from './openai-web-search.service.js';

const map = {
  greenhouse: AtsJobsSource,
  lever: AtsJobsSource,
  ashby: AtsJobsSource,
  custom: CustomFeedSource,
  remoteok: RemoteOkSource,
  jobicy: JobicySource,
  jooble: JoobleSource,
  serpapi: SerpApiSource,
  adzuna: AdzunaSource,
  brightdata: BrightDataSource,
  openai: OpenAIWebSearchSource,
};
export function createSource(src) {
  const C = map[src.type];
  if (!C) throw new Error(`Unsupported source type: ${src.type}`);
  return new C(src);
}

export function createFreePublicSources() {
  return [
    { name: 'Remote OK', displayName: 'Remote OK', type: 'remoteok', boardId: 'public', searchConfig: {} },
    { name: 'Jobicy', displayName: 'Jobicy', type: 'jobicy', boardId: 'public', searchConfig: {} },
  ];
}