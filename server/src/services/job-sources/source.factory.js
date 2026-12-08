// TODO: Create job source adapters.
import GreenhouseSource from './greenhouse.service.js';
import LeverSource from './lever.service.js';
import AshbySource from './ashby.service.js';
import CustomFeedSource from './custom-feed.service.js';
import RemoteOkSource from './remoteok.service.js';
import JobicySource from './jobicy.service.js';
import JoobleSource from './jooble.service.js';
import SerpApiSource from './serpapi.service.js';
import AdzunaSource from './adzuna.service.js';
import BrightDataSource from './brightdata.service.js';

const map = {
  greenhouse: GreenhouseSource,
  lever: LeverSource,
  ashby: AshbySource,
  custom: CustomFeedSource,
  remoteok: RemoteOkSource,
  jobicy: JobicySource,
  jooble: JoobleSource,
  serpapi: SerpApiSource,
  adzuna: AdzunaSource,
  brightdata: BrightDataSource,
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